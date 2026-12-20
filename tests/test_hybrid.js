const assert=require('assert');const H=require('../js/hybrid.js');
function storage(){let m={};return{getItem:k=>m[k]||null,setItem:(k,v)=>m[k]=v}}
(async()=>{
 let online=true,accepted=[];
 let fetchFn=async(url,init)=>{let body=JSON.parse(init.body);
  if(url.endsWith('/api/ai/reply'))return{ok:true,json:async()=>({reply:'Cloud NOVA here with you.'})};
  if(url.endsWith('/api/sync/events')){body.events.forEach(e=>{if(!accepted.includes(e.id))accepted.push(e.id)});return{ok:true,json:async()=>({accepted:body.events.map(e=>e.id),essential:{patient_id:body.patient_id,verified_prescription:{status:'verified',version:2},medications:[{name:'Amlodipine 5 mg'}]}})}}
  throw new Error(url)};
 let h=H.create({storage:storage(),fetch:fetchFn,isOnline:()=>online,backendUrl:()=>'https://cloud.example',token:()=>'t'});
 h.saveEssential('PAT-1',{patient_id:'PAT-1',verified_prescription:{status:'verified',version:1},medications:[],full_dataset:'no'});
 assert.strictEqual(h.loadEssential('PAT-1').full_dataset,undefined);
 let r=await h.reply('hello',{patient_id:'PAT-1'},()=>'Local NOVA');assert.strictEqual(r.mode,'Cloud AI');
 online=false;r=await h.reply('medicine time',{patient_id:'PAT-1'},()=>'Local NOVA medicine reply');assert.strictEqual(r.mode,'On-device AI');assert.ok(h.queue().length>=1);
 h.enqueue('telemetry',{hr:80},'fixed');h.enqueue('telemetry',{hr:80},'fixed');
 online=true;let s=await h.syncNow('PAT-1');assert.strictEqual(s.status,'Synced');assert.strictEqual(h.queue().length,0);
 assert.strictEqual(accepted.filter(x=>x==='fixed').length,1);
 h.saveEssential('PAT-1',{verified_prescription:{status:'pending',version:99},medications:[{name:'Wrong'}]});
 assert.strictEqual(h.loadEssential('PAT-1').verified_prescription.status,'verified');
 console.log('hybrid tests passed');
})().catch(e=>{console.error(e);process.exit(1)});
