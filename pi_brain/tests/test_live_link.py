import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from wheelchair_brain.live_link import Hub, crc16, seal, verify


class LiveLinkHubTests(unittest.TestCase):
    def test_crc_matches_javascript_vector(self):
        # Same value printed by dashboard tests/test_live_link.js CRC_VECTOR.
        self.assertEqual(crc16('{"a":1}'), 0x7299)

    def test_seal_verify_unicode_and_float(self):
        packet = seal({"v": 1, "type": "telemetry", "session": "x", "seq": 1,
                       "ts": 1, "payload": {"motion": "Stopped — obstacle ahead", "temp": 36.5}})
        self.assertTrue(verify(packet))
        packet["payload"]["temp"] = 99.9
        self.assertFalse(verify(packet))

    def test_snapshot_carries_merged_state_and_seq(self):
        hub = Hub(session="t1")
        hub.publish({"hr": 75, "spo2": 97})
        hub.publish({"hr": 76})
        snap = hub.snapshot()
        self.assertEqual(snap["seq"], 2)
        self.assertEqual(snap["payload"], {"hr": 76, "spo2": 97})
        self.assertTrue(verify(snap))

    def test_hello_replays_only_missed(self):
        hub = Hub(session="t2")
        for hr in (70, 71, 72, 73):
            hub.publish({"hr": hr})
        hello = seal({"v": 1, "type": "hello", "session": "t2", "seq": 0, "ts": 1, "lastSeq": 2})
        replay = hub.handle(hello)
        self.assertEqual([p["seq"] for p in replay], [3, 4])

    def test_resend_and_ack_and_ping(self):
        hub = Hub(session="t3")
        for hr in (70, 71, 72):
            hub.publish({"hr": hr})
        resend = seal({"v": 1, "type": "resend", "session": "t3", "seq": 0, "ts": 1, "fromSeq": 2})
        self.assertEqual([p["seq"] for p in hub.handle(resend)], [2, 3])
        ack = seal({"v": 1, "type": "ack", "session": "t3", "seq": 0, "ts": 1, "ackSeq": 3})
        self.assertEqual(hub.handle(ack), [])
        self.assertEqual(hub.last_ack, 3)
        ping = seal({"v": 1, "type": "ping", "session": "t3", "seq": 0, "ts": 12345})
        pong = hub.handle(ping)[0]
        self.assertEqual(pong["type"], "pong")
        self.assertEqual(pong["echo"], 12345)

    def test_gap_beyond_buffer_and_new_session_snapshot(self):
        hub = Hub(session="t4", buffer_size=3)
        for i in range(10):
            hub.publish({"hr": 60 + i})
        hello = seal({"v": 1, "type": "hello", "session": "t4", "seq": 0, "ts": 1, "lastSeq": 0})
        reply = hub.handle(hello)
        self.assertEqual(len(reply), 1)
        self.assertEqual(reply[0]["type"], "snapshot")
        self.assertEqual(reply[0]["payload"]["hr"], 69)
        stranger = seal({"v": 1, "type": "hello", "session": "other", "seq": 0, "ts": 1, "lastSeq": 9})
        self.assertEqual(hub.handle(stranger)[0]["type"], "snapshot")

    def test_corrupt_control_ignored(self):
        hub = Hub(session="t5")
        hub.publish({"hr": 70})
        hello = seal({"v": 1, "type": "hello", "session": "t5", "seq": 0, "ts": 1, "lastSeq": 0})
        hello["lastSeq"] = 99
        self.assertEqual(hub.handle(hello), [])


if __name__ == "__main__":
    unittest.main()
