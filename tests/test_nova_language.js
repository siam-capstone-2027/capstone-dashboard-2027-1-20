const assert=require('assert');
global.window=global;
require('../js/phrases.js');
const Companion=require('../js/companion.js');
const Hybrid=require('../js/hybrid.js');
const hasBn=t=>/[\u0980-\u09FF]/.test(t);
function fresh(lang){const c=new Companion(global.PHRASES,lang);c.setVitals({hr:75,spo2:97,temp:36.5});return c;}

// Bangla dashboard is default even for English and Roman Bangla input.
let c=fresh('bn');
let r=c.reply('how is my condition');assert.strictEqual(r.language,'bn');assert.ok(hasBn(r.text),r.text);
r=c.reply('amar obostha kemon');assert.strictEqual(r.language,'bn');assert.ok(hasBn(r.text),r.text);
// Explicit English overrides and persists for a neutral next question.
r=c.reply('English e bolo');assert.strictEqual(r.language,'en');assert.ok(!hasBn(r.text),r.text);assert.match(r.text,/speak in English now/i);
r=c.reply('how is my condition');assert.strictEqual(r.language,'en');assert.ok(!hasBn(r.text),r.text);
// Explicit Bangla switches back and persists.
r=c.reply('please reply in Bangla');assert.strictEqual(r.language,'bn');assert.ok(hasBn(r.text),r.text);
r=c.reply('medicine time');assert.strictEqual(r.language,'bn');assert.ok(hasBn(r.text),r.text);

// English dashboard is default even for Bangla input.
c=fresh('en');
r=c.reply('আমার অবস্থা কেমন');assert.strictEqual(r.language,'en');assert.ok(!hasBn(r.text),r.text);
// Explicit Bangla overrides and persists.
r=c.reply('বাংলায় বলো');assert.strictEqual(r.language,'bn');assert.ok(hasBn(r.text),r.text);
r=c.reply('how is my condition');assert.strictEqual(r.language,'bn');assert.ok(hasBn(r.text),r.text);
// Dashboard switch resets explicit override.
c.setDashboardLanguage('en');
r=c.reply('আমার অবস্থা কেমন');assert.strictEqual(r.language,'en');assert.strictEqual(r.explicit_language,null);assert.ok(!hasBn(r.text),r.text);
c.setDashboardLanguage('bn');
r=c.reply('how is my condition');assert.strictEqual(r.language,'bn');assert.ok(hasBn(r.text),r.text);

// Explicit request forms.
for(const [q,lang] of [['speak English','en'],['talk in English please','en'],['ইংরেজিতে বলো','en'],['ingrejite bolo','en'],['Banglay kotha bolo','bn'],['reply in Bengali','bn'],['বাংলাতে উত্তর দাও','bn']]){
  assert.strictEqual(Companion.explicitLanguage(q),lang,q);
}
assert.strictEqual(Companion.explicitLanguage('what does Bangla mean'),null);
assert.strictEqual(Companion.explicitLanguage('আমার অবস্থা কেমন'),null);

// Hybrid sends language state to cloud and falls back if cloud language mismatches.
function storage(){let m={};return{getItem:k=>m[k]||null,setItem:(k,v)=>m[k]=v}}
(async()=>{
  const bodies=[];
  let cloudReply='আমি আপনার পাশে আছি।';
  const fetchFn=async(url,init)=>{
    const body=JSON.parse(init.body);bodies.push({url,body});
    if(url.endsWith('/api/ai/reply'))return{ok:true,json:async()=>({reply:cloudReply})};
    if(url.endsWith('/api/sync/events'))return{ok:true,json:async()=>({accepted:body.events.map(e=>e.id),essential:{patient_id:body.patient_id,verified_prescription:{status:'verified',version:1},medications:[]}})};
    throw new Error(url);
  };
  const h=Hybrid.create({storage:storage(),fetch:fetchFn,isOnline:()=>true,backendUrl:()=>'https://cloud.example',token:()=>'t',dashboardLanguage:'bn'});
  h.saveEssential('PAT-1',{patient_id:'PAT-1',verified_prescription:{status:'verified',version:1},medications:[]});
  r=await h.reply('how is my condition',{patient_id:'PAT-1'},()=>'Local Bangla fallback');
  assert.strictEqual(r.language,'bn');assert.strictEqual(r.source,'cloud');
  let ai=bodies.find(x=>x.url.endsWith('/api/ai/reply')).body;
  assert.strictEqual(ai.dashboard_language,'bn');assert.strictEqual(ai.reply_language,'bn');assert.strictEqual(ai.context.tts_language,'bn');
  cloudReply='I am here with you.';
  r=await h.reply('medicine time',{patient_id:'PAT-1'},()=>'স্থানীয় বাংলা উত্তর');
  assert.strictEqual(r.source,'on_device');assert.ok(hasBn(r.text),r.text);
  r=await h.reply('English e bolo',{patient_id:'PAT-1'},()=>'Alright, my friend. I will speak in English now.');
  assert.strictEqual(r.language,'en');assert.strictEqual(r.source,'cloud');
  ai=bodies.filter(x=>x.url.endsWith('/api/ai/reply')).pop().body;
  assert.strictEqual(ai.explicit_language,'en');assert.strictEqual(ai.reply_language,'en');
  h.setDashboardLanguage('bn');
  cloudReply='আমি বাংলায় উত্তর দিচ্ছি।';
  r=await h.reply('how is my condition',{patient_id:'PAT-1'},()=>'স্থানীয় বাংলা উত্তর');
  assert.strictEqual(r.language,'bn');assert.strictEqual(r.explicit_language,null);
  console.log('nova language tests passed');
})().catch(e=>{console.error(e);process.exit(1)});
