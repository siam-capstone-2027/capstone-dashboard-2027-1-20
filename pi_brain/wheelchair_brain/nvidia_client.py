"""Optional NVIDIA hosted companion reply client.

The API key comes only from environment or a local .env file. The key is
never written to logs. Hosted reply is optional. Local fallback always works.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from .config import load_env_file

API_URL = "https://integrate.api.nvidia.com/v1/chat/completions"
DEFAULT_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b"


class NvidiaUnavailable(RuntimeError):
    """Raised when hosted reply cannot be used."""


class NvidiaClient:
    """Small stdlib client for OpenAI compatible hosted chat completion."""

    def __init__(
        self,
        model: str | None = None,
        timeout_seconds: float = 25.0,
        env_file: str | Path | None = None,
    ) -> None:
        load_env_file(env_file)
        self.model = model or os.environ.get("NVIDIA_MODEL", DEFAULT_MODEL)
        self.timeout_seconds = float(timeout_seconds)

    @property
    def api_key(self) -> str:
        return os.environ.get("NVIDIA_API_KEY", "").strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key)

    def companion_reply(self, message: str, context: dict[str, Any]) -> str:
        if not self.is_configured:
            raise NvidiaUnavailable("NVIDIA_API_KEY is not configured")

        system_prompt = (
            "You are a warm companion for a wheelchair patient in a student simulation. "
            "Reply only in reply_language from context: bn means natural Bangla script and en means English. Dashboard language is default, explicit user request overrides it, and typed language alone must not change it. Keep the reply under 70 words. "
            "Use only the supplied simulated state. Do not diagnose. Do not prescribe or change medicine dose. "
            "Do not command wheelchair movement or speed. Do not override the supplied safety decision. "
            "Family updates are prepared only when the patient asks or an emergency rule fires."
        )
        user_prompt = (
            f"Patient message: {message}\n"
            f"Simulated context: {json.dumps(context, ensure_ascii=False)}\n"
            "Write the companion reply only."
        )
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.4,
            "max_tokens": 220,
        }
        request = urllib.request.Request(
            API_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout_seconds) as response:
                data = json.loads(response.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            raise NvidiaUnavailable(type(exc).__name__) from exc
        try:
            reply = data["choices"][0]["message"]["content"].strip()
        except (KeyError, IndexError, TypeError, AttributeError) as exc:
            raise NvidiaUnavailable("unexpected NVIDIA response shape") from exc
        if not reply:
            raise NvidiaUnavailable("empty NVIDIA reply")
        return reply
