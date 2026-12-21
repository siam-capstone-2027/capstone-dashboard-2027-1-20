# NOVA Live Link — immediate dashboard connection

One protocol for browser simulation, Proteus bridge, Raspberry Pi and real
hardware. The dashboard connects immediately, updates dynamically in real
time and detects every lost, duplicated, reordered or corrupt packet.

## How connection starts

- Connection settings load from `config.json`, then backend discovery at
  `/api/connection/config`. Normal use needs no manual URL entry.
- Browser simulation mode: connected instantly on page load, sequenced locally.
- Proteus or hardware mode: auto-connect starts at once to configured
  `liveLinkUrl`, default `ws://nova-pi.local:8765`.
- Advanced override in System view is doctor/admin troubleshooting only and
  applies to the current browser session.
- Live Connection is shown only after a verified snapshot or telemetry
  packet is applied. Socket open alone never claims Live Connection.

## Packet format

```json
{"v":1,"type":"telemetry","session":"s-abc","seq":42,"ts":1797778361961,
 "payload":{"hr":80,"spo2":97,"temp":36.5,"battery":82,"motion":"Stationary"},
 "crc":16008}
```

- `session` changes when the source restarts.
- `seq` increases by one for every data packet.
- `ts` is source time in milliseconds. Dashboard shows delay and RTT.
- `crc` is CRC-16/CCITT-FALSE over canonical JSON without the crc field.
  JavaScript and Python implementations produce identical values.

## No loss and no mismatch rules

- Snapshot on connect: full current state arrives immediately. The
  dashboard never waits for the next telemetry tick.
- In-order apply: packets apply only in sequence order. One packet updates
  every dashboard value atomically in the same frame.
- Gap detection: a missing sequence buffers later packets and sends a
  resend request automatically.
- Replay buffer: the source keeps the last 1000 packets and replays only
  the missed range after reconnect or resend.
- Duplicate rejection: already-applied sequences are dropped.
- Corrupt rejection: CRC failure drops the packet and changes nothing.
- Cumulative ACK: dashboard acknowledges the highest applied sequence.
- Heartbeat: ping every 1 second. No packet for 3 seconds means stale
  data, Connection Lost is shown and reconnect starts.
- Fast reconnect: first retry after about 250 ms, doubling to a 5 second
  cap. Reconnect sends hello with the last applied sequence, so missed
  packets replay with no gap and no duplicate state.

## Run the Pi or Proteus bridge

```bash
cd pi_brain
python3 -m wheelchair_brain.live_link --port 8765
```

The bridge reads one JSON telemetry object per line on stdin and publishes
sequenced packets to every connected dashboard. A Proteus serial reader or
Mega telemetry reader only needs to print those JSON lines.

Cloud backend WebSocket uses the same hub per patient, so dashboard,
backend, Pi and bridge all speak one protocol.

## Honest limits

- No loss is guaranteed only while the gap stays inside the 1000-packet
  replay buffer and the source process keeps running.
- Source restart or a larger gap is healed by a fresh snapshot. State is
  correct after the snapshot, but packets during the outage are not
  replayed.
- Physical network delay can never be zero. Local simulation delay is
  0 ms. LAN delay is normally a few milliseconds and is displayed live.
- A bridge that never sends packets correctly shows Connection Lost.
  Proteus and hardware still need their bridge running and sending.
- Legacy plain JSON telemetry is still accepted for old bridges, but it
  has no sequence or CRC protection. Use Live Link packets for evidence.
