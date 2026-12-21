# Raspberry Pi Brain

Group 2027.1.20 autonomous wheelchair clean rebuild.

This package runs on a laptop for tests. It also runs on Raspberry Pi 4 and Raspberry Pi 5 for hardware work.

Mega owns sensors and actuators. Pi owns processing and decisions. ESP32 is fallback communication and alert only.

## Safety boundary

- Mega has the final safety veto.
- Pi can request movement. Mega can reject movement.
- Companion cannot command movement.
- Companion cannot diagnose.
- Companion cannot prescribe or change dose.
- ML cannot override emergency stop or obstacle stop.
- Medicine reminders use schedule rules only.
- ESP32 can request STOP only.
- ESP32 cannot move the chair.
- ESP32 cannot steer the chair.
- ESP32 cannot clear emergency stop.
- ESP32 is not a second motor controller in this build.

Safety priority is emergency stop, obstacle stop, fall-like motion, low SpO2, heart rate attention, temperature attention, medicine reminder and system normal.

## What is inside

- `wheelchair_brain/protocol.py` has CRC, JSON line encode, JSON line decode and sequence tracking.
- `wheelchair_brain/safety.py` has prototype safety ranges and obstacle hysteresis.
- `wheelchair_brain/navigation.py` has GPS, heading, hall distance, QR correction, dead reckoning and low-confidence stop.
- `wheelchair_brain/medicine.py` has schedule reminder rules.
- `wheelchair_brain/companion.py` has NOVA local replies and guarded request handling.
- `wheelchair_brain/voice.py` has NOVA wake phrase, Bangla and English detection, Whisper input hook, Piper output hook and one shared woman voice profile.
- `wheelchair_brain/nvidia_client.py` has optional NVIDIA hosted reply support.
- `wheelchair_brain/ml_models.py` has vitals screening and fall-like motion screening.
- `wheelchair_brain/logging_setup.py` has CSV event logging with secret redaction.
- `wheelchair_brain/brain.py` joins every part into one Pi decision flow.
- `run_brain.py` runs simulate mode or Mega serial mode.
- `train_models.py` creates simulated datasets and trains screening models.
- `config.example.json` has safe example settings with no real secrets.
- `tests/` has the unittest suite.

Navigation does not use Wi-Fi fingerprinting. This build has no LiDAR.

## Beginner run on laptop

Step 1. Open a terminal inside the `pi_brain` folder.

Step 2. Train the simulated models.

```bash
python train_models.py
```

Step 3. Run the simulation demo.

```bash
python run_brain.py --simulate --no-cloud
```

Step 4. Run the tests.

```bash
python -m unittest discover -s tests -v
```

The demo shows normal movement, obstacle stop, fever attention, low SpO2 attention, fall-like motion, emergency stop priority, ESP32 fallback mode, fresh heartbeat without person resume, person confirms resume, QR safe space correction and a critical patient message.

## Chat test

```bash
python run_brain.py --simulate --no-cloud --chat "How am I?"
```

Critical messages always use local safety reply. Movement requests always use local refusal reply. Diagnosis requests always use local refusal reply. Dose change requests always use local refusal reply.

## Optional NVIDIA hosted reply

Hosted reply is optional. Local fallback always works.

Generate your own NVIDIA API key inside your NVIDIA account. Copy the exact free model ID from your account because model IDs can change.

Never send the key in chat. Never put the key in GitHub, Drive, a screenshot or a public dashboard.

### Windows PowerShell temporary setting

```powershell
$env:NVIDIA_API_KEY="paste-your-key-here"
$env:NVIDIA_MODEL="paste-exact-free-model-id-here"
python run_brain.py --simulate
```

### Raspberry Pi temporary setting

```bash
export NVIDIA_API_KEY="paste-your-key-here"
export NVIDIA_MODEL="paste-exact-free-model-id-here"
python3 run_brain.py --simulate
```

### Local env file setting

Create a local `.env` file inside `pi_brain` with these two lines.

```text
NVIDIA_API_KEY=paste-your-key-here
NVIDIA_MODEL=paste-exact-free-model-id-here
```

