# Simulated Patient Backend

Stdlib-only Python backend for the capstone dashboard. It uses SQLite and has
no package dependencies, so it can run on a free Python or Docker host.

## Dataset

- 200,000 simulated patients
- 2,400 simulated doctors
- 40,000 simulated caregivers
- 200,000 simulated relatives
- 337,688 simulated medication records
- Real patients: 0
- Emails use `example.invalid`; phone numbers are masked.
- Compressed database: `data/patients.sqlite3.gz` (about 30 MB)
- Dashboard sample: `../data/sample-patients.json` (10 patients only)
- Dashboard summary: `../data/summary.json`

The dashboard must query one patient or one page at a time. It must not load
the compressed database in the browser.

Regenerate deterministically:

```bash
python3 generate_dataset.py --count 200000 --gzip
```

## Run locally

```bash
cd backend
ALLOW_DEV_TOKENS=1 PORT=8000 python3 app.py
```

On first start, the backend decompresses the SQLite dataset if needed.

Development tokens, local demo only:

| Role | Token | Scope |
|---|---|---|
| Doctor | `dev-doctor-token` | All patients, create/update, medicines |
| Caregiver | `dev-caregiver-token` | Read patients, update care status, telemetry |
| Patient | `dev-patient-token` | PAT-000001 only |
| Relative | `dev-relative-token` | PAT-000001 summary, contact fields hidden |

For deployment, set `ALLOW_DEV_TOKENS=0` and provide `API_TOKENS_JSON`, for
example:

```json
{"replace-with-long-random-token":{"role":"doctor","subject":"DOC-00001"}}
```

Never commit real tokens.

## API

```text
GET    /health
GET    /api/connection/config
GET    /api/connection/status       authenticated
GET    /api/summary
GET    /api/patients?limit=25&offset=0&q=PAT-000001
GET    /api/patients/PAT-000001
POST   /api/patients                         doctor only
PATCH  /api/patients/PAT-000001              doctor or caregiver
GET    /api/patients/PAT-000001/medications
POST   /api/patients/PAT-000001/medications  doctor only
GET    /api/doctors?limit=25&offset=0
GET    /api/doctors/DOC-00001
GET    /api/patients/PAT-000001/telemetry
POST   /api/telemetry
GET    /api/telemetry/stream?patient_id=PAT-000001
WS     /ws/telemetry?patient_id=PAT-000001&token=TOKEN
```

Example:

```bash
curl -H "Authorization: Bearer dev-doctor-token" \
  http://127.0.0.1:8000/api/patients/PAT-000001
```

Telemetry POST example:

```bash
curl -X POST -H "Authorization: Bearer dev-caregiver-token" \
  -H "Content-Type: application/json" \
  -d '{"patient_id":"PAT-000001","hr":81,"spo2":96,"temp_c":36.8,"battery":77,"motion_status":"Moving forward","source":"simulation"}' \
  http://127.0.0.1:8000/api/telemetry
```

Connection settings come from backend environment variables
`DASHBOARD_SOURCE_MODE`, `PUBLIC_BACKEND_URL`, `LIVE_LINK_URL` and `PI_HOST`.
Dashboard discovery reads `/api/connection/config`. The same values belong in
dashboard `config.json` and `../config/examples/`. Backend reachability alone
never creates Live Connection. The dashboard shows Live Connection only after
a verified Live Link packet. See `../CONNECTION_SETUP.md`.

## Free-provider deployment

Included:

- `Dockerfile` for Docker-capable free hosts
- `render.yaml` for Render-style deployment
- `Procfile` for Procfile-style Python hosts
- `requirements.txt` intentionally empty of third-party packages

No account was created and nothing was deployed by this build.

Free hosts often use ephemeral disks. SQLite writes such as new telemetry may
reset after redeploy or restart. For a permanent multi-user service, move the
same schema to managed PostgreSQL and keep SQLite only for the simulated seed.

## Tests

```bash
python3 -m unittest discover -s tests -v
```

Tests generate a separate 1,000-patient database and verify auth, role scope,
patient lookup, doctor CRUD, medicine creation, telemetry history and the
WebSocket ready frame.

## Safety limit

This is simulated workflow data. It is not clinical evidence, diagnosis,
prescription advice or proof of real patient accuracy. The AI may explain a
saved medicine schedule but must never change a dose.
