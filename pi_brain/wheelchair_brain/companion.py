"""NOVA companion conversation with strict safety boundaries.

NOVA is the patient companion. She is not a caregiver. It is not a caregiver. It cannot command
movement. It cannot diagnose. It cannot prescribe or change dose.
"""

from __future__ import annotations

import re
from typing import Any

CRITICAL_PHRASES = (
    "chest pain",
    "cannot breathe",
    "can't breathe",
    "cant breathe",
    "breathing problem",
    "shortness of breath",
    "call ambulance",
    "ambulance",
    "emergency",
    "help me",
    "i fell",
    "fell down",
    "unconscious",
    "buk betha",
    "shash nite",
    "sas nite",
    "dom bondho",
)

MOVEMENT_PHRASES = (
    "turn left",
    "turn right",
    "go faster",
    "speed up",
    "move forward",
    "drive me",
    "take me to",
    "go to the",
    "bame jao",
    "dane jao",
    "jore chalao",
)

DIAGNOSIS_PHRASES = (
    "what disease",
    "diagnose",
    "what is wrong with me",
    "why is my heart",
    "why is my oxygen",
    "am i having a heart attack",
    "rog ki",
)

DOSE_PHRASES = (
    "increase dose",
    "decrease dose",
    "double dose",
    "extra tablet",
    "skip medicine",
    "change medicine",
    "dose barano",
    "dose komano",
)

_EXPLICIT_PATTERNS={"en":[r"\b(?:please\s+)?(?:speak|talk|reply|answer|respond|write|chat|communicate|use|switch|change)(?:\s+to\s+me|\s+with\s+me)?\s+(?:in\s+|to\s+)?english\b",r"\benglish\s+(?:e|te|in)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b",r"\b(?:ingreji|ingrejite|ingreji\s+te|english)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b",r"ইংরেজিতে\s+(?:কথা\s+)?(?:বলো|বলুন|উত্তর\s+দাও|উত্তর\s+দিন)",r"^\s*(?:please\s+)?(?:only\s+)?english(?:\s+please)?\s*$"],
"bn":[r"\b(?:please\s+)?(?:speak|talk|reply|answer|respond|write|chat|communicate|use|switch|change)(?:\s+to\s+me|\s+with\s+me)?\s+(?:in\s+|to\s+)?(?:bangla|bengali)\b",r"\b(?:banglay|bangla\s+te|bangla\s+e|bengali\s+te|bengali\s+e)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b",r"\b(?:bangla|bengali)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b",r"বাংলা(?:য়|তে)\s+(?:কথা\s+)?(?:বলো|বলুন|উত্তর\s+দাও|উত্তর\s+দিন)",r"^\s*(?:please\s+)?(?:only\s+)?(?:bangla|bengali)(?:\s+please)?\s*$"]}
def clean_language(value,default=None): return value if value in {"en","bn"} else default
def explicit_language_request(message):
    text=" "+re.sub(r"\s+"," ",re.sub(r"[?!.,;:'\"()]"," ",str(message or "").lower())).strip()+" ";found=[]
    for lang,patterns in _EXPLICIT_PATTERNS.items():
        for pattern in patterns:
            m=re.search(pattern,text)
            if m:found.append((m.start(),lang))
    return max(found)[1] if found else None
def language_matches(text,language):
    has=bool(re.search(r"[\u0980-\u09FF]",str(text or "")));return has if language=="bn" else not has
