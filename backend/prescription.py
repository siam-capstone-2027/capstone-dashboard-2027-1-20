"""Local prescription PDF extraction and safe parsing. No medication invention."""
import hashlib, re, zlib
MEDS=['Amlodipine','Losartan','Metformin','Gliclazide','Atorvastatin','Bisoprolol','Furosemide','Spironolactone','Salbutamol','Budesonide','Omeprazole','Pantoprazole','Paracetamol','Aspirin','Clopidogrel','Levothyroxine','Calcium and Vitamin D','Vitamin D','Iron','Insulin glargine']
ALLERGY_RULES={'penicillin':['amoxicillin','ampicillin','penicillin'],'sulfa':['gliclazide','sulfamethoxazole'],'asthma':['bisoprolol'],'copd':['bisoprolol']}
def extract_pdf_text(data):
    if not data.startswith(b'%PDF'): raise ValueError('not_pdf')
    texts=[]
    for m in re.finditer(rb'stream\r?\n(.*?)\r?\nendstream',data,re.S):
        raw=m.group(1)
        try: raw=zlib.decompress(raw)
        except Exception: pass
        s=raw.decode('latin1','ignore')
        for x in re.findall(r'\((?:\\.|[^\\)])*\)\s*Tj',s): texts.append(bytes(x[1:x.rfind(')')],'latin1').decode('unicode_escape','ignore'))
        for arr in re.findall(r'\[(.*?)\]\s*TJ',s,re.S):
            texts.append(''.join(bytes(x[1:-1],'latin1').decode('unicode_escape','ignore') for x in re.findall(r'\((?:\\.|[^\\)])*\)',arr)))
        texts.append('\n')
    text='\n'.join(texts)
    text=re.sub(r'[ \t]+',' ',text).strip()
    return text
def field(text,names):
    for n in names:
        m=re.search(r'(?im)^\s*'+n+r'\s*[:\-]\s*(.+)$',text)
        if m:return m.group(1).strip()
    return ''
def parse_prescription(text,patient=None):
    lines=[x.strip(' •-') for x in text.splitlines() if x.strip()]
    meds=[];seen=set()
    for line in lines:
        for name in MEDS:
            if name.lower() not in line.lower() or name.lower() in seen:continue
            strength=(re.search(r'(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?))',line,re.I) or [None,''])[1]
            dose=(re.search(r'\b(1|2|one|two)\s*(tablet|tab|capsule|cap|puff|ml|unit)',line,re.I) or [None,''])[0]
            freq=''
            for pat,label in [(r'\b(once daily|1 time daily|od)\b','once daily'),(r'\b(twice daily|2 times daily|bd)\b','twice daily'),(r'\b(three times daily|tds)\b','three times daily'),(r'\b(at night|before sleep|hs)\b','at night'),(r'\b(1\+0\+1)\b','morning and night'),(r'\b(1\+1\+1)\b','morning noon and night'),(r'\b(0\+0\+1)\b','at night')]:
                if re.search(pat,line,re.I):freq=label;break
            times=re.findall(r'\b([01]?\d|2[0-3]):([0-5]\d)\b',line)
            timing=', '.join(f'{int(h):02d}:{m}' for h,m in times)
            if not timing:
                timing={'once daily':'08:00','twice daily':'08:00, 20:00','three times daily':'08:00, 14:00, 20:00','at night':'21:00','morning and night':'08:00, 20:00','morning noon and night':'08:00, 14:00, 20:00'}.get(freq,'')
            duration=(re.search(r'\b(?:for|x)\s*(\d+\s*(?:days?|weeks?|months?))',line,re.I) or [None,''])[1]
            instr=''
            for key in ['before breakfast','after breakfast','before meal','after meal','with food','before sleep','after dinner','after lunch']:
                if key in line.lower():instr=key;break
            conf=.45+(.2 if strength else 0)+(.15 if freq or timing else 0)+(.1 if duration else 0)+(.1 if instr else 0)
            meds.append({'medicine':name,'strength':strength,'dose':dose,'frequency':freq,'timing':timing,'duration':duration,'instruction':instr,'confidence':round(min(conf,1),2),'source_line':line});seen.add(name.lower())
    result={'patient_name':field(text,['Patient','Patient Name','Name']),'doctor_name':field(text,['Doctor','Physician','Prescribed by']),'condition':field(text,['Diagnosis','Condition','Problem']),'date':field(text,['Date']),'medications':meds,'confidence':round(sum(m['confidence'] for m in meds)/len(meds),2) if meds else 0,'status':'pending_verification','warnings':[],'missing':[]}
    for k in ['patient_name','doctor_name','condition']:
        if not result[k]:result['missing'].append(k)
    if not meds:result['missing'].append('medications')
    if patient:
        if result['patient_name'] and patient.get('name','').lower() not in result['patient_name'].lower():result['warnings'].append('patient_name_mismatch')
        allergies=' '.join(patient.get('allergies',[])).lower();conditions=' '.join(patient.get('conditions',[])).lower()
        for trigger,bad in ALLERGY_RULES.items():
            if trigger in allergies or trigger in conditions:
                for m in meds:
                    if m['medicine'].lower() in bad:result['warnings'].append('possible_allergy_or_condition_conflict:'+m['medicine'])
    result['sha256']=hashlib.sha256(text.encode()).hexdigest()
    return result
def compare_live(parsed,vitals):
    hr=vitals.get('hr',0);spo2=vitals.get('spo2',100);temp=vitals.get('temp',36.5);notes=[];level='normal'
    if spo2<90 or hr>130 or hr<45 or temp>=39.5:level='critical';notes.append('Critical screening value. Contact doctor or emergency service now. Do not change medicine dose.')
    elif spo2<94 or hr>110 or hr<55 or temp>=38 or temp<35:level='attention';notes.append('Screening value needs attention. Recheck reading and inform doctor or caregiver. Follow verified prescription only.')
    else:notes.append('Current screening values are within dashboard screening range. Continue verified prescription routine.')
    if parsed.get('warnings'):level='attention' if level=='normal' else level;notes.append('Prescription warning needs doctor or caregiver verification before use.')
    return {'level':level,'suggestions':notes,'notifications':notes if level!='normal' else []}
