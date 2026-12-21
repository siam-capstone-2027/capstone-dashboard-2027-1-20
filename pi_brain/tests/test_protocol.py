import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wheelchair_brain.protocol import (
    ProtocolError,
    SequenceTracker,
    build_move_request,
    build_pi_heartbeat,
    build_pi_status,
    crc16_ccitt_false,
    decode_line,
    encode_message,
)


class ProtocolTests(unittest.TestCase):
    def test_crc_known_vector(self):
        self.assertEqual(crc16_ccitt_false(b"123456789"), 0x29B1)

    def test_encode_decode_round_trip(self):
        message = build_move_request(88, "safe_space", 0.25, 0.0)
        decoded = decode_line(encode_message(message))
        self.assertEqual(decoded["type"], "move_request")
        self.assertEqual(decoded["seq"], 88)
        self.assertIn("crc", decoded)

    def test_tampered_line_fails_crc(self):
        line = encode_message(build_pi_status(89, "normal", False, "System normal"))
        tampered = line.replace("normal", "emergency")
        with self.assertRaises(ProtocolError):
            decode_line(tampered)

    def test_bad_json_fails(self):
        with self.assertRaises(ProtocolError):
            decode_line("not json")

    def test_pi_status_has_heartbeat_fields(self):
        status = build_pi_status(
            90,
            "needs_attention",
            False,
            "Fallback recovery. Person confirmation needed.",
            uptime_ms=12345,
            fallback_mode_seen=True,
            resume_required=True,
        )
        decoded = decode_line(encode_message(status))
        self.assertTrue(decoded["heartbeat"])
        self.assertEqual(decoded["uptime_ms"], 12345)
        self.assertTrue(decoded["resume_required"])

    def test_pi_heartbeat_message(self):
        heartbeat = build_pi_heartbeat(91, uptime_ms=13000, resume_required=True)
        decoded = decode_line(encode_message(heartbeat))
        self.assertEqual(decoded["type"], "pi_heartbeat")
        self.assertTrue(decoded["heartbeat"])

    def test_old_sequence_ignored(self):
        tracker = SequenceTracker()
        self.assertTrue(tracker.accept({"type": "telemetry", "seq": 10}))
        self.assertFalse(tracker.accept({"type": "telemetry", "seq": 10}))
        self.assertFalse(tracker.accept({"type": "telemetry", "seq": 9}))
        self.assertTrue(tracker.accept({"type": "telemetry", "seq": 11}))


if __name__ == "__main__":
    unittest.main()
