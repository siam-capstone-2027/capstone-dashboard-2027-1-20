"""GPS validation and storage. Stdlib only.

A fix is accepted only with in-range coordinates and a real timestamp.
No fix is ever invented here: missing or invalid GPS stays missing.
"""
from __future__ import annotations
import math
from datetime import datetime, timezone

SOURCES = {"simulation", "proteus", "hardware", "pi", "gps", "browser-simulation"}


def _num(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _parse_time(value):
    if value in (None, ""):
        return None
    if isinstance(value, (int, float)):
        stamp = float(value)
        if stamp > 1e12:  # milliseconds
            stamp /= 1000.0
        try:
            return datetime.fromtimestamp(stamp, timezone.utc)
        except (OverflowError, OSError, ValueError):
            return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def normalize_gps(data, *, require_fix=True):
    """Return (point, error). Point keys match dashboard telemetry."""
    if not isinstance(data, dict):
        return None, "gps_missing"
    raw = data.get("gps") if isinstance(data.get("gps"), dict) else data
    lat = _num(raw.get("lat", raw.get("latitude")))
    lon = _num(raw.get("lon", raw.get("lng", raw.get("longitude"))))
    fix = raw.get("fix")
    if fix is None:
        fix = lat is not None and lon is not None
    fix = bool(fix) and str(fix).lower() not in {"0", "false", "no", "none"}
    if lat is None or lon is None:
        return None, "gps_coordinates_missing"
    if not -90 <= lat <= 90:
        return None, "gps_latitude_out_of_range"
    if not -180 <= lon <= 180:
        return None, "gps_longitude_out_of_range"
    if lat == 0 and lon == 0:
        return None, "gps_null_island_rejected"
    if require_fix and not fix:
        return None, "gps_no_fix"
    speed = _num(raw.get("speed_mps", raw.get("speed")))
    if speed is not None and not 0 <= speed <= 30:  # wheelchair-plausible ceiling
        return None, "gps_speed_out_of_range"
    heading = _num(raw.get("heading_deg", raw.get("heading")))
    if heading is not None:
        if not 0 <= heading < 360:
            return None, "gps_heading_out_of_range"
    accuracy = _num(raw.get("accuracy_m", raw.get("accuracy")))
    if accuracy is not None and not 0 < accuracy <= 1000:
        return None, "gps_accuracy_out_of_range"
    satellites = raw.get("satellites")
    if satellites is not None:
        try:
            satellites = int(satellites)
        except (TypeError, ValueError):
            return None, "gps_satellites_invalid"
        if not 0 <= satellites <= 64:
            return None, "gps_satellites_out_of_range"
    stamp = _parse_time(raw.get("timestamp", raw.get("recorded_at", raw.get("time"))))
    if stamp is None:
        return None, "gps_timestamp_missing_or_invalid"
    age = (datetime.now(timezone.utc) - stamp).total_seconds()
    if age < -300:
        return None, "gps_timestamp_in_future"
    source = str(raw.get("source") or data.get("source") or "hardware").strip().lower()
    if source not in SOURCES:
        source = "hardware"
    return {
        "lat": lat, "lon": lon, "speed_mps": speed, "heading_deg": heading,
        "accuracy_m": accuracy, "fix": fix, "satellites": satellites,
        "timestamp": stamp.astimezone(timezone.utc).isoformat(),
        "age_seconds": max(0.0, age), "stale": age > 30, "source": source,
        "simulated": source in {"simulation", "browser-simulation", "proteus"},
    }, None


def ensure_gps_tables(con):
    con.executescript("""
    CREATE TABLE IF NOT EXISTS gps_points(
      id INTEGER PRIMARY KEY, system_id TEXT NOT NULL, patient_public_id TEXT,
      lat REAL NOT NULL, lon REAL NOT NULL, speed_mps REAL, heading_deg REAL,
      accuracy_m REAL, fix INTEGER NOT NULL DEFAULT 1, satellites INTEGER,
      source TEXT, simulated INTEGER NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL, received_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_gps_system_time ON gps_points(system_id, id DESC);
    """)
    con.commit()


def store_gps(con, system_id, patient_public_id, point):
    ensure_gps_tables(con)
    cur = con.execute(
        """INSERT INTO gps_points(system_id,patient_public_id,lat,lon,speed_mps,
           heading_deg,accuracy_m,fix,satellites,source,simulated,recorded_at,received_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (system_id, patient_public_id, point["lat"], point["lon"], point["speed_mps"],
         point["heading_deg"], point["accuracy_m"], 1 if point["fix"] else 0,
         point["satellites"], point["source"], 1 if point["simulated"] else 0,
         point["timestamp"], datetime.now(timezone.utc).isoformat()))
    con.commit()
    return cur.lastrowid


def _row_point(row):
    point = dict(row)
    point["fix"] = bool(point["fix"])
    point["simulated"] = bool(point["simulated"])
    stamp = _parse_time(point["recorded_at"])
    age = (datetime.now(timezone.utc) - stamp).total_seconds() if stamp else None
    point["timestamp"] = point.pop("recorded_at")
    point["age_seconds"] = max(0.0, age) if age is not None else None
    point["stale"] = age is None or age > 30
    return point


def latest_gps(con, system_id):
    ensure_gps_tables(con)
    row = con.execute("SELECT * FROM gps_points WHERE system_id=? ORDER BY id DESC LIMIT 1",
                      (system_id,)).fetchone()
    return _row_point(row) if row else None


def gps_route(con, system_id, limit=200):
    ensure_gps_tables(con)
    limit = max(1, min(int(limit or 200), 1000))
    rows = con.execute("SELECT * FROM gps_points WHERE system_id=? ORDER BY id DESC LIMIT ?",
                       (system_id, limit)).fetchall()
    return [_row_point(row) for row in reversed(rows)]


def gps_status(con, system_id):
    point = latest_gps(con, system_id)
    if not point:
        return {"available": False, "fix": False, "stale": True, "latest": None,
                "detail": "No GPS fix received yet."}
    return {"available": True, "fix": point["fix"], "stale": point["stale"],
            "simulated": point["simulated"], "latest": point,
            "detail": "Simulated GPS route." if point["simulated"] else "GPS fix received from hardware."}
