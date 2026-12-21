import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

PI_BRAIN_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PI_BRAIN_DIR))

import train_models
from wheelchair_brain.brain import WheelchairBrain
from wheelchair_brain.config import load_config
from wheelchair_brain.ml_models import ScreeningModels


def telemetry(**overrides):
    base = {
        "type": "telemetry",
        "version": 1,
        "seq": 1,
        "temperature_c": 36.5,
        "heart_rate_bpm": 78,
        "spo2_percent": 97,
        "tilt_deg": 4.0,
        "shake": 5.0,
        "heading_deg": 56.0,
        "obstacle_cm": {"front": 120, "left": 130, "right": 128},
        "gps": {"valid": True, "lat": 23.810300, "lon": 90.412500, "satellites": 9, "hdop": 1.2},
        "hall_pulses": {"left": 1000, "right": 1000},
        "emergency_stop": False,
        "fallback_mode": False,
        "pi_heartbeat_age_ms": 200,
    }
    base.update(overrides)
    return base


class MlTests(unittest.TestCase):
    def test_default_model_labels_are_approved_only(self):
        models = ScreeningModels()
        normal = models.predict_all(telemetry())
        self.assertEqual(normal["vitals"]["label"], "normal")
        self.assertEqual(normal["fall_motion"]["label"], "normal_movement")
        attention = models.predict_all(
            telemetry(temperature_c=39.2, heart_rate_bpm=118, spo2_percent=86, tilt_deg=30, shake=38)
        )
        self.assertEqual(attention["vitals"]["label"], "needs_attention")
        self.assertEqual(attention["fall_motion"]["label"], "fall_like")

    def test_training_writes_simulated_files_and_metrics(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            metrics = train_models.train_all(Path(temp_dir), vitals_rows=500, fall_rows=400)
            self.assertTrue(metrics["simulated_data_only"])
            self.assertEqual(metrics["vitals"]["test_rows"], 100)
            self.assertEqual(metrics["fall_motion"]["test_rows"], 80)
            self.assertIn("held out simulated test rows", metrics["vitals"]["denominator"])
            self.assertIn("inflated", metrics["limit_note"])
            self.assertTrue((Path(temp_dir) / "data" / "simulated_vitals_dataset.csv").exists())
            self.assertTrue((Path(temp_dir) / "models" / "vitals_model.json").exists())
            saved = json.loads((Path(temp_dir) / "models" / "metrics.json").read_text())
            self.assertTrue(saved["simulated_data_only"])


class BrainTests(unittest.TestCase):
    def setUp(self):
        self.config = load_config(PI_BRAIN_DIR / "config.example.json")
        self.config["companion"]["use_cloud"] = False

    def test_normal_safe_space_request(self):
        brain = WheelchairBrain(config=self.config, base_dir=PI_BRAIN_DIR)
        result = brain.process_telemetry(telemetry(), go_to_safe_space=True)
        self.assertEqual(result["safety"]["code"], "SYSTEM_NORMAL")
        self.assertEqual(result["navigation"]["action"], "go")
        self.assertEqual(result["move_request"]["mode"], "safe_space")
        self.assertTrue(result["pi_status"]["heartbeat"])

    def test_obstacle_produces_stop_request(self):
        brain = WheelchairBrain(config=self.config, base_dir=PI_BRAIN_DIR)
        result = brain.process_telemetry(
            telemetry(obstacle_cm={"front": 20, "left": 90, "right": 90}),
            go_to_safe_space=True,
        )
        self.assertEqual(result["safety"]["code"], "OBSTACLE_STOP")
        self.assertEqual(result["move_request"]["mode"], "stop")
        self.assertEqual(result["move_request"]["linear_mps"], 0.0)

    def test_fallback_latch_blocks_resume_until_person_confirms(self):
        brain = WheelchairBrain(config=self.config, base_dir=PI_BRAIN_DIR)
        brain.process_telemetry(telemetry(), go_to_safe_space=True)

        fallback = brain.process_telemetry(
            telemetry(seq=2, fallback_mode=True, pi_heartbeat_age_ms=4200),
            go_to_safe_space=True,
        )
        self.assertTrue(fallback["fallback"]["resume_required"])
        self.assertEqual(fallback["navigation"]["reason"], "fallback_resume_confirmation_required")
        self.assertEqual(fallback["move_request"]["linear_mps"], 0.0)

        fresh_without_person = brain.process_telemetry(
            telemetry(seq=3, fallback_mode=False, pi_heartbeat_age_ms=200),
            go_to_safe_space=True,
        )
        self.assertTrue(fresh_without_person["fallback"]["resume_required"])
        self.assertEqual(fresh_without_person["navigation"]["action"], "stop")

        resumed = brain.process_telemetry(
            telemetry(seq=4, fallback_mode=False, pi_heartbeat_age_ms=180),
            go_to_safe_space=True,
            resume_confirmed_by_person=True,
        )
        self.assertFalse(resumed["fallback"]["resume_required"])
        self.assertTrue(resumed["fallback"]["resume_confirmed"])
        self.assertEqual(resumed["navigation"]["action"], "go")

    def test_person_confirm_rejected_while_fallback_still_active(self):
        brain = WheelchairBrain(config=self.config, base_dir=PI_BRAIN_DIR)
        brain.process_telemetry(telemetry(fallback_mode=True, pi_heartbeat_age_ms=4200))
        self.assertFalse(brain.confirm_resume(True))
        self.assertTrue(brain.resume_required)

    def test_esp32_role_is_alert_only(self):
        brain = WheelchairBrain(config=self.config, base_dir=PI_BRAIN_DIR)
        result = brain.process_telemetry(telemetry(), go_to_safe_space=True)
        self.assertEqual(result["fallback"]["esp32_role"], "communication_and_alert_only")
        self.assertFalse(result["fallback"]["esp32_can_move_chair"])

    def test_heartbeat_message(self):
        brain = WheelchairBrain(config=self.config, base_dir=PI_BRAIN_DIR)
        heartbeat = brain.heartbeat_message()
        self.assertEqual(heartbeat["type"], "pi_heartbeat")
        self.assertTrue(heartbeat["heartbeat"])


class CliTests(unittest.TestCase):
    def test_simulate_cli_runs(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            log_file = Path(temp_dir) / "demo_log.csv"
            completed = subprocess.run(
                [
                    sys.executable,
                    str(PI_BRAIN_DIR / "run_brain.py"),
                    "--simulate",
                    "--steps",
                    "3",
                    "--no-cloud",
                    "--log-file",
                    str(log_file),
                ],
                cwd=PI_BRAIN_DIR,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
            self.assertEqual(completed.returncode, 0, completed.stderr)
            self.assertIn("Pi brain simulate demo", completed.stdout)
            self.assertIn("simulation evidence only", completed.stdout)
            self.assertTrue(log_file.exists())


if __name__ == "__main__":
    unittest.main()
