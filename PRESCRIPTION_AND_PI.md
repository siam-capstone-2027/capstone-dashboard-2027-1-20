# Prescription and Raspberry Pi Guide

- Dashboard patients have verified simulated doctor prescriptions.
- Dataset patients with medication have verified simulated doctor prescription records.
- Actual medicine names, strengths, dose, timing, duration and instructions are shown.
- Uploaded PDF stays pending verification.
- Doctor or caregiver must confirm before reminders or NOVA update.
- NOVA never invents medicine or schedule.
- NOVA never diagnoses or changes dose.
- Live comparison gives safe reminders and escalation only.

## PDF reading

- Text PDFs in varied layouts are parsed locally.
- Patient, doctor, condition, medicine, strength, dose, frequency, timing, duration and instruction are extracted.
- Confidence, missing fields, patient mismatch and allergy or condition conflicts are shown.
- Scanned image PDFs need manual verification. Current parser returns a clear error instead of guessing.
- Handwriting is not verified.

## Raspberry Pi easy connect

- Copy project to Pi.
- Run `bash pi_brain/setup_pi.sh`.
- Pi discovery name becomes `nova-pi.local`.
- Dashboard backend default is `http://nova-pi.local:8000`.
- Dashboard WebSocket default is `ws://nova-pi.local:8765`.
- Secure token is saved in `~/.config/nova/token`.
- Pi client reconnects with backoff.
- SSE and WebSocket telemetry are supported by backend.

Hybrid cloud and on-device behaviour is documented in HYBRID_NOVA.md.
