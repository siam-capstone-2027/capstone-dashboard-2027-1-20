"""Local safety state rules for the Pi brain.

These rules mirror the Mega priority order. They never weaken Mega rules.
The Mega still has the final veto over every movement request.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class Thresholds:
    temperature_min_c: float = 35.0
    temperature_max_c: float = 38.0
    heart_rate_min_bpm: float = 60.0
    heart_rate_max_bpm: float = 100.0
    spo2_min_percent: float = 90.0
    shake_max: float = 20.0
    tilt_max_deg: float = 15.0
    obstacle_stop_cm: float = 30.0
    obstacle_clear_cm: float = 35.0

    @classmethod
    def from_config(cls, config: dict[str, Any] | None) -> "Thresholds":
        values = (config or {}).get("thresholds", {})
        allowed = {field for field in cls.__dataclass_fields__}
        clean = {key: float(value) for key, value in values.items() if key in allowed}
        return cls(**clean)


@dataclass(frozen=True)
class SafetyDecision:
    code: str
    severity: str
    action: str
    movement_allowed: bool
    attention: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "severity": self.severity,
            "action": self.action,
            "movement_allowed": self.movement_allowed,
            "attention": self.attention,
        }


def _number(telemetry: dict[str, Any], key: str, default: float) -> float:
    try:
        value = telemetry.get(key, default)
        if value is None:
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def front_obstacle_cm(telemetry: dict[str, Any]) -> float:
    obstacle = telemetry.get("obstacle_cm", {})
    if isinstance(obstacle, dict):
        try:
            return float(obstacle.get("front", 200.0))
        except (TypeError, ValueError):
            return 200.0
    try:
        return float(obstacle)
    except (TypeError, ValueError):
        return 200.0


class SafetyEvaluator:
    """Stateful evaluator with obstacle stop and clear hysteresis."""

    def __init__(self, thresholds: Thresholds | None = None) -> None:
        self.thresholds = thresholds or Thresholds()
        self.obstacle_blocked = False

    def evaluate(
        self,
        telemetry: dict[str, Any],
        medicine_due: bool = False,
    ) -> SafetyDecision:
        limits = self.thresholds
        front_cm = front_obstacle_cm(telemetry)
        if front_cm < limits.obstacle_stop_cm:
            self.obstacle_blocked = True
        elif front_cm > limits.obstacle_clear_cm:
            self.obstacle_blocked = False

        if bool(telemetry.get("emergency_stop")):
            return SafetyDecision(
                "EMERGENCY_STOP",
                "critical",
                "Stop motors now. Keep the chair still. Alert family or caregiver.",
                False,
                "emergency",
            )
        if self.obstacle_blocked:
            return SafetyDecision(
                "OBSTACLE_STOP",
                "critical",
                "Stop forward movement. Wait until the front path clears above the clear distance.",
                False,
                "emergency",
            )

        tilt = abs(_number(telemetry, "tilt_deg", 0.0))
        shake = abs(_number(telemetry, "shake", 0.0))
        if tilt > limits.tilt_max_deg or shake > limits.shake_max:
            return SafetyDecision(
                "FALL_LIKE_MOTION",
                "high",
                "Stop safely. Ask the patient if they are hurt. Alert family if there is no safe reply.",
                False,
                "emergency",
            )

        spo2 = _number(telemetry, "spo2_percent", 100.0)
        if spo2 < limits.spo2_min_percent:
            return SafetyDecision(
                "SPO2_LOW",
                "high",
                "Stop safely. Ask about breathing. Alert family or caregiver. This is screening only.",
                False,
                "emergency",
            )

        heart_rate = _number(telemetry, "heart_rate_bpm", 78.0)
        if heart_rate < limits.heart_rate_min_bpm or heart_rate > limits.heart_rate_max_bpm:
            return SafetyDecision(
                "HEART_RATE_ATTENTION",
                "medium",
                "Ask the patient to rest. Recheck the reading. Alert family if symptoms continue.",
                True,
                "needs_attention",
            )

        temperature = _number(telemetry, "temperature_c", 36.5)
        if temperature < limits.temperature_min_c:
            return SafetyDecision(
                "TEMP_LOW",
                "medium",
                "Recheck temperature. Ask how the patient feels. Alert family if symptoms continue.",
                True,
                "needs_attention",
            )
        if temperature > limits.temperature_max_c:
            return SafetyDecision(
                "TEMP_HIGH",
                "medium",
                "Recheck temperature. Ask how the patient feels. Alert family if symptoms continue.",
                True,
                "needs_attention",
            )

        if medicine_due:
            return SafetyDecision(
                "MEDICINE_REMINDER",
                "low",
                "Remind the patient about the scheduled medicine. Do not change dose or timing.",
                True,
                "needs_attention",
            )

        return SafetyDecision(
            "SYSTEM_NORMAL",
            "normal",
            "Continue normal monitoring.",
            True,
            "normal",
        )
