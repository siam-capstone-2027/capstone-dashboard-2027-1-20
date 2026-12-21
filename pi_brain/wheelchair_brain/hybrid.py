"""Hybrid cloud/on-device NOVA.

Cloud is primary for the full dataset. Only a small essential patient
portion is cached on the Pi. Whisper and Piper always stay local.
Safety replies never wait for cloud. No OCR is used here.
"""
from __future__ import annotations
import json, os, sqlite3, threading, time, urllib.request, uuid
from pathlib import Path
from typing import Any, Callable
from .companion import LanguageState, is_critical_message, is_guarded_request, language_matches, local_reply
from .identity import PI_COMPONENT_ID,SYSTEM_ID,identity_headers

ESSENTIAL_FIELDS=("namespace_id","scope","system_id","device_id","component_id","components","assignment_version","patient_id","profile","verified_prescription","medications","doctor","caregiver","relative","allergies","reminders","recent_context","emergency","voice","version","updated_at")
EVENT_TYPES={"event","chat","reminder","telemetry","prescription_pending"}

def _now(): return time.time()
def essential_only(data:dict[str,Any])->dict[str,Any]:
    out={k:data[k] for k in ESSENTIAL_FIELDS if k in data}
    out["recent_context"]=list(out.get("recent_context") or [])[-20:]
    out.setdefault("voice",{"profile_id":"nova_woman_v1","whisper":"local","piper":"local"})
    return out

class EssentialCache:
    def __init__(self,path:str|Path,system_id:str=SYSTEM_ID,patient_id:str|None=None,account_key:str="device:"+PI_COMPONENT_ID,role:str="device"):
        self.path=Path(path); self.path.parent.mkdir(parents=True,exist_ok=True)
        self.system_id=system_id; self.patient_id=patient_id; self.account_key=account_key; self.role=role
    def _matches(self,data):
        return (not data.get("system_id") or data.get("system_id")==self.system_id) and (not self.patient_id or not data.get("patient_id") or data.get("patient_id")==self.patient_id)
    def load(self)->dict[str,Any]:
        try:
            data=essential_only(json.loads(self.path.read_text()))
            return data if self._matches(data) else {}
        except Exception: return {}
    def save(self,data:dict[str,Any],*,verified_wins=True)->dict[str,Any]:
        new=essential_only(data)
        if not self._matches(new): raise ValueError("chatbot_scope_mismatch")
        if new.get("patient_id"): self.patient_id=new["patient_id"]
        new["system_id"]=self.system_id; new["device_id"]=self.system_id
        new["scope"]={"system_id":self.system_id,"patient_id":self.patient_id,"account_key":self.account_key,"role":self.role,"namespace_id":new.get("namespace_id")}
        old=self.load()
        if old.get("patient_id") and new.get("patient_id") and old["patient_id"]!=new["patient_id"]: old={}
        # A pending local prescription can never replace a verified one.
        old_rx=old.get("verified_prescription") or {}; new_rx=new.get("verified_prescription") or {}
        if verified_wins and old_rx.get("status")=="verified" and new_rx.get("status")!="verified":
            new["verified_prescription"]=old_rx; new["medications"]=old.get("medications",new.get("medications"))
        if verified_wins and new_rx.get("status")=="verified" and int(new_rx.get("version",0))<int(old_rx.get("version",0)):
            new["verified_prescription"]=old_rx; new["medications"]=old.get("medications",new.get("medications"))
        if not new.get("recent_context") and old.get("recent_context"): new["recent_context"]=old["recent_context"]
        new["updated_at"]=new.get("updated_at") or _now()
        tmp=self.path.with_suffix(".tmp"); tmp.write_text(json.dumps(new,ensure_ascii=False)); os.chmod(tmp,0o600); tmp.replace(self.path)
        return new
    def append_context(self,role:str,text:str):
        data=self.load(); ctx=list(data.get("recent_context") or []); ctx.append({"role":role,"text":text,"ts":_now()}); data["recent_context"]=ctx[-20:]; return self.save(data)

