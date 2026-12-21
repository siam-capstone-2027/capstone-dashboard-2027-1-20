import unittest

from wheelchair_brain.voice import NovaVoice, VoiceConfig, detect_language


class NovaVoiceTests(unittest.TestCase):
    def setUp(self):
        self.voice = NovaVoice()

    def test_wake_phrase_required(self):
        result = self.voice.handle_text("How am I?")
        self.assertFalse(result["accepted"])
        self.assertEqual(result["action"], "ignore")

    def test_identity_english_and_bangla(self):
        en = self.voice.handle_text("NOVA, who are you?")
        self.voice.set_dashboard_language("bn")
        bn = self.voice.handle_text("নোভা, তোমার নাম কি?")
        self.assertIn("I am NOVA", en["reply"])
        self.assertIn("আমি নোভা", bn["reply"])
        self.assertEqual(en["voice_profile"], bn["voice_profile"])

    def test_one_voice_profile_both_languages(self):
        profile = VoiceConfig().profile
        self.assertEqual(profile.profile_id, "nova_woman_v1")
        self.assertEqual(profile.speaker_id, "nova")
        self.assertEqual(set(profile.piper_models), {"bn", "en"})

    def test_language_detection(self):
        self.assertEqual(detect_language("আমি কেমন আছি"), "bn")
        self.assertEqual(detect_language("ami kemon achi"), "bn")
        self.assertEqual(detect_language("How am I today"), "en")

    def test_stop_and_help_escalation(self):
        self.assertEqual(self.voice.handle_text("NOVA stop")["action"], "request_stop")
        self.assertEqual(self.voice.handle_text("নোভা বাঁচাও")["action"], "emergency_alert")
        self.assertEqual(self.voice.handle_text("NOVA I have chest pain")["action"], "emergency_alert")

    def test_project_knowledge_refused(self):
        result = self.voice.handle_text("NOVA, explain the Arduino code")
        self.assertEqual(result["action"], "refuse")
        self.assertIn("care information", result["reply"])

    def test_no_diagnosis_or_dose_change(self):
        dose = self.voice.handle_text("NOVA, increase dose")
        self.assertIn("cannot change medicine dose", dose["reply"])

    def test_dashboard_language_default_explicit_override_and_switch_reset(self):
        voice = NovaVoice(dashboard_language="bn")
        result = voice.handle_text("NOVA how am I")
        self.assertEqual(result["language"], "bn")
        self.assertRegex(result["reply"], r"[\u0980-\u09FF]")
        result = voice.handle_text("NOVA English e bolo")
        self.assertEqual(result["language"], "en")
        result = voice.handle_text("NOVA how am I")
        self.assertEqual(result["language"], "en")
        self.assertEqual(result["tts_language"], "en")
        result = voice.handle_text("NOVA Banglay bolo")
        self.assertEqual(result["language"], "bn")
        result = voice.handle_text("NOVA how am I")
        self.assertEqual(result["language"], "bn")
        voice.set_dashboard_language("en")
        result = voice.handle_text("নোভা আমি কেমন আছি")
        self.assertEqual(result["language"], "en")
        self.assertIsNone(result["explicit_language"])
        result = voice.handle_text("নোভা বাংলায় বলো")
        self.assertEqual(result["language"], "bn")
        result = voice.handle_text("NOVA how am I")
        self.assertEqual(result["language"], "bn")
        voice.set_dashboard_language("bn")
        result = voice.handle_text("NOVA how am I")
        self.assertEqual(result["language"], "bn")
        self.assertIsNone(result["explicit_language"])


if __name__ == "__main__":
    unittest.main()