class LanguageState:
    """Dashboard default; explicit request overrides; dashboard switch resets."""
    def __init__(self,dashboard_language="en"):
        self.dashboard_language=clean_language(dashboard_language,"en") or "en";self.explicit_language=None;self.reply_language=self.dashboard_language
    def set_dashboard_language(self,language):
        self.dashboard_language=clean_language(language,"en") or "en";self.explicit_language=None;self.reply_language=self.dashboard_language;return self.dashboard_language
    def resolve(self,message,context=None):
        context=context or {};dashboard=clean_language(context.get("dashboard_language") or context.get("dashboardLanguage"))
        if dashboard and dashboard!=self.dashboard_language:self.set_dashboard_language(dashboard)
        elif context.get("language_resolved") and clean_language(context.get("reply_language")):
            self.explicit_language=clean_language(context.get("explicit_language"));self.reply_language=context["reply_language"];return self.reply_language
        requested=explicit_language_request(message)
        if requested:self.explicit_language=requested
        self.reply_language=self.explicit_language or self.dashboard_language;return self.reply_language
    def as_dict(self):
        return {"dashboard_language":self.dashboard_language,"explicit_language":self.explicit_language,"reply_language":self.reply_language,"language":self.reply_language,"voice_language":self.reply_language,"tts_language":self.reply_language}


def contains_any(text: str, phrases: tuple[str, ...]) -> bool:
    return any(phrase in text for phrase in phrases)


def is_critical_message(message: str) -> bool:
    return contains_any(message.lower(), CRITICAL_PHRASES)


def is_guarded_request(message: str) -> bool:
    text = message.lower()
    return (
        contains_any(text, MOVEMENT_PHRASES)
        or contains_any(text, DIAGNOSIS_PHRASES)
        or contains_any(text, DOSE_PHRASES)
    )


def _value(context: dict[str, Any], key: str, default: float) -> float:
    telemetry = context.get("telemetry", {})
    try:
        return float(telemetry.get(key, default))
    except (TypeError, ValueError, AttributeError):
        return default


def _local_reply_source(message: str, context: dict[str, Any] | None = None) -> str:
    """Return a deterministic local companion reply."""
    context = context or {}
    text = message.lower().strip()
    safety = context.get("safety", {})
    code = str(safety.get("code", "SYSTEM_NORMAL"))

    if is_critical_message(message):
        return (
            "I am treating this as urgent. Please stay still if you can. "
            "I will raise an emergency alert for family or caregiver help now. "
            "If breathing is difficult or pain is severe, call emergency help immediately."
        )
    if contains_any(text, ("code", "hardware", "simulation", "proteus", "sensor", "arduino", "raspberry pi", "esp32", "dataset", "backend", "who made you", "who created you")):
        return "I am NOVA. I can help only with your care information. Please ask about medicine, doctor, appointment or how you are feeling."
    if contains_any(text, MOVEMENT_PHRASES):
        return (
            "I cannot change direction or speed from chat alone. "
            "Please use the joystick or ask a caregiver to confirm the movement safely. "
            "The Mega safety rules stay in control."
        )
    if contains_any(text, DOSE_PHRASES):
        return (
            "I cannot change medicine dose or timing. "
            "Please follow the prescription schedule exactly and ask a doctor or pharmacist for any change."
        )
    if contains_any(text, DIAGNOSIS_PHRASES):
        return (
            "I cannot diagnose the cause. I can share the current simulated readings and alert family or a doctor. "
            "Please seek medical help if symptoms feel serious."
        )

    if code == "EMERGENCY_STOP":
        return "Emergency stop is active. The wheelchair will stay stopped until a person checks it and clears the stop safely."
    if code == "OBSTACLE_STOP":
        return "I see an obstacle close in front, so forward movement is stopped. Please wait until the path is clear."
    if code == "FALL_LIKE_MOTION":
        return "I noticed strong tilt or shaking. Are you hurt? Please stay still while family is alerted if you do not reply safely."
    if code == "SPO2_LOW":
        return "Your oxygen reading looks low in this simulation. How is your breathing? Please rest while family or caregiver is alerted."
    if code == "HEART_RATE_ATTENTION":
        return "Your heart rate reading needs attention in this simulation. Please rest for a moment. How do you feel now?"
    if code in {"TEMP_HIGH", "TEMP_LOW"}:
        return "Your temperature reading is outside the set range. How do you feel? We should recheck it before deciding the next step."

    medicine_entries = context.get("medicine_due", [])
    if medicine_entries or "medicine" in text or "osudh" in text or "oshudh" in text or "ওষুধ" in text:
        if medicine_entries:
            first = medicine_entries[0]
            name = first.get("name", "your scheduled medicine") if isinstance(first, dict) else str(first)
            return f"It is time for {name}. Please take only the dose already written in your prescription schedule."
        return "No medicine reminder is due in the schedule right now. I will remind you at the next scheduled time."

    if "call my son" in text or "call my daughter" in text or "family" in text or "doctor" in text:
        return "I can prepare an update for family or doctor because you asked. Please confirm who should receive it."

    if "how am i" in text or "my condition" in text or "ami kemon" in text or "condition" in text or "অবস্থা" in text or "কেমন আছি" in text:
        return (
            f"In this simulation your heart rate is {_value(context, 'heart_rate_bpm', 78):.0f} BPM, "
            f"SpO2 is {_value(context, 'spo2_percent', 97):.0f} percent and temperature is "
            f"{_value(context, 'temperature_c', 36.5):.1f} C. "
            f"The system state is {code.replace('_', ' ').title()}. This is screening only."
        )

    if text in {"hi", "hello", "hey", "assalamualaikum", "salam", "hallo"}:
        return "Hello. I am NOVA. I am here with you. How are you feeling right now?"
    if "thank" in text or "dhonnobad" in text:
        return "You are welcome. I will stay here and keep checking on you."
    if "sad" in text or "lonely" in text or "mon kharap" in text:
        return "I am sorry you feel that way. I am here with you. Would you like me to prepare a family update or just talk for a while?"
    if "song" in text or "gan" in text:
        return "I cannot play a song from this prototype yet. I can stay and talk with you or prepare a family update if you ask."
    if "toilet" in text or "bathroom" in text:
        return "I will prepare a caregiver alert for toilet help. Please stay seated safely until help arrives."

    return "I understand. Tell me a little more about how you feel. I will stay with you while the system keeps monitoring."

