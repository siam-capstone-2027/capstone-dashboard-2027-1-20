# NOVA Chatbot Data Scopes

## Rule

- Backend derives chatbot scope from the authenticated account.
- Client patient ID is never proof of access.
- Client essential data and recent context are ignored by cloud reply.
- Backend rebuilds essential data from database rows inside the resolved scope.

## Namespace

Conversation memory is partitioned by:

- System ID
- Patient ID
- Account
- Role

Patient, caregiver and relative accounts for the same patient have separate
conversation namespaces. They cannot read each other's chat memory.

## Role access

- Patient: own patient record only.
- Caregiver: account-linked assigned patient only.
- Relative: enrolled patient only, with field-level privacy.
- Doctor: assigned patients only.
- Doctor may send `selected_patient_id` to choose among assigned patients.
- Current single wheelchair patient is the doctor default when assigned.
- Admin: no medical chatbot access by default.
- Admin medical access needs explicit deployment setting
  `CHATBOT_ADMIN_MEDICAL_ACCESS=1`.
- Device: bound wheelchair patient only.

## Separated data

- `chatbot_namespaces` stores one namespace per system, patient, account and role.
- `chatbot_messages` stores conversation memory inside that namespace.
- Prescriptions and medications remain patient rows and are read only after scope resolution.
- Reminders come from the scoped verified medication rows.
- Offline sync rows carry namespace, system, patient, account and role.
- Dashboard essential cache, offline queue and chat history keys include system, patient, account and role.
- Pi essential cache and offline queue reject another system or patient.

## Cross-patient refusal

- A fixed-scope account cannot switch patient by changing request data.
- A doctor cannot select an unassigned patient.
- Prompt text naming another patient ID or asking for another patient receives a generic refusal.
- Refusal does not confirm whether another patient exists.
- Sync events with another patient or system are rejected.
- Prescription confirmation checks the upload patient's care-circle scope.

## Endpoints

- `POST /api/ai/reply`
- `GET /api/ai/history`
- `GET /api/patients/{patient_id}/essential`
- `POST /api/sync/events`
- `GET /api/auth/me` returns the resolved chatbot scope.

## Reply language state

- Dashboard language is stored per chatbot namespace as the default reply language.
- Explicit English or Bangla requests override the dashboard and persist in that namespace.
- A dashboard language switch resets the explicit override.
- Language state never changes patient, account, role or system scope.
