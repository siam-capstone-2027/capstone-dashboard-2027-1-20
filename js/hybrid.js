(function(root,factory){var api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.NovaHybrid=api;if(typeof window!=='undefined'&&window.document)api.initBrowser();})(typeof self!=='undefined'?self:this,function(){
'use strict';
var FIELDS=['namespace_id','scope','system_id','device_id','assignment_version','patient_id','profile','verified_prescription','medications','doctor','caregiver','relative','allergies','reminders','recent_context','emergency','voice','version','updated_at'];
function essentialOnly(d){d=d||{};var o={};FIELDS.forEach(function(k){if(k in d)o[k]=d[k]});o.recent_context=(o.recent_context||[]).slice(-20);o.voice=o.voice||{profile_id:'nova_woman_v1',whisper:'local',piper:'local'};return o}
function mergeEssential(oldData,newData){var o=essentialOnly(oldData),n=essentialOnly(newData),orx=o.verified_prescription||{},nrx=n.verified_prescription||{};
 if(orx.status==='verified'&&(nrx.status!=='verified'||(+nrx.version||0)<(+orx.version||0))){n.verified_prescription=orx;n.medications=o.medications}
 if(!(n.recent_context&&n.recent_context.length)&&o.recent_context)n.recent_context=o.recent_context;return n}
function explicitLanguage(raw){var text=' '+String(raw||'').toLowerCase().replace(/[?!.,;:'"()]/g,' ').replace(/\s+/g,' ').trim()+' ',found=[];
 function scan(lang,patterns){patterns.forEach(function(re){var m=re.exec(text);if(m)found.push({lang:lang,index:m.index})})}
 scan('en',[/\b(?:please\s+)?(?:speak|talk|reply|answer|respond|write|chat|communicate|use|switch|change)(?:\s+to\s+me|\s+with\s+me)?\s+(?:in\s+|to\s+)?english\b/,/\benglish\s+(?:e|te|in)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b/,/\b(?:ingreji|ingrejite|ingreji\s+te|english)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b/,/ইংরেজিতে\s+(?:কথা\s+)?(?:বলো|বলুন|উত্তর\s+দাও|উত্তর\s+দিন)/,/^\s*(?:please\s+)?(?:only\s+)?english(?:\s+please)?\s*$/]);
 scan('bn',[/\b(?:please\s+)?(?:speak|talk|reply|answer|respond|write|chat|communicate|use|switch|change)(?:\s+to\s+me|\s+with\s+me)?\s+(?:in\s+|to\s+)?(?:bangla|bengali)\b/,/\b(?:banglay|bangla\s+te|bangla\s+e|bengali\s+te|bengali\s+e)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b/,/\b(?:bangla|bengali)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b/,/বাংলা(?:য়|তে)\s+(?:কথা\s+)?(?:বলো|বলুন|উত্তর\s+দাও|উত্তর\s+দিন)/,/^\s*(?:please\s+)?(?:only\s+)?(?:bangla|bengali)(?:\s+please)?\s*$/]);
 if(!found.length)return null;found.sort(function(a,b){return b.index-a.index});return found[0].lang}
function languageMatches(text,lang){var bn=/[\u0980-\u09FF]/.test(String(text||''));return lang==='bn'?bn:!bn}
function uid(){return (typeof crypto!=='undefined'&&crypto.randomUUID)?crypto.randomUUID():'evt-'+Date.now()+'-'+Math.random().toString(36).slice(2,10)}
function create(opts){opts=opts||{};var storage=opts.storage||(typeof localStorage!=='undefined'?localStorage:null);
 var fetchFn=opts.fetch||(typeof fetch!=='undefined'?fetch.bind(window):null);
 var isOnline=opts.isOnline||function(){return typeof navigator==='undefined'||navigator.onLine!==false};
 var timeout=opts.timeout||1200, status='Synced', mode='On-device AI', listeners=[];
 var dashboardLanguage=opts.dashboardLanguage==='bn'?'bn':'en', explicitLang=null, replyLanguage=dashboardLanguage;
 function read(k,f){try{var v=storage&&storage.getItem(k);return v?JSON.parse(v):f}catch(e){return f}}
 function write(k,v){try{if(storage)storage.setItem(k,JSON.stringify(v))}catch(e){}}
 function identity(ctx){ctx=ctx||{};var a=opts.scopeIdentity?opts.scopeIdentity():{};return{account_id:ctx.account_id||a.account_id||a.id||'preview',role:ctx.role||a.role||'preview',system_id:ctx.system_id||ctx.device_id||a.system_id||a.device_id||'WC-2027.1.20-001',patient_id:ctx.patient_id||a.patient_id||''}}
 function namespace(ctx){var i=identity(ctx);return [i.system_id,i.patient_id,i.account_id,i.role].map(function(x){return encodeURIComponent(String(x))}).join('.')}
 function cacheKey(pid,deviceId,ctx){return 'novaEssential.v2.'+namespace(Object.assign({},ctx||{},{patient_id:pid,system_id:deviceId||(ctx&&ctx.system_id)}))}
 function queueKey(ctx){return 'novaOfflineQueue.v2.'+namespace(ctx||currentScope||{})}
 var currentScope=null;
 function queue(ctx){return read(queueKey(ctx),[])} function saveQueue(q,ctx){write(queueKey(ctx),q)}
 function setStatus(s,m){status=s;if(m)mode=m;listeners.forEach(function(f){f({status:status,mode:mode,pending:queue(currentScope).length})});if(opts.onStatus)opts.onStatus(status,mode,queue(currentScope).length)}
 function saveEssential(pid,data,ctx){data=data||{};ctx=Object.assign({},ctx||{},{patient_id:pid,system_id:(ctx&&ctx.system_id)||data.system_id||data.device_id});currentScope=ctx;if(data.patient_id&&data.patient_id!==pid)throw new Error('patient_mismatch');var deviceId=data.system_id||data.device_id||ctx.system_id||'WC-2027.1.20-001';if(ctx.system_id&&deviceId!==ctx.system_id)throw new Error('system_mismatch');var old=read(cacheKey(pid,deviceId,ctx),{});if(old.patient_id&&old.patient_id!==pid)old={};var merged=mergeEssential(old,data);merged.patient_id=pid;merged.system_id=deviceId;merged.device_id=deviceId;merged.scope={system_id:deviceId,patient_id:pid,account_id:identity(ctx).account_id,role:identity(ctx).role,namespace_id:data.namespace_id||merged.namespace_id};merged.updated_at=Date.now();write(cacheKey(pid,deviceId,ctx),merged);return merged}
 function loadEssential(pid,deviceId,ctx){ctx=Object.assign({},ctx||{},{patient_id:pid,system_id:deviceId||(ctx&&ctx.system_id)});var d=read(cacheKey(pid,deviceId,ctx),{});return d.patient_id===pid&&(!d.system_id||d.system_id===(deviceId||ctx.system_id||identity(ctx).system_id))?d:{}}
 function enqueue(type,payload,id,ctx){payload=payload||{};ctx=Object.assign({},ctx||currentScope||{},{patient_id:payload.patient_id||(ctx&&ctx.patient_id)||(currentScope&&currentScope.patient_id),system_id:payload.system_id||payload.device_id||(ctx&&ctx.system_id)||(currentScope&&currentScope.system_id)});currentScope=ctx;var q=queue(ctx),eid=id||uid();if(type==='telemetry')q=q.filter(function(e){return e.type!=='telemetry'});if(!q.some(function(e){return e.id===eid}))q.push({id:eid,type:type,payload:Object.assign({},payload,{system_id:ctx.system_id,patient_id:ctx.patient_id}),created_at:Date.now(),attempts:0});while(q.length>200){var ti=q.findIndex(function(e){return e.type==='telemetry'});q.splice(ti>-1?ti:0,1)}saveQueue(q,ctx);return eid}
 function setDashboardLanguage(lang){dashboardLanguage=lang==='bn'?'bn':'en';explicitLang=null;replyLanguage=dashboardLanguage;return dashboardLanguage}
 function resolveLanguage(message,ctx){ctx=ctx||{};var dash=ctx.dashboard_language||ctx.dashboardLanguage;
  if(dash&&(dash==='bn'?'bn':'en')!==dashboardLanguage)setDashboardLanguage(dash);
  if(ctx.language_resolved&&(ctx.reply_language==='bn'||ctx.reply_language==='en')){replyLanguage=ctx.reply_language;explicitLang=(ctx.explicit_language==='bn'||ctx.explicit_language==='en')?ctx.explicit_language:null;return replyLanguage}
  var requested=explicitLanguage(message);if(requested)explicitLang=requested;replyLanguage=explicitLang||dashboardLanguage;return replyLanguage}
 function languageState(){return{dashboard_language:dashboardLanguage,explicit_language:explicitLang,reply_language:replyLanguage,language:replyLanguage,voice_language:replyLanguage,tts_language:replyLanguage}}
 function backend(){return (opts.backendUrl?opts.backendUrl():'').replace(/\/$/,'')} function token(){return opts.token?opts.token():''}
 function timedFetch(url,init){if(typeof AbortController==='undefined')return fetchFn(url,init);var c=new AbortController();init.signal=c.signal;var t=setTimeout(function(){c.abort()},timeout);return fetchFn(url,init).finally(function(){clearTimeout(t)})}
 async function syncNow(pid,binding){binding=Object.assign({},binding||{},{patient_id:pid,system_id:(binding&&binding.system_id)||(binding&&binding.device_id)});currentScope=binding;if(!backend()||!fetchFn||!isOnline()){setStatus('On-device AI','On-device AI');return{status:status,pending:queue(binding).length}}
  setStatus('Syncing',mode);var events=queue(binding);
  try{var r=await timedFetch(backend()+'/api/sync/events',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},body:JSON.stringify({system_id:binding.system_id,device_id:binding.system_id,assignment_version:binding.assignment_version,selected_patient_id:identity(binding).role==='doctor'?pid:undefined,patient_id:pid,events:events})});
   if(!r.ok)throw new Error('sync '+r.status);var d=await r.json(),accepted=d.accepted||[];
   saveQueue(queue(binding).filter(function(e){return accepted.indexOf(e.id)<0}),binding);
   if(d.essential){if(d.essential.patient_id&&d.essential.patient_id!==pid)throw new Error('patient_mismatch');saveEssential(pid,d.essential,binding)}
   setStatus(queue(binding).length?'Syncing':'Synced','Cloud AI');return{status:status,accepted:accepted,pending:queue(binding).length}}
  catch(e){var q=queue(binding);q.forEach(function(x){x.attempts=(x.attempts||0)+1});saveQueue(q,binding);setStatus('On-device AI','On-device AI');return{status:status,pending:q.length,error:String(e&&e.message||e)}}}
 async function reply(message,ctx,localReply){ctx=ctx||{};var effectiveLanguage=resolveLanguage(message,ctx);var langState=languageState();var pid=ctx.patient_id||'PT-2026-001',deviceId=ctx.system_id||ctx.device_id||'WC-2027.1.20-001';ctx=Object.assign({},ctx,{patient_id:pid,system_id:deviceId});currentScope=ctx;var essential=loadEssential(pid,deviceId,ctx);
  if(ctx.essential)essential=saveEssential(pid,ctx.essential,ctx);
  var guarded=/chest pain|ambulance|emergency|increase dose|double dose|diagnose|turn left|turn right|speed up/i.test(message);
  var text=null,source='on_device';
  if(!guarded&&backend()&&fetchFn&&isOnline()){try{var r=await timedFetch(backend()+'/api/ai/reply',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},body:JSON.stringify({message:message,selected_patient_id:identity(ctx).role==='doctor'?pid:undefined,dashboard_language:langState.dashboard_language,explicit_language:langState.explicit_language,reply_language:effectiveLanguage,voice_language:effectiveLanguage,tts_language:effectiveLanguage,context:{selected_patient_id:identity(ctx).role==='doctor'?pid:undefined,identity:'NOVA',tone:'warm professional woman companion',dashboard_language:langState.dashboard_language,explicit_language:langState.explicit_language,reply_language:effectiveLanguage,voice_language:effectiveLanguage,tts_language:effectiveLanguage}})});
   if(!r.ok)throw new Error('cloud '+r.status);var d=await r.json();if(!d.reply||!languageMatches(d.reply,effectiveLanguage))throw new Error('cloud language mismatch');text=d.reply;source='cloud'}catch(e){text=null}}
  if(!text){text=localReply(message,essential);source=guarded?'local_safety':'on_device'}
  mode=source==='cloud'?'Cloud AI':'On-device AI';
  essential.system_id=deviceId;essential.device_id=deviceId;essential.assignment_version=ctx.assignment_version;essential.voice=Object.assign({},essential.voice||{profile_id:'nova_woman_v1',whisper:'local',piper:'local'},{language:effectiveLanguage,tts_language:effectiveLanguage,dashboard_language:langState.dashboard_language,explicit_language:langState.explicit_language});essential.recent_context=((essential.recent_context||[]).concat([{role:'user',text:message,ts:Date.now()},{role:'nova',text:text,ts:Date.now(),language:effectiveLanguage}])).slice(-20);saveEssential(pid,essential,ctx);
  var eid=enqueue('chat',{system_id:deviceId,device_id:deviceId,assignment_version:ctx.assignment_version,patient_id:pid,message:message,reply:text,source:source,dashboard_language:langState.dashboard_language,explicit_language:langState.explicit_language,reply_language:effectiveLanguage,language:effectiveLanguage,voice_language:effectiveLanguage,tts_language:effectiveLanguage},null,ctx);
  if(isOnline())syncNow(pid,Object.assign({},ctx,{system_id:deviceId,device_id:deviceId,assignment_version:ctx.assignment_version}));else setStatus('On-device AI','On-device AI');
  return{text:text,source:source,mode:mode,status:status,event_id:eid,language:effectiveLanguage,reply_language:effectiveLanguage,dashboard_language:langState.dashboard_language,explicit_language:langState.explicit_language,voice_language:effectiveLanguage,tts_language:effectiveLanguage}}
 return{essentialOnly:essentialOnly,mergeEssential:mergeEssential,saveEssential:saveEssential,loadEssential:loadEssential,enqueue:enqueue,queue:queue,syncNow:syncNow,reply:reply,
  onStatus:function(f){listeners.push(f)},getStatus:function(){return{status:status,mode:mode,pending:queue(currentScope).length}},namespace:namespace,setStatus:setStatus,setDashboardLanguage:setDashboardLanguage,resolveLanguage:resolveLanguage,languageState:languageState}}
