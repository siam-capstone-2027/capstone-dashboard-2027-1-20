#!/usr/bin/env python3
"""Free-provider-ready stdlib backend for simulated wheelchair dashboard.

No third-party packages. SQLite storage, role tokens, REST, SSE and a small
RFC6455 WebSocket telemetry endpoint. Simulated data only.
"""
from __future__ import annotations

import base64
import gzip
import hashlib
import json
import os
import shutil
import sqlite3
import struct
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from generate_dataset import ALLERGIES, CONDITIONS, generate
from live_link import Hub
from prescription import compare_live, extract_pdf_text, parse_prescription
import auth as authmod
import registry as registrymod
import chatbot_scope as scopemod
import gps as gpsmod

ROOT = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("DATABASE_PATH", ROOT / "data" / "patients.sqlite3"))
GZ_PATH = Path(os.environ.get("DATASET_GZ", ROOT / "data" / "patients.sqlite3.gz"))
LOCK = threading.Lock()
SUBSCRIBERS: list[dict] = []
LIVE_HUBS: dict[str, Hub] = {}

DEV_TOKENS = {
    "dev-doctor-token": {"role": "doctor", "subject": "DOC-00001", "patient_id": "PAT-000001"},
    "dev-caregiver-token": {"role": "caregiver", "subject": "CG-000001", "patient_id": "PAT-000001"},
    "dev-patient-token": {"role": "patient", "subject": "PAT-000001"},
    "dev-relative-token": {"role": "relative", "subject": "PAT-000001"},
    "dev-admin-token": {"role": "admin", "subject": "ADMIN-001"},
}


def ensure_database() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists() and DB_PATH.stat().st_size > 0:
        return
    if GZ_PATH.exists():
        tmp = DB_PATH.with_suffix(".tmp")
        with gzip.open(GZ_PATH, "rb") as src, tmp.open("wb") as dst:
            shutil.copyfileobj(src, dst, length=1024 * 1024)
        tmp.replace(DB_PATH)
    else:
        generate(DB_PATH, int(os.environ.get("PATIENT_COUNT", "200000")))


def connect() -> sqlite3.Connection:
    ensure_database()
    _ensure_prescription_tables()
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    con.execute("PRAGMA journal_mode=WAL")
    authmod.ensure_auth_tables(con)
    registrymod.ensure_default_registry(con, DEVICE_ID)
    scopemod.ensure_scope_tables(con)
    gpsmod.ensure_gps_tables(con)
    return con


def _ensure_prescription_tables():
    con=sqlite3.connect(DB_PATH);con.execute("""CREATE TABLE IF NOT EXISTS prescriptions(id INTEGER PRIMARY KEY,patient_id INTEGER,doctor_id INTEGER,condition_text TEXT,issued_date TEXT,review_date TEXT,status TEXT,source TEXT,confidence REAL)""");con.execute("""CREATE TABLE IF NOT EXISTS sync_events(id TEXT PRIMARY KEY,patient_id INTEGER,type TEXT,payload_json TEXT,created_at TEXT,received_at TEXT)""");con.execute("""CREATE TABLE IF NOT EXISTS wheelchair_assignments(device_id TEXT PRIMARY KEY,patient_id INTEGER,patient_public_id TEXT,assigned_by_role TEXT,assigned_at TEXT,version INTEGER)""");con.execute("""CREATE TABLE IF NOT EXISTS prescription_uploads(id INTEGER PRIMARY KEY,patient_id INTEGER,status TEXT,parsed_json TEXT,sha256 TEXT,created_at TEXT,verified_by TEXT)""");con.commit();con.close()

def tokens() -> dict:
    raw = os.environ.get("API_TOKENS_JSON", "")
    if raw:
        try:
            data = json.loads(raw)
            return data if isinstance(data, dict) else {}
        except json.JSONDecodeError:
            return {}
    if os.environ.get("ALLOW_DEV_TOKENS", "0") == "1":
        return DEV_TOKENS
    return {}


def expand_mask(mask: int, labels: list[str]) -> list[str]:
    return [label for i, label in enumerate(labels) if mask & (1 << i)]


def patient_payload(row: sqlite3.Row, role: str) -> dict:
    d = dict(row)
    d["conditions"] = expand_mask(d.pop("condition_mask"), CONDITIONS)
    d["allergies"] = expand_mask(d.pop("allergy_mask"), ALLERGIES)
    d["simulated"] = True
    if role == "relative":
        for key in ["email", "phone_masked", "emergency_note", "allergies", "doctor_id", "caregiver_id"]:
            d.pop(key, None)
    elif role == "caregiver":
        d.pop("email", None)
    elif role == "patient":
        for key in ["doctor_id", "caregiver_id"]: d.pop(key, None)
    elif role == "device":
        keep={"public_id","name","hr","spo2","temp_c","battery","motion_status","connection_status","conditions","allergies","simulated","doctor_name","caregiver_name"}
        d={k:v for k,v in d.items() if k in keep}
    return d


def get_patient(con: sqlite3.Connection, public_id: str):
    return con.execute("""
        SELECT p.*, d.public_id doctor_public_id, d.name doctor_name, d.specialty doctor_specialty,
               c.public_id caregiver_public_id, c.name caregiver_name,
               r.public_id relative_public_id, r.name relative_name, r.relationship relative_relationship
        FROM patients p JOIN doctors d ON d.id=p.doctor_id
        JOIN caregivers c ON c.id=p.caregiver_id
        LEFT JOIN relatives r ON r.patient_id=p.id
        WHERE p.public_id=?""", (public_id,)).fetchone()


def can_access(auth: dict, patient_public_id: str, con=None) -> bool:
    if auth["role"] == "admin": return True
    if con is not None:
        # Database links derived from the authenticated account are the
        # authority. A stale account patient_id never grants doctor or
        # caregiver access after reassignment.
        return patient_public_id in scopemod.allowed_patient_ids(con, auth)
    if auth["role"] in {"patient", "relative", "device"}:
        return auth.get("patient_id") == patient_public_id or auth.get("subject") == patient_public_id
    return auth.get("patient_id") == patient_public_id

def essential_payload(con, auth, scope):
    public_id=scope["patient_id"]; row=get_patient(con,public_id)
    if not row:return None
    payload=patient_payload(row,auth["role"])
    meds=[dict(m) for m in con.execute("SELECT * FROM medications WHERE patient_id=? ORDER BY schedule,medicine",(row["id"],))]
    rx=con.execute("SELECT * FROM prescriptions WHERE patient_id=? AND status LIKE 'verified%' ORDER BY id DESC LIMIT 1",(row["id"],)).fetchone()
    assignment=get_assignment(con) or {}
    return {"namespace_id":scope["namespace_id"],"scope":scopemod.public_scope(scope),
      "system_id":scope["system_id"],"device_id":scope["system_id"],"components":registrymod.COMPONENT_IDS,
      "assignment_version":assignment.get("version",1) if assignment.get("patient_public_id")==public_id else None,
      "patient_id":public_id,"profile":payload,
      "verified_prescription":{**(dict(rx) if rx else {}),"status":"verified","version":rx["id"] if rx else 1},
      "medications":meds,"doctor":{"name":row["doctor_name"],"specialty":row["doctor_specialty"]},
      "caregiver":{"name":row["caregiver_name"]},"relative":{"name":row["relative_name"],"relationship":row["relative_relationship"]},
      "allergies":payload.get("allergies",[]),"reminders":meds,
      "recent_context":scopemod.recent_context(con,scope),
      "emergency":{"note":payload.get("emergency_note","")},
      "voice":{"profile_id":"nova_woman_v1","whisper":"local","piper":"local",
        "language":(lambda r: (r[1] or r[0] or "en") if r else "en")(con.execute("SELECT dashboard_language,explicit_language FROM chatbot_namespaces WHERE namespace_id=?",(scope["namespace_id"],)).fetchone()),
        "tts_language":(lambda r: (r[1] or r[0] or "en") if r else "en")(con.execute("SELECT dashboard_language,explicit_language FROM chatbot_namespaces WHERE namespace_id=?",(scope["namespace_id"],)).fetchone()),
        "dashboard_language":(lambda r: (r[0] or "en") if r else "en")(con.execute("SELECT dashboard_language,explicit_language FROM chatbot_namespaces WHERE namespace_id=?",(scope["namespace_id"],)).fetchone()),
        "explicit_language":(lambda r: r[1] if r else None)(con.execute("SELECT dashboard_language,explicit_language FROM chatbot_namespaces WHERE namespace_id=?",(scope["namespace_id"],)).fetchone())},
      "version":rx["id"] if rx else 1}

