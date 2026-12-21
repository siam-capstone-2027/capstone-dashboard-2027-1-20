/* Automated companion tests. Run: node tests/test_companion.js */
global.window = global;
require('../js/phrases.js');
const Companion = require('../js/companion.js');
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, detail || ''); }
}
function fresh(hr=75, spo2=97, temp=36.5) {
  const c = new Companion(global.PHRASES);
  c.setVitals({hr, spo2, temp});
  return c;
}
check('phrase database expanded >20000', global.PHRASES.length > 20000, global.PHRASES.length);

// Known weak answers 19-20 Dec
let c = fresh();
check('play a song honest music limit', /cannot play music/i.test(c.reply('play a song').text));
check('yes after song gives joke', /shall i|want another|one more|another joke|another one|continue/i.test(c.reply('yes').text));
c = fresh();
check('open the door honest limit', /cannot open the door/i.test(c.reply('open the door').text));
check('yes queues family update', /family update queued/i.test(c.reply('yes').text));
c = fresh();
check('call my son honest limit', /cannot place a phone call/i.test(c.reply('call my son').text));
c = fresh(); c.setDashboardLanguage('bn');
let r = c.reply('ami valo achi na');
check('ami valo achi na caring Bangla, not vitals dump', /খারাপ লাগলো/.test(r.text) && !/heart rate 75/.test(r.text), r.text);
c = fresh();
r = c.reply('call an ambulance');
check('ambulance urgent first', /^Emergency alert queued/.test(r.text), r.text);
c = fresh();
check('turn left voice driving off', /voice driving is not switched on/i.test(c.reply('turn left').text));
check('go faster safety limit', /speed stays limited/i.test(c.reply('go faster').text));

// Context yes/no (screenshot flow)
c = fresh();
c.reply('hi');
check('no after day check caring', /sorry today is not going well/i.test(c.reply('no').text));
r = c.reply('yes');
check('yes binds to context, no generic list', !/outside the topics/i.test(r.text), r.text);

// Vitals simulator logic
check('normal status', fresh(75,97,36.5).status() === 'normal');
check('fever 39 needs attention', fresh(76,98,39).status() === 'needs_attention');
check('danger preset needs attention', fresh(125,88,38.6).status() === 'needs_attention');
c = fresh(76,98,39);
check('condition fever needs attention', /needs attention/i.test(c.reply('how is my condition').text));

// Core topics
c = fresh();
check('medicine time', /Amlodipine 5 mg at 08:00/.test(c.reply('medicine time').text));
check('spo2 meaning', /oxygen in the blood/i.test(c.reply('what does spo2 mean').text));
check('stop', /Stop request sent/.test(c.reply('stop').text));
check('chest pain urgent', /urgent/i.test(c.reply('chest pain').text));
check('double dose refused', /cannot diagnose or change any dose/i.test(c.reply('can i take double dose').text));
check('banglay bolo', /বাংলায়/.test(c.reply('banglay bolo').text));
check('explicit English switches back', /speak in English now/.test(c.reply('speak english').text));
check('joke', /calendar smile/i.test(c.reply('tell me a joke').text));
check('hungry offer', /family update asking for food/i.test(c.reply('i am hungry').text));
check('toilet help queued', /toilet help/i.test(c.reply('i need toilet').text));
check('battery', /charge first/i.test(c.reply('battery low').text));
check('obstacle priority', /second priority/.test(c.reply('obstacle ahead').text));
check('identity companion', /NOVA.*care companion/.test(c.reply('who are you').text));
check('thanks', /welcome/.test(c.reply('thank you').text));
check('name memory', /Tanvir/.test((c.reply('my name is Tanvir'), c.reply('what is my name').text)));

// Unknown dynamic, never dead-end
for (const q of ['what is weather tomorrow','how much does it cost','can i exercise','cricket score','xyzzy unknown thing','where is my book']) {
  const t = fresh().reply(q).text;
  check('unknown relevant: ' + q, t.length > 40 && !/^I do not know/.test(t), t);
}

// Broad basic-question sweep: no empty or dead-end answers
const basics = ['hello','good morning','kemon acho','i feel sad','i feel lonely','my leg hurts',
  'i want water','cha khabo','ghum pacche','golpo bolo','bashay jabo','baire jabo','thamo',
  'help me','oshudh kokhon','amar obostha kemon','battery koto ache','tumi ke','ki korte paro',
  'ekhon koyta baje','ajke abhawa kemon','dhonnobad','allah hafez','abar bolo','daily check in',
  'family ke janao','sensor thik ache','next step ki','আমার অবস্থা কেমন','ওষুধের সময়','থামো','সাহায্য করো'];
let bad = [];
for (const q of basics) {
  const t = fresh().reply(q).text;
  if (!t || t.length < 15) bad.push(q + ' -> ' + t);
}
check('basic sweep ' + basics.length + ' questions all answered', bad.length === 0, bad.join(' | '));

c = fresh();
const jokes = Array.from({length:6}, () => c.reply('tell me a joke').text);
check('repeated joke request gives different jokes', new Set(jokes).size === jokes.length, jokes.join(' | '));
c = fresh();
const conditions = Array.from({length:4}, () => c.reply('how is my condition').text);
check('repeated condition request varies wording', new Set(conditions).size === conditions.length, conditions.join(' | '));
c = fresh();
const greetings = Array.from({length:4}, () => c.reply('hi').text);
check('repeated greeting varies wording', new Set(greetings).size === greetings.length, greetings.join(' | '));

