(function(){
'use strict';
var canvas=document.getElementById('simCanvas'); if(!canvas) return;
var ctx=canvas.getContext('2d');
var chair={x:90,y:150,heading:0,pulses:0};
var state={scenario:'normal',obstacle:false,estop:false,fall:false,fallback:false,medicine:false};
function el(id){return document.getElementById(id)}
function decision(){
 if(state.estop)return['EMERGENCY STOP','Mega veto active. Motors stopped.'];
 if(state.obstacle && chair.x>245 && chair.x<390)return['OBSTACLE STOP','Obstacle within stop zone. Forward movement blocked.'];
 if(state.fall)return['FALL-LIKE MOTION','Chair stopped safely. Family alert queued.'];
 if(state.fallback)return['ESP32 FALLBACK','Pi heartbeat lost. ESP32 alert active. Movement cancelled.'];
 var hr=+el('hrRange').value, spo2=+el('spo2Range').value, temp=+el('tempRange').value;
 if(spo2<90)return['SPO2 LOW','Screening needs attention. Recheck and inform family.'];
 if(temp<35||temp>38)return[temp<35?'TEMP LOW':'TEMP HIGH','Recheck temperature and ask how patient feels.'+(state.medicine?' Medicine reminder remains queued as secondary alert.':'')];
 if(hr<60||hr>100)return['HEART RATE ATTENTION','Rest and recheck the reading.'];
 if(+el('batteryRange').value<20)return['BATTERY LOW','Charge before travel. Movement speed should stay limited.'+(state.medicine?' Medicine reminder remains queued.':'')];
 if(state.medicine)return['MEDICINE REMINDER','Saved medicine reminder is due. No dose change.'];
 return['SYSTEM NORMAL','Simulation and dashboard are synchronized.'];
}
var lastPublishSignature='';
function publish(force){
 var d=decision();
 var signature=[state.scenario,state.obstacle,state.estop,state.fall,state.fallback,state.medicine,chair.x,chair.y,chair.heading,chair.pulses,el('hrRange').value,el('spo2Range').value,el('tempRange').value,el('batteryRange').value,window.__lastMotion||'',window.dashboardContext?window.dashboardContext.lang+'|'+window.dashboardContext.theme:''].join('|');
 if(!force && signature===lastPublishSignature) return;
 lastPublishSignature=signature;
 var motion=d[0]==='EMERGENCY STOP'?'Emergency stopped':d[0]==='OBSTACLE STOP'?'Stopped — obstacle ahead':d[0]==='FALL-LIKE MOTION'?'Stopped — fall-like motion':d[0]==='ESP32 FALLBACK'?'Stopped — fallback active':(window.__lastMotion||'Stationary');
 window.simulationState={scenario:state.scenario,decision:d[0],detail:d[1],motion:motion,chair:{x:chair.x,y:chair.y,heading:chair.heading,pulses:chair.pulses},flags:Object.assign({},state)};
 el('simDecision').textContent=d[0]; el('simDetail').textContent=d[1];
 el('simTelemetry').textContent='Heading '+chair.heading+'° · Hall pulses '+chair.pulses+' · HR '+el('hrRange').value+' · SpO2 '+el('spo2Range').value+'% · Temp '+Number(el('tempRange').value).toFixed(1)+'°C';
 document.dispatchEvent(new CustomEvent('simulation-state',{detail:window.simulationState}));
 draw();
}
function draw(){
 var w=canvas.width,h=canvas.height; ctx.clearRect(0,0,w,h);
 var styles=getComputedStyle(document.body);ctx.fillStyle=styles.getPropertyValue('--canvas-bg').trim();ctx.fillRect(0,0,w,h);
 ctx.strokeStyle=styles.getPropertyValue('--line').trim();for(var x=0;x<w;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}
 for(var y=0;y<h;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
 ctx.fillStyle=styles.getPropertyValue('--accent-soft').trim();ctx.fillRect(520,35,105,90);ctx.strokeRect(520,35,105,90);ctx.fillStyle=styles.getPropertyValue('--accent').trim();ctx.font='bold 15px system-ui';ctx.fillText(window.NovaI18n?window.NovaI18n.localize('SAFE SPACE'):'SAFE SPACE',535,62);
 if(state.obstacle){ctx.fillStyle=styles.getPropertyValue('--warn-soft').trim();ctx.fillRect(330,85,45,130);ctx.strokeStyle=styles.getPropertyValue('--accent').trim();ctx.strokeRect(330,85,45,130);ctx.fillStyle=styles.getPropertyValue('--text').trim();ctx.fillText(window.NovaI18n?window.NovaI18n.localize('OBSTACLE'):'OBSTACLE',318,75)}
 ctx.save();ctx.translate(chair.x,chair.y);ctx.rotate(chair.heading*Math.PI/180);
 ctx.save();ctx.globalAlpha=.18;ctx.fillStyle=styles.getPropertyValue('--accent').trim();ctx.beginPath();ctx.moveTo(24,0);ctx.arc(24,0,105,-.38,.38);ctx.closePath();ctx.fill();ctx.restore();
 ctx.fillStyle=styles.getPropertyValue('--text').trim();ctx.beginPath();ctx.roundRect(-30,-25,60,50,15);ctx.fill();
 ctx.fillStyle=styles.getPropertyValue('--surface').trim();ctx.beginPath();ctx.roundRect(-18,-16,36,32,10);ctx.fill();
 ctx.fillStyle=styles.getPropertyValue('--accent').trim();ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.fill();
 ctx.restore();
 ctx.fillStyle=decision()[0]==='SYSTEM NORMAL'?styles.getPropertyValue('--accent').trim():styles.getPropertyValue('--text').trim();ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.fillText(window.NovaI18n?window.NovaI18n.localize(decision()[0]):decision()[0],chair.x,chair.y-42);ctx.textAlign='left';
}
function setVitals(hr,spo2,temp,battery){
 el('hrRange').value=hr;el('spo2Range').value=spo2;el('tempRange').value=temp;if(battery!=null)el('batteryRange').value=battery;
 ['hrRange','spo2Range','tempRange','batteryRange'].forEach(function(id){el(id).dispatchEvent(new Event('input',{bubbles:true}))});
}
function preset(name){
 var latchedEstop=state.estop && name!=='reset';
 state={scenario:name,obstacle:false,estop:latchedEstop,fall:false,fallback:false,medicine:false};
 if(name==='normal')setVitals(75,97,36.5,82);
 if(name==='fever')setVitals(104,96,39,80);
 if(name==='spo2')setVitals(92,86,36.7,79);
 if(name==='fall'){state.fall=true;setVitals(96,95,36.5,78)}
 if(name==='obstacle'){state.obstacle=true;chair.x=270;chair.y=150;chair.heading=0;setVitals(75,97,36.5,82)}
 if(name==='medicine'){state.medicine=true;setVitals(75,97,36.5,82)}
 if(name==='fallback'){state.fallback=true;setVitals(75,97,36.5,76)}
 if(name==='estop'){state.estop=true;setVitals(75,97,36.5,82)}
 if(name==='templow')setVitals(75,97,34.2,82);
 if(name==='hr')setVitals(125,97,36.5,82);
 if(name==='battery')setVitals(75,97,36.5,15);
 syncToggles();publish();
}
function syncToggles(){el('simObstacle').checked=state.obstacle;el('simEstop').checked=state.estop;el('simFall').checked=state.fall;el('simFallback').checked=state.fallback;el('simMedicine').checked=state.medicine}
document.querySelectorAll('[data-sim-preset]').forEach(function(b){b.setAttribute('aria-pressed','false');b.addEventListener('click',function(){document.querySelectorAll('[data-sim-preset]').forEach(function(x){x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b?'true':'false');});preset(b.getAttribute('data-sim-preset'))})});
[['simObstacle','obstacle'],['simEstop','estop'],['simFall','fall'],['simFallback','fallback'],['simMedicine','medicine']].forEach(function(pair){el(pair[0]).addEventListener('change',function(){document.querySelectorAll('[data-sim-preset]').forEach(function(x){x.classList.remove('active');x.setAttribute('aria-pressed','false')});if(pair[1]==='estop'&&state.estop&&!this.checked){this.checked=true;lastPublishSignature='';publish(true);el('simDetail').textContent='Emergency stop is latched. Press Reset simulation to clear it.';return}state[pair[1]]=this.checked;state.scenario='manual';publish()})});
el('simForward').addEventListener('click',function(){window.__lastMotion='Moving forward';var d=decision()[0];if(['EMERGENCY STOP','OBSTACLE STOP','FALL-LIKE MOTION','ESP32 FALLBACK'].indexOf(d)>-1){publish();return}chair.x=Math.max(55,Math.min(600,chair.x+Math.cos(chair.heading*Math.PI/180)*24));chair.y=Math.max(55,Math.min(245,chair.y+Math.sin(chair.heading*Math.PI/180)*24));chair.pulses+=22;publish()});
el('simLeft').addEventListener('click',function(){window.__lastMotion='Turning left';chair.heading=(chair.heading-15+360)%360;publish()});
el('simRight').addEventListener('click',function(){window.__lastMotion='Turning right';chair.heading=(chair.heading+15)%360;publish()});
el('simReset').addEventListener('click',function(){document.querySelectorAll('[data-sim-preset]').forEach(function(x){x.classList.remove('active');x.setAttribute('aria-pressed','false')});window.__lastMotion='Stationary';chair={x:90,y:150,heading:0,pulses:0};state.estop=false;preset('reset');preset('normal')});
['hrRange','spo2Range','tempRange','batteryRange'].forEach(function(id){el(id).addEventListener('input',function(){publish()})});
window.runSimulationPreset=preset;
window.refreshSimulation=publish;document.addEventListener('dashboard-theme',function(){lastPublishSignature='';draw();});document.addEventListener('nova-language',function(){publish();});
window.simulationFlags=function(){return Object.assign({},state);};
publish();
})();
