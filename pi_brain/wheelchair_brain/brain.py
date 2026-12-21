"""Brain orchestrator that joins safety, fusion, ML, medicine and chat."""

from __future__ import annotations

import time
from datetime import datetime
from pathlib import Path
from typing import Any

from .companion import CompanionService
from .logging_setup import EventLogger
from .medicine import MedicineSchedule
from .ml_models import ScreeningModels
from .navigation import Navigator
from .nvidia_client import NvidiaClient
from .protocol import build_move_request, build_pi_heartbeat, build_pi_status, build_stop_request
from .safety import SafetyEvaluator, Thresholds


class WheelchairBrain:
    """Pi side decision maker. Mega safety veto stays above this class."""

    def __init__(
        self,
        config: dict[str, Any] | None = None,
        base_dir: str | Path | None = None,
        logger: EventLogger | None = None,
        nvidia_client: Any | None = None,
    ) -> None:
        self.config = config or {}
        self.base_dir = Path(base_dir) if base_dir else Path(__file__).resolve().parents[1]
        self.safety = SafetyEvaluator(Thresholds.from_config(self.config))
        self.navigator = Navigator(self.config)
        self.medicine = MedicineSchedule.from_config(self.config)

        model_dir_value = self.config.get("models", {}).get("model_dir", "models")
        model_dir = Path(model_dir_value)
        if not model_dir.is_absolute():
            model_dir = self.base_dir / model_dir
        self.models = ScreeningModels.from_model_dir(model_dir)

        companion_config = self.config.get("companion", {})
        nvidia_config = self.config.get("nvidia", {})
        client = nvidia_client
        if client is None:
            client = NvidiaClient(
                model=nvidia_config.get("model"),
                timeout_seconds=float(nvidia_config.get("timeout_seconds", 25)),
            )
        self.companion = CompanionService(
            nvidia_client=client,
            use_cloud=bool(companion_config.get("use_cloud", True)),
        )
        self.logger = logger or EventLogger(None)
        self.outgoing_seq = 1
        self.last_telemetry: dict[str, Any] = {}
        self.last_safety: dict[str, Any] = {}
        self.last_medicine_due: list[dict[str, Any]] = []
        self.started_monotonic = time.monotonic()
        fallback_config = self.config.get("fallback", {})
        self.heartbeat_interval_ms = int(fallback_config.get("heartbeat_interval_ms", 250))
        self.pi_failure_threshold_ms = int(fallback_config.get("pi_failure_threshold_ms", 3000))
        self.fallback_mode_seen = False
        self.resume_required = False
        self.resume_confirmed = False
        self.last_pi_heartbeat_age_ms: int | None = None
        self.last_fallback_mode = False

    def _next_seq(self) -> int:
        seq = self.outgoing_seq
        self.outgoing_seq += 1
        return seq

    def uptime_ms(self) -> int:
        return int((time.monotonic() - self.started_monotonic) * 1000)

    def heartbeat_message(self) -> dict[str, Any]:
        """Build the regular heartbeat that Mega uses for age tracking."""
        return build_pi_heartbeat(
            self._next_seq(),
            uptime_ms=self.uptime_ms(),
            fallback_mode_seen=self.fallback_mode_seen,
            resume_required=self.resume_required,
        )

    def _update_fallback_state(self, telemetry: dict[str, Any]) -> None:
        age_value = telemetry.get("pi_heartbeat_age_ms")
        try:
            self.last_pi_heartbeat_age_ms = int(age_value) if age_value is not None else None
        except (TypeError, ValueError):
            self.last_pi_heartbeat_age_ms = None
        self.last_fallback_mode = bool(telemetry.get("fallback_mode", False))
        age_too_old = (
            self.last_pi_heartbeat_age_ms is not None
            and self.last_pi_heartbeat_age_ms > self.pi_failure_threshold_ms
        )
        if self.last_fallback_mode or age_too_old:
            self.fallback_mode_seen = True
            self.resume_required = True
            self.resume_confirmed = False

    def confirm_resume(self, confirmed_by_person: bool) -> bool:
        """Clear fallback resume latch only after fresh heartbeat returns.

        A person must confirm resume. Fresh heartbeat alone is not enough.
        ESP32 cannot confirm resume. ESP32 cannot move or steer the chair.
        """
        if not confirmed_by_person:
            return False
        if not self.resume_required:
            self.resume_confirmed = True
            return True
        fresh_age = (
            self.last_pi_heartbeat_age_ms is not None
            and self.last_pi_heartbeat_age_ms <= self.pi_failure_threshold_ms
        )
        if self.last_fallback_mode or not fresh_age:
            return False
        self.resume_required = False
        self.resume_confirmed = True
        return True

    def fallback_state(self) -> dict[str, Any]:
        return {
            "fallback_mode": self.last_fallback_mode,
            "fallback_mode_seen": self.fallback_mode_seen,
            "resume_required": self.resume_required,
            "resume_confirmed": self.resume_confirmed,
            "pi_heartbeat_age_ms": self.last_pi_heartbeat_age_ms,
            "heartbeat_interval_ms": self.heartbeat_interval_ms,
            "pi_failure_threshold_ms": self.pi_failure_threshold_ms,
            "esp32_role": "communication_and_alert_only",
            "esp32_can_move_chair": False,
        }

    @staticmethod
    def _attention(safety: dict[str, Any], ml_result: dict[str, Any]) -> str:
        if safety.get("attention") == "emergency":
            return "emergency"
        if ml_result.get("fall_motion", {}).get("label") == "fall_like":
            return "emergency"
        if safety.get("attention") == "needs_attention":
            return "needs_attention"
        if ml_result.get("vitals", {}).get("label") == "needs_attention":
            return "needs_attention"
        return "normal"

    def process_telemetry(
        self,
        telemetry: dict[str, Any],
        now: datetime | None = None,
        qr_marker: dict[str, Any] | None = None,
        go_to_safe_space: bool = False,
        resume_confirmed_by_person: bool = False,
    ) -> dict[str, Any]:
        started = time.perf_counter()
        now = now or datetime.now().astimezone()
        self.last_telemetry = dict(telemetry)
        self._update_fallback_state(telemetry)
        if resume_confirmed_by_person:
            self.confirm_resume(True)

        due_entries = self.medicine.check_and_mark(now)
        medicine_due = [
            {"name": entry.name, "time": entry.time_text, "dose_text": entry.dose_text}
            for entry in due_entries
        ]
        self.last_medicine_due = medicine_due

        safety_decision = self.safety.evaluate(telemetry, medicine_due=bool(medicine_due))
        safety = safety_decision.to_dict()
        self.last_safety = safety

        ml_result = self.models.predict_all(telemetry)
        pose = self.navigator.update(telemetry, qr_marker=qr_marker)

        movement_allowed = safety_decision.movement_allowed
        if ml_result["fall_motion"]["label"] == "fall_like":
            movement_allowed = False
        if self.resume_required:
            movement_allowed = False

        guidance = self.navigator.guidance(movement_allowed=movement_allowed)
        guidance_dict = guidance.to_dict()
        if self.resume_required:
            guidance_dict["action"] = "stop"
            guidance_dict["linear_mps"] = 0.0
            guidance_dict["angular_radps"] = 0.0
            guidance_dict["reason"] = "fallback_resume_confirmation_required"
        attention = self._attention(safety, ml_result)
        if self.resume_required and attention == "normal":
            attention = "needs_attention"

        move_request: dict[str, Any] | None = None
        if go_to_safe_space:
            if guidance.action == "go":
                move_request = build_move_request(
                    self._next_seq(),
                    mode="safe_space",
                    linear_mps=guidance.linear_mps,
                    angular_radps=guidance.angular_radps,
                    ttl_ms=500,
                    reason=guidance.reason,
                )
            else:
                move_request = build_stop_request(self._next_seq(), reason=str(guidance_dict["reason"]))

        status_message = safety["code"].replace("_", " ").title()
        if self.resume_required:
            status_message = "Fallback recovery. Person confirmation needed."
        elif medicine_due:
            status_message = f"Medicine reminder: {medicine_due[0]['name']}"
        pi_status = build_pi_status(
            self._next_seq(),
            attention=attention,
            medicine_due=bool(medicine_due),
            message=status_message,
            uptime_ms=self.uptime_ms(),
            fallback_mode_seen=self.fallback_mode_seen,
            resume_required=self.resume_required,
            resume_confirmed=self.resume_confirmed,
        )

        latency_ms = int((time.perf_counter() - started) * 1000)
        self.logger.log(
            event="telemetry",
            decision=safety["code"],
            severity=safety["severity"],
            attention=attention,
            source=pose.source,
            message=f"vitals={ml_result['vitals']['label']} fall={ml_result['fall_motion']['label']}",
            latency_ms=latency_ms,
        )

        return {
            "safety": safety,
            "attention": attention,
            "ml": ml_result,
            "medicine_due": medicine_due,
            "pose": pose.to_dict(),
            "navigation": guidance_dict,
            "fallback": self.fallback_state(),
            "move_request": move_request,
            "pi_status": pi_status,
            "mega_veto_note": "Pi requests movement only. Mega can reject every request.",
            "latency_ms": latency_ms,
        }

    def chat(self, message: str, telemetry: dict[str, Any] | None = None) -> dict[str, Any]:
        started = time.perf_counter()
        context = {
            "telemetry": telemetry or self.last_telemetry,
            "safety": self.last_safety,
            "medicine_due": self.last_medicine_due,
        }
        result = self.companion.reply(message, context)
        latency_ms = int((time.perf_counter() - started) * 1000)
        self.logger.log(
            event="chat",
            decision=str(self.last_safety.get("code", "")),
            severity=str(self.last_safety.get("severity", "")),
            source=str(result.get("source", "")),
            message=message,
            reply=str(result.get("reply", "")),
            latency_ms=latency_ms,
        )
        result["latency_ms"] = latency_ms
        return result
