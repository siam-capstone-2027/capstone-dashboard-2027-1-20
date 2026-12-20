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

    def test_websocket_ready_frame(self):
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as sock:
            sock.sendall((f"GET /ws/telemetry?patient_id=PAT-000001&token=dev-doctor-token&seconds=2 HTTP/1.1\r\n"
                          f"Host: 127.0.0.1:{self.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                          "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
            data = b""
            while b"Live Connection" not in data and len(data) < 8192:
                chunk = sock.recv(4096)
                if not chunk:
                    break
                data += chunk
            self.assertIn(b"101", data)
            self.assertIn(b"Live Connection", data)


if __name__ == "__main__":
    unittest.main()
