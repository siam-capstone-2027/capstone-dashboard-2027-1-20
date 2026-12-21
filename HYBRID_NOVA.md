# Hybrid Cloud and On-Device NOVA

- Full dataset and backend stay cloud based.
- Only essential patient data is cached on Pi or dashboard device.
- Cached data: profile, verified prescription, medications, doctor, caregiver, relative, allergies, reminders, recent context, emergency info and voice config.
- Cloud AI is tried first when online with a 1.2 second timeout.
- On-device NOVA answers immediately when internet or cloud fails.
- Identity, tone and recent conversation context stay the same.
- Whisper speech recognition always runs on Pi.
- Piper speech always runs on Pi.
- Offline chat, events, reminders, telemetry and pending prescription items enter a durable queue.
- Browser online event, WebSocket reconnect and Pi reconnect watcher trigger sync immediately.
- Event IDs make sync idempotent. Duplicates are stored once.
- Failed sync keeps items queued and increments retry count.
- Verified prescription always wins. Pending local data never replaces it.
- Dashboard header shows Cloud AI, On-device AI, Syncing or Synced.
- Safety, emergency, diagnosis, dose and movement requests stay local.
- No OCR is included in this update.

## NOVA reply language

- Selected dashboard language is NOVA's default reply language.
- Bangla dashboard means natural Bangla replies even when the user types English or Roman Bangla.
- English dashboard means English replies even when the user types Bangla.
- An explicit request such as "English e bolo", "Banglay bolo", "reply in English" or "বাংলায় বলো" overrides the dashboard.
- The explicit choice stays active for the conversation until the opposite request or a dashboard language switch.
- Switching dashboard language resets the explicit choice to the newly selected dashboard language.
- Local companion, cloud backend, hybrid fallback and Pi voice/TTS use the same dashboard, explicit and reply language state.
