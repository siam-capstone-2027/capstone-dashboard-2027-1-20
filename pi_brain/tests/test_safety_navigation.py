import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wheelchair_brain.config import load_config
from wheelchair_brain.navigation import Navigator
from wheelchair_brain.safety import SafetyEvaluator


def telemetry(**overrides):
    base = {
        "temperature_c": 36.5,
        "heart_rate_bpm": 78,
        "spo2_percent": 97,
        "tilt_deg": 4.0,
        "shake": 5.0,
        "heading_deg": 90.0,
        "obstacle_cm": {"front": 120, "left": 130, "right": 128},
        "gps": {"valid": True, "lat": 23.810300, "lon": 90.412500, "satellites": 9, "hdop": 1.2},
        "hall_pulses": {"left": 1000, "right": 1000},
        "emergency_stop": False,
    }
    base.update(overrides)
    return base


class SafetyTests(unittest.TestCase):
    def test_emergency_stop_beats_obstacle(self):
        evaluator = SafetyEvaluator()
        result = evaluator.evaluate(
            telemetry(emergency_stop=True, obstacle_cm={"front": 10, "left": 90, "right": 90})
        )
        self.assertEqual(result.code, "EMERGENCY_STOP")
        self.assertFalse(result.movement_allowed)

    def test_obstacle_hysteresis(self):
        evaluator = SafetyEvaluator()
        blocked = evaluator.evaluate(telemetry(obstacle_cm={"front": 22, "left": 90, "right": 90}))
        self.assertEqual(blocked.code, "OBSTACLE_STOP")
        still_blocked = evaluator.evaluate(telemetry(obstacle_cm={"front": 33, "left": 90, "right": 90}))
        self.assertEqual(still_blocked.code, "OBSTACLE_STOP")
        cleared = evaluator.evaluate(telemetry(obstacle_cm={"front": 40, "left": 90, "right": 90}))
        self.assertEqual(cleared.code, "SYSTEM_NORMAL")

    def test_priority_order(self):
        evaluator = SafetyEvaluator()
        fall = evaluator.evaluate(telemetry(tilt_deg=28, shake=35, spo2_percent=80))
        self.assertEqual(fall.code, "FALL_LIKE_MOTION")
        spo2 = evaluator.evaluate(telemetry(spo2_percent=86, heart_rate_bpm=130))
        self.assertEqual(spo2.code, "SPO2_LOW")
        medicine = evaluator.evaluate(telemetry(), medicine_due=True)
        self.assertEqual(medicine.code, "MEDICINE_REMINDER")


class NavigationTests(unittest.TestCase):
    def setUp(self):
        self.config = load_config(Path(__file__).resolve().parents[1] / "config.example.json")

    def test_dead_reckoning_east_with_hall_pulses(self):
        navigator = Navigator(self.config)
        navigator.update(telemetry())
        moved = telemetry(
            gps={"valid": False, "lat": 0.0, "lon": 0.0, "satellites": 0, "hdop": 9.9},
            hall_pulses={"left": 1100, "right": 1100},
            heading_deg=90.0,
        )
        pose = navigator.update(moved)
        self.assertAlmostEqual(pose.x_m, 1.0, places=2)
        self.assertAlmostEqual(pose.y_m, 0.0, places=2)
        self.assertEqual(pose.source, "dead_reckoning")

    def test_qr_marker_correction(self):
        navigator = Navigator(self.config)
        pose = navigator.update(
            telemetry(gps={"valid": False, "lat": 0.0, "lon": 0.0, "satellites": 0, "hdop": 9.9}),
            qr_marker={"id": "SAFE_SPACE_01"},
        )
        self.assertEqual(pose.x_m, 6.0)
        self.assertEqual(pose.y_m, 4.0)
        self.assertGreaterEqual(pose.confidence, 0.98)
        guidance = navigator.guidance(movement_allowed=True)
        self.assertEqual(guidance.action, "arrived")

    def test_low_confidence_stops_guidance(self):
        navigator = Navigator(self.config)
        navigator.update(telemetry())
        for step in range(80):
            navigator.update(
                telemetry(
                    gps={"valid": False, "lat": 0.0, "lon": 0.0, "satellites": 0, "hdop": 9.9},
                    hall_pulses={"left": 1000 + step * 10, "right": 1000 + step * 10},
                )
            )
        guidance = navigator.guidance(movement_allowed=True)
        self.assertEqual(guidance.action, "stop")
        self.assertEqual(guidance.reason, "low_position_confidence")

    def test_guidance_goes_toward_safe_space(self):
        navigator = Navigator(self.config)
        navigator.update(telemetry(heading_deg=56.0))
        guidance = navigator.guidance(movement_allowed=True)
        self.assertEqual(guidance.action, "go")
        self.assertGreater(guidance.linear_mps, 0)
        self.assertLessEqual(guidance.linear_mps, 0.25)


if __name__ == "__main__":
    unittest.main()
