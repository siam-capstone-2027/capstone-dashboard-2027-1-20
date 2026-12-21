"""Mega to Pi JSON line protocol with CRC-16/CCITT-FALSE integrity."""

from __future__ import annotations

import json
from typing import Any


class ProtocolError(ValueError):
    """Raised when a protocol line cannot be trusted."""


def crc16_ccitt_false(data: bytes) -> int:
    """Return CRC-16/CCITT-FALSE for data.

    Polynomial is 0x1021. Initial value is 0xFFFF. There is no reflection.
    Final xor value is zero.
    """
    crc = 0xFFFF
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return crc


def canonical_payload(message: dict[str, Any]) -> str:
    """Build the shared wire payload string with the crc field excluded.

    Field order is the sender insertion order. The crc field is appended last
    on the wire. Mega and ESP32 verify the exact payload text before the crc
    field. This keeps one CRC rule across all three boards.
    """
    payload = {key: value for key, value in message.items() if key != "crc"}
    return json.dumps(payload, separators=(",", ":"), ensure_ascii=False)


def compute_crc(message: dict[str, Any]) -> str:
    """Return the four character uppercase CRC text for a message."""
    value = crc16_ccitt_false(canonical_payload(message).encode("utf-8"))
    return f"{value:04X}"


def encode_message(message: dict[str, Any]) -> str:
    """Return one JSON line ready for USB serial."""
    outgoing = {key: value for key, value in message.items() if key != "crc"}
    payload = canonical_payload(outgoing)
    crc = f"{crc16_ccitt_false(payload.encode('utf-8')):04X}"
    return payload[:-1] + f',"crc":"{crc}"' + "}"


def decode_line(line: str) -> dict[str, Any]:
    """Decode one JSON line and verify its CRC."""
    text = line.strip()
    if not text:
        raise ProtocolError("empty protocol line")
    try:
        message = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ProtocolError("bad JSON protocol line") from exc
    if not isinstance(message, dict):
        raise ProtocolError("protocol line is not a JSON object")
    received = str(message.get("crc", "")).upper()
    if not received:
        raise ProtocolError("protocol line has no crc field")
    marker = ',"crc":"'
    marker_index = text.rfind(marker)
    if marker_index >= 0 and text.endswith('"}'):
        wire_payload = text[:marker_index] + "}"
        expected = f"{crc16_ccitt_false(wire_payload.encode('utf-8')):04X}"
    else:
        expected = compute_crc(message)
    if received != expected:
        raise ProtocolError(f"bad CRC received {received} expected {expected}")
    return message


class SequenceTracker:
    """Ignore old sequence numbers for each message type."""

    def __init__(self) -> None:
        self.last_seen: dict[str, int] = {}
        self.accepted_count = 0
        self.ignored_count = 0

    def accept(self, message: dict[str, Any]) -> bool:
        message_type = str(message.get("type", "unknown"))
        try:
            seq = int(message.get("seq"))
        except (TypeError, ValueError):
            self.ignored_count += 1
            return False
        last = self.last_seen.get(message_type)
        if last is not None and seq <= last:
            self.ignored_count += 1
            return False
        self.last_seen[message_type] = seq
        self.accepted_count += 1
        return True


def build_move_request(
    seq: int,
    mode: str,
    linear_mps: float,
    angular_radps: float,
    ttl_ms: int = 500,
    reason: str = "go_to_safe_space",
) -> dict[str, Any]:
    """Build a Pi movement request. The Mega may reject this request."""
    return {
        "type": "move_request",
        "version": 1,
        "seq": int(seq),
        "mode": mode,
        "linear_mps": round(float(linear_mps), 4),
        "angular_radps": round(float(angular_radps), 4),
        "ttl_ms": int(ttl_ms),
        "reason": reason,
    }


def build_stop_request(seq: int, reason: str) -> dict[str, Any]:
    """Build a stop request with zero speed values."""
    return build_move_request(seq, "stop", 0.0, 0.0, ttl_ms=500, reason=reason)


def build_pi_status(
    seq: int,
    attention: str,
    medicine_due: bool,
    message: str,
    uptime_ms: int = 0,
    fallback_mode_seen: bool = False,
    resume_required: bool = False,
    resume_confirmed: bool = False,
) -> dict[str, Any]:
    """Build a Pi status message with heartbeat fields for Mega tracking.

    Mega uses arrival time of Pi status and heartbeat messages to report
    pi_heartbeat_age_ms to the ESP32 fallback node.
    """
    if attention not in {"normal", "needs_attention", "emergency"}:
        raise ValueError("attention must be normal, needs_attention or emergency")
    return {
        "type": "pi_status",
        "version": 1,
        "seq": int(seq),
        "attention": attention,
        "medicine_due": bool(medicine_due),
        "message": message,
        "heartbeat": True,
        "uptime_ms": int(uptime_ms),
        "fallback_mode_seen": bool(fallback_mode_seen),
        "resume_required": bool(resume_required),
        "resume_confirmed": bool(resume_confirmed),
    }


def build_pi_heartbeat(
    seq: int,
    uptime_ms: int,
    fallback_mode_seen: bool = False,
    resume_required: bool = False,
) -> dict[str, Any]:
    """Build a lightweight Pi heartbeat message for Mega age tracking."""
    return {
        "type": "pi_heartbeat",
        "version": 1,
        "seq": int(seq),
        "uptime_ms": int(uptime_ms),
        "heartbeat": True,
        "fallback_mode_seen": bool(fallback_mode_seen),
        "resume_required": bool(resume_required),
    }


def build_ack(seq: int, for_seq: int, accepted: bool, reason: str) -> dict[str, Any]:
    """Build an acknowledgement message."""
    return {
        "type": "ack",
        "version": 1,
        "seq": int(seq),
        "for_seq": int(for_seq),
        "accepted": bool(accepted),
        "reason": reason,
    }
