import json, os, secrets, sys, tempfile, threading, unittest, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["ALLOW_DEV_TOKENS"] = "0"
os.environ["DEMO_AUTH"] = "1"
os.environ["DEMO_PASSWORD"] = secrets.token_urlsafe(18)
import app
from generate_dataset import generate


class RegistryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["ALLOW_DEV_TOKENS"] = "0"
        os.environ["DEMO_AUTH"] = "1"
        cls.tmp = tempfile.TemporaryDirectory()
        app.DB_PATH = Path(cls.tmp.name) / "p.sqlite3"
        app.GZ_PATH = Path(cls.tmp.name) / "missing.gz"
        generate(app.DB_PATH, count=100, seed=11)
        cls.server = app.ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.password = secrets.token_urlsafe(18)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.tmp.cleanup()

    def call(self, method, path, token=None, data=None):
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}", method=method,
            data=json.dumps(data).encode() if data is not None else None,
            headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})},
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as response:
                return response.status, json.loads(response.read())
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read())

    def login(self, username, password=None):
        status, data = self.call("POST", "/api/auth/login", data={
            "username": username, "password": password or os.environ["DEMO_PASSWORD"]})
        self.assertEqual(status, 200, data)
        return data

    def test_default_system_components_and_role_access(self):
        admin = self.login("admin.demo")["access_token"]
        doctor = self.login("doctor.demo")["access_token"]
        status, data = self.call("GET", "/api/admin/systems", admin)
        self.assertEqual(status, 200)
        system = data["items"][0]
        self.assertEqual(system["system_id"], "WC-2027.1.20-001")
        self.assertEqual({c["component_id"] for c in system["components"]}, {
            "PI-WC-2027.1.20-001", "ESP32-WC-2027.1.20-001", "MEGA-WC-2027.1.20-001"})
        self.assertEqual(self.call("GET", "/api/admin/systems", doctor)[0], 403)
        self.assertEqual(self.call("POST", "/api/admin/systems", doctor,
                                   {"system_id": "WC-OTHER-001", "name": "Other"})[0], 403)
        status, data = self.call("GET", "/api/systems/WC-2027.1.20-001", doctor)
        self.assertEqual(status, 200)
        self.assertEqual(data["system"]["patient_public_id"], "PAT-000001")

    def test_manual_system_component_enrollment_duplicates(self):
        admin = self.login("admin.demo")["access_token"]
        payload = {
            "system_id": "WC-TEST-002", "name": "Manual Test Wheelchair",
            "patient_id": "PAT-000002", "status": "active",
            "components": [{
                "component_id": "PI-WC-TEST-002", "component_type": "raspberry_pi",
                "serial_number": "PI-SERIAL-TEST-002", "model": "Raspberry Pi 5 8GB",
                "firmware_version": "nova-pi-1.0", "status": "active",
            }],
        }
        status, data = self.call("POST", "/api/admin/systems", admin, payload)
        self.assertEqual(status, 201, data)
        self.assertEqual(data["system"]["components"][0]["serial_number"], "PI-SERIAL-TEST-002")
        self.assertEqual(self.call("POST", "/api/admin/systems", admin, payload)[0], 409)
        duplicate_component = {
            "component_id": "PI-WC-TEST-002", "component_type": "esp32",
            "serial_number": "ESP-SERIAL-TEST-002", "model": "ESP32",
        }
        self.assertEqual(self.call(
            "POST", "/api/admin/systems/WC-TEST-002/components", admin, duplicate_component)[0], 409)
        duplicate_type = {
            "component_id": "PI2-WC-TEST-002", "component_type": "raspberry_pi",
            "serial_number": "PI-SERIAL-OTHER", "model": "Raspberry Pi",
        }
        status, data = self.call(
            "POST", "/api/admin/systems/WC-TEST-002/components", admin, duplicate_type)
        self.assertEqual(status, 409)
        self.assertEqual(data["error"], "duplicate_active_component_type")
        mismatch_patient = {
            "component_id": "MEGA-WC-TEST-002", "component_type": "arduino_mega",
            "patient_id": "PAT-000001", "model": "Arduino Mega 2560",
        }
        status, data = self.call(
            "POST", "/api/admin/systems/WC-TEST-002/components", admin, mismatch_patient)
        self.assertEqual(status, 400)
        self.assertEqual(data["error"], "patient_mismatch")

    def test_care_circle_transaction_accounts_and_rollback(self):
        admin = self.login("admin.demo")["access_token"]
        payload = {
            "system_id": "WC-2027.1.20-001", "assign_to_system": True, "simulated": True,
            "patient": {"name": "Manual Patient", "public_id": "PAT-MANUAL-001", "age": 68,
                        "sex": "Female", "blood_group": "B+", "district": "Dhaka",
                        "conditions": ["Hypertension"], "allergies": ["Penicillin"],
                        "account": {"username": "manual.patient", "password": self.password}},
            "doctor": {"name": "Dr. Manual Doctor", "specialty": "Cardiology", "hospital": "Manual Hospital",
                       "account": {"username": "manual.doctor", "password": self.password}},
            "caregiver": {"name": "Manual Caregiver", "training_level": "Trained",
                          "account": {"username": "manual.caregiver", "password": self.password}},
            "relatives": [
                {"name": "Manual Relative", "relationship": "Son",
                 "account": {"username": "manual.relative", "password": self.password}},
                {"name": "Second Relative", "relationship": "Daughter",
                 "account": {"username": "manual.relative2", "password": self.password}},
            ],
        }
        status, data = self.call("POST", "/api/admin/care-circle", admin, payload)
        self.assertEqual(status, 201, data)
        self.assertEqual(data["patient"]["public_id"], "PAT-MANUAL-001")
        self.assertEqual(len(data["accounts"]), 5)
        self.assertEqual(data["assignment"]["patient_id"], "PAT-MANUAL-001")
        self.assertEqual({m["role"] for m in data["system"]["care_circle"]},
                         {"patient", "doctor", "caregiver", "relative"})
        for username, role in [("manual.patient", "patient"), ("manual.doctor", "doctor"),
                               ("manual.caregiver", "caregiver"), ("manual.relative2", "relative")]:
            session = self.login(username, self.password)
            self.assertEqual(session["account"]["role"], role)
            self.assertEqual(session["account"]["patient_id"], "PAT-MANUAL-001")
            self.assertEqual(session["account"]["system_id"], "WC-2027.1.20-001")
        # Duplicate username must roll back the whole second enrollment.
        rollback = json.loads(json.dumps(payload))
        rollback["patient"].update({"name": "Rollback Patient", "public_id": "PAT-ROLLBACK-001"})
        rollback["patient"]["account"]["username"] = "rollback.patient"
        status, data = self.call("POST", "/api/admin/care-circle", admin, rollback)
        self.assertEqual(status, 409, data)
        con = app.connect()
        self.assertIsNone(con.execute(
            "SELECT 1 FROM patients WHERE public_id='PAT-ROLLBACK-001'").fetchone())
        self.assertIsNone(con.execute(
            "SELECT 1 FROM accounts WHERE username='rollback.patient'").fetchone())
        con.close()
        # Restore the original assignment for other tests.
        self.assertEqual(self.call("POST", "/api/wheelchair/assignment", admin,
                                   {"patient_id": "PAT-000001", "confirm": True})[0], 200)

    def test_device_auth_validates_system_component_patient(self):
        device = self.login("wheelchair.device")
        self.assertEqual(device["account"]["system_id"], "WC-2027.1.20-001")
        self.assertEqual(device["account"]["component_id"], "PI-WC-2027.1.20-001")
        token = device["access_token"]
        assignment = self.call("GET", "/api/wheelchair", token)[1]["assignment"]
        good = {"system_id": "WC-2027.1.20-001", "component_id": "PI-WC-2027.1.20-001",
                "patient_id": "PAT-000001", "assignment_version": assignment["version"], "hr": 80}
        self.assertEqual(self.call("POST", "/api/telemetry", token, good)[0], 201)
        for change, error in [
            ({"system_id": "WC-OTHER-001"}, "system_mismatch"),
            ({"component_id": "ESP32-WC-2027.1.20-001"}, "component_mismatch"),
            ({"patient_id": "PAT-000002"}, "patient_mismatch"),
        ]:
            status, data = self.call("POST", "/api/telemetry", token, {**good, **change})
            self.assertIn(status, {403, 409})
            self.assertEqual(data["error"], error)


if __name__ == "__main__":
    unittest.main()