DEVICE_ID = os.environ.get("SYSTEM_ID") or os.environ.get("WHEELCHAIR_ID") or os.environ.get("WHEELCHAIR_DEVICE_ID", registrymod.SYSTEM_ID)
SYSTEM_ID = DEVICE_ID
def get_assignment(con):
    row=con.execute("SELECT * FROM wheelchair_assignments WHERE device_id=?",(DEVICE_ID,)).fetchone()
    if row:return dict(row)
    patient=con.execute("SELECT id,public_id FROM patients ORDER BY id LIMIT 1").fetchone()
    if not patient:return None
    now=datetime.now(timezone.utc).isoformat()
    con.execute("INSERT INTO wheelchair_assignments VALUES (?,?,?,?,?,1)",(DEVICE_ID,patient["id"],patient["public_id"],"doctor",now));con.commit()
    return {"device_id":DEVICE_ID,"patient_id":patient["id"],"patient_public_id":patient["public_id"],"assigned_by_role":"doctor","assigned_at":now,"version":1}
def binding_error(con,data):
    a=get_assignment(con)
    if not a:return "no_assignment"
    if data.get("device_id") and data.get("device_id")!=a["device_id"]:return "device_mismatch"
    if (data.get("system_id") or data.get("wheelchair_id")) and (data.get("system_id") or data.get("wheelchair_id"))!=a["device_id"]:return "system_mismatch"
    if data.get("patient_id") and data.get("patient_id")!=a["patient_public_id"]:return "patient_mismatch"
    if data.get("assignment_version") not in (None,"") and int(data.get("assignment_version"))!=int(a["version"]):return "assignment_version_mismatch"
    return None


def registry_visible(con,auth,system):
    if not system:return False
    if auth["role"]=="admin":return True
    if auth.get("system_id")==system["system_id"]:return True
    return bool(system.get("patient_public_id") and can_access(auth,system["patient_public_id"],con))

def _next_public_id(con,table,prefix):
    next_id=con.execute(f"SELECT COALESCE(MAX(id),0)+1 FROM {table}").fetchone()[0]
    return next_id,f"{prefix}-{next_id:06d}" if prefix!="DOC" else f"DOC-{next_id:05d}"

def _mask_from_names(values,labels):
    return sum(1<<labels.index(v) for v in values or [] if v in labels)

