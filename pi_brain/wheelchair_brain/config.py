"""Config loading with safe defaults and local env file support."""

from __future__ import annotations

import copy
import json
import os
from pathlib import Path
from typing import Any

DEFAULT_CONFIG: dict[str, Any] = {
    "identity": {
        "system_id": "WC-2027.1.20-001",
        "wheelchair_id": "WC-2027.1.20-001",
        "component_id": "PI-WC-2027.1.20-001",
        "component_type": "raspberry_pi",
        "esp32_component_id": "ESP32-WC-2027.1.20-001",
        "mega_component_id": "MEGA-WC-2027.1.20-001",
    },
    "thresholds": {
        "temperature_min_c": 35.0,
        "temperature_max_c": 38.0,
        "heart_rate_min_bpm": 60.0,
        "heart_rate_max_bpm": 100.0,
        "spo2_min_percent": 90.0,
        "shake_max": 20.0,
        "tilt_max_deg": 15.0,
        "obstacle_stop_cm": 30.0,
        "obstacle_clear_cm": 35.0,
    },
    "navigation": {
        "origin_lat": 23.810300,
        "origin_lon": 90.412500,
        "meters_per_pulse": 0.01,
        "min_confidence": 0.45,
        "max_linear_mps": 0.25,
        "max_angular_radps": 0.6,
        "max_gps_hdop": 3.0,
        "safe_space": {
            "name": "Safe Space",
            "x_m": 6.0,
            "y_m": 4.0,
            "lat": None,
            "lon": None,
            "arrival_radius_m": 0.6,
        },
        "qr_markers": {
            "SAFE_SPACE_01": {"x_m": 6.0, "y_m": 4.0, "heading_deg": 0.0}
        },
    },
    "medicine_schedule": [
        {
            "name": "Medicine A",
            "time": "08:00",
            "dose_text": "Dose written in the prescription schedule",
            "window_minutes": 30,
            "days": [],
        }
    ],
    "fallback": {
        "heartbeat_interval_ms": 250,
        "pi_failure_threshold_ms": 3000,
        "esp32_role": "communication_and_alert_only",
        "esp32_can_move_chair": False,
        "resume_needs_person_confirmation": True,
    },
    "companion": {"use_cloud": True},
    "nvidia": {"model": "nvidia/nemotron-3.5-lightning-30b-a3b", "timeout_seconds": 25},
    "serial": {"port": "/dev/ttyACM0", "baud_rate": 115200},
    "logging": {"log_file": "logs/brain_log.csv"},
    "models": {"model_dir": "models"},
}


def _merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    result = copy.deepcopy(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = _merge(result[key], value)
        else:
            result[key] = copy.deepcopy(value)
    return result


def load_config(path: str | Path | None = None) -> dict[str, Any]:
    """Load config JSON and merge it over safe defaults."""
    if path is None:
        return copy.deepcopy(DEFAULT_CONFIG)
    config_path = Path(path)
    if not config_path.exists():
        raise FileNotFoundError(f"config file not found: {config_path}")
    loaded = json.loads(config_path.read_text(encoding="utf-8"))
    if not isinstance(loaded, dict):
        raise ValueError("config root must be a JSON object")
    return _merge(DEFAULT_CONFIG, loaded)


def load_env_file(path: str | Path | None = None) -> dict[str, str]:
    """Load simple KEY=value lines into process env when values are absent.

    Secret values are returned only to the caller that needs them. Callers
    must never log the returned mapping.
    """
    env_path = Path(path) if path is not None else Path(__file__).resolve().parents[1] / ".env"
    values: dict[str, str] = {}
    if not env_path.exists():
        return values
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            values[key] = value
            os.environ.setdefault(key, value)
    return values
