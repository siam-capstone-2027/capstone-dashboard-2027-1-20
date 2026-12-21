import tempfile, unittest
from pathlib import Path
from wheelchair_brain.hybrid import EssentialCache, OfflineQueue, HybridNova

class FakeCloud:
    def __init__(self): self.events=[]; self.fail=False; self.contexts=[]; self.reply_text=None
    def ai_reply(self,m,c):
        self.contexts.append(c)
        if self.fail: raise TimeoutError()
        if self.reply_text: return {"reply":self.reply_text}
        return {"reply":"আমি আপনার পাশে আছি।" if c.get("reply_language")=="bn" else "Cloud NOVA reply. I am here with you."}
    def sync(self,pid,events):
        ids=[]
        for e in events:
            if e["id"] not in [x["id"] for x in self.events]: self.events.append(e)
            ids.append(e["id"])
        return {"accepted":ids,"essential":{"patient_id":pid,"verified_prescription":{"status":"verified","version":2},"medications":[{"name":"Amlodipine 5 mg"}]}}
    def essential(self,pid): return {"patient_id":pid}

class HybridTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); root=Path(self.tmp.name)
        self.cache=EssentialCache(root/"essential.json"); self.queue=OfflineQueue(root/"q.sqlite3")
        self.cache.save({"patient_id":"PAT-1","profile":{"name":"Farida Begum"},"verified_prescription":{"status":"verified","version":1},"medications":[],"allergies":["Penicillin"],"full_dataset":"must not cache"})
        self.cloud=FakeCloud(); self.online=True
        self.nova=HybridNova(self.cache,self.queue,self.cloud,online=lambda:self.online)
    def tearDown(self): self.tmp.cleanup()
    def test_essential_only(self): self.assertNotIn("full_dataset",self.cache.load())
    def test_cloud_then_offline_same_context(self):
        r=self.nova.reply("hello"); self.assertEqual(r["mode"],"Cloud AI")
        self.online=False; r=self.nova.reply("medicine time")
        self.assertEqual(r["mode"],"On-device AI"); self.assertGreaterEqual(len(self.queue),1)
        self.assertEqual(len(self.cache.load()["recent_context"]),4)
    def test_cloud_timeout_fallback(self):
        self.cloud.fail=True; r=self.nova.reply("hello"); self.assertEqual(r["source"],"on_device")
    def test_reconnect_sync_no_duplicate(self):
        self.online=False; eid=self.nova.queue_event("telemetry",{"hr":80},"fixed-id")
        self.nova.queue_event("telemetry",{"hr":80},"fixed-id"); self.assertEqual(len(self.queue),1)
        self.online=True; out=self.nova.notify_online(); self.assertEqual(out["status"],"Synced"); self.assertEqual(len(self.queue),0)
        self.nova.queue_event("telemetry",{"hr":80},"fixed-id"); self.assertEqual(len(self.cloud.events),1)
    def test_verified_prescription_wins(self):
        self.cache.save({"patient_id":"PAT-1","verified_prescription":{"status":"pending","version":99},"medications":[{"name":"Wrong"}]})
        self.assertEqual(self.cache.load()["verified_prescription"]["status"],"verified")
    def test_cache_and_queue_scope_mismatch_rejected(self):
        with self.assertRaises(ValueError):
            self.cache.save({"system_id":"OTHER","patient_id":"PAT-1"})
        with self.assertRaises(ValueError):
            self.queue.enqueue("chat",{"patient_id":"PAT-OTHER","message":"leak"})
        self.assertEqual(self.cache.load()["patient_id"],"PAT-1")
    def test_dashboard_language_payload_override_reset_and_mismatch_fallback(self):
        self.nova.set_dashboard_language("bn")
        r=self.nova.reply("how is my condition"); self.assertEqual(r["language"],"bn"); self.assertEqual(self.cloud.contexts[-1]["reply_language"],"bn")
        self.cloud.reply_text="I am here with you."
        r=self.nova.reply("medicine time"); self.assertEqual(r["source"],"on_device"); self.assertRegex(r["reply"],r"[\u0980-\u09FF]")
        self.cloud.reply_text=None
        r=self.nova.reply("English e bolo"); self.assertEqual(r["language"],"en"); self.assertEqual(self.cloud.contexts[-1]["explicit_language"],"en")
        r=self.nova.reply("how is my condition"); self.assertEqual(r["language"],"en")
        self.nova.set_dashboard_language("bn")
        r=self.nova.reply("how is my condition"); self.assertEqual(r["language"],"bn"); self.assertIsNone(r["explicit_language"])
    def test_safety_local_even_online(self):
        r=self.nova.reply("I have chest pain"); self.assertEqual(r["source"],"local_safety")
if __name__=="__main__": unittest.main()
