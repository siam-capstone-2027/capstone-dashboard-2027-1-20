(function(){
'use strict';
var patients={
 A:{label:'Patient A',id:'PT-2026-001',name:'Patient A',age:68,sex:'Female',bloodGroup:'B+',hr:75,spo2:97,temp:36.5,battery:82,note:'Stable simulated profile',careNote:'Mobility support, daily medicine reminder, family update on request.',allergies:['Penicillin — confirm with doctor'],nextAppointment:'24 Dec 2026, 10:30 AM',doctor:{name:'Dr. Sample Rahman',specialty:'Internal Medicine'},emergencyContact:{name:'Family Contact A',relation:'Son'},medications:[{name:'Medicine A',time:'08:00',instruction:'after breakfast'},{name:'Vitamin D',time:'13:00',instruction:'with food'}]},
 B:{label:'Patient B',id:'PT-2026-002',name:'Patient B',age:59,sex:'Male',bloodGroup:'O+',hr:88,spo2:94,temp:37.4,battery:64,note:'Watch simulated profile',careNote:'Watch breathing comfort, medicine on time, caregiver check twice daily.',allergies:['No known allergy recorded'],nextAppointment:'26 Dec 2026, 12:00 PM',doctor:{name:'Dr. Sample Karim',specialty:'Cardiology'},emergencyContact:{name:'Family Contact B',relation:'Wife'},medications:[{name:'Medicine B',time:'13:00',instruction:'after lunch'},{name:'Medicine B2',time:'21:00',instruction:'before sleep'}]},
 C:{label:'Patient C',id:'PT-2026-003',name:'Patient C',age:74,sex:'Female',bloodGroup:'A+',hr:112,spo2:91,temp:38.4,battery:41,note:'Attention simulated profile',careNote:'Needs attention screening, recheck readings, inform doctor and family.',allergies:['Dust sensitivity recorded'],nextAppointment:'21 Dec 2026, 09:00 AM',doctor:{name:'Dr. Sample Ahmed',specialty:'Geriatric Medicine'},emergencyContact:{name:'Family Contact C',relation:'Daughter'},medications:[{name:'Medicine C',time:'20:00',instruction:'after dinner'},{name:'Medicine C2',time:'08:30',instruction:'after breakfast'}]}
};
var roles={
 doctor:{label:'Doctor View',desc:'Full readings, alerts, care profile and controls.',hide:[]},
 patient:{label:'Patient View',desc:'Simple condition, medicine and companion support.',hide:['.simulation-panel','#projectPanel']},
 caregiver:{label:'Caregiver View',desc:'Medicine, alerts, movement and daily care actions.',hide:['#projectPanel']},
 relative:{label:'Family View',desc:'Plain condition summary, movement and emergency alerts only.',hide:['.simulation-panel','#projectPanel','#simulatorPanel']}
};
var I18N={
 en:{title:'Autonomous Wheelchair Dashboard',subtitle:'Safe Navigation and Remote Biomedical Monitoring',heart:'Heart Rate',temp:'Temperature',battery:'Battery',access:'Access and Live Link',userType:'User type',patient:'Patient',source:'Data source',movement:'Movement',careProfile:'Patient Care Profile',doctor:'Doctor',medication:'Medication Schedule',medicineReminder:'Medicine Reminder',alerts:'Alerts',systemStatus:'System Status',companion:'Companion AI Chat',send:'Send',live:'Live Connection',lost:'Connection Lost',dark:'Dark',light:'Light',simulated:'Simulated care data — screening only, not diagnosis.'},
 bn:{title:'স্বয়ংক্রিয় হুইলচেয়ার ড্যাশবোর্ড',subtitle:'নিরাপদ চলাচল ও দূরবর্তী স্বাস্থ্য পর্যবেক্ষণ',heart:'হৃদস্পন্দন',temp:'তাপমাত্রা',battery:'ব্যাটারি',access:'ব্যবহারকারী ও লাইভ সংযোগ',userType:'ব্যবহারকারীর ধরন',patient:'রোগী',source:'তথ্যের উৎস',movement:'চলাচল',careProfile:'রোগীর যত্নের তথ্য',doctor:'ডাক্তার',medication:'ওষুধের সময়সূচি',medicineReminder:'ওষুধের স্মরণ',alerts:'সতর্কতা',systemStatus:'সিস্টেমের অবস্থা',companion:'সঙ্গী AI চ্যাট',send:'পাঠান',live:'লাইভ সংযোগ',lost:'সংযোগ বিচ্ছিন্ন',dark:'ডার্ক',light:'লাইট',simulated:'সিমুলেটেড যত্নের তথ্য — শুধু স্ক্রিনিং, রোগ নির্ণয় নয়।'}
};
var ctx={role:'doctor',patient:'A',source:'Browser simulation',connected:true,motion:'Stationary',lastUpdate:new Date(),lang:localStorage.getItem('dashLang')||'en',theme:localStorage.getItem('dashTheme')||'light'};
function profile(){return patients[ctx.patient];}
ctx.profile=profile();
window.dashboardContext=ctx;
function el(id){return document.getElementById(id)}
function t(k){return (I18N[ctx.lang]||I18N.en)[k]||k;}
function stamp(){ctx.lastUpdate=new Date();el('linkUpdated').textContent=(ctx.lang==='bn'?'হালনাগাদ ':'Updated ')+ctx.lastUpdate.toLocaleTimeString();}
function applyLangTheme(){
 document.documentElement.lang=ctx.lang==='bn'?'bn':'en';
 document.body.dataset.theme=ctx.theme;
 document.body.classList.add('theme-refresh');setTimeout(function(){document.body.classList.remove('theme-refresh')},650);
 document.querySelectorAll('[data-i18n]').forEach(function(n){n.textContent=t(n.dataset.i18n);});
 el('langToggle').textContent=ctx.lang==='bn'?'English':'বাংলা';
 el('themeToggle').textContent=ctx.theme==='dark'?t('light'):t('dark');
 localStorage.setItem('dashLang',ctx.lang);localStorage.setItem('dashTheme',ctx.theme);
}
function renderCare(){
 var p=profile();
 el('carePatient').innerHTML='<strong>'+p.name+'</strong> · '+p.id+'<br>'+p.age+' yrs · '+p.sex+' · Blood '+p.bloodGroup+'<br><span class="muted">'+p.careNote+'</span><br><small>Allergy: '+p.allergies.join(', ')+'</small>';
 el('careDoctor').innerHTML='<strong>'+p.doctor.name+'</strong><br>'+p.doctor.specialty+'<br><span class="muted">Next: '+p.nextAppointment+'</span><br><small>Emergency: '+p.emergencyContact.name+' ('+p.emergencyContact.relation+')</small>';
 el('careMeds').innerHTML=p.medications.map(function(m){return '<div class="med-row"><strong>'+m.time+'</strong><span>'+m.name+'<small>'+m.instruction+'</small></span></div>';}).join('');
 el('medicineText').textContent=p.medications[0].name+' · '+p.medications[0].time;
 el('patientNote').textContent=p.note;
}
function render(){
 ctx.profile=profile();
 el('linkStatus').textContent=ctx.connected?t('live'):t('lost');
 el('linkStatus').className='link-status '+(ctx.connected?'live':'offline');
 el('linkSource').textContent=ctx.source+(ctx.connected?' connected':' disconnected');
 el('motionStatus').textContent=ctx.motion;
 el('roleSummary').textContent=roles[ctx.role].label+' · '+profile().label+' — '+roles[ctx.role].desc;
 document.body.dataset.role=ctx.role;
 ['.simulation-panel','#projectPanel','#simulatorPanel'].forEach(function(sel){document.querySelectorAll(sel).forEach(function(n){n.style.display='';});});
 roles[ctx.role].hide.forEach(function(sel){document.querySelectorAll(sel).forEach(function(n){n.style.display='none';});});
 renderCare();applyLangTheme();stamp();
 document.dispatchEvent(new CustomEvent('dashboard-context',{detail:ctx}));
}
function setPatient(key){
 ctx.patient=key;var p=profile();
 [['hrRange',p.hr],['spo2Range',p.spo2],['tempRange',p.temp],['batteryRange',p.battery]].forEach(function(pair){var n=el(pair[0]);n.value=pair[1];n.dispatchEvent(new Event('input',{bubbles:true}));});
 render();
}
el('langToggle').addEventListener('click',function(){ctx.lang=ctx.lang==='bn'?'en':'bn';render();});
el('themeToggle').addEventListener('click',function(){ctx.theme=ctx.theme==='dark'?'light':'dark';render();});
el('roleSelect').addEventListener('change',function(){ctx.role=this.value;render();});
el('patientSelect').addEventListener('change',function(){setPatient(this.value);});
el('sourceSelect').addEventListener('change',function(){ctx.source=this.value;ctx.connected=this.value==='Browser simulation';el('bridgeRow').style.display=this.value==='Browser simulation'?'none':'flex';render();});
var socket=null;
el('connectBridge').addEventListener('click',function(){
 var url=el('bridgeUrl').value.trim();
 if(!url){ctx.connected=false;render();return;}
 try{
  if(socket)socket.close();socket=new WebSocket(url);
  socket.onopen=function(){ctx.connected=true;render();};
  socket.onclose=function(){ctx.connected=false;ctx.motion='Unknown — link offline';render();};
  socket.onerror=function(){ctx.connected=false;render();};
  socket.onmessage=function(ev){try{var d=JSON.parse(ev.data);
    [['hrRange',d.hr],['spo2Range',d.spo2],['tempRange',d.temp],['batteryRange',d.battery]].forEach(function(pair){if(pair[1]!=null){var n=el(pair[0]);n.value=pair[1];n.dispatchEvent(new Event('input',{bubbles:true}));}});
    if(d.motion)ctx.motion=d.motion;ctx.connected=true;render();}catch(e){}};
 }catch(e){ctx.connected=false;render();}
});
el('disconnectBridge').addEventListener('click',function(){if(socket)socket.close();ctx.connected=false;ctx.motion='Unknown — link offline';render();});
document.addEventListener('simulation-state',function(e){
 if(ctx.source==='Browser simulation')ctx.connected=true;
 var d=e.detail.decision;
 if(d==='EMERGENCY STOP')ctx.motion='Emergency stopped';
 else if(d==='OBSTACLE STOP')ctx.motion='Stopped — obstacle ahead';
 else if(d==='FALL-LIKE MOTION')ctx.motion='Stopped — fall-like motion';
 else if(d==='ESP32 FALLBACK')ctx.motion='Stopped — fallback active';
 render();
});
[['simForward','Moving forward'],['simLeft','Turning left'],['simRight','Turning right'],['simReset','Stationary']].forEach(function(pair){
 el(pair[0]).addEventListener('click',function(){
  var d=window.simulationState&&window.simulationState.decision;
  ctx.motion=(d&&d!=='SYSTEM NORMAL'&&pair[0]!=='simReset')?'Movement blocked — '+d.toLowerCase():pair[1];render();
 });
});
render();
})();