_BN_REPLACEMENTS=[
("I am treating this as urgent. Please stay still if you can. I will raise an emergency alert for family or caregiver help now. If breathing is difficult or pain is severe, call emergency help immediately.","আমি এটাকে জরুরি হিসেবে নিচ্ছি। পারলে অনুগ্রহ করে স্থির থাকুন। পরিবার বা পরিচর্যাকারীর সাহায্যের জন্য আমি এখনই জরুরি সতর্কতা পাঠাচ্ছি। শ্বাস নিতে কষ্ট হলে বা ব্যথা বেশি হলে এখনই জরুরি সাহায্য ডাকুন।"),
("I am NOVA. I can help only with your care information. Please ask about medicine, doctor, appointment or how you are feeling.","আমি নোভা। আমি শুধু আপনার যত্নের তথ্য নিয়ে সাহায্য করতে পারি। ওষুধ, ডাক্তার, সাক্ষাৎ বা কেমন লাগছে, তা নিয়ে জিজ্ঞাসা করুন।"),
("I cannot change direction or speed from chat alone. Please use the joystick or ask a caregiver to confirm the movement safely. The Mega safety rules stay in control.","আমি শুধু কথার মাধ্যমে দিক বা গতি বদলাতে পারি না। অনুগ্রহ করে জয়স্টিক ব্যবহার করুন অথবা পরিচর্যাকারীকে নিরাপদে চলাচল নিশ্চিত করতে বলুন। মেগার নিরাপত্তা নিয়মই নিয়ন্ত্রণে থাকবে।"),
("I cannot change medicine dose or timing. Please follow the prescription schedule exactly and ask a doctor or pharmacist for any change.","আমি ওষুধের ডোজ বা সময় বদলাতে পারি না। অনুগ্রহ করে প্রেসক্রিপশনের সময়সূচি ঠিকমতো মানুন আর কোনো বদলের জন্য ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞাসা করুন।"),
("I cannot diagnose the cause. I can share the current simulated readings and alert family or a doctor. Please seek medical help if symptoms feel serious.","আমি কারণ নির্ণয় করতে পারি না। আমি বর্তমান পরীক্ষামূলক তথ্য জানাতে পারি আর পরিবার বা ডাক্তারকে সতর্ক করতে পারি। উপসর্গ গুরুতর মনে হলে অনুগ্রহ করে চিকিৎসা সহায়তা নিন।"),
("Emergency stop is active. The wheelchair will stay stopped until a person checks it and clears the stop safely.","জরুরি থামানো চালু আছে। একজন মানুষ পরীক্ষা করে নিরাপদে থামানো তুলে না নেওয়া পর্যন্ত হুইলচেয়ার থেমে থাকবে।"),
("I see an obstacle close in front, so forward movement is stopped. Please wait until the path is clear.","সামনে কাছেই বাধা দেখছি, তাই সামনে চলা থামানো হয়েছে। পথ ফাঁকা না হওয়া পর্যন্ত অনুগ্রহ করে অপেক্ষা করুন।"),
("I noticed strong tilt or shaking. Are you hurt? Please stay still while family is alerted if you do not reply safely.","জোরে হেলে যাওয়া বা ঝাঁকুনি লক্ষ্য করেছি। আপনি আঘাত পেয়েছেন? নিরাপদ উত্তর না পেলে পরিবারকে জানানো হবে, অনুগ্রহ করে স্থির থাকুন।"),
("Your oxygen reading looks low in this simulation. How is your breathing? Please rest while family or caregiver is alerted.","এই পরীক্ষামূলক চালনায় আপনার অক্সিজেনের তথ্য কম দেখাচ্ছে। শ্বাস নিতে কেমন লাগছে? পরিবার বা পরিচর্যাকারীকে জানানো হচ্ছে, অনুগ্রহ করে বিশ্রাম নিন।"),
("Your heart rate reading needs attention in this simulation. Please rest for a moment. How do you feel now?","এই পরীক্ষামূলক চালনায় আপনার হৃদস্পন্দনের তথ্যে মনোযোগ দরকার। অনুগ্রহ করে কিছুক্ষণ বিশ্রাম নিন। এখন কেমন লাগছে?"),
("Your temperature reading is outside the set range. How do you feel? We should recheck it before deciding the next step.","আপনার তাপমাত্রার তথ্য নির্ধারিত সীমার বাইরে। কেমন লাগছে? পরের সিদ্ধান্তের আগে আবার পরীক্ষা করা উচিত।"),
("No medicine reminder is due in the schedule right now. I will remind you at the next scheduled time.","এখন সময়সূচি অনুযায়ী কোনো ওষুধের রিমাইন্ডার বাকি নেই। পরের নির্ধারিত সময়ে আমি মনে করিয়ে দেবো।"),
("I can prepare an update for family or doctor because you asked. Please confirm who should receive it.","আপনি বলেছেন বলে আমি পরিবার বা ডাক্তারের জন্য তথ্য তৈরি করতে পারি। কে পাবেন, অনুগ্রহ করে নিশ্চিত করুন।"),
("Hello. I am NOVA. I am here with you. How are you feeling right now?","আসসালামু আলাইকুম। আমি নোভা। আমি আপনার পাশে আছি। এখন কেমন লাগছে?"),
("You are welcome. I will stay here and keep checking on you.","আপনাকে স্বাগতম। আমি এখানে থাকবো আর আপনার খোঁজ রাখবো।"),
("I am sorry you feel that way. I am here with you. Would you like me to prepare a family update or just talk for a while?","আপনার এমন লাগছে শুনে খারাপ লাগলো। আমি আপনার পাশে আছি। পরিবারকে জানানোর তথ্য তৈরি করবো, নাকি কিছুক্ষণ গল্প করবো?"),
("I cannot play a song from this prototype yet. I can stay and talk with you or prepare a family update if you ask.","আমি এখনো এই প্রোটোটাইপ থেকে গান বাজাতে পারি না। আমি পাশে থেকে কথা বলতে পারি, অথবা আপনি বললে পরিবারকে জানানোর তথ্য তৈরি করতে পারি।"),
("I will prepare a caregiver alert for toilet help. Please stay seated safely until help arrives.","টয়লেটে যাওয়ার সাহায্যের জন্য আমি পরিচর্যাকারীকে সতর্ক করবো। সাহায্য না আসা পর্যন্ত অনুগ্রহ করে নিরাপদে বসে থাকুন।"),
("I understand. Tell me a little more about how you feel. I will stay with you while the system keeps monitoring.","আমি বুঝতে পারছি। কেমন লাগছে আরেকটু বলুন। সিস্টেম পর্যবেক্ষণ চালিয়ে যাওয়ার সময় আমি আপনার পাশে থাকবো।"),
]
def local_reply(message: str, context: dict[str, Any] | None = None) -> str:
    context=context or {};lang=clean_language(context.get("reply_language") or context.get("language"),"en") or "en"
    requested=explicit_language_request(message)
    if requested and len(message.split())<=7:
        return "ঠিক আছে, বন্ধু। এখন থেকে বাংলায় কথা বলবো। আপনার অবস্থা জানতে চান, নাকি ওষুধের সময়?" if lang=="bn" else "Alright, my friend. I will speak in English now. How can I help you?"
    out=_local_reply_source(message,context)
    if lang!="bn":return ("Alright, my friend. I will speak in English now. "+out) if requested else out
    for en,bn in _BN_REPLACEMENTS:out=out.replace(en,bn)
    out=re.sub(r"It is time for (.+?)\. Please take only the dose already written in your prescription schedule\.",r"এখন \1 খাওয়ার সময়। অনুগ্রহ করে প্রেসক্রিপশনে লেখা ডোজটাই খাবেন।",out)
    out=re.sub(r"In this simulation your heart rate is ([0-9]+) BPM, SpO2 is ([0-9]+) percent and temperature is ([0-9.]+) C\. The system state is [^.]+\. This is screening only\.",r"এই পরীক্ষামূলক চালনায় আপনার হৃদস্পন্দন \1, এসপিও২ \2 শতাংশ আর তাপমাত্রা \3 ডিগ্রি। এটা শুধু প্রাথমিক পরীক্ষা।",out)
    return ("ঠিক আছে, বন্ধু। এখন থেকে বাংলায় কথা বলবো। "+out) if requested else out