Keep `.env` private. The logger redacts key shaped text. The key is still a secret and must stay out of shared files.

## Run with Mega serial on Raspberry Pi

Install pyserial on the Pi first.

```bash
pip install pyserial
```

Connect Mega to Pi with USB serial. Then run:

```bash
python3 run_brain.py --serial /dev/ttyACM0 --go-to-safe-space
```

If pyserial is missing then the program prints a clear install message and stops. It does not crash with a long traceback.

Pi sends `pi_status` after telemetry. Pi also sends `pi_heartbeat` every 250 ms by default. Mega uses Pi message arrival time to report `pi_heartbeat_age_ms` to ESP32.

## ESP32 fallback behaviour

Normal mode:

- ESP32 listens to the Mega telemetry mirror.
- ESP32 stores latest telemetry.
- ESP32 publishes status when configured.
- ESP32 sends no movement command.

Pi failure mode:

- ESP32 enters fallback alert mode after Pi heartbeat age passes 3000 ms.
- ESP32 keeps showing last known vitals, GPS, battery and Mega state.
- ESP32 raises local alert when fitted.
- ESP32 sends family alert when Wi-Fi service is configured and internet is available.
- ESP32 can send STOP to Mega.
- ESP32 cannot start movement.
- ESP32 cannot steer.
- ESP32 cannot clear emergency stop.

Recovery mode:

- Fresh Pi heartbeat alone does not resume safe-space movement.
- A person must check the chair and confirm resume.
- Pi safe-space movement stays cancelled until fresh heartbeat returns and person confirmation is given.

Person confirmation command after checking the chair in person:

```bash
python3 run_brain.py --serial /dev/ttyACM0 --go-to-safe-space --resume-confirmed
```

Use `--resume-confirmed` only after a person checks the chair. Do not leave it as a permanent default in a startup script.

## Config guide

Copy `config.example.json` to `config.json` for your own settings. Then run with `--config config.json`.

Important settings:

- `thresholds` has prototype screening ranges.
- `navigation.origin_lat` and `navigation.origin_lon` set the local map origin.
- `navigation.meters_per_pulse` must be measured from the real wheel and hall sensor setup.
- `navigation.safe_space` must be surveyed for the real safe space.
- `navigation.qr_markers` maps marker IDs to surveyed local positions.
- `medicine_schedule` must copy the prescription schedule exactly.
- `fallback.heartbeat_interval_ms` controls Pi heartbeat timing.
- `fallback.pi_failure_threshold_ms` should stay at 3000 unless the whole team changes the protocol.
- `nvidia.model` must match a free model ID from the user account.
- `serial.port` is usually `/dev/ttyACM0` on Raspberry Pi.

Prototype ranges are screening ranges. They are not clinical alarm limits.

## ML training and limits

Training command:

```bash
python train_models.py
```

Generated files:

- `data/simulated_vitals_dataset.csv`
- `data/simulated_fall_motion_dataset.csv`
- `models/vitals_model.json`
- `models/fall_model.json`
- `models/metrics.json`

Vitals output labels are only `normal` and `needs_attention`.

Fall motion output labels are only `normal_movement` and `fall_like`.

Every generated row has `simulated` set to 1. Every generated row has source set to `simulated_clean_rebuild_v1`.

Metrics name the held out simulated test denominator. Simulated accuracy is inflated compared with real patient use. It is not patient proof.

Real data needs consent, ethics clearance and de-identification before training or sharing.

## Evidence limits

Simulation evidence is not hardware evidence.

This package does not prove real MAX30102 accuracy. It does not prove real MLX90614 accuracy. It does not prove real MPU6050 behaviour. It does not prove GPS accuracy indoors. It does not prove motor safety with a person on the chair.

Keep simulation evidence, bench evidence and hardware evidence separate in the report.


## NOVA voice

- Chatbot name is NOVA
- Bangla name is নোভা
- Wake phrase is NOVA
- Bangla and English share `nova_woman_v1`
- USB microphone is first choice
- I2S microphone is second choice
- Speaker needs amplifier or USB speaker
- Voice hardware is not verified yet
- Full guide is `../docs/NOVA_VOICE.md`