class OfflineQueue:
    def __init__(self,path:str|Path,system_id:str=SYSTEM_ID,patient_id:str|None=None,account_key:str="device:"+PI_COMPONENT_ID,role:str="device"):
        self.path=Path(path); self.path.parent.mkdir(parents=True,exist_ok=True)
        self.system_id=system_id; self.patient_id=patient_id; self.account_key=account_key; self.role=role
        with self._db() as c:
            c.execute("CREATE TABLE IF NOT EXISTS queue(id TEXT PRIMARY KEY,type TEXT,payload TEXT,created REAL,attempts INTEGER DEFAULT 0,namespace_id TEXT,system_id TEXT,patient_id TEXT,account_key TEXT,role TEXT)")
            cols={r[1] for r in c.execute("PRAGMA table_info(queue)")}
            for col in ("namespace_id","system_id","patient_id","account_key","role"):
                if col not in cols:c.execute(f"ALTER TABLE queue ADD COLUMN {col} TEXT")
    def _db(self): return sqlite3.connect(self.path)
    def bind_patient(self,patient_id):
        if patient_id:self.patient_id=patient_id
    def enqueue(self,type:str,payload:dict[str,Any],event_id:str|None=None)->str:
        if type not in EVENT_TYPES: raise ValueError("unsupported event type")
        payload=dict(payload or {})
        if payload.get("patient_id") and self.patient_id and payload["patient_id"]!=self.patient_id:raise ValueError("chatbot_scope_mismatch")
        if (payload.get("system_id") or payload.get("device_id")) and (payload.get("system_id") or payload.get("device_id"))!=self.system_id:raise ValueError("chatbot_scope_mismatch")
        if payload.get("patient_id"):self.bind_patient(payload["patient_id"])
        payload.update({"system_id":self.system_id,"device_id":self.system_id,"patient_id":self.patient_id})
        eid=event_id or str(uuid.uuid4())
        namespace=f"{self.system_id}|{self.patient_id}|{self.account_key}|{self.role}"
        with self._db() as c:
            existing=c.execute("SELECT system_id,patient_id,account_key,role FROM queue WHERE id=?",(eid,)).fetchone()
            if existing and any(existing) and tuple(existing)!=(self.system_id,self.patient_id,self.account_key,self.role):raise ValueError("chatbot_scope_mismatch")
            c.execute("INSERT OR IGNORE INTO queue VALUES(?,?,?,?,0,?,?,?,?,?)",(eid,type,json.dumps(payload,ensure_ascii=False),_now(),namespace,self.system_id,self.patient_id,self.account_key,self.role))
        return eid
    def pending(self,limit=100):
        with self._db() as c: rows=c.execute("SELECT id,type,payload,created,attempts FROM queue WHERE system_id=? AND account_key=? AND role=? AND (patient_id=? OR patient_id IS NULL) ORDER BY created LIMIT ?",(self.system_id,self.account_key,self.role,self.patient_id,limit)).fetchall()
        return [{"id":r[0],"type":r[1],"payload":json.loads(r[2]),"created_at":r[3],"attempts":r[4]} for r in rows]
    def ack(self,ids):
        with self._db() as c: c.executemany("DELETE FROM queue WHERE id=?",[(i,) for i in ids])
    def bump(self,ids):
        with self._db() as c: c.executemany("UPDATE queue SET attempts=attempts+1 WHERE id=?",[(i,) for i in ids])
    def __len__(self):
        with self._db() as c: return c.execute("SELECT COUNT(*) FROM queue WHERE system_id=? AND account_key=? AND role=? AND (patient_id=? OR patient_id IS NULL)",(self.system_id,self.account_key,self.role,self.patient_id)).fetchone()[0]

class CloudClient:
    def __init__(self,base_url:str,token:str="",timeout:float=1.2,opener:Callable=urllib.request.urlopen,system_id:str=SYSTEM_ID,component_id:str=PI_COMPONENT_ID):
        self.base=base_url.rstrip("/"); self.token=token; self.system_id=system_id; self.component_id=component_id; self.timeout=min(float(timeout),3.0); self.opener=opener
    def request(self,method,path,payload=None):
        req=urllib.request.Request(self.base+path,method=method,data=json.dumps(payload).encode() if payload is not None else None,
            headers={"Content-Type":"application/json","Authorization":"Bearer "+self.token,**identity_headers(self.component_id),"X-System-ID":self.system_id,"X-Device-ID":self.system_id})
        with self.opener(req,timeout=self.timeout) as r: return json.loads(r.read().decode())
    def ai_reply(self,message,context): return self.request("POST","/api/ai/reply",{"message":message,"context":context})
    def sync(self,patient_id,events): return self.request("POST","/api/sync/events",{"system_id":self.system_id,"device_id":self.system_id,"component_id":self.component_id,"patient_id":patient_id,"events":events})
    def essential(self,patient_id): return self.request("GET",f"/api/patients/{patient_id}/essential")

