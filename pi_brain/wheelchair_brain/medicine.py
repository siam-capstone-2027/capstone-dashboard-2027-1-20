"""Medicine reminder rules from a fixed schedule.

This module never creates a prescription. It never changes dose or timing.
It only reminds at the schedule time written in config.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, time, timedelta
from typing import Any


@dataclass(frozen=True)
class MedicineEntry:
    name: str
    time_text: str
    dose_text: str = "Dose written in the prescription schedule"
    window_minutes: int = 30
    days: tuple[int, ...] = ()  # Monday is 0. Empty means every day.

    @classmethod
    def from_dict(cls, values: dict[str, Any]) -> "MedicineEntry":
        days = values.get("days", [])
        return cls(
            name=str(values.get("name", "Medicine")),
            time_text=str(values.get("time", "08:00")),
            dose_text=str(values.get("dose_text", "Dose written in the prescription schedule")),
            window_minutes=int(values.get("window_minutes", 30)),
            days=tuple(int(day) for day in days),
        )

    def scheduled_time(self) -> time:
        hour_text, minute_text = self.time_text.split(":", 1)
        return time(hour=int(hour_text), minute=int(minute_text))

    def reminder_text(self) -> str:
        return (
            f"It is time for {self.name}. "
            f"Please follow the prescription schedule exactly. {self.dose_text}."
        )


class MedicineSchedule:
    """Schedule checker with one reminder record per entry per day."""

    def __init__(self, entries: list[MedicineEntry] | None = None) -> None:
        self.entries = entries or []
        self.reminded_keys: set[str] = set()
        self.acknowledged_keys: set[str] = set()

    @classmethod
    def from_config(cls, config: dict[str, Any] | None) -> "MedicineSchedule":
        raw_entries = (config or {}).get("medicine_schedule", [])
        return cls([MedicineEntry.from_dict(entry) for entry in raw_entries])

    def _key(self, entry: MedicineEntry, day: datetime) -> str:
        return f"{day.date().isoformat()}|{entry.name}|{entry.time_text}"

    def due_entries(self, now: datetime, include_reminded: bool = False) -> list[MedicineEntry]:
        due: list[MedicineEntry] = []
        for entry in self.entries:
            if entry.days and now.weekday() not in entry.days:
                continue
            start = datetime.combine(now.date(), entry.scheduled_time(), tzinfo=now.tzinfo)
            end = start + timedelta(minutes=entry.window_minutes)
            if start <= now <= end:
                key = self._key(entry, now)
                if key in self.acknowledged_keys:
                    continue
                if not include_reminded and key in self.reminded_keys:
                    continue
                due.append(entry)
        return due

    def check_and_mark(self, now: datetime) -> list[MedicineEntry]:
        due = self.due_entries(now)
        for entry in due:
            self.reminded_keys.add(self._key(entry, now))
        return due

    def acknowledge(self, entry: MedicineEntry, now: datetime) -> None:
        self.acknowledged_keys.add(self._key(entry, now))

    def next_entry(self, now: datetime) -> tuple[MedicineEntry, datetime] | None:
        candidates: list[tuple[datetime, MedicineEntry]] = []
        for offset in range(0, 8):
            day = now + timedelta(days=offset)
            for entry in self.entries:
                if entry.days and day.weekday() not in entry.days:
                    continue
                when = datetime.combine(day.date(), entry.scheduled_time(), tzinfo=now.tzinfo)
                if when >= now:
                    candidates.append((when, entry))
        if not candidates:
            return None
        when, entry = min(candidates, key=lambda item: item[0])
        return entry, when
