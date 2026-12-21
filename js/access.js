(function(){
'use strict';
var patients={
 farida:{label:'Farida Begum',id:'PT-2026-001',name:'Farida Begum',age:68,sex:'Female',bloodGroup:'B+',district:'Dhaka',hr:75,spo2:97,temp:36.5,battery:82,note:'Stable simulated profile',careNote:'Mobility support, daily medicine reminder and family update on request.',allergies:['Penicillin — confirm with doctor'],nextAppointment:'24 Dec 2026, 10:30 AM',doctor:{name:'Dr. Sharmin Akter',specialty:'Internal Medicine'},caregiver:{name:'Nusrat Jahan',relation:'Trained caregiver'},emergencyContact:{name:'Tanvir Hasan',relation:'Son'},conditions:['Hypertension','Osteoporosis risk'],prescription:{id:'SIM-RX-001',doctor:'Dr. Sharmin Akter',status:'Verified simulated doctor prescription',review:'20 Jan 2027'},medications:[{name:'Amlodipine 5 mg',time:'08:00',instruction:'1 tablet once daily after breakfast for 30 days'},{name:'Calcium and Vitamin D',time:'13:00',instruction:'1 tablet once daily with food for 30 days'}]},
 monir:{label:'Monir Hossain',id:'PT-2026-002',name:'Monir Hossain',age:59,sex:'Male',bloodGroup:'O+',district:'Chattogram',hr:88,spo2:94,temp:37.4,battery:64,note:'Watch simulated profile',careNote:'Watch breathing comfort, medicine on time and caregiver check twice daily.',allergies:['No known allergy recorded'],nextAppointment:'26 Dec 2026, 12:00 PM',doctor:{name:'Dr. Mahmudul Hasan',specialty:'Cardiology'},caregiver:{name:'Sohel Rana',relation:'Trained caregiver'},emergencyContact:{name:'Shahina Akter',relation:'Wife'},conditions:['Type 2 diabetes','High cholesterol'],prescription:{id:'SIM-RX-002',doctor:'Dr. Mahmudul Hasan',status:'Verified simulated doctor prescription',review:'20 Jan 2027'},medications:[{name:'Metformin 500 mg',time:'08:00',instruction:'1 tablet twice daily after breakfast and dinner for 30 days'},{name:'Atorvastatin 10 mg',time:'21:00',instruction:'1 tablet once daily before sleep for 30 days'}]},
 rokeya:{label:'Rokeya Sultana',id:'PT-2026-003',name:'Rokeya Sultana',age:74,sex:'Female',bloodGroup:'A+',district:'Khulna',hr:112,spo2:91,temp:38.4,battery:41,note:'Attention simulated profile',careNote:'Needs attention screening, recheck readings and inform doctor and family.',allergies:['Dust sensitivity recorded'],nextAppointment:'21 Dec 2026, 09:00 AM',doctor:{name:'Dr. Farhana Chowdhury',specialty:'Geriatric Medicine'},caregiver:{name:'Mst. Nasima Khatun',relation:'Trained caregiver'},emergencyContact:{name:'Farzana Ahmed',relation:'Daughter'},conditions:['Hypertension','Acid reflux'],prescription:{id:'SIM-RX-003',doctor:'Dr. Farhana Chowdhury',status:'Verified simulated doctor prescription',review:'20 Jan 2027'},medications:[{name:'Losartan 50 mg',time:'20:00',instruction:'1 tablet once daily after dinner for 30 days'},{name:'Omeprazole 20 mg',time:'07:30',instruction:'1 capsule once daily before breakfast for 14 days'}]}
};
var roles={
 admin:{label:'Admin View',desc:'Accounts, registry, assignment and all dashboard sections.',hide:[]},
 doctor:{label:'Doctor View',desc:'Full readings, alerts, care profile and controls.',hide:[]},
 patient:{label:'Patient View',desc:'Simple condition, medicine and companion support.',hide:['.simulation-panel','#projectPanel']},
 caregiver:{label:'Caregiver View',desc:'Medicine, alerts, movement and daily care actions.',hide:['#projectPanel']},
 relative:{label:'Family View',desc:'Plain condition summary, movement and emergency alerts only.',hide:['.simulation-panel','#projectPanel','#simulatorPanel']}
};
var I18N={
 en:{title:'Smart Wheelchair',subtitle:'Safe navigation · Remote biomedical monitoring · NOVA companion',heart:'Heart Rate',temp:'Temperature',battery:'Battery',access:'System Access',userType:'User type',patient:'Patient',source:'Data source',movement:'Movement',careProfile:'Patient Care Profile',doctor:'Doctor',medication:'Medication Schedule',medicineReminder:'Medicine Reminder',alerts:'Alerts',systemStatus:'System Status',companion:'NOVA — Companion AI Chat',send:'Send',live:'Live Connection',lost:'Connection Lost',dark:'Dark',light:'Light',simulated:'Simulated care data — screening only, not diagnosis.',screening:'Screening',simLevel:'Simulated level',liveSim:'Live Simulation',liveSimHelp:'Change simulation data here. Dashboard cards, status, alerts and companion readings update together.',vitalsSim:'Vitals Simulator',vitalsHelp:'Change values to review the response. Companion readings update with the same values.',normalPreset:'Normal preset',attentionPreset:'Needs attention preset',feverPreset:'Fever preset (39°C)',chartNote:'Heart rate, SpO2 and temperature history. Shaded bands are screening ranges only.',medicineNote:'Saved name and time only. No dose change.',projectInfo:'Project Information',chatHelp:'Chat in English, Bangla or Roman Bangla. Use a suggestion or type your own question.',previousChats:'Previous chats',newChat:'+ New chat',askPlaceholder:'Ask about condition, medicine, doctor or appointment…',connect:'Connect',disconnect:'Disconnect',bridgeHelp:'Live Connection appears only after a verified snapshot or telemetry packet. No verified packet means Connection Lost.',savedOnly:'Saved care information only'},
 bn:{title:'স্মার্ট হুইলচেয়ার',subtitle:'নিরাপদ চলাচল · দূর থেকে স্বাস্থ্য দেখা · নোভা সঙ্গী',heart:'হৃদস্পন্দন',temp:'তাপমাত্রা',battery:'ব্যাটারি',access:'কারা কী দেখতে পাবেন',userType:'ব্যবহারকারীর ধরন',patient:'রোগী',source:'তথ্য কোথা থেকে আসছে',movement:'চলাচল',careProfile:'রোগীর যত্নের তথ্য',doctor:'ডাক্তার',medication:'ওষুধ খাওয়ার সময়',medicineReminder:'ওষুধ খাওয়ার রিমাইন্ডার',alerts:'সতর্কতা',systemStatus:'সিস্টেমের অবস্থা',companion:'নোভার সঙ্গে কথা বলুন',send:'পাঠান',live:'লাইভ সংযোগ',lost:'সংযোগ বিচ্ছিন্ন',dark:'ডার্ক',light:'লাইট',simulated:'পরীক্ষামূলক তথ্য — শুধু প্রাথমিক অবস্থা দেখা যায়, রোগ নির্ণয় করা যায় না।',screening:'প্রাথমিক পরীক্ষা',simLevel:'পরীক্ষামূলক মান',liveSim:'পরীক্ষামূলক চালনা',liveSimHelp:'এখানে পরীক্ষামূলক মান বদলান। কার্ড, অবস্থা, সতর্কতা আর নোভার উত্তর একসঙ্গে বদলে যাবে।',vitalsSim:'শরীরের মান পরীক্ষা',vitalsHelp:'মান বদলে দেখুন কী হয়। নোভাও একই মান অনুযায়ী উত্তর দেবে।',normalPreset:'স্বাভাবিক অবস্থা',attentionPreset:'খেয়াল করা দরকার এমন অবস্থা',feverPreset:'জ্বর ৩৯°C',chartNote:'আগের হৃদস্পন্দন, রক্তে অক্সিজেন আর তাপমাত্রা। রঙ করা অংশ শুধু প্রাথমিকভাবে নিরাপদ সীমা বোঝায়।',medicineNote:'শুধু ওষুধের নাম আর সময় মনে করিয়ে দেওয়া হবে। ডোজ বদলানো হবে না।',projectInfo:'প্রকল্পের তথ্য',chatHelp:'বাংলা, ইংরেজি বা রোমান বাংলায় লিখুন। নিচের যেকোনো প্রশ্নে চাপ দিন, বা নিজের মতো করে লিখুন।',previousChats:'আগের চ্যাট',newChat:'+ নতুন চ্যাট',askPlaceholder:'শরীর, ওষুধ বা ডাক্তারের বিষয়ে লিখুন…',connect:'সংযোগ করুন',disconnect:'সংযোগ বিচ্ছিন্ন করুন',bridgeHelp:'হুইলচেয়ার থেকে যাচাই করা তথ্য এলেই লাইভ সংযোগ দেখাবে। তথ্য না এলে সংযোগ নেই দেখাবে।',savedOnly:'শুধু সংরক্ষিত যত্নের তথ্য'}
};
var savedAssignment=null;try{savedAssignment=JSON.parse(localStorage.getItem('dashWheelchairAssignment')||'null')}catch(e){}
var assignment=(savedAssignment&&patients[savedAssignment.patient_key]&&savedAssignment.device_id===window.SingleWheelchair.DEVICE_ID)?savedAssignment:window.SingleWheelchair.createAssignment('farida',patients.farida.id,'doctor',null);
localStorage.setItem('dashWheelchairAssignment',JSON.stringify(assignment));
var initialConfig=window.NovaConfig?window.NovaConfig.get():{systemId:assignment.device_id,sourceMode:'simulation',backendUrl:'http://nova-pi.local:8000',liveLinkUrl:'ws://nova-pi.local:8765'};
var ctx={role:null,patient:assignment.patient_key,patientId:assignment.patient_id,deviceId:assignment.device_id,assignment:assignment,assignmentVersion:assignment.version,bindingWarning:'',source:window.NovaConfig?window.NovaConfig.sourceLabel(initialConfig.sourceMode):'Browser simulation',connected:initialConfig.sourceMode==='simulation',motion:initialConfig.sourceMode==='simulation'?'Stationary':'Unknown — link offline',lastUpdate:new Date(),latencyMs:null,rttMs:null,lastSeq:null,stale:false,lang:((new URLSearchParams(location.search).get('lang')==='bn'||new URLSearchParams(location.search).get('lang')==='en')?new URLSearchParams(location.search).get('lang'):(localStorage.getItem('dashLang')==='bn'?'bn':'en')),theme:((new URLSearchParams(location.search).get('theme')==='dark'||new URLSearchParams(location.search).get('theme')==='light')?new URLSearchParams(location.search).get('theme'):(localStorage.getItem('dashTheme')==='dark'?'dark':'light')),config:initialConfig};
try{var q=new URLSearchParams(location.search);if(q.has('lang')||q.has('theme')){q.delete('lang');q.delete('theme');history.replaceState(null,'',location.pathname+(q.toString()?'?'+q.toString():'')+location.hash);}}catch(e){}
function profile(){return patients[ctx.patient];}
ctx.profile=profile();
window.dashboardContext=ctx;
function el(id){return document.getElementById(id)}
function t(k){return (I18N[ctx.lang]||I18N.en)[k]||k;}
function stamp(){ctx.lastUpdate=new Date();el('linkUpdated').textContent=(ctx.lang==='bn'?'শেষ আপডেট ':'Updated ')+ctx.lastUpdate.toLocaleTimeString();}
var lastThemeLang='';
function applyLangTheme(){
 document.documentElement.lang=ctx.lang==='bn'?'bn':'en';
 document.body.dataset.theme=ctx.theme;
 document.body.classList.add('theme-refresh');var refreshToken=(window.__themeRefreshToken=(window.__themeRefreshToken||0)+1);setTimeout(function(){if(window.__themeRefreshToken===refreshToken)document.body.classList.remove('theme-refresh')},650);
 document.querySelectorAll('[data-i18n]').forEach(function(n){n.textContent=t(n.dataset.i18n);});
 el('langToggle').textContent=ctx.lang==='bn'?'English':'বাংলা';
 el('themeToggle').textContent=ctx.theme==='dark'?t('light'):t('dark');
 var bn=ctx.lang==='bn';
 var sourceNames=bn?['ব্রাউজারে পরীক্ষামূলক চালনা','Proteus সংযোগ','আসল হুইলচেয়ার']:['Browser simulation','Proteus bridge','Real hardware'];
 if(el('sourceSelect'))Array.prototype.forEach.call(el('sourceSelect').options,function(o,i){o.textContent=sourceNames[i];});
 if(el('chatInput'))el('chatInput').placeholder=t('askPlaceholder');
 el('langToggle').setAttribute('aria-label',bn?'ড্যাশবোর্ডের ভাষা ইংরেজিতে বদলান':'Switch dashboard language to Bangla');
 el('themeToggle').setAttribute('aria-label',bn?'ডার্ক বা লাইট মোড বদলান':'Switch dark or light mode');
 el('themeToggle').setAttribute('aria-pressed',ctx.theme==='dark'?'true':'false');el('langToggle').setAttribute('aria-pressed',ctx.lang==='bn'?'true':'false');el('langToggle').classList.toggle('active',ctx.lang==='bn');el('themeToggle').classList.toggle('active',ctx.theme==='dark');
 document.title=t('title')+' · Group 2027.1.20';
 try{localStorage.setItem('dashLang',ctx.lang);localStorage.setItem('dashTheme',ctx.theme);}catch(e){}
 if(window.NovaI18n)window.NovaI18n.setLanguage(ctx.lang);
 var themeLang=ctx.theme+'/'+ctx.lang;if(themeLang!==lastThemeLang){lastThemeLang=themeLang;document.dispatchEvent(new CustomEvent('dashboard-theme',{detail:{theme:ctx.theme,lang:ctx.lang}}));}
}
function renderCare(){
 var p=profile();
 var bn=ctx.lang==='bn';
 el('carePatient').innerHTML='<strong>'+p.name+'</strong> · '+p.id+'<br>'+p.age+(bn?' বছর':' yrs')+' · '+p.sex+' · '+(bn?'রক্ত ':'Blood ')+p.bloodGroup+' · '+p.district+'<br><span class="muted">'+p.careNote+'</span><br><small>'+(bn?'অ্যালার্জি: ':'Allergy: ')+p.allergies.join(', ')+'</small><br><small>'+(bn?'পরিচর্যাকারী: ':'Caregiver: ')+p.caregiver.name+'</small>';
 el('careDoctor').innerHTML='<strong>'+p.doctor.name+'</strong><br>'+p.doctor.specialty+'<br><span class="muted">'+(bn?'পরের দেখা: ':'Next: ')+p.nextAppointment+'</span><br><small>'+(bn?'জরুরি যোগাযোগ: ':'Emergency: ')+p.emergencyContact.name+' ('+p.emergencyContact.relation+')</small>';
 el('careMeds').innerHTML='<small>'+p.prescription.id+' · '+p.prescription.status+'<br>Condition: '+p.conditions.join(', ')+' · Review '+p.prescription.review+'</small>'+p.medications.map(function(m){return '<div class="med-row"><strong>'+m.time+'</strong><span>'+m.name+'<small>'+m.instruction+'</small></span></div>';}).join('');
 el('medicineText').textContent=p.medications[0].name+' · '+p.medications[0].time;
 el('patientNote').textContent=p.note;
}
function render(){
 ctx.profile=profile();
 el('linkStatus').textContent=ctx.connected?t('live'):t('lost');
 el('linkStatus').className='link-status '+(ctx.connected?'live':'offline');
 el('linkSource').textContent=(ctx.lang==='bn'?({'Browser simulation':'ব্রাউজারে পরীক্ষামূলক চালনা','Proteus bridge':'Proteus সংযোগ','Real hardware':'আসল হুইলচেয়ার'}[ctx.source]||ctx.source):ctx.source)+(ctx.connected?(ctx.lang==='bn'?' সংযুক্ত':' connected'):(ctx.lang==='bn'?' সংযোগ নেই':' disconnected'));
 el('linkLatency').textContent=ctx.connected?((ctx.latencyMs!=null?'Delay '+ctx.latencyMs+' ms':'Delay —')+(ctx.rttMs!=null?' · RTT '+ctx.rttMs+' ms':'')+(ctx.lastSeq!=null?' · Seq '+ctx.lastSeq:'')):(ctx.stale?'Stale data — reconnecting':'Reconnecting automatically');
 el('motionStatus').textContent=ctx.lang==='bn'?({'Stationary':'স্থির','Moving forward':'সামনে চলছে','Turning left':'বামে ঘুরছে','Turning right':'ডানে ঘুরছে','Emergency stopped':'জরুরি অবস্থায় থেমেছে','Stopped — obstacle ahead':'থেমেছে — সামনে বাধা','Stopped — fall-like motion':'থেমেছে — পড়ে যাওয়ার মতো নড়াচড়া','Stopped — fallback active':'থেমেছে — বিকল্প নিরাপত্তা চালু','Unknown — link offline':'অজানা — সংযোগ নেই'}[ctx.motion]||ctx.motion):ctx.motion;
 el('assignedPatient').textContent=profile().label+' · '+profile().id;el('wheelchairBinding').textContent='Wheelchair '+ctx.deviceId+' · One active patient · Assignment v'+ctx.assignmentVersion;if(window.__assignmentSelectVersion!==ctx.assignmentVersion){window.__assignmentSelectVersion=ctx.assignmentVersion;el('assignmentPatient').value=ctx.patient;}el('roleSummary').textContent=ctx.role&&roles[ctx.role]?roles[ctx.role].label+' · '+profile().label+' — '+roles[ctx.role].desc+(ctx.bindingWarning?' · '+ctx.bindingWarning:''):'Sign in to see your role dashboard.';
 if(ctx.role)document.body.dataset.role=ctx.role;else delete document.body.dataset.role;
 renderCare();applyLangTheme();stamp();
 document.dispatchEvent(new CustomEvent('dashboard-context',{detail:ctx}));
}
function setPatient(key,confirmedRole){
 assignment=window.SingleWheelchair.createAssignment(key,patients[key].id,confirmedRole||ctx.role,assignment);
 localStorage.setItem('dashWheelchairAssignment',JSON.stringify(assignment));
 ctx.patient=key;ctx.patientId=assignment.patient_id;ctx.deviceId=assignment.device_id;ctx.assignment=assignment;ctx.assignmentVersion=assignment.version;ctx.bindingWarning='';
 var p=profile();
 [['hrRange',p.hr],['spo2Range',p.spo2],['tempRange',p.temp],['batteryRange',p.battery]].forEach(function(pair){var n=el(pair[0]);n.value=pair[1];n.dispatchEvent(new Event('input',{bubbles:true}));});
 render();
}
el('langToggle').addEventListener('click',function(){ctx.lang=ctx.lang==='bn'?'en':'bn';render();});
el('themeToggle').addEventListener('click',function(){ctx.theme=ctx.theme==='dark'?'light':'dark';render();});
window.setDashboardRole=function(role){ctx.role=window.RoleAccess&&window.RoleAccess.isHumanRole(role)?role:null;render();};
el('assignmentPatient').addEventListener('change',function(){el('assignmentStatus').textContent='Selected '+patients[this.value].label+'. Tick confirmation, then assign.';});
el('applyAssignment').addEventListener('click',function(){
 if(!window.RoleAccess||!window.RoleAccess.canDo(ctx.role,'assignmentChange')){el('assignmentStatus').textContent='Only a signed-in doctor or admin can change assignment.';return;}
 if(!el('assignmentConfirm').checked){el('assignmentStatus').textContent='Tick confirmation before changing the assigned patient.';return;}
 try{setPatient(el('assignmentPatient').value,ctx.role);el('assignmentConfirm').checked=false;el('assignmentStatus').textContent='Assigned '+profile().label+' to '+ctx.deviceId+'. All roles now view this same patient.';document.dispatchEvent(new CustomEvent('wheelchair-assignment',{detail:assignment}));}
 catch(e){el('assignmentStatus').textContent=e.message;}
});
var liveClient=null;
var browserSimulationConnected=ctx.source==='Browser simulation';
var localHub=window.LiveLink?new window.LiveLink.Hub({session:'browser-simulation'}):null;
var localReceiver=window.LiveLink?new window.LiveLink.Receiver({onApply:function(state,packet){ctx.connected=true;ctx.stale=false;ctx.latencyMs=0;ctx.rttMs=0;ctx.lastSeq=packet.seq;},onGap:function(){}}):null;
function applyBridgeState(d){
 var binding=window.SingleWheelchair.validateBinding(d,assignment);
 if(!binding.ok){ctx.bindingWarning='Ignored mismatched data: '+binding.reason;ctx.connected=false;render();return;}
 ctx.bindingWarning='';
 /* Atomic: write every value first, then notify once in the same frame. */
 var pairs=[['hrRange',d.hr],['spo2Range',d.spo2],['tempRange',d.temp],['batteryRange',d.battery]];
 var changed=[];
 pairs.forEach(function(pair){if(pair[1]!=null){el(pair[0]).value=pair[1];changed.push(pair[0]);}});
 if(d.motion)ctx.motion=d.motion;
 if(d.gps||d.lat!=null||d.latitude!=null)ctx.gps=d.gps||d;
 ctx.connected=true;ctx.stale=false;
 document.dispatchEvent(new CustomEvent('wheelchair-telemetry',{detail:d}));
 changed.forEach(function(id){el(id).dispatchEvent(new Event('input',{bubbles:true}));});
 render();
}
function ensureLiveClient(){
 if(liveClient||!window.LiveLink)return liveClient;
 liveClient=new window.LiveLink.Client({
  onState:applyBridgeState,
  onStatus:function(st){
   ctx.latencyMs=st.latencyMs;ctx.rttMs=st.rttMs;ctx.lastSeq=st.lastSeq;ctx.stale=st.stale;
   if(ctx.source!=='Browser simulation'){
    ctx.connected=st.connected;
    if(st.stale)ctx.motion='Unknown — link offline';
   }
   render();
  }
 });
 window.dashboardLiveClient=liveClient;
 return liveClient;
}
function connectBrowserSimulation(){
 if(liveClient)liveClient.disconnect();
 browserSimulationConnected=true;
 ctx.connected=true;ctx.stale=false;ctx.latencyMs=0;ctx.rttMs=0;
 if(ctx.motion==='Unknown — link offline')ctx.motion='Stationary';
 el('piStatus').textContent='Browser simulation connected.';
 render();
 if(typeof window.refreshSimulation==='function')window.refreshSimulation(true);
}
function autoConnectBridge(){
 if(ctx.source==='Browser simulation'){connectBrowserSimulation();return;}
 var cfg=window.NovaConfig?window.NovaConfig.get():ctx.config;
 var url=(cfg&&cfg.liveLinkUrl)||el('bridgeUrl').value.trim()||'ws://nova-pi.local:8765';
 el('bridgeUrl').value=url;
 ctx.connected=false;ctx.stale=false;ctx.motion='Unknown — link offline';render();
 var client=ensureLiveClient();
 if(client)client.connect(url);
}
function applyConnectionConfig(cfg){
 if(!cfg)return;
 ctx.config=cfg;
 if(cfg.systemId&&cfg.systemId!==ctx.deviceId){
  ctx.bindingWarning='Configured system '+cfg.systemId+' does not match assigned wheelchair '+ctx.deviceId+'. Data stays blocked until configuration is corrected.';
 }
 el('backendUrl').value=cfg.backendUrl;
 el('bridgeUrl').value=cfg.liveLinkUrl;
 el('piHost').value=cfg.piHost;
 var label=window.NovaConfig?window.NovaConfig.sourceLabel(cfg.sourceMode):cfg.sourceMode;
 if(ctx.source!==label){
  ctx.source=label;
  el('sourceSelect').value=label;
  if(label==='Browser simulation'){
   connectBrowserSimulation();
  }else{
   autoConnectBridge();
  }
 }else{
  el('sourceSelect').value=label;
  render();
 }
}
el('sourceSelect').addEventListener('change',function(){
 ctx.source=this.value;
 if(window.NovaConfig)window.NovaConfig.setRuntime({sourceMode:this.value});
 if(this.value==='Browser simulation'){
  connectBrowserSimulation();
 }else{
  autoConnectBridge();
 }
});
el('connectBridge').addEventListener('click',function(){
 if(window.NovaConfig)window.NovaConfig.setRuntime({liveLinkUrl:el('bridgeUrl').value.trim(),backendUrl:el('backendUrl').value.trim(),piHost:el('piHost').value.trim(),sourceMode:ctx.source});
 autoConnectBridge();
});
el('backendUrl').addEventListener('input',function(){if(window.NovaConfig)window.NovaConfig.setRuntime({backendUrl:this.value.trim()});});
el('bridgeUrl').addEventListener('input',function(){if(window.NovaConfig)window.NovaConfig.setRuntime({liveLinkUrl:this.value.trim()});});
el('piHost').addEventListener('input',function(){if(window.NovaConfig)window.NovaConfig.setRuntime({piHost:this.value.trim()});});
document.addEventListener('nova-config',function(e){
 if(e.detail&&e.detail.reason==='discovery')applyConnectionConfig(e.detail.config);
});
el('disconnectBridge').addEventListener('click',function(){
 if(liveClient)liveClient.disconnect();
 browserSimulationConnected=false;
 ctx.connected=false;ctx.stale=false;ctx.latencyMs=null;ctx.rttMs=null;ctx.lastSeq=null;
 ctx.motion='Unknown — link offline';
 el('piStatus').textContent=ctx.source==='Browser simulation'?'Browser simulation disconnected. Press Connect to reconnect immediately.':'Live Link disconnected. Reconnecting stops until Connect is pressed.';
 render();
});
el('bridgeUrl').addEventListener('input',function(){el('connectBridge').disabled=!this.value.trim();el('connectBridge').setAttribute('aria-disabled',this.value.trim()?'false':'true');});
document.addEventListener('simulation-state',function(e){
 if(ctx.source!=='Browser simulation')return;
 if(!browserSimulationConnected){ctx.connected=false;ctx.stale=false;ctx.motion='Unknown — link offline';render();return;}
 var d=e.detail.decision;
 if(d==='EMERGENCY STOP')ctx.motion='Emergency stopped';
 else if(d==='OBSTACLE STOP')ctx.motion='Stopped — obstacle ahead';
 else if(d==='FALL-LIKE MOTION')ctx.motion='Stopped — fall-like motion';
 else if(d==='ESP32 FALLBACK')ctx.motion='Stopped — fallback active';
 else if(e.detail.motion)ctx.motion=e.detail.motion;
 if(localHub&&localReceiver){
  var gps=window.NovaGps?window.NovaGps.simulatedPoint(e.detail.chair,ctx.motion,d):null;ctx.gps=gps;var packet=localHub.publish(window.SingleWheelchair.stamp({hr:+el('hrRange').value,spo2:+el('spo2Range').value,temp:+el('tempRange').value,battery:+el('batteryRange').value,motion:ctx.motion,decision:d,gps:gps},assignment));
  localReceiver.receive(packet);
 }else{ctx.connected=true;}
 render();
});
[['simForward','Moving forward'],['simLeft','Turning left'],['simRight','Turning right'],['simReset','Stationary']].forEach(function(pair){
 el(pair[0]).addEventListener('click',function(){
  var d=window.simulationState&&window.simulationState.decision;
  ctx.motion=pair[0]==='simReset'?'Stationary':(d&&d!=='SYSTEM NORMAL'?'Movement blocked — '+d.toLowerCase():pair[1]);render();
 });
});
window.refreshDashboardAccess=render;
el('backendUrl').value=initialConfig.backendUrl;
el('bridgeUrl').value=initialConfig.liveLinkUrl;
el('piHost').value=initialConfig.piHost;
el('sourceSelect').value=ctx.source;
if(ctx.source!=='Browser simulation'){
 setTimeout(autoConnectBridge,0);
}
window.setDashboardMotion=function(m){ctx.motion=m;render();};
render();
})();
