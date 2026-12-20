(function(global){
'use strict';
function createScheduler(refresh){
 var queued=false;
 return function schedule(){
  if(queued)return;
  queued=true;
  var run=function(){queued=false;refresh();};
  if(typeof queueMicrotask==='function')queueMicrotask(run);else setTimeout(run,0);
 };
}
function refreshAll(){
 // Order matters: simulation publishes decision, access renders context,
 // then vitals redraws cards/chart/status with the newest language/theme.
 if(typeof global.refreshSimulation==='function')global.refreshSimulation();
 if(typeof global.refreshDashboardAccess==='function')global.refreshDashboardAccess();
 if(typeof global.refreshDashboardVitals==='function')global.refreshDashboardVitals();
 if(global.document)global.document.dispatchEvent(new CustomEvent('dashboard-synced',{detail:{at:Date.now(),context:global.dashboardContext||null,simulation:global.simulationState||null}}));
}
var schedule=createScheduler(refreshAll);
if(global.document){
 ['click','input','change','keyup','submit'].forEach(function(type){
  global.document.addEventListener(type,function(event){
   var target=event.target;
   if(target&&target.closest&&target.closest('button,input,select,textarea,label,[role="button"],form'))schedule();
  },false);
 });
}
global.dashboardStateSync={schedule:schedule,refresh:refreshAll,createScheduler:createScheduler};
if(typeof module!=='undefined'&&module.exports)module.exports={createScheduler:createScheduler,refreshAll:refreshAll};
})(typeof window!=='undefined'?window:globalThis);