class HybridNova:
    def __init__(self,cache:EssentialCache,queue:OfflineQueue,cloud:CloudClient|None=None,online:Callable[[],bool]|None=None,dashboard_language:str='en'):
        self.language_state=LanguageState(dashboard_language)
        self.cache,self.queue,self.cloud=cache,queue,cloud; self.queue.bind_patient(self.cache.patient_id or self.cache.load().get("patient_id")); self.online=online or (lambda: True)
        self.status="Synced"; self.mode="On-device AI"; self._lock=threading.Lock(); self._wake=threading.Event(); self._stop=False
    def set_dashboard_language(self,language): return self.language_state.set_dashboard_language(language)
    def context(self,extra=None):
        c=self.cache.load(); ctx={"essential":c,"recent_context":c.get("recent_context",[]),
            "medicine_due":[m for m in c.get("medications",[]) if m.get("due")],
            "identity":"NOVA","tone":"warm professional woman companion"}
        if extra: ctx.update(extra)
        return ctx
    def reply(self,message:str,extra_context=None)->dict[str,Any]:
        language=self.language_state.resolve(message,extra_context or {}); lang_state=self.language_state.as_dict(); ctx=self.context({**(extra_context or {}),**lang_state}); safety=(extra_context or {}).get("safety",{})
        local_first=is_critical_message(message) or is_guarded_request(message) or str(safety.get("severity","")) in {"critical","high"}
        reply=None; source="on_device"
        if not local_first and self.cloud and self.online():
            try:
                data=self.cloud.ai_reply(message,{"identity":"NOVA","tone":"warm professional woman companion",**lang_state}); reply=str(data.get("reply","")).strip(); source="cloud"
                if not reply or not language_matches(reply,language): raise ValueError("cloud language mismatch")
            except Exception: reply=None
        if not reply: reply=local_reply(message,ctx); source="on_device" if not local_first else "local_safety"
        self.mode="Cloud AI" if source=="cloud" else "On-device AI"
        essential=self.cache.load(); essential["voice"]={**(essential.get("voice") or {"profile_id":"nova_woman_v1","whisper":"local","piper":"local"}),"language":language,"tts_language":language,"dashboard_language":lang_state["dashboard_language"],"explicit_language":lang_state["explicit_language"]}; self.cache.save(essential)
        self.cache.append_context("user",message); self.cache.append_context("nova",reply)
        eid=self.queue.enqueue("chat",{"message":message,"reply":reply,"source":source,"system_id":self.cache.system_id,"patient_id":ctx["essential"].get("patient_id"),**lang_state})
        if self.online(): self.sync_now()
        else: self.status="On-device AI"
        return {"reply":reply,"source":source,"mode":self.mode,"status":self.status,"event_id":eid,"identity":"NOVA",**lang_state}
    def queue_event(self,type,payload,event_id=None):
        eid=self.queue.enqueue(type,payload,event_id)
        if self.online(): self.sync_now()
        return eid
    def sync_now(self)->dict[str,Any]:
        if not self.cloud or not self.online(): self.status="On-device AI"; return {"status":self.status,"pending":len(self.queue)}
        with self._lock:
            self.status="Syncing"; pid=self.cache.load().get("patient_id",""); self.queue.bind_patient(pid); events=self.queue.pending()
            try:
                result=self.cloud.sync(pid,events) if events else {"accepted":[]}
                accepted=result.get("accepted",[]); self.queue.ack(accepted)
                if result.get("essential"): self.cache.save(result["essential"])
                elif pid:
                    try: self.cache.save(self.cloud.essential(pid))
                    except Exception: pass
                self.status="Synced" if len(self.queue)==0 else "Syncing"; self.mode="Cloud AI"
                return {"status":self.status,"accepted":accepted,"pending":len(self.queue)}
            except Exception:
                self.queue.bump([e["id"] for e in events]); self.status="On-device AI"; self.mode="On-device AI"
                return {"status":self.status,"pending":len(self.queue)}
    def notify_online(self): self._wake.set(); return self.sync_now()
    def watch_reconnect(self,interval=2.0):
        while not self._stop:
            if len(self.queue) and self.online(): self.sync_now()
            self._wake.wait(interval); self._wake.clear()
    def stop(self): self._stop=True; self._wake.set()
