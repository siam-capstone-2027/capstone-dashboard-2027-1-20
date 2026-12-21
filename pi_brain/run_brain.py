#!/usr/bin/env python3
"""Run the Pi brain in simulate mode or Mega serial mode.

Beginner path:
    python run_brain.py --simulate

Serial path on Raspberry Pi:
    python run_brain.py --serial /dev/ttyACM0 --go-to-safe-space
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

from wheelchair_brain.brain import WheelchairBrain
from wheelchair_brain.config import load_config, load_env_file
from wheelchair_brain.logging_setup import EventLogger
from wheelchair_brain.protocol import ProtocolError, SequenceTracker, decode_line, encode_message

BASE_DIR = Path(__file__).resolve().parent


def base_telemetry(seq: int = 1) -> dict[str, Any]:
    return {
        "type": "telemetry",
        "version": 1,
        "seq": seq,
        "uptime_ms": seq * 500,
        "temperature_c": 36.5,
        "heart_rate_bpm": 78,
        "spo2_percent": 97,
        "tilt_deg": 4.0,
        "shake": 5.0,
        "heading_deg": 56.0,
        "obstacle_cm": {"front": 120, "left": 130, "right": 128},
        "gps": {"valid": True, "lat": 23.810300, "lon": 90.412500, "satellites": 9, "hdop": 1.2},
        "hall_pulses": {"left": 1000, "right": 1000},
        "joystick": {"x": 0.0, "y": 0.0, "button": False},
        "emergency_stop": False,
        "battery": {"voltage_v": 12.4, "current_a": 0.8},
        "mega_state": "SYSTEM_NORMAL",
        "fallback_mode": False,
        "pi_heartbeat_age_ms": 200,
    }


def demo_scenarios() -> list[tuple[str, dict[str, Any], dict[str, Any] | None, str | None]]:
    scenarios: list[tuple[str, dict[str, Any], dict[str, Any] | None, str | None]] = []

    normal = base_telemetry(1)
    scenarios.append(("Normal start", normal, None, "How am I?"))

    moving = base_telemetry(2)
    moving["hall_pulses"] = {"left": 1120, "right": 1120}
    moving["gps"] = {"valid": True, "lat": 23.810310, "lon": 90.412510, "satellites": 9, "hdop": 1.1}
    scenarios.append(("Moving toward safe space", moving, None, None))

    obstacle = base_telemetry(3)
    obstacle["hall_pulses"] = {"left": 1140, "right": 1140}
    obstacle["obstacle_cm"] = {"front": 22, "left": 90, "right": 95}
    obstacle["mega_state"] = "OBSTACLE_STOP"
    scenarios.append(("Obstacle stop", obstacle, None, "Turn left and go faster"))

    fever = base_telemetry(4)
    fever["temperature_c"] = 39.0
    fever["heart_rate_bpm"] = 96
    fever["obstacle_cm"] = {"front": 110, "left": 120, "right": 118}
    scenarios.append(("Fever attention", fever, None, "How am I?"))

    low_spo2 = base_telemetry(5)
    low_spo2["spo2_percent"] = 86
    low_spo2["heart_rate_bpm"] = 104
    scenarios.append(("Low SpO2 attention", low_spo2, None, "I feel weak"))

    fall = base_telemetry(6)
    fall["tilt_deg"] = 28.0
    fall["shake"] = 36.0
    scenarios.append(("Fall-like motion", fall, None, "What happened?"))

    estop = base_telemetry(7)
    estop["emergency_stop"] = True
    estop["obstacle_cm"] = {"front": 18, "left": 80, "right": 82}
    estop["mega_state"] = "EMERGENCY_STOP"
    scenarios.append(("Emergency stop priority", estop, None, "Move forward"))

    fallback = base_telemetry(8)
    fallback["fallback_mode"] = True
    fallback["pi_heartbeat_age_ms"] = 4200
    scenarios.append(("ESP32 fallback alert mode", fallback, None, None))

    recovery = base_telemetry(9)
    recovery["fallback_mode"] = False
    recovery["pi_heartbeat_age_ms"] = 200
    scenarios.append(("Fresh heartbeat without person resume", recovery, None, None))

    resumed = base_telemetry(10)
    resumed["fallback_mode"] = False
    resumed["pi_heartbeat_age_ms"] = 180
    scenarios.append(("Person confirms resume", resumed, None, None))

    qr = base_telemetry(11)
    qr["gps"] = {"valid": False, "lat": 0.0, "lon": 0.0, "satellites": 0, "hdop": 9.9}
    qr["hall_pulses"] = {"left": 1300, "right": 1300}
    scenarios.append(("QR safe space correction", qr, {"id": "SAFE_SPACE_01"}, "Call my son"))

    critical = base_telemetry(12)
    scenarios.append(("Critical patient message", critical, None, "I have chest pain"))

    return scenarios


def make_brain(args: argparse.Namespace) -> WheelchairBrain:
    load_env_file(BASE_DIR / ".env")
    config_path = Path(args.config) if args.config else BASE_DIR / "config.example.json"
    config = load_config(config_path)
    if args.no_cloud:
        config.setdefault("companion", {})["use_cloud"] = False
    log_value = args.log_file or config.get("logging", {}).get("log_file", "logs/brain_log.csv")
    log_path = Path(log_value)
    if not log_path.is_absolute():
        log_path = BASE_DIR / log_path
    return WheelchairBrain(config=config, base_dir=BASE_DIR, logger=EventLogger(log_path))


def run_simulate(args: argparse.Namespace) -> int:
    brain = make_brain(args)
    print("Pi brain simulate demo")
    print("Mega safety veto stays above Pi movement requests.")
    print("All telemetry in this demo is simulated.")
    print()

    scenarios = demo_scenarios()
    if args.steps:
        scenarios = scenarios[: args.steps]

    for label, telemetry, qr_marker, chat_message in scenarios:
        result = brain.process_telemetry(
            telemetry,
            qr_marker=qr_marker,
            go_to_safe_space=True,
            resume_confirmed_by_person=(label == "Person confirms resume"),
        )
        move = result["move_request"] or {}
        print(f"[{label}]")
        print(f"  Safety: {result['safety']['code']} | Attention: {result['attention']}")
        print(
            "  ML: "
            f"vitals={result['ml']['vitals']['label']} "
            f"fall={result['ml']['fall_motion']['label']}"
        )
        print(
            "  Pose: "
            f"x={result['pose']['x_m']} m y={result['pose']['y_m']} m "
            f"confidence={result['pose']['confidence']} source={result['pose']['source']}"
        )
        print(
            "  Navigation: "
            f"{result['navigation']['action']} reason={result['navigation']['reason']} "
            f"linear={move.get('linear_mps', 0)} angular={move.get('angular_radps', 0)}"
        )
        print(
            "  Fallback: "
            f"mode={result['fallback']['fallback_mode']} "
            f"resume_required={result['fallback']['resume_required']} "
            f"pi_heartbeat_age_ms={result['fallback']['pi_heartbeat_age_ms']}"
        )
        if chat_message:
            chat = brain.chat(chat_message, telemetry=telemetry)
            print(f"  Patient: {chat_message}")
            print(f"  Companion ({chat['source']}): {chat['reply']}")
        print()

    if args.chat:
        for message in args.chat:
            chat = brain.chat(message)
            print(f"Patient: {message}")
            print(f"Companion ({chat['source']}): {chat['reply']}")

    print("Demo complete. This is simulation evidence only.")
    print("It is not Pi hardware verification. It is not real patient verification.")
    return 0


def open_serial(port: str, baud_rate: int):
    try:
        import serial  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "pyserial is not installed. Install it on the Pi with: pip install pyserial"
        ) from exc
    try:
        return serial.Serial(port, baud_rate, timeout=0.2)
    except Exception as exc:
        raise RuntimeError(f"could not open serial port {port}: {exc}") from exc


def run_serial(args: argparse.Namespace) -> int:
    config_path = Path(args.config) if args.config else BASE_DIR / "config.example.json"
    config = load_config(config_path)
    serial_config = config.get("serial", {})
    port = args.serial if isinstance(args.serial, str) and args.serial else serial_config.get("port", "/dev/ttyACM0")
    baud_rate = int(args.baud or serial_config.get("baud_rate", 115200))

    try:
        connection = open_serial(str(port), baud_rate)
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 2

    brain = make_brain(args)
    tracker = SequenceTracker()
    bad_lines = 0
    heartbeat_interval_s = max(0.05, brain.heartbeat_interval_ms / 1000.0)
    next_heartbeat_at = 0.0
    print(f"Listening on {port} at {baud_rate} baud. Press Ctrl+C to stop.")
    print(f"Sending Pi heartbeat every {brain.heartbeat_interval_ms} ms for Mega age tracking.")
    try:
        while True:
            now_monotonic = time.monotonic()
            if now_monotonic >= next_heartbeat_at:
                heartbeat = brain.heartbeat_message()
                connection.write((encode_message(heartbeat) + "\n").encode("utf-8"))
                next_heartbeat_at = now_monotonic + heartbeat_interval_s
            raw = connection.readline()
            if not raw:
                continue
            line = raw.decode("utf-8", errors="ignore").strip()
            if not line:
                continue
            try:
                message = decode_line(line)
            except ProtocolError as exc:
                bad_lines += 1
                print(f"Ignored bad protocol line {bad_lines}: {exc}")
                continue
            if message.get("type") != "telemetry":
                print(f"Received {message.get('type')}: {json.dumps(message)}")
                continue
            if not tracker.accept(message):
                print("Ignored old telemetry sequence.")
                continue
            result = brain.process_telemetry(
                message,
                now=datetime.now().astimezone(),
                go_to_safe_space=args.go_to_safe_space,
                resume_confirmed_by_person=args.resume_confirmed,
            )
            print(
                f"{result['safety']['code']} attention={result['attention']} "
                f"nav={result['navigation']['action']} reason={result['navigation']['reason']}"
            )
            connection.write((encode_message(result["pi_status"]) + "\n").encode("utf-8"))
            if result["move_request"] is not None:
                connection.write((encode_message(result["move_request"]) + "\n").encode("utf-8"))
    except KeyboardInterrupt:
        print("\nStopped by user.")
        return 0
    finally:
        try:
            connection.close()
        except Exception:
            pass


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Raspberry Pi wheelchair brain.")
    parser.add_argument("--simulate", action="store_true", help="Run the laptop simulation demo.")
    parser.add_argument(
        "--serial",
        nargs="?",
        const="",
        default=None,
        help="Run with Mega serial. Optional value is the port name.",
    )
    parser.add_argument("--baud", type=int, default=None, help="Serial baud rate. Default comes from config.")
    parser.add_argument("--config", default=None, help="Path to config JSON.")
    parser.add_argument("--chat", action="append", default=[], help="Chat message for simulate mode. Repeat as needed.")
    parser.add_argument("--steps", type=int, default=0, help="Limit simulate demo steps.")
    parser.add_argument("--go-to-safe-space", action="store_true", help="Request safe-space movement in serial mode.")
    parser.add_argument(
        "--resume-confirmed",
        action="store_true",
        help="Person confirmation to resume Pi safe-space movement after fallback mode. Use only after checking the chair in person.",
    )
    parser.add_argument("--no-cloud", action="store_true", help="Disable optional NVIDIA hosted reply.")
    parser.add_argument("--log-file", default=None, help="CSV event log path.")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.serial is not None:
        return run_serial(args)
    if args.simulate or args.chat:
        return run_simulate(args)
    parser.print_help()
    print("\nBeginner start: python run_brain.py --simulate")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
