/* Realtime whole-dashboard localisation.
   English remains the source language in code. Every visible system text
   node and accessible attribute is observed, so content generated after a
   language switch is translated in the same frame. User-entered chat,
   history titles, code, URLs and exact IDs are preserved. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.NovaI18n = api;
  if (root && root.document) api.initBrowser();
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var lang = 'en';
  var PHRASES = {
    'Smart Wheelchair':'স্মার্ট হুইলচেয়ার','Safe navigation':'নিরাপদ চলাচল','Remote biomedical monitoring':'দূরবর্তী স্বাস্থ্য পর্যবেক্ষণ','NOVA companion':'নোভা সঙ্গী',
    'Skip to dashboard':'ড্যাশবোর্ডে যান','Capstone':'ক্যাপস্টোন','Group':'গ্রুপ','Sign out':'সাইন আউট','Sign in':'সাইন ইন','Checking connection':'সংযোগ পরীক্ষা করা হচ্ছে','Configured source':'কনফিগার করা উৎস',
    'Secure access':'নিরাপদ প্রবেশ','Sign in to your dashboard':'আপনার ড্যাশবোর্ডে সাইন ইন করুন',
    'Use the Project/Device ID from the code and your own dedicated password. Your account role decides which sections appear.':'কোডে থাকা প্রকল্প/ডিভাইস আইডি এবং আপনার নিজের পাসওয়ার্ড ব্যবহার করুন। আপনার অ্যাকাউন্টের ভূমিকা অনুযায়ী বিভাগ দেখাবে।',
    'Project/Device ID':'প্রকল্প/ডিভাইস আইডি','Project or Device ID':'প্রকল্প বা ডিভাইস আইডি','Password':'পাসওয়ার্ড','Username':'ব্যবহারকারীর নাম','Username only if asked':'শুধু চাইলে ব্যবহারকারীর নাম','Your dedicated password':'আপনার নিজের পাসওয়ার্ড','Not signed in.':'সাইন ইন করা নেই।',
    'Simulated-data demonstration. Screening only, not diagnosis. If the backend is unreachable on GitHub Pages, a clearly labelled simulated demo login can open simulated sections only. Demo passwords are not security and must be changed before real use.':'সিমুলেটেড তথ্যের প্রদর্শনী। শুধু স্ক্রিনিং, রোগ নির্ণয় নয়। গিটহাব পেজে ব্যাকএন্ড না পেলে স্পষ্টভাবে চিহ্নিত সিমুলেটেড ডেমো লগইন শুধু সিমুলেটেড বিভাগ খুলতে পারে। ডেমো পাসওয়ার্ড নিরাপত্তা নয় এবং প্রকৃত ব্যবহারের আগে বদলাতে হবে।',
    'Close':'বন্ধ করুন','Close NOVA chat':'নোভা চ্যাট বন্ধ করুন','Browser simulation connected.':'ব্রাউজারে পরীক্ষামূলক চালনা সংযুক্ত হয়েছে।','Browser simulation disconnected. Press Connect to reconnect immediately.':'ব্রাউজারে পরীক্ষামূলক চালনার সংযোগ বন্ধ হয়েছে। আবার চালু করতে সংযোগ করুন বোতামে চাপ দিন।','Overview':'সারসংক্ষেপ','Patient Care':'রোগীর যত্ন','Maps':'মানচিত্র','Simulation':'সিমুলেশন','System':'সিস্টেম','Assigned patient':'নির্ধারিত রোগী','One active patient':'একজন সক্রিয় রোগী','Movement':'চলাচল','Stationary':'স্থির','On-device AI':'ডিভাইসের এআই','Cloud AI':'ক্লাউড এআই','Checking sync':'সিঙ্ক পরীক্ষা করা হচ্ছে','Ask NOVA':'নোভাকে জিজ্ঞাসা করুন',
    'Heart Rate':'হৃদস্পন্দন','Heart rate':'হৃদস্পন্দন','Temperature':'তাপমাত্রা','Battery':'ব্যাটারি','Screening':'স্ক্রিনিং','Wheelchair battery':'হুইলচেয়ারের ব্যাটারি','System Status':'সিস্টেমের অবস্থা','SYSTEM NORMAL':'সিস্টেম স্বাভাবিক','Screening result normal. Screening only, not diagnosis.':'স্ক্রিনিং ফল স্বাভাবিক। শুধু স্ক্রিনিং, রোগ নির্ণয় নয়।',
    'Emergency stop':'জরুরি থামানো','Obstacle check':'বাধা পরীক্ষা','Health screening':'স্বাস্থ্য স্ক্রিনিং','Medicine Reminder':'ওষুধের স্মরণ','Saved name and time only. No dose change.':'শুধু সংরক্ষিত নাম ও সময়। ডোজ বদলানো যাবে না।','Alerts':'সতর্কতা','No alerts yet.':'এখনো কোনো সতর্কতা নেই।','Location':'অবস্থান','GPS status loads with the configured source.':'কনফিগার করা উৎস থেকে জিপিএস অবস্থা লোড হবে।','Open maps':'মানচিত্র খুলুন',
    'Simulated screening data. Screening only, not diagnosis. Emergency stop first, obstacle second.':'সিমুলেটেড স্ক্রিনিং তথ্য। শুধু স্ক্রিনিং, রোগ নির্ণয় নয়। জরুরি থামানো প্রথমে, বাধা দ্বিতীয়।',
    'Patient Care Profile':'রোগীর যত্নের তথ্য','Simulated care data — screening only, not diagnosis.':'সিমুলেটেড যত্নের তথ্য — শুধু স্ক্রিনিং, রোগ নির্ণয় নয়।','Patient':'রোগী','Doctor':'ডাক্তার','Medication Schedule':'ওষুধের সময়সূচি','Verified treatment':'যাচাই করা চিকিৎসা','Prescription':'প্রেসক্রিপশন','Doctor or caregiver verifies':'ডাক্তার বা যত্নকারী যাচাই করেন',
    'Upload a doctor prescription PDF. NOVA checks missing fields and conflicts, then waits for verification. Medicine never changes without a verified prescription.':'ডাক্তারের প্রেসক্রিপশন পিডিএফ আপলোড করুন। নোভা অনুপস্থিত তথ্য ও অমিল পরীক্ষা করে যাচাইয়ের অপেক্ষা করে। যাচাই করা প্রেসক্রিপশন ছাড়া ওষুধ কখনো বদলায় না।',
    'Read prescription PDF':'প্রেসক্রিপশন পিডিএফ পড়ুন','Verify and apply':'যাচাই করে প্রয়োগ করুন','Reject':'প্রত্যাখ্যান করুন','Simulated verified prescriptions are already loaded for the assigned patient.':'নির্ধারিত রোগীর জন্য সিমুলেটেড যাচাই করা প্রেসক্রিপশন ইতিমধ্যে লোড হয়েছে।','Prescription PDF':'প্রেসক্রিপশন পিডিএফ',
    'GPS location':'জিপিএস অবস্থান','Wheelchair Maps':'হুইলচেয়ারের মানচিত্র','No GPS fix received yet.':'জিপিএস ফিক্স এখনো পাওয়া যায়নি।','Hardware GPS appears here only after a valid fix packet. Nothing is guessed.':'বৈধ ফিক্স প্যাকেট এলেই হার্ডওয়্যার জিপিএস এখানে দেখাবে। কিছু অনুমান করা হয় না।',
    'Coordinates':'স্থানাঙ্ক','Speed':'গতি','Heading':'দিক','Accuracy':'নির্ভুলতা','Satellites':'স্যাটেলাইট','Updated':'হালনাগাদ','Google Maps':'গুগল ম্যাপস','Wheelchair movement':'হুইলচেয়ারের চলাচল','Open in Google Maps':'গুগল ম্যাপসে খুলুন',
    'Waiting for a valid GPS fix. The map loads only with a real or clearly simulated position.':'বৈধ জিপিএস ফিক্সের অপেক্ষা করা হচ্ছে। প্রকৃত বা স্পষ্টভাবে সিমুলেটেড অবস্থান এলেই মানচিত্র লোড হবে।',
    'Google Maps view. Marker follows the latest accepted GPS point. Map reloads are throttled to keep the dashboard fast.':'গুগল ম্যাপস দৃশ্য। চিহ্ন সর্বশেষ গৃহীত জিপিএস বিন্দু অনুসরণ করে। ড্যাশবোর্ড দ্রুত রাখতে মানচিত্র পুনরায় লোড সীমিত করা হয়।',
    'Start':'শুরু','Wheelchair and heading':'হুইলচেয়ার ও দিক','Movement trail':'চলাচলের পথ','GPS accuracy':'জিপিএস নির্ভুলতা','Top-down movement view with trail, heading, speed state, obstacle or safety state, scale grid and north direction.':'পথ, দিক, গতির অবস্থা, বাধা বা নিরাপত্তার অবস্থা, স্কেল গ্রিড ও উত্তর দিকসহ উপর থেকে চলাচলের দৃশ্য।',
    'Live position':'লাইভ অবস্থান','Route distance':'পথের দূরত্ব','Route points':'পথের বিন্দু','Freshness':'কতক্ষণ আগের তথ্য','Recenter':'মাঝখানে আনুন','Follow wheelchair':'হুইলচেয়ারকে মাঝখানে রাখুন','Copy coordinates':'অবস্থান কপি করুন','Copied':'কপি হয়েছে','Loading Google Maps':'গুগল ম্যাপস লোড হচ্ছে','Map ready':'মানচিত্র প্রস্তুত','Map could not load':'মানচিত্র লোড করা যায়নি','Check internet connection. Movement view still works from received GPS points.':'ইন্টারনেট সংযোগ পরীক্ষা করুন। গৃহীত জিপিএস বিন্দু দিয়ে চলাচলের দৃশ্য এখনো কাজ করে।','Fit trail':'পথ মানানসই করুন','Clear trail':'পথ মুছুন','Trail cleared':'পথ মোছা হয়েছে','Safety state':'নিরাপত্তার অবস্থা','Current position':'বর্তমান অবস্থান','Start position':'শুরুর অবস্থান','Accuracy area':'নির্ভুলতার এলাকা','North':'উত্তর','Scale':'স্কেল','Route':'পথ','Position source':'অবস্থানের উৎস','Simulated route':'সিমুলেটেড পথ','Hardware GPS':'হার্ডওয়্যার জিপিএস','seconds ago':'সেকেন্ড আগে','second ago':'সেকেন্ড আগে','just now':'এইমাত্র','stale':'পুরোনো','live':'লাইভ',
    'Movement map zoom':'চলাচলের মানচিত্র বড়-ছোট করা','Zoom in':'বড় করুন','Zoom out':'ছোট করুন','Movement route summary':'চলাচলের পথের সারসংক্ষেপ','Waiting for position':'অবস্থানের অপেক্ষা','Simulated position':'পরীক্ষামূলক অবস্থান','Hardware position':'আসল জিপিএস অবস্থান','Safety event':'নিরাপত্তার ঘটনা','Obstacle event':'বাধার ঘটনা','Emergency stop event':'জরুরি থামার ঘটনা','Fall-like event':'পড়ে যাওয়ার মতো ঘটনা','Fallback event':'বিকল্প নিরাপত্তা চালু হওয়ার ঘটনা','Drag to pan. Pinch or use + and − to zoom.':'টেনে সরান। দুই আঙুলে, অথবা + আর − দিয়ে বড়-ছোট করুন।','Following wheelchair':'হুইলচেয়ারের সঙ্গে সঙ্গে দেখা হচ্ছে','Follow paused. Dragging moved the view.':'অনুসরণ বন্ধ আছে। টেনে ভিউ সরানো হয়েছে।','Trail fitted to view':'পুরো পথ ভিউতে দেখা যাচ্ছে','Trail cleared. New movement will draw from here.':'পথ মোছা হয়েছে। নতুন চলাচল এখান থেকে আঁকা হবে।','Centered on wheelchair':'হুইলচেয়ার মাঝখানে আনা হয়েছে','No position yet':'এখনো অবস্থান পাওয়া যায়নি','Zoom':'বড়-ছোট','Current':'এখনকার অবস্থান','No position yet. The route will appear here.':'এখনো অবস্থান পাওয়া যায়নি। অবস্থান পেলেই এখানে পথ দেখা যাবে।','Simulated route · not the real location':'পরীক্ষামূলক পথ · আসল অবস্থান নয়','Hardware GPS route':'আসল জিপিএসের পথ',
    'Test environment':'পরীক্ষার পরিবেশ','Live Simulation':'লাইভ সিমুলেশন','Simulation only':'শুধু সিমুলেশন','Change simulation data here. Dashboard cards, status, alerts and companion readings update together.':'এখানে সিমুলেশনের তথ্য বদলান। ড্যাশবোর্ডের কার্ড, অবস্থা, সতর্কতা ও সঙ্গীর তথ্য একসঙ্গে হালনাগাদ হবে।','Simulation and dashboard are synchronized.':'সিমুলেশন ও ড্যাশবোর্ড সিঙ্ক করা হয়েছে।',
    'Normal':'স্বাভাবিক','Fever':'জ্বর','Low SpO2':'কম এসপিও২','Fall-like':'পড়ে যাওয়ার মতো','Obstacle':'বাধা','Medicine':'ওষুধ','Pi heartbeat lost':'পাই হার্টবিট হারিয়েছে','Temp low':'তাপমাত্রা কম','Heart rate attention':'হৃদস্পন্দনে মনোযোগ','Battery low':'ব্যাটারি কম','Turn left':'বামে ঘুরুন','Move forward':'সামনে চলুন','Turn right':'ডানে ঘুরুন','Reset simulation':'সিমুলেশন রিসেট করুন','Fall-like motion':'পড়ে যাওয়ার মতো নড়াচড়া','ESP32 fallback':'ইএসপি৩২ ফলব্যাক','Medicine due':'ওষুধের সময় হয়েছে',
    'Manual test values':'হাতে পরীক্ষার মান','Vitals Simulator':'শারীরিক তথ্যের সিমুলেটর','Change values to review the response. Companion readings update with the same values.':'প্রতিক্রিয়া দেখতে মান বদলান। সঙ্গীর তথ্যও একই মান অনুযায়ী বদলাবে।','Normal preset':'স্বাভাবিক প্রিসেট','Needs attention preset':'মনোযোগ প্রয়োজন প্রিসেট','Fever preset':'জ্বরের প্রিসেট','Heart rate, SpO2 and temperature history. Shaded bands are screening ranges only.':'হৃদস্পন্দন, এসপিও২ ও তাপমাত্রার ইতিহাস। ছায়াযুক্ত অংশ শুধু স্ক্রিনিং সীমা।',
    'Account and assignment':'অ্যাকাউন্ট ও নির্ধারণ','System Access':'সিস্টেম অ্যাক্সেস','Signed-in account':'সাইন ইন করা অ্যাকাউন্ট','Sections shown on this dashboard come only from your signed-in role.':'এই ড্যাশবোর্ডের বিভাগ শুধু আপনার সাইন ইন করা ভূমিকা অনুযায়ী দেখায়।','Wheelchair patient assignment':'হুইলচেয়ারে রোগী নির্ধারণ',
    'This wheelchair stays bound to one active patient. Doctor, patient, caregiver and relative view the same patient. Only doctor or admin confirmation can change assignment.':'এই হুইলচেয়ার একজন সক্রিয় রোগীর সঙ্গে যুক্ত থাকে। ডাক্তার, রোগী, যত্নকারী ও আত্মীয় একই রোগী দেখেন। শুধু ডাক্তার বা অ্যাডমিনের নিশ্চিতকরণে নির্ধারণ বদলাতে পারে।',
    'I confirm this assignment change':'আমি এই নির্ধারণ পরিবর্তন নিশ্চিত করছি','Assign to wheelchair':'হুইলচেয়ারে নির্ধারণ করুন','Automatic connection':'স্বয়ংক্রিয় সংযোগ','Loading connection configuration…':'সংযোগ কনফিগারেশন লোড হচ্ছে…','Connection settings come from config.json and backend discovery.':'সংযোগ সেটিংস কনফিগারেশন ফাইল ও ব্যাকএন্ড আবিষ্কার থেকে আসে।','Normal use needs no URL entry. Change endpoints in':'সাধারণ ব্যবহারে ইউআরএল লিখতে হয় না। এন্ডপয়েন্ট বদলান','or backend environment settings.':'অথবা ব্যাকএন্ড পরিবেশ সেটিংসে।',
    'Advanced connection override':'উন্নত সংযোগ ওভাররাইড','Admin and doctor troubleshooting only. Overrides apply to this browser session and do not change saved configuration.':'শুধু অ্যাডমিন ও ডাক্তারের সমস্যা সমাধানের জন্য। ওভাররাইড এই ব্রাউজার সেশনে প্রযোজ্য এবং সংরক্ষিত কনফিগারেশন বদলায় না।','Data source':'তথ্যের উৎস','Browser simulation':'ব্রাউজার সিমুলেশন','Proteus bridge':'প্রোটিয়াস ব্রিজ','Real hardware':'প্রকৃত হার্ডওয়্যার','Backend URL':'ব্যাকএন্ড ইউআরএল','Live Link URL':'লাইভ লিংক ইউআরএল','Raspberry Pi host':'রাস্পবেরি পাই হোস্ট','Secure role token':'নিরাপদ ভূমিকার টোকেন','Reconnect Live Link':'লাইভ লিংক আবার সংযোগ করুন','Disconnect':'সংযোগ বিচ্ছিন্ন করুন','Reconnect Raspberry Pi':'রাস্পবেরি পাই আবার সংযোগ করুন','Pi, Proteus and hardware reconnect automatically from configured endpoints.':'পাই, প্রোটিয়াস ও হার্ডওয়্যার কনফিগার করা এন্ডপয়েন্ট থেকে স্বয়ংক্রিয়ভাবে আবার সংযোগ করে।','Live Connection appears only after a verified snapshot or telemetry packet. No verified packet means Connection Lost.':'যাচাই করা স্ন্যাপশট বা টেলিমেট্রি প্যাকেট এলেই লাইভ সংযোগ দেখাবে। যাচাই করা প্যাকেট না এলে সংযোগ বিচ্ছিন্ন থাকবে।',
    'Admin only':'শুধু অ্যাডমিন','System Registry':'সিস্টেম রেজিস্ট্রি','Manual enrollment':'হাতে নিবন্ধন','One SYSTEM_ID is shared by Raspberry Pi, ESP32 and Arduino Mega. Each board keeps its own unique component ID. Admin manually enrolls the system, boards and care circle in the database.':'রাস্পবেরি পাই, ইএসপি৩২ ও আরডুইনো মেগা একটি সিস্টেম আইডি ভাগ করে। প্রতিটি বোর্ডের নিজস্ব অনন্য উপাদান আইডি থাকে। অ্যাডমিন ডেটাবেসে সিস্টেম, বোর্ড ও যত্নচক্র হাতে নিবন্ধন করেন।',
    'Sign in as admin to enroll or change registry records.':'রেজিস্ট্রি রেকর্ড নিবন্ধন বা বদলাতে অ্যাডমিন হিসেবে সাইন ইন করুন।','Enroll wheelchair system':'হুইলচেয়ার সিস্টেম নিবন্ধন করুন','Enroll system':'সিস্টেম নিবন্ধন করুন','Load registry':'রেজিস্ট্রি লোড করুন','Enroll Pi, ESP32 or Mega component':'পাই, ইএসপি৩২ বা মেগা উপাদান নিবন্ধন করুন','Enroll component':'উপাদান নিবন্ধন করুন','Enroll patient and care circle':'রোগী ও যত্নচক্র নিবন্ধন করুন','Patient, doctor, caregiver, relatives and all login accounts are created together. If any record fails, nothing is saved.':'রোগী, ডাক্তার, যত্নকারী, আত্মীয় ও সব লগইন অ্যাকাউন্ট একসঙ্গে তৈরি হয়। কোনো রেকর্ড ব্যর্থ হলে কিছুই সংরক্ষিত হয় না।','Assign patient to this wheelchair':'এই হুইলচেয়ারে রোগী নির্ধারণ করুন','Enroll care circle':'যত্নচক্র নিবন্ধন করুন','Reference':'তথ্যসূত্র','Project Information':'প্রকল্পের তথ্য',
    'Department of EEE, AIUB':'ইইই বিভাগ, এআইইউবি','Architecture':'কাঠামো','Raspberry Pi 5 high-level companion AI':'রাস্পবেরি পাই ৫ উচ্চস্তরের সঙ্গী এআই','Arduino Mega low-level safety and motors':'আরডুইনো মেগা নিম্নস্তরের নিরাপত্তা ও মোটর','Vitals screening model plus companion assistant. Trained on simulated labelled data at this stage.':'শারীরিক স্ক্রিনিং মডেল ও সঙ্গী সহকারী। এই পর্যায়ে সিমুলেটেড লেবেল করা তথ্যে প্রশিক্ষিত।','Honest limit':'সৎ সীমাবদ্ধতা','Simulated records, not real individuals. Screening only, not diagnosis. Pi 5 voice hardware test pending.':'সিমুলেটেড রেকর্ড, প্রকৃত ব্যক্তি নয়। শুধু স্ক্রিনিং, রোগ নির্ণয় নয়। পাই ৫ কণ্ঠ হার্ডওয়্যার পরীক্ষা বাকি।',
    'NOVA — Companion AI Chat':'নোভা — সঙ্গী এআই চ্যাট','+ New chat':'+ নতুন চ্যাট','New chat':'নতুন চ্যাট','Chat in English, Bangla or Roman Bangla. Use a suggestion or type your own question.':'ইংরেজি, বাংলা বা রোমান বাংলায় কথা বলুন। পরামর্শ ব্যবহার করুন অথবা নিজের প্রশ্ন লিখুন।','Previous chats':'আগের চ্যাট','No previous chats yet.':'এখনো আগের চ্যাট নেই।','Delete chat':'চ্যাট মুছুন','Send':'পাঠান','Simulated data demo':'সিমুলেটেড তথ্যের প্রদর্শনী','Screening only, not diagnosis':'শুধু স্ক্রিনিং, রোগ নির্ণয় নয়',
    'hi':'হাই','how is my condition':'আমার অবস্থা কেমন','medicine time':'ওষুধের সময়','ami valo achi na':'আমি ভালো আছি না','play a song':'গান চালান','call my son':'আমার ছেলেকে ডাকুন','banglay bolo':'বাংলায় বলুন','tell me a joke':'একটি কৌতুক বলুন',
    'Dashboard display controls':'ড্যাশবোর্ড প্রদর্শন নিয়ন্ত্রণ','Dashboard views':'ড্যাশবোর্ডের দৃশ্য','Assigned patient and current state':'নির্ধারিত রোগী ও বর্তমান অবস্থা','Live vital signs':'লাইভ শারীরিক তথ্য','Patient care':'রোগীর যত্ন','Map views':'মানচিত্রের দৃশ্য','Google Maps wheelchair location':'গুগল ম্যাপসে হুইলচেয়ারের অবস্থান','Top-down wheelchair movement trail':'উপর থেকে হুইলচেয়ারের চলাচলের পথ','Wheelchair corridor simulation':'হুইলচেয়ার করিডোর সিমুলেশন','Heart rate, SpO2 and temperature history chart':'হৃদস্পন্দন, এসপিও২ ও তাপমাত্রার ইতিহাসের চার্ট','Patient to assign':'নির্ধারণের রোগী','Live Link WebSocket URL':'লাইভ লিংক ওয়েবসকেট ইউআরএল','Filled after sign in':'সাইন ইনের পর পূরণ হবে','Ask about condition, medicine, doctor or appointment…':'অবস্থা, ওষুধ, ডাক্তার বা সাক্ষাৎ সম্পর্কে জিজ্ঞাসা করুন…','Ask NOVA':'নোভাকে জিজ্ঞাসা করুন','Open NOVA AI chatbot':'নোভা এআই চ্যাটবট খুলুন','Close AI chatbot':'এআই চ্যাটবট বন্ধ করুন','Open AI chatbot':'এআই চ্যাটবট খুলুন',
    'Live Connection':'লাইভ সংযোগ','Connection Lost':'সংযোগ বিচ্ছিন্ন','connected':'সংযুক্ত','disconnected':'সংযোগ নেই','Delay':'বিলম্ব','Stale data — reconnecting':'পুরোনো তথ্য — আবার সংযোগ হচ্ছে','Reconnecting automatically':'স্বয়ংক্রিয়ভাবে আবার সংযোগ হচ্ছে','Moving forward':'সামনে চলছে','Turning left':'বামে ঘুরছে','Turning right':'ডানে ঘুরছে','Emergency stopped':'জরুরি থামানো হয়েছে','Stopped — obstacle ahead':'থেমেছে — সামনে বাধা','Stopped — fall-like motion':'থেমেছে — পড়ে যাওয়ার মতো নড়াচড়া','Stopped — fallback active':'থেমেছে — ফলব্যাক সক্রিয়','Unknown — link offline':'অজানা — সংযোগ নেই','Movement blocked':'চলাচল বন্ধ',
    'Admin View':'অ্যাডমিন দৃশ্য','Doctor View':'ডাক্তারের দৃশ্য','Patient View':'রোগীর দৃশ্য','Caregiver View':'যত্নকারীর দৃশ্য','Family View':'পরিবারের দৃশ্য','Accounts, registry, assignment and all dashboard sections.':'অ্যাকাউন্ট, রেজিস্ট্রি, নির্ধারণ ও সব ড্যাশবোর্ড বিভাগ।','Full readings, alerts, care profile and controls.':'পূর্ণ তথ্য, সতর্কতা, যত্নের তথ্য ও নিয়ন্ত্রণ।','Simple condition, medicine and companion support.':'সহজ অবস্থা, ওষুধ ও সঙ্গীর সহায়তা।','Medicine, alerts, movement and daily care actions.':'ওষুধ, সতর্কতা, চলাচল ও দৈনিক যত্নের কাজ।','Plain condition summary, movement and emergency alerts only.':'শুধু সহজ অবস্থার সারসংক্ষেপ, চলাচল ও জরুরি সতর্কতা।','Sign in to see your role dashboard.':'আপনার ভূমিকার ড্যাশবোর্ড দেখতে সাইন ইন করুন।',
    'Stable simulated profile':'স্থিতিশীল সিমুলেটেড প্রোফাইল','Watch simulated profile':'পর্যবেক্ষণের সিমুলেটেড প্রোফাইল','Attention simulated profile':'মনোযোগের সিমুলেটেড প্রোফাইল','Mobility support, daily medicine reminder and family update on request.':'চলাচলে সহায়তা, প্রতিদিন ওষুধের স্মরণ ও অনুরোধে পরিবারকে হালনাগাদ।','Watch breathing comfort, medicine on time and caregiver check twice daily.':'শ্বাসের স্বস্তি দেখুন, সময়মতো ওষুধ দিন এবং যত্নকারী দিনে দুইবার পরীক্ষা করুন।','Needs attention screening, recheck readings and inform doctor and family.':'মনোযোগ প্রয়োজন স্ক্রিনিং, তথ্য আবার পরীক্ষা করুন এবং ডাক্তার ও পরিবারকে জানান।',
    'Female':'নারী','Male':'পুরুষ','Other':'অন্য','Blood':'রক্ত','Allergy':'অ্যালার্জি','Caregiver':'যত্নকারী','Next':'পরবর্তী','Emergency':'জরুরি','Condition':'অবস্থা','Review':'পর্যালোচনা','Verified simulated doctor prescription':'যাচাই করা সিমুলেটেড ডাক্তারের প্রেসক্রিপশন','Internal Medicine':'অভ্যন্তরীণ চিকিৎসা','Cardiology':'হৃদরোগবিদ্যা','Geriatric Medicine':'বার্ধক্য চিকিৎসা','Trained caregiver':'প্রশিক্ষিত যত্নকারী','Son':'ছেলে','Wife':'স্ত্রী','Daughter':'মেয়ে','Hypertension':'উচ্চ রক্তচাপ','Osteoporosis risk':'অস্টিওপোরোসিসের ঝুঁকি','Type 2 diabetes':'টাইপ ২ ডায়াবেটিস','High cholesterol':'উচ্চ কোলেস্টেরল','Acid reflux':'অ্যাসিড রিফ্লাক্স','Penicillin — confirm with doctor':'পেনিসিলিন — ডাক্তারের সঙ্গে নিশ্চিত করুন','No known allergy recorded':'জানা অ্যালার্জি রেকর্ড নেই','Dust sensitivity recorded':'ধুলোর সংবেদনশীলতা রেকর্ড আছে',
    'Dec':'ডিসেম্বর','Jan':'জানুয়ারি','AM':'সকাল','PM':'বিকাল','yrs':'বছর','tablet':'ট্যাবলেট','capsule':'ক্যাপসুল','once daily':'দিনে একবার','twice daily':'দিনে দুইবার','after breakfast':'নাশতার পর','after breakfast and dinner':'নাশতা ও রাতের খাবারের পর','with food':'খাবারের সঙ্গে','before sleep':'ঘুমানোর আগে','after dinner':'রাতের খাবারের পর','before breakfast':'নাশতার আগে','for':'জন্য','days':'দিন','Calcium and Vitamin D':'ক্যালসিয়াম ও ভিটামিন ডি',
    'Dr.':'ডা.','Farida Begum':'ফরিদা বেগম','Monir Hossain':'মনির হোসেন','Rokeya Sultana':'রোকেয়া সুলতানা','Sharmin Akter':'শারমিন আক্তার','Mahmudul Hasan':'মাহমুদুল হাসান','Farhana Chowdhury':'ফারহানা চৌধুরী','Nusrat Jahan':'নুসরাত জাহান','Sohel Rana':'সোহেল রানা','Mst. Nasima Khatun':'মোছা. নাসিমা খাতুন','Tanvir Hasan':'তানভীর হাসান','Shahina Akter':'শাহিনা আক্তার','Farzana Ahmed':'ফারজানা আহমেদ','Dhaka':'ঢাকা','Chattogram':'চট্টগ্রাম','Khulna':'খুলনা',
    'Amlodipine':'অ্যামলোডিপাইন','Metformin':'মেটফরমিন','Atorvastatin':'অ্যাটরভাস্টাটিন','Losartan':'লোসার্টান','Omeprazole':'ওমেপ্রাজোল','mg':'মিগ্রা','BPM':'বিপিএম','SpO2':'এসপিও২','GPS':'জিপিএস','NOVA':'নোভা','AI':'এআই','AIUB':'এআইইউবি','EEE':'ইইই','PDF':'পিডিএফ','URL':'ইউআরএল','ID':'আইডি','ESP32':'ইএসপি৩২','Proteus':'প্রোটিয়াস','Arduino':'আরডুইনো','Mega':'মেগা','Raspberry':'রাস্পবেরি','Pi':'পাই','Live Link':'লাইভ লিংক','GitHub Pages':'গিটহাব পেজ','GitHub':'গিটহাব','Google':'গুগল','Maps':'মানচিত্র','Wheelchair':'হুইলচেয়ার','Dark':'ডার্ক','Light':'লাইট','English':'ইংরেজি','Bangla':'বাংলা','Roman Bangla':'রোমান বাংলা',
    'EMERGENCY STOP':'জরুরি থামানো','OBSTACLE STOP':'বাধায় থামানো','FALL-LIKE MOTION':'পড়ে যাওয়ার মতো নড়াচড়া','ESP32 FALLBACK':'ইএসপি৩২ ফলব্যাক','SPO2 LOW':'এসপিও২ কম','TEMP LOW':'তাপমাত্রা কম','TEMP HIGH':'তাপমাত্রা বেশি','HEART RATE ATTENTION':'হৃদস্পন্দনে মনোযোগ','BATTERY LOW':'ব্যাটারি কম','MEDICINE REMINDER':'ওষুধের স্মরণ','NEEDS ATTENTION':'মনোযোগ প্রয়োজন','SAFE SPACE':'নিরাপদ জায়গা','OBSTACLE':'বাধা','START':'শুরু',
    'Mega veto active. Motors stopped.':'মেগার ভেটো সক্রিয়। মোটর থেমেছে।','Obstacle within stop zone. Forward movement blocked.':'থামানোর এলাকায় বাধা। সামনে চলাচল বন্ধ।','Chair stopped safely. Family alert queued.':'চেয়ার নিরাপদে থেমেছে। পরিবারের সতর্কতা সারিতে আছে।','Pi heartbeat lost. ESP32 alert active. Movement cancelled.':'পাই হার্টবিট হারিয়েছে। ইএসপি৩২ সতর্কতা সক্রিয়। চলাচল বাতিল।','Screening needs attention. Recheck and inform family.':'স্ক্রিনিংয়ে মনোযোগ প্রয়োজন। আবার পরীক্ষা করে পরিবারকে জানান।','Recheck temperature and ask how patient feels.':'তাপমাত্রা আবার পরীক্ষা করুন এবং রোগী কেমন অনুভব করছেন জিজ্ঞাসা করুন।','Medicine reminder remains queued as secondary alert.':'ওষুধের স্মরণ দ্বিতীয় সতর্কতা হিসেবে সারিতে আছে।','Rest and recheck the reading.':'বিশ্রাম নিন এবং তথ্য আবার পরীক্ষা করুন।','Charge before travel. Movement speed should stay limited.':'যাত্রার আগে চার্জ করুন। চলাচলের গতি সীমিত থাকা উচিত।','Medicine reminder remains queued.':'ওষুধের স্মরণ সারিতে আছে।','Saved medicine reminder is due. No dose change.':'সংরক্ষিত ওষুধের স্মরণের সময় হয়েছে। ডোজ বদলাবেন না।','Hall pulses':'হল পালস','Temp':'তাপমাত্রা','older':'আগের','latest':'সর্বশেষ','band':'সীমা','Waiting for a valid GPS fix…':'বৈধ জিপিএস ফিক্সের অপেক্ষা করা হচ্ছে…','Trail':'পথ','points':'বিন্দু','simulated':'সিমুলেটেড','hardware':'হার্ডওয়্যার','grid':'গ্রিড',
    'Simulated GPS route':'সিমুলেটেড জিপিএস পথ','GPS fix received':'জিপিএস ফিক্স পাওয়া গেছে','Simulated position for testing. Not the real wheelchair location.':'পরীক্ষার জন্য সিমুলেটেড অবস্থান। প্রকৃত হুইলচেয়ারের অবস্থান নয়।','Position from the wheelchair GPS through backend / Live Link.':'ব্যাকএন্ড / লাইভ লিংকের মাধ্যমে হুইলচেয়ারের জিপিএস থেকে অবস্থান।','Last GPS packet rejected':'সর্বশেষ জিপিএস প্যাকেট প্রত্যাখ্যাত','gps missing':'জিপিএস নেই','gps coordinates missing':'জিপিএস স্থানাঙ্ক নেই','gps latitude out of range':'জিপিএস অক্ষাংশ সীমার বাইরে','gps longitude out of range':'জিপিএস দ্রাঘিমাংশ সীমার বাইরে','gps null island rejected':'শূন্য জিপিএস অবস্থান প্রত্যাখ্যাত','gps no fix':'জিপিএস ফিক্স নেই','gps speed out of range':'জিপিএস গতি সীমার বাইরে','gps heading out of range':'জিপিএস দিক সীমার বাইরে','gps accuracy out of range':'জিপিএস নির্ভুলতা সীমার বাইরে','gps satellites invalid':'জিপিএস স্যাটেলাইট অবৈধ','gps timestamp missing or invalid':'জিপিএস সময় নেই বা অবৈধ','gps timestamp in future':'জিপিএস সময় ভবিষ্যতে',
    'Signed in as':'সাইন ইন করা হয়েছে','simulated demo':'সিমুলেটেড ডেমো','simulated':'সিমুলেটেড','demo':'ডেমো','Sections shown come only from this role.':'বিভাগ শুধু এই ভূমিকা অনুযায়ী দেখায়।','simulated demo login, simulated data only':'সিমুলেটেড ডেমো লগইন, শুধু সিমুলেটেড তথ্য','Signing in…':'সাইন ইন হচ্ছে…','Backend unreachable and simulated demo login did not match. Check Project/Device ID and password.':'ব্যাকএন্ড পাওয়া যায়নি এবং সিমুলেটেড ডেমো লগইন মেলেনি। প্রকল্প/ডিভাইস আইডি ও পাসওয়ার্ড পরীক্ষা করুন।','This password matches more than one user on this wheelchair. Enter your username as well, then sign in again.':'এই পাসওয়ার্ড এই হুইলচেয়ারের একাধিক ব্যবহারকারীর সঙ্গে মেলে। ব্যবহারকারীর নামও লিখে আবার সাইন ইন করুন।','Login failed':'লগইন ব্যর্থ','Device accounts cannot open the human dashboard.':'ডিভাইস অ্যাকাউন্ট মানুষের ড্যাশবোর্ড খুলতে পারে না।','Sign in with a human user password.':'মানুষ ব্যবহারকারীর পাসওয়ার্ড দিয়ে সাইন ইন করুন।','Session expired. Sign in again.':'সেশনের মেয়াদ শেষ। আবার সাইন ইন করুন।','Signed out. Sign in to see your role dashboard.':'সাইন আউট হয়েছে। আপনার ভূমিকার ড্যাশবোর্ড দেখতে সাইন ইন করুন।','Not signed in. Sign in with Project/Device ID and your dedicated password.':'সাইন ইন করা নেই। প্রকল্প/ডিভাইস আইডি ও আপনার নিজের পাসওয়ার্ড দিয়ে সাইন ইন করুন।','Offline session restored':'অফলাইন সেশন পুনরুদ্ধার হয়েছে','Sign in to view prescription information.':'প্রেসক্রিপশনের তথ্য দেখতে সাইন ইন করুন।',
    'admin':'অ্যাডমিন','doctor':'ডাক্তার','patient':'রোগী','caregiver':'যত্নকারী','relative':'আত্মীয়','device':'ডিভাইস','active':'সক্রিয়','maintenance':'রক্ষণাবেক্ষণ','inactive':'নিষ্ক্রিয়','retired':'অবসরপ্রাপ্ত','fault':'ত্রুটি',
    'System ID':'সিস্টেম আইডি','System name':'সিস্টেমের নাম','System status':'সিস্টেমের অবস্থা','Assigned patient ID optional':'নির্ধারিত রোগীর আইডি ঐচ্ছিক','Assigned patient ID':'নির্ধারিত রোগীর আইডি','Notes':'নোট','System notes':'সিস্টেম নোট','Component system ID':'উপাদানের সিস্টেম আইডি','Component type':'উপাদানের ধরন','Component ID':'উপাদান আইডি','Serial number':'ক্রমিক নম্বর','Model':'মডেল','Firmware version':'ফার্মওয়্যার সংস্করণ','Component status':'উপাদানের অবস্থা','Patient ID optional':'রোগীর আইডি ঐচ্ছিক','Component patient ID':'উপাদানের রোগীর আইডি','Device account username optional':'ডিভাইস অ্যাকাউন্টের ব্যবহারকারীর নাম ঐচ্ছিক','Device account username':'ডিভাইস অ্যাকাউন্টের ব্যবহারকারীর নাম','Device account password optional':'ডিভাইস অ্যাকাউন্টের পাসওয়ার্ড ঐচ্ছিক','Device account password':'ডিভাইস অ্যাকাউন্টের পাসওয়ার্ড','Care circle system ID':'যত্নচক্রের সিস্টেম আইডি','Patient name':'রোগীর নাম','Patient ID':'রোগীর আইডি','Age':'বয়স','Patient age':'রোগীর বয়স','Patient sex':'রোগীর লিঙ্গ','Blood group':'রক্তের গ্রুপ','District':'জেলা','Patient district':'রোগীর জেলা','Conditions comma separated':'কমা দিয়ে অবস্থা','Conditions':'অবস্থা','Allergies comma separated':'কমা দিয়ে অ্যালার্জি','Allergies':'অ্যালার্জি','Patient username':'রোগীর ব্যবহারকারীর নাম','Patient password':'রোগীর পাসওয়ার্ড','Doctor name':'ডাক্তারের নাম','Specialty':'বিশেষত্ব','Doctor specialty':'ডাক্তারের বিশেষত্ব','Hospital':'হাসপাতাল','Doctor hospital':'ডাক্তারের হাসপাতাল','Doctor district':'ডাক্তারের জেলা','Doctor username':'ডাক্তারের ব্যবহারকারীর নাম','Doctor password':'ডাক্তারের পাসওয়ার্ড','Caregiver name':'যত্নকারীর নাম','Caregiver district':'যত্নকারীর জেলা','Training level':'প্রশিক্ষণের স্তর','Caregiver training':'যত্নকারীর প্রশিক্ষণ','Caregiver username':'যত্নকারীর ব্যবহারকারীর নাম','Caregiver password':'যত্নকারীর পাসওয়ার্ড','Relative name':'আত্মীয়ের নাম','Relationship':'সম্পর্ক','Relative relationship':'আত্মীয়ের সম্পর্ক','Relative username':'আত্মীয়ের ব্যবহারকারীর নাম','Relative password':'আত্মীয়ের পাসওয়ার্ড','Second relative name':'দ্বিতীয় আত্মীয়ের নাম','Second relative relationship':'দ্বিতীয় আত্মীয়ের সম্পর্ক','Second relative username':'দ্বিতীয় আত্মীয়ের ব্যবহারকারীর নাম','Second relative password':'দ্বিতীয় আত্মীয়ের পাসওয়ার্ড','Relative 1':'আত্মীয় ১','Relative 2 optional':'আত্মীয় ২ ঐচ্ছিক',
    'Admin access active. Manual enrollment is enabled.':'অ্যাডমিন প্রবেশ সক্রিয়। হাতে নিবন্ধন চালু আছে।','Enrolling system…':'সিস্টেম নিবন্ধন হচ্ছে…','System enrolled.':'সিস্টেম নিবন্ধিত হয়েছে।','System enrollment failed':'সিস্টেম নিবন্ধন ব্যর্থ','Loading registry…':'রেজিস্ট্রি লোড হচ্ছে…','Registry loaded.':'রেজিস্ট্রি লোড হয়েছে।','Registry load failed':'রেজিস্ট্রি লোড ব্যর্থ','Enrolling component…':'উপাদান নিবন্ধন হচ্ছে…','Component enrolled':'উপাদান নিবন্ধিত হয়েছে','Component enrollment failed':'উপাদান নিবন্ধন ব্যর্থ','Enrolling care circle…':'যত্নচক্র নিবন্ধন হচ্ছে…','Care circle enrolled for':'যত্নচক্র নিবন্ধিত হয়েছে','Accounts created':'অ্যাকাউন্ট তৈরি হয়েছে','Care circle enrollment failed':'যত্নচক্র নিবন্ধন ব্যর্থ','Care circle':'যত্নচক্র','Serial pending':'ক্রমিক নম্বর বাকি','Serial':'ক্রমিক নম্বর','Firmware':'ফার্মওয়্যার','not assigned':'নির্ধারিত নয়','Admin login required':'অ্যাডমিন লগইন প্রয়োজন',
    'Pending verification':'যাচাই বাকি','Not found':'পাওয়া যায়নি','Confidence':'আস্থা','Warnings':'সতর্কতা','Missing':'অনুপস্থিত','Nothing updates until doctor or caregiver confirms.':'ডাক্তার বা যত্নকারী নিশ্চিত না করা পর্যন্ত কিছু হালনাগাদ হয় না।','Ignored prescription for another patient or wheelchair.':'অন্য রোগী বা হুইলচেয়ারের প্রেসক্রিপশন উপেক্ষা করা হয়েছে।','Reading prescription locally through backend…':'ব্যাকএন্ডের মাধ্যমে স্থানীয়ভাবে প্রেসক্রিপশন পড়া হচ্ছে…','Could not read PDF':'পিডিএফ পড়া যায়নি','Please upload a text PDF or verify manually.':'টেক্সট পিডিএফ আপলোড করুন অথবা হাতে যাচাই করুন।','Only a signed-in doctor, caregiver or admin can verify a prescription.':'শুধু সাইন ইন করা ডাক্তার, যত্নকারী বা অ্যাডমিন প্রেসক্রিপশন যাচাই করতে পারেন।','Warnings found. Confirm only after checking original prescription.':'সতর্কতা পাওয়া গেছে। মূল প্রেসক্রিপশন পরীক্ষা করার পরই নিশ্চিত করুন।','Verified prescription applied to reminders and NOVA.':'যাচাই করা প্রেসক্রিপশন স্মরণ ও নোভায় প্রয়োগ হয়েছে।','Prescription rejected. No medication changed.':'প্রেসক্রিপশন প্রত্যাখ্যাত হয়েছে। কোনো ওষুধ বদলায়নি।','Verification failed':'যাচাই ব্যর্থ','Current screening values are within dashboard screening range. Continue verified prescription routine.':'বর্তমান স্ক্রিনিং মান ড্যাশবোর্ডের স্ক্রিনিং সীমার মধ্যে আছে। যাচাই করা প্রেসক্রিপশনের নিয়ম চালিয়ে যান।','Critical screening value. Contact doctor or emergency service now. Do not change medicine dose.':'গুরুতর স্ক্রিনিং মান। এখনই ডাক্তার বা জরুরি সেবায় যোগাযোগ করুন। ওষুধের ডোজ বদলাবেন না।','Screening value needs attention. Recheck reading and inform doctor or caregiver. Follow verified prescription only.':'স্ক্রিনিং মানে মনোযোগ প্রয়োজন। তথ্য আবার পরীক্ষা করে ডাক্তার বা যত্নকারীকে জানান। শুধু যাচাই করা প্রেসক্রিপশন অনুসরণ করুন।','NORMAL':'স্বাভাবিক','ATTENTION':'মনোযোগ','CRITICAL':'গুরুতর','NOVA care alert':'নোভা যত্ন সতর্কতা',
    'Reconnecting to configured Live Link':'কনফিগার করা লাইভ লিংকে আবার সংযোগ হচ্ছে','Live Connection appears only after a verified packet.':'যাচাই করা প্যাকেট এলেই লাইভ সংযোগ দেখাবে।','Synced':'সিঙ্ক হয়েছে','Syncing':'সিঙ্ক হচ্ছে','Offline-ready':'অফলাইনের জন্য প্রস্তুত','queued':'সারিতে আছে','Backend':'ব্যাকএন্ড','Backend unreachable':'ব্যাকএন্ড পাওয়া যায়নি',
    'Only a signed-in doctor or admin can change assignment.':'শুধু সাইন ইন করা ডাক্তার বা অ্যাডমিন নির্ধারণ বদলাতে পারেন।','Tick confirmation before changing the assigned patient.':'নির্ধারিত রোগী বদলানোর আগে নিশ্চিতকরণে টিক দিন।','Assigned':'নির্ধারিত হয়েছে','All roles now view this same patient.':'সব ভূমিকা এখন এই একই রোগী দেখে।','Ignored mismatched data':'অমিল তথ্য উপেক্ষা করা হয়েছে','Configured system':'কনফিগার করা সিস্টেম','does not match assigned wheelchair':'নির্ধারিত হুইলচেয়ারের সঙ্গে মেলে না','Data stays blocked until configuration is corrected.':'কনফিগারেশন ঠিক না করা পর্যন্ত তথ্য বন্ধ থাকবে।',
    'Hello, my friend. I am your wheelchair companion. Ask me about condition, medicine time, doctor appointment, or just talk with me. How is your day going so far?':'হ্যালো, আমার বন্ধু। আমি আপনার হুইলচেয়ার সঙ্গী। অবস্থা, ওষুধের সময়, ডাক্তারের সাক্ষাৎ সম্পর্কে জিজ্ঞাসা করুন অথবা শুধু আমার সঙ্গে কথা বলুন। আজ আপনার দিন কেমন যাচ্ছে?',
    'Readings need attention. Recheck properly and inform family or doctor. Screening only, not diagnosis.':'তথ্যে মনোযোগ প্রয়োজন। ঠিকভাবে আবার পরীক্ষা করে পরিবার বা ডাক্তারকে জানান। শুধু স্ক্রিনিং, রোগ নির্ণয় নয়।',
    'Switch dashboard language to English':'ড্যাশবোর্ডের ভাষা ইংরেজিতে বদলান','Switch dark or light mode':'ডার্ক বা লাইট মোড বদলান','km/h':'কিমি/ঘণ্টা','ms':'মিলিসেকেন্ড','RTT':'রাউন্ড-ট্রিপ সময়','Seq':'ক্রম','m grid':'মিটার গ্রিড','Assignment':'নির্ধারণ','Wheelchair':'হুইলচেয়ার'
  };
  var WORDS = {
    the:'',am:'',come:'আসে',comes:'আসে',a:'একটি',an:'একটি',and:'ও',or:'অথবা',of:'এর',to:'তে',in:'এ',on:'এ',for:'জন্য',with:'সঙ্গে',without:'ছাড়া',only:'শুধু',not:'নয়',no:'না',yes:'হ্যাঁ',is:'হয়',are:'হয়',was:'ছিল',were:'ছিল',be:'হওয়া',been:'হয়েছে',has:'আছে',have:'আছে',had:'ছিল',will:'হবে',can:'পারে',cannot:'পারে না',must:'অবশ্যই',should:'উচিত',please:'অনুগ্রহ করে',check:'পরীক্ষা করুন',change:'বদলান',changed:'বদলেছে',update:'হালনাগাদ',updated:'হালনাগাদ হয়েছে',loading:'লোড হচ্ছে',loaded:'লোড হয়েছে',failed:'ব্যর্থ',failure:'ব্যর্থতা',error:'ত্রুটি',warning:'সতর্কতা',warnings:'সতর্কতা',status:'অবস্থা',system:'সিস্টেম',dashboard:'ড্যাশবোর্ড',section:'বিভাগ',sections:'বিভাগ',role:'ভূমিকা',account:'অ্যাকাউন্ট',user:'ব্যবহারকারী',users:'ব্যবহারকারী',login:'লগইন',password:'পাসওয়ার্ড',username:'ব্যবহারকারীর নাম',patient:'রোগী',doctor:'ডাক্তার',caregiver:'যত্নকারী',relative:'আত্মীয়',family:'পরিবার',admin:'অ্যাডমিন',device:'ডিভাইস',wheelchair:'হুইলচেয়ার',medicine:'ওষুধ',medication:'ওষুধ',prescription:'প্রেসক্রিপশন',condition:'অবস্থা',conditions:'অবস্থা',allergy:'অ্যালার্জি',allergies:'অ্যালার্জি',appointment:'সাক্ষাৎ',emergency:'জরুরি',alert:'সতর্কতা',alerts:'সতর্কতা',connection:'সংযোগ',connected:'সংযুক্ত',disconnected:'সংযোগ নেই',backend:'ব্যাকএন্ড',hardware:'হার্ডওয়্যার',simulation:'সিমুলেশন',simulated:'সিমুলেটেড',data:'তথ্য',screening:'স্ক্রিনিং',diagnosis:'রোগ নির্ণয়',normal:'স্বাভাবিক',attention:'মনোযোগ',critical:'গুরুতর',live:'লাইভ',stale:'পুরোনো',source:'উৎস',configured:'কনফিগার করা',configuration:'কনফিগারেশন',settings:'সেটিংস',endpoint:'এন্ডপয়েন্ট',endpoints:'এন্ডপয়েন্ট',registry:'রেজিস্ট্রি',component:'উপাদান',components:'উপাদান',serial:'ক্রমিক',firmware:'ফার্মওয়্যার',model:'মডেল',notes:'নোট',name:'নাম',district:'জেলা',hospital:'হাসপাতাল',specialty:'বিশেষত্ব',training:'প্রশিক্ষণ',relationship:'সম্পর্ক',age:'বয়স',sex:'লিঙ্গ',blood:'রক্ত',group:'গ্রুপ',optional:'ঐচ্ছিক',required:'প্রয়োজন',missing:'অনুপস্থিত',invalid:'অবৈধ',valid:'বৈধ',verified:'যাচাই করা',verification:'যাচাই',pending:'বাকি',confirm:'নিশ্চিত করুন',reject:'প্রত্যাখ্যান করুন',rejected:'প্রত্যাখ্যাত',upload:'আপলোড',read:'পড়ুন',apply:'প্রয়োগ করুন',assign:'নির্ধারণ করুন',assigned:'নির্ধারিত',assignment:'নির্ধারণ',enroll:'নিবন্ধন করুন',enrollment:'নিবন্ধন',enrolled:'নিবন্ধিত',load:'লোড করুন',save:'সংরক্ষণ করুন',saved:'সংরক্ষিত',create:'তৈরি করুন',created:'তৈরি হয়েছে',delete:'মুছুন',clear:'মুছুন',open:'খুলুন',close:'বন্ধ করুন',send:'পাঠান',ask:'জিজ্ঞাসা করুন',chat:'চ্যাট',previous:'আগের',new:'নতুন',history:'ইতিহাস',location:'অবস্থান',map:'মানচিত্র',maps:'মানচিত্র',route:'পথ',trail:'পথ',speed:'গতি',heading:'দিক',accuracy:'নির্ভুলতা',satellites:'স্যাটেলাইট',coordinates:'স্থানাঙ্ক',position:'অবস্থান',movement:'চলাচল',moving:'চলছে',stationary:'স্থির',forward:'সামনে',left:'বামে',right:'ডানে',turn:'ঘুরুন',turning:'ঘুরছে',obstacle:'বাধা',stop:'থামান',stopped:'থেমেছে',fall:'পড়ে যাওয়া',battery:'ব্যাটারি',temperature:'তাপমাত্রা',heart:'হৃদয়',rate:'হার',fever:'জ্বর',low:'কম',high:'বেশি',preset:'প্রিসেট',values:'মান',value:'মান',reading:'তথ্য',readings:'তথ্য',recheck:'আবার পরীক্ষা করুন',inform:'জানান',contact:'যোগাযোগ করুন',service:'সেবা',dose:'ডোজ',daily:'প্রতিদিন',time:'সময়',review:'পর্যালোচনা',confidence:'আস্থা',found:'পাওয়া গেছে',nothing:'কিছুই নয়',until:'পর্যন্ত',after:'পরে',before:'আগে',now:'এখন',today:'আজ',day:'দিন',days:'দিন',second:'সেকেন্ড',seconds:'সেকেন্ড',ago:'আগে',distance:'দূরত্ব',points:'বিন্দু',point:'বিন্দু',scale:'স্কেল',grid:'গ্রিড',north:'উত্তর',start:'শুরু',current:'বর্তমান',safety:'নিরাপত্তা',follow:'অনুসরণ করুন',copy:'অনুলিপি করুন',copied:'অনুলিপি হয়েছে',ready:'প্রস্তুত',waiting:'অপেক্ষা করা হচ্ছে',internet:'ইন্টারনেট',offline:'অফলাইন',online:'অনলাইন',sync:'সিঙ্ক',synced:'সিঙ্ক হয়েছে',syncing:'সিঙ্ক হচ্ছে',queued:'সারিতে আছে',delay:'বিলম্ব',latency:'বিলম্ব',reconnect:'আবার সংযোগ করুন',reconnecting:'আবার সংযোগ হচ্ছে',automatically:'স্বয়ংক্রিয়ভাবে',manual:'হাতে',manually:'হাতে',advanced:'উন্নত',override:'ওভাররাইড',troubleshooting:'সমস্যা সমাধান',session:'সেশন',expired:'মেয়াদ শেষ',demo:'ডেমো',security:'নিরাপত্তা',real:'প্রকৃত',use:'ব্যবহার',using:'ব্যবহার করে',used:'ব্যবহৃত',information:'তথ্য',project:'প্রকল্প',reference:'তথ্যসূত্র',architecture:'কাঠামো',limit:'সীমাবদ্ধতা',records:'রেকর্ড',individuals:'ব্যক্তি',voice:'কণ্ঠ',test:'পরীক্ষা',testing:'পরীক্ষা',environment:'পরিবেশ',controls:'নিয়ন্ত্রণ',control:'নিয়ন্ত্রণ',display:'প্রদর্শন',view:'দৃশ্য',views:'দৃশ্য',overview:'সারসংক্ষেপ',care:'যত্ন',profile:'তথ্য',schedule:'সময়সূচি',reminder:'স্মরণ',vitals:'শারীরিক তথ্য',chart:'চার্ট',graph:'গ্রাফ',legend:'ব্যাখ্যা',band:'সীমা',older:'আগের',latest:'সর্বশেষ',label:'লেবেল',button:'বোতাম',field:'ঘর',fields:'ঘর',form:'ফর্ম',option:'বিকল্প',options:'বিকল্প',title:'শিরোনাম',message:'বার্তা',question:'প্রশ্ন',suggestion:'পরামর্শ',type:'ধরন',own:'নিজের',each:'প্রতিটি',every:'প্রতিটি',all:'সব',same:'একই',another:'অন্য',more:'আরও',than:'চেয়ে',one:'এক',two:'দুই',first:'প্রথম',second:'দ্বিতীয়',third:'তৃতীয়',active:'সক্রিয়',inactive:'নিষ্ক্রিয়',maintenance:'রক্ষণাবেক্ষণ',retired:'অবসরপ্রাপ্ত',fault:'ত্রুটি',female:'নারী',male:'পুরুষ',other:'অন্য',unknown:'অজানা',ignored:'উপেক্ষা করা হয়েছে',mismatched:'অমিল',match:'মেলে',matches:'মেলে',unreachable:'পাওয়া যায়নি',reachable:'পাওয়া যায়',discovery:'আবিষ্কার',environment:'পরিবেশ',browser:'ব্রাউজার',host:'হোস্ট',token:'টোকেন',secure:'নিরাপদ',access:'প্রবেশ',sign:'সাইন',signed:'সাইন ইন করা',out:'আউট',in:'ইন',as:'হিসেবে',by:'দ্বারা',from:'থেকে',into:'মধ্যে',through:'মাধ্যমে',within:'মধ্যে',outside:'বাইরে',inside:'ভিতরে',above:'উপরে',below:'নিচে',between:'মধ্যে',during:'সময়',when:'যখন',where:'কোথায়',what:'কী',how:'কেমন',why:'কেন',this:'এই',that:'সেই',these:'এই',those:'সেই',it:'এটি',its:'এর',you:'আপনি',your:'আপনার',we:'আমরা',our:'আমাদের',i:'আমি',my:'আমার',me:'আমাকে',friend:'বন্ধু',hello:'হ্যালো',day:'দিন',going:'যাচ্ছে',far:'পর্যন্ত',talk:'কথা বলুন',just:'শুধু',about:'সম্পর্কে',companion:'সঙ্গী',assistant:'সহকারী',model:'মডেল',trained:'প্রশিক্ষিত',labelled:'লেবেল করা',stage:'পর্যায়',high:'বেশি',level:'স্তর',low:'কম',motors:'মোটর',motor:'মোটর',veto:'ভেটো',cancelled:'বাতিল',queued:'সারিতে আছে',blocked:'বন্ধ',zone:'এলাকা',within:'মধ্যে',safely:'নিরাপদে',charge:'চার্জ করুন',travel:'যাত্রা',limited:'সীমিত',remain:'থাকে',remains:'থাকে',secondary:'দ্বিতীয়',rest:'বিশ্রাম',feel:'অনুভব',feels:'অনুভব করেন',how:'কেমন',packet:'প্যাকেট',snapshot:'স্ন্যাপশট',telemetry:'টেলিমেট্রি',verified:'যাচাই করা',means:'মানে',appears:'দেখায়',show:'দেখান',shown:'দেখানো',hide:'লুকান',visible:'দৃশ্যমান',hidden:'লুকানো',enabled:'চালু',disabled:'বন্ধ',enable:'চালু করুন',disable:'বন্ধ করুন',dark:'ডার্ক',light:'লাইট',theme:'থিম',color:'রং',colors:'রং',background:'পটভূমি',professional:'পেশাদার',modern:'আধুনিক',easy:'সহজ',operate:'পরিচালনা',precise:'নির্ভুল'
  };
  var NAMES = {
    Farida:'ফরিদা',Begum:'বেগম',Monir:'মনির',Hossain:'হোসেন',Rokeya:'রোকেয়া',Sultana:'সুলতানা',Sharmin:'শারমিন',Akter:'আক্তার',Mahmudul:'মাহমুদুল',Hasan:'হাসান',Farhana:'ফারহানা',Chowdhury:'চৌধুরী',Nusrat:'নুসরাত',Jahan:'জাহান',Sohel:'সোহেল',Rana:'রানা',Nasima:'নাসিমা',Khatun:'খাতুন',Tanvir:'তানভীর',Shahina:'শাহিনা',Farzana:'ফারজানা',Ahmed:'আহমেদ',Dhaka:'ঢাকা',Chattogram:'চট্টগ্রাম',Khulna:'খুলনা',Amlodipine:'অ্যামলোডিপাইন',Metformin:'মেটফরমিন',Atorvastatin:'অ্যাটরভাস্টাটিন',Losartan:'লোসার্টান',Omeprazole:'ওমেপ্রাজোল',Calcium:'ক্যালসিয়াম',Vitamin:'ভিটামিন',Penicillin:'পেনিসিলিন'
  };

  /* Natural Bangladeshi wording pass. The source phrases above stay mapped
     to the same English keys, but visible Bangla avoids literal, office-style
     and machine-translated wording. IDs and medical meaning stay unchanged. */
  var NATURAL = {
    'Remote biomedical monitoring':'দূর থেকে স্বাস্থ্য দেখা',
    'Secure access':'নিরাপদ লগইন',
    'Sign in to your dashboard':'আপনার ড্যাশবোর্ডে লগইন করুন',
    'Use the Project/Device ID from the code and your own dedicated password. Your account role decides which sections appear.':'সিস্টেমে দেওয়া প্রকল্প/ডিভাইস আইডি আর আপনার জন্য দেওয়া পাসওয়ার্ড ব্যবহার করুন। আপনি কে, তার ওপর নির্ভর করে কোন অংশগুলো দেখতে পাবেন।',
    'Your dedicated password':'আপনার জন্য দেওয়া পাসওয়ার্ড',
    'Simulated-data demonstration. Screening only, not diagnosis. If the backend is unreachable on GitHub Pages, a clearly labelled simulated demo login can open simulated sections only. Demo passwords are not security and must be changed before real use.':'এটি পরীক্ষামূলক তথ্যের ডেমো। এখানে শুধু প্রাথমিক অবস্থা দেখা যায়, রোগ নির্ণয় করা যায় না। সার্ভারে সংযোগ না পেলে ডেমো লগইনে শুধু পরীক্ষামূলক অংশ খুলবে। ডেমো পাসওয়ার্ড আসল নিরাপত্তা দেয় না, তাই আসল ব্যবহারের আগে বদলে নিতে হবে।',
    'Overview':'সারসংক্ষেপ','Patient Care':'রোগীর যত্ন','Maps':'মানচিত্র','Simulation':'পরীক্ষামূলক চালনা','System':'সিস্টেম',
    'Assigned patient':'এই হুইলচেয়ারের রোগী','One active patient':'একজন রোগী','Checking connection':'সংযোগ দেখা হচ্ছে','Checking sync':'সব তথ্য মিলিয়ে দেখা হচ্ছে',
    'Medicine Reminder':'ওষুধ খাওয়ার রিমাইন্ডার','MEDICINE REMINDER':'ওষুধ খাওয়ার সময়',
    'Saved name and time only. No dose change.':'শুধু ওষুধের নাম আর সময় মনে করিয়ে দেওয়া হবে। ডোজ বদলানো হবে না।',
    'GPS status loads with the configured source.':'সংযোগ পেলেই এখানে জিপিএস অবস্থা দেখা যাবে।',
    'Simulated screening data. Screening only, not diagnosis. Emergency stop first, obstacle second.':'এগুলো পরীক্ষামূলক তথ্য। এখানে শুধু প্রাথমিক অবস্থা দেখা যায়, রোগ নির্ণয় করা যায় না। আগে জরুরি থামা, তারপর সামনে বাধা আছে কি না দেখা হয়।',
    'Patient Care Profile':'রোগীর যত্নের তথ্য','Medication Schedule':'ওষুধ খাওয়ার সময়','Verified treatment':'যাচাই করা চিকিৎসা',
    'Upload a doctor prescription PDF. NOVA checks missing fields and conflicts, then waits for verification. Medicine never changes without a verified prescription.':'ডাক্তারের প্রেসক্রিপশনের পিডিএফ দিন। নোভা দেখে নেবে কোনো তথ্য বাদ আছে কি না, বা কোথাও মিলছে না কি না। তারপর যাচাইয়ের জন্য অপেক্ষা করবে। যাচাই করা প্রেসক্রিপশন ছাড়া ওষুধ বদলাবে না।',
    'Verify and apply':'যাচাই করে চালু করুন','Reject':'বাতিল করুন',
    'No GPS fix received yet.':'এখনো সঠিক জিপিএস অবস্থান পাওয়া যায়নি।',
    'Hardware GPS appears here only after a valid fix packet. Nothing is guessed.':'হুইলচেয়ার থেকে সঠিক জিপিএস অবস্থান এলেই এখানে দেখা যাবে। অনুমান করে কিছু দেখানো হয় না।',
    'Waiting for a valid GPS fix. The map loads only with a real or clearly simulated position.':'সঠিক জিপিএস অবস্থানের অপেক্ষা করা হচ্ছে। আসল অবস্থান বা পরীক্ষামূলক অবস্থান পেলেই মানচিত্র দেখা যাবে।',
    'Freshness':'কতক্ষণ আগের তথ্য','Position source':'অবস্থান কোথা থেকে এসেছে',    'Follow wheelchair':'হুইলচেয়ারের সঙ্গে থাকুন','Fit trail':'পুরো পথ দেখুন','Clear trail':'পথ মুছুন','Wheelchair movement':'হুইলচেয়ারের চলাচল','Safety state':'নিরাপত্তার অবস্থা','Route distance':'কতটা পথ গেছে','Start position':'শুরুর জায়গা','Current position':'এখনকার জায়গা','Movement trail':'চলাচলের পথ','Accuracy area':'অবস্থান কতটা নির্ভুল','North':'উত্তর দিক',

    'Change simulation data here. Dashboard cards, status, alerts and companion readings update together.':'এখানে পরীক্ষামূলক মান বদলান। ড্যাশবোর্ডের কার্ড, অবস্থা, সতর্কতা আর নোভার উত্তর একসঙ্গে বদলে যাবে।',
    'Simulation and dashboard are synchronized.':'পরীক্ষামূলক চালনা আর ড্যাশবোর্ডের তথ্য মিলে গেছে।',
    'Vitals Simulator':'শরীরের মান পরীক্ষা','Change values to review the response. Companion readings update with the same values.':'মান বদলে দেখুন কী হয়। নোভাও একই মান অনুযায়ী উত্তর দেবে।',
    'Heart rate, SpO2 and temperature history. Shaded bands are screening ranges only.':'আগের হৃদস্পন্দন, রক্তে অক্সিজেন আর তাপমাত্রা। রঙ করা অংশ শুধু প্রাথমিকভাবে নিরাপদ সীমা বোঝায়।',
    'Sections shown on this dashboard come only from your signed-in role.':'আপনি কে হিসেবে লগইন করেছেন, তার ওপর নির্ভর করেই এই অংশগুলো দেখাচ্ছে।',
    'This wheelchair stays bound to one active patient. Doctor, patient, caregiver and relative view the same patient. Only doctor or admin confirmation can change assignment.':'এই হুইলচেয়ার একজন রোগীর জন্যই থাকবে। ডাক্তার, রোগী, পরিচর্যাকারী আর আত্মীয় সবাই একই রোগীর তথ্য দেখবেন। ডাক্তার বা অ্যাডমিন নিশ্চিত করলেই কেবল রোগী বদলানো যাবে।',
    'Loading connection configuration…':'সংযোগের সেটিংস আসছে…',
    'Connection settings come from config.json and backend discovery.':'সংযোগের সেটিংস আসে সেটিংস ফাইল আর সার্ভার থেকে।',
    'Normal use needs no URL entry. Change endpoints in':'সাধারণ ব্যবহারে কোনো ঠিকানা লিখতে হয় না। সংযোগের ঠিকানা বদলাতে হলে',
    'or backend environment settings.':'অথবা সার্ভারের সেটিংস বদলান।',
    'Admin and doctor troubleshooting only. Overrides apply to this browser session and do not change saved configuration.':'এটি শুধু অ্যাডমিন আর ডাক্তারের সমস্যা খুঁজে দেখার জন্য। এখানে বদলালে শুধু এই ব্রাউজারেই কাজ করবে, সংরক্ষিত সেটিংস বদলাবে না।',
    'Pi, Proteus and hardware reconnect automatically from configured endpoints.':'পাই, প্রোটিয়াস আর আসল যন্ত্র সেট করা ঠিকানা থেকে নিজে নিজেই আবার সংযোগ করবে।',
    'System Registry':'সিস্টেমের তালিকা',
    'Sign in as admin to enroll or change registry records.':'তালিকায় কিছু যোগ করতে বা বদলাতে অ্যাডমিন হিসেবে লগইন করুন।',
    'Load registry':'তালিকা দেখুন','Enroll Pi, ESP32 or Mega component':'পাই, ইএসপি৩২ বা মেগা যোগ করুন','Enroll component':'যন্ত্রাংশ যোগ করুন',
    'Patient, doctor, caregiver, relatives and all login accounts are created together. If any record fails, nothing is saved.':'রোগী, ডাক্তার, পরিচর্যাকারী, আত্মীয় আর সবার লগইন অ্যাকাউন্ট একসঙ্গে তৈরি হবে। কোথাও ভুল হলে কিছুই সংরক্ষণ হবে না।',
    'Reference':'প্রকল্পের পরিচিতি','Project Information':'প্রকল্পের তথ্য',
    'Simulated records, not real individuals. Screening only, not diagnosis. Pi 5 voice hardware test pending.':'এগুলো পরীক্ষামূলক তথ্য, আসল মানুষের তথ্য নয়। এখানে শুধু প্রাথমিক অবস্থা দেখা যায়, রোগ নির্ণয় করা যায় না। পাই ৫-এর ভয়েস যন্ত্র এখনো পরীক্ষা করা হয়নি।',
    'Hello, my friend. I am your wheelchair companion. Ask me about condition, medicine time, doctor appointment, or just talk with me. How is your day going so far?':'হ্যালো বন্ধু, আমি নোভা। আমি আপনার পাশে আছি। শরীর কেমন আছে, ওষুধের সময় বা ডাক্তারের কাছে যাওয়ার বিষয়ে জানতে চাইলে বলুন। এমনিতেও কথা বলতে পারেন। আজ দিনটা কেমন যাচ্ছে?',
    'Readings need attention. Recheck properly and inform family or doctor. Screening only, not diagnosis.':'মানগুলো একটু খেয়াল করা দরকার। আবার ঠিকভাবে মেপে পরিবার বা ডাক্তারকে জানান। এটি প্রাথমিক পরীক্ষা, রোগ নির্ণয় নয়।'
  };
  var NATURAL_REPLACEMENTS = [
    [/সিমুলেটেড/g,'পরীক্ষামূলক'],[/সিমুলেশন/g,'পরীক্ষামূলক চালনা'],[/সিমুলেটর/g,'পরীক্ষার প্যানেল'],
    [/স্ক্রিনিংয়ে/g,'প্রাথমিক পরীক্ষায়'],[/স্ক্রিনিং মান/g,'পরীক্ষার মান'],[/স্ক্রিনিং ফল/g,'পরীক্ষার ফল'],[/স্ক্রিনিং সীমা/g,'নিরাপদ সীমা'],[/স্ক্রিনিং/g,'প্রাথমিক পরীক্ষা'],
    [/কনফিগার করা/g,'সেট করা'],[/কনফিগারেশন/g,'সেটিংস'],[/ব্যাকএন্ড/g,'সার্ভার'],
    [/ওষুধের স্মরণ/g,'ওষুধ খাওয়ার রিমাইন্ডার'],[/স্মরণ/g,'রিমাইন্ডার'],
    [/জরুরি থামানো/g,'জরুরি থামা'],[/থামানোর এলাকা/g,'থামার সীমা'],[/বাধায় থামানো/g,'বাধা পেয়ে থামা'],
    [/দূরবর্তী স্বাস্থ্য পর্যবেক্ষণ/g,'দূর থেকে স্বাস্থ্য দেখা'],[/তথ্যের নতুনত্ব/g,'কতক্ষণ আগের তথ্য'],
    [/অবস্থানের উৎস/g,'অবস্থান কোথা থেকে এসেছে'],[/তথ্যের উৎস/g,'তথ্য কোথা থেকে আসছে'],[/কনফিগার করা উৎস/g,'সেট করা সংযোগ'],
    [/নির্ধারিত রোগী/g,'এই হুইলচেয়ারের রোগী'],[/নির্ধারণ/g,'রোগী বেছে দেওয়া'],[/নির্ধারিত/g,'বেছে দেওয়া'],
    [/একজন সক্রিয় রোগী/g,'একজন রোগী'],[/সক্রিয়/g,'চালু'],[/যত্নকারী/g,'পরিচর্যাকারী'],[/যত্নচক্র/g,'যত্নে যুক্ত সবাই'],
    [/রেজিস্ট্রি/g,'তালিকা'],[/উপাদান/g,'যন্ত্রাংশ'],[/নিবন্ধন/g,'যোগ করা'],[/নিবন্ধিত/g,'যোগ করা হয়েছে'],
    [/সাইন ইন/g,'লগইন'],[/সাইন আউট/g,'লগআউট'],[/ভূমিকার/g,'ব্যবহারকারীর ধরনের'],[/ভূমিকা/g,'ব্যবহারকারীর ধরন'],
    [/বিভাগ/g,'অংশ'],[/ইইই অংশ/g,'ইইই বিভাগ'],
    [/প্রয়োগ করুন/g,'চালু করুন'],[/প্রয়োগ হয়েছে/g,'চালু হয়েছে'],[/প্রত্যাখ্যান করুন/g,'বাতিল করুন'],[/প্রত্যাখ্যাত/g,'বাতিল'],
    [/অনুপস্থিত/g,'পাওয়া যায়নি'],[/অমিল তথ্য/g,'মিলছে না এমন তথ্য'],[/অমিল/g,'মিলছে না'],
    [/লোড হচ্ছে/g,'আসছে'],[/লোড হয়েছে/g,'এসেছে'],[/লোড করুন/g,'দেখুন'],[/লোড ব্যর্থ/g,'আনা যায়নি'],
    [/সিঙ্ক হয়েছে/g,'সব তথ্য মিলে গেছে'],[/সিঙ্ক হচ্ছে/g,'সব তথ্য মিলিয়ে নেওয়া হচ্ছে'],[/সিঙ্ক/g,'তথ্য মেলানো'],
    [/এন্ডপয়েন্ট/g,'সংযোগের ঠিকানা'],[/টোকেন/g,'প্রবেশ কোড'],[/ওভাররাইড/g,'সাময়িক বদল'],
    [/ফিক্স প্যাকেট/g,'অবস্থানের তথ্য'],[/জিপিএস ফিক্স/g,'সঠিক জিপিএস অবস্থান'],[/ফিক্স/g,'সঠিক অবস্থান'],
    [/গৃহীত/g,'সর্বশেষ পাওয়া'],[/বিন্দু/g,'জায়গা'],[/ছায়াযুক্ত/g,'রঙ করা'],[/আবিষ্কার/g,'খুঁজে পাওয়া'],
    [/ভেটো/g,'নিরাপত্তা বন্ধ'],[/হার্টবিট/g,'নিয়মিত সংকেত'],[/ফলব্যাক/g,'বিকল্প নিরাপত্তা'],
    [/সারিতে আছে/g,'অপেক্ষায় আছে'],[/প্রকৃত/g,'আসল'],[/প্রদর্শনী/g,'ডেমো'],
    [/পুনরুদ্ধার হয়েছে/g,'আবার চালু হয়েছে'],[/হালনাগাদ হবে/g,'বদলে যাবে'],[/হালনাগাদ/g,'নতুন তথ্য'],
    [/পরীক্ষা করা হচ্ছে/g,'দেখা হচ্ছে'],[/অপেক্ষা করা হচ্ছে/g,'অপেক্ষা করছি'],
    [/তথ্যে মনোযোগ প্রয়োজন/g,'মানগুলো একটু খেয়াল করা দরকার'],[/মনোযোগ প্রয়োজন/g,'খেয়াল করা দরকার'],
    [/তথ্য আবার পরীক্ষা/g,'আবার ঠিকভাবে মেপে দেখুন'],[/তথ্য আবার/g,'আবার মেপে'],
    [/কণ্ঠ হার্ডওয়্যার/g,'ভয়েস যন্ত্র'],[/কণ্ঠ/g,'ভয়েস'],[/স্থিতিশীল/g,'স্বাভাবিক'],[/পর্যবেক্ষণের/g,'খেয়াল রাখার'],
    [/অনুরোধে পরিবারকে নতুন তথ্য/g,'চাইলে পরিবারকে খবর দেওয়া'],[/পরিবারকে নতুন তথ্য/g,'পরিবারকে খবর দেওয়া'],[/সর্বশেষ সর্বশেষ/g,'সর্বশেষ'],[/দেখুন করুন/g,'দেখুন'],[/দেখুন করে/g,'দেখে'],[/যোগ করা করেন/g,'যোগ করেন'],[/পরীক্ষা করুন/g,'দেখে নিন'],[/পরীক্ষা করে/g,'দেখে'],[/পরীক্ষা করা/g,'দেখা'],[/ইতিমধ্যে এসেছে/g,'আগেই দেওয়া আছে'],[/পুনরায় আসা/g,'আবার খোলা'],[/দৃশ্য/g,'ভিউ'],[/চিহ্ন/g,'মার্কার'],[/অনুসরণ করে/g,'সঙ্গে সঙ্গে বদলায়'],[/পরীক্ষার জন্য পরীক্ষামূলক অবস্থান/g,'এটি পরীক্ষার অবস্থান'],[/স্বাভাবিক পরীক্ষামূলক প্রোফাইল/g,'স্বাভাবিক পরীক্ষামূলক তথ্য'],[/ডিভাইসের এআই/g,'ডিভাইসেই চলা এআই'],[/অফলাইনের জন্য প্রস্তুত/g,'ইন্টারনেট ছাড়াও চলবে'],[/অপেক্ষায় আছে/g,'বাকি আছে'],[/প্রাথমিক পরীক্ষা (?=[0-9০-৯])/g,'স্বাভাবিক সীমা '],[/সিস্টেম স্বাভাবিক/g,'সব ঠিক আছে'],[/নতুন তথ্য/g,'শেষ আপডেট']
  ];
  Object.keys(PHRASES).forEach(function(k){
    var v=NATURAL[k]||PHRASES[k];
    NATURAL_REPLACEMENTS.forEach(function(pair){ v=v.replace(pair[0],pair[1]); });
    PHRASES[k]=v;
  });
  Object.keys(WORDS).forEach(function(k){
    var v=WORDS[k];
    NATURAL_REPLACEMENTS.forEach(function(pair){ v=v.replace(pair[0],pair[1]); });
    WORDS[k]=v;
  });
  Object.assign(WORDS,{section:'অংশ',sections:'অংশ',role:'ব্যবহারকারীর ধরন',caregiver:'পরিচর্যাকারী',backend:'সার্ভার',simulated:'পরীক্ষামূলক',screening:'প্রাথমিক পরীক্ষা',source:'কোথা থেকে এসেছে',configured:'সেট করা',configuration:'সেটিংস',endpoint:'সংযোগের ঠিকানা',endpoints:'সংযোগের ঠিকানা',registry:'তালিকা',component:'যন্ত্রাংশ',components:'যন্ত্রাংশ',reminder:'রিমাইন্ডার',sync:'তথ্য মেলানো',synced:'সব তথ্য মিলে গেছে',syncing:'সব তথ্য মিলিয়ে নেওয়া হচ্ছে',queued:'অপেক্ষায় আছে',load:'দেখুন',loaded:'এসেছে',loading:'আসছে',apply:'চালু করুন',reject:'বাতিল করুন',rejected:'বাতিল',missing:'পাওয়া যায়নি',assignment:'রোগী বেছে দেওয়া',assigned:'বেছে দেওয়া',enroll:'যোগ করুন',enrollment:'যোগ করা',enrolled:'যোগ করা হয়েছে',active:'চালু',real:'আসল',update:'নতুন তথ্য',updated:'বদলে গেছে',check:'দেখুন',attention:'খেয়াল করা দরকার'});
  Object.keys(PHRASES).forEach(function(k){
    if(!/^(AM|PM|AI|ID|GPS|NOVA|AIUB|EEE|PDF|URL|ESP32|BPM|SpO2)$/.test(k)){
      var lower=k.charAt(0).toLowerCase()+k.slice(1);
      if(!PHRASES[lower]) PHRASES[lower]=PHRASES[k];
    }
  });
  var phraseKeys = Object.keys(PHRASES).sort(function(a,b){return b.length-a.length;});
  var reverse = {};
  phraseKeys.forEach(function(k){ if (!reverse[PHRASES[k]]) reverse[PHRASES[k]] = k; });
  Object.keys(NAMES).forEach(function(k){ reverse[NAMES[k]] = k; });
  var reverseKeys = Object.keys(reverse).sort(function(a,b){return b.length-a.length;});
  var phraseRegexes = phraseKeys.map(function(k){return {key:k,re:new RegExp('(^|[^A-Za-z])'+escRe(k)+'(?=$|[^A-Za-z])','g')};});
  var BN_DIGITS = {'0':'০','1':'১','2':'২','3':'৩','4':'৪','5':'৫','6':'৬','7':'৭','8':'৮','9':'৯'};
  var EN_DIGITS = {}; Object.keys(BN_DIGITS).forEach(function(k){EN_DIGITS[BN_DIGITS[k]]=k;});

  function escRe(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
  function protect(text, store){
    return String(text).replace(/((?:https?|wss?):\/\/[^\s]+|www\.[^\s]+|[\w.+-]+@[\w.-]+|\b(?:WC|PT|SIM-RX|PI-WC|ESP32-WC|MEGA-WC)-[A-Z0-9.-]+\b|\bconfig\.json\b|\b[A-Za-z0-9_-]+\.(?:js|css|html|json|md|py|pdf)\b)/g,function(m){
      store.push(m); return '\uE000'+String.fromCharCode(0xE100+store.length-1)+'\uE001';
    });
  }
  function restore(text, store){
    return text.replace(/\uE000([\uE100-\uE1FF])\uE001/g,function(_,c){return store[c.charCodeAt(0)-0xE100]||'';});
  }
  function transliterate(word){
    if (NAMES[word]) return NAMES[word];
    var lower = word.toLowerCase();
    if (WORDS[lower] != null) return WORDS[lower];
    var map = [['tion','শন'],['sion','শন'],['ough','ও'],['augh','অ'],['igh','আই'],['ph','ফ'],['sh','শ'],['ch','চ'],['th','থ'],['kh','খ'],['gh','ঘ'],['ng','ং'],['ck','ক'],['qu','কো'],['oo','উ'],['ee','ঈ'],['ea','ই'],['ai','এই'],['ay','এ'],['ey','এ'],['ow','ও'],['ou','আউ'],['au','অ'],['ei','এই'],['ie','ই'],['a','আ'],['b','ব'],['c','ক'],['d','ড'],['e','এ'],['f','ফ'],['g','গ'],['h','হ'],['i','ই'],['j','জ'],['k','ক'],['l','ল'],['m','ম'],['n','ন'],['o','ও'],['p','প'],['q','ক'],['r','র'],['s','স'],['t','ট'],['u','উ'],['v','ভ'],['w','ও'],['x','ক্স'],['y','ই'],['z','জ']];
    var out='', i=0;
    while(i<lower.length){
      var hit=null;
      for(var j=0;j<map.length;j++){ if(lower.slice(i,i+map[j][0].length)===map[j][0]){hit=map[j];break;} }
      if(hit){out+=hit[1];i+=hit[0].length;}else i++;
    }
    return out || word;
  }
  var translationCache = new Map();
  function cached(kind, input, fn){
    var key=kind+'\u0000'+input;
    if(translationCache.has(key)) return translationCache.get(key);
    var out=fn(input);
    if(translationCache.size>4000) translationCache.clear();
    translationCache.set(key,out); return out;
  }
  function toBangla(input){
    if(input == null) return input;
    input=String(input);
    if(!/[A-Za-z0-9]/.test(input)) return input;
    if(PHRASES[input]) return PHRASES[input];
    return cached('bn',input,function(raw){
    var store=[]; var text=protect(raw,store); text=text.replace(/\bAssignment v(\d+)/g,'দায়িত্বের সংস্করণ $1');
    phraseRegexes.forEach(function(item){
      if(text.indexOf(item.key)>-1) text=text.replace(item.re,function(m,p){return p+PHRASES[item.key];});
    });
    text=text.replace(/[A-Za-z]+(?:'[A-Za-z]+)?/g,function(word){
      if(word==='B') return 'বি'; if(word==='O') return 'ও'; if(word==='A') return 'এ'; if(word==='D') return 'ডি'; if(word==='N') return 'এন';
      return transliterate(word);
    });
    text=text.replace(/প্রাথমিক পরীক্ষা (?=[0-9])/g,'স্বাভাবিক সীমা '); text=text.replace(/[0-9]/g,function(d){return BN_DIGITS[d];});
    text=text.replace(/\s+([।,;:!?])/g,'$1').replace(/ {2,}/g,' ');
    return restore(text,store);
    });
  }
  function toEnglish(input){
    if(input == null) return input;
    input=String(input);
    if(!/[\u0980-\u09FF০-৯]/.test(input)) return input;
    if(reverse[input]) return reverse[input];
    return cached('en',input,function(raw){
      var text=raw;
      reverseKeys.forEach(function(k){ if(text.indexOf(k)>-1) text=text.split(k).join(reverse[k]); });
      text=text.replace(/[০-৯]/g,function(d){return EN_DIGITS[d]||d;});
      return text;
    });
  }
  function localize(text, target){
    return (target||lang)==='bn' ? toBangla(text) : toEnglish(text);
  }

  /* Browser DOM application */
  var observer=null, applying=false, appliedOnce=false;
  var textState=new WeakMap(), attrState=new WeakMap();
  var ATTRS=['placeholder','aria-label','title','alt','aria-valuetext'];
  function skipped(node){
    var el=node.nodeType===1?node:node.parentElement;
    if(!el) return true;
    if(el.closest('script,style,code,pre,[data-no-i18n],#langToggle,.msg.user,.msg.bot,.history-title')) return true;
    return false;
  }
  function applyTextNode(node){
    if(skipped(node)) return;
    var st=textState.get(node);
    if(!st || node.nodeValue!==st.last){ st={original:node.nodeValue,last:node.nodeValue}; textState.set(node,st); }
    var next=lang==='bn'?toBangla(st.original):toEnglish(st.original);
    if(node.nodeValue!==next) node.nodeValue=next;
    st.last=node.nodeValue;
  }
  function applyElement(el){
    if(skipped(el)) return;
    var map=attrState.get(el); if(!map){map={};attrState.set(el,map);}
    ATTRS.forEach(function(attr){
      if(!el.hasAttribute || !el.hasAttribute(attr)) return;
      var cur=el.getAttribute(attr), st=map[attr];
      if(!st || cur!==st.last){ st={original:cur,last:cur}; map[attr]=st; }
      var next=lang==='bn'?toBangla(st.original):toEnglish(st.original);
      if(cur!==next) el.setAttribute(attr,next);
      st.last=el.getAttribute(attr);
    });
  }
  function apply(rootNode){
    if(!root.document) return;
    applying=true;
    var scope=rootNode||root.document.body;
    if(scope.nodeType===3) applyTextNode(scope);
    else {
      if(scope.nodeType===1) applyElement(scope);
      var walker=root.document.createTreeWalker(scope,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
      var n; while((n=walker.nextNode())){ if(n.nodeType===3) applyTextNode(n); else applyElement(n); }
    }
    document.title=lang==='bn'?toBangla('Smart Wheelchair · Group 2027.1.20'):'Smart Wheelchair · Group 2027.1.20';
    document.documentElement.lang=lang;
    applying=false; appliedOnce=true;
  }
  function setLanguage(next){
    var changed=(next==='bn'?'bn':'en')!==lang;
    lang=next==='bn'?'bn':'en';
    if(root.document && root.document.body && (changed || !appliedOnce)) apply(root.document.body);
    if(changed && root.document) root.document.dispatchEvent(new CustomEvent('nova-language',{detail:{lang:lang}}));
    return lang;
  }
  function initBrowser(){
    var start=function(){
      lang=(root.dashboardContext&&root.dashboardContext.lang)||localStorage.getItem('dashLang')||'en';
      observer=new MutationObserver(function(mutations){
        if(applying) return;
        mutations.forEach(function(m){
          if(m.type==='characterData') applyTextNode(m.target);
          else if(m.type==='attributes') applyElement(m.target);
          else m.addedNodes.forEach(function(n){ apply(n); });
        });
      });
      observer.observe(root.document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
      apply(root.document.body);
      root.document.addEventListener('dashboard-context',function(e){
        if(e.detail&&e.detail.lang&&e.detail.lang!==lang) setLanguage(e.detail.lang);
      });
    };
    if(root.document.body) start(); else root.document.addEventListener('DOMContentLoaded',start);
  }
  return {PHRASES:PHRASES,WORDS:WORDS,toBangla:toBangla,toEnglish:toEnglish,localize:localize,
    setLanguage:setLanguage,language:function(){return lang;},apply:apply,initBrowser:initBrowser};
});
