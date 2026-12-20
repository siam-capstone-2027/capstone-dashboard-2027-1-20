"""NOVA Live Link hub for Raspberry Pi, Proteus bridge and hardware.

Same wire protocol as dashboard js/live-link.js: sequenced packets with
session, millisecond timestamp and CRC-16/CCITT-FALSE over canonical JSON.
The hub keeps a replay buffer, answers hello/resend with replay or a full
snapshot, tracks cumulative ACKs and answers heartbeat pings.

Honest limit: no loss is guaranteed only while the gap stays inside the
replay buffer and this process keeps running. Restart or a larger gap is
healed by snapshot. Physical network delay can never be zero.

Run a bridge that republishes JSON lines from stdin (one telemetry object
per line, for example from a Proteus serial reader):
    python3 -m wheelchair_brain.live_link --port 8765
Dashboard then auto-connects to ws://nova-pi.local:8765
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import socket
import struct
import sys
import threading
import time
import uuid
from collections import deque


def _canonical(value):
    if isinstance(value, bool) or value is None or isinstance(value, str):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, list):
        return [_canonical(v) for v in value]
    if isinstance(value, dict):
        return {k: _canonical(value[k]) for k in sorted(value)}
    return value


def canonical_text(packet: dict) -> str:
    copy = {k: v for k, v in packet.items() if k != "crc"}
    return json.dumps(_canonical(copy), sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def crc16(text: str) -> int:
    crc = 0xFFFF
    for byte in text.encode("utf-8"):
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return crc


def seal(packet: dict) -> dict:
    packet["crc"] = crc16(canonical_text(packet))
    return packet


def verify(packet) -> bool:
    return isinstance(packet, dict) and isinstance(packet.get("crc"), int) \
        and crc16(canonical_text(packet)) == packet["crc"]


def now_ms() -> int:
    return int(time.time() * 1000)


class Hub:
    """Source side: assigns sequence numbers and keeps the replay buffer."""

    def __init__(self, session: str | None = None, buffer_size: int = 1000):
        self.session = session or ("s-" + uuid.uuid4().hex[:12])
        self.seq = 0
        self.buffer: deque[dict] = deque(maxlen=buffer_size)
        self.state: dict = {}
        self.last_ack = 0
        self.lock = threading.Lock()

    def publish(self, payload: dict, packet_type: str = "telemetry") -> dict:
        with self.lock:
            self.seq += 1
            self.state.update(payload)
            packet = seal({"v": 1, "type": packet_type, "session": self.session,
                           "seq": self.seq, "ts": now_ms(), "payload": dict(payload)})
            self.buffer.append(packet)
            return packet

    def snapshot(self) -> dict:
        with self.lock:
            return seal({"v": 1, "type": "snapshot", "session": self.session,
                         "seq": self.seq, "ts": now_ms(), "payload": dict(self.state)})

    def replay_from(self, last_seq, session) -> list[dict]:
        with self.lock:
            oldest = self.buffer[0]["seq"] if self.buffer else self.seq + 1
            if session != self.session or last_seq is None \
                    or last_seq < oldest - 1 or last_seq >= self.seq:
                return [seal({"v": 1, "type": "snapshot", "session": self.session,
                              "seq": self.seq, "ts": now_ms(), "payload": dict(self.state)})]
            return [p for p in self.buffer if p["seq"] > last_seq]

    def handle(self, packet) -> list[dict]:
        if not verify(packet):
            return []
        kind = packet.get("type")
        if kind == "hello":
            return self.replay_from(packet.get("lastSeq"), packet.get("session"))
        if kind == "resend":
            return self.replay_from((packet.get("fromSeq") or 1) - 1, packet.get("session"))
        if kind == "ack":
            self.last_ack = max(self.last_ack, int(packet.get("ackSeq") or 0))
            return []
        if kind == "ping":
            return [seal({"v": 1, "type": "pong", "session": self.session,
                          "seq": self.seq, "ts": now_ms(), "echo": packet.get("ts")})]
        return []


class LiveLinkServer:
    """Minimal stdlib WebSocket server broadcasting hub packets."""

    def __init__(self, hub: Hub, host: str = "0.0.0.0", port: int = 8765):
        self.hub = hub
        self.host = host
        self.port = port
        self.clients: list[socket.socket] = []
        self.lock = threading.Lock()
        self.sock: socket.socket | None = None

    def publish(self, payload: dict) -> dict:
        packet = self.hub.publish(payload)
        self._broadcast(packet)
        return packet

    def _broadcast(self, packet: dict) -> None:
        frame = self._frame(json.dumps(packet).encode())
        with self.lock:
            dead = []
            for client in self.clients:
                try:
                    client.sendall(frame)
                except OSError:
                    dead.append(client)
            for client in dead:
                self.clients.remove(client)

    @staticmethod
    def _frame(payload: bytes, opcode: int = 0x81) -> bytes:
        if len(payload) < 126:
            return bytes([opcode, len(payload)]) + payload
        if len(payload) < 65536:
            return bytes([opcode, 126]) + struct.pack("!H", len(payload)) + payload
        return bytes([opcode, 127]) + struct.pack("!Q", len(payload)) + payload

    def serve_forever(self) -> None:
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.sock.bind((self.host, self.port))
        self.sock.listen(8)
        while True:
            client, _ = self.sock.accept()
            threading.Thread(target=self._client, args=(client,), daemon=True).start()

    def _read_exact(self, client: socket.socket, count: int) -> bytes:
        data = b""
        while len(data) < count:
            chunk = client.recv(count - len(data))
            if not chunk:
                raise ConnectionError("closed")
            data += chunk
        return data

    def _client(self, client: socket.socket) -> None:
        try:
            request = b""
            while b"\r\n\r\n" not in request:
                chunk = client.recv(4096)
                if not chunk:
                    return
                request += chunk
            key = ""
            for line in request.decode("latin1").split("\r\n"):
                if line.lower().startswith("sec-websocket-key:"):
                    key = line.split(":", 1)[1].strip()
            accept = base64.b64encode(hashlib.sha1(
                (key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
            client.sendall(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n"
                            "Connection: Upgrade\r\n"
                            f"Sec-WebSocket-Accept: {accept}\r\n\r\n").encode())
            with self.lock:
                self.clients.append(client)
            # Snapshot immediately on connect: dashboard never waits for the
            # next telemetry tick and never shows a half-old state.
            client.sendall(self._frame(json.dumps(self.hub.snapshot()).encode()))
            while True:
                head = self._read_exact(client, 2)
                opcode = head[0] & 0x0F
                length = head[1] & 0x7F
                masked = bool(head[1] & 0x80)
                if length == 126:
                    length = struct.unpack("!H", self._read_exact(client, 2))[0]
                elif length == 127:
                    length = struct.unpack("!Q", self._read_exact(client, 8))[0]
                mask = self._read_exact(client, 4) if masked else b""
                payload = bytearray(self._read_exact(client, length)) if length else bytearray()
                if masked:
                    for i in range(len(payload)):
                        payload[i] ^= mask[i % 4]
                if opcode == 8:
                    break
                if opcode == 9:
                    client.sendall(self._frame(bytes(payload), 0x8A))
                    continue
                if opcode == 1:
                    try:
                        packet = json.loads(bytes(payload).decode("utf-8"))
                    except (ValueError, UnicodeDecodeError):
                        continue
                    for reply in self.hub.handle(packet):
                        client.sendall(self._frame(json.dumps(reply).encode()))
        except (ConnectionError, OSError):
            pass
        finally:
            with self.lock:
                if client in self.clients:
                    self.clients.remove(client)
            try:
                client.close()
            except OSError:
                pass


def main() -> None:
    parser = argparse.ArgumentParser(description="NOVA Live Link bridge")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    server = LiveLinkServer(Hub(), args.host, args.port)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f"Live Link bridge on ws://{args.host}:{args.port} — JSON telemetry lines on stdin", flush=True)
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            payload = json.loads(line)
        except ValueError:
            continue
        if isinstance(payload, dict):
            server.publish(payload)


if __name__ == "__main__":
    main()
