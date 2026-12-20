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

## Dashboard experience
- Sign in once in Secure account login
- Session restores automatically
- Expired access token refreshes automatically
- Role view locks to the signed-in account
- Offline session keeps the same role UI
- Backend actions use the access token automatically
- Sign out revokes the current session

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
