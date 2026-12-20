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
from prescription import compare_live, extract_pdf_text, parse_prescription

ROOT = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("DATABASE_PATH", ROOT / "data" / "patients.sqlite3"))
GZ_PATH = Path(os.environ.get("DATASET_GZ", ROOT / "data" / "patients.sqlite3.gz"))
LOCK = threading.Lock()
SUBSCRIBERS: list[dict] = []

DEV_TOKENS = {
    "dev-doctor-token": {"role": "doctor", "subject": "DOC-00001"},
    "dev-caregiver-token": {"role": "caregiver", "subject": "CG-000001"},
    "dev-patient-token": {"role": "patient", "subject": "PAT-000001"},
    "dev-relative-token": {"role": "relative", "subject": "PAT-000001"},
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
    return con


def _ensure_prescription_tables():
    con=sqlite3.connect(DB_PATH);con.execute("""CREATE TABLE IF NOT EXISTS prescriptions(id INTEGER PRIMARY KEY,patient_id INTEGER,doctor_id INTEGER,condition_text TEXT,issued_date TEXT,review_date TEXT,status TEXT,source TEXT,confidence REAL)""");con.execute("""CREATE TABLE IF NOT EXISTS prescription_uploads(id INTEGER PRIMARY KEY,patient_id INTEGER,status TEXT,parsed_json TEXT,sha256 TEXT,created_at TEXT,verified_by TEXT)""");con.commit();con.close()

def tokens() -> dict:
    raw = os.environ.get("API_TOKENS_JSON", "")
    if raw:
        try:
            data = json.loads(raw)
            return data if isinstance(data, dict) else {}
        except json.JSONDecodeError:
            return {}
    if os.environ.get("ALLOW_DEV_TOKENS", "1") == "1":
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
        for key in ["email", "phone_masked", "emergency_note"]:
            d.pop(key, None)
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


def can_access(auth: dict, patient_public_id: str) -> bool:
    if auth["role"] in {"doctor", "caregiver"}:
        return True
    return auth.get("subject") == patient_public_id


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
        self.send_header("Access-Control-Allow-Origin", os.environ.get("CORS_ORIGIN", "*"))
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_json(204, {})

    def auth(self):
        header = self.headers.get("Authorization", "")
        token = header[7:].strip() if header.lower().startswith("bearer ") else ""
        if not token:
            token = parse_qs(urlparse(self.path).query).get("token", [""])[0]
        return tokens().get(token)

    def require_auth(self):
        auth = self.auth()
        if not auth:
            self.send_json(401, {"error": "unauthorized", "message": "Valid role token required"})
        return auth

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
        auth = self.require_auth()
        if not auth:
            return
        con = connect()
        try:
            if path == "/api/summary":
                counts = {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                          for t in ["patients", "doctors", "caregivers", "relatives", "medications", "prescriptions", "telemetry"]}
                return self.send_json(200, {"simulated": True, "real_patients": 0, "counts": counts,
                                            "role": auth["role"]})
            if path == "/api/patients":
                if auth["role"] in {"patient", "relative"}:
                    row = get_patient(con, auth["subject"])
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
                if not can_access(auth, public_id):
                    return self.send_json(403, {"error": "forbidden"})
                row = get_patient(con, public_id)
                if not row:
                    return self.send_json(404, {"error": "patient_not_found"})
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
            if path == "/api/doctors":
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
        auth = self.require_auth()
        if not auth:
            return
        if path.startswith("/api/patients/") and path.endswith("/prescriptions/parse"):
            public_id=path.split("/")[3]
            if not can_access(auth,public_id):return self.send_json(403,{"error":"forbidden"})
            length=int(self.headers.get("Content-Length","0") or 0);raw=self.rfile.read(length)
            con=connect()
            try:
                row=get_patient(con,public_id)
                if not row:return self.send_json(404,{"error":"patient_not_found"})
                patient=patient_payload(row,auth["role"]);text=extract_pdf_text(raw)
                if len(text)<20:return self.send_json(422,{"error":"no_extractable_text","message":"Scanned PDF needs OCR. Upload text PDF or verify manually."})
                parsed=parse_prescription(text,patient);parsed["live_comparison"]=compare_live(parsed,{"hr":row["hr"],"spo2":row["spo2"],"temp":row["temp_c"]})
                cur=con.execute("INSERT INTO prescription_uploads(patient_id,status,parsed_json,sha256,created_at,verified_by) VALUES (?,?,?,?,?,?)",(row["id"],"pending_verification",json.dumps(parsed),parsed["sha256"],datetime.now(timezone.utc).isoformat(),""));con.commit()
                return self.send_json(201,{"upload_id":cur.lastrowid,"patient_id":public_id,**parsed})
            except Exception as exc:return self.send_json(400,{"error":"prescription_parse_failed","message":str(exc)})
            finally:con.close()
        try:
            data = self.body_json()
        except Exception as exc:
            return self.send_json(400, {"error": "invalid_json", "message": str(exc)})
        con = connect()
        try:
            if path == "/api/patients":
                if auth["role"] != "doctor":
                    return self.send_json(403, {"error": "doctor_role_required"})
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
                if auth["role"] != "doctor":
                    return self.send_json(403, {"error": "doctor_role_required"})
                public_id = path.split("/")[3]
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
                if auth["role"] not in {"doctor","caregiver"}:return self.send_json(403,{"error":"doctor_or_caregiver_verification_required"})
                upload_id=int(path.split("/")[3]);up=con.execute("SELECT * FROM prescription_uploads WHERE id=?",(upload_id,)).fetchone()
                if not up:return self.send_json(404,{"error":"upload_not_found"})
                if up["status"]!="pending_verification":return self.send_json(409,{"error":"already_decided"})
                parsed=json.loads(up["parsed_json"])
                if data.get("decision")=="reject":
                    con.execute("UPDATE prescription_uploads SET status='rejected',verified_by=? WHERE id=?",(auth["role"],upload_id));con.commit();return self.send_json(200,{"status":"rejected"})
                if parsed.get("warnings") and not data.get("acknowledge_warnings"):return self.send_json(409,{"error":"warnings_need_acknowledgement","warnings":parsed["warnings"]})
                patient=con.execute("SELECT * FROM patients WHERE id=?",(up["patient_id"],)).fetchone()
                for m in parsed["medications"]:
                    con.execute("""INSERT INTO medications(patient_id,medicine,strength,purpose,schedule,schedule_label,prescriber_doctor_id,start_date,review_date,adherence_percent,instruction) VALUES (?,?,?,?,?,?,?,?,?,?,?)""",(patient["id"],m["medicine"],m["strength"],parsed.get("condition","Verified prescription"),m["timing"] or "08:00",m["frequency"] or "Verified schedule",patient["doctor_id"],datetime.now(timezone.utc).date().isoformat(),"",100,m["instruction"] or "Take only as verified prescription states."))
                con.execute("INSERT INTO prescriptions(patient_id,doctor_id,condition_text,issued_date,review_date,status,source,confidence) VALUES (?,?,?,?,?,?,?,?)",(patient["id"],patient["doctor_id"],parsed.get("condition",""),parsed.get("date",""),"","verified_upload","pdf_upload",parsed.get("confidence",0)))
                con.execute("UPDATE prescription_uploads SET status='verified',verified_by=? WHERE id=?",(auth["role"],upload_id));con.commit()
                return self.send_json(200,{"status":"verified","medications_added":len(parsed["medications"])})
            if path == "/api/telemetry":
                public_id = data.get("patient_id", "")
                if not can_access(auth, public_id):
                    return self.send_json(403, {"error": "forbidden"})
                row = get_patient(con, public_id)
                if not row:
                    return self.send_json(404, {"error": "patient_not_found"})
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
        if auth["role"] not in {"doctor", "caregiver"}:
            return self.send_json(403, {"error": "forbidden"})
        if not path.startswith("/api/patients/"):
            return self.send_json(404, {"error": "not_found"})
        public_id = path.split("/")[3]
        data = self.body_json()
        allowed = {"name", "age", "district", "mobility", "risk_level", "emergency_note",
                   "hr", "spo2", "temp_c", "battery", "motion_status", "connection_status"}
        updates = {k: v for k, v in data.items() if k in allowed}
        if not updates:
            return self.send_json(400, {"error": "no_allowed_fields"})
        con = connect()
        try:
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
        if not can_access(auth, public_id):
            return self.send_json(403, {"error": "forbidden"})
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Access-Control-Allow-Origin", os.environ.get("CORS_ORIGIN", "*"))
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
        public_id = q.get("patient_id", [auth.get("subject", "")])[0]
        if not can_access(auth, public_id):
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
            self.ws_send({"type": "ready", "patient_id": public_id, "status": "Live Connection"})
            self.connection.settimeout(0.2)
            deadline = time.time() + float(q.get("seconds", ["3600"])[0])
            while time.time() < deadline:
                with LOCK:
                    events, sub["queue"] = sub["queue"], []
                for event in events:
                    self.ws_send({"type": "telemetry", "data": event})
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
    with LOCK:
        for sub in SUBSCRIBERS:
            if sub["patient_id"] == event["patient_id"]:
                sub["queue"].append(event)


def main() -> None:
    ensure_database()
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"Wheelchair dashboard backend on http://0.0.0.0:{port} (simulated data)", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
