"""Manual system, component and care-circle registry.

One SYSTEM_ID identifies one wheelchair system. Raspberry Pi, ESP32 and
Arduino Mega each keep a unique component ID linked to that same system.
Enrollment is manual and admin-only at the API layer. No secrets are stored
in registry rows; account passwords stay hashed in the auth layer.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone

SYSTEM_ID = "WC-2027.1.20-001"
COMPONENT_IDS = {
    "raspberry_pi": "PI-WC-2027.1.20-001",
    "esp32": "ESP32-WC-2027.1.20-001",
    "arduino_mega": "MEGA-WC-2027.1.20-001",
}
COMPONENT_TYPES = set(COMPONENT_IDS)
SYSTEM_STATUSES = {"active", "maintenance", "inactive", "retired"}
COMPONENT_STATUSES = {"active", "maintenance", "inactive", "retired", "fault"}
_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$")


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def clean_id(value, field: str) -> str:
    value = str(value or "").strip()
    if not _ID_RE.match(value):
        raise ValueError(f"invalid_{field}")
    return value


def ensure_registry_tables(con) -> None:
    con.executescript(
        """
        CREATE TABLE IF NOT EXISTS systems(
          system_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active',
          patient_public_id TEXT,
          notes TEXT NOT NULL DEFAULT '',
          created_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS system_components(
          component_id TEXT PRIMARY KEY,
          system_id TEXT NOT NULL REFERENCES systems(system_id),
          component_type TEXT NOT NULL,
          serial_number TEXT UNIQUE,
          model TEXT NOT NULL DEFAULT '',
          firmware_version TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active',
          patient_public_id TEXT,
          notes TEXT NOT NULL DEFAULT '',
          last_seen_at TEXT,
          created_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_component_type
          ON system_components(system_id, component_type) WHERE status='active';
        CREATE TABLE IF NOT EXISTS care_circle_members(
          id INTEGER PRIMARY KEY,
          system_id TEXT NOT NULL REFERENCES systems(system_id),
          patient_public_id TEXT NOT NULL,
          role TEXT NOT NULL,
          person_public_id TEXT NOT NULL,
          account_id INTEGER REFERENCES accounts(id),
          name TEXT NOT NULL DEFAULT '',
          relationship TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          UNIQUE(system_id, patient_public_id, role, person_public_id)
        );
        """
    )
    con.commit()


def _patient_exists(con, patient_public_id) -> bool:
    return bool(patient_public_id and con.execute(
        "SELECT 1 FROM patients WHERE public_id=?", (patient_public_id,)
    ).fetchone())


def enroll_system(con, data: dict, actor: str = "", commit: bool = True) -> dict:
    system_id = clean_id(data.get("system_id") or data.get("wheelchair_id"), "system_id")
    name = str(data.get("name") or "Smart Wheelchair").strip()
    status = str(data.get("status") or "active").strip().lower()
    if status not in SYSTEM_STATUSES:
        raise ValueError("invalid_system_status")
    patient_id = str(data.get("patient_id") or data.get("patient_public_id") or "").strip() or None
    if patient_id and not _patient_exists(con, patient_id):
        raise ValueError("patient_not_found")
    if con.execute("SELECT 1 FROM systems WHERE system_id=?", (system_id,)).fetchone():
        raise ValueError("duplicate_system_id")
    stamp = now()
    con.execute(
        """INSERT INTO systems(system_id,name,status,patient_public_id,notes,created_by,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?)""",
        (system_id, name, status, patient_id, str(data.get("notes") or ""), actor, stamp, stamp),
    )
    components = []
    for item in data.get("components") or []:
        components.append(enroll_component(con, system_id, item, actor, commit=False))
    if commit:
        con.commit()
    return get_system(con, system_id)


def enroll_component(con, system_id: str, data: dict, actor: str = "", commit: bool = True) -> dict:
    system_id = clean_id(system_id, "system_id")
    system = con.execute("SELECT * FROM systems WHERE system_id=?", (system_id,)).fetchone()
    if not system:
        raise ValueError("system_not_found")
    component_id = clean_id(data.get("component_id"), "component_id")
    component_type = str(data.get("component_type") or data.get("type") or "").strip().lower()
    aliases = {"pi": "raspberry_pi", "raspberry-pi": "raspberry_pi", "mega": "arduino_mega", "arduino-mega": "arduino_mega"}
    component_type = aliases.get(component_type, component_type)
    if component_type not in COMPONENT_TYPES:
        raise ValueError("invalid_component_type")
    status = str(data.get("status") or "active").strip().lower()
    if status not in COMPONENT_STATUSES:
        raise ValueError("invalid_component_status")
    serial = str(data.get("serial_number") or data.get("serial") or "").strip() or None
    patient_id = str(data.get("patient_id") or data.get("patient_public_id") or system["patient_public_id"] or "").strip() or None
    if patient_id and not _patient_exists(con, patient_id):
        raise ValueError("patient_not_found")
    if system["patient_public_id"] and patient_id and patient_id != system["patient_public_id"]:
        raise ValueError("patient_mismatch")
    if con.execute("SELECT 1 FROM system_components WHERE component_id=?", (component_id,)).fetchone():
        raise ValueError("duplicate_component_id")
    if serial and con.execute("SELECT 1 FROM system_components WHERE serial_number=?", (serial,)).fetchone():
        raise ValueError("duplicate_serial_number")
    if status == "active" and con.execute(
        "SELECT 1 FROM system_components WHERE system_id=? AND component_type=? AND status='active'",
        (system_id, component_type),
    ).fetchone():
        raise ValueError("duplicate_active_component_type")
    stamp = now()
    con.execute(
        """INSERT INTO system_components(component_id,system_id,component_type,serial_number,model,
           firmware_version,status,patient_public_id,notes,created_by,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            component_id, system_id, component_type, serial,
            str(data.get("model") or ""), str(data.get("firmware_version") or data.get("firmware") or ""),
            status, patient_id, str(data.get("notes") or ""), actor, stamp, stamp,
        ),
    )
    if commit:
        con.commit()
    row = con.execute("SELECT * FROM system_components WHERE component_id=?", (component_id,)).fetchone()
    return dict(row)


def get_system(con, system_id: str):
    row = con.execute("SELECT * FROM systems WHERE system_id=?", (system_id,)).fetchone()
    if not row:
        return None
    result = dict(row)
    result["wheelchair_id"] = result["system_id"]
    result["components"] = [dict(r) for r in con.execute(
        "SELECT * FROM system_components WHERE system_id=? ORDER BY component_type,component_id", (system_id,)
    )]
    result["care_circle"] = [dict(r) for r in con.execute(
        "SELECT * FROM care_circle_members WHERE system_id=? ORDER BY role,name", (system_id,)
    )]
    return result


def list_systems(con):
    return [get_system(con, r["system_id"]) for r in con.execute(
        "SELECT system_id FROM systems ORDER BY created_at,system_id"
    )]


def ensure_default_registry(con, system_id: str = SYSTEM_ID) -> None:
    """Seed the one capstone system and its three named components.

    Serial and firmware stay blank until an admin enters real bench values.
    Existing manual rows are never overwritten.
    """
    ensure_registry_tables(con)
    patient = con.execute(
        "SELECT patient_public_id FROM wheelchair_assignments WHERE device_id=?", (system_id,)
    ).fetchone()
    if not patient:
        patient = con.execute("SELECT public_id AS patient_public_id FROM patients ORDER BY id LIMIT 1").fetchone()
    patient_id = patient["patient_public_id"] if patient else None
    stamp = now()
    con.execute(
        """INSERT OR IGNORE INTO systems(system_id,name,status,patient_public_id,notes,created_by,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?)""",
        (system_id, "Smart Wheelchair Group 2027.1.20", "active", patient_id,
         "Single wheelchair system. Enter real serial and firmware values during manual enrollment.",
         "system-bootstrap", stamp, stamp),
    )
    models = {
        "raspberry_pi": "Raspberry Pi",
        "esp32": "ESP32 fallback node",
        "arduino_mega": "Arduino Mega 2560",
    }
    for component_type, component_id in COMPONENT_IDS.items():
        # A manually enrolled active replacement wins. Do not create a second
        # active component of the same type during bootstrap.
        active = con.execute(
            "SELECT component_id FROM system_components WHERE system_id=? AND component_type=? AND status='active'",
            (system_id, component_type),
        ).fetchone()
        if active:
            continue
        con.execute(
            """INSERT OR IGNORE INTO system_components(component_id,system_id,component_type,serial_number,model,
               firmware_version,status,patient_public_id,notes,created_by,created_at,updated_at)
               VALUES (?,?,?,NULL,?,'','active',?,'Serial and firmware pending manual entry.','system-bootstrap',?,?)""",
            (component_id, system_id, component_type, models[component_type], patient_id, stamp, stamp),
        )
    # Demo accounts are explicit simulated enrollment. Record their care
    # circle link in the registry; chatbot scope reads this table rather
    # than trusting an account patient field alone.
    try:
        for account in con.execute(
            """SELECT id,role,subject,patient_public_id FROM accounts
               WHERE simulated=1 AND patient_public_id IS NOT NULL
                 AND role IN ('doctor','patient','caregiver','relative')"""
        ).fetchall():
            con.execute(
                """INSERT OR IGNORE INTO care_circle_members
                   (system_id,patient_public_id,role,person_public_id,account_id,name,relationship,created_at)
                   VALUES (?,?,?,?,?,?,?,?)""",
                (system_id, account[3], account[1], account[2] or account[3], account[0], "", "", stamp),
            )
    except Exception:
        pass
    # Link the simulated device account to the Pi component when present.
    try:
        con.execute(
            """UPDATE accounts SET system_id=?,component_id=?,device_id=?
               WHERE role='device' AND (system_id IS NULL OR system_id='')
                 AND (device_id IS NULL OR device_id='' OR device_id=?)""",
            (system_id, COMPONENT_IDS["raspberry_pi"], system_id, system_id),
        )
    except Exception:
        pass
    con.commit()


def validate_device_binding(con, auth: dict, data: dict, assignment: dict | None):
    """Return an error code when device identity does not match registry.

    Device accounts must be bound to one registered active component. Payload
    identity fields are optional for older clients, but every supplied field
    must match the account, registry, system assignment and patient.
    """
    data = data or {}
    supplied_system = data.get("system_id") or data.get("wheelchair_id") or data.get("device_id")
    supplied_component = data.get("component_id")
    supplied_patient = data.get("patient_id") or data.get("patient_public_id")

    if auth.get("role") != "device":
        if supplied_system or supplied_component:
            system_id = supplied_system or (assignment or {}).get("device_id")
            system = con.execute("SELECT * FROM systems WHERE system_id=?", (system_id,)).fetchone() if system_id else None
            if not system:
                return "system_not_registered"
            if assignment and system_id != assignment.get("device_id"):
                return "system_mismatch"
            if supplied_component:
                component = con.execute(
                    "SELECT * FROM system_components WHERE component_id=?", (supplied_component,)
                ).fetchone()
                if not component:
                    return "component_not_registered"
                if component["system_id"] != system_id:
                    return "component_system_mismatch"
                if component["status"] != "active":
                    return "component_inactive"
        return None

    account_system = auth.get("system_id") or auth.get("device_id")
    account_component = auth.get("component_id")
    if not account_system or not account_component:
        return "device_not_enrolled"
    if supplied_system and supplied_system != account_system:
        return "system_mismatch"
    if supplied_component and supplied_component != account_component:
        return "component_mismatch"
    if assignment and account_system != assignment.get("device_id"):
        return "system_mismatch"
    system = con.execute("SELECT * FROM systems WHERE system_id=?", (account_system,)).fetchone()
    if not system:
        return "system_not_registered"
    if system["status"] != "active":
        return "system_inactive"
    component = con.execute(
        "SELECT * FROM system_components WHERE component_id=?", (account_component,)
    ).fetchone()
    if not component:
        return "component_not_registered"
    if component["system_id"] != account_system:
        return "component_system_mismatch"
    if component["status"] != "active":
        return "component_inactive"
    assigned_patient = (assignment or {}).get("patient_public_id") or system["patient_public_id"]
    for patient_id in (supplied_patient, auth.get("patient_id"), component["patient_public_id"], system["patient_public_id"]):
        if patient_id and assigned_patient and patient_id != assigned_patient:
            return "patient_mismatch"
    con.execute(
        "UPDATE system_components SET last_seen_at=?,updated_at=? WHERE component_id=?",
        (now(), now(), account_component),
    )
    con.commit()
    return None
