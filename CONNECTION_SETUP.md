# Connection setup

Connection setup is in code and backend configuration. Normal dashboard use needs no URL entry.

## One source of truth

- Dashboard deployment file: `config.json`
- Dashboard defaults and discovery: `js/config.js`
- Backend discovery endpoint: `GET /api/connection/config`
- Authenticated status endpoint: `GET /api/connection/status`
- Device examples: `config/examples/`

Default values:

```json
{
  "systemId": "WC-2027.1.20-001",
  "sourceMode": "simulation",
  "backendUrl": "http://nova-pi.local:8000",
  "liveLinkUrl": "ws://nova-pi.local:8765",
  "piHost": "nova-pi.local",
  "autoDiscover": true
}
```

Component IDs:

- Raspberry Pi: `PI-WC-2027.1.20-001`
- ESP32: `ESP32-WC-2027.1.20-001`
- Arduino Mega: `MEGA-WC-2027.1.20-001`

Never put a password, device token or API token in `config.json`.

## Dashboard start sequence

1. Load safe defaults from `js/config.js`.
2. Load `config.json` from the dashboard deployment.
3. Ask the configured backend for `/api/connection/config`.
4. Use backend values when the backend answers.
5. Keep `config.json` values when the backend does not answer.
6. Start the configured source automatically.

`sourceMode` values:

- `simulation`: browser simulation starts immediately.
- `proteus`: dashboard reconnects to `liveLinkUrl` and waits for verified Proteus bridge packets.
- `hardware`: dashboard reconnects to `liveLinkUrl` and waits for verified Pi or hardware packets.

Live Connection appears only after a verified snapshot or telemetry packet. Backend reachability alone never creates Live Connection. No verified packet means Connection Lost.

## Browser simulation

Keep `sourceMode` as `simulation` in `config.json`. Open the dashboard. No backend, Pi or bridge is required for the browser simulation.

## Proteus bridge

1. Run the Live Link bridge on the Pi or bridge computer.
2. Set backend environment `DASHBOARD_SOURCE_MODE=proteus`.
3. Set `PUBLIC_BACKEND_URL` to the reachable backend address.
4. Set `LIVE_LINK_URL` to the reachable bridge WebSocket address.
5. Send sequenced Live Link packets with the same `systemId`, assigned `patient_id` and assignment version.
6. Reload the dashboard. It discovers the settings and reconnects automatically.

Example backend environment:

```bash
DASHBOARD_SOURCE_MODE=proteus \
PUBLIC_BACKEND_URL=http://nova-pi.local:8000 \
LIVE_LINK_URL=ws://nova-pi.local:8765 \
PI_HOST=nova-pi.local \
python3 backend/app.py
```

## Raspberry Pi and real hardware

Use `config/examples/pi.env.example` as the Pi environment template.

```bash
cd backend
set -a
. ../config/examples/pi.env.example
set +a
python3 app.py
```

Run the Pi Live Link bridge on port `8765` with the same system and component IDs. Mega telemetry reaches the dashboard through the Pi bridge. ESP32 remains STOP-only fallback and must never move, steer or clear an emergency stop.

For a cloud backend, set:

```bash
DASHBOARD_SOURCE_MODE=hardware
PUBLIC_BACKEND_URL=https://your-backend.example
LIVE_LINK_URL=wss://your-live-link.example
PI_HOST=nova-pi.local
```

Then set the same `backendUrl` and `liveLinkUrl` in dashboard `config.json`. HTTPS dashboard pages cannot call an HTTP backend or WS bridge because browsers block mixed content. Use HTTPS and WSS for cloud deployment.

## Advanced override

System view contains an advanced connection override for doctor and admin troubleshooting. It changes only the current browser session. It does not save configuration and it is not part of normal use.

## Verification

```bash
curl http://nova-pi.local:8000/api/connection/config
curl -H "Authorization: Bearer TOKEN" http://nova-pi.local:8000/api/connection/status
```

Check that `systemId`, `sourceMode`, `backendUrl` and `liveLinkUrl` match `config.json` and every device example. Then confirm the dashboard header changes to Live Connection only after the first verified packet.