function initBrowser(){var el=function(id){return document.getElementById(id)};
 function paint(s,m,p){var n=el('hybridStatus');if(n)n.textContent=(s==='Synced'?'Synced':s==='Syncing'?'Syncing':'Offline-ready')+(p?' · '+p+' queued':'');var b=el('hybridMode');if(b)b.textContent=m}
 var h=create({dashboardLanguage:(window.dashboardContext&&window.dashboardContext.lang)||localStorage.getItem('dashLang')||'en',backendUrl:function(){return window.NovaConfig?window.NovaConfig.get().backendUrl:(el('backendUrl')?el('backendUrl').value:'')},token:function(){return window.novaAuth?window.novaAuth.token():(el('backendToken')?el('backendToken').value.trim():'')},scopeIdentity:function(){var a=window.novaAuth&&window.novaAuth.account();return a?{account_id:a.id,role:a.role,system_id:a.system_id||a.device_id,patient_id:a.patient_id}:{account_id:'preview',role:(window.dashboardContext||{}).role||'preview'}},onStatus:paint});
 window.hybridNova=h;
 function pid(){var c=window.dashboardContext;return c?c.patientId:'PT-2026-001'}function binding(){var c=window.dashboardContext||{},a=window.novaAuth&&window.novaAuth.account();return{system_id:c.deviceId,device_id:c.deviceId,assignment_version:c.assignmentVersion,account_id:a?a.id:'preview',role:a?a.role:c.role,patient_id:pid()}}
 function cacheProfile(){var p=window.dashboardContext&&window.dashboardContext.profile;if(!p)return;
  var c=window.dashboardContext;h.saveEssential(p.id,{system_id:c.deviceId,device_id:c.deviceId,assignment_version:c.assignmentVersion,patient_id:p.id,profile:p,verified_prescription:Object.assign({status:'verified',version:1},p.prescription),medications:p.medications,doctor:p.doctor,caregiver:p.caregiver,relative:p.emergencyContact,allergies:p.allergies,reminders:p.medications,emergency:p.emergencyContact,voice:{profile_id:'nova_woman_v1',whisper:'local',piper:'local'}},binding())}
 var lastDiscoveryRetry=Date.now();
 function maybeSync(){
  if(!navigator.onLine){h.setStatus('On-device AI','On-device AI');return}
  var discovery=window.NovaConfig&&window.NovaConfig.discovery();
  if(discovery&&(discovery.status==='fallback'||discovery.status==='checking'||discovery.status==='not-started')){
   h.setStatus('On-device AI','On-device AI');
   if(discovery.status==='fallback'&&Date.now()-lastDiscoveryRetry>30000&&window.NovaConfig.discover){
    lastDiscoveryRetry=Date.now();
    window.NovaConfig.discover().then(function(){if(window.NovaConfig.discovery().backendReachable)h.syncNow(pid(),binding())});
   }
   return;
  }
  h.syncNow(pid(),binding());
 }
 document.addEventListener('dashboard-context',function(e){if(e.detail&&e.detail.lang&&(e.detail.lang==='bn'?'bn':'en')!==h.languageState().dashboard_language)h.setDashboardLanguage(e.detail.lang);cacheProfile()});document.addEventListener('nova-language',function(e){h.setDashboardLanguage(e.detail&&e.detail.lang)});
 document.addEventListener('prescription-verified',function(e){h.enqueue('prescription_pending',Object.assign(binding(),{patient_id:pid(),upload_id:e.detail&&e.detail.upload_id,status:'verified'}),null,binding());maybeSync()});
 document.addEventListener('simulation-state',function(e){h.enqueue('telemetry',Object.assign(binding(),{patient_id:pid(),decision:e.detail.decision,detail:e.detail.detail}),null,binding());maybeSync()});
 window.addEventListener('online',function(){lastDiscoveryRetry=0;maybeSync()});
 window.addEventListener('offline',function(){h.setStatus('On-device AI','On-device AI')});
 document.addEventListener('DOMContentLoaded',function(){cacheProfile();paint('On-device AI','On-device AI',h.queue(binding()).length);if(window.NovaConfig&&window.NovaConfig.ready)window.NovaConfig.ready.then(maybeSync);else maybeSync()});
 // SSE/WebSocket reconnect also triggers instant sync when bridge opens.
 document.addEventListener('click',function(e){if(e.target&&e.target.id==='connectBridge')setTimeout(maybeSync,300)});
}
return{create:create,essentialOnly:essentialOnly,mergeEssential:mergeEssential,initBrowser:initBrowser,explicitLanguage:explicitLanguage};
});