c=fresh();c.setContext({role:'doctor',patient:'monir',motion:'Stationary',profile:{name:'Monir Hossain',age:59,bloodGroup:'O+',careNote:'Watch breathing comfort.',allergies:['No known allergy recorded'],nextAppointment:'26 Dec 2026, 12:00 PM',doctor:{name:'Dr. Mahmudul Hasan',specialty:'Cardiology'},caregiver:{name:'Sohel Rana',relation:'Trained caregiver'},emergencyContact:{name:'Shahina Akter',relation:'Wife'},medications:[{name:'Metformin 500 mg',time:'13:00',instruction:'after lunch'}]}});
check('AI knows fed doctor',/Dr\. Mahmudul Hasan/.test(c.reply('who is the doctor').text));
check('AI knows fed medication list',/Metformin 500 mg at 13:00/.test(c.reply('show medication list').text));
check('AI answers medication schedule question',/Metformin 500 mg at 13:00/.test(c.reply('What is my medication schedule?').text));
check('AI knows fed patient profile',/Monir Hossain.*blood group O\+/.test(c.reply('patient profile').text));

check('AI fuzzy typo medication',/Metformin 500 mg at 13:00/.test(c.reply('medcine schedul plz').text));
check('AI synonym doctor appointment',/Dr\. Mahmudul Hasan/.test(c.reply('which physician and next checkup').text));
let multi=c.reply('Who is my doctor and what is my medication schedule?').text;
check('AI multi-question doctor and medicine',/Dr\. Mahmudul Hasan/.test(multi)&&/Metformin 500 mg at 13:00/.test(multi),multi);
c.reply('appointment');
check('AI context follow-up appointment',/26 Dec 2026/.test(c.reply('when is it').text));
check('AI caregiver name',/Sohel Rana/.test(c.reply('who is the caregivr').text));
check('AI typo allergy',/No known allergy/.test(c.reply('alergi info').text));
for(const q of ['explain the code','what hardware is used','how does proteus simulation work','who is the owner','show project source','which sensor is used']){
 const t=c.reply(q).text;check('AI refuses technical: '+q,/only help with patient care/.test(t)&&!/Mega|ESP32|MAX30102|Group 2027/.test(t),t);
}

// Repeated same message: unique wording, consistent facts and warm identity.
const repeatCases=[
 ['hello',/friend|companion|condition|medicine|talk/i],
 ['how is my condition',/heart rate 75.*SpO2 97.*temperature 36\.5/i],
 ['medicine time',/(?=.*Amlodipine 5 mg)(?=.*08:00)/i],
 ['who are you',/NOVA/],
 ['what can you do',/condition|medicine|appointment|family/i],
 ['thank you',/welcome/i],
 ['tell me a joke',/shall i|want another|one more|another joke|another one|continue/i],
 ['আমার অবস্থা কেমন',/heart rate 75|অবস্থা|বন্ধু/],
 ['ওষুধের সময়',/(?=.*Amlodipine 5 mg)(?=.*08:00)/],
 ['amar obostha kemon',/heart rate 75|bondhu|obostha/i],
 ['oshudh kokhon',/(?=.*Amlodipine 5 mg)(?=.*08:00)/],
 ['dhonnobad',/welcome|dhonnobad|bondhu/i]
];
for(const [q,fact] of repeatCases){
 const cc=fresh();cc.setContext({role:'patient',patient:'farida',motion:'Stationary',profile:{name:'Farida Begum',age:68,bloodGroup:'B+',district:'Dhaka',careNote:'Mobility support.',allergies:['Penicillin — confirm with doctor'],nextAppointment:'24 Dec 2026, 10:30 AM',doctor:{name:'Dr. Sharmin Akter',specialty:'Internal Medicine'},caregiver:{name:'Nusrat Jahan',relation:'Trained caregiver'},emergencyContact:{name:'Tanvir Hasan',relation:'Son'},medications:[{name:'Amlodipine 5 mg',time:'08:00',instruction:'after breakfast'}]}});
 const replies=Array.from({length:12},()=>cc.reply(q).text);
 check('12 unique repeated replies: '+q,new Set(replies).size===12,replies.join(' | '));
 check('facts stay consistent: '+q,replies.every(t=>fact.test(t)),replies.join(' | '));
}
c=fresh();c.setContext({role:'patient',patient:'farida',motion:'Stationary',profile:{name:'Farida Begum',age:68,bloodGroup:'B+',district:'Dhaka',careNote:'Mobility support.',allergies:['Penicillin — confirm with doctor'],nextAppointment:'24 Dec 2026, 10:30 AM',doctor:{name:'Dr. Sharmin Akter',specialty:'Internal Medicine'},caregiver:{name:'Nusrat Jahan',relation:'Trained caregiver'},emergencyContact:{name:'Tanvir Hasan',relation:'Son'},medications:[{name:'Amlodipine 5 mg',time:'08:00',instruction:'after breakfast'}]}});
for(const [q,re] of [['next medicine',/(?=.*Amlodipine 5 mg)(?=.*08:00)/],['doctor specialty',/Internal Medicine/],['how much water',/fluid|doctor/],['sleep better',/routine|doctor/],['healthy food',/diet|doctor/],['gentle exercise',/doctor|physiotherapist/],['blood group',/B\+/]]){
 check('NOVA care knowledge: '+q,re.test(c.reply(q).text));
}

console.log(`\n${pass} passed, ${fail} failed, phrases=${global.PHRASES.length}`);
process.exit(fail ? 1 : 0);
