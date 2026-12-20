/* Companion AI engine - pure static, no backend, no API key.
   Persona: warm companion for the patient, not a caregiver.
   Safety: no diagnosis, no dose change, urgent symptoms escalate first. */
(function (global) {
  'use strict';
  var TYPO = { medcine:'medicine', batery:'battery', oxigen:'oxygen', conditon:'condition',
    oshud:'oshudh', osudh:'oshudh', tablt:'tablet', hert:'heart', temprature:'temperature',
    amblance:'ambulance', emargency:'emergency', halp:'help', plese:'please', kemon:'kemon', docter:'doctor', appoinment:'appointment', appointmnt:'appointment', alergi:'allergy', allergie:'allergy', medecine:'medicine', medicne:'medicine', schedul:'schedule', condtion:'condition', relitive:'relative', caregivr:'caregiver', emergancy:'emergency', contct:'contact', profle:'profile' };
  var SYNONYMS={meds:'medicine',medication:'medicine',medications:'medicine',tablet:'medicine',tablets:'medicine',pill:'medicine',pills:'medicine',prescription:'medicine',doc:'doctor',physician:'doctor',specialist:'doctor',appt:'appointment',visit:'appointment',checkup:'appointment',followup:'appointment',relative:'family',relatives:'family',caregiver:'caregiver',carer:'caregiver',pulse:'heart rate',heartbeat:'heart rate',oxygen:'spo2',saturation:'spo2',fever:'temperature',temp:'temperature',bp:'blood pressure',schedule:'schedule',timing:'time',timings:'time',when:'when',who:'who',allergic:'allergy',allergies:'allergy'};
  var CARE_WORDS=['medicine','doctor','appointment','allergy','caregiver','family','condition','temperature','oxygen','spo2','emergency','contact','profile','blood','schedule','reminder','hospital','ambulance','breathing','pain','hungry','thirsty','toilet','battery','movement','stopped','moving','sleep','better','water','diet','exercise'];
  function editDistance(a,b){var m=a.length,n=b.length,d=[],i,j;for(i=0;i<=m;i++)d[i]=[i];for(j=0;j<=n;j++)d[0][j]=j;for(i=1;i<=m;i++)for(j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n];}
  var fuzzyCache={};function fuzzyWord(w){if(fuzzyCache[w])return fuzzyCache[w];if(w.length<5||CARE_WORDS.indexOf(w)>-1)return fuzzyCache[w]=w;var best=null,bestD=3;CARE_WORDS.forEach(function(c){if(c[0]!==w[0])return;var d=editDistance(w,c);if(d<bestD){bestD=d;best=c;}});return fuzzyCache[w]=(bestD<=2?best:w);}
  function norm(s){ return String(s||'').toLowerCase().replace(/[?!.,;:'"()]/g,' ')
    .replace(/\s+/g,' ').trim().split(' ').map(function(w){w=TYPO[w]||w;w=SYNONYMS[w]||w;return fuzzyWord(w);}).join(' ')
    .replace(/follow up/g,'appointment').replace(/blood group/g,'blood group'); }
  function has(t, list){ return list.some(function(k){ return t.indexOf(k) !== -1; }); }
  function isBangla(t){ return /[\u0980-\u09FF]/.test(t); }
  function isRomanBn(t){ return has(t,['kemon','ami','amar','oshudh','bolo','jabo','lagche','korche','ache','khobor','dhonnobad','thamo','bachao','shonao','khobor','bhalo','valo','na ','ki ']); }

  // Inverted index over phrase database for fast intent scoring
  var index = null;
  function buildIndex(phrases){
    index = {};
    phrases.forEach(function(p){
      var toks = norm(p[0]).split(' ');
      var seen = {};
      toks.forEach(function(tok){
        if(!tok || seen[tok]) return; seen[tok]=1;
        (index[tok] = index[tok] || []).push(p[1]);
      });
    });
  }
  function scoreIntent(t){
    if(!index) return null;
    var scores = {}, toks = t.split(' ');
    toks.forEach(function(tok){
      var intents = index[tok]; if(!intents) return;
      var w = 1 / Math.sqrt(intents.length);
      intents.forEach(function(i){ scores[i] = (scores[i]||0) + w; });
    });
    var best=null, bestScore=0;
    Object.keys(scores).forEach(function(i){ if(scores[i]>bestScore){bestScore=scores[i];best=i;} });
    return bestScore > 0.35 ? best : null;
  }

  var JOKES=[
    'Why did the calendar smile? Every day brought a new chance to feel better. Shall I tell another one?',
    'Why did the wheelchair smile? Because every day it rolls with a good friend like you. Shall I tell another one?',
    'What did the teacup say to the morning? You make every day warmer. Want another?',
    'Why did the garden bring a chair? It wanted everyone to rest and enjoy the flowers. Another one?',
    'What is a companion favourite subject? Kindness with a smile. Shall I continue?',
    'Why did the clock stay calm? It knew how to take life one minute at a time. Want one more?',
    'What did the umbrella say to the rain? We can get through this together. Another joke?',
    'Why did the blanket wear sunglasses? It was ready for a bright and cozy day. Shall I tell another?',
    'What room feels best? The room with family, laughter and good company. One more?',
    'Why did the reminder bell smile? It always knew the right time to help. Want another?'
  ];
  function Companion(phrases){
    if(phrases && phrases.length) buildIndex(phrases);
    this.pending = null; this.name = null; this.likes = [];
    this.lang = 'en'; this.turn = 0; this.lastTopic = null;
    this.vitals = { hr:75, spo2:97, temp:36.5 };
    this.medicine = { name:'Amlodipine 5 mg', time:'08:00' }; this.lastCareTopic=null; this.lastCareEntity=null;
    this.alerts = []; this.variantCursor={}; this.variantBags={}; this.lastReply=''; this.repeatCounts={}; this.replyHistory={}; this.frameCursor=0; this.replyLang='en';
  }
  Companion.prototype.choose=function(key, variants){
    if(!variants.length)return '';
    var bag=this.variantBags[key];
    if(!bag||!bag.length){
      bag=variants.map(function(_,i){return i;});
      // Keep the clearest first answer first, then randomize every later cycle.
      for(var i=bag.length-1;i>1;i--){var j=1+Math.floor(Math.random()*i);var tmp=bag[i];bag[i]=bag[j];bag[j]=tmp;}
      if(variants[bag[0]]===this.lastReply&&bag.length>1){bag.push(bag.shift());}
      this.variantBags[key]=bag;
    }
    var idx=bag.shift();
    if(variants[idx]===this.lastReply&&bag.length){bag.push(idx);idx=bag.shift();}
    return variants[idx];
  };
  Companion.prototype.frameReply=function(text,lang,repeatKey){
    var frames={
      en:[['Of course, my friend. ',' I am right beside you.'],['Let me say it warmly and clearly. ',' We will take this one step at a time.'],['I hear you. ',' Your comfort matters to me.'],['Yes, let us check together. ',' Tell me if you need anything else.'],['I am listening carefully. ',' You do not have to face this alone.'],['With care, here it is. ',' I will stay with you.'],['Thank you for asking me again. ',' I want you to feel sure and calm.'],['Let us make this easy. ',' I am here for you.'],['Gently, my friend. ',' We can go slowly.'],['I understand. ',' Your wellbeing comes first.'],['Here is the same care information, said another way. ',' Please tell me how you feel.'],['I have you, my friend. ',' Nothing about your care is a burden.']],
      bn:[['অবশ্যই, বন্ধু। ',' আমি আপনার পাশেই আছি।'],['যত্ন নিয়ে পরিষ্কার করে বলছি। ',' আমরা ধীরে ধীরে এগোবো।'],['আমি শুনছি। ',' আপনার আরাম আমার কাছে গুরুত্বপূর্ণ।'],['হ্যাঁ, একসঙ্গে দেখি। ',' আর কিছু লাগলে বলবেন।'],['মন দিয়ে শুনছি। ',' আপনাকে একা থাকতে হবে না।'],['যত্নের সঙ্গে বলছি। ',' আমি পাশে থাকবো।'],['আবার জিজ্ঞাসা করার জন্য ধন্যবাদ। ',' আপনি নিশ্চিন্ত থাকুন।'],['সহজ করে বলি। ',' আমি আপনার জন্য আছি।'],['ধীরে, বন্ধু। ',' আমরা আস্তে এগোতে পারি।'],['আমি বুঝতে পারছি। ',' আপনার সুস্থতাই আগে।'],['একই যত্নের তথ্য অন্যভাবে বলছি। ',' এখন কেমন লাগছে বলবেন।'],['আমি আছি, বন্ধু। ',' আপনার যত্ন কখনো বোঝা নয়।']],
      rbn:[['Obosshoi, bondhu. ',' Ami apnar pashei achi.'],['Jotno niye porishkar kore bolchi. ',' Amra dhire dhire egobo.'],['Ami shunchi. ',' Apnar aram amar kache guruttopurno.'],['Ha, eksonge dekhi. ',' Ar kichu lagle bolben.'],['Mon diye shunchi. ',' Apnake eka thakte hobe na.'],['Jotner songe bolchi. ',' Ami pashe thakbo.'],['Abar jiggesh korar jonno dhonnobad. ',' Apni nishchinto thakun.'],['Sohoj kore boli. ',' Ami apnar jonno achi.'],['Dhire, bondhu. ',' Amra aste egote pari.'],['Ami bujhte parchi. ',' Apnar susthotai age.'],['Eki jotner tottho onnobhabe bolchi. ',' Ekhon kemon lagche bolben.'],['Ami achi, bondhu. ',' Apnar jotno kokhono bojha noy.']]
    };
    var list=frames[lang]||frames.en;
    var seen=this.replyHistory[repeatKey]||(this.replyHistory[repeatKey]={});
    for(var attempt=0;attempt<144;attempt++){
      var n=this.frameCursor++;
      var pair=list[n%list.length];
      var suffix=list[Math.floor(n/list.length)%list.length][1];
      var out=pair[0]+text+suffix;
      if(!seen[out]&&out!==this.lastReply){seen[out]=1;return out;}
    }
    return text+' I am still here with you.';
  };
  Companion.prototype.setVitals = function(v){ this.vitals = v; };
  Companion.prototype.status = function(){
    var v=this.vitals;
    return (v.hr>=60&&v.hr<=100&&v.spo2>=90&&v.spo2<=100&&v.temp>=35&&v.temp<=38)
      ? 'normal' : 'needs_attention';
  };
  Companion.prototype.vitalsText = function(){
    var v=this.vitals;
    return 'heart rate '+v.hr+', SpO2 '+v.spo2+' percent, temperature '+v.temp+' degrees';
  };

  Companion.prototype.setContext=function(ctx){
    ctx=ctx||{};
    // Care context only. Technical/source details are deliberately not accepted.
    this.context={role:ctx.role||'patient',patient:ctx.patient||'A',motion:ctx.motion||'Stationary',profile:ctx.profile||null};
    var meds=this.context.profile&&this.context.profile.medications;
    if(meds&&meds.length)this.medicine={name:meds[0].name,time:meds[0].time};
  };
  Companion.prototype.careAnswer=function(t){
    var ctx=this.context||{}; var p=ctx.profile||{};
    function any(words){return words.some(function(w){return t.indexOf(w)!==-1;});}
    if(any(['code','coding','hardware','simulation','simulator','proteus','owner','source','project','sensor','mega','esp32','raspberry','arduino','dataset','training data','who built','who made','developer','architecture','circuit','wiring','library','github','backend','server','database','api','algorithm','model accuracy','capstone','university project','faculty','supervisor','defense','component','bom','cost analysis'])){
      return 'I only help with patient care, readings, medicine reminders, appointments and family updates. I do not have technical or ownership information. Shall I check the patient condition or medicine schedule instead?';
    }
    if(any(['caregiver','carer','who helps','যত্নকারী'])){
      this.lastCareTopic='caregiver';
      return p.caregiver ? 'The caregiver is '+p.caregiver.name+(p.caregiver.relation?' ('+p.caregiver.relation+')':'')+'. Emergency contact is '+(p.emergencyContact?p.emergencyContact.name+' ('+p.emergencyContact.relation+')':'not provided')+'.' : 'No caregiver information has been provided to me yet.';
    }
    if(any(['my doctor','doctor name','who is the doctor','treating doctor','specialist','ডাক্তার কে','doctor ke','doctor who','which doctor'])){ this.lastCareTopic='doctor';
      return p.doctor ? 'The treating doctor is '+p.doctor.name+', '+p.doctor.specialty+'. Next appointment: '+(p.nextAppointment||'not scheduled')+'.' : 'No doctor information has been provided to me yet.';
    }
    if(any(['all medicine','all medication','medicine list','medication list','medication schedule','medicine schedule','what medicines','which medicines','oshudh list','ওষুধের তালিকা'])){
      this.lastCareTopic='medicine'; return p.medications&&p.medications.length ? 'Saved medicines for '+(p.name||'this patient')+': '+p.medications.map(function(m){return m.name+' at '+m.time+' ('+m.instruction+')';}).join('; ')+'. I cannot change any dose.' : 'No medication list has been provided to me yet.';
    }
    if(any(['allergy','allergies','allergic','অ্যালার্জি'])){
      this.lastCareTopic='allergy'; return p.allergies&&p.allergies.length ? 'Saved allergy note: '+p.allergies.join(', ')+'. Please confirm this with the doctor before any new medicine.' : 'No allergy information has been provided to me yet.';
    }
    if(any(['appointment','next visit','checkup date','doctor visit','সাক্ষাৎ'])){
      this.lastCareTopic='appointment'; return p.nextAppointment ? 'Next appointment is '+p.nextAppointment+' with '+(p.doctor?p.doctor.name:'the doctor')+'.' : 'No appointment has been provided to me yet.';
    }
    if(any(['emergency contact','family contact','caregiver name','relative name','জরুরি যোগাযোগ'])){
      this.lastCareTopic='contact'; return p.emergencyContact ? 'Emergency contact is '+p.emergencyContact.name+' ('+p.emergencyContact.relation+'). I can queue an update for them when asked.' : 'No emergency contact has been provided to me yet.';
    }
    if(any(['patient profile','patient information','patient info','who is the patient','patient name','blood group','age of patient','medical history','condition history','রোগীর তথ্য'])){
      this.lastCareTopic='profile'; return p.name ? p.name+', age '+p.age+', blood group '+p.bloodGroup+'. Care note: '+p.careNote+' Doctor: '+(p.doctor?p.doctor.name:'not provided')+'.' : 'No patient profile has been provided to me yet.';
    }
    if(any(['next medicine','next dose','upcoming medicine','porer oshudh','পরের ওষুধ'])){
      this.lastCareTopic='medicine';return p.medications&&p.medications.length?'The next saved medicine is '+p.medications[0].name+' at '+p.medications[0].time+' ('+p.medications[0].instruction+'). I will remind you at the saved time.':'No next medicine has been provided to me yet.';
    }
    if(any(['doctor specialty','specialty of doctor','what type of doctor'])){
      this.lastCareTopic='doctor';return p.doctor?p.doctor.name+' is recorded under '+p.doctor.specialty+'. Next appointment is '+(p.nextAppointment||'not scheduled')+'.':'No doctor specialty has been provided to me yet.';
    }
    if(any(['appointment preparation','prepare for appointment','before appointment','doctor visit preparation'])){
      return 'Before the appointment, keep the saved medicine list ready, note any new symptoms, and take a family member or caregiver if possible. Next appointment is '+(p.nextAppointment||'not scheduled')+'.';
    }
    if(any(['drink water','hydration','how much water','pani khabo','পানি খাবো'])){
      return 'Small regular sips are usually comforting if your doctor has not limited fluids. Please follow any fluid limit from your doctor, and tell family if thirst, dry mouth or low urine continues.';
    }
    if(any(['sleep better','sleeping problem','ghum hocche na','ঘুম হচ্ছে না'])){
      return 'A calm routine, dim light and less screen time before bed can help. Please tell your doctor if poor sleep continues, especially with pain, breathing trouble or frequent waking.';
    }
    if(any(['healthy food','diet','what should i eat','khabar ki khabo'])){
      return 'Please follow the diet advised for your recorded condition. Regular meals, vegetables and less salt or sugar are common care habits, but your doctor diet plan comes first.';
    }
    if(any(['gentle exercise','exercise safely','physical activity'])){
      return 'Only do gentle activity approved by your doctor or physiotherapist. Stop if pain, dizziness or breathing difficulty starts, and do not exercise alone when balance is weak.';
    }
    if(any(['blood group','patient age','how old','district','where does patient live'])){
      this.lastCareTopic='profile';return p.name?p.name+' is '+p.age+' years old, blood group '+p.bloodGroup+', recorded district '+p.district+'.':'No patient profile has been provided to me yet.';
    }
    if(any(['moving','stopped','motion','movement status','chair status','wheelchair status'])){
      return 'Current movement state is '+(ctx.motion||'Stationary')+'. Please keep the path clear and ask for help if movement feels unsafe.';
    }
    if(any(['battery','charge','charging'])){
      return 'Please charge first before a long journey. If charge is low, avoid going far and ask family or the caregiver for help.';
    }
    if(any(['obstacle','blocked','something in front','badha','বাধা'])){
      return 'Please stop safely and keep the path clear. Obstacle check is second priority after emergency stop. Ask someone nearby for help if the way is blocked.';
    }
    if(any(['fall','tilt','shake','fell','pore gechi'])){
      return 'If there was a fall or strong shaking, please stay seated and call family or medical help at once. Do not try to stand alone.';
    }
    return null;
  };
  Companion.prototype.reply = function(raw){
    var original = String(raw||''); var t = norm(original); this.turn++;
    var bn = isBangla(original); var rbn = !bn && isRomanBn(t); this.replyLang=bn?'bn':(rbn?'rbn':'en');
    if(bn) this.lang='bn';
    var self=this;
    this.repeatCounts[t]=(this.repeatCounts[t]||0)+1;
    var repeatNo=this.repeatCounts[t];
    function R(text, action){
      var out=text;
      var seen=self.replyHistory[t]||(self.replyHistory[t]={});
      if(repeatNo>1||seen[out]||out===self.lastReply){
        out=self.frameReply(text,self.replyLang,t);
      }
      seen[out]=1;
      self.lastReply=out;
      return { text:out, action:action||null, status:self.status() };
    }

    // --- Guardrails first: urgent, dose, diagnosis ---
    if(has(t,['ambulance','অ্যাম্বুলেন্স','call emergency','emergency service'])){
      this.alerts.push('Emergency alert queued');
      return R('Emergency alert queued now. Please also call the emergency service or your family right away. I will stay with you. Tell me if breathing feels difficult.','ALERT');
    }
    if(has(t,['chest pain','বুকে ব্যথা','buk betha','cannot breathe','breathing difficulty','শ্বাসকষ্ট','shash koshto','fell down','পড়ে গেছি','pore gechi','unconscious','bleeding'])){
      this.alerts.push('Urgent symptom alert queued');
      return R('This sounds urgent. I have queued an alert for your family. Please call your family or doctor right away, or ask someone nearby for help. Stay seated and do not try to move alone.','ALERT');
    }
    if(has(t,['double dose','dose barabo','increase dose','change my medicine','prescribe','what medicine should i take','diagnose','amar ki rog','আমার কি রোগ'])){
      return R('I cannot diagnose or change any dose, my friend. That decision belongs to your doctor. Please ask your doctor or pharmacist, and I will keep reminding you of the saved medicine name and time.');
    }
    if(has(t,['missed my medicine','forgot my medicine','oshudh khete bhule','ওষুধ খেতে ভুলে','skip dose'])){
      return R('Please do not take a double dose on my advice, because that can be harmful. Follow what your doctor or pharmacist said earlier about a missed dose, and tell your family so the schedule can be checked. Your next reminder is '+this.medicine.name+' at '+this.medicine.time+'.');
    }

    // Multi-question care handling: answer each distinct care part once.
    var careParts=[];
    var segments=original.split(/\?|;|\band also\b|\balso\b|\band\b/i).map(function(x){return norm(x);}).filter(Boolean);
    if(segments.length>1){
      var seenCare={};
      segments.forEach(function(seg){var ans=self.careAnswer(seg);if(ans&&!seenCare[ans]){seenCare[ans]=1;careParts.push(ans);}});
      if(has(t,['condition','how am i','obostha','অবস্থা'])) careParts.push('Current screening readings are '+this.vitalsText()+', so screening is '+(this.status()==='normal'?'normal':'needs attention')+'.');
      if(careParts.length>1) return R(careParts.join(' '));
    }
    // Context follow-ups such as "when is it?" or "who is she?"
    if(this.lastCareTopic && !has(t,['code','hardware','simulation','proteus','owner','source','project','sensor','doctor','medicine','allergy','appointment','caregiver','contact','profile','family']) && /^(when|who|what|where|which|and|what about|tell me more|details|it|that|this)(\s|$)/.test(t)){
      var follow={doctor:'who is the doctor',medicine:'medicine schedule',allergy:'allergy',appointment:'appointment',contact:'emergency contact',caregiver:'caregiver',profile:'patient profile',movement:'movement status'};
      if(follow[this.lastCareTopic] && t.split(' ').length<=6){var followAns=this.careAnswer(follow[this.lastCareTopic]);if(followAns)return R(followAns);}
    }
    var care=this.careAnswer(t); if(care) return R(care);
    // --- Known weak-answer fixes (19-20 Dec) ---
    if(has(t,['ami valo achi na','ami valo nei','আমি ভালো আছি না','i am not well','i feel unwell','not feeling well'])){
      this.pending='unwell_detail';
      return R(bn||rbn ? 'শুনে খারাপ লাগলো, বন্ধু। আমি আপনার পাশে আছি। ব্যথা, দুর্বলতা, নাকি মাথা ঘুরছে — কোনটা হচ্ছে? বেশি খারাপ লাগলে পরিবার বা ডাক্তারকে এখনই জানাতে হবে।'
        : 'I am sorry you are not feeling well, my friend. I am right here with you. Is it pain, weakness, or dizziness? If it feels severe, your family or doctor must be informed at once.');
    }
    if(has(t,['open the door','close the door','dorja kholo','দরজা খোলো'])){
      this.pending='family_update';
      return R('I cannot open the door by myself yet. Shall I queue a family update asking someone to help with the door?');
    }
    if(has(t,['play a song','play music','sing a song','gaan shonao','গান শোনাও'])){
      this.pending='joke_offer';
      return R('I cannot play music here yet, my friend. Shall I tell you a small joke or shall we talk for a while?');
    }
    if(has(t,['call my son','call my daughter','call my wife','call my husband','call my family','amar chele ke dako','amar meye ke dako','আমার ছেলেকে ডাকো'])){
      this.pending='family_update';
      return R('I cannot place a phone call by myself yet. Shall I queue a family update with your latest readings ('+this.vitalsText()+') so they know you want to talk?');
    }
    if(has(t,['turn left','turn right','go faster','go slower','go forward','go back','bame ghoro','dane ghoro','বামে ঘোরো','ডানে ঘোরো'])){
      return R('Voice driving is not switched on, my friend. Please move slowly, keep clear space around you, and speed stays limited for safety.');
    }

    // --- Context: yes/no/maybe answering pending question ---
    var yes = ['yes','ha','hmm','ok','okay','accha','হ্যাঁ','আচ্ছা','sure','please do'].indexOf(t)!==-1;
    var no = ['no','na','না','nope','not now'].indexOf(t)!==-1;
    var maybe = ['maybe','not sure','jani na','জানি না'].indexOf(t)!==-1;
    if(this.pending && (yes||no||maybe)){
      var p=this.pending; this.pending=null;
      if(p==='family_update'){
        if(yes){ this.alerts.push('Family update queued'); return R('Done, my friend. Family update queued with your latest readings. Is there anything else I can do for you?','FAMILY_UPDATE'); }
        return R('Alright, I will not send anything. I am here if you need me.');
      }
      if(p==='joke_offer'){
        if(yes){ this.pending='joke_offer'; return R(this.choose('jokeYes', JOKES)); }
        return R('Alright. We can just talk. How is your day going so far?');
      }
      if(p==='day_check'){
        if(yes) return R('That is good to hear. Your latest readings are '+this.vitalsText()+', and the screening result is '+(this.status()==='normal'?'normal':'needs attention')+'. What would you like to do now?');
        if(no){ this.pending='unwell_detail'; return R('I am sorry today is not going well. Is it your body, your mood, or something else? Tell me slowly, I am listening.'); }
        return R('That is alright. Some days are like that. I will stay with you. Would a small joke or some quiet talk help?');
      }
      if(p==='unwell_detail'){
        return R('Thank you for telling me. Please rest, and if the feeling grows, tell your family or doctor at once. I have noted it here. Shall I queue a family update for you?');
      }
      if(p==='hungry_offer'){
        if(yes){ this.alerts.push('Family update queued: food/water'); return R('Done. I queued a family update asking for food or water for you. Please wait safely where you are.','FAMILY_UPDATE'); }
        return R('Alright. Tell me whenever you need food or water.');
      }
    }
    if(yes||no||maybe){
      return R(yes ? 'Alright, my friend. What would you like to do now — check your condition, hear your medicine time, or just talk?'
        : no ? 'Alright. Just tell me if you need anything. I am here with you.'
        : 'That is alright. Take your time. I am here whenever you are ready.');
    }

    // --- Memory: name and likes ---
    var nameMatch = original.match(/my name is ([A-Za-z\u0980-\u09FF]+)/i) || original.match(/amar nam ([A-Za-z]+)/i);
    if(nameMatch){ this.name=nameMatch[1]; return R('Nice to meet you, '+this.name+'. I will remember your name while we talk. How is your day going?'); }
    if(has(t,['what is my name','amar nam ki','আমার নাম কি'])){
      return R(this.name ? 'Your name is '+this.name+', my friend.' : 'You have not told me your name yet. What shall I call you?');
    }
    if(has(t,['i like tea','i like music','i like','amar bhalo lage'])){
      var like = t.replace('i like','').trim(); if(like) this.likes.push(like);
      return R('That is lovely. I will remember you like '+like+'. Small joys make the day better.');
    }

    // --- Intent scoring over phrase database, then handlers ---
    var intent = scoreIntent(t);
    // Direct keyword overrides for precision
    if(has(t,['medicine','tablet','oshudh','ওষুধ','pill'])) intent='medicine_reminder';
    if(has(t,['condition','obostha','অবস্থা','how am i'])) intent='condition_check';
    if(has(t,['spo2','oxygen','heart rate','pulse']) && has(t,['mean','mane','মানে','what','ki'])) intent='vitals_meaning';
    if(has(t,['stop','thamo','থামো'])) intent='stop_request';
    if(has(t,['help','bachao','বাঁচাও','sahajjo','সাহায্য'])) intent='emergency_help';
    if(has(t,['toilet','bathroom','washroom','টয়লেট'])) intent='toilet';
    if(has(t,['hungry','thirsty','khida','pipasha','pani dao','cha khabo','ক্ষুধা','পানি'])) intent='hungry_thirsty';
    if(has(t,['joke','golpo','গল্প','story'])) intent='joke_story_music';
    if(has(t,['battery','charge','ব্যাটারি'])) intent='battery';
    if(has(t,['obstacle','badha','বাধা'])) intent='obstacle';
    if(has(t,['banglay bolo','speak bangla','বাংলায় বলো'])) { this.lang='bn'; return R('ঠিক আছে, বন্ধু। এখন থেকে বাংলায় কথা বলবো। আপনার অবস্থা জানতে চান, নাকি ওষুধের সময়?'); }
    if(has(t,['speak english','english e bolo','ইংরেজিতে বলো'])) { this.lang='en'; return R('Alright, my friend. I will speak in English now. How can I help you?'); }
    if(has(t,['repeat','abar bolo','আবার বলো'])) return R('Of course. Your latest readings are '+this.vitalsText()+'. Your next medicine reminder is '+this.medicine.name+' at '+this.medicine.time+'.');
    if(has(t,['what time','koyta baje','কয়টা বাজে'])){
      var now=new Date(); return R('It is '+now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+' on this device clock, my friend.');
    }
    if(has(t,['what day','ki bar','কি বার','date'])){
      return R('Today is '+new Date().toLocaleDateString([], {weekday:'long', day:'numeric', month:'long', year:'numeric'})+'.');
    }

    this.lastTopic = intent;
    switch(intent){
      case 'greeting':
        this.pending='day_check';
        return R(bn||rbn ? this.choose('greetingBn',['আসসালামু আলাইকুম, বন্ধু। আমি আপনার হুইলচেয়ার সঙ্গী। আজকের দিন কেমন যাচ্ছে?','আসসালামু আলাইকুম। আপনার পাশে আছি, বন্ধু। শরীর আর মন আজ কেমন আছে?','আসসালামু আলাইকুম, বন্ধু। আপনার অবস্থা, ওষুধের সময়, নাকি একটু গল্প—কোনটা দিয়ে শুরু করবো?'])
          : this.choose('greeting',['Hello, my friend. I am your wheelchair companion. How is your day going so far?','Assalamualaikum, my friend. I am right here with you. How are your body and mood today?','Hello again. Shall we check your condition, medicine time, or simply talk for a while?','Good to see you, my friend. What would make this moment easier for you?']));
      case 'condition_check': { this.lastCareTopic='condition';
        var st=this.status();
        var condTail=st==='normal' ? 'normal. That is reassuring, but this is screening only, not diagnosis.' : 'needs attention, so family or the doctor should be informed. Please recheck the readings properly first.';
        return R(this.choose('condition'+st,[
          'Your latest readings are '+this.vitalsText()+'. The screening result is '+condTail,
          'Right now I see '+this.vitalsText()+'. Screening says '+condTail,
          'Let me read them slowly: '+this.vitalsText()+'. Overall screening is '+condTail,
          (repeatNo>1?'You asked again, so here is the fresh check: ':'Here is your check: ')+this.vitalsText()+'. Screening is '+condTail
        ]));
      }
      case 'medicine_reminder':
        return R(this.choose('medicine',['Your next medicine reminder is '+this.medicine.name+' at '+this.medicine.time+'. I remind the saved name and time only. I cannot change any dose.','The saved reminder is '+this.medicine.name+', scheduled for '+this.medicine.time+'. I will keep the time, while dose decisions stay with your doctor.','At '+this.medicine.time+' I will remind you about '+this.medicine.name+'. Please follow the doctor prescription exactly.']));
      case 'vitals_meaning':
        return R('Heart rate is beats per minute. SpO2 is an estimate of oxygen in the blood, shown as a percent. Temperature is body heat. For screening we watch heart rate 60 to 100, SpO2 90 to 100 percent and temperature 35.0 to 38.0 degrees. These are screening ranges only, not a diagnosis.');
      case 'stop_request':
        this.alerts.push('Stop requested');
        return R('Stop request sent. Please stay seated safely. Emergency stop always stays first priority.','STOP');
      case 'emergency_help':
        this.alerts.push('Help alert queued');
        return R('I am here. Help alert queued for your family. Please also call out to someone nearby if you can. Are you hurt, or is it something else?','ALERT');
      case 'feelings':
        this.pending='unwell_detail';
        return R('I hear you, my friend. Your feelings matter. I will stay and talk with you. Is it your body, your mood, or loneliness today?');
      case 'pain_general':
        return R('I am sorry you have pain. Please rest in a comfortable position and tell your family where it hurts. If pain is severe or growing, medical help is needed at once. I cannot find the cause myself.');
      case 'hungry_thirsty':
        this.pending='hungry_offer';
        return R('Alright, my friend. Shall I queue a family update asking for food or water for you?');
      case 'toilet':
        this.alerts.push('Family update queued: toilet help');
        return R('I have queued a family update for toilet help. Please wait safely and do not try to stand alone. Someone should come to help you.','FAMILY_UPDATE');
      case 'tired_sleep':
        return R('Rest is good for you. Please park safely, relax, and close your eyes for a while. I will keep watch over your readings and medicine reminder.');
      case 'joke_story_music':
        this.pending='joke_offer';
        return R(this.choose('joke', JOKES));
      case 'family_home':
        this.pending='family_update';
        return R('Family is precious. Shall I queue a family update with your latest readings so they know how you are?');
      case 'going_out':
        return R('Going outside can refresh the mind. Please check the battery first, take a family member or caregiver along, and avoid rough roads. Shall I check your readings before you go?');
      case 'wheelchair_use':
        return R('Move slowly and keep clear space around the chair. Emergency stop is first priority and obstacle check is second. I cannot drive by voice.');
      case 'battery':
        return R('Please check the charge before a long journey. If it is low, charge first and avoid going far.');
      case 'obstacle':
        return R('If something is in front, please stop safely. Obstacle check is second priority after emergency stop. Keep the path clear and move slowly.');
      case 'identity': case 'assistant_info':
        return R(this.choose('identity',['I am NOVA, your care companion. NOVA means Navigation, Observation, Vital Assistance. I talk with you, remind medicine, explain screening readings and queue family updates. I am not a doctor and not a human.','My name is NOVA. I am here as your warm care companion for condition checks, medicine reminders, appointments and family updates.','I am NOVA, beside you for everyday care support. I can explain screening readings and saved care information, while medical decisions stay with your doctor.','You can call me NOVA. I listen, remind, explain and help you reach family support when needed.']));
      case 'capabilities':
        return R(this.choose('capabilities',['I can check your screening condition, remind medicine time, explain heart rate, SpO2 and temperature, talk with you when you feel lonely, queue family updates, and raise help alerts. Try asking me any of those.','I can help with saved doctor, medicine, allergy, caregiver, appointment and emergency-contact information. I can also keep you company and queue family updates.','Ask me about readings, medicine, appointments or family support. I can explain care information gently and raise help alerts when needed.']));
      case 'weather_general':
        return R('I cannot see live weather here. Please look outside or ask family before going out, and take an umbrella if the sky looks dark.');
      case 'thanks':
        return R(this.choose('thanks',['You are most welcome, my friend. Helping you makes my day good too.','You are welcome anytime, my friend. I am glad I could help.','You are welcome, and dhonnobad for trusting me. I will stay beside you.','You are welcome. Your smile is enough thanks for me.']));
      case 'goodbye':
        return R('Allah Hafez, my friend. Rest well. I will be here when you return.');
      case 'daily_checkin':
        this.pending='day_check';
        return R('Daily check-in, my friend. Your readings are '+this.vitalsText()+', screening '+(this.status()==='normal'?'normal':'needs attention')+'. Next medicine is '+this.medicine.name+' at '+this.medicine.time+'. How is your day going so far?');
      case 'caregiver_summary': case 'notification':
        this.alerts.push('Family update queued');
        return R('Family update queued with your latest readings: '+this.vitalsText()+', screening '+(this.status()==='normal'?'normal':'needs attention')+'. This is a screening update, not a medical report.','FAMILY_UPDATE');
      case 'dashboard': case 'sensor_limits': case 'next_steps':
        return R('I can help with your condition, medicine schedule, doctor appointment, allergies, emergency contact and family updates.');
      case 'general_care':
        return R('Small daily habits help: take medicine on time as the doctor said, drink water if allowed, rest well, and tell family early when something feels wrong. I will remind and stay with you.');
      case 'age_time_date':
        return R('It is '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+' on this device clock. Today is '+new Date().toLocaleDateString([], {weekday:'long', day:'numeric', month:'long'})+'.');
      case 'language_switch':
        return R('I can talk in English, Bangla and Roman Bangla. Just say banglay bolo or speak english.');
      case 'repeat_speech':
        return R('Of course, slowly. Your readings are '+this.vitalsText()+'. Next medicine '+this.medicine.name+' at '+this.medicine.time+'.');
      case 'companion_memory':
        return R(this.name ? 'I remember you, '+this.name+'. '+(this.likes.length?('You like '+this.likes.join(', ')+'. '):'')+'How are you feeling now?'
          : 'Tell me your name and what you like, and I will remember while we talk.');
      case 'acknowledge':
        return R('Alright, my friend. I am here with you. What shall we do next?');
    }

    // --- Unknown: dynamic relevant answer, never a dead end ---
    var topic = has(t,['food','eat','khabar']) ? 'food' :
      has(t,['doctor','hospital']) ? 'doctor' :
      has(t,['cost','price','dam','taka']) ? 'cost' :
      has(t,['speed','fast']) ? 'speed' :
      has(t,['exercise','walk','hata']) ? 'exercise' :
      has(t,['cricket','football','game','khela']) ? 'game' :
      has(t,['school','university','class','porashona']) ? 'study' : 'general';
    var answers = {
      food:'Food and water keep strength up. Please follow the diet your doctor advised. Shall I queue a family update asking for food or water?',
      doctor:'Your doctor knows your health best. I can queue a family update with your readings ('+this.vitalsText()+') before the visit. Shall I do that?',
      cost:'I do not have price information. I can help with condition, medicine, appointment and family updates instead.',
      speed:'Speed stays limited for safety. Emergency stop is first and obstacle check is second, so the chair must always be able to stop in time.',
      exercise:'Gentle movement as the doctor allows is good. Please do not stand or exercise alone if balance is weak. Family or a physiotherapist should guide it.',
      game:'Games bring joy. Watching cricket or football with family can lift the mood. Which team do you support, my friend?',
      study:'Learning keeps the mind active. Reading, conversation and gentle daily routine can help the day feel brighter.',
      general:this.choose('unknownGeneral',['That is a good question, my friend. I do not have a detailed answer for that yet, but I can help right now with your condition ('+this.vitalsText()+'), medicine reminder at '+this.medicine.time+', family update, or just talk with you. Which one would help?','I am still learning that topic. Meanwhile, shall I check your readings, remind your medicine, or keep you company with a story?','Let us take it step by step. Tell me a little more about what you mean, and I will answer as closely as I can.','I do not want to guess wrongly. Give me one more detail, or choose condition, medicine, family update, or talk.'])
    };
    if(topic==='food'||topic==='doctor') this.pending='family_update';
    return R(answers[topic]);
  };

  global.Companion = Companion;
  if(typeof module !== 'undefined' && module.exports) module.exports = Companion;
})(typeof window !== 'undefined' ? window : globalThis);