def enroll_care_circle(con,data,actor):
    """Create patient, doctor, caregiver, relatives and accounts atomically."""
    system_id=registrymod.clean_id(data.get("system_id") or DEVICE_ID,"system_id")
    system=con.execute("SELECT * FROM systems WHERE system_id=?",(system_id,)).fetchone()
    if not system:raise ValueError("system_not_found")
    patient_data=data.get("patient") or {};doctor_data=data.get("doctor") or {};caregiver_data=data.get("caregiver") or {};relatives=data.get("relatives") or []
    if not patient_data.get("name") or not doctor_data.get("name") or not caregiver_data.get("name"):
        raise ValueError("patient_doctor_caregiver_names_required")
    if not isinstance(relatives,list) or not relatives:raise ValueError("at_least_one_relative_required")
    for label,item in [("patient",patient_data),("doctor",doctor_data),("caregiver",caregiver_data)]+[(f"relative_{i+1}",x) for i,x in enumerate(relatives)]:
        account=item.get("account") or {}
        if not account.get("username") or not account.get("password"):raise ValueError(f"{label}_account_required")
        if not item.get("name"):raise ValueError(f"{label}_name_required")
    con.execute("BEGIN IMMEDIATE")
    try:
        # Doctor: reuse an explicitly supplied existing public ID, else create.
        doctor_public=doctor_data.get("public_id")
        doctor=con.execute("SELECT * FROM doctors WHERE public_id=?",(doctor_public,)).fetchone() if doctor_public else None
        if doctor:
            doctor_id=doctor["id"]
        else:
            doctor_id,generated=_next_public_id(con,"doctors","DOC");doctor_public=doctor_public or generated
            con.execute("INSERT INTO doctors VALUES (?,?,?,?,?,?,?,?)",(doctor_id,doctor_public,doctor_data["name"],doctor_data.get("specialty","General Medicine"),doctor_data.get("hospital",""),doctor_data.get("district","Dhaka"),doctor_data.get("email",f"{doctor_public.lower()}@example.invalid"),doctor_data.get("phone_masked","")))
        caregiver_public=caregiver_data.get("public_id")
        caregiver=con.execute("SELECT * FROM caregivers WHERE public_id=?",(caregiver_public,)).fetchone() if caregiver_public else None
        if caregiver:
            caregiver_id=caregiver["id"]
        else:
            caregiver_id,generated=_next_public_id(con,"caregivers","CG");caregiver_public=caregiver_public or generated
            con.execute("INSERT INTO caregivers VALUES (?,?,?,?,?,?,?)",(caregiver_id,caregiver_public,caregiver_data["name"],caregiver_data.get("district","Dhaka"),caregiver_data.get("email",f"{caregiver_public.lower()}@example.invalid"),caregiver_data.get("phone_masked",""),caregiver_data.get("training_level","Family caregiver")))
        patient_id,generated=_next_public_id(con,"patients","PAT");patient_public=patient_data.get("public_id") or generated
        if con.execute("SELECT 1 FROM patients WHERE public_id=?",(patient_public,)).fetchone():raise ValueError("duplicate_patient_id")
        con.execute("""INSERT INTO patients VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",(
            patient_id,patient_public,patient_data["name"],int(patient_data.get("age",60)),patient_data.get("sex","Other"),
            patient_data.get("blood_group","O+"),patient_data.get("district","Dhaka"),patient_data.get("mobility","Manual wheelchair"),
            patient_data.get("risk_level","Moderate"),_mask_from_names(patient_data.get("conditions",[]),CONDITIONS),
            _mask_from_names(patient_data.get("allergies",[]),ALLERGIES) or (1<<(len(ALLERGIES)-1)),doctor_id,caregiver_id,
            patient_data.get("email",f"{patient_public.lower()}@example.invalid"),patient_data.get("phone_masked",""),
            patient_data.get("emergency_note","Call relative first"),int(patient_data.get("hr",75)),int(patient_data.get("spo2",97)),
            float(patient_data.get("temp_c",36.5)),int(patient_data.get("battery",82)),patient_data.get("motion_status","Stationary"),
            patient_data.get("connection_status","Connection Lost"),datetime.now(timezone.utc).isoformat()))
        relative_rows=[]
        for index,item in enumerate(relatives):
            relative_id,generated=_next_public_id(con,"relatives","REL");relative_public=item.get("public_id") or generated
            if con.execute("SELECT 1 FROM relatives WHERE public_id=?",(relative_public,)).fetchone():raise ValueError("duplicate_relative_id")
            # Existing schema stores one primary relative row. Extra relatives
            # are preserved in care_circle_members and accounts below.
            if index==0:
                con.execute("INSERT INTO relatives VALUES (?,?,?,?,?,?,?,?)",(relative_id,relative_public,patient_id,item["name"],item.get("relationship","Relative"),item.get("email",f"{relative_public.lower()}@example.invalid"),item.get("phone_masked",""),int(item.get("alert_priority",1))))
            relative_rows.append((relative_public,item))
        accounts=[]
        specs=[
            ("patient",patient_data,patient_public),("doctor",doctor_data,doctor_public),
            ("caregiver",caregiver_data,caregiver_public),
        ]+[("relative",item,public) for public,item in relative_rows]
        for role,item,subject in specs:
            account=item["account"]
            account_id=authmod.create_account(con,account["username"],account["password"],role,subject=subject,
                patient_public_id=patient_public,device_id=system_id,system_id=system_id,component_id=None,
                simulated=bool(data.get("simulated",True)),commit=False)
            accounts.append({"id":account_id,"username":account["username"].strip().lower(),"role":role,"subject":subject})
            con.execute("""INSERT INTO care_circle_members(system_id,patient_public_id,role,person_public_id,account_id,name,relationship,created_at)
                           VALUES (?,?,?,?,?,?,?,?)""",(system_id,patient_public,role,subject,account_id,item["name"],item.get("relationship",""),registrymod.now()))
        assignment=None
        if data.get("assign_to_system",True):
            old=con.execute("SELECT * FROM wheelchair_assignments WHERE device_id=?",(system_id,)).fetchone()
            version=int(old["version"])+1 if old else 1;stamp=registrymod.now()
            con.execute("""INSERT INTO wheelchair_assignments VALUES (?,?,?,?,?,?)
                           ON CONFLICT(device_id) DO UPDATE SET patient_id=excluded.patient_id,patient_public_id=excluded.patient_public_id,
                           assigned_by_role=excluded.assigned_by_role,assigned_at=excluded.assigned_at,version=excluded.version""",
                        (system_id,patient_id,patient_public,"admin",stamp,version))
            con.execute("UPDATE systems SET patient_public_id=?,updated_at=? WHERE system_id=?",(patient_public,stamp,system_id))
            con.execute("UPDATE system_components SET patient_public_id=?,updated_at=? WHERE system_id=?",(patient_public,stamp,system_id))
            assignment={"system_id":system_id,"device_id":system_id,"patient_id":patient_public,"version":version}
        con.commit()
    except Exception:
        con.rollback();raise
    return {"system":registrymod.get_system(con,system_id),"patient":patient_payload(get_patient(con,patient_public),"admin"),
            "doctor":{"public_id":doctor_public,"name":doctor_data["name"]},
            "caregiver":{"public_id":caregiver_public,"name":caregiver_data["name"]},
            "relatives":[{"public_id":public,"name":item["name"],"relationship":item.get("relationship","Relative")} for public,item in relative_rows],
            "accounts":accounts,"assignment":assignment}



def _clean_public_url(value, protocols):
    value = str(value or "").strip().rstrip("/")
    parsed = urlparse(value)
    return value if parsed.scheme in protocols and parsed.netloc else None

def connection_config(handler=None):
    """Public, secret-free connection settings for dashboard discovery.

    Environment is the deployment source of truth. The same values are used
    by dashboard config.json and the Pi, ESP32, Mega, Proteus and simulation
    examples. Tokens and passwords are never returned here.
    """
    source_mode = os.environ.get("DASHBOARD_SOURCE_MODE", "simulation").strip().lower()
    if source_mode not in {"simulation", "proteus", "hardware"}:
        source_mode = "simulation"
    host = handler.headers.get("Host", "nova-pi.local:8000") if handler else "nova-pi.local:8000"
    forwarded_proto = handler.headers.get("X-Forwarded-Proto", "http").split(",")[0].strip() if handler else "http"
    if forwarded_proto not in {"http", "https"}:
        forwarded_proto = "http"
    backend_url = _clean_public_url(os.environ.get("PUBLIC_BACKEND_URL"), {"http", "https"}) or f"{forwarded_proto}://{host}"
    pi_host = os.environ.get("PI_HOST", "nova-pi.local").strip() or "nova-pi.local"
    live_link_url = _clean_public_url(os.environ.get("LIVE_LINK_URL"), {"ws", "wss"}) or f"ws://{pi_host}:8765"
    return {
        "systemId": SYSTEM_ID,
        "componentIds": {
            "raspberryPi": registrymod.COMPONENT_IDS["raspberry_pi"],
            "esp32": registrymod.COMPONENT_IDS["esp32"],
            "arduinoMega": registrymod.COMPONENT_IDS["arduino_mega"],
        },
        "sourceMode": source_mode,
        "backendUrl": backend_url,
        "liveLinkUrl": live_link_url,
        "piHost": pi_host,
        "autoDiscover": True,
        # Public map settings only. A browser Maps key is referrer-restricted
        # by design; never put a server key or any password here.
        "googleMapsApiKey": os.environ.get("GOOGLE_MAPS_BROWSER_KEY", ""),
        "maps": {"provider": "google", "defaultZoom": int(os.environ.get("MAPS_DEFAULT_ZOOM", "17"))},
        "gps": {"enabled": os.environ.get("GPS_ENABLED", "1") == "1",
                "staleAfterSeconds": 30, "source": "pi"},
    }

def connection_status(con=None):
    """Backend reachability is separate from fresh wheelchair telemetry."""
    last = None
    fresh = False
    if con is not None:
        row = con.execute("SELECT recorded_at, source, connection_status FROM telemetry ORDER BY id DESC LIMIT 1").fetchone()
        if row:
            last = dict(row)
            try:
                stamp = datetime.fromisoformat(str(row["recorded_at"]).replace("Z", "+00:00"))
                if stamp.tzinfo is None:
                    stamp = stamp.replace(tzinfo=timezone.utc)
                fresh = (datetime.now(timezone.utc) - stamp).total_seconds() <= 10
            except ValueError:
                fresh = False
    return {
        "gps": gpsmod.gps_status(con, SYSTEM_ID) if con is not None else {"available": False, "fix": False, "stale": True, "latest": None},
        "backendReachable": True,
        "telemetryFresh": fresh,
        "lastTelemetry": last,
        "detail": "Backend settings loaded. Live Connection still needs a verified Live Link packet.",
    }

class Handler(BaseHTTPRequestHandler):
    server_version = "WheelchairDashboard/1.0"

    def log_message(self, fmt, *args):
        if os.environ.get("LOG_REQUESTS") == "1":
            super().log_message(fmt, *args)

    def send_json(self, status: int, data) -> None:
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        origin=self.headers.get("Origin",""); allowed=[x.strip() for x in os.environ.get("CORS_ORIGINS","https://siam-capstone-2027.github.io,http://127.0.0.1:8000,http://localhost:8000").split(",") if x.strip()]
        if origin in allowed:
            self.send_header("Access-Control-Allow-Origin", origin); self.send_header("Vary", "Origin")
        self.send_header("X-Content-Type-Options", "nosniff"); self.send_header("X-Frame-Options", "DENY"); self.send_header("Referrer-Policy", "no-referrer"); self.send_header("Cache-Control", "no-store"); self.send_header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Device-ID, X-System-ID, X-Component-ID, X-Patient-ID, X-Assignment-Version")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_json(204, {})

    def auth(self):
        header = self.headers.get("Authorization", "")
        token = header[7:].strip() if header.lower().startswith("bearer ") else ""
        if not token:
            token = parse_qs(urlparse(self.path).query).get("token", [""])[0]
        if token:
            con=connect()
            try:
                session=authmod.authenticate(con, token)
                if session: return session
            finally: con.close()
        return tokens().get(token)

    def require_auth(self):
        auth = self.auth()
        if not auth:
            self.send_json(401, {"error": "unauthorized", "message": "Valid role token required"})
        return auth

    def require_permission(self, auth, permission):
        if not authmod.can(auth, permission):
            self.send_json(403, {"error": "forbidden", "permission": permission}); return False
        return True
    def client_ip(self): return self.headers.get("X-Forwarded-For", self.client_address[0]).split(",")[0].strip()
    def body_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        path, q = parsed.path.rstrip("/") or "/", parse_qs(parsed.query)
        if path == "/health":
            return self.send_json(200, {"status": "ok", "simulated": True, "time": datetime.now(timezone.utc).isoformat()})
        if path == "/ws/telemetry":
            return self.websocket(q)
        if path == "/api/auth/permissions":
            return self.send_json(200, {"roles": {r: sorted(v) for r,v in authmod.PERMISSIONS.items()}, "simulated_demo_accounts": os.environ.get("DEMO_AUTH")=="1"})
        if path == "/api/connection/config":
            con = connect()
            try:
                return self.send_json(200, {"config": connection_config(self), "status": connection_status(con)})
            finally:
                con.close()
        auth = self.require_auth()
        if not auth:
            return
        con = connect()
        try:
            if path == "/api/connection/status":
                return self.send_json(200, {"config": connection_config(self), "status": connection_status(con), "role": auth["role"]})
            if path in {"/api/gps/latest", "/api/gps/status", "/api/gps/route"}:
                if not self.require_permission(auth, "gps:read"): return
                a = get_assignment(con)
                if a and not can_access(auth, a["patient_public_id"], con):
                    return self.send_json(403, {"error": "patient_scope_forbidden"})
                if path == "/api/gps/route":
                    limit = q.get("limit", ["200"])[0]
                    return self.send_json(200, {"system_id": DEVICE_ID, "points": gpsmod.gps_route(con, DEVICE_ID, limit)})
                status = gpsmod.gps_status(con, DEVICE_ID)
                return self.send_json(200, {"system_id": DEVICE_ID, **status})
            if path == "/api/summary":
                if not self.require_permission(auth,"summary:read"): return
                counts = {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                          for t in ["patients", "doctors", "caregivers", "relatives", "medications", "prescriptions", "telemetry"]}
                return self.send_json(200, {"simulated": True, "real_patients": 0, "counts": counts,
                                            "role": auth["role"]})
            if path == "/api/auth/me":
                scope=scopemod.resolve_scope(con,auth,DEVICE_ID,default_patient_id=(get_assignment(con) or {}).get("patient_public_id"))
                return self.send_json(200, {"account": auth, "permissions": sorted(authmod.PERMISSIONS.get(auth["role"],[])), "chatbot_scope": scopemod.public_scope(scope) if scope else None})
            if path == "/api/admin/audit":
                if not self.require_permission(auth,"audit:read"): return
                rows=con.execute("SELECT * FROM audit_log ORDER BY id DESC LIMIT 200").fetchall(); return self.send_json(200,{"items":[dict(r) for r in rows]})
            if path == "/api/admin/accounts":
                if auth["role"]!="admin": return self.send_json(403,{"error":"admin_required"})
                rows=con.execute("SELECT id,username,role,subject,patient_public_id,device_id,system_id,component_id,active,failed_logins,locked_until,simulated,created_at FROM accounts ORDER BY id").fetchall(); return self.send_json(200,{"items":[dict(r) for r in rows]})
            if path == "/api/admin/systems":
                if auth["role"]!="admin":return self.send_json(403,{"error":"admin_required"})
                return self.send_json(200,{"items":registrymod.list_systems(con)})
            if path.startswith("/api/systems/"):
                system_id=path.split("/")[3];system=registrymod.get_system(con,system_id)
                if not system:return self.send_json(404,{"error":"system_not_found"})
                if not registry_visible(con,auth,system):return self.send_json(403,{"error":"system_scope_forbidden"})
                return self.send_json(200,{"system":system,"role":auth["role"]})
            if path == "/api/wheelchair":
                a=get_assignment(con)
                if a and not can_access(auth,a["patient_public_id"],con): return self.send_json(403,{"error":"patient_scope_forbidden"})
                row=get_patient(con,a["patient_public_id"]) if a else None
                return self.send_json(200,{"mode":"single_wheelchair","system_id":DEVICE_ID,"assignment":a,"system":registrymod.get_system(con,DEVICE_ID),"patient":patient_payload(row,auth["role"]) if row else None,"role":auth["role"]})
            if path == "/api/patients":
                if auth["role"] != "admin":
                    pid=auth.get("patient_id") or (get_assignment(con) or {}).get("patient_public_id")
                    row = get_patient(con, pid) if pid and can_access(auth,pid,con) else None
                    return self.send_json(200, {"items": [patient_payload(row, auth["role"])] if row else [], "total": 1 if row else 0})
                limit = min(max(int(q.get("limit", ["25"])[0]), 1), 100)
                offset = max(int(q.get("offset", ["0"])[0]), 0)
                where, params = [], []
                if q.get("q"):
                    where.append("(p.public_id LIKE ? OR p.name LIKE ? OR p.district LIKE ?)")
                    term = f"%{q['q'][0]}%"
                    params += [term, term, term]
                if q.get("doctor_id"):
                    where.append("d.public_id=?"); params.append(q["doctor_id"][0])
                if q.get("caregiver_id"):
                    where.append("c.public_id=?"); params.append(q["caregiver_id"][0])
                if q.get("risk_level"):
                    where.append("p.risk_level=?"); params.append(q["risk_level"][0])
                clause = " WHERE " + " AND ".join(where) if where else ""
                total = con.execute(f"""SELECT COUNT(*) FROM patients p JOIN doctors d ON d.id=p.doctor_id
                    JOIN caregivers c ON c.id=p.caregiver_id{clause}""", params).fetchone()[0]
                rows = con.execute(f"""SELECT p.*, d.public_id doctor_public_id, d.name doctor_name,
                    d.specialty doctor_specialty, c.public_id caregiver_public_id, c.name caregiver_name,
                    r.public_id relative_public_id, r.name relative_name, r.relationship relative_relationship
                    FROM patients p JOIN doctors d ON d.id=p.doctor_id JOIN caregivers c ON c.id=p.caregiver_id
                    LEFT JOIN relatives r ON r.patient_id=p.id{clause}
                    ORDER BY p.id LIMIT ? OFFSET ?""", params + [limit, offset]).fetchall()
                return self.send_json(200, {"items": [patient_payload(r, auth["role"]) for r in rows],
                                            "total": total, "limit": limit, "offset": offset})
            if path.startswith("/api/patients/"):
                parts = path.split("/")
                public_id = parts[3]
                if not can_access(auth, public_id, con):
                    return self.send_json(403, {"error": "forbidden"})
                row = get_patient(con, public_id)
                if not row:
                    return self.send_json(404, {"error": "patient_not_found"})
                if len(parts) == 5 and parts[4] == "essential":
                    scope=scopemod.resolve_scope(con,auth,DEVICE_ID,selected_patient_id=public_id,default_patient_id=(get_assignment(con) or {}).get("patient_public_id"))
                    if not scope or scope["patient_id"]!=public_id:
                        return self.send_json(403, {"error": "forbidden", "message": scopemod.GENERIC_REFUSAL})
                    return self.send_json(200,essential_payload(con,auth,scope))
                if len(parts) == 5 and parts[4] == "medications":
                    meds = con.execute("""SELECT m.*, d.public_id prescriber_public_id, d.name prescriber_name
                        FROM medications m JOIN doctors d ON d.id=m.prescriber_doctor_id
                        WHERE m.patient_id=? ORDER BY m.schedule, m.medicine""", (row["id"],)).fetchall()
                    return self.send_json(200, {"patient_id": public_id, "items": [dict(m) for m in meds]})
                if len(parts) == 5 and parts[4] == "telemetry":
                    rows = con.execute("SELECT * FROM telemetry WHERE patient_id=? ORDER BY id DESC LIMIT 50",
                                       (row["id"],)).fetchall()
                    return self.send_json(200, {"patient_id": public_id, "items": [dict(r) for r in rows]})
                payload = patient_payload(row, auth["role"])
                payload["medications"] = [dict(m) for m in con.execute(
                    "SELECT * FROM medications WHERE patient_id=? ORDER BY schedule, medicine", (row["id"],))]
                return self.send_json(200, payload)
            if path == "/api/ai/history":
                selected=q.get("selected_patient_id",[None])[0]
                scope=scopemod.resolve_scope(con,auth,DEVICE_ID,selected_patient_id=selected,default_patient_id=(get_assignment(con) or {}).get("patient_public_id"))
                if not scope:return self.send_json(403,{"error":"forbidden","message":scopemod.GENERIC_REFUSAL})
                return self.send_json(200,{"scope":scopemod.public_scope(scope),"items":scopemod.recent_context(con,scope)})
            if path == "/api/doctors":
                if not self.require_permission(auth,"doctor:read"): return
                limit = min(max(int(q.get("limit", ["25"])[0]), 1), 100)
                offset = max(int(q.get("offset", ["0"])[0]), 0)
                rows = con.execute("SELECT * FROM doctors ORDER BY id LIMIT ? OFFSET ?", (limit, offset)).fetchall()
                total = con.execute("SELECT COUNT(*) FROM doctors").fetchone()[0]
                return self.send_json(200, {"items": [dict(r) for r in rows], "total": total})
            if path.startswith("/api/doctors/"):
                row = con.execute("SELECT * FROM doctors WHERE public_id=?", (path.split("/")[3],)).fetchone()
                return self.send_json(200 if row else 404, dict(row) if row else {"error": "doctor_not_found"})
            if path == "/api/telemetry/stream":
                return self.sse(auth, q)
            return self.send_json(404, {"error": "not_found"})
        except (ValueError, json.JSONDecodeError) as exc:
            return self.send_json(400, {"error": "bad_request", "message": str(exc)})
        finally:
            con.close()

    def do_POST(self):
        path = urlparse(self.path).path.rstrip("/")
        if path in {"/api/auth/login","/api/auth/refresh"}:
            try: data=self.body_json()
            except Exception: return self.send_json(400,{"error":"invalid_json"})
            con=connect()
            try:
                if path.endswith("login"):
                    system_id=str(data.get("system_id") or data.get("device_id") or data.get("project_id") or "").strip()
                    if system_id:
                        if system_id != DEVICE_ID:
                            return self.send_json(401,{"error":"invalid_credentials","message":"Login failed. Check Project/Device ID and password."})
                        result,error=authmod.login_by_device(con,system_id,data.get("password",""),data.get("username") or None,self.client_ip(),self.headers.get("User-Agent",""))
                        if error=="ambiguous_password":
                            return self.send_json(409,{"error":error,"needs_username":True,"message":"This password matches more than one user on this wheelchair. Enter your username as well."})
                        if error: return self.send_json(429 if error in {"rate_limited","account_locked"} else 401,{"error":error,"message":"Login failed. Check Project/Device ID and password."})
                        return self.send_json(200,result)
                    result,error=authmod.login(con,data.get("username",""),data.get("password",""),self.client_ip(),self.headers.get("User-Agent",""))
                    if error: return self.send_json(429 if error in {"rate_limited","account_locked"} else 401,{"error":error,"message":"Login failed. Check username and password."})
                    return self.send_json(200,result)
                result=authmod.refresh(con,data.get("refresh_token",""),self.client_ip(),self.headers.get("User-Agent",""))
                return self.send_json(200 if result else 401,result or {"error":"refresh_expired_or_revoked"})
            finally: con.close()
        auth = self.require_auth()
        if not auth:
            return
        if path.startswith("/api/patients/") and path.endswith("/prescriptions/parse"):
            if not self.require_permission(auth,"prescription:upload"): return
            public_id=path.split("/")[3]
            length=int(self.headers.get("Content-Length","0") or 0);raw=self.rfile.read(length)
            con=connect()
            try:
                if not can_access(auth,public_id,con):return self.send_json(403,{"error":"forbidden"})
                row=get_patient(con,public_id)
                if not row:return self.send_json(404,{"error":"patient_not_found"})
                identity={"device_id":self.headers.get("X-Device-ID"),"system_id":self.headers.get("X-System-ID"),"component_id":self.headers.get("X-Component-ID"),"patient_id":public_id,"assignment_version":self.headers.get("X-Assignment-Version")}
                err=binding_error(con,identity) or registrymod.validate_device_binding(con,auth,identity,get_assignment(con))
                if err:return self.send_json(409,{"error":err,"message":"Prescription does not match assigned wheelchair patient."})
                patient=patient_payload(row,auth["role"]);text=extract_pdf_text(raw)
                if len(text)<20:return self.send_json(422,{"error":"no_extractable_text","message":"Upload a text PDF or verify manually."})
                parsed=parse_prescription(text,patient);parsed["live_comparison"]=compare_live(parsed,{"hr":row["hr"],"spo2":row["spo2"],"temp":row["temp_c"]})
                cur=con.execute("INSERT INTO prescription_uploads(patient_id,status,parsed_json,sha256,created_at,verified_by) VALUES (?,?,?,?,?,?)",(row["id"],"pending_verification",json.dumps(parsed),parsed["sha256"],datetime.now(timezone.utc).isoformat(),""));con.commit()
                return self.send_json(201,{"upload_id":cur.lastrowid,"device_id":DEVICE_ID,"patient_id":public_id,**parsed})
            except Exception as exc:return self.send_json(400,{"error":"prescription_parse_failed","message":str(exc)})
            finally:con.close()
        try:
            data = self.body_json()
        except Exception as exc:
            return self.send_json(400, {"error": "invalid_json", "message": str(exc)})
        con = connect()
        try:
            if path in {"/api/auth/logout","/api/auth/logout-all"}:
                if "account_id" not in auth: return self.send_json(400,{"error":"session_required"})
                authmod.logout(con,auth,path.endswith("logout-all")); return self.send_json(200,{"status":"logged_out"})
            if path == "/api/admin/systems":
                if auth["role"]!="admin":return self.send_json(403,{"error":"admin_required"})
                try:
                    con.execute("BEGIN IMMEDIATE");system=registrymod.enroll_system(con,data,auth.get("username","admin"),commit=False);con.commit()
                except Exception as exc:
                    con.rollback();code=409 if str(exc).startswith("duplicate_") else 400;return self.send_json(code,{"error":str(exc)})
                authmod.audit(con,auth.get("username"),auth["role"],"registry.system_enroll",system["system_id"],"success",self.client_ip())
                return self.send_json(201,{"system":system})
            if path.startswith("/api/admin/systems/") and path.endswith("/components"):
                if auth["role"]!="admin":return self.send_json(403,{"error":"admin_required"})
                system_id=path.split("/")[4]
                try:
                    con.execute("BEGIN IMMEDIATE");component=registrymod.enroll_component(con,system_id,data,auth.get("username","admin"),commit=False)
                    account=None
                    if data.get("account"):
                        acct=data["account"];system=registrymod.get_system(con,system_id)
                        account_id=authmod.create_account(con,acct["username"],acct["password"],"device",subject=component["component_id"],
                            patient_public_id=component.get("patient_public_id"),device_id=system_id,system_id=system_id,
                            component_id=component["component_id"],simulated=bool(data.get("simulated",True)),commit=False)
                        account={"id":account_id,"username":acct["username"].strip().lower(),"role":"device","system_id":system_id,"component_id":component["component_id"]}
                    con.commit()
                except Exception as exc:
                    con.rollback();code=409 if str(exc).startswith("duplicate_") else 400;return self.send_json(code,{"error":str(exc)})
                authmod.audit(con,auth.get("username"),auth["role"],"registry.component_enroll",component["component_id"],"success",self.client_ip(),{"system_id":system_id})
                return self.send_json(201,{"component":component,"account":account,"system":registrymod.get_system(con,system_id)})
            if path == "/api/admin/care-circle":
                if auth["role"]!="admin":return self.send_json(403,{"error":"admin_required"})
                try:result=enroll_care_circle(con,data,auth.get("username","admin"))
                except Exception as exc:
                    code=409 if str(exc).startswith("duplicate_") or "UNIQUE constraint" in str(exc) else 400
                    return self.send_json(code,{"error":str(exc)})
                authmod.audit(con,auth.get("username"),auth["role"],"registry.care_circle_enroll",result["patient"]["public_id"],"success",self.client_ip(),{"system_id":result["system"]["system_id"],"accounts":len(result["accounts"])})
                return self.send_json(201,result)
            if path == "/api/admin/accounts":
                if auth["role"]!="admin": return self.send_json(403,{"error":"admin_required"})
                try:
                    aid=authmod.create_account(con,data["username"],data["password"],data["role"],data.get("subject"),data.get("patient_id"),data.get("device_id") or data.get("system_id"),simulated=bool(data.get("simulated",True)),system_id=data.get("system_id") or data.get("device_id"),component_id=data.get("component_id"))
                except Exception as exc: return self.send_json(400,{"error":str(exc)})
                authmod.audit(con,auth.get("username"),auth["role"],"account.create",data["username"],"success",self.client_ip())
                return self.send_json(201,{"id":aid,"username":data["username"].lower(),"role":data["role"]})
            if path.startswith("/api/admin/accounts/") and path.endswith("/revoke-sessions"):
                if auth["role"]!="admin": return self.send_json(403,{"error":"admin_required"})
                aid=int(path.split("/")[4]);con.execute("UPDATE sessions SET revoked=1 WHERE account_id=?",(aid,));con.commit();authmod.audit(con,auth.get("username"),auth["role"],"account.revoke_sessions",str(aid),"success",self.client_ip());return self.send_json(200,{"status":"sessions_revoked"})
            if path == "/api/wheelchair/assignment":
                if auth["role"] not in {"doctor","admin"}:return self.send_json(403,{"error":"doctor_or_admin_confirmation_required"})
                if not data.get("confirm"):return self.send_json(409,{"error":"confirmation_required"})
                public_id=str(data.get("patient_id",""));row=get_patient(con,public_id)
                if not row:return self.send_json(404,{"error":"patient_not_found"})
                old=get_assignment(con);version=int(old["version"])+1 if old else 1;now=datetime.now(timezone.utc).isoformat()
                con.execute("INSERT INTO wheelchair_assignments VALUES (?,?,?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET patient_id=excluded.patient_id,patient_public_id=excluded.patient_public_id,assigned_by_role=excluded.assigned_by_role,assigned_at=excluded.assigned_at,version=excluded.version",(DEVICE_ID,row["id"],public_id,auth["role"],now,version));con.execute("UPDATE systems SET patient_public_id=?,updated_at=? WHERE system_id=?",(public_id,now,DEVICE_ID));con.execute("UPDATE system_components SET patient_public_id=?,updated_at=? WHERE system_id=?",(public_id,now,DEVICE_ID));con.commit()
                authmod.audit(con,auth.get("username"),auth["role"],"wheelchair.assignment",public_id,"success",self.client_ip(),{"version":version})
                return self.send_json(200,{"mode":"single_wheelchair","assignment":get_assignment(con),"patient":patient_payload(row,auth["role"])})
            if path == "/api/ai/reply":
                if not self.require_permission(auth,"ai:use"): return
                msg=str(data.get("message",""))[:4000]
                ctx=data.get("context",{}) if isinstance(data.get("context",{}),dict) else {}
                # Only a doctor selection is read from the client. Essential
                # data, recent context and patient identity in the request
                # are ignored and rebuilt from the authenticated scope.
                selected=data.get("selected_patient_id") or ctx.get("selected_patient_id")
                scope=scopemod.resolve_scope(con,auth,DEVICE_ID,selected_patient_id=selected,default_patient_id=(get_assignment(con) or {}).get("patient_public_id"))
                dashboard_language=data.get("dashboard_language") or ctx.get("dashboard_language")
                explicit_language=data.get("explicit_language") or ctx.get("explicit_language")
                reply_language=data.get("reply_language") or ctx.get("reply_language")
                if not scope:
                    lang=scopemod.explicit_language_request(msg) or scopemod.clean_language(explicit_language) or scopemod.clean_language(dashboard_language,"en")
                    refusal=scopemod.generic_refusal(lang)
                    return self.send_json(403,{"error":"forbidden","reply":refusal,"message":refusal,"language":lang,"reply_language":lang,"dashboard_language":scopemod.clean_language(dashboard_language,"en"),"explicit_language":scopemod.clean_language(explicit_language),"voice_language":lang,"tts_language":lang})
                language_state=scopemod.resolve_language_state(con,scope,msg,dashboard_language,explicit_language,reply_language)
                lang=language_state["reply_language"]
                ess=essential_payload(con,auth,scope) or {}
                if scopemod.cross_patient_request(msg,scope):
                    reply=scopemod.generic_refusal(lang)
                    scopemod.record_exchange(con,scope,msg,reply,"scope_refusal")
                    return self.send_json(200,{"reply":reply,"source":"scope_guard","identity":"NOVA","tone":"warm professional woman companion","scope":scopemod.public_scope(scope),**{k:v for k,v in language_state.items() if k!="explicit_request"}})
                low=msg.lower(); meds=ess.get("medications") or []
                explicit_only=bool(language_state.get("explicit_request")) and len(msg.split())<=7
                if explicit_only:
                    reply=("ঠিক আছে, বন্ধু। এখন থেকে বাংলায় কথা বলবো। আপনার অবস্থা জানতে চান, নাকি ওষুধের সময়?" if lang=="bn" else "Alright, my friend. I will speak in English now. How can I help you?")
                elif any(x in low for x in ["chest pain","ambulance","emergency","cannot breathe","বুকে ব্যথা","শ্বাসকষ্ট","অ্যাম্বুলেন্স"]):
                    reply=("আমি এটাকে জরুরি হিসেবে নিচ্ছি। অনুগ্রহ করে স্থির থাকুন। আমি এখনই জরুরি সতর্কতা পাঠাচ্ছি। উপসর্গ বেশি হলে এখনই জরুরি সাহায্য ডাকুন।" if lang=="bn" else "I am treating this as urgent. Please stay still. I will raise an emergency alert now. Call emergency help immediately if symptoms are severe.")
                elif any(x in low for x in ["increase dose","double dose","change medicine","diagnose","ডোজ বাড়া","রোগ নির্ণয়"]):
                    reply=("আমি রোগ নির্ণয় করতে বা ওষুধের ডোজ বদলাতে পারি না। অনুগ্রহ করে যাচাই করা প্রেসক্রিপশন মানুন আর ডাক্তারকে জিজ্ঞাসা করুন।" if lang=="bn" else "I cannot diagnose or change medicine dose. Please follow the verified prescription and ask your doctor.")
                elif any(x in low for x in ["medicine","medication","tablet","osudh","oshudh","ওষুধ"]):
                    if meds:
                        items=", ".join(str(m.get("medicine") or m.get("name"))+" "+str(m.get("strength",""))+(" সময় " if lang=="bn" else " at ")+str(m.get("schedule") or m.get("time","")) for m in meds[:4])
                        reply=(f"আপনার যাচাই করা ওষুধের তালিকায় আছে {items}। আমি সময়মতো মনে করিয়ে দেবো।" if lang=="bn" else f"Your verified routine includes {items}. I will remind you on time.")
                    else:
                        reply=("এখনো যাচাই করা ওষুধের তালিকা সংরক্ষিত নেই। ডাক্তারের প্রেসক্রিপশন ছাড়া আমি কোনো ওষুধ বানিয়ে বলবো না।" if lang=="bn" else "No verified medicine routine is saved yet. I will not invent one without a doctor prescription.")
                elif any(x in low for x in ["doctor","appointment","ডাক্তার","সাক্ষাৎ"]):
                    doc=(ess.get("doctor") or {}).get("name","আপনার ডাক্তার" if lang=="bn" else "your doctor")
                    reply=(f"আমি আপনার পাশে আছি। আপনার সংরক্ষিত ডাক্তার হলেন {doc}। সাক্ষাতের রিমাইন্ডার চাইলে বলবেন।" if lang=="bn" else f"I am here with you. Your saved doctor is {doc}. Tell me if you want an appointment reminder.")
                elif any(x in low for x in ["caregiver","carer","পরিচর্যাকারী"]):
                    name=(ess.get('caregiver') or {}).get('name','লেখা নেই' if lang=="bn" else 'not recorded')
                    reply=(f"আপনার সংরক্ষিত পরিচর্যাকারী হলেন {name}।" if lang=="bn" else f"Your saved caregiver is {name}.")
                elif any(x in low for x in ["relative","family contact","emergency contact","পরিবার","জরুরি যোগাযোগ"]):
                    rel=ess.get("relative") or {}; name=rel.get('name','লেখা নেই' if lang=="bn" else 'not recorded')
                    reply=(f"আপনার সংরক্ষিত পরিবারের যোগাযোগ হলো {name}।" if lang=="bn" else f"Your saved family contact is {name}.")
                elif any(x in low for x in ["condition","how am i","obostha","অবস্থা"]):
                    profile=ess.get("profile") or {}
                    if lang=="bn":
                        reply=f"আপনার সর্বশেষ তথ্য হলো হৃদস্পন্দন {profile.get('hr','—')}, এসপিও২ {profile.get('spo2','—')} শতাংশ, তাপমাত্রা {profile.get('temp_c','—')} ডিগ্রি। এটা শুধু প্রাথমিক পরীক্ষা, রোগ নির্ণয় নয়। এখন কেমন লাগছে?"
                    else:
                        reply=f"Your latest readings are heart rate {profile.get('hr','—')}, SpO2 {profile.get('spo2','—')} percent, temperature {profile.get('temp_c','—')} degrees. This is screening only, not diagnosis. How are you feeling now?"
                else:
                    reply=("আমি নোভা, আপনার পাশে আছি। কেমন লাগছে বলুন, অথবা যাচাই করা ওষুধ, ডাক্তার বা সাক্ষাৎ নিয়ে জিজ্ঞাসা করুন।" if lang=="bn" else "I am NOVA, here with you. Tell me how you are feeling, or ask about your verified medicine, doctor or appointment.")
                if language_state.get("explicit_request") and not explicit_only:
                    reply=("ঠিক আছে, বন্ধু। এখন থেকে বাংলায় কথা বলবো। " if lang=="bn" else "Alright, my friend. I will speak in English now. ")+reply
                scopemod.record_exchange(con,scope,msg,reply,"cloud")
                return self.send_json(200,{"reply":reply,"source":"cloud","identity":"NOVA","tone":"warm professional woman companion","scope":scopemod.public_scope(scope),"recent_context":scopemod.recent_context(con,scope),**{k:v for k,v in language_state.items() if k!="explicit_request"}})
            if path == "/api/sync/events":
                if not self.require_permission(auth,"sync:write"): return
                selected=data.get("selected_patient_id") or data.get("patient_id")
                scope=scopemod.resolve_scope(con,auth,DEVICE_ID,selected_patient_id=selected,default_patient_id=(get_assignment(con) or {}).get("patient_public_id"))
                if not scope:
                    return self.send_json(403,{"error":"forbidden","message":scopemod.GENERIC_REFUSAL})
                supplied_system=data.get("system_id") or data.get("wheelchair_id") or data.get("device_id")
                if supplied_system and supplied_system!=scope["system_id"]:
                    return self.send_json(409,{"error":"system_mismatch"})
                assignment=get_assignment(con) or {}
                if assignment.get("patient_public_id")==scope["patient_id"] and data.get("assignment_version") not in (None,"") and int(data["assignment_version"])!=int(assignment.get("version",1)):
                    return self.send_json(409,{"error":"assignment_version_mismatch"})
                if auth["role"]=="device":
                    err=registrymod.validate_device_binding(con,auth,{**data,"patient_id":scope["patient_id"]},assignment)
                    if err:return self.send_json(403,{"error":err})
                row=get_patient(con,scope["patient_id"]); accepted=[]; rejected=[]
                for ev in data.get("events",[])[:200]:
                    if not isinstance(ev,dict):continue
                    eid=str(ev.get("id","")); typ=str(ev.get("type","event")); payload=ev.get("payload",{})
                    if not eid or typ not in {"event","chat","reminder","telemetry","prescription_pending"}:
                        rejected.append(eid);continue
                    if isinstance(payload,dict):
                        payload_patient=payload.get("patient_id") or payload.get("patient_public_id")
                        payload_system=payload.get("system_id") or payload.get("device_id")
                        if (payload_patient and payload_patient!=scope["patient_id"]) or (payload_system and payload_system!=scope["system_id"]):
                            rejected.append(eid);continue
                    existing=con.execute("SELECT namespace_id FROM sync_events WHERE id=?",(eid,)).fetchone()
                    if existing and existing[0] and existing[0]!=scope["namespace_id"]:
                        rejected.append(eid);continue
                    con.execute("""INSERT OR IGNORE INTO sync_events
                        (id,patient_id,type,payload_json,created_at,received_at,namespace_id,system_id,patient_public_id,account_key,role)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                        (eid,row["id"] if row else None,typ,json.dumps(payload),str(ev.get("created_at","")),datetime.now(timezone.utc).isoformat(),
                         scope["namespace_id"],scope["system_id"],scope["patient_id"],scope["account_key"],scope["role"]))
                    # Offline chat enters only this namespace memory.
                    if typ=="chat" and isinstance(payload,dict) and payload.get("message") and payload.get("reply"):
                        already=con.execute("SELECT 1 FROM chatbot_messages WHERE namespace_id=? AND speaker='user' AND text=? AND created_at=?",(scope["namespace_id"],str(payload["message"])[:4000],str(ev.get("created_at","")))).fetchone()
                        if not already:
                            scopemod.record_exchange(con,scope,str(payload["message"]),str(payload["reply"]),str(payload.get("source","offline_sync")))
                    accepted.append(eid)
                con.commit()
                return self.send_json(200,{"accepted":accepted,"rejected":rejected,"essential":essential_payload(con,auth,scope),"scope":scopemod.public_scope(scope),"status":"Synced","conflict_rule":"verified_prescription_wins"})
            if path == "/api/patients":
                if not self.require_permission(auth,"patient:create"): return
                next_id = con.execute("SELECT COALESCE(MAX(id),0)+1 FROM patients").fetchone()[0]
                public_id = data.get("public_id") or f"PAT-{next_id:06d}"
                conditions = data.get("conditions", [])
                mask = sum(1 << CONDITIONS.index(c) for c in conditions if c in CONDITIONS)
                con.execute("""INSERT INTO patients VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", (
                    next_id, public_id, data.get("name", "Simulated Patient"), int(data.get("age", 60)),
                    data.get("sex", "Other"), data.get("blood_group", "O+"), data.get("district", "Dhaka"),
                    data.get("mobility", "Manual wheelchair"), data.get("risk_level", "Moderate"), mask,
                    1 << (len(ALLERGIES) - 1), int(data.get("doctor_id", 1)), int(data.get("caregiver_id", 1)),
                    data.get("email", f"patient{next_id:06d}@example.invalid"),
                    data.get("phone_masked", "+8801******00"), data.get("emergency_note", "Call relative first"),
                    int(data.get("hr", 75)), int(data.get("spo2", 97)), float(data.get("temp_c", 36.5)),
                    int(data.get("battery", 82)), data.get("motion_status", "Stationary"),
                    data.get("connection_status", "Live Connection"), datetime.now(timezone.utc).isoformat()))
                con.commit()
                return self.send_json(201, patient_payload(get_patient(con, public_id), auth["role"]))
            if path.startswith("/api/patients/") and path.endswith("/medications"):
                if not self.require_permission(auth,"medication:create"): return
                public_id = path.split("/")[3]
                if not can_access(auth,public_id,con): return self.send_json(403,{"error":"forbidden"})
                row = get_patient(con, public_id)
                if not row:
                    return self.send_json(404, {"error": "patient_not_found"})
                cur = con.execute("""INSERT INTO medications(patient_id,medicine,strength,purpose,schedule,
                    schedule_label,prescriber_doctor_id,start_date,review_date,adherence_percent,instruction)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?)""", (
                    row["id"], data["medicine"], data.get("strength", ""), data.get("purpose", ""),
                    data.get("schedule", "08:00"), data.get("schedule_label", "Morning"),
                    int(data.get("prescriber_doctor_id", row["doctor_id"])),
                    data.get("start_date", "2026-12-20"), data.get("review_date", "2027-01-20"),
                    int(data.get("adherence_percent", 90)), "Take only as prescribed. AI must not change dose."))
                con.commit()
                med = con.execute("SELECT * FROM medications WHERE id=?", (cur.lastrowid,)).fetchone()
                return self.send_json(201, dict(med))
            if path.startswith("/api/prescription-uploads/") and path.endswith("/confirm"):
                if not self.require_permission(auth,"prescription:verify"): return
                upload_id=int(path.split("/")[3]);up=con.execute("SELECT * FROM prescription_uploads WHERE id=?",(upload_id,)).fetchone()
                if not up:return self.send_json(404,{"error":"upload_not_found"})
                patient=con.execute("SELECT * FROM patients WHERE id=?",(up["patient_id"],)).fetchone()
                if not patient or not can_access(auth,patient["public_id"],con):return self.send_json(404,{"error":"upload_not_found"})
                if up["status"]!="pending_verification":return self.send_json(409,{"error":"already_decided"})
                parsed=json.loads(up["parsed_json"])
                if data.get("decision")=="reject":
                    con.execute("UPDATE prescription_uploads SET status='rejected',verified_by=? WHERE id=?",(auth["role"],upload_id));con.commit();return self.send_json(200,{"status":"rejected"})
                if parsed.get("warnings") and not data.get("acknowledge_warnings"):return self.send_json(409,{"error":"warnings_need_acknowledgement","warnings":parsed["warnings"]})
                err=binding_error(con,{**data,"patient_id":patient["public_id"]})
                if err:return self.send_json(409,{"error":err})
                for m in parsed["medications"]:
                    con.execute("""INSERT INTO medications(patient_id,medicine,strength,purpose,schedule,schedule_label,prescriber_doctor_id,start_date,review_date,adherence_percent,instruction) VALUES (?,?,?,?,?,?,?,?,?,?,?)""",(patient["id"],m["medicine"],m["strength"],parsed.get("condition","Verified prescription"),m["timing"] or "08:00",m["frequency"] or "Verified schedule",patient["doctor_id"],datetime.now(timezone.utc).date().isoformat(),"",100,m["instruction"] or "Take only as verified prescription states."))
                con.execute("INSERT INTO prescriptions(patient_id,doctor_id,condition_text,issued_date,review_date,status,source,confidence) VALUES (?,?,?,?,?,?,?,?)",(patient["id"],patient["doctor_id"],parsed.get("condition",""),parsed.get("date",""),"","verified_upload","pdf_upload",parsed.get("confidence",0)))
                con.execute("UPDATE prescription_uploads SET status='verified',verified_by=? WHERE id=?",(auth["role"],upload_id));con.commit()
                return self.send_json(200,{"status":"verified","medications_added":len(parsed["medications"])})
            if path == "/api/gps":
                if not self.require_permission(auth,"gps:write"): return
                err=binding_error(con,data) or registrymod.validate_device_binding(con,auth,data,get_assignment(con))
                if err:return self.send_json(403 if auth["role"]=="device" else 409,{"error":err})
                public_id=data.get("patient_id") or (get_assignment(con) or {}).get("patient_public_id","")
                if not can_access(auth,public_id,con):return self.send_json(403,{"error":"forbidden"})
                point,gps_error=gpsmod.normalize_gps(data)
                if gps_error:return self.send_json(422,{"error":gps_error,"message":"GPS point rejected. No position was stored."})
                point_id=gpsmod.store_gps(con,DEVICE_ID,public_id,point)
                event={"id":point_id,"system_id":DEVICE_ID,"patient_id":public_id,"gps":point}
                publish(event)
                return self.send_json(201,event)
            if path == "/api/telemetry":
                if not self.require_permission(auth,"telemetry:write"): return
                err=binding_error(con,data) or registrymod.validate_device_binding(con,auth,data,get_assignment(con))
                if err:return self.send_json(403 if auth["role"]=="device" else 409,{"error":err})
                public_id = data.get("patient_id", "")
                if not can_access(auth, public_id, con):
                    return self.send_json(403, {"error": "forbidden"})
                row = get_patient(con, public_id)
                if not row:
                    return self.send_json(404, {"error": "patient_not_found"})
                gps_point=None
                if isinstance(data.get("gps"),dict) or data.get("lat") is not None or data.get("latitude") is not None:
                    gps_point,gps_error=gpsmod.normalize_gps(data)
                    if gps_error:return self.send_json(422,{"error":gps_error,"message":"GPS point rejected. Telemetry was not stored."})
                recorded = data.get("recorded_at") or datetime.now(timezone.utc).isoformat()
                cur = con.execute("""INSERT INTO telemetry(patient_id,hr,spo2,temp_c,battery,motion_status,
                    connection_status,source,recorded_at) VALUES (?,?,?,?,?,?,?,?,?)""", (
                    row["id"], data.get("hr"), data.get("spo2"), data.get("temp_c"), data.get("battery"),
                    data.get("motion_status"), data.get("connection_status", "Live Connection"),
                    data.get("source", "simulation"), recorded))
                con.execute("""UPDATE patients SET hr=COALESCE(?,hr), spo2=COALESCE(?,spo2),
                    temp_c=COALESCE(?,temp_c), battery=COALESCE(?,battery),
                    motion_status=COALESCE(?,motion_status), connection_status=?, vitals_recorded_at=?
                    WHERE id=?""", (data.get("hr"), data.get("spo2"), data.get("temp_c"), data.get("battery"),
                                    data.get("motion_status"), data.get("connection_status", "Live Connection"),
                                    recorded, row["id"]))
                con.commit()
                if gps_point:
                    gpsmod.store_gps(con,DEVICE_ID,public_id,gps_point)
                    data={**data,"gps":gps_point}
                event = {"id": cur.lastrowid, "patient_id": public_id, **data, "recorded_at": recorded}
                publish(event)
                return self.send_json(201, event)
            return self.send_json(404, {"error": "not_found"})
        except (KeyError, ValueError, sqlite3.IntegrityError) as exc:
            return self.send_json(400, {"error": "bad_request", "message": str(exc)})
        finally:
            con.close()

    def do_PATCH(self):
        path = urlparse(self.path).path.rstrip("/")
        auth = self.require_auth()
        if not auth:
            return
        if auth["role"] not in {"doctor", "caregiver", "admin"}:
            return self.send_json(403, {"error": "forbidden"})
        if not path.startswith("/api/patients/"):
            return self.send_json(404, {"error": "not_found"})
        public_id = path.split("/")[3]
        data = self.body_json()
        allowed = {"name", "age", "district", "mobility", "risk_level", "emergency_note",
                   "hr", "spo2", "temp_c", "battery", "motion_status", "connection_status"} if auth["role"] in {"doctor","admin"} else {"district","mobility","emergency_note","motion_status","connection_status"}
        updates = {k: v for k, v in data.items() if k in allowed}
        if not updates:
            return self.send_json(400, {"error": "no_allowed_fields"})
        con = connect()
        try:
            if not can_access(auth,public_id,con): return self.send_json(403,{"error":"forbidden"})
            sql = "UPDATE patients SET " + ", ".join(f"{k}=?" for k in updates) + " WHERE public_id=?"
            cur = con.execute(sql, list(updates.values()) + [public_id])
            con.commit()
            if cur.rowcount == 0:
                return self.send_json(404, {"error": "patient_not_found"})
            return self.send_json(200, patient_payload(get_patient(con, public_id), auth["role"]))
        finally:
            con.close()

    def sse(self, auth, q):
        public_id = q.get("patient_id", [auth.get("subject", "")])[0]
        if not can_access(auth, public_id, con):
            return self.send_json(403, {"error": "forbidden"})
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        origin=self.headers.get("Origin",""); allowed=[x.strip() for x in os.environ.get("CORS_ORIGINS","https://siam-capstone-2027.github.io,http://127.0.0.1:8000,http://localhost:8000").split(",") if x.strip()]
        if origin in allowed:
            self.send_header("Access-Control-Allow-Origin", origin); self.send_header("Vary", "Origin")
        self.send_header("X-Content-Type-Options", "nosniff"); self.send_header("X-Frame-Options", "DENY"); self.send_header("Referrer-Policy", "no-referrer"); self.send_header("Cache-Control", "no-store"); self.send_header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        self.end_headers()
        sub = {"patient_id": public_id, "queue": []}
        with LOCK:
            SUBSCRIBERS.append(sub)
        try:
            self.wfile.write(b"event: ready\ndata: {\"status\":\"Live Connection\"}\n\n"); self.wfile.flush()
            deadline = time.time() + float(q.get("seconds", ["25"])[0])
            while time.time() < deadline:
                with LOCK:
                    events, sub["queue"] = sub["queue"], []
                for event in events:
                    self.wfile.write(f"event: telemetry\ndata: {json.dumps(event)}\n\n".encode()); self.wfile.flush()
                time.sleep(0.1)
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            with LOCK:
                if sub in SUBSCRIBERS:
                    SUBSCRIBERS.remove(sub)

    def websocket(self, q):
        auth = self.require_auth()
        if not auth:
            return
        public_id = q.get("patient_id", [auth.get("patient_id") or auth.get("subject", "")])[0]
        con=connect(); ok=can_access(auth, public_id, con); con.close()
        if not ok:
            return self.send_json(403, {"error": "forbidden"})
        key = self.headers.get("Sec-WebSocket-Key")
        if not key:
            return self.send_json(426, {"error": "websocket_upgrade_required"})
        accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        self.send_response(101)
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", accept)
        self.end_headers()
        sub = {"patient_id": public_id, "queue": []}
        with LOCK:
            SUBSCRIBERS.append(sub)
        try:
            hub = LIVE_HUBS.setdefault(public_id, Hub())
            self.ws_send(hub.snapshot())
            self.connection.settimeout(0.2)
            deadline = time.time() + float(q.get("seconds", ["3600"])[0])
            while time.time() < deadline:
                with LOCK:
                    events, sub["queue"] = sub["queue"], []
                for event in events:
                    self.ws_send(event)
                try:
                    frame = self.rfile.read(2)
                    if frame and len(frame) == 2 and (frame[0] & 0x0F) == 8:
                        break
                    if frame and len(frame) == 2:
                        length = frame[1] & 0x7F
                        masked = bool(frame[1] & 0x80)
                        if length == 126:
                            length = struct.unpack("!H", self.rfile.read(2))[0]
                        elif length == 127:
                            length = struct.unpack("!Q", self.rfile.read(8))[0]
                        mask = self.rfile.read(4) if masked else b""
                        payload = bytearray(self.rfile.read(length)) if length else bytearray()
                        if masked:
                            for i in range(len(payload)):
                                payload[i] ^= mask[i % 4]
                        if (frame[0] & 0x0F) == 9:
                            self.ws_send_raw(0x8A, bytes(payload))
                        elif (frame[0] & 0x0F) == 1 and payload:
                            try:
                                control = json.loads(bytes(payload).decode("utf-8"))
                            except (ValueError, UnicodeDecodeError):
                                control = None
                            hub = LIVE_HUBS.setdefault(public_id, Hub())
                            for reply in hub.handle(control):
                                self.ws_send(reply)
                except TimeoutError:
                    pass
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with LOCK:
                if sub in SUBSCRIBERS:
                    SUBSCRIBERS.remove(sub)

    def ws_send(self, data):
        self.ws_send_raw(0x81, json.dumps(data).encode())

    def ws_send_raw(self, opcode: int, payload: bytes):
        if len(payload) < 126:
            header = bytes([opcode, len(payload)])
        elif len(payload) < 65536:
            header = bytes([opcode, 126]) + struct.pack("!H", len(payload))
        else:
            header = bytes([opcode, 127]) + struct.pack("!Q", len(payload))
        self.wfile.write(header + payload)
        self.wfile.flush()


def publish(event: dict) -> None:
    """Assign a Live Link sequence number and queue the sealed packet."""
    payload = {k: v for k, v in event.items() if k not in ("patient_id",)}
    if "temp" not in payload and payload.get("temp_c") is not None:
        payload["temp"] = payload["temp_c"]
    if "motion" not in payload and payload.get("motion_status"):
        payload["motion"] = payload["motion_status"]
    with LOCK:
        hub = LIVE_HUBS.setdefault(event["patient_id"], Hub())
        packet = hub.publish(payload)
        for sub in SUBSCRIBERS:
            if sub["patient_id"] == event["patient_id"]:
                sub["queue"].append(packet)


def main() -> None:
    ensure_database()
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"Wheelchair dashboard backend on http://0.0.0.0:{port} (simulated data)", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
