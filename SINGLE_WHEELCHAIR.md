# Single Wheelchair Mode

- One wheelchair device: `WC-2027.1.20-001`
- One active assigned patient at a time
- Doctor, patient, caregiver and relative view the same assigned patient
- Role permissions change visible panels and actions only
- Normal patient switching is removed from the dashboard
- Assignment setup is visible only in Doctor view
- Backend assignment change requires doctor or admin token plus explicit confirmation
- Multi-patient dataset and backend patient APIs remain available for future expansion
- NOVA context, verified prescription, Live Link packets and hybrid essential cache carry device ID, patient ID and assignment version
- Mismatched device, patient or assignment version data is rejected
- Default simulated assignment is Farida Begum, `PT-2026-001`
- Backend endpoints: `GET /api/wheelchair`, `POST /api/wheelchair/assignment`
