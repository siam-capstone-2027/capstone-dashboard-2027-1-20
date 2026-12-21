# GPS and Maps

## What is connected

- Dashboard `config.json` is the deployment source for system ID, backend URL, Live Link URL, Google Maps key and GPS settings.
- Backend discovery `GET /api/connection/config` returns the same public settings from environment variables.
- Simulation, Proteus bridge, Raspberry Pi and hardware publish through Live Link for lowest delay.
- Backend stores accepted GPS points and serves latest point and route to signed-in users.
- Maps view has two tabs.
  - Google Maps view with marker position and Open in Google Maps link.
  - Wheelchair movement view: crisp high-DPI top-down canvas with a smooth
    animated wheelchair marker, heading cone, safety ring, fading route trail
    with direction chevrons, start and current labels, GPS accuracy area,
    obstacle / emergency / fall / fallback event markers, metre grid, north
    compass and scale bar.
  - Movement controls react immediately: Follow wheelchair, Fit trail,
    Clear trail, zoom in / out buttons, drag to pan, pinch to zoom and
    keyboard arrows / + / - / Home on the canvas. Dragging pauses follow.
  - The summary strip below the canvas shows safety state, route distance,
    speed, heading, freshness and position source. Simulated positions stay
    clearly labelled as simulated, never as the real location.

## GPS packet

Send GPS inside Live Link telemetry or `POST /api/gps` with a device, doctor or caregiver token.

```json
{
  "system_id": "WC-2027.1.20-001",
  "device_id": "WC-2027.1.20-001",
  "component_id": "PI-WC-2027.1.20-001",
  "patient_id": "PAT-000001",
  "assignment_version": 1,
  "gps": {
    "lat": 23.8223,
    "lon": 90.3654,
    "speed_mps": 0.8,
    "heading_deg": 90,
    "accuracy_m": 4,
    "fix": true,
    "satellites": 9,
    "timestamp": "2026-12-21T06:00:00Z",
    "source": "hardware"
  }
}
```

Validation rejects missing coordinates, out-of-range latitude or longitude, 0,0, no fix, impossible speed, bad heading, bad accuracy, bad satellite count and missing or future timestamp. Rejected GPS is never replaced with a guessed position.

## Backend API

- `POST /api/gps` stores one accepted point. Permission `gps:write`.
- `GET /api/gps/latest` returns latest point and stale state. Permission `gps:read`.
- `GET /api/gps/status` returns fix, stale and simulated state.
- `GET /api/gps/route?limit=200` returns route points in time order.
- `POST /api/telemetry` also accepts a nested `gps` object and stores it with the telemetry event.
- Patient scope is checked from the signed-in account. Another patient location is not returned.

## Google Maps

- No key is required for the basic embed fallback.
- Optional browser key goes in `config.json` as `googleMapsApiKey` or backend environment `GOOGLE_MAPS_BROWSER_KEY`.
- Restrict a browser key by HTTP referrer in Google Cloud. Never use a server key in the dashboard.
- Google Maps JavaScript API, Places, Directions and live traffic need a Google Cloud project, enabled APIs and billing rules from Google. This dashboard does not claim those features.
- The iframe reload is throttled by `maps.embedMinIntervalMs` and `maps.embedMinMoveM`. Vitals, safety state and movement canvas update immediately through Live Link and `requestAnimationFrame`.
- Offline use cannot load Google Maps tiles. The movement view still works from received GPS points.

## Raspberry Pi GPS

- Connect a UART GPS module such as NEO-6M or NEO-M8N to the Pi UART or USB serial.
- Enable serial hardware in Pi settings. Keep voltage levels correct for the exact module.
- Read NMEA RMC and GGA sentences. Publish only when RMC status is valid and GGA fix quality is above zero.
- Convert knots to metres per second. Use course over ground as heading.
- Send one point every 1 second while moving and every 5 seconds while stationary.
- Keep the device password or token only in Pi environment or secret storage.
- Example settings are in `config/examples/pi.env.example` and `config/examples/gps.env.example`.

## Simulation

- Browser simulation uses a clearly labelled simulated route near Dhaka.
- Movement buttons move the simulated GPS point with the wheelchair.
- Simulated GPS is never presented as the real wheelchair location.
- Hardware and Proteus modes show no position until a valid GPS packet arrives.

## Delay

- Live Link is the primary path with sequence numbers, CRC, snapshot, replay, heartbeat, stale detection, RTT and delay display.
- Backend GPS polling is only a 3 second fallback for signed-in users.
- Physical network delay is never zero. The dashboard displays measured delay and RTT.

## Dashboard language and theme

- Bangla/English switching translates visible system text, labels, buttons,
  placeholders, accessible labels, dynamic status, names and medicine names
  immediately. Exact IDs, URLs and filenames stay unchanged.
- Light theme core colours: `#526F59`, `#FAF6EC`, `#2F4636`.
- Dark theme core colours: `#A8C3A0`, `#26332D`, `#F3EBDD`.
- Dashboard colours are only these three per mode or tints, shades and
  opacity derived from them. Google map tiles are external imagery and keep
  Google colours; the map shell and overlays follow the dashboard theme.
