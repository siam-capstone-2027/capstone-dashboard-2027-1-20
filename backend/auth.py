"""Precise account, session, RBAC and audit layer. Stdlib only."""
from __future__ import annotations
import hashlib, hmac, json, os, secrets, sqlite3, time
from datetime import datetime, timezone

ROLES={"admin","doctor","patient","caregiver","relative","device"}
PERMISSIONS={
 "admin":{"*"},
 "doctor":{"registry:read","wheelchair:read","assignment:change","patient:read","patient:create","patient:update","medication:create","prescription:upload","prescription:verify","telemetry:read","telemetry:write","gps:read","gps:write","ai:use","sync:write","summary:read","doctor:read"},
 "caregiver":{"registry:read","wheelchair:read","patient:read","patient:update_care","prescription:upload","prescription:verify","telemetry:read","telemetry:write","gps:read","gps:write","ai:use","sync:write","summary:read","doctor:read"},
 "patient":{"registry:read","wheelchair:read","patient:read_self","prescription:upload","telemetry:read","gps:read","ai:use","sync:write"},
 "relative":{"registry:read","wheelchair:read","patient:read_limited","telemetry:read","gps:read","ai:use","sync:write"},
 "device":{"registry:read","wheelchair:read","patient:read_device","telemetry:write","telemetry:read","gps:write","gps:read","ai:use","sync:write","essential:read"},
}
ACCESS_TTL=int(os.environ.get("ACCESS_TOKEN_TTL_SECONDS","900"))
REFRESH_TTL=int(os.environ.get("REFRESH_TOKEN_TTL_SECONDS","2592000"))
MAX_FAILED=int(os.environ.get("LOGIN_MAX_FAILED","5"))
LOCK_SECONDS=int(os.environ.get("LOGIN_LOCK_SECONDS","900"))

def now(): return datetime.now(timezone.utc).isoformat()
def epoch(): return int(time.time())
def hash_password(password:str)->str:
 salt=secrets.token_bytes(16); digest=hashlib.scrypt(password.encode(),salt=salt,n=16384,r=8,p=1,dklen=32)
 return f"scrypt$16384$8$1${salt.hex()}${digest.hex()}"
def verify_password(password:str,stored:str)->bool:
 try:
  _,n,r,p,salt,digest=stored.split("$"); calc=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=int(n),r=int(r),p=int(p),dklen=len(bytes.fromhex(digest)))
  return hmac.compare_digest(calc.hex(),digest)
 except Exception:return False
def token_hash(token:str)->str:return hashlib.sha256(token.encode()).hexdigest()
def can(auth,permission): return bool(auth and ("*" in PERMISSIONS.get(auth.get("role"),set()) or permission in PERMISSIONS.get(auth.get("role"),set())))

def ensure_auth_tables(con):
 con.executescript("""
 CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,role TEXT NOT NULL,subject TEXT,patient_public_id TEXT,device_id TEXT,system_id TEXT,component_id TEXT,password_hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,failed_logins INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0,simulated INTEGER NOT NULL DEFAULT 1,created_at TEXT,updated_at TEXT);
 CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY,account_id INTEGER NOT NULL REFERENCES accounts(id),access_hash TEXT UNIQUE NOT NULL,refresh_hash TEXT UNIQUE NOT NULL,access_expires INTEGER NOT NULL,refresh_expires INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0,created_at TEXT,last_used_at TEXT,ip TEXT,user_agent TEXT);
 CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY,created_at TEXT,actor TEXT,role TEXT,action TEXT,resource TEXT,outcome TEXT,ip TEXT,details_json TEXT);
 CREATE TABLE IF NOT EXISTS login_attempts(id INTEGER PRIMARY KEY,created_at INTEGER,username TEXT,ip TEXT,success INTEGER);
 """)
 cols={r[1] for r in con.execute("PRAGMA table_info(accounts)")}
 if "system_id" not in cols:con.execute("ALTER TABLE accounts ADD COLUMN system_id TEXT")
 if "component_id" not in cols:con.execute("ALTER TABLE accounts ADD COLUMN component_id TEXT")
 con.commit();bootstrap(con)

def audit(con,actor,role,action,resource,outcome,ip="",details=None):
 try:
  con.execute("INSERT INTO audit_log(created_at,actor,role,action,resource,outcome,ip,details_json) VALUES (?,?,?,?,?,?,?,?)",(now(),actor or "anonymous",role or "",action,resource,outcome,ip,json.dumps(details or {})));con.commit()
 except Exception:pass

