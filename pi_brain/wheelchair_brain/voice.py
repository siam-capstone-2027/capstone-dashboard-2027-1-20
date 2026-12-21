"""NOVA voice identity and Pi voice pipeline.

NOVA is the patient companion name in dashboard text and Pi speech.
One voice profile is shared by Bangla and English. Language packs may
differ under the profile. Speaker identity settings stay the same.

Hardware is not verified by this module. USB microphone is first choice.
I2S microphone is second choice. Speaker output needs an amplifier stage
or a USB speaker. Pi GPIO must never drive a speaker directly.
"""

from __future__ import annotations

import re
import shutil
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

from .companion import LanguageState, explicit_language_request, is_critical_message, local_reply

NAME = "NOVA"
NAME_BN = "নোভা"
WAKE_PHRASES = ("nova", "নোভা", "hey nova", "hello nova", "হ্যালো নোভা")
STOP_PHRASES = ("stop", "thamo", "থামো", "stop the chair", "chair stop")
HELP_PHRASES = ("help", "help me", "bachao", "বাঁচাও", "সাহায্য", "emergency")
PROJECT_PHRASES = (
    "code", "hardware", "simulation", "proteus", "sensor", "arduino",
    "raspberry pi", "esp32", "motor driver", "source code", "project owner",
    "who made you", "who created you", "dataset", "backend",
)
ROMAN_BN_WORDS = {
    "ami", "amar", "kemon", "ache", "oshudh", "osudh", "bolo", "thamo",
    "bachao", "dhonnobad", "bhalo", "valo", "lagche", "korche", "khobor",
}


@dataclass(frozen=True)
class VoiceProfile:
    """One consistent natural woman voice identity for both languages."""

    profile_id: str = "nova_woman_v1"
    display_name: str = NAME
    gender_presentation: str = "woman"
    speaker_id: str = "nova"
    speaking_rate: float = 0.95
    pitch_semitones: float = 0.0
    volume: float = 0.9
    # Same profile and speaker settings for both language packs.
    piper_models: dict[str, str] = field(default_factory=lambda: {
        "bn": "models/piper/nova_bn.onnx",
        "en": "models/piper/nova_en.onnx",
    })
    piper_configs: dict[str, str] = field(default_factory=lambda: {
        "bn": "models/piper/nova_bn.onnx.json",
        "en": "models/piper/nova_en.onnx.json",
    })


@dataclass
class VoiceConfig:
    enabled: bool = True
    microphone: str = "usb"  # usb or i2s
    alsa_capture_device: str = "plughw:1,0"
    alsa_playback_device: str = "plughw:1,0"
    sample_rate_hz: int = 16000
    whisper_model: str = "small"
    whisper_device: str = "cpu"
    whisper_compute_type: str = "int8"
    wake_phrase_required: bool = True
    profile: VoiceProfile = field(default_factory=VoiceProfile)

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "VoiceConfig":
        data = data or {}
        profile_data = data.get("voice_profile", {})
        profile = VoiceProfile(**{
            k: v for k, v in profile_data.items()
            if k in VoiceProfile.__dataclass_fields__
        })
        values = {k: v for k, v in data.items() if k in cls.__dataclass_fields__ and k != "profile"}
        return cls(profile=profile, **values)


def detect_language(text: str) -> str:
    if re.search(r"[\u0980-\u09FF]", text):
        return "bn"
    words = set(re.findall(r"[a-z']+", text.lower()))
    if words & ROMAN_BN_WORDS:
        return "bn"
    return "en"


def strip_wake_phrase(text: str) -> tuple[bool, str]:
    clean = text.strip()
    lower = clean.lower()
    for phrase in sorted(WAKE_PHRASES, key=len, reverse=True):
        if lower == phrase:
            return True, ""
        if lower.startswith(phrase + " ") or lower.startswith(phrase + ","):
            return True, clean[len(phrase):].lstrip(" ,")
    return False, clean


def identity_reply(language: str) -> str:
    if language == "bn":
        return "আমি নোভা। আমি আপনার যত্নের সঙ্গী। আমি ওষুধের সময় মনে করিয়ে দিই, আপনার অবস্থা জানাই এবং প্রয়োজনে সাহায্যের সতর্কতা পাঠাতে সাহায্য করি।"
    return "I am NOVA, your care companion. NOVA means Navigation, Observation, Vital Assistance. I remind you about medicine, share your condition updates and help raise an alert when you need help."


def project_refusal(language: str) -> str:
    if language == "bn":
        return "আমি শুধু আপনার যত্নের তথ্য নিয়ে সাহায্য করতে পারি। ওষুধ, ডাক্তার, সাক্ষাৎ বা আপনার অবস্থা সম্পর্কে জিজ্ঞাসা করুন।"
    return "I can help only with your care information. Please ask about medicine, doctor, appointment or how you are feeling."


