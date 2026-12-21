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


  function explicitLanguage(raw){
    var text=' '+String(raw||'').toLowerCase().replace(/[?!.,;:'"()]/g,' ').replace(/\s+/g,' ').trim()+' ';
    var found=[];
    function scan(lang,patterns){patterns.forEach(function(re){var m=re.exec(text);if(m)found.push({lang:lang,index:m.index});});}
    scan('en',[
      /\b(?:please\s+)?(?:speak|talk|reply|answer|respond|write|chat|communicate|use|switch|change)(?:\s+to\s+me|\s+with\s+me)?\s+(?:in\s+|to\s+)?english\b/,
      /\benglish\s+(?:e|te|in)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b/,
      /\b(?:ingreji|ingrejite|ingreji\s+te|english)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b/,
      /ইংরেজিতে\s+(?:কথা\s+)?(?:বলো|বলুন|উত্তর\s+দাও|উত্তর\s+দিন)/,
      /^\s*(?:please\s+)?(?:only\s+)?english(?:\s+please)?\s*$/
    ]);
    scan('bn',[
      /\b(?:please\s+)?(?:speak|talk|reply|answer|respond|write|chat|communicate|use|switch|change)(?:\s+to\s+me|\s+with\s+me)?\s+(?:in\s+|to\s+)?(?:bangla|bengali)\b/,
      /\b(?:banglay|bangla\s+te|bangla\s+e|bengali\s+te|bengali\s+e)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b/,
      /\b(?:bangla|bengali)\s+(?:kotha\s+)?(?:bolo|bolun|reply\s+dao|answer\s+dao|uttor\s+dao)\b/,
      /বাংলা(?:য়|তে)\s+(?:কথা\s+)?(?:বলো|বলুন|উত্তর\s+দাও|উত্তর\s+দিন)/,
      /^\s*(?:please\s+)?(?:only\s+)?(?:bangla|bengali)(?:\s+please)?\s*$/
    ]);
    if(!found.length)return null;
    found.sort(function(a,b){return b.index-a.index;});
    return found[0].lang;
  }
  var BN_PHRASES=[
    ['Why did the calendar smile? Every day brought a new chance to feel better. Shall I tell another one?','ক্যালেন্ডার কেন হাসলো? প্রতিটি দিনই ভালো থাকার নতুন সুযোগ নিয়ে আসে। আরেকটা বলবো?'],
    ['Why did the wheelchair smile? Because every day it rolls with a good friend like you. Shall I tell another one?','হুইলচেয়ার কেন হাসলো? কারণ প্রতিদিন সে আপনার মতো ভালো বন্ধুর সঙ্গে চলে। আরেকটা বলবো?'],
    ['What did the teacup say to the morning? You make every day warmer. Want another?','চায়ের কাপ সকালকে কী বললো? তুমি প্রতিটি দিনকে আরও উষ্ণ করে দাও। আরেকটা শুনবেন?'],
    ['Why did the garden bring a chair? It wanted everyone to rest and enjoy the flowers. Another one?','বাগান কেন চেয়ার আনলো? সে চেয়েছিল সবাই বসে বিশ্রাম নিক আর ফুল উপভোগ করুক। আরেকটা?'],
    ['What is a companion favourite subject? Kindness with a smile. Shall I continue?','সঙ্গীর প্রিয় বিষয় কী? হাসিমুখে দয়া। আরও বলবো?'],
    ['Why did the clock stay calm? It knew how to take life one minute at a time. Want one more?','ঘড়ি কেন শান্ত থাকলো? সে জানতো, জীবনকে এক মিনিট করে এগিয়ে নিতে হয়। আরেকটা শুনবেন?'],
    ['What did the umbrella say to the rain? We can get through this together. Another joke?','ছাতা বৃষ্টিকে কী বললো? আমরা একসঙ্গে এটা পার হয়ে যাবো। আরেকটা মজার কথা?'],
    ['Why did the blanket wear sunglasses? It was ready for a bright and cozy day. Shall I tell another?','কম্বল কেন সানগ্লাস পরলো? সে উজ্জ্বল আর আরামদায়ক দিনের জন্য তৈরি ছিল। আরেকটা বলবো?'],
    ['What room feels best? The room with family, laughter and good company. One more?','কোন ঘরটা সবচেয়ে ভালো লাগে? যেখানে পরিবার, হাসি আর ভালো সঙ্গ থাকে। আরেকটা?'],
    ['Why did the reminder bell smile? It always knew the right time to help. Want another?','রিমাইন্ডার ঘণ্টা কেন হাসলো? সে সবসময় সাহায্যের ঠিক সময়টা জানতো। আরেকটা শুনবেন?'],
    ['I only help with patient care, readings, medicine reminders, appointments and family updates. I do not have technical or ownership information. Shall I check the patient condition or medicine schedule instead?','আমি শুধু রোগীর যত্ন, শারীরিক তথ্য, ওষুধের রিমাইন্ডার, ডাক্তারের সাক্ষাৎ আর পরিবারকে জানানো নিয়ে সাহায্য করি। আমার কাছে কারিগরি বা মালিকানা সংক্রান্ত তথ্য নেই। তার বদলে রোগীর অবস্থা বা ওষুধের সময় দেখবো?'],
    ['Emergency alert queued now. Please also call the emergency service or your family right away. I will stay with you. Tell me if breathing feels difficult.','জরুরি সতর্কতা এখনই পাঠানোর জন্য রাখা হয়েছে। অনুগ্রহ করে এখনই জরুরি সেবা বা পরিবারকে ফোন করুন। আমি আপনার পাশে থাকবো। শ্বাস নিতে কষ্ট হলে বলবেন।'],
    ['This sounds urgent. I have queued an alert for your family. Please call your family or doctor right away, or ask someone nearby for help. Stay seated and do not try to move alone.','এটা জরুরি মনে হচ্ছে। পরিবারের জন্য সতর্কতা পাঠানোর ব্যবস্থা করেছি। অনুগ্রহ করে এখনই পরিবার বা ডাক্তারকে ফোন করুন, অথবা কাছের কাউকে সাহায্য করতে বলুন। বসে থাকুন, একা নড়াচড়া করার চেষ্টা করবেন না।'],
    ['I cannot diagnose or change any dose, my friend. That decision belongs to your doctor. Please ask your doctor or pharmacist, and I will keep reminding you of the saved medicine name and time.','আমি রোগ নির্ণয় করতে বা ওষুধের ডোজ বদলাতে পারি না, বন্ধু। এই সিদ্ধান্ত আপনার ডাক্তারের। অনুগ্রহ করে ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞাসা করুন। আমি সংরক্ষিত ওষুধের নাম আর সময় মনে করিয়ে দেবো।'],
    ['Please do not take a double dose on my advice, because that can be harmful. Follow what your doctor or pharmacist said earlier about a missed dose, and tell your family so the schedule can be checked.','আমার কথায় দ্বিগুণ ডোজ খাবেন না, এতে ক্ষতি হতে পারে। ওষুধ বাদ গেলে ডাক্তার বা ফার্মাসিস্ট আগে যা বলেছেন, সেটাই মানুন। পরিবারকেও জানান, যাতে সময়সূচি আবার দেখে নেওয়া যায়।'],
    ['I cannot open the door by myself yet. Shall I queue a family update asking someone to help with the door?','আমি এখনো নিজে দরজা খুলতে পারি না। পরিবারকে জানিয়ে দরজার ব্যাপারে সাহায্য চাইবো?'],
    ['I cannot play music here yet, my friend. Shall I tell you a small joke or shall we talk for a while?','আমি এখনো এখানে গান বাজাতে পারি না, বন্ধু। ছোট্ট একটা মজার কথা বলবো, নাকি কিছুক্ষণ গল্প করবো?'],
    ['Voice driving is not switched on, my friend. Please move slowly, keep clear space around you, and speed stays limited for safety.','কণ্ঠ দিয়ে চালানোর ব্যবস্থা চালু নেই, বন্ধু। অনুগ্রহ করে ধীরে চলুন, চারপাশে ফাঁকা জায়গা রাখুন। নিরাপত্তার জন্য গতিও সীমিত থাকে।'],
    ['Done, my friend. Family update queued with your latest readings. Is there anything else I can do for you?','হয়ে গেছে, বন্ধু। আপনার সর্বশেষ তথ্যসহ পরিবারকে জানানোর ব্যবস্থা করেছি। আর কিছু করে দিতে পারি?'],
    ['Alright, I will not send anything. I am here if you need me.','ঠিক আছে, কিছু পাঠাবো না। দরকার হলে আমি আছি।'],
    ['Alright. We can just talk. How is your day going so far?','ঠিক আছে। আমরা শুধু গল্পই করতে পারি। আজকের দিন কেমন যাচ্ছে?'],
    ['I am sorry today is not going well. Is it your body, your mood, or something else? Tell me slowly, I am listening.','শুনে খারাপ লাগলো, আজ দিনটা ভালো যাচ্ছে না। শরীর, মন, নাকি অন্য কিছু? ধীরে বলুন, আমি শুনছি।'],
    ['That is alright. Some days are like that. I will stay with you. Would a small joke or some quiet talk help?','ঠিক আছে। কোনো কোনো দিন এমনই হয়। আমি আপনার পাশে থাকবো। ছোট্ট মজার কথা, নাকি শান্তভাবে গল্প করলে ভালো লাগবে?'],
    ['Thank you for telling me. Please rest, and if the feeling grows, tell your family or doctor at once. I have noted it here. Shall I queue a family update for you?','আমাকে জানানোর জন্য ধন্যবাদ। অনুগ্রহ করে বিশ্রাম নিন। অস্বস্তি বাড়লে এখনই পরিবার বা ডাক্তারকে জানাবেন। আমি এখানে লিখে রেখেছি। পরিবারকে জানিয়ে দেবো?'],
    ['Done. I queued a family update asking for food or water for you. Please wait safely where you are.','হয়ে গেছে। আপনার জন্য খাবার বা পানি চেয়ে পরিবারকে জানানোর ব্যবস্থা করেছি। অনুগ্রহ করে নিরাপদে যেখানে আছেন সেখানেই অপেক্ষা করুন।'],
    ['Alright. Tell me whenever you need food or water.','ঠিক আছে। খাবার বা পানি লাগলে বলবেন।'],
    ['Alright, my friend. What would you like to do now — check your condition, hear your medicine time, or just talk?','ঠিক আছে, বন্ধু। এখন কী করতে চান—অবস্থা দেখবেন, ওষুধের সময় শুনবেন, নাকি শুধু গল্প করবেন?'],
    ['Alright. Just tell me if you need anything. I am here with you.','ঠিক আছে। কিছু লাগলে শুধু বলবেন। আমি আপনার পাশে আছি।'],
    ['That is alright. Take your time. I am here whenever you are ready.','ঠিক আছে। সময় নিন। আপনি প্রস্তুত হলেই আমি আছি।'],
    ['You have not told me your name yet. What shall I call you?','আপনি এখনো আপনার নাম বলেননি। আপনাকে কী বলে ডাকবো?'],
    ['Small joys make the day better.','ছোট ছোট আনন্দেই দিনটা ভালো হয়ে ওঠে।'],
    ['Hello, my friend. I am your wheelchair companion. How is your day going so far?','আসসালামু আলাইকুম, বন্ধু। আমি আপনার হুইলচেয়ার সঙ্গী। আজকের দিন কেমন যাচ্ছে?'],
    ['Assalamualaikum, my friend. I am right here with you. How are your body and mood today?','আসসালামু আলাইকুম, বন্ধু। আমি আপনার পাশেই আছি। আজ শরীর আর মন কেমন আছে?'],
    ['Hello again. Shall we check your condition, medicine time, or simply talk for a while?','আবার দেখা হলো। আপনার অবস্থা দেখবো, ওষুধের সময় বলবো, নাকি কিছুক্ষণ গল্প করবো?'],
    ['Good to see you, my friend. What would make this moment easier for you?','আপনাকে দেখে ভালো লাগলো, বন্ধু। এই মুহূর্তটা আপনার জন্য কীভাবে সহজ করতে পারি?'],
    ['normal. That is reassuring, but this is screening only, not diagnosis.','স্বাভাবিক। এটা আশ্বস্ত হওয়ার মতো, তবে এটা শুধু প্রাথমিক পরীক্ষা, রোগ নির্ণয় নয়।'],
    ['needs attention, so family or the doctor should be informed. Please recheck the readings properly first.','মনোযোগ দরকার, তাই পরিবার বা ডাক্তারকে জানানো উচিত। অনুগ্রহ করে আগে তথ্যগুলো ঠিকভাবে আবার পরীক্ষা করুন।'],
    ['Heart rate is beats per minute. SpO2 is an estimate of oxygen in the blood, shown as a percent. Temperature is body heat. For screening we watch heart rate 60 to 100, SpO2 90 to 100 percent and temperature 35.0 to 38.0 degrees. These are screening ranges only, not a diagnosis.','হৃদস্পন্দন মানে প্রতি মিনিটে হৃদয় কতবার স্পন্দিত হচ্ছে। এসপিও২ হলো রক্তে অক্সিজেনের আনুমানিক মাত্রা, শতাংশে দেখানো হয়। তাপমাত্রা হলো শরীরের তাপ। প্রাথমিক পরীক্ষায় আমরা হৃদস্পন্দন ৬০ থেকে ১০০, এসপিও২ ৯০ থেকে ১০০ শতাংশ আর তাপমাত্রা ৩৫.০ থেকে ৩৮.০ ডিগ্রি দেখি। এগুলো শুধু প্রাথমিক সীমা, রোগ নির্ণয় নয়।'],
    ['Stop request sent. Please stay seated safely. Emergency stop always stays first priority.','থামানোর অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে নিরাপদে বসে থাকুন। জরুরি থামানো সবসময় সবার আগে।'],
    ['I am here. Help alert queued for your family. Please also call out to someone nearby if you can. Are you hurt, or is it something else?','আমি আছি। পরিবারের জন্য সাহায্যের সতর্কতা পাঠানোর ব্যবস্থা করেছি। পারলে কাছের কাউকেও ডাকুন। আপনি আঘাত পেয়েছেন, নাকি অন্য কিছু হয়েছে?'],
    ['I hear you, my friend. Your feelings matter. I will stay and talk with you. Is it your body, your mood, or loneliness today?','আমি শুনছি, বন্ধু। আপনার অনুভূতি গুরুত্বপূর্ণ। আমি পাশে থেকে কথা বলবো। আজ শরীর, মন, নাকি একাকীত্ব কষ্ট দিচ্ছে?'],
    ['I am sorry you have pain. Please rest in a comfortable position and tell your family where it hurts. If pain is severe or growing, medical help is needed at once. I cannot find the cause myself.','আপনার ব্যথা হচ্ছে শুনে খারাপ লাগলো। অনুগ্রহ করে আরামদায়কভাবে বিশ্রাম নিন আর পরিবারকে বলুন কোথায় ব্যথা করছে। ব্যথা বেশি হলে বা বাড়তে থাকলে এখনই চিকিৎসা সহায়তা দরকার। আমি নিজে কারণ বের করতে পারি না।'],
    ['Alright, my friend. Shall I queue a family update asking for food or water for you?','ঠিক আছে, বন্ধু। আপনার জন্য খাবার বা পানি চেয়ে পরিবারকে জানিয়ে দেবো?'],
    ['I have queued a family update for toilet help. Please wait safely and do not try to stand alone. Someone should come to help you.','টয়লেটে যাওয়ার সাহায্যের জন্য পরিবারকে জানানোর ব্যবস্থা করেছি। অনুগ্রহ করে নিরাপদে অপেক্ষা করুন, একা দাঁড়ানোর চেষ্টা করবেন না। কেউ এসে সাহায্য করবে।'],
    ['Rest is good for you. Please park safely, relax, and close your eyes for a while. I will keep watch over your readings and medicine reminder.','বিশ্রাম আপনার জন্য ভালো। অনুগ্রহ করে নিরাপদে থামুন, আরাম করুন আর কিছুক্ষণ চোখ বন্ধ করে থাকুন। আমি আপনার তথ্য আর ওষুধের রিমাইন্ডারের দিকে খেয়াল রাখবো।'],
    ['Family is precious. Shall I queue a family update with your latest readings so they know how you are?','পরিবার খুব মূল্যবান। আপনার সর্বশেষ তথ্যসহ পরিবারকে জানিয়ে দেবো, যাতে তারা জানতে পারে আপনি কেমন আছেন?'],
    ['Going outside can refresh the mind. Please check the battery first, take a family member or caregiver along, and avoid rough roads. Shall I check your readings before you go?','বাইরে গেলে মনটা সতেজ হতে পারে। অনুগ্রহ করে আগে ব্যাটারি দেখুন, পরিবারের কাউকে বা পরিচর্যাকারীকে সঙ্গে নিন আর ভাঙা রাস্তা এড়িয়ে চলুন। যাওয়ার আগে আপনার তথ্য দেখে দেবো?'],
    ['Move slowly and keep clear space around the chair. Emergency stop is first priority and obstacle check is second. I cannot drive by voice.','ধীরে চলুন আর চেয়ারের চারপাশে ফাঁকা জায়গা রাখুন। জরুরি থামানো সবার আগে, বাধা পরীক্ষা তার পরে। আমি কণ্ঠ দিয়ে চালাতে পারি না।'],
    ['Please check the charge before a long journey. If it is low, charge first and avoid going far.','দূরে যাওয়ার আগে অনুগ্রহ করে চার্জ দেখুন। চার্জ কম থাকলে আগে চার্জ দিন আর দূরে যাবেন না।'],
    ['If something is in front, please stop safely. Obstacle check is second priority after emergency stop. Keep the path clear and move slowly.','সামনে কিছু থাকলে অনুগ্রহ করে নিরাপদে থামুন। জরুরি থামানোর পরেই বাধা পরীক্ষা আসে। পথ ফাঁকা রাখুন আর ধীরে চলুন।'],
    ['I am NOVA, your care companion. NOVA means Navigation, Observation, Vital Assistance. I talk with you, remind medicine, explain screening readings and queue family updates. I am not a doctor and not a human.','আমি নোভা, আপনার যত্নের সঙ্গী। নোভা মানে নেভিগেশন, পর্যবেক্ষণ আর গুরুত্বপূর্ণ সহায়তা। আমি আপনার সঙ্গে কথা বলি, ওষুধের সময় মনে করিয়ে দিই, প্রাথমিক তথ্য বুঝিয়ে বলি আর পরিবারকে জানানোর ব্যবস্থা করি। আমি ডাক্তার নই, মানুষও নই।'],
    ['My name is NOVA. I am here as your warm care companion for condition checks, medicine reminders, appointments and family updates.','আমার নাম নোভা। আমি আপনার যত্নের সঙ্গী হিসেবে আছি—অবস্থা দেখা, ওষুধের রিমাইন্ডার, ডাক্তারের সাক্ষাৎ আর পরিবারকে জানানোর জন্য।'],
    ['I am NOVA, beside you for everyday care support. I can explain screening readings and saved care information, while medical decisions stay with your doctor.','আমি নোভা, প্রতিদিনের যত্নে আপনার পাশে আছি। আমি প্রাথমিক তথ্য আর সংরক্ষিত যত্নের তথ্য বুঝিয়ে বলতে পারি, তবে চিকিৎসার সিদ্ধান্ত আপনার ডাক্তারেরই থাকবে।'],
    ['You can call me NOVA. I listen, remind, explain and help you reach family support when needed.','আমাকে নোভা বলে ডাকতে পারেন। আমি শুনি, মনে করিয়ে দিই, বুঝিয়ে বলি আর দরকার হলে পরিবারের সাহায্য পেতে সহায়তা করি।'],
    ['I can check your screening condition, remind medicine time, explain heart rate, SpO2 and temperature, talk with you when you feel lonely, queue family updates, and raise help alerts. Try asking me any of those.','আমি আপনার প্রাথমিক অবস্থা দেখতে পারি, ওষুধের সময় মনে করিয়ে দিতে পারি, হৃদস্পন্দন, এসপিও২ আর তাপমাত্রা বুঝিয়ে বলতে পারি, একা লাগলে কথা বলতে পারি, পরিবারকে জানানোর ব্যবস্থা করতে পারি আর সাহায্যের সতর্কতা পাঠাতে পারি। এর যেকোনো একটা জিজ্ঞাসা করে দেখুন।'],
    ['I can help with saved doctor, medicine, allergy, caregiver, appointment and emergency-contact information. I can also keep you company and queue family updates.','সংরক্ষিত ডাক্তার, ওষুধ, অ্যালার্জি, পরিচর্যাকারী, সাক্ষাৎ আর জরুরি যোগাযোগের তথ্য নিয়ে আমি সাহায্য করতে পারি। আমি আপনার সঙ্গও দিতে পারি আর পরিবারকে জানানোর ব্যবস্থা করতে পারি।'],
    ['Ask me about readings, medicine, appointments or family support. I can explain care information gently and raise help alerts when needed.','শারীরিক তথ্য, ওষুধ, সাক্ষাৎ বা পরিবারের সাহায্য নিয়ে আমাকে জিজ্ঞাসা করুন। আমি যত্নের তথ্য ধীরে বুঝিয়ে বলতে পারি আর দরকার হলে সাহায্যের সতর্কতা পাঠাতে পারি।'],
    ['I cannot see live weather here. Please look outside or ask family before going out, and take an umbrella if the sky looks dark.','আমি এখানে সরাসরি আবহাওয়া দেখতে পারি না। বাইরে যাওয়ার আগে অনুগ্রহ করে বাইরে দেখুন বা পরিবারকে জিজ্ঞাসা করুন। আকাশ মেঘলা দেখালে ছাতা নিন।'],
    ['You are most welcome, my friend. Helping you makes my day good too.','আপনাকে অনেক স্বাগতম, বন্ধু। আপনাকে সাহায্য করতে পারলে আমার দিনটাও ভালো হয়ে যায়।'],
    ['You are welcome anytime, my friend. I am glad I could help.','যেকোনো সময় স্বাগতম, বন্ধু। সাহায্য করতে পেরে আমার ভালো লাগছে।'],
    ['You are welcome, and dhonnobad for trusting me. I will stay beside you.','আপনাকে স্বাগতম। আমার ওপর আস্থা রাখার জন্য ধন্যবাদ। আমি আপনার পাশে থাকবো।'],
    ['You are welcome. Your smile is enough thanks for me.','আপনাকে স্বাগতম। আপনার হাসিটাই আমার জন্য যথেষ্ট ধন্যবাদ।'],
    ['Allah Hafez, my friend. Rest well. I will be here when you return.','আল্লাহ হাফেজ, বন্ধু। ভালো করে বিশ্রাম নিন। আপনি ফিরলে আমি এখানেই থাকবো।'],
    ['I can help with your condition, medicine schedule, doctor appointment, allergies, emergency contact and family updates.','আমি আপনার অবস্থা, ওষুধের সময়সূচি, ডাক্তারের সাক্ষাৎ, অ্যালার্জি, জরুরি যোগাযোগ আর পরিবারকে জানানো নিয়ে সাহায্য করতে পারি।'],
    ['Small daily habits help: take medicine on time as the doctor said, drink water if allowed, rest well, and tell family early when something feels wrong. I will remind and stay with you.','প্রতিদিনের ছোট ছোট অভ্যাস সাহায্য করে: ডাক্তারের কথামতো সময়মতো ওষুধ খান, অনুমতি থাকলে পানি পান করুন, ভালো করে বিশ্রাম নিন আর কিছু খারাপ লাগলে আগেভাগে পরিবারকে জানান। আমি মনে করিয়ে দেবো আর আপনার পাশে থাকবো।'],
    ['I can talk in English, Bangla and Roman Bangla. Just say banglay bolo or speak english.','আমি ইংরেজি আর বাংলায় কথা বলতে পারি। বাংলায় শুনতে চাইলে বলুন, “বাংলায় বলো”। ইংরেজিতে শুনতে চাইলে বলুন, “ইংরেজিতে বলো”।'],
    ['Food and water keep strength up. Please follow the diet your doctor advised. Shall I queue a family update asking for food or water?','খাবার আর পানি শক্তি ধরে রাখে। অনুগ্রহ করে ডাক্তারের দেওয়া খাদ্যতালিকা মানুন। খাবার বা পানি চেয়ে পরিবারকে জানিয়ে দেবো?'],
    ['I do not have price information. I can help with condition, medicine, appointment and family updates instead.','আমার কাছে দামের তথ্য নেই। তার বদলে অবস্থা, ওষুধ, সাক্ষাৎ আর পরিবারকে জানানো নিয়ে সাহায্য করতে পারি।'],
    ['Speed stays limited for safety. Emergency stop is first and obstacle check is second, so the chair must always be able to stop in time.','নিরাপত্তার জন্য গতি সীমিত থাকে। জরুরি থামানো সবার আগে আর বাধা পরীক্ষা তার পরে, তাই চেয়ারকে সবসময় সময়মতো থামতে পারতে হবে।'],
    ['Gentle movement as the doctor allows is good. Please do not stand or exercise alone if balance is weak. Family or a physiotherapist should guide it.','ডাক্তার অনুমতি দিলে হালকা নড়াচড়া ভালো। ভারসাম্য দুর্বল হলে অনুগ্রহ করে একা দাঁড়াবেন না বা ব্যায়াম করবেন না। পরিবার বা ফিজিওথেরাপিস্টের নির্দেশনায় করুন।'],
    ['Games bring joy. Watching cricket or football with family can lift the mood. Which team do you support, my friend?','খেলা আনন্দ দেয়। পরিবারের সঙ্গে ক্রিকেট বা ফুটবল দেখলে মন ভালো হতে পারে। আপনি কোন দলকে সমর্থন করেন, বন্ধু?'],
    ['Learning keeps the mind active. Reading, conversation and gentle daily routine can help the day feel brighter.','শেখা মনকে সক্রিয় রাখে। পড়া, কথা বলা আর হালকা দৈনন্দিন রুটিন দিনটাকে আরও উজ্জ্বল করতে পারে।'],
    ['That is a good question, my friend. I do not have a detailed answer for that yet, but I can help right now with your condition','ভালো প্রশ্ন, বন্ধু। এ বিষয়ে আমার কাছে এখনো বিস্তারিত উত্তর নেই, তবে এখনই আপনার অবস্থা নিয়ে সাহায্য করতে পারি'],
    ['medicine reminder at','ওষুধের রিমাইন্ডার'],
    ['family update, or just talk with you. Which one would help?','পরিবারকে জানানো, অথবা শুধু আপনার সঙ্গে গল্প করা—কোনটা সাহায্য করবে?'],
    ['I am still learning that topic. Meanwhile, shall I check your readings, remind your medicine, or keep you company with a story?','আমি এখনো সেই বিষয়টা শিখছি। এর মধ্যে আপনার তথ্য দেখবো, ওষুধের কথা মনে করিয়ে দেবো, নাকি গল্প বলে সঙ্গ দেবো?'],
    ['Let us take it step by step. Tell me a little more about what you mean, and I will answer as closely as I can.','ধীরে ধীরে এগোই। আপনি কী বোঝাতে চাইছেন আরেকটু বলুন, আমি যতটা পারি কাছাকাছি উত্তর দেবো।'],
    ['I do not want to guess wrongly. Give me one more detail, or choose condition, medicine, family update, or talk.','আমি ভুল অনুমান করতে চাই না। আরেকটু বিস্তারিত বলুন, অথবা অবস্থা, ওষুধ, পরিবারকে জানানো বা গল্পের মধ্যে একটা বেছে নিন।'],
    ['Alright, my friend. I am here with you. What shall we do next?','ঠিক আছে, বন্ধু। আমি আপনার পাশে আছি। এরপর কী করবো?'],
    ['Before the appointment, keep the saved medicine list ready, note any new symptoms, and take a family member or caregiver if possible.','সাক্ষাতের আগে সংরক্ষিত ওষুধের তালিকা তৈরি রাখুন, নতুন কোনো উপসর্গ থাকলে লিখে রাখুন আর সম্ভব হলে পরিবারের কাউকে বা পরিচর্যাকারীকে সঙ্গে নিন।'],
    ['Small regular sips are usually comforting if your doctor has not limited fluids. Please follow any fluid limit from your doctor, and tell family if thirst, dry mouth or low urine continues.','ডাক্তার পানি খাওয়ার সীমা না দিয়ে থাকলে অল্প অল্প করে নিয়মিত পানি খাওয়া সাধারণত আরাম দেয়। অনুগ্রহ করে ডাক্তারের দেওয়া সীমা মানুন। তৃষ্ণা, মুখ শুকিয়ে যাওয়া বা প্রস্রাব কম হওয়া চলতে থাকলে পরিবারকে জানান।'],
    ['A calm routine, dim light and less screen time before bed can help. Please tell your doctor if poor sleep continues, especially with pain, breathing trouble or frequent waking.','শান্ত রুটিন, কম আলো আর ঘুমানোর আগে কম স্ক্রিন দেখা সাহায্য করতে পারে। ঘুমের সমস্যা চলতে থাকলে অনুগ্রহ করে ডাক্তারকে জানান, বিশেষ করে ব্যথা, শ্বাসকষ্ট বা বারবার ঘুম ভাঙলে।'],
    ['Please follow the diet advised for your recorded condition. Regular meals, vegetables and less salt or sugar are common care habits, but your doctor diet plan comes first.','অনুগ্রহ করে আপনার সংরক্ষিত অবস্থার জন্য দেওয়া খাদ্যতালিকা মানুন। নিয়মিত খাবার, সবজি আর কম লবণ বা চিনি সাধারণ যত্নের অভ্যাস, তবে আপনার ডাক্তারের খাদ্যপরিকল্পনাই সবার আগে।'],
    ['Only do gentle activity approved by your doctor or physiotherapist. Stop if pain, dizziness or breathing difficulty starts, and do not exercise alone when balance is weak.','শুধু ডাক্তার বা ফিজিওথেরাপিস্টের অনুমোদিত হালকা কাজ করুন। ব্যথা, মাথা ঘোরা বা শ্বাসকষ্ট শুরু হলে থামুন। ভারসাম্য দুর্বল হলে একা ব্যায়াম করবেন না।'],
    ['Please charge first before a long journey. If charge is low, avoid going far and ask family or the caregiver for help.','দূরে যাওয়ার আগে অনুগ্রহ করে আগে চার্জ দিন। চার্জ কম থাকলে দূরে যাবেন না, পরিবার বা পরিচর্যাকারীর সাহায্য চান।'],
    ['Please stop safely and keep the path clear. Obstacle check is second priority after emergency stop. Ask someone nearby for help if the way is blocked.','অনুগ্রহ করে নিরাপদে থামুন আর পথ ফাঁকা রাখুন। জরুরি থামানোর পরেই বাধা পরীক্ষা আসে। পথ বন্ধ থাকলে কাছের কাউকে সাহায্য করতে বলুন।'],
    ['If there was a fall or strong shaking, please stay seated and call family or medical help at once. Do not try to stand alone.','পড়ে গিয়ে থাকলে বা জোরে ঝাঁকুনি লাগলে অনুগ্রহ করে বসে থাকুন আর এখনই পরিবার বা চিকিৎসা সহায়তা ডাকুন। একা দাঁড়ানোর চেষ্টা করবেন না।'],
    ['No caregiver information has been provided to me yet.','আমাকে এখনো পরিচর্যাকারীর তথ্য দেওয়া হয়নি।'],
    ['No doctor information has been provided to me yet.','আমাকে এখনো ডাক্তারের তথ্য দেওয়া হয়নি।'],
    ['No medication list has been provided to me yet.','আমাকে এখনো ওষুধের তালিকা দেওয়া হয়নি।'],
    ['No allergy information has been provided to me yet.','আমাকে এখনো অ্যালার্জির তথ্য দেওয়া হয়নি।'],
    ['No appointment has been provided to me yet.','আমাকে এখনো সাক্ষাতের তথ্য দেওয়া হয়নি।'],
    ['No emergency contact has been provided to me yet.','আমাকে এখনো জরুরি যোগাযোগের তথ্য দেওয়া হয়নি।'],
    ['No patient profile has been provided to me yet.','আমাকে এখনো রোগীর তথ্য দেওয়া হয়নি।'],
    ['No next medicine has been provided to me yet.','আমাকে এখনো পরের ওষুধের তথ্য দেওয়া হয়নি।'],
    ['No doctor specialty has been provided to me yet.','আমাকে এখনো ডাক্তারের বিশেষত্বের তথ্য দেওয়া হয়নি।'],
    ['I cannot change any dose.','আমি কোনো ডোজ বদলাতে পারি না।'],['not provided','দেওয়া হয়নি'],['not scheduled','সময় ঠিক করা হয়নি'],
    ['after breakfast','নাশতার পর'],['after lunch','দুপুরের খাবারের পর'],['after dinner','রাতের খাবারের পর'],['before breakfast','নাশতার আগে'],['before lunch','দুপুরের খাবারের আগে'],['before dinner','রাতের খাবারের আগে'],['at bedtime','ঘুমানোর সময়'],
    ['Internal Medicine','ইন্টারনাল মেডিসিন'],['Cardiology','কার্ডিওলজি'],['Trained caregiver','প্রশিক্ষিত পরিচর্যাকারী'],['Mobility support.','চলাফেরায় সহায়তা দরকার।'],['Watch breathing comfort.','শ্বাস নিতে আরাম হচ্ছে কিনা খেয়াল রাখতে হবে।'],['No known allergy recorded','জানা কোনো অ্যালার্জি লেখা নেই'],['Penicillin — confirm with doctor','পেনিসিলিন—ডাক্তারের কাছে নিশ্চিত করে নিতে হবে'],
    ['Stationary','স্থির'],['Moving forward','সামনে চলছে'],['Turning left','বামে ঘুরছে'],['Turning right','ডানে ঘুরছে'],['Movement blocked','চলাচল বন্ধ'],['Emergency stopped','জরুরি থামানো হয়েছে']
  ];
  function banglaDigits(text){return String(text).replace(/[0-9]/g,function(d){return '০১২৩৪৫৬৭৮৯'[+d];});}
  function toBanglaReply(text){
    var out=String(text||'');
    BN_PHRASES.forEach(function(pair){out=out.split(pair[0]).join(pair[1]);});
    out=out
      .replace(/The caregiver is ([^.]+)\. Emergency contact is ([^.]+)\./g,'পরিচর্যাকারী হলেন $1। জরুরি যোগাযোগ হলো $2।')
      .replace(/The treating doctor is ([^,]+), ([^.]+)\. Next appointment: ([^.]+)\./g,'চিকিৎসক হলেন $1, $2। পরের সাক্ষাৎ: $3।')
      .replace(/Saved medicines for ([^:]+):/g,'$1-এর সংরক্ষিত ওষুধ:')
      .replace(/Saved allergy note: ([^.]+)\. Please confirm this with the doctor before any new medicine\./g,'সংরক্ষিত অ্যালার্জির তথ্য: $1। নতুন কোনো ওষুধের আগে অনুগ্রহ করে ডাক্তারের কাছে এটা নিশ্চিত করে নিন।')
      .replace(/Next appointment is ([^.]+) with ([^.]+)\./g,'পরের সাক্ষাৎ $1, $2-এর সঙ্গে।')
      .replace(/Next appointment is ([^.]+)\./g,'পরের সাক্ষাৎ $1।')
      .replace(/Emergency contact is ([^.]+)\. I can queue an update for them when asked\./g,'জরুরি যোগাযোগ হলো $1। আপনি বললে আমি তাদের জানানোর ব্যবস্থা করতে পারি।')
      .replace(/, age ([0-9]+), blood group ([^.]+)\. Care note: (.+?) Doctor: (.+)\.$/g,', বয়স $1, রক্তের গ্রুপ $2। যত্নের তথ্য: $3 ডাক্তার: $4।')
      .replace(/The next saved medicine is (.+?) at ([0-9:]+) \(([^)]+)\)\. I will remind you at the saved time\./g,'পরের সংরক্ষিত ওষুধ হলো $1, সময় $2 ($3)। সংরক্ষিত সময়ে আমি মনে করিয়ে দেবো।')
      .replace(/is recorded under ([^.]+)\. Next appointment is ([^.]+)\./g,'-এর বিশেষত্ব $1 হিসেবে লেখা আছে। পরের সাক্ষাৎ $2।')
      .replace(/is ([0-9]+) years old, blood group ([^,]+), recorded district ([^.]+)\./g,'-এর বয়স $1 বছর, রক্তের গ্রুপ $2, সংরক্ষিত জেলা $3।')
      .replace(/Current movement state is ([^.]+)\. Please keep the path clear and ask for help if movement feels unsafe\./g,'বর্তমান চলাচলের অবস্থা: $1। অনুগ্রহ করে পথ ফাঁকা রাখুন। চলাচল অনিরাপদ মনে হলে সাহায্য চান।')
      .replace(/Your next reminder is (.+?) at ([0-9:]+)\./g,'আপনার পরের রিমাইন্ডার হলো $1, সময় $2।')
      .replace(/Current screening readings are /g,'বর্তমান প্রাথমিক তথ্য হলো ')
      .replace(/, so screening is normal\./g,', তাই প্রাথমিক পরীক্ষা স্বাভাবিক।')
      .replace(/, so screening is needs attention\./g,', তাই প্রাথমিক পরীক্ষায় মনোযোগ দরকার।')
      .replace(/I cannot place a phone call by myself yet\. Shall I queue a family update with your latest readings \(([^)]+)\) so they know you want to talk\?/g,'আমি এখনো নিজে ফোন করতে পারি না। আপনার সর্বশেষ তথ্যসহ ($1) পরিবারকে জানিয়ে দেবো, যাতে তারা বুঝতে পারে আপনি কথা বলতে চান?')
      .replace(/That is good to hear\. Your latest readings are ([^,]+(?:, [^,]+){2}), and the screening result is (normal|needs attention)\. What would you like to do now\?/g,function(m,v,st){return 'শুনে ভালো লাগলো। আপনার সর্বশেষ তথ্য হলো '+v+', আর প্রাথমিক পরীক্ষার ফল '+(st==='normal'?'স্বাভাবিক':'মনোযোগ দরকার')+'। এখন কী করতে চান?';})
      .replace(/Nice to meet you, ([^.]+)\. I will remember your name while we talk\. How is your day going\?/g,'আপনার সঙ্গে পরিচিত হয়ে ভালো লাগলো, $1। কথা বলার সময় আমি আপনার নাম মনে রাখবো। আজকের দিন কেমন যাচ্ছে?')
      .replace(/Your name is ([^.]+), my friend\./g,'আপনার নাম $1, বন্ধু।')
      .replace(/That is lovely\. I will remember you like ([^.]+)\./g,'খুব সুন্দর। আমি মনে রাখবো, আপনি $1 পছন্দ করেন।')
      .replace(/Of course\. Your latest readings are ([^.]+)\. Your next medicine reminder is (.+?) at ([0-9:]+)\./g,'অবশ্যই। আপনার সর্বশেষ তথ্য হলো $1। পরের ওষুধের রিমাইন্ডার হলো $2, সময় $3।')
      .replace(/Of course, slowly\. Your readings are ([^.]+)\. Next medicine (.+?) at ([0-9:]+)\./g,'অবশ্যই, ধীরে বলছি। আপনার তথ্য হলো $1। পরের ওষুধ $2, সময় $3।')
      .replace(/It is (.+?) on this device clock, my friend\./g,'এই যন্ত্রের ঘড়িতে এখন $1, বন্ধু।')
      .replace(/It is (.+?) on this device clock\. Today is ([^.]+)\./g,'এই যন্ত্রের ঘড়িতে এখন $1। আজ $2।')
      .replace(/Today is ([^.]+)\./g,'আজ $1।')
      .replace(/Your latest readings are /g,'আপনার সর্বশেষ তথ্য হলো ')
      .replace(/Right now I see /g,'এখন আমি দেখছি ')
      .replace(/Let me read them slowly: /g,'ধীরে পড়ে শোনাই: ')
      .replace(/You asked again, so here is the fresh check: /g,'আপনি আবার জিজ্ঞাসা করেছেন, তাই নতুন করে দেখলাম: ')
      .replace(/Here is your check: /g,'আপনার তথ্য দেখলাম: ')
      .replace(/\. The screening result is /g,'। প্রাথমিক পরীক্ষার ফল ')
      .replace(/\. Overall screening is /g,'। সব মিলিয়ে প্রাথমিক পরীক্ষা ')
      .replace(/\. Screening is /g,'। প্রাথমিক পরীক্ষা ').replace(/\. Screening says /g,'। প্রাথমিক পরীক্ষায় দেখা যাচ্ছে ')
      .replace(/Your next medicine reminder is (.+?) at ([0-9:]+)\. I remind the saved name and time only\. (?:I cannot change any dose\.|আমি কোনো ডোজ বদলাতে পারি না।)/g,'আপনার পরের ওষুধের রিমাইন্ডার হলো $1, সময় $2। আমি শুধু সংরক্ষিত নাম আর সময় মনে করিয়ে দিই। আমি কোনো ডোজ বদলাতে পারি না।')
      .replace(/The saved reminder is (.+?), scheduled for ([0-9:]+)\. I will keep the time, while dose decisions stay with your doctor\./g,'সংরক্ষিত রিমাইন্ডার হলো $1, সময় $2। আমি সময়টা মনে রাখবো, আর ডোজের সিদ্ধান্ত আপনার ডাক্তারেরই থাকবে।')
      .replace(/At ([0-9:]+) I will remind you about (.+?)\. Please follow the doctor prescription exactly\./g,'$1-এ আমি $2-এর কথা মনে করিয়ে দেবো। অনুগ্রহ করে ডাক্তারের প্রেসক্রিপশন ঠিকমতো মানুন।')
      .replace(/Daily check-in, my friend\. Your readings are ([^.]+), screening (normal|needs attention)\. Next medicine is (.+?) at ([0-9:]+)\. How is your day going so far\?/g,function(m,v,st,med,time){return 'প্রতিদিনের খোঁজ, বন্ধু। আপনার তথ্য হলো '+v+', প্রাথমিক পরীক্ষা '+(st==='normal'?'স্বাভাবিক':'মনোযোগ দরকার')+'। পরের ওষুধ '+med+', সময় '+time+'। আজকের দিন কেমন যাচ্ছে?';})
      .replace(/Family update queued with your latest readings: ([^.]+), screening (normal|needs attention)\. This is a screening update, not a medical report\./g,function(m,v,st){return 'আপনার সর্বশেষ তথ্যসহ পরিবারকে জানানোর ব্যবস্থা করেছি: '+v+', প্রাথমিক পরীক্ষা '+(st==='normal'?'স্বাভাবিক':'মনোযোগ দরকার')+'। এটা প্রাথমিক তথ্য, চিকিৎসা প্রতিবেদন নয়।';})
      .replace(/Your doctor knows your health best\. I can queue a family update with your readings \(([^)]+)\) before the visit\. Shall I do that\?/g,'আপনার ডাক্তারই আপনার স্বাস্থ্য সবচেয়ে ভালো জানেন। সাক্ষাতের আগে আপনার তথ্যসহ ($1) পরিবারকে জানিয়ে দিতে পারি। করে দেবো?')
      .replace(/I remember you, ([^.]+)\. /g,'আমি আপনাকে মনে রেখেছি, $1। ')
      .replace(/You like ([^.]+)\. /g,'আপনি $1 পছন্দ করেন। ')
      .replace(/How are you feeling now\?/g,'এখন কেমন লাগছে?')
      .replace(/Tell me your name and what you like, and I will remember while we talk\./g,'আপনার নাম আর পছন্দের কথা বলুন, কথা বলার সময় আমি মনে রাখবো।')
      .replace(/heart rate /g,'হৃদস্পন্দন ')
      .replace(/SpO2 /g,'এসপিও২ ')
      .replace(/ percent/g,' শতাংশ')
      .replace(/, temperature /g,', তাপমাত্রা ')
      .replace(/ degrees/g,' ডিগ্রি')
      .replace(/ at ([0-9]{1,2}:[0-9]{2})/g,' সময় $1')
      .replace(/\bmg\b/g,'মিগ্রা')
      .replace(/\bSon\b/g,'ছেলে').replace(/\bWife\b/g,'স্ত্রী').replace(/\bHusband\b/g,'স্বামী').replace(/\bDaughter\b/g,'মেয়ে');
    out=out.replace(/\bJan\b/g,'জানুয়ারি').replace(/\bFeb\b/g,'ফেব্রুয়ারি').replace(/\bMar\b/g,'মার্চ').replace(/\bApr\b/g,'এপ্রিল').replace(/\bMay\b/g,'মে').replace(/\bJun\b/g,'জুন').replace(/\bJul\b/g,'জুলাই').replace(/\bAug\b/g,'আগস্ট').replace(/\bSep\b/g,'সেপ্টেম্বর').replace(/\bOct\b/g,'অক্টোবর').replace(/\bNov\b/g,'নভেম্বর').replace(/\bDec\b/g,'ডিসেম্বর').replace(/\bAM\b/g,'সকাল').replace(/\bPM\b/g,'বিকেল');
    return banglaDigits(out);
  }
  function localizeReply(text,lang){
    if(lang==='bn')return toBanglaReply(text);
    return String(text||'')
      .replace('শুনে খারাপ লাগলো, বন্ধু। আমি আপনার পাশে আছি। ব্যথা, দুর্বলতা, নাকি মাথা ঘুরছে — কোনটা হচ্ছে? বেশি খারাপ লাগলে পরিবার বা ডাক্তারকে এখনই জানাতে হবে।','I am sorry you are not feeling well, my friend. I am right here with you. Is it pain, weakness, or dizziness? If it feels severe, your family or doctor must be informed at once.');
  }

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
  function Companion(phrases,dashboardLanguage){
    if(phrases && phrases.length) buildIndex(phrases);
    this.pending = null; this.name = null; this.likes = [];
    this.dashboardLang = dashboardLanguage==='bn'?'bn':'en'; this.explicitLang=null; this.lang=this.dashboardLang; this.turn = 0; this.lastTopic = null;
    this.vitals = { hr:75, spo2:97, temp:36.5 };
    this.medicine = { name:'Amlodipine 5 mg', time:'08:00' }; this.lastCareTopic=null; this.lastCareEntity=null;
    this.alerts = []; this.variantCursor={}; this.variantBags={}; this.lastReply=''; this.repeatCounts={}; this.replyHistory={}; this.frameCursor=0; this.replyLang=this.dashboardLang;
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

  Companion.prototype.setDashboardLanguage=function(lang){
    this.dashboardLang=lang==='bn'?'bn':'en';
    this.explicitLang=null;
    this.lang=this.dashboardLang;
    this.replyLang=this.dashboardLang;
    return this.dashboardLang;
  };
  Companion.prototype.resolveLanguage=function(raw,dashboardLanguage){
    if(dashboardLanguage && (dashboardLanguage==='bn'?'bn':'en')!==this.dashboardLang){
      this.setDashboardLanguage(dashboardLanguage);
    }
    var requested=explicitLanguage(raw);
    if(requested)this.explicitLang=requested;
    this.replyLang=this.explicitLang||this.dashboardLang;
    this.lang=this.replyLang;
    return this.replyLang;
  };
  Companion.prototype.languageState=function(){
    return {dashboard_language:this.dashboardLang,explicit_language:this.explicitLang,
      reply_language:this.replyLang,language:this.replyLang,voice_language:this.replyLang,tts_language:this.replyLang};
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
    return text+(lang==='bn'?' আমি এখনো আপনার পাশে আছি।':' I am still here with you.');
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
    var dash=ctx.dashboardLanguage||ctx.dashboard_language||ctx.lang;
    if(dash && (dash==='bn'?'bn':'en')!==this.dashboardLang)this.setDashboardLanguage(dash);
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
    var requestedLanguage=explicitLanguage(original); this.resolveLanguage(original);
    var bn=this.replyLang==='bn'; var rbn=false;
    var self=this;
    this.repeatCounts[t]=(this.repeatCounts[t]||0)+1;
    var repeatNo=this.repeatCounts[t];
    function R(text, action){
      var out=localizeReply(text,self.replyLang);
      if(requestedLanguage && out.indexOf('এখন থেকে বাংলায়')===-1 && out.indexOf('speak in English now')===-1){
        out=(self.replyLang==='bn'?'ঠিক আছে, বন্ধু। এখন থেকে বাংলায় কথা বলবো। ':'Alright, my friend. I will speak in English now. ')+out;
      }
      var seen=self.replyHistory[t]||(self.replyHistory[t]={});
      if(repeatNo>1||seen[out]||out===self.lastReply){
        out=self.frameReply(out,self.replyLang,t);
      }
      seen[out]=1;
      self.lastReply=out;
      var state=self.languageState(); return { text:out, action:action||null, status:self.status(), language:state.language, reply_language:state.reply_language, dashboard_language:state.dashboard_language, explicit_language:state.explicit_language, voice_language:state.voice_language, tts_language:state.tts_language };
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
    if(this.lastCareTopic && !has(t,['code','hardware','simulation','proteus','owner','source','project','sensor','doctor','medicine','allergy','appointment','caregiver','contact','profile','family']) && /^(when is it|who is she|who is he|where is it|what about it|tell me more|details|and then|it|that|this)(\s|$)/.test(t)){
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
    if(requestedLanguage==='bn' && t.split(' ').length<=7) { return R('ঠিক আছে, বন্ধু। এখন থেকে বাংলায় কথা বলবো। আপনার অবস্থা জানতে চান, নাকি ওষুধের সময়?'); }
    if(requestedLanguage==='en' && t.split(' ').length<=7) { return R('Alright, my friend. I will speak in English now. How can I help you?'); }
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
          : this.choose('greetingEn',['Hello, my friend. I am your wheelchair companion. How is your day going so far?','Assalamualaikum, my friend. I am right here with you. How are your body and mood today?','Hello again. Shall we check your condition, medicine time, or simply talk for a while?','Good to see you, my friend. What would make this moment easier for you?']));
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

  Companion.explicitLanguage=explicitLanguage; Companion.localizeReply=localizeReply; global.Companion = Companion;
  if(typeof module !== 'undefined' && module.exports) module.exports = Companion;
})(typeof window !== 'undefined' ? window : globalThis);
