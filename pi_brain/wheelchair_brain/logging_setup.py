"""Event logging with secret redaction."""

from __future__ import annotations

import csv
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SECRET_PATTERNS = (
    re.compile(r"nvapi-[A-Za-z0-9_\-]+"),
    re.compile(r"Bearer\s+[A-Za-z0-9_\-\.]+", re.IGNORECASE),
    re.compile(r"(NVIDIA_API_KEY\s*=\s*)\S+", re.IGNORECASE),
)


def redact_secrets(text: Any) -> str:
    """Remove API key shaped text before any log write."""
    value = "" if text is None else str(text)
    for pattern in SECRET_PATTERNS:
        value = pattern.sub("[REDACTED]", value)
    return value


def setup_console_logging(level: int = logging.INFO) -> logging.Logger:
    logging.basicConfig(level=level, format="%(asctime)s %(levelname)s %(message)s")
    return logging.getLogger("wheelchair_brain")


class EventLogger:
    """Append brain events to a CSV file with redaction on every field."""

    FIELDS = [
        "timestamp_utc",
        "event",
        "decision",
        "severity",
        "attention",
        "source",
        "message",
        "reply",
        "latency_ms",
    ]

    def __init__(self, log_file: str | Path | None = None) -> None:
        self.log_file = Path(log_file) if log_file else None

    def log(
        self,
        event: str,
        decision: str = "",
        severity: str = "",
        attention: str = "",
        source: str = "",
        message: str = "",
        reply: str = "",
        latency_ms: int | float | None = None,
    ) -> None:
        if self.log_file is None:
            return
        self.log_file.parent.mkdir(parents=True, exist_ok=True)
        new_file = not self.log_file.exists()
        row = {
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "event": redact_secrets(event),
            "decision": redact_secrets(decision),
            "severity": redact_secrets(severity),
            "attention": redact_secrets(attention),
            "source": redact_secrets(source),
            "message": redact_secrets(message),
            "reply": redact_secrets(reply),
            "latency_ms": "" if latency_ms is None else int(latency_ms),
        }
        with self.log_file.open("a", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=self.FIELDS)
            if new_file:
                writer.writeheader()
            writer.writerow(row)
