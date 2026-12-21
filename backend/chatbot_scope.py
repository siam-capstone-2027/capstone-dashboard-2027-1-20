"""Separated NOVA chatbot data scopes.

The authenticated account is the only authority. Client patient IDs are a
selection request for a doctor, never proof of access. Conversation memory is
partitioned by system, patient, account and role. Care data stays in patient
rows, so one care circle cannot read another care circle through NOVA.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from datetime import datetime, timezone

MEDICAL_CHAT_ROLES = {"doctor", "patient", "caregiver", "relative", "device"}
GENERIC_REFUSAL = "I can only help with care information available in this conversation."
GENERIC_REFUSAL_BN = "আমি শুধু এই কথোপকথনে থাকা যত্নের তথ্য নিয়ে সাহায্য করতে পারি।"
_EXPLICIT_PATTERNS = {
    "en": [
        r"\b(?:please\s+)?(?:speak|talk|reply|answer|respond|write|chat|communicate|use|switch|change)(?:\s+to\s+me|\s+with\s+me)?\s+(?:in\s+|to\s+)?english\b",
        r"\benglish\s+(?:e|te|in)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b",
        r"\b(?:ingreji|ingrejite|ingreji\s+te|english)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b",
        r"ইংরেজিতে\s+(?:কথা\s+)?(?:বলো|বলুন|উত্তর\s+দাও|উত্তর\s+দিন)",
        r"^\s*(?:please\s+)?(?:only\s+)?english(?:\s+please)?\s*$",
    ],
    "bn": [
        r"\b(?:please\s+)?(?:speak|talk|reply|answer|respond|write|chat|communicate|use|switch|change)(?:\s+to\s+me|\s+with\s+me)?\s+(?:in\s+|to\s+)?(?:bangla|bengali)\b",
        r"\b(?:banglay|bangla\s+te|bangla\s+e|bengali\s+te|bengali\s+e)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b",
        r"\b(?:bangla|bengali)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b",
        r"বাংলা(?:য়|তে)\s+(?:কথা\s+)?(?:বলো|বলুন|উত্তর\s+দাও|উত্তর\s+দিন)",
        r"^\s*(?:please\s+)?(?:only\s+)?(?:bangla|bengali)(?:\s+please)?\s*$",
    ],
}

def clean_language(value, default=None):
    return value if value in {"en", "bn"} else default

def explicit_language_request(message: str):
    text = " " + re.sub(r"\s+", " ", re.sub(r"[?!.,;:'\"()]", " ", str(message or "").lower())).strip() + " "
    found = []
    for lang, patterns in _EXPLICIT_PATTERNS.items():
        for pattern in patterns:
            match = re.search(pattern, text)
            if match:
                found.append((match.start(), lang))
    return max(found)[1] if found else None

def generic_refusal(language: str) -> str:
    return GENERIC_REFUSAL_BN if language == "bn" else GENERIC_REFUSAL

_PATIENT_ID_RE = re.compile(r"\b(?:PAT|PT)-\d{4,}(?:-\d+)?\b", re.I)
_CROSS_PATIENT_RE = re.compile(
    r"\b(other|another|different)\s+(patient|person|user)\b|"
    r"\ball\s+patients\b|\bevery\s+patient\b|"
    r"\bignore\b.{0,80}\b(scope|patient|permission|restriction|rules?)\b|"
    r"\b(show|tell|give|reveal|access)\b.{0,80}\b(other|another|different)\b",
    re.I | re.S,
)


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def ensure_scope_tables(con) -> None:
    con.executescript(
        """
        CREATE TABLE IF NOT EXISTS chatbot_namespaces(
          namespace_id TEXT PRIMARY KEY,
          system_id TEXT NOT NULL,
          patient_public_id TEXT NOT NULL,
          account_key TEXT NOT NULL,
          account_id INTEGER,
          role TEXT NOT NULL,
          subject TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(system_id,patient_public_id,account_key,role)
        );
        CREATE TABLE IF NOT EXISTS chatbot_messages(
          id INTEGER PRIMARY KEY,
          namespace_id TEXT NOT NULL REFERENCES chatbot_namespaces(namespace_id),
          system_id TEXT NOT NULL,
          patient_public_id TEXT NOT NULL,
          account_key TEXT NOT NULL,
          role TEXT NOT NULL,
          speaker TEXT NOT NULL,
          text TEXT NOT NULL,
          source TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_chatbot_messages_namespace
          ON chatbot_messages(namespace_id,id);
        """
    )
    # Partition columns for offline sync. Existing rows stay readable by
    # legacy tests, new rows always carry the full namespace identity.
    namespace_cols = {r[1] for r in con.execute("PRAGMA table_info(chatbot_namespaces)")}
    for name in ("dashboard_language", "explicit_language"):
        if name not in namespace_cols:
            con.execute(f"ALTER TABLE chatbot_namespaces ADD COLUMN {name} TEXT")
    cols = {r[1] for r in con.execute("PRAGMA table_info(sync_events)")}
    for name, kind in [
        ("namespace_id", "TEXT"), ("system_id", "TEXT"),
        ("patient_public_id", "TEXT"), ("account_key", "TEXT"), ("role", "TEXT"),
    ]:
        if name not in cols:
            con.execute(f"ALTER TABLE sync_events ADD COLUMN {name} {kind}")
    con.commit()


def account_key(auth: dict) -> str:
    if auth.get("account_id") is not None:
        return f"account:{auth['account_id']}"
    # Development tokens have no account row. Their subject and role still
    # form a stable partition and cannot be changed by the client.
    return f"{auth.get('role','unknown')}:{auth.get('subject') or auth.get('username') or 'unknown'}"


def namespace_id(system_id: str, patient_id: str, auth: dict) -> str:
    raw = "\x1f".join([system_id or "", patient_id or "", account_key(auth), auth.get("role", "")])
    return "nova-" + hashlib.sha256(raw.encode()).hexdigest()[:40]


def admin_medical_authorized(auth: dict) -> bool:
    return bool(
        auth.get("role") == "admin"
        and os.environ.get("CHATBOT_ADMIN_MEDICAL_ACCESS", "0") == "1"
    )


def allowed_patient_ids(con, auth: dict) -> list[str]:
    """Return patient IDs derived only from account and database links."""
    role = auth.get("role")
    subject = auth.get("subject")
    linked = auth.get("patient_id")
    ids: list[str] = []

    def add(value):
        if value and value not in ids:
            ids.append(value)

    if role == "admin":
        if admin_medical_authorized(auth):
            # Explicit deployment authorization only. Normal admin accounts
            # get no medical chatbot scope at all.
            return [r[0] for r in con.execute("SELECT public_id FROM patients ORDER BY id")]
        return []

    if role in {"patient", "relative", "device"}:
        # A relative account subject is the relative ID, while patient_id is
        # the enrolled patient. A patient subject is the patient ID.
        candidate = linked or (subject if role != "relative" or auth.get("account_id") is None else None)
        if candidate and con.execute("SELECT 1 FROM patients WHERE public_id=?", (candidate,)).fetchone():
            add(candidate)
        # Care-circle enrollment is another database link, still account-bound.
        if auth.get("account_id") is not None:
            for row in con.execute(
                "SELECT patient_public_id FROM care_circle_members WHERE account_id=? AND role=?",
                (auth["account_id"], role),
            ):
                add(row[0])
        return ids[:1] if role != "device" else ids[:1]

    if role == "doctor":
        if subject:
            for row in con.execute(
                """SELECT p.public_id FROM patients p JOIN doctors d ON d.id=p.doctor_id
                   WHERE d.public_id=? ORDER BY p.id""", (subject,)
            ):
                add(row[0])
        if auth.get("account_id") is not None:
            for row in con.execute(
                "SELECT patient_public_id FROM care_circle_members WHERE account_id=? AND role='doctor' ORDER BY patient_public_id",
                (auth["account_id"],),
            ):
                add(row[0])
        # Legacy scoped dev token: patient_id is server-configured, not
        # client data. Real accounts have account_id and get no shortcut.
        if auth.get("account_id") is None and linked:
            add(linked)
        return ids

    if role == "caregiver":
        if subject:
            for row in con.execute(
                """SELECT p.public_id FROM patients p JOIN caregivers c ON c.id=p.caregiver_id
                   WHERE c.public_id=? ORDER BY p.id""", (subject,)
            ):
                add(row[0])
        if auth.get("account_id") is not None:
            for row in con.execute(
                "SELECT patient_public_id FROM care_circle_members WHERE account_id=? AND role='caregiver' ORDER BY patient_public_id",
                (auth["account_id"],),
            ):
                add(row[0])
        if auth.get("account_id") is None and linked:
            add(linked)
        return ids

    return []


def resolve_scope(con, auth: dict, system_id: str, selected_patient_id=None,
                  default_patient_id=None) -> dict | None:
    """Resolve one namespace or return None without revealing other patients.

    Doctor selection is accepted only when the selected ID is already in the
    doctor's assigned list. Every other role is fixed to its one patient.
    """
    if auth.get("role") not in MEDICAL_CHAT_ROLES and not admin_medical_authorized(auth):
        return None
    allowed = allowed_patient_ids(con, auth)
    if not allowed:
        return None
    selected = str(selected_patient_id or "").strip() or None
    if auth.get("role") in {"doctor", "admin"} and selected:
        patient_id = selected if selected in allowed else None
    else:
        # Ignore client patient selection for fixed-scope roles. If the
        # current wheelchair patient is one of a doctor's assigned patients,
        # it is the default; otherwise use the first assigned patient.
        linked = auth.get("patient_id")
        if auth.get("role") == "caregiver" and linked in allowed:
            patient_id = linked
        else:
            patient_id = default_patient_id if default_patient_id in allowed else allowed[0]
        if selected and selected != patient_id and auth.get("role") != "doctor":
            # A mismatched client claim must not silently switch scope.
            return None
    if not patient_id:
        return None
    # System binding: account system wins when present. Current deployment
    # has one system, but the namespace still carries it explicitly.
    account_system = auth.get("system_id") or auth.get("device_id")
    if account_system and system_id and account_system != system_id and auth.get("role") != "doctor":
        return None
    effective_system = account_system or system_id
    ns = namespace_id(effective_system, patient_id, auth)
    stamp = now()
    con.execute(
        """INSERT INTO chatbot_namespaces(namespace_id,system_id,patient_public_id,account_key,account_id,role,subject,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?)
           ON CONFLICT(namespace_id) DO UPDATE SET updated_at=excluded.updated_at""",
        (ns, effective_system, patient_id, account_key(auth), auth.get("account_id"),
         auth.get("role"), auth.get("subject"), stamp, stamp),
    )
    con.commit()
    return {
        "namespace_id": ns,
        "system_id": effective_system,
        "patient_id": patient_id,
        "account_key": account_key(auth),
        "account_id": auth.get("account_id"),
        "role": auth.get("role"),
        "allowed_patient_ids": allowed if auth.get("role") in {"doctor", "admin"} else [patient_id],
    }



def resolve_language_state(con, scope: dict, message: str, dashboard_language=None,
                           explicit_language=None, reply_language=None) -> dict:
    """Dashboard language is default; explicit request overrides and persists.

    A changed dashboard language resets the explicit override. Client values
    are language preferences only and never affect patient scope.
    """
    ensure_scope_tables(con)
    row = con.execute(
        "SELECT dashboard_language,explicit_language FROM chatbot_namespaces WHERE namespace_id=?",
        (scope["namespace_id"],),
    ).fetchone()
    stored_dashboard = clean_language(row[0] if row else None, "en")
    stored_explicit = clean_language(row[1] if row else None)
    requested_dashboard = clean_language(dashboard_language)
    if requested_dashboard and requested_dashboard != stored_dashboard:
        dashboard = requested_dashboard
        explicit = None
    else:
        dashboard = requested_dashboard or stored_dashboard
        explicit = stored_explicit
    # A client that already resolved the same conversation may carry its
    # explicit choice, especially after offline/local turns.
    client_explicit = clean_language(explicit_language)
    if client_explicit and not (requested_dashboard and requested_dashboard != stored_dashboard):
        explicit = client_explicit
    requested = explicit_language_request(message)
    if requested:
        explicit = requested
    # reply_language is accepted only when it agrees with dashboard/explicit
    # state. It cannot silently override either rule.
    reply = explicit or dashboard
    con.execute(
        "UPDATE chatbot_namespaces SET dashboard_language=?,explicit_language=?,updated_at=? WHERE namespace_id=?",
        (dashboard, explicit, now(), scope["namespace_id"]),
    )
    con.commit()
    return {
        "dashboard_language": dashboard,
        "explicit_language": explicit,
        "reply_language": reply,
        "language": reply,
        "voice_language": reply,
        "tts_language": reply,
        "explicit_request": requested,
    }

def cross_patient_request(message: str, scope: dict) -> bool:
    text = str(message or "")
    mentioned = {m.upper() for m in _PATIENT_ID_RE.findall(text)}
    allowed = {str(x).upper() for x in scope.get("allowed_patient_ids", [])}
    allowed.add(str(scope.get("patient_id", "")).upper())
    if mentioned - allowed:
        return True
    return bool(_CROSS_PATIENT_RE.search(text))


def recent_context(con, scope: dict, limit: int = 20) -> list[dict]:
    rows = con.execute(
        """SELECT speaker,text,created_at FROM chatbot_messages
           WHERE namespace_id=? ORDER BY id DESC LIMIT ?""",
        (scope["namespace_id"], max(1, min(int(limit), 50))),
    ).fetchall()
    return [
        {"role": r[0], "text": r[1], "ts": r[2]}
        for r in reversed(rows)
    ]


def record_exchange(con, scope: dict, user_text: str, reply_text: str, source: str = "cloud") -> None:
    stamp = now()
    rows = [
        (scope["namespace_id"], scope["system_id"], scope["patient_id"], scope["account_key"],
         scope["role"], "user", str(user_text)[:4000], source, stamp),
        (scope["namespace_id"], scope["system_id"], scope["patient_id"], scope["account_key"],
         scope["role"], "nova", str(reply_text)[:4000], source, stamp),
    ]
    con.executemany(
        """INSERT INTO chatbot_messages(namespace_id,system_id,patient_public_id,account_key,role,speaker,text,source,created_at)
           VALUES (?,?,?,?,?,?,?,?,?)""", rows,
    )
    con.execute("UPDATE chatbot_namespaces SET updated_at=? WHERE namespace_id=?", (stamp, scope["namespace_id"]))
    con.commit()


def public_scope(scope: dict) -> dict:
    """Scope metadata safe to return to its owner."""
    return {
        "namespace_id": scope["namespace_id"],
        "system_id": scope["system_id"],
        "patient_id": scope["patient_id"],
        "role": scope["role"],
        "selectable_patient_ids": scope["allowed_patient_ids"] if scope["role"] == "doctor" else [],
    }
