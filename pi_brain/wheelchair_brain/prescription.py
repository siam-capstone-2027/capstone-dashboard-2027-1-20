"""Pi prescription bridge. Verified prescriptions only; no dose invention."""
import json, os, time, urllib.request
from .identity import PI_COMPONENT_ID,SYSTEM_ID,identity_headers
class PrescriptionClient:
    def __init__(self,base=None,token=None,system_id=None,component_id=None):self.base=(base or os.getenv('NOVA_BACKEND','http://nova-pi.local:8000')).rstrip('/');self.token=token or os.getenv('NOVA_TOKEN','');self.system_id=system_id or os.getenv('SYSTEM_ID',SYSTEM_ID);self.component_id=component_id or os.getenv('COMPONENT_ID',PI_COMPONENT_ID);self.cache={}
    def upload_pdf(self,patient_id,path):
        data=open(path,'rb').read();req=urllib.request.Request(f'{self.base}/api/patients/{patient_id}/prescriptions/parse',data=data,headers={'Authorization':'Bearer '+self.token,'Content-Type':'application/pdf',**identity_headers(self.component_id),'X-System-ID':self.system_id,'X-Device-ID':self.system_id},method='POST')
        with urllib.request.urlopen(req,timeout=10) as r:return json.load(r)
    def confirm(self,upload_id,acknowledge=False):
        body=json.dumps({'decision':'confirm','acknowledge_warnings':acknowledge,'system_id':self.system_id,'device_id':self.system_id,'component_id':self.component_id}).encode();req=urllib.request.Request(f'{self.base}/api/prescription-uploads/{upload_id}/confirm',data=body,headers={'Authorization':'Bearer '+self.token,'Content-Type':'application/json'},method='POST')
        with urllib.request.urlopen(req,timeout=10) as r:return json.load(r)
    def stream_events(self,patient_id,retries=5):
        delay=1
        for _ in range(retries):
            try:
                req=urllib.request.Request(f'{self.base}/api/telemetry/stream?patient_id={patient_id}',headers={'Authorization':'Bearer '+self.token,'Accept':'text/event-stream'})
                with urllib.request.urlopen(req,timeout=30) as r:
                    for line in r:
                        if line.startswith(b'data:'):yield json.loads(line[5:])
                delay=1
            except Exception:
                time.sleep(delay);delay=min(delay*2,15)
