const assert=require('assert');const H=require('../js/hybrid.js');
function storage(){let m={};return{getItem:k=>m[k]||null,setItem:(k,v)=>m[k]=v,_m:m}}
(async()=>{
 const store=storage();let bodies=[];
 const fetchFn=async(url,init)=>{let body=JSON.parse(init.body);bodies.push(body);
  if(url.endsWith('/api/ai/reply'))return{ok:true,json:async()=>({reply:'Scoped cloud reply'})};
  return{ok:true,json:async()=>({accepted:body.events.map(e=>e.id),essential:{patient_id:body.patient_id,system_id:body.system_id,verified_prescription:{status:'verified',version:1},medications:[]}})}};
 const patient=H.create({storage:store,fetch:fetchFn,isOnline:()=>true,backendUrl:()=>'https://cloud.example',token:()=>'p',scopeIdentity:()=>({account_id:10,role:'patient',system_id:'WC-1',patient_id:'PAT-1'})});
 const caregiver=H.create({storage:store,fetch:fetchFn,isOnline:()=>true,backendUrl:()=>'https://cloud.example',token:()=>'c',scopeIdentity:()=>({account_id:11,role:'caregiver',system_id:'WC-1',patient_id:'PAT-1'})});
 patient.saveEssential('PAT-1',{system_id:'WC-1',patient_id:'PAT-1',verified_prescription:{status:'verified',version:1},medications:[{medicine:'Amlodipine'}],recent_context:[{role:'user',text:'patient only'}]});
 assert.strictEqual(caregiver.loadEssential('PAT-1','WC-1').recent_context,undefined);
 await patient.reply('medicine time',{patient_id:'PAT-1',system_id:'WC-1'},()=>'local');
 const aiBody=bodies.find(b=>b.message==='medicine time');
 assert.strictEqual(aiBody.context.essential,undefined);
 assert.strictEqual(aiBody.selected_patient_id,undefined);
 assert.strictEqual(caregiver.queue({patient_id:'PAT-1',system_id:'WC-1',account_id:11,role:'caregiver'}).length,0);
 assert.ok(patient.queue({patient_id:'PAT-1',system_id:'WC-1',account_id:10,role:'patient'}).length>=1);
 assert.notStrictEqual(patient.namespace({patient_id:'PAT-1',system_id:'WC-1',account_id:10,role:'patient'}),
  caregiver.namespace({patient_id:'PAT-1',system_id:'WC-1',account_id:11,role:'caregiver'}));
 console.log('chatbot scope JS tests passed');
})().catch(e=>{console.error(e);process.exit(1)});
