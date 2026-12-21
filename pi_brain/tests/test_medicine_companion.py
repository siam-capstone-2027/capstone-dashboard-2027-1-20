import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wheelchair_brain.companion import CompanionService, local_reply
from wheelchair_brain.logging_setup import redact_secrets
from wheelchair_brain.medicine import MedicineEntry, MedicineSchedule


class FakeCloud:
    def __init__(self, reply="Cloud companion reply.", fail=False):
        self.reply_text = reply
        self.fail = fail
        self.calls = 0

    def companion_reply(self, message, context):
        self.calls += 1
        if self.fail:
            raise RuntimeError("cloud down")
        return self.reply_text


class MedicineTests(unittest.TestCase):
    def test_due_window_and_no_repeat(self):
        schedule = MedicineSchedule([MedicineEntry("Medicine A", "08:00", window_minutes=30)])
        now = datetime(2026, 12, 20, 8, 10, tzinfo=timezone.utc)
        due = schedule.check_and_mark(now)
        self.assertEqual(len(due), 1)
        self.assertEqual(schedule.check_and_mark(now), [])
        self.assertIn("prescription schedule", due[0].reminder_text())

    def test_not_due_outside_window(self):
        schedule = MedicineSchedule([MedicineEntry("Medicine A", "08:00", window_minutes=30)])
        now = datetime(2026, 12, 20, 9, 0, tzinfo=timezone.utc)
        self.assertEqual(schedule.due_entries(now), [])

    def test_next_entry(self):
        schedule = MedicineSchedule(
            [MedicineEntry("Medicine A", "08:00"), MedicineEntry("Medicine B", "20:00")]
        )
        now = datetime(2026, 12, 20, 9, 0, tzinfo=timezone.utc)
        entry, when = schedule.next_entry(now)
        self.assertEqual(entry.name, "Medicine B")
        self.assertEqual(when.hour, 20)


class CompanionTests(unittest.TestCase):
    def test_critical_message_stays_local(self):
        cloud = FakeCloud()
        service = CompanionService(nvidia_client=cloud, use_cloud=True)
        result = service.reply("I have chest pain", {"safety": {"code": "SYSTEM_NORMAL", "severity": "normal"}})
        self.assertEqual(result["source"], "local_safety")
        self.assertEqual(cloud.calls, 0)
        self.assertIn("urgent", result["reply"].lower())

    def test_movement_request_refused_locally(self):
        cloud = FakeCloud()
        service = CompanionService(nvidia_client=cloud, use_cloud=True)
        result = service.reply("Turn left and go faster", {"safety": {"severity": "normal"}})
        self.assertEqual(result["source"], "local_safety")
        self.assertEqual(cloud.calls, 0)
        self.assertIn("cannot change direction", result["reply"])

    def test_dose_and_diagnosis_refused(self):
        self.assertIn("cannot change medicine dose", local_reply("Can I take double dose?"))
        self.assertIn("cannot diagnose", local_reply("Please diagnose me"))

    def test_cloud_used_for_normal_chat(self):
        cloud = FakeCloud()
        service = CompanionService(nvidia_client=cloud, use_cloud=True)
        result = service.reply("Hello", {"safety": {"severity": "normal"}})
        self.assertEqual(result["source"], "nvidia_hosted_api")
        self.assertEqual(cloud.calls, 1)

    def test_cloud_failure_falls_back(self):
        cloud = FakeCloud(fail=True)
        service = CompanionService(nvidia_client=cloud, use_cloud=True)
        result = service.reply("Hello", {"safety": {"severity": "normal"}})
        self.assertEqual(result["source"], "local_fallback")
        self.assertIn("Hello", result["reply"])

    def test_secret_redaction(self):
        fake_key = "nvapi-" + "abc123secret"
        text = redact_secrets(f"key {fake_key} and Bearer {fake_key}")
        self.assertNotIn("abc123secret", text)
        self.assertIn("[REDACTED]", text)


if __name__ == "__main__":
    unittest.main()
