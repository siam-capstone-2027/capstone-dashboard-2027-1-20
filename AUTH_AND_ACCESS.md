# Backend Authorization and Access

## Roles
- Admin: accounts, audit, assignment and all patient data
- Doctor: assigned patient, medication creation, prescription verification and assignment change
- Caregiver: assigned patient care update, prescription verification and telemetry simulation
- Patient: own profile, prescription upload, AI, sync and telemetry reading
- Relative: limited assigned-patient summary, AI, sync and telemetry reading
- Device: bound wheelchair telemetry writing, essential reading and sync

## Security
- Passwords use salted scrypt hashing
- Access tokens expire after 15 minutes by default
- Refresh tokens rotate and expire after 30 days by default
- Logout and admin session revocation invalidate sessions
- Five failed logins lock the account for 15 minutes by default
- Login attempts are rate limited by IP
- Audit log records login, refresh, logout, account creation, session revocation and assignment change
- CORS uses an allowlist through `CORS_ORIGINS`
- Security headers include nosniff, frame denial, no-referrer, no-store and restrictive CSP
- Legacy development tokens are disabled unless `ALLOW_DEV_TOKENS=1`

## Demo accounts
Demo accounts are simulated. No demo password is stored in this repository.

Set these environment variables on the backend host:

```text
DEMO_AUTH=1
DEMO_PASSWORD=<choose-a-demo-password>
DEMO_PATIENT_ID=PAT-000001
CORS_ORIGINS=https://siam-capstone-2027.github.io
```

Usernames created only when demo mode is enabled:

- `admin.demo`
- `doctor.demo`
- `patient.demo`
- `caregiver.demo`
- `relative.demo`
- `wheelchair.device`

For real deployment, use `BOOTSTRAP_ACCOUNTS_JSON` from host secrets or create accounts through the admin API. Never commit real passwords or tokens.

## Project/Device ID login

- Dashboard login uses the Project/Device ID from code/config, `WC-2027.1.20-001`, plus one dedicated password per user.
- Backend searches only active human accounts inside that system and verifies the salted scrypt password hash.
- Exactly one password match resolves the account and role. The dashboard then locks to that role.
- If two users share one password, no session is issued. The API returns `ambiguous_password` and the dashboard asks for username only then.
- Wrong Project/Device ID and wrong password return the same generic failure.
- Failed device-ID guesses do not lock other users. IP rate limiting still applies.
- Username login remains available for admin and device tooling.
- Before login the dashboard shows only the login screen. No patient, vitals, maps, simulation or admin section is shown.
- There is no manual role preview or role selector. The signed-in account role alone decides navigation, sections, panels and actions.
- Device accounts get no human dashboard.

Request:

```json
{"system_id":"WC-2027.1.20-001","password":"<redacted>"}
```

Ambiguous shared password retry:

```json
{"system_id":"WC-2027.1.20-001","username":"doctor.demo","password":"<redacted>"}
```

## Dashboard sections by login role

| Role | Views shown | Extra panels/actions |
|---|---|---|
| Admin | Overview, Patient Care, Maps, Simulation, System | Registry, assignment, advanced connection, project, prescription upload/verify |
| Doctor | Overview, Patient Care, Maps, Simulation, System | Assignment, advanced connection, project, prescription upload/verify |
| Patient | Overview, Patient Care, Maps | Prescription upload only |
| Caregiver | Overview, Patient Care, Maps, Simulation, System | Prescription upload/verify |
| Relative | Overview, Patient Care, Maps | No prescription panel |
| Device | None | No human dashboard |
| Not signed in | Login screen only | Language, theme, connection status, simulated-data notice |

Backend permissions remain authoritative for every data and action request.
Hiding a section in the dashboard never grants backend access.

## Simulated demo login for GitHub Pages

GitHub Pages has no backend by itself. When the configured backend is
unreachable, the login screen can fall back to a clearly labelled simulated
demo login. It opens simulated sections only and sends no backend token.
If the backend answers and rejects a login, demo fallback is not used.

Demo passwords are stored only as SHA-256 hashes in `config.json` and
`js/config.js`. They are not security. Change them before any real use by
replacing the hashes, or set `demoLogin.enabled` to `false`.

Simulated demo passwords for faculty demonstration:

- Admin: `AdminDemo-2027!`
- Doctor: `DoctorDemo-2027!`
- Patient: `PatientDemo-2027!`
- Caregiver: `CaregiverDemo-2027!`
- Relative: `RelativeDemo-2027!`

Use Project/Device ID `WC-2027.1.20-001` with one demo password. The role
comes from that password. There is no role selector.

## Dashboard experience
- Sign in once with Project/Device ID and your dedicated password
- Session restore reapplies the same role sections
- Expired access token refreshes automatically
- Offline session restore works only inside the recorded token lifetime
- Backend actions use the access token automatically
- Sign out revokes the current session, clears private UI and returns to the login screen

## Main endpoints
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `POST /api/auth/logout-all`
- `GET /api/auth/me`
- `GET /api/auth/permissions`
- `GET /api/admin/accounts`
- `POST /api/admin/accounts`
- `POST /api/admin/accounts/{id}/revoke-sessions`
- `GET /api/admin/audit`
