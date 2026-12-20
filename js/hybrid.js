(function(root,factory){var api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.NovaHybrid=api;if(typeof window!=='undefined'&&window.document)api.initBrowser();})(typeof self!=='undefined'?self:this,function(){
'use strict';
var FIELDS=['device_id','assignment_version','patient_id','profile','verified_prescription','medications','doctor','caregiver','relative','allergies','reminders','recent_context','emergency','voice','version','updated_at'];
function essentialOnly(d){d=d||{};var o={};FIELDS.forEach(function(k){if(k in d)o[k]=d[k]});o.recent_context=(o.recent_context||[]).slice(-20);o.voice=o.voice||{profile_id:'nova_woman_v1',whisper:'local',piper:'local'};return o}
function mergeEssential(oldData,newData){var o=essentialOnly(oldData),n=essentialOnly(newData),orx=o.verified_prescription||{},nrx=n.verified_prescription||{};
 if(orx.status==='verified'&&(nrx.status!=='verified'||(+nrx.version||0)<(+orx.version||0))){n.verified_prescription=orx;n.medications=o.medications}
 if(!(n.recent_context&&n.recent_context.length)&&o.recent_context)n.recent_context=o.recent_context;return n}
function uid(){return (typeof crypto!=='undefined'&&crypto.randomUUID)?crypto.randomUUID():'evt-'+Date.now()+'-'+Math.random().toString(36).slice(2,10)}
function create(opts){opts=opts||{};var storage=opts.storage||(typeof localStorage!=='undefined'?localStorage:null);
 var fetchFn=opts.fetch||(typeof fetch!=='undefined'?fetch.bind(window):null);
 var isOnline=opts.isOnline||function(){return typeof navigator==='undefined'||navigator.onLine!==false};
 var timeout=opts.timeout||1200, status='Synced', mode='On-device AI', listeners=[];
 function read(k,f){try{var v=storage&&storage.getItem(k);return v?JSON.parse(v):f}catch(e){return f}}
 function write(k,v){try{if(storage)storage.setItem(k,JSON.stringify(v))}catch(e){}}
 function cacheKey(pid,deviceId){return 'novaEssential.'+(deviceId||'WC-2027.1.20-001')+'.'+pid} function queue(){return read('novaOfflineQueue.v1',[])} function saveQueue(q){write('novaOfflineQueue.v1',q)}
 function setStatus(s,m){status=s;if(m)mode=m;listeners.forEach(function(f){f({status:status,mode:mode,pending:queue().length})});if(opts.onStatus)opts.onStatus(status,mode,queue().length)}
 function saveEssential(pid,data){data=data||{};if(data.patient_id&&data.patient_id!==pid)throw new Error('patient_mismatch');var deviceId=data.device_id||'WC-2027.1.20-001';var old=read(cacheKey(pid,deviceId),{});if(old.device_id&&old.device_id!==deviceId)old={};var merged=mergeEssential(old,data);merged.patient_id=pid;merged.device_id=deviceId;merged.updated_at=Date.now();write(cacheKey(pid,deviceId),merged);return merged}
 function loadEssential(pid,deviceId){var d=read(cacheKey(pid,deviceId),{});return (!d.patient_id||d.patient_id===pid)&&(!d.device_id||d.device_id===(deviceId||'WC-2027.1.20-001'))?d:{}}
 function enqueue(type,payload,id){var q=queue(),eid=id||uid();if(!q.some(function(e){return e.id===eid}))q.push({id:eid,type:type,payload:payload,created_at:Date.now(),attempts:0});saveQueue(q);return eid}
 function backend(){return (opts.backendUrl?opts.backendUrl():'').replace(/\/$/,'')} function token(){return opts.token?opts.token():''}
 function timedFetch(url,init){if(typeof AbortController==='undefined')return fetchFn(url,init);var c=new AbortController();init.signal=c.signal;var t=setTimeout(function(){c.abort()},timeout);return fetchFn(url,init).finally(function(){clearTimeout(t)})}
 async function syncNow(pid,binding){binding=binding||{};if(!backend()||!fetchFn||!isOnline()){setStatus('On-device AI','On-device AI');return{status:status,pending:queue().length}}
  setStatus('Syncing',mode);var events=queue();
  try{var r=await timedFetch(backend()+'/api/sync/events',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},body:JSON.stringify({device_id:binding.device_id||'WC-2027.1.20-001',assignment_version:binding.assignment_version,patient_id:pid,events:events})});
   if(!r.ok)throw new Error('sync '+r.status);var d=await r.json(),accepted=d.accepted||[];
   saveQueue(queue().filter(function(e){return accepted.indexOf(e.id)<0}));
   if(d.essential){if(d.essential.patient_id&&d.essential.patient_id!==pid)throw new Error('patient_mismatch');saveEssential(pid,d.essential)}
   setStatus(queue().length?'Syncing':'Synced','Cloud AI');return{status:status,accepted:accepted,pending:queue().length}}
  catch(e){var q=queue();q.forEach(function(x){x.attempts=(x.attempts||0)+1});saveQueue(q);setStatus('On-device AI','On-device AI');return{status:status,pending:q.length,error:String(e&&e.message||e)}}}
 async function reply(message,ctx,localReply){ctx=ctx||{};var pid=ctx.patient_id||'PT-2026-001',deviceId=ctx.device_id||'WC-2027.1.20-001',essential=loadEssential(pid,deviceId);
  if(ctx.essential)essential=saveEssential(pid,ctx.essential);
  var guarded=/chest pain|ambulance|emergency|increase dose|double dose|diagnose|turn left|turn right|speed up/i.test(message);
  var text=null,source='on_device';
  if(!guarded&&backend()&&fetchFn&&isOnline()){try{var r=await timedFetch(backend()+'/api/ai/reply',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},body:JSON.stringify({message:message,context:{device_id:deviceId,patient_id:pid,assignment_version:ctx.assignment_version,essential:essential,recent_context:essential.recent_context||[],identity:'NOVA',tone:'warm professional woman companion'}})});
   if(!r.ok)throw new Error('cloud '+r.status);var d=await r.json();text=d.reply;source='cloud'}catch(e){text=null}}
  if(!text){text=localReply(message,essential);source=guarded?'local_safety':'on_device'}
  mode=source==='cloud'?'Cloud AI':'On-device AI';
  essential.device_id=deviceId;essential.assignment_version=ctx.assignment_version;essential.recent_context=((essential.recent_context||[]).concat([{role:'user',text:message,ts:Date.now()},{role:'nova',text:text,ts:Date.now()}])).slice(-20);saveEssential(pid,essential);
  var eid=enqueue('chat',{device_id:deviceId,assignment_version:ctx.assignment_version,patient_id:pid,message:message,reply:text,source:source});
  if(isOnline())syncNow(pid,{device_id:deviceId,assignment_version:ctx.assignment_version});else setStatus('On-device AI','On-device AI');
  return{text:text,source:source,mode:mode,status:status,event_id:eid}}
 return{essentialOnly:essentialOnly,mergeEssential:mergeEssential,saveEssential:saveEssential,loadEssential:loadEssential,enqueue:enqueue,queue:queue,syncNow:syncNow,reply:reply,
  onStatus:function(f){listeners.push(f)},getStatus:function(){return{status:status,mode:mode,pending:queue().length}},setStatus:setStatus}}
