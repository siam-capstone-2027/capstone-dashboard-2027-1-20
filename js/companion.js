/* Companion AI engine - pure static, no backend, no API key.
   Persona: warm companion for the patient, not a caregiver.
   Safety: no diagnosis, no dose change, urgent symptoms escalate first. */
(function (global) {
  'use strict';
  var TYPO = { medcine:'medicine', batery:'battery', oxigen:'oxygen', conditon:'condition',
    oshud:'oshudh', osudh:'oshudh', tablt:'tablet', hert:'heart', temprature:'temperature',
    amblance:'ambulance', emargency:'emergency', halp:'help', plese:'please', kemon:'kemon' };
  function norm(s){ return String(s||'').toLowerCase().replace(/[?!.,;:'"()]/g,' ')
    .replace(/\s+/g,' ').trim().split(' ').map(function(w){return TYPO[w]||w;}).join(' '); }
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
    'Why did the sensor go to school? To learn how to keep an eye on its friend. Shall I tell another one?',
    'Why did the wheelchair smile? Because every day it rolls with a good friend like you. Shall I tell another one?',
    'What did the battery say to the motor? You give me energy, and I will keep you moving. Want another?',
    'Why did the ultrasonic sensor bring a map? It wanted to stay ahead of every obstacle. Another one?',
    'What is a wheelchair companion favourite subject? Motion with emotion. Shall I continue?',
    'Why did the heart-rate sensor stay calm? It knew how to take life one beat at a time. Want one more?',
    'What did the joystick say to the wheel? Let us turn this day in a happy direction. Another joke?',
    'Why did the temperature sensor wear sunglasses? It was feeling a little hot under pressure. Shall I tell another?',
    'What room does a smart wheelchair like best? The room with a clear path and good company. One more?',
    'Why did the reminder clock smile? It always knew the right time to help. Want another?'
  ];
  function Companion(phrases){
    if(phrases && phrases.length) buildIndex(phrases);
    this.pending = null; this.name = null; this.likes = [];
    this.lang = 'en'; this.turn = 0; this.lastTopic = null;
    this.vitals = { hr:75, spo2:97, temp:36.5 };
    this.medicine = { name:'Medicine A', time:'08:00' };
    this.alerts = []; this.variantCursor={}; this.lastReply=''; this.repeatCounts={};
  }
  Companion.prototype.choose=function(key, variants){
    var start=this.variantCursor[key]||0;
    for(var i=0;i<variants.length;i++){
      var idx=(start+i)%variants.length;
      if(variants[idx]!==this.lastReply || variants.length===1){ this.variantCursor[key]=idx+1; return variants[idx]; }
    }
    return variants[0];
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

  Companion.prototype.setContext=function(ctx){this.context=ctx||{};};
  Companion.prototype.projectAnswer=function(t){
    var ctx=this.context||{}; var role=ctx.role||'patient'; var patient=ctx.patient||'A';
    function any(words){return words.some(function(w){return t.indexOf(w)!==-1;});}
    if(any(['proteus','simulation','simulator','simulate'])) return 'The browser simulation and dashboard share the same readings. Proteus needs a bridge before this page can call it Live Connection. Without bridge messages, the correct state is Connection Lost.';
    if(any(['hardware','real chair','real wheelchair','sensor','max30102','mlx90614','mega','esp32','raspberry','pi 4','pi 5'])) return 'Mega owns safety, sensors and motors. Pi handles companion, reminders and dashboard logic. ESP32 is fallback alert and STOP only. MAX30102 and MLX90614 are prototype screening sensors, not clinical devices.';
    if(any(['doctor','caregiver','relative','family view','patient view','access','role','multiple patient','another patient'])) return 'Current view is '+role+' for Patient '+patient+'. Doctor sees full live readings. Patient sees simple support. Caregiver sees medicine and alerts. Family sees plain summary. Switching patient changes readings, medicine and AI context together.';
    if(any(['moving','stopped','motion','movement status','chair status','wheelchair status'])) return 'Current movement state is '+(ctx.motion||'Stationary')+'. Emergency stop wins first. Obstacle stop wins second. Fall-like motion and ESP32 fallback also block movement.';
    if(any(['offline','online','connected','connection','telemetry live','telemetry offline','active'])) return ctx.connected ? 'Live Connection means fresh data is arriving from '+(ctx.source||'the selected source')+'.' : 'Connection Lost means no fresh bridge data is arriving. Last readings must not be treated as current.';
    if(any(['battery','charge','charging'])) return 'Battery is shown on the dashboard. Below 20 percent is Battery Low in simulation. Please charge first before travel and keep speed limited.';
    if(any(['obstacle','ultrasonic','distance','blocked'])) return 'Front ultrasonic sensing supports obstacle stop as second priority. It is a safety layer, not full autonomous navigation proof.';
    if(any(['fall','tilt','shake','imu','mpu6050'])) return 'IMU support is extension evidence for tilt, shake and fall-like motion screening. It does not measure heart rate, SpO2 or blood pressure.';
    if(any(['accuracy','dataset','training','model','machine learning','ml','ai model'])) return 'Current datasets are simulated. Simulated accuracy is not patient proof. Real data needs consent, ethics clearance and de-identification before training claims.';
    if(any(['cost','price','budget','component','bom'])) return 'Component choice must match voltage, current, safety and prototype scale. Prototype motors must never be presented as person-carrying proof.';
    if(any(['supervisor','defense','faculty','presentation','report','chapter'])) return 'For faculty, separate simulated evidence, host tests, Proteus evidence, bench evidence and hardware evidence. Never claim a state that has no screenshot or test record.';
    if(any(['controller','motors','architecture','runs the ai','heartbeat','fallback'])) return 'Arduino Mega handles low-level safety and motors. Raspberry Pi 5 runs companion AI. If Pi heartbeat is lost, ESP32 fallback keeps safety control and movement stops.'; if(any(['diagnosis','screening','data real','real data'])) return 'Screening only, not diagnosis. Current records are simulated, not real individuals.'; return null;
  };
  Companion.prototype.reply = function(raw){
    var original = String(raw||''); var t = norm(original); this.turn++;
    var bn = isBangla(original); var rbn = !bn && isRomanBn(t);
    if(bn) this.lang='bn';
    var self=this;
    function R(text, action){ self.lastReply=text; return { text:text, action:action||null, status:self.status() }; }
    this.repeatCounts[t]=(this.repeatCounts[t]||0)+1;
    var repeatNo=this.repeatCounts[t];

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

    var project=this.projectAnswer(t); if(project) return R(project);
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
      return R('I cannot play music in this web demo yet. Music will come with the Raspberry Pi 5 speaker stage. Until then, shall I tell you a small joke or shall we talk for a while?');
    }
    if(has(t,['call my son','call my daughter','call my wife','call my husband','call my family','amar chele ke dako','amar meye ke dako','আমার ছেলেকে ডাকো'])){
      this.pending='family_update';
      return R('I cannot place a phone call by myself yet. Shall I queue a family update with your latest readings ('+this.vitalsText()+') so they know you want to talk?');
    }
    if(has(t,['turn left','turn right','go faster','go slower','go forward','go back','bame ghoro','dane ghoro','বামে ঘোরো','ডানে ঘোরো'])){
      return R('Voice driving is not switched on in this web demo, so the joystick stays in control. On the wheelchair, the Arduino Mega checks emergency stop first and obstacle second, and speed stays limited for safety.');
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
      case 'condition_check': {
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
        return R('Heart rate is beats per minute. SpO2 is an estimate of oxygen in the blood, shown as a percent. Temperature is body or skin heat depending on the sensor. In this prototype we watch heart rate 60 to 100, SpO2 90 to 100 percent and temperature 35.0 to 38.0 degrees. These are screening ranges, not clinical limits.');
      case 'stop_request':
        this.alerts.push('Stop requested');
        return R('Stop request sent to the Mega controller. Motors stop under hard safety rules. Emergency stop always stays first priority.','STOP');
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
        return R('Use the joystick slowly and keep clear space around the chair. Emergency stop is first priority and obstacle check is second on the Mega controller. Voice driving is a later stage.');
      case 'battery':
        return R('Please check the battery before a long journey. If it is low, charge first and avoid going far. The dashboard battery card shows the simulated level in this demo.');
      case 'obstacle':
        return R('If something is in front, the ultrasonic sensor should stop the chair. Obstacle check is second priority after emergency stop. Please keep the path clear and move slowly.');
      case 'identity': case 'assistant_info':
        return R('I am your wheelchair companion, built by Group 2027.1.20 at AIUB. I talk with you, remind medicine, watch screening readings and queue family updates. I am not a doctor and not a human.');
      case 'capabilities':
        return R('I can check your screening condition, remind medicine time, explain heart rate, SpO2 and temperature, talk with you when you feel lonely, queue family updates, and raise help alerts. Try asking me any of those.');
      case 'weather_general':
        return R('I cannot see live weather in this offline demo. Please look outside or ask family before going out, and take an umbrella if the sky looks dark.');
      case 'thanks':
        return R(this.choose('thanks',['You are most welcome, my friend. Helping you makes my day good too.','Anytime, my friend. I am glad I could help.','Dhonnobad for trusting me. I will stay beside you.','My pleasure. Your smile is enough thanks for me.']));
      case 'goodbye':
        return R('Allah Hafez, my friend. Rest well. I will be here when you return.');
      case 'daily_checkin':
        this.pending='day_check';
        return R('Daily check-in, my friend. Your readings are '+this.vitalsText()+', screening '+(this.status()==='normal'?'normal':'needs attention')+'. Next medicine is '+this.medicine.name+' at '+this.medicine.time+'. How is your day going so far?');
      case 'caregiver_summary': case 'notification':
        this.alerts.push('Family update queued');
        return R('Family update queued with your latest readings: '+this.vitalsText()+', screening '+(this.status()==='normal'?'normal':'needs attention')+'. This is a screening update, not a medical report.','FAMILY_UPDATE');
      case 'dashboard':
        return R('This dashboard shows your status cards, vitals simulator, alerts, medicine reminder and our chat. Faculty can change the vitals values and chat with me here.');
      case 'sensor_limits':
        return R('Our sensors are prototype grade, not clinical devices. MAX30102 gives heart rate and SpO2 estimate, and temperature may be skin temperature. Unusual values must always be rechecked properly.');
      case 'next_steps':
        return R('Next steps are real labelled data replacing simulated data, Raspberry Pi 5 voice hardware testing with microphone and speaker, and Mega to Pi 5 serial testing.');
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
      cost:'Cost matters for families. Our prototype component estimate is documented in the project cost analysis, and the final price depends on real parts. Faculty can ask the team for the sheet.',
      speed:'Speed stays limited for safety. Emergency stop is first and obstacle check is second, so the chair must always be able to stop in time.',
      exercise:'Gentle movement as the doctor allows is good. Please do not stand or exercise alone if balance is weak. Family or a physiotherapist should guide it.',
      game:'Games bring joy. Watching cricket or football with family can lift the mood. Which team do you support, my friend?',
      study:'Learning keeps the mind active. This wheelchair is a final-year capstone project by Group 2027.1.20 at AIUB, combining safe navigation and biomedical monitoring.',
      general:this.choose('unknownGeneral',['That is a good question, my friend. I do not have a detailed answer for that yet, but I can help right now with your condition ('+this.vitalsText()+'), medicine reminder at '+this.medicine.time+', family update, or just talk with you. Which one would help?','I am still learning that topic. Meanwhile, shall I check your readings, remind your medicine, or keep you company with a story?','Let us take it step by step. Tell me a little more about what you mean, and I will answer as closely as I can.','I do not want to guess wrongly. Give me one more detail, or choose condition, medicine, family update, or talk.'])
    };
    if(topic==='food'||topic==='doctor') this.pending='family_update';
    return R(answers[topic]);
  };

  global.Companion = Companion;
  if(typeof module !== 'undefined' && module.exports) module.exports = Companion;
})(typeof window !== 'undefined' ? window : globalThis);
