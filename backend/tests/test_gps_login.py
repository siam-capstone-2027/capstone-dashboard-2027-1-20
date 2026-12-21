import json, os, secrets, sys, tempfile, threading, unittest, urllib.request, urllib.error
from datetime import datetime, timezone
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ['ALLOW_DEV_TOKENS'] = '0'
os.environ['DEMO_AUTH'] = '1'
os.environ['DEMO_PASSWORD'] = secrets.token_urlsafe(18)
# Dedicated per-role passwords so device-ID-only login can resolve a user.
for role in ['ADMIN', 'DOCTOR', 'PATIENT', 'CAREGIVER', 'RELATIVE', 'DEVICE']:
    os.environ['DEMO_PASSWORD_' + role] = secrets.token_urlsafe(18)
import app
from generate_dataset import generate


class GpsLoginTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        app.DB_PATH = Path(cls.tmp.name) / 'p.sqlite3'
        app.GZ_PATH = Path(cls.tmp.name) / 'missing.gz'
        generate(app.DB_PATH, count=100, seed=11)
        cls.server = app.ThreadingHTTPServer(('127.0.0.1', 0), app.Handler)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown(); cls.tmp.cleanup()

    def call(self, method, path, token=None, data=None):
        req = urllib.request.Request(
            f'http://127.0.0.1:{self.port}{path}', method=method,
            data=json.dumps(data).encode() if data is not None else None,
            headers={'Content-Type': 'application/json',
                     **({'Authorization': f'Bearer {token}'} if token else {})})
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def test_device_id_login_resolves_role(self):
        status, data = self.call('POST', '/api/auth/login', data={
            'system_id': 'WC-2027.1.20-001', 'password': os.environ['DEMO_PASSWORD_DOCTOR']})
        self.assertEqual(status, 200, data)
        self.assertEqual(data['account']['role'], 'doctor')
        self.assertEqual(data['account']['username'], 'doctor.demo')
        status, data = self.call('POST', '/api/auth/login', data={
            'system_id': 'WC-2027.1.20-001', 'password': os.environ['DEMO_PASSWORD_RELATIVE']})
        self.assertEqual(data['account']['role'], 'relative')
        # Wrong device ID and wrong password fail generically.
        self.assertEqual(self.call('POST', '/api/auth/login', data={
            'system_id': 'OTHER', 'password': os.environ['DEMO_PASSWORD_DOCTOR']})[0], 401)
        self.assertEqual(self.call('POST', '/api/auth/login', data={
            'system_id': 'WC-2027.1.20-001', 'password': 'wrong-password'})[0], 401)

    def test_shared_password_is_ambiguous_until_username(self):
        con = app.connect()
        shared = secrets.token_urlsafe(18)
        import auth as authmod
        for username, role in [('shared.one', 'doctor'), ('shared.two', 'caregiver')]:
            authmod.create_account(con, username, shared, role,
                                   patient_public_id='PAT-000001',
                                   system_id='WC-2027.1.20-001', replace=True)
        con.close()
        status, data = self.call('POST', '/api/auth/login', data={
            'system_id': 'WC-2027.1.20-001', 'password': shared})
        self.assertEqual(status, 409, data)
        self.assertTrue(data['needs_username'])
        status, data = self.call('POST', '/api/auth/login', data={
            'system_id': 'WC-2027.1.20-001', 'username': 'shared.two', 'password': shared})
        self.assertEqual(status, 200, data)
        self.assertEqual(data['account']['role'], 'caregiver')

    def test_gps_store_latest_route_and_validation(self):
        _, login = self.call('POST', '/api/auth/login', data={
            'username': 'wheelchair.device', 'password': os.environ['DEMO_PASSWORD_DEVICE']})
        token = login['access_token']
        point = {'system_id': 'WC-2027.1.20-001', 'device_id': 'WC-2027.1.20-001',
                 'component_id': 'PI-WC-2027.1.20-001', 'patient_id': 'PAT-000001',
                 'assignment_version': 1,
                 'gps': {'lat': 23.8223, 'lon': 90.3654, 'speed_mps': 0.8,
                         'heading_deg': 90, 'accuracy_m': 4, 'fix': True,
                         'satellites': 9, 'source': 'hardware',
                         'timestamp': datetime.now(timezone.utc).isoformat()}}
        status, data = self.call('POST', '/api/gps', token, point)
        self.assertEqual(status, 201, data)
        self.assertEqual(data['gps']['lat'], 23.8223)
        bad = json.loads(json.dumps(point)); bad['gps']['lat'] = 91
        self.assertEqual(self.call('POST', '/api/gps', token, bad)[0], 422)
        bad = json.loads(json.dumps(point)); bad['gps']['fix'] = False
        self.assertEqual(self.call('POST', '/api/gps', token, bad)[0], 422)
        _, doctor = self.call('POST', '/api/auth/login', data={
            'system_id': 'WC-2027.1.20-001', 'password': os.environ['DEMO_PASSWORD_DOCTOR']})
        status, latest = self.call('GET', '/api/gps/latest', doctor['access_token'])
        self.assertEqual(status, 200, latest)
        self.assertTrue(latest['available'])
        self.assertFalse(latest['simulated'])
        status, route = self.call('GET', '/api/gps/route', doctor['access_token'])
        self.assertGreaterEqual(len(route['points']), 1)
        self.assertEqual(self.call('GET', '/api/gps/latest')[0], 401)
        # Telemetry with nested GPS stores both.
        status, event = self.call('POST', '/api/telemetry', token, {
            **point, 'hr': 75, 'spo2': 97, 'temp_c': 36.5, 'battery': 82})
        self.assertEqual(status, 201, event)
        self.assertIn('gps', event)


if __name__ == '__main__':
    unittest.main()
