const fs=require('fs');
let pass=0,fail=0;function check(n,c,d){console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+(d||'')));c?pass++:fail++;}
const sync=require('../js/state-sync.js');
let calls=0;const schedule=sync.createScheduler(()=>calls++);
schedule();schedule();schedule();
setTimeout(()=>{
 check('event delegation scheduler coalesces rapid presses',calls===1,calls);
 const app=fs.readFileSync(__dirname+'/../js/app.js','utf8');
 const access=fs.readFileSync(__dirname+'/../js/access.js','utf8');
 const sim=fs.readFileSync(__dirname+'/../js/simulation.js','utf8');
 const state=fs.readFileSync(__dirname+'/../js/state-sync.js','utf8');
 const html=fs.readFileSync(__dirname+'/../index.html','utf8');
 check('delegates click input change keyup submit',/\[.click.,.input.,.change.,.keyup.,.submit.\]/.test(state));
 check('refresh order simulation access vitals',state.indexOf('refreshSimulation')<state.indexOf('refreshDashboardAccess')&&state.indexOf('refreshDashboardAccess')<state.indexOf('refreshDashboardVitals'));
 check('vitals presets dispatch input for simulation sync',/preset\(hr,spo2,temp\)[\s\S]*dispatchEvent\(new Event\('input'/.test(app));
 check('patient switch dispatches slider input',/setPatient[\s\S]*dispatchEvent\(new Event\('input'/.test(access));
 check('bridge messages dispatch slider input atomically',/applyBridgeState[\s\S]*dispatchEvent\(new Event\('input'/.test(access));
 check('bridge auto-connects from config and discovery',/setTimeout\(autoConnectBridge,0\)/.test(access)&&/applyConnectionConfig/.test(access)&&/nova-config/.test(access));
 check('source switch resets stale motion',/sourceSelect[\s\S]*Unknown — link offline/.test(access));
 check('simulation exposes refresh and motion',/refreshSimulation=publish/.test(sim)&&/motion:motion/.test(sim));
 check('access exposes refresh',/refreshDashboardAccess=render/.test(access));
 check('app exposes refresh',/refreshDashboardVitals/.test(app));
 check('state sync loaded after access',html.indexOf('js/access.js')<html.indexOf('js/state-sync.js'));
 check('config loaded before access and views',html.indexOf('js/config.js')<html.indexOf('js/access.js')&&html.indexOf('js/access.js')<html.indexOf('js/views.js'));
 console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
},10);
