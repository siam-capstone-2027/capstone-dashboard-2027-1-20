# Smart Wheelchair Dashboard — Group 2027.1.20

Static GitHub Pages dashboard for the AIUB capstone project
**Smart Wheelchair for Safe Navigation and Remote Biomedical Monitoring**, with NOVA companion.

Faculty can open the page in any browser, use Overview, Patient Care,
Simulation and System views, and chat with NOVA in English, Bangla or Roman
Bangla. Browser simulation needs no backend and no API key.

Connection setup is automatic from `config.json`, `js/config.js` and backend
discovery at `/api/connection/config`. Normal use needs no URL entry. See
`CONNECTION_SETUP.md`.

## What is inside

- `index.html` — grouped Overview, Patient Care, Simulation and System views
- `config.json` — deployment connection settings, no secrets
- `js/config.js` — central defaults, validation and backend discovery
- `js/views.js` — grouped views and role-aware visibility
- `css/styles.css` — restrained clinical styling, responsive light and dark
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

Run every JavaScript test in `tests/` and backend tests in `backend/tests/`.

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
