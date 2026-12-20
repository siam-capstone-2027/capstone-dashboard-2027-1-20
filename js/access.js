(function(){
'use strict';
var patients={
 A:{label:'Patient A',hr:75,spo2:97,temp:36.5,battery:82,medicine:'Medicine A · 08:00',note:'Stable simulated profile'},
 B:{label:'Patient B',hr:88,spo2:94,temp:37.4,battery:64,medicine:'Medicine B · 13:00',note:'Watch simulated profile'},
 C:{label:'Patient C',hr:112,spo2:91,temp:38.4,battery:41,medicine:'Medicine C · 20:00',note:'Attention simulated profile'}
};
var roles={
 doctor:{label:'Doctor View',desc:'Full live readings, alerts, simulation controls and technical evidence.',hide:[]},
 patient:{label:'Patient View',desc:'Simple condition, medicine and companion support.',hide:['.simulation-panel','#projectPanel']},
 caregiver:{label:'Caregiver View',desc:'Medicine, alerts, movement and daily care actions.',hide:['#projectPanel']},
 relative:{label:'Family View',desc:'Plain condition summary, movement and emergency alerts only.',hide:['.simulation-panel','#projectPanel','#simulatorPanel']}
};
var ctx={role:'doctor',patient:'A',source:'Browser simulation',connected:true,motion:'Stationary',lastUpdate:new Date()};
window.dashboardContext=ctx;
function el(id){return document.getElementById(id)}
function stamp(){ctx.lastUpdate=new Date();el('linkUpdated').textContent='Updated '+ctx.lastUpdate.toLocaleTimeString();}
function render(){
 el('linkStatus').textContent=ctx.connected?'Live Connection':'Connection Lost';
 el('linkStatus').className='link-status '+(ctx.connected?'live':'offline');
 el('linkSource').textContent=ctx.source+(ctx.connected?' connected':' disconnected');
 el('motionStatus').textContent=ctx.motion;
 el('roleSummary').textContent=roles[ctx.role].label+' · '+patients[ctx.patient].label+' — '+roles[ctx.role].desc;
 document.body.dataset.role=ctx.role;
 ['.simulation-panel','#projectPanel','#simulatorPanel'].forEach(function(sel){document.querySelectorAll(sel).forEach(function(n){n.style.display='';});});
 roles[ctx.role].hide.forEach(function(sel){document.querySelectorAll(sel).forEach(function(n){n.style.display='none';});});
 el('medicineText').textContent=patients[ctx.patient].medicine;
 el('patientNote').textContent=patients[ctx.patient].note;
 stamp();
 document.dispatchEvent(new CustomEvent('dashboard-context',{detail:ctx}));
}
function setPatient(key){
 ctx.patient=key;var p=patients[key];
 [['hrRange',p.hr],['spo2Range',p.spo2],['tempRange',p.temp],['batteryRange',p.battery]].forEach(function(pair){var n=el(pair[0]);n.value=pair[1];n.dispatchEvent(new Event('input',{bubbles:true}));});
 render();
}
el('roleSelect').addEventListener('change',function(){ctx.role=this.value;render();});
el('patientSelect').addEventListener('change',function(){setPatient(this.value);});
el('sourceSelect').addEventListener('change',function(){
 ctx.source=this.value;
 ctx.connected=this.value==='Browser simulation';
 el('bridgeRow').style.display=this.value==='Browser simulation'?'none':'flex';
 render();
});
var socket=null;
el('connectBridge').addEventListener('click',function(){
 var url=el('bridgeUrl').value.trim();
 if(!url){ctx.connected=false;el('linkSource').textContent=ctx.source+' bridge URL required';render();return;}
 try{
  if(socket)socket.close();
  socket=new WebSocket(url);
  socket.onopen=function(){ctx.connected=true;render();};
  socket.onclose=function(){ctx.connected=false;ctx.motion='Unknown — link offline';render();};
  socket.onerror=function(){ctx.connected=false;render();};
  socket.onmessage=function(ev){
   try{var d=JSON.parse(ev.data);
    [['hrRange',d.hr],['spo2Range',d.spo2],['tempRange',d.temp],['batteryRange',d.battery]].forEach(function(pair){if(pair[1]!=null){var n=el(pair[0]);n.value=pair[1];n.dispatchEvent(new Event('input',{bubbles:true}));}});
    if(d.motion)ctx.motion=d.motion;
    ctx.connected=true;render();
   }catch(e){}
  };
 }catch(e){ctx.connected=false;render();}
});
el('disconnectBridge').addEventListener('click',function(){if(socket)socket.close();ctx.connected=false;ctx.motion='Unknown — link offline';render();});
document.addEventListener('simulation-state',function(e){
 if(ctx.source==='Browser simulation')ctx.connected=true;
 var d=e.detail.decision;
 if(d==='EMERGENCY STOP')ctx.motion='Emergency stopped';
 else if(d==='OBSTACLE STOP')ctx.motion='Stopped — obstacle ahead';
 else if(d==='FALL-LIKE MOTION')ctx.motion='Stopped — fall-like motion';
 else if(d==='ESP32 FALLBACK')ctx.motion='Stopped — fallback active';else if(ctx.motion.indexOf('Stopped')===0)ctx.motion='Stationary';
 render();
});
[['simForward','Moving forward'],['simLeft','Turning left'],['simRight','Turning right'],['simReset','Stationary']].forEach(function(pair){
 el(pair[0]).addEventListener('click',function(){
  var d=window.simulationState&&window.simulationState.decision;
  ctx.motion=(d&&d!=='SYSTEM NORMAL'&&pair[0]!=='simReset')?'Movement blocked — '+d.toLowerCase():pair[1];
  render();
 });
});
render();
})();