def create_account(con,username,password,role,subject=None,patient_public_id=None,device_id=None,simulated=True,replace=False,system_id=None,component_id=None,commit=True):
 if role not in ROLES:raise ValueError("invalid_role")
 if len(password)<10:raise ValueError("password_too_short")
 sql="INSERT INTO accounts(username,role,subject,patient_public_id,device_id,system_id,component_id,password_hash,simulated,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
 if replace:sql+=" ON CONFLICT(username) DO UPDATE SET role=excluded.role,subject=excluded.subject,patient_public_id=excluded.patient_public_id,device_id=excluded.device_id,system_id=excluded.system_id,component_id=excluded.component_id,password_hash=excluded.password_hash,active=1,failed_logins=0,locked_until=0,updated_at=excluded.updated_at"
 cur=con.execute(sql,(username.strip().lower(),role,subject,patient_public_id,device_id,system_id or device_id,component_id,hash_password(password),1 if simulated else 0,now(),now()));
 if commit:con.commit()
 return cur.lastrowid

def bootstrap(con):
 raw=os.environ.get("BOOTSTRAP_ACCOUNTS_JSON","")
 accounts=[]
 if raw:
  try:accounts=json.loads(raw)
  except Exception:accounts=[]
 elif os.environ.get("DEMO_AUTH")=="1" and os.environ.get("DEMO_PASSWORD"):
  # Dedicated password per user: DEMO_PASSWORD_<ROLE> wins. The shared
  # DEMO_PASSWORD fallback intentionally makes device-ID-only login
  # ambiguous, so the API then asks for a username instead of guessing.
  patient=os.environ.get("DEMO_PATIENT_ID","PAT-000001");device=os.environ.get("SYSTEM_ID") or os.environ.get("WHEELCHAIR_DEVICE_ID","WC-2027.1.20-001")
  def demo_pw(role): return os.environ.get("DEMO_PASSWORD_"+role.upper()) or os.environ["DEMO_PASSWORD"]
  accounts=[
   {"username":"admin.demo","password":demo_pw("admin"),"role":"admin","subject":"ADMIN-001","system_id":device},
   {"username":"doctor.demo","password":demo_pw("doctor"),"role":"doctor","subject":"DOC-00001","patient_public_id":patient,"system_id":device},
   {"username":"patient.demo","password":demo_pw("patient"),"role":"patient","subject":patient,"patient_public_id":patient,"system_id":device},
   {"username":"caregiver.demo","password":demo_pw("caregiver"),"role":"caregiver","subject":"CG-000001","patient_public_id":patient,"system_id":device},
   {"username":"relative.demo","password":demo_pw("relative"),"role":"relative","subject":patient,"patient_public_id":patient,"system_id":device},
   {"username":"wheelchair.device","password":demo_pw("device"),"role":"device","subject":"PI-"+device,"patient_public_id":patient,"device_id":device,"system_id":device,"component_id":"PI-"+device},
  ]
 for a in accounts:
  if a.get("username") and a.get("password") and a.get("role") in ROLES:
   exists=con.execute("SELECT id FROM accounts WHERE username=?",(a["username"].lower(),)).fetchone()
   if not exists:create_account(con,a["username"],a["password"],a["role"],a.get("subject"),a.get("patient_public_id"),a.get("device_id"),simulated=True,system_id=a.get("system_id"),component_id=a.get("component_id"))

def public_account(row):
 return {"id":row["id"],"username":row["username"],"role":row["role"],"subject":row["subject"],"patient_id":row["patient_public_id"],"device_id":row["device_id"],"system_id":row["system_id"],"component_id":row["component_id"],"simulated":bool(row["simulated"]),"permissions":sorted(PERMISSIONS[row["role"]])}

def issue_session(con,account,ip="",ua=""):
 access=secrets.token_urlsafe(32);refresh=secrets.token_urlsafe(48);t=epoch()
 con.execute("INSERT INTO sessions(account_id,access_hash,refresh_hash,access_expires,refresh_expires,created_at,last_used_at,ip,user_agent) VALUES (?,?,?,?,?,?,?,?,?)",(account["id"],token_hash(access),token_hash(refresh),t+ACCESS_TTL,t+REFRESH_TTL,now(),now(),ip,ua[:300]));con.commit()
 return {"access_token":access,"refresh_token":refresh,"token_type":"Bearer","expires_in":ACCESS_TTL,"refresh_expires_in":REFRESH_TTL,"account":public_account(account)}

def login(con,username,password,ip="",ua=""):
 username=(username or "").strip().lower();t=epoch()
 recent=con.execute("SELECT COUNT(*) FROM login_attempts WHERE ip=? AND created_at>? AND success=0",(ip,t-900)).fetchone()[0]
 if recent>=20:return None,"rate_limited"
 row=con.execute("SELECT * FROM accounts WHERE username=?",(username,)).fetchone()
 def fail(reason):
  con.execute("INSERT INTO login_attempts(created_at,username,ip,success) VALUES (?,?,?,0)",(t,username,ip))
  if row:
   failed=row["failed_logins"]+1;locked=t+LOCK_SECONDS if failed>=MAX_FAILED else row["locked_until"]
   con.execute("UPDATE accounts SET failed_logins=?,locked_until=?,updated_at=? WHERE id=?",(failed,locked,now(),row["id"]))
  con.commit();audit(con,username,row["role"] if row else "","auth.login","session",reason,ip);return None,reason
 if not row or not row["active"]:return fail("invalid_credentials")
 if row["locked_until"]>t:return fail("account_locked")
 if not verify_password(password or "",row["password_hash"]):return fail("invalid_credentials")
 con.execute("INSERT INTO login_attempts(created_at,username,ip,success) VALUES (?,?,?,1)",(t,username,ip));con.execute("UPDATE accounts SET failed_logins=0,locked_until=0,updated_at=? WHERE id=?",(now(),row["id"]));con.commit()
 audit(con,username,row["role"],"auth.login","session","success",ip);return issue_session(con,row,ip,ua),None