class NovaVoice:
    """Patient-care-only voice brain with safety actions.

    Returned action values are requests for the Pi brain. Mega keeps the
    final safety veto. NOVA never commands movement direction or speed.
    """

    def __init__(self, config: VoiceConfig | None = None, hybrid=None, dashboard_language: str = "en") -> None:
        self.config = config or VoiceConfig()
        self.hybrid = hybrid  # Whisper/Piper local; hybrid only chooses cloud or on-device reply
        self.language_state = LanguageState(dashboard_language)
    def set_dashboard_language(self, language: str) -> str:
        result = self.language_state.set_dashboard_language(language)
        if self.hybrid is not None and hasattr(self.hybrid, "set_dashboard_language"):
            self.hybrid.set_dashboard_language(result)
        return result

    def handle_text(self, text: str, context: dict[str, Any] | None = None) -> dict[str, Any]:
        context = dict(context or {})
        woke, message = strip_wake_phrase(text)
        input_language = detect_language(text)
        language = self.language_state.resolve(message or text, context)
        context.update(self.language_state.as_dict())
        lang_meta = {**self.language_state.as_dict(), "input_language": input_language}
        if self.config.wake_phrase_required and not woke:
            return {"accepted": False, "action": "ignore", "language": language, **lang_meta,
                    "reply": "", "voice_profile": self.config.profile.profile_id}
        if not message:
            return {"accepted": True, "action": "listen", "language": language, **lang_meta,
                    "reply": identity_reply(language),
                    "voice_profile": self.config.profile.profile_id}
        if explicit_language_request(message) and len(message.split()) <= 7:
            reply = ("ঠিক আছে, বন্ধু। এখন থেকে বাংলায় কথা বলবো। আপনার অবস্থা জানতে চান, নাকি ওষুধের সময়?"
                     if language == "bn" else
                     "Alright, my friend. I will speak in English now. How can I help you?")
            return {"accepted": True, "action": "reply", "language": language, **lang_meta,
                    "reply": reply, "voice_profile": self.config.profile.profile_id}
        lower = message.lower()
        if any(p in lower for p in STOP_PHRASES):
            reply = ("ঠিক আছে। আমি থামার অনুরোধ পাঠাচ্ছি। অনুগ্রহ করে স্থির থাকুন।"
                     if language == "bn" else
                     "Okay. I am sending a stop request. Please stay still.")
            return {"accepted": True, "action": "request_stop", "language": language, **lang_meta,
                    "reply": reply, "voice_profile": self.config.profile.profile_id}
        if is_critical_message(message) or any(p in lower for p in HELP_PHRASES):
            reply = ("আমি এটিকে জরুরি হিসেবে নিচ্ছি। অনুগ্রহ করে স্থির থাকুন। আমি এখনই সাহায্যের সতর্কতা পাঠাচ্ছি।"
                     if language == "bn" else
                     "I am treating this as urgent. Please stay still. I am raising a help alert now.")
            return {"accepted": True, "action": "emergency_alert", "language": language, **lang_meta,
                    "reply": reply, "voice_profile": self.config.profile.profile_id}
        if any(p in lower for p in PROJECT_PHRASES):
            return {"accepted": True, "action": "refuse", "language": language, **lang_meta,
                    "reply": project_refusal(language),
                    "voice_profile": self.config.profile.profile_id}
        if any(p in lower for p in ("your name", "who are you", "tomar nam", "তোমার নাম", "আপনার নাম")):
            return {"accepted": True, "action": "reply", "language": language, **lang_meta,
                    "reply": identity_reply(language),
                    "voice_profile": self.config.profile.profile_id}
        if self.hybrid is not None:
            result = self.hybrid.reply(message, context)
            return {"accepted": True, "action": "reply", "language": result.get("language", language), **lang_meta,
                    "reply": result["reply"], "source": result["source"],
                    "mode": result["mode"], "voice_profile": self.config.profile.profile_id}
        return {"accepted": True, "action": "reply", "language": language, **lang_meta,
                "reply": local_reply(message, context),
                "voice_profile": self.config.profile.profile_id}

    def transcribe_wav(self, wav_path: str | Path) -> dict[str, str]:
        """Transcribe with faster-whisper when installed on the Pi."""
        try:
            from faster_whisper import WhisperModel
        except ImportError as exc:
            raise RuntimeError(
                "faster-whisper is not installed on this Pi. "
                "Install it before voice hardware testing."
            ) from exc
        model = WhisperModel(
            self.config.whisper_model,
            device=self.config.whisper_device,
            compute_type=self.config.whisper_compute_type,
        )
        segments, info = model.transcribe(str(wav_path), vad_filter=True)
        text = " ".join(segment.text.strip() for segment in segments).strip()
        language = "bn" if getattr(info, "language", "") == "bn" else detect_language(text)
        return {"text": text, "language": language}

    def record_wav(self, wav_path: str | Path, seconds: int = 6) -> Path:
        if shutil.which("arecord") is None:
            raise RuntimeError("arecord is missing. Install ALSA utilities on the Pi.")
        subprocess.run([
            "arecord", "-D", self.config.alsa_capture_device,
            "-f", "S16_LE", "-r", str(self.config.sample_rate_hz),
            "-c", "1", "-d", str(seconds), str(wav_path),
        ], check=True)
        return Path(wav_path)

    def speak(self, text: str, language: str | None = None,
              runner: Callable[..., Any] = subprocess.run) -> list[str]:
        """Speak through Piper and ALSA using the one NOVA profile."""
        language = language if language in {"en", "bn"} else self.language_state.reply_language
        profile = self.config.profile
        model = profile.piper_models[language]
        config = profile.piper_configs[language]
        if shutil.which("piper") is None:
            raise RuntimeError("piper is missing. Install Piper and NOVA voice models on the Pi.")
        if shutil.which("aplay") is None:
            raise RuntimeError("aplay is missing. Install ALSA utilities on the Pi.")
        piper = subprocess.Popen(
            ["piper", "--model", model, "--config", config,
             "--speaker", "0", "--length-scale", str(1.0 / profile.speaking_rate),
             "--output-raw"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE,
        )
        assert piper.stdin is not None and piper.stdout is not None
        piper.stdin.write(text.encode("utf-8"))
        piper.stdin.close()
        runner([
            "aplay", "-D", self.config.alsa_playback_device,
            "-r", "22050", "-f", "S16_LE", "-t", "raw", "-",
        ], stdin=piper.stdout, check=True)
        piper.wait(timeout=30)
        return ["piper", model, profile.profile_id, profile.speaker_id]
