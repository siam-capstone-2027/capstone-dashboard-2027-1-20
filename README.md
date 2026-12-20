# Autonomous Wheelchair Dashboard — Group 2027.1.20

Static GitHub Pages dashboard for the AIUB capstone project
**Autonomous Wheelchair for Safe Navigation and Remote Biomedical Monitoring**.

Faculty can open the page in any browser, change the vitals simulator values,
and chat with the companion AI in English, Bangla or Roman Bangla.
No backend and no API key. Everything runs in the browser.

## What is inside

- `index.html` — dashboard page: status cards, vitals simulator with chart,
  alerts, medicine reminder, project information, companion chat panel
- `css/styles.css` — clean professional styling, responsive
- `js/companion.js` — companion AI engine: guardrails first, context yes/no,
  name and likes memory, dynamic unknown-question answers, never a dead end
- `js/phrases.js` — phrase database: 20,851 phrases (existing 16,254-row
  companion dataset plus expanded basic question and phrase sets)
- `js/app.js` — dashboard wiring: simulator, chart, alerts, chat
- `tests/test_companion.js` — automated tests

## Honest limits

- Dataset is simulated at this stage. Simulated records, not real individuals.
- Screening only, not diagnosis. No dose change.
- Emergency stop first priority, obstacle check second.
- Raspberry Pi 5 voice hardware test is still pending.
- Music, phone calls and door opening are not switched on yet. The companion
  says so honestly and offers a family update or a joke instead.

## Test locally

```bash
node tests/test_companion.js
python3 -m http.server 8000
# open http://localhost:8000
```

Expected test result: 50 passed, 0 failed.

## Deploy to GitHub Pages

1. Create a new GitHub repository, for example `wheelchair-dashboard`.
2. Upload every file in this folder to the repository root.
   `index.html` must sit at the root.
3. Open repository **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Choose branch `main` and folder `/ (root)`. Save.
6. Wait about one minute. GitHub shows the live URL, like
   `https://<username>.github.io/wheelchair-dashboard/`
7. Open the URL and test: change temperature to 39, then ask
   `how is my condition` in the chat.

Command line alternative:

```bash
git init
git add .
git commit -m "Wheelchair dashboard with companion AI"
git branch -M main
git remote add origin https://github.com/<username>/wheelchair-dashboard.git
git push -u origin main
```

Then do steps 3 to 7 above.

## NOVA prescription update

- NOVA companion chat with Bangla/English and dark/light controls.
- Realistic simulated patients: Farida Begum, Monir Hossain and Rokeya Sultana.
- Actual medication routines, simulated doctor prescriptions, live condition comparison against prescription targets, and a Raspberry Pi connect panel.
- Prescription PDF upload stays pending verification until a doctor verifies or rejects it; it does not change medication automatically.
- Roles (Doctor, Patient, Caregiver, Relative), patients, data sources, movement controls and simulation presets update the dashboard in real time.
- Compressed patient database files and local zip archives are excluded from this repository.

Tests: node tests/test_companion.js; node tests/test_dashboard_sync.js; node tests/test_simulation.js; python3 -m unittest discover -s backend/tests