def login_by_device(con,system_id,password,username=None,ip="",ua=""):
 """Project/Device ID + dedicated per-user password login.

 The system ID comes from code/config and scopes the account search.
 The password alone identifies the user only when exactly one active
 account in that system matches it. If several accounts share that
 password, no session is issued and the caller must supply a username.
 Failed guesses never increment other users' lockout counters; the IP
 rate limit still applies.
 """
 system_id=(system_id or "").strip();t=epoch()
 recent=con.execute("SELECT COUNT(*) FROM login_attempts WHERE ip=? AND created_at>? AND success=0",(ip,t-900)).fetchone()[0]
 if recent>=20:return None,"rate_limited"
 if username:
  result,error=login(con,username,password,ip,ua)
  if error:return None,error
  account=result["account"]
  if account.get("role")=="device" or (account.get("system_id") or account.get("device_id"))!=system_id:
   # Correct password, wrong wheelchair: revoke the just-issued session.
   con.execute("UPDATE sessions SET revoked=1 WHERE access_hash=?",(token_hash(result["access_token"]),));con.commit()
   audit(con,username,account.get("role"),"auth.device_login","session","system_mismatch",ip)
   return None,"invalid_credentials"
  return result,None
 rows=con.execute("""SELECT * FROM accounts WHERE active=1 AND role!='device'
   AND COALESCE(system_id,device_id)=? ORDER BY id LIMIT 50""",(system_id,)).fetchall()
 matches=[row for row in rows if verify_password(password or "",row["password_hash"])]
 def fail(reason):
  con.execute("INSERT INTO login_attempts(created_at,username,ip,success) VALUES (?,?,?,0)",(t,"device:"+system_id,ip));con.commit()
  audit(con,"device:"+system_id,"","auth.device_login","session",reason,ip);return None,reason
 if not matches:return fail("invalid_credentials")
 if len(matches)>1:return fail("ambiguous_password")
 row=matches[0]
 if row["locked_until"]>t:return fail("account_locked")
 con.execute("INSERT INTO login_attempts(created_at,username,ip,success) VALUES (?,?,?,1)",(t,row["username"],ip))
 con.execute("UPDATE accounts SET failed_logins=0,locked_until=0,updated_at=? WHERE id=?",(now(),row["id"]));con.commit()
 audit(con,row["username"],row["role"],"auth.device_login","session","success",ip)
 return issue_session(con,row,ip,ua),None

def authenticate(con,token):
 if not token:return None
 row=con.execute("""SELECT a.*,s.id session_id,s.access_expires FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.access_hash=? AND s.revoked=0 AND a.active=1""",(token_hash(token),)).fetchone()
 if not row or row["access_expires"]<=epoch():return None
 con.execute("UPDATE sessions SET last_used_at=? WHERE id=?",(now(),row["session_id"]));con.commit()
 return {"account_id":row["id"],"username":row["username"],"role":row["role"],"subject":row["subject"],"patient_id":row["patient_public_id"],"device_id":row["device_id"],"system_id":row["system_id"],"component_id":row["component_id"],"session_id":row["session_id"],"simulated":bool(row["simulated"])}

def refresh(con,refresh_token,ip="",ua=""):
 row=con.execute("""SELECT a.*,s.id session_id,s.refresh_expires FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.refresh_hash=? AND s.revoked=0 AND a.active=1""",(token_hash(refresh_token or ""),)).fetchone()
 if not row or row["refresh_expires"]<=epoch():return None
 con.execute("UPDATE sessions SET revoked=1 WHERE id=?",(row["session_id"],));con.commit();audit(con,row["username"],row["role"],"auth.refresh","session","success",ip)
 return issue_session(con,row,ip,ua)

def logout(con,auth,all_sessions=False):
 if all_sessions:con.execute("UPDATE sessions SET revoked=1 WHERE account_id=?",(auth["account_id"],))
 else:con.execute("UPDATE sessions SET revoked=1 WHERE id=?",(auth["session_id"],))
 con.commit();audit(con,auth.get("username"),auth.get("role"),"auth.logout_all" if all_sessions else "auth.logout","session","success")