function initBrowser(){var el=function(id){return document.getElementById(id)};
 function paint(s,m,p){var n=el('hybridStatus');if(n)n.textContent=(s==='Synced'?'Synced':s==='Syncing'?'Syncing':m)+(p?' · '+p+' queued':'');var b=el('hybridMode');if(b)b.textContent=m}
 var h=create({backendUrl:function(){return el('backendUrl')?el('backendUrl').value:''},token:function(){return el('backendToken')?el('backendToken').value.trim():''},onStatus:paint});
 window.hybridNova=h;
 function pid(){var c=window.dashboardContext;return c?c.patientId:'PT-2026-001'}function binding(){var c=window.dashboardContext||{};return{device_id:c.deviceId,assignment_version:c.assignmentVersion}}
 function cacheProfile(){var p=window.dashboardContext&&window.dashboardContext.profile;if(!p)return;
  var c=window.dashboardContext;h.saveEssential(p.id,{device_id:c.deviceId,assignment_version:c.assignmentVersion,patient_id:p.id,profile:p,verified_prescription:Object.assign({status:'verified',version:1},p.prescription),medications:p.medications,doctor:p.doctor,caregiver:p.caregiver,relative:p.emergencyContact,allergies:p.allergies,reminders:p.medications,emergency:p.emergencyContact,voice:{profile_id:'nova_woman_v1',whisper:'local',piper:'local'}})}
 document.addEventListener('dashboard-context',cacheProfile);
 document.addEventListener('prescription-verified',function(e){h.enqueue('prescription_pending',Object.assign(binding(),{patient_id:pid(),upload_id:e.detail&&e.detail.upload_id,status:'verified'}));h.syncNow(pid(),binding())});
 document.addEventListener('simulation-state',function(e){h.enqueue('telemetry',Object.assign(binding(),{patient_id:pid(),decision:e.detail.decision,detail:e.detail.detail}));if(navigator.onLine)h.syncNow(pid(),binding())});
 window.addEventListener('online',function(){h.syncNow(pid(),binding())});
 window.addEventListener('offline',function(){h.setStatus('On-device AI','On-device AI')});
 document.addEventListener('DOMContentLoaded',function(){cacheProfile();paint(navigator.onLine?'Synced':'On-device AI',navigator.onLine?'Cloud AI':'On-device AI',h.queue().length);if(navigator.onLine)h.syncNow(pid(),binding())});
 // SSE/WebSocket reconnect also triggers instant sync when bridge opens.
 document.addEventListener('click',function(e){if(e.target&&e.target.id==='connectBridge')setTimeout(function(){h.syncNow(pid(),binding())},300)});
}
return{create:create,essentialOnly:essentialOnly,mergeEssential:mergeEssential,initBrowser:initBrowser};
});
