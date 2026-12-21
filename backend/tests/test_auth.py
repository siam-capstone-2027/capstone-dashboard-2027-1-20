import json,os,secrets,sys,tempfile,threading,unittest,urllib.request,urllib.error
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT));os.environ['ALLOW_DEV_TOKENS']='0';os.environ['DEMO_AUTH']='1';os.environ['DEMO_PASSWORD']=secrets.token_urlsafe(18)
import app
from generate_dataset import generate
class AuthTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  os.environ['ALLOW_DEV_TOKENS']='0';os.environ['DEMO_AUTH']='1'
  cls.tmp=tempfile.TemporaryDirectory();app.DB_PATH=Path(cls.tmp.name)/'p.sqlite3';app.GZ_PATH=Path(cls.tmp.name)/'missing.gz';generate(app.DB_PATH,count=100,seed=7)
  cls.server=app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler);cls.port=cls.server.server_address[1];threading.Thread(target=cls.server.serve_forever,daemon=True).start()
 @classmethod
 def tearDownClass(cls):cls.server.shutdown();cls.tmp.cleanup()
 def call(self,method,path,token=None,data=None,headers=None):
  req=urllib.request.Request(f'http://127.0.0.1:{self.port}{path}',method=method,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json',**({'Authorization':f'Bearer {token}'} if token else {}),**(headers or {})})
  try:
   with urllib.request.urlopen(req,timeout=5) as r:return r.status,json.loads(r.read()),r.headers
  except urllib.error.HTTPError as e:return e.code,json.loads(e.read()),e.headers
 def login(self,u):s,d,_=self.call('POST','/api/auth/login',data={'username':u,'password':os.environ['DEMO_PASSWORD']});self.assertEqual(s,200,d);return d
 def test_login_me_refresh_logout_revocation(self):
  s=self.login('doctor.demo');self.assertEqual(self.call('GET','/api/auth/me',s['access_token'])[1]['account']['role'],'doctor')
  s2=self.call('POST','/api/auth/refresh',data={'refresh_token':s['refresh_token']})[1];self.assertNotEqual(s2['access_token'],s['access_token'])
  self.assertEqual(self.call('POST','/api/auth/refresh',data={'refresh_token':s['refresh_token']})[0],401)
  self.assertEqual(self.call('POST','/api/auth/logout',s2['access_token'],{})[0],200);self.assertEqual(self.call('GET','/api/auth/me',s2['access_token'])[0],401)
 def test_role_boundaries_privacy_scope(self):
  rel=self.login('relative.demo')['access_token'];pat=self.login('patient.demo')['access_token'];dev=self.login('wheelchair.device')['access_token'];doc=self.login('doctor.demo')['access_token']
  self.assertEqual(self.call('GET','/api/patients/PAT-000002',pat)[0],403)
  s,d,_=self.call('GET','/api/patients/PAT-000001',rel);self.assertEqual(s,200);self.assertNotIn('email',d);self.assertNotIn('allergies',d)
  self.assertEqual(self.call('POST','/api/patients/PAT-000001/medications',rel,{'medicine':'X'})[0],403)
  self.assertEqual(self.call('POST','/api/telemetry',pat,{'patient_id':'PAT-000001','hr':80})[0],403)
  self.assertEqual(self.call('POST','/api/telemetry',dev,{'device_id':'WC-2027.1.20-001','patient_id':'PAT-000001','assignment_version':1,'hr':80})[0],201)
  self.assertEqual(self.call('POST','/api/telemetry',dev,{'device_id':'OTHER','patient_id':'PAT-000001','hr':80})[0],403)
  self.assertEqual(self.call('GET','/api/admin/audit',doc)[0],403)
  admin=self.login('admin.demo')['access_token'];self.assertEqual(self.call('GET','/api/admin/audit',admin)[0],200)
 def test_unauthorized_lockout_headers_cors(self):
  self.assertEqual(self.call('GET','/api/summary')[0],401)
  for _ in range(5):self.call('POST','/api/auth/login',data={'username':'caregiver.demo','password':'wrong-password'})
  self.assertEqual(self.call('POST','/api/auth/login',data={'username':'caregiver.demo','password':os.environ['DEMO_PASSWORD']})[0],429)
  s,d,h=self.call('GET','/health',headers={'Origin':'https://evil.example'});self.assertEqual(h.get('X-Content-Type-Options'),'nosniff');self.assertIsNone(h.get('Access-Control-Allow-Origin'))
  s,d,h=self.call('GET','/health',headers={'Origin':'https://siam-capstone-2027.github.io'});self.assertEqual(h.get('Access-Control-Allow-Origin'),'https://siam-capstone-2027.github.io')
 def test_passwords_hashed_no_plaintext(self):
  con=app.connect();rows=con.execute('SELECT password_hash FROM accounts').fetchall();con.close();self.assertTrue(rows);self.assertTrue(all(r[0].startswith('scrypt$') and os.environ['DEMO_PASSWORD'] not in r[0] for r in rows))
if __name__=='__main__':unittest.main()
