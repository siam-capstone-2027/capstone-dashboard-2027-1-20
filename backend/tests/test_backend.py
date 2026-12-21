import json
import os
import socket
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["ALLOW_DEV_TOKENS"] = "1"

import app  # noqa: E402
from generate_dataset import generate  # noqa: E402


class BackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["ALLOW_DEV_TOKENS"] = "1"
        cls.tmp = tempfile.TemporaryDirectory()
        app.DB_PATH = Path(cls.tmp.name) / "patients.sqlite3"
        app.GZ_PATH = Path(cls.tmp.name) / "missing.gz"
        summary = generate(app.DB_PATH, count=1000, seed=42)
        assert summary["counts"]["patients"] == 1000
        cls.server = app.ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.tmp.cleanup()

    def call(self, method, path, token=None, data=None):
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}", method=method,
            data=json.dumps(data).encode() if data is not None else None,
            headers={"Content-Type": "application/json",
                     **({"Authorization": f"Bearer {token}"} if token else {})})
        try:
            with urllib.request.urlopen(req, timeout=5) as res:
                return res.status, json.loads(res.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def test_health_and_auth(self):
        self.assertEqual(self.call("GET", "/health")[0], 200)
        self.assertEqual(self.call("GET", "/api/summary")[0], 401)
        status, data = self.call("GET", "/api/summary", "dev-doctor-token")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(data["counts"]["patients"], 1000)
        self.assertTrue(data["simulated"])

    def test_connection_config_and_status(self):
        os.environ["DASHBOARD_SOURCE_MODE"] = "hardware"
        os.environ["PUBLIC_BACKEND_URL"] = "http://nova-pi.local:8000"
        os.environ["LIVE_LINK_URL"] = "ws://nova-pi.local:8765"
        try:
            status, data = self.call("GET", "/api/connection/config")
            self.assertEqual(status, 200)
            self.assertEqual(data["config"]["systemId"], app.SYSTEM_ID)
            self.assertEqual(data["config"]["sourceMode"], "hardware")
            self.assertEqual(data["config"]["backendUrl"], "http://nova-pi.local:8000")
            self.assertEqual(data["config"]["liveLinkUrl"], "ws://nova-pi.local:8765")
            self.assertEqual(data["config"]["componentIds"]["esp32"], "ESP32-WC-2027.1.20-001")
            self.assertTrue(data["status"]["backendReachable"])
            self.assertIn("telemetryFresh", data["status"])
            self.assertNotIn("token", str(data).lower())
            self.assertEqual(self.call("GET", "/api/connection/status")[0], 401)
            status, data = self.call("GET", "/api/connection/status", "dev-doctor-token")
            self.assertEqual(status, 200)
            self.assertEqual(data["role"], "doctor")
        finally:
            os.environ.pop("DASHBOARD_SOURCE_MODE", None)
            os.environ.pop("PUBLIC_BACKEND_URL", None)
            os.environ.pop("LIVE_LINK_URL", None)

    def test_patient_lookup_roles_and_privacy(self):
        status, patient = self.call("GET", "/api/patients/PAT-000001", "dev-doctor-token")
        self.assertEqual(status, 200)
        self.assertIn("doctor_name", patient)
        self.assertIn("caregiver_name", patient)
        self.assertIn("relative_name", patient)
        self.assertIn("medications", patient)
        self.assertEqual(self.call("GET", "/api/patients/PAT-000002", "dev-patient-token")[0], 403)
        status, relative = self.call("GET", "/api/patients/PAT-000001", "dev-relative-token")
        self.assertEqual(status, 200)
        self.assertNotIn("email", relative)

    def test_doctor_crud_and_medicine(self):
        status, patient = self.call("POST", "/api/patients", "dev-doctor-token",
                                    {"name": "Simulated Test Patient", "age": 70,
                                     "conditions": ["Hypertension"]})
        self.assertEqual(status, 201)
        self.assertEqual(self.call("POST", "/api/patients", "dev-patient-token", {})[0], 403)
        status, med = self.call("POST", f"/api/patients/{patient['public_id']}/medications",
                                "dev-doctor-token", {"medicine": "Amlodipine", "strength": "5 mg"})
        self.assertEqual(status, 201)
        self.assertIn("must not change dose", med["instruction"])
        status, updated = self.call("PATCH", f"/api/patients/{patient['public_id']}",
                                    "dev-caregiver-token", {"motion_status": "Moving forward"})
        self.assertEqual(status, 200)
        self.assertEqual(updated["motion_status"], "Moving forward")

    def test_telemetry_rest_and_history(self):
        status, event = self.call("POST", "/api/telemetry", "dev-caregiver-token",
                                  {"patient_id": "PAT-000001", "hr": 81, "spo2": 96,
                                   "temp_c": 36.8, "battery": 77,
                                   "motion_status": "Moving forward", "source": "simulation"})
        self.assertEqual(status, 201)
        status, history = self.call("GET", "/api/patients/PAT-000001/telemetry", "dev-doctor-token")
        self.assertEqual(status, 200)
        self.assertEqual(history["items"][0]["hr"], 81)

    def test_hybrid_cloud_ai_essential_and_sync_no_duplicate(self):
        status, ess = self.call("GET", "/api/patients/PAT-000001/essential", "dev-doctor-token")
        self.assertEqual(status, 200); self.assertEqual(ess["voice"]["whisper"], "local")
        self.assertEqual(ess["verified_prescription"]["status"], "verified")
        status, ai = self.call("POST", "/api/ai/reply", "dev-patient-token", {"message": "medicine time", "context": {"essential": ess}})
        self.assertEqual(status, 200); self.assertEqual(ai["source"], "cloud")
        payload = {"patient_id": "PAT-000001", "events": [{"id": "offline-1", "type": "chat", "payload": {"message": "hi"}}]}
        self.assertEqual(self.call("POST", "/api/sync/events", "dev-patient-token", payload)[1]["accepted"], ["offline-1"])
        self.assertEqual(self.call("POST", "/api/sync/events", "dev-patient-token", payload)[1]["accepted"], ["offline-1"])
        con = app.connect(); count = con.execute("SELECT COUNT(*) FROM sync_events WHERE id='offline-1'").fetchone()[0]; con.close()
        self.assertEqual(count, 1)

    def test_single_wheelchair_assignment_roles_same_patient(self):
        for token in ["dev-doctor-token","dev-patient-token","dev-caregiver-token","dev-relative-token"]:
            status,data=self.call("GET","/api/wheelchair",token)
            self.assertEqual(status,200);self.assertEqual(data["mode"],"single_wheelchair")
            self.assertEqual(data["assignment"]["patient_public_id"],"PAT-000001")
            self.assertEqual(data["patient"]["public_id"],"PAT-000001")
        self.assertEqual(self.call("POST","/api/wheelchair/assignment","dev-caregiver-token",{"patient_id":"PAT-000002","confirm":True})[0],403)
        self.assertEqual(self.call("POST","/api/wheelchair/assignment","dev-doctor-token",{"patient_id":"PAT-000002"})[0],409)
        status,data=self.call("POST","/api/wheelchair/assignment","dev-admin-token",{"patient_id":"PAT-000002","confirm":True})
        self.assertEqual(status,200);self.assertEqual(data["assignment"]["version"],2)
        self.assertEqual(self.call("POST","/api/telemetry","dev-caregiver-token",{"device_id":data["assignment"]["device_id"],"patient_id":"PAT-000001","assignment_version":2,"hr":80})[0],409)
        # restore for other tests
        self.call("POST","/api/wheelchair/assignment","dev-doctor-token",{"patient_id":"PAT-000001","confirm":True})

    def test_websocket_ready_frame(self):
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as sock:
            sock.sendall((f"GET /ws/telemetry?patient_id=PAT-000001&token=dev-doctor-token&seconds=2 HTTP/1.1\r\n"
                          f"Host: 127.0.0.1:{self.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                          "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
            data = b""
            while b"snapshot" not in data and len(data) < 8192:
                chunk = sock.recv(4096)
                if not chunk:
                    break
                data += chunk
            self.assertIn(b"101", data)
            # Live Link: immediate sequenced snapshot with CRC on connect.
            self.assertIn(b'"type": "snapshot"', data)
            self.assertIn(b'"seq":', data)
            self.assertIn(b'"crc":', data)


if __name__ == "__main__":
    unittest.main()