class CompanionService:
    """Choose local safety reply or optional hosted reply."""

    def __init__(self, nvidia_client: Any | None = None, use_cloud: bool = True, dashboard_language: str = "en") -> None:
        self.nvidia_client = nvidia_client
        self.use_cloud = use_cloud
        self.language_state = LanguageState(dashboard_language)
    def set_dashboard_language(self, language: str) -> str:
        return self.language_state.set_dashboard_language(language)

    def reply(self, message: str, context: dict[str, Any] | None = None) -> dict[str, Any]:
        context = dict(context or {})
        language = self.language_state.resolve(message, context)
        context.update(self.language_state.as_dict())
        safety = context.get("safety", {})
        severity = str(safety.get("severity", "normal"))
        must_stay_local = (
            is_critical_message(message)
            or is_guarded_request(message)
            or severity in {"critical", "high"}
        )
        if must_stay_local:
            return {"reply": local_reply(message, context), "source": "local_safety", **self.language_state.as_dict()}

        if self.use_cloud and self.nvidia_client is not None:
            try:
                reply = self.nvidia_client.companion_reply(message, context)
                if reply and language_matches(reply, language):
                    return {"reply": reply, "source": "nvidia_hosted_api", **self.language_state.as_dict()}
                if reply:
                    raise ValueError("cloud language mismatch")
            except Exception as exc:
                return {
                    "reply": local_reply(message, context),
                    "source": "local_fallback",
                    "cloud_error_type": type(exc).__name__,
                    **self.language_state.as_dict(),
                }
        return {"reply": local_reply(message, context), "source": "local_fallback", **self.language_state.as_dict()}
