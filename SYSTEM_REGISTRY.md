# System and Device Registry

## Identity rule

- One wheelchair system has one shared `SYSTEM_ID`.
- Current system: `WC-2027.1.20-001`.
- Raspberry Pi component: `PI-WC-2027.1.20-001`.
- ESP32 component: `ESP32-WC-2027.1.20-001`.
- Arduino Mega component: `MEGA-WC-2027.1.20-001`.
- The same `SYSTEM_ID` is present in Pi, ESP32 and Mega code and config examples.
- Each board keeps its own unique `COMPONENT_ID`.
- IDs are identifiers. They are not passwords or secrets.

## Manual admin enrollment

- Sign in to the dashboard as admin.
- Open **System Registry and Manual Enrollment**.
- Enroll the wheelchair system with name, status, assigned patient and notes.
- Enroll each board with component type, component ID, serial number, model, firmware version, status and patient assignment.
- Optionally create the board device account during component enrollment.
- Duplicate system ID, component ID, serial number and duplicate active board type are rejected.
- A component patient must match the system patient.

## Care-circle enrollment

- Admin enters patient, doctor, caregiver and relatives manually.
- Every person receives a login account in the same transaction.
- Patient conditions, allergies, age, sex, blood group and district are stored.
- Doctor specialty and hospital are stored.
- Caregiver training level is stored.
- Relative relationship is stored.
- Extra relatives are stored in the care-circle registry.
- If any person or account fails, the whole enrollment rolls back.
- The patient can be assigned to the wheelchair during enrollment.

## Device authentication

- Device account stores `system_id`, `component_id`, patient assignment and role.
- Backend checks account, registered component, active status, system and patient.
- Telemetry and sync reject system, component or patient mismatch.
- Last-seen time updates after valid device telemetry.
- Passwords stay hashed. Config templates contain no real secrets.

## API

- `GET /api/admin/systems` — admin only.
- `POST /api/admin/systems` — admin manual system enrollment.
- `POST /api/admin/systems/{system_id}/components` — admin manual component enrollment.
- `POST /api/admin/care-circle` — admin patient and care-circle enrollment.
- `GET /api/systems/{system_id}` — admin or linked care-circle/device user.
- `GET /api/wheelchair` — assignment plus registry and components.

## Config templates

- Pi: `pi_brain/config.example.json` identity section.
- ESP32: `esp32_fallback/config.example.h`.
- Mega: `firmware/mega_wheelchair/config.example.h`.
- Copy examples to private config files before adding real passwords or tokens.
