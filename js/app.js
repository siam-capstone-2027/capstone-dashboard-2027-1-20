(function(){
  'use strict';
  var initialDashboardLang=(window.dashboardContext&&window.dashboardContext.lang)||localStorage.getItem('dashLang')||'en';
  var companion = new Companion(window.PHRASES || [], initialDashboardLang);
  var history = [{hr:75,spo2:97,temp:36.5}]; var chartRaf=0;
  var els = {};
  ['hr','spo2','temp','battery'].forEach(function(k){
    els[k+'Range']=document.getElementById(k+'Range');
    els[k+'Out']=document.getElementById(k+'Out');
    els[k+'Value']=document.getElementById(k+'Value');
  });
  var statusBadge=document.getElementById('statusBadge');
  var statusDetail=document.getElementById('statusDetail');
  var alertsList=document.getElementById('alertsList');
  var chatLog=document.getElementById('chatLog');
  var chart=document.getElementById('vitalsChart');

  function vitals(){
    return { hr:+els.hrRange.value, spo2:+els.spo2Range.value, temp:+els.tempRange.value };
  }
  function drawChart(){
    if(chartRaf) return;
    chartRaf=requestAnimationFrame(function(){
      chartRaf=0;
      var ctx=chart.getContext('2d'); var w=chart.width,h=chart.height;
      var styles=getComputedStyle(document.body);
      var line=styles.getPropertyValue('--line').trim();
      var muted=styles.getPropertyValue('--muted').trim();
      var ink=styles.getPropertyValue('--text').trim();
      ctx.clearRect(0,0,w,h);
      ctx.fillStyle=styles.getPropertyValue('--canvas-bg').trim(); ctx.fillRect(0,0,w,h);
      var pad={l:44,r:14,t:30,b:24}, plotW=w-pad.l-pad.r, plotH=h-pad.t-pad.b;
      // Normalised screening scales, each labelled in the legend.
      var series=[
        {key:'hr',label:'Heart rate',unit:'BPM',min:30,max:180,band:[60,100],color:styles.getPropertyValue('--chart-1').trim()},
        {key:'spo2',label:'SpO2',unit:'%',min:70,max:100,band:[90,100],color:styles.getPropertyValue('--chart-2').trim()},
        {key:'temp',label:'Temperature',unit:'°C',min:32,max:42,band:[35,38],color:styles.getPropertyValue('--chart-3').trim()}
      ];
      ctx.font='11px system-ui'; ctx.fillStyle=muted;
      for(var i=0;i<=4;i++){
        var gy=pad.t+plotH*i/4;
        ctx.strokeStyle=line; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(pad.l,gy); ctx.lineTo(w-pad.r,gy); ctx.stroke();
      }
      var loc=function(x){return window.NovaI18n?window.NovaI18n.localize(x):x};ctx.fillText(loc('older'),pad.l,h-7); ctx.textAlign='right'; ctx.fillText(loc('latest'),w-pad.r,h-7); ctx.textAlign='left';
      series.forEach(function(sr,idx){
        function y(v){ return pad.t+plotH-(Math.max(sr.min,Math.min(sr.max,v))-sr.min)/(sr.max-sr.min)*plotH; }
        // Screening band
        ctx.save();ctx.globalAlpha=.10;ctx.fillStyle=sr.color;ctx.fillRect(pad.l,y(sr.band[1]),plotW,y(sr.band[0])-y(sr.band[1]));ctx.restore();
        ctx.strokeStyle=sr.color; ctx.lineWidth=2.4; ctx.lineJoin='round'; ctx.beginPath();
        history.forEach(function(point,i){
          var x=history.length===1?pad.l+plotW/2:pad.l+i/(history.length-1)*plotW;
          if(i===0) ctx.moveTo(x,y(point[sr.key])); else ctx.lineTo(x,y(point[sr.key]));
        });
        ctx.stroke();
        var last=history[history.length-1], lx=pad.l+plotW, ly=y(last[sr.key]);
        ctx.fillStyle=sr.color; ctx.beginPath(); ctx.arc(lx,ly,4,0,Math.PI*2); ctx.fill();
        var legendX=pad.l+idx*285;
        ctx.fillRect(legendX,10,18,3);
        ctx.fillStyle=ink; ctx.font='bold 11px system-ui';
        ctx.fillText(loc(sr.label+' '+last[sr.key]+sr.unit+' (band '+sr.band[0]+'–'+sr.band[1]+')'),legendX+24,15);
      });
    });
  }
  function renderAlerts(){
    if(!companion.alerts.length){ alertsList.innerHTML='<li class="muted">No alerts yet.</li>'; return; }
    alertsList.innerHTML=companion.alerts.slice(-6).map(function(a){
      return '<li>'+a.replace(/</g,'&lt;')+'</li>';
    }).join('');
  }
  var lastUpdateSignature='';
  function update(pushHistory){
    var v=vitals();
    var signature=[v.hr,v.spo2,v.temp,els.batteryRange.value,window.simulationState?window.simulationState.decision+'|'+window.simulationState.detail:'',window.dashboardContext?window.dashboardContext.lang+'|'+window.dashboardContext.theme:'',companion.alerts.length].join('|');
    if(!pushHistory && signature===lastUpdateSignature) return;
    lastUpdateSignature=signature;
    companion.setVitals(v);
    els.hrValue.textContent=v.hr; els.spo2Value.textContent=v.spo2;
    els.tempValue.textContent=v.temp.toFixed(1); els.batteryValue.textContent=els.batteryRange.value;
    els.hrOut.textContent=v.hr+' BPM'; els.spo2Out.textContent=v.spo2+'%';
    els.tempOut.textContent=v.temp.toFixed(1)+'°C'; els.batteryOut.textContent=els.batteryRange.value+'%';
    ['hr','spo2','temp','battery'].forEach(function(k){var r=els[k+'Range'];r.style.setProperty('--fill',((r.value-r.min)/(r.max-r.min)*100)+'%');r.setAttribute('aria-valuetext',els[k+'Out'].textContent);});
    var st=companion.status();
    var sim=window.simulationState;
    var bn=window.dashboardContext&&window.dashboardContext.lang==='bn';
    statusBadge.textContent = sim && sim.decision!=='SYSTEM NORMAL' ? sim.decision : (st==='normal' ? 'SYSTEM NORMAL' : 'NEEDS ATTENTION');
    statusBadge.className = 'status '+((!sim||sim.decision==='SYSTEM NORMAL')&&st==='normal'?'normal':'attention');
    statusDetail.textContent = sim && sim.decision!=='SYSTEM NORMAL' ? sim.detail+' Screening only, not diagnosis.' : st==='normal'
      ? 'Screening result normal. Screening only, not diagnosis.'
      : 'Readings need attention. Recheck properly and inform family or doctor. Screening only, not diagnosis.';
    if(pushHistory){ history.push({hr:v.hr,spo2:v.spo2,temp:v.temp}); if(history.length>60) history.shift(); }
    drawChart(); renderAlerts();
  }
  ['hr','spo2','temp','battery'].forEach(function(k){
    els[k+'Range'].addEventListener('input',function(e){ if(e.isTrusted) markPreset(''); update(k!=='battery'); });
  });
  function markPreset(id){
    ['presetNormal','presetAttention','presetFever'].forEach(function(x){
      var b=document.getElementById(x); if(!b)return;
      b.classList.toggle('active',x===id); b.setAttribute('aria-pressed',x===id?'true':'false');
    });
  }
  function preset(hr,spo2,temp){
    els.hrRange.value=hr; els.spo2Range.value=spo2; els.tempRange.value=temp;
    ['hr','spo2','temp'].forEach(function(k){els[k+'Range'].dispatchEvent(new Event('input',{bubbles:true}));});
    update(true);
  }
  document.getElementById('presetNormal').addEventListener('click',function(){ markPreset('presetNormal'); preset(75,97,36.5); });
  document.getElementById('presetAttention').addEventListener('click',function(){ markPreset('presetAttention'); preset(125,88,38.6); });
  document.getElementById('presetFever').addEventListener('click',function(){ markPreset('presetFever'); preset(76,98,39); });

  var GREETINGS={en:'Hello, my friend. I am your wheelchair companion. Ask me about condition, medicine time, doctor appointment, or just talk with me. How is your day going so far?',bn:'আসসালামু আলাইকুম, বন্ধু। আমি আপনার হুইলচেয়ার সঙ্গী। আপনার অবস্থা, ওষুধের সময় বা ডাক্তারের সাক্ষাৎ নিয়ে জিজ্ঞাসা করুন, অথবা শুধু আমার সঙ্গে গল্প করুন। আজকের দিন কেমন যাচ্ছে?'};
  function greetingText(){return GREETINGS[companion.dashboardLang]||GREETINGS.en;}
  var chats=[]; var activeChatId=null; var loadedStoreKey=null;
  function storeKey(){
    var a=window.novaAuth&&window.novaAuth.account();
    var c=window.dashboardContext||{};
    var parts=[c.deviceId||'WC-2027.1.20-001',c.patientId||'PT-2026-001',a?a.id:'signed-out',a?a.role:'signed-out'];
    return 'wheelchairCompanionChats.v2.'+parts.map(function(x){return encodeURIComponent(String(x))}).join('.');
  }
  var chatHistoryEl=document.getElementById('chatHistory');

  function saveChats(){
    try{ localStorage.setItem(storeKey(), JSON.stringify({chats:chats, activeChatId:activeChatId})); }catch(e){}
  }
  function loadChats(){
    chats=[];activeChatId=null;loadedStoreKey=storeKey();
    try{
      var raw=localStorage.getItem(loadedStoreKey);
      if(!raw) return;
      var data=JSON.parse(raw);
      if(data && Array.isArray(data.chats)) chats=data.chats.filter(function(c){ return c && c.id && Array.isArray(c.messages); });
      if(data) activeChatId=data.activeChatId||null;
    }catch(e){ chats=[]; activeChatId=null; }
  }
  function activeChat(){
    for(var i=0;i<chats.length;i++) if(chats[i].id===activeChatId) return chats[i];
    return null;
  }
  function resetCompanionContext(chat){
    companion.pending=null; companion.name=null; companion.likes=[];
    companion.setDashboardLanguage((window.dashboardContext&&window.dashboardContext.lang)||localStorage.getItem('dashLang')||companion.dashboardLang); companion.turn=0; companion.lastTopic=null; companion.variantCursor={}; companion.variantBags={}; companion.replyHistory={}; companion.frameCursor=0; companion.lastReply=''; companion.repeatCounts={}; companion.alerts=[];
    // Fresh chat (only greeting) waits for day check-in answer.
    if(chat && chat.messages.length<=1) companion.pending='day_check';
  }
  function makeChat(){
    var now=Date.now();
    var chat={ id:'chat-'+now+'-'+Math.random().toString(36).slice(2,8),
      title:'New chat', createdAt:now, updatedAt:now,
      messages:[{who:'bot', text:greetingText(), ts:now, language:companion.dashboardLang}] };
    chats.unshift(chat); activeChatId=chat.id;
    resetCompanionContext(chat); saveChats(); renderHistory(); renderMessages();
    return chat;
  }
  function fmtDate(ts){
    try{ return new Date(ts).toLocaleDateString(undefined,{day:'numeric',month:'short'}); }catch(e){ return ''; }
  }
  function renderHistory(){
    chatHistoryEl.innerHTML='';
    if(!chats.length){
      var empty=document.createElement('p'); empty.className='history-empty';
      empty.textContent='No previous chats yet.'; chatHistoryEl.appendChild(empty); return;
    }
    chats.slice().sort(function(a,b){ return b.updatedAt-a.updatedAt; }).forEach(function(chat){
      var item=document.createElement('div');
      item.className='history-item'+(chat.id===activeChatId?' active':'');
      item.setAttribute('role','button'); item.setAttribute('tabindex','0');
      var title=document.createElement('span'); title.className='history-title';
      var shownTitle=(chat.title&&chat.title!=='New chat')?chat.title:(window.NovaI18n?window.NovaI18n.localize('New chat'):'New chat');title.textContent=shownTitle; title.title=shownTitle;
      var date=document.createElement('span'); date.className='history-date';
      date.textContent=fmtDate(chat.updatedAt||chat.createdAt);
      var del=document.createElement('button'); del.type='button'; del.className='history-delete';
      del.textContent='×'; del.setAttribute('aria-label','Delete chat');
      del.addEventListener('click',function(e){ e.stopPropagation(); deleteChat(chat.id); });
      item.appendChild(title); item.appendChild(date); item.appendChild(del);
      item.addEventListener('click',function(){ switchChat(chat.id); });
      item.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); switchChat(chat.id); } });
      chatHistoryEl.appendChild(item);
    });
  }
  function renderMessages(){
    chatLog.innerHTML='';
    var chat=activeChat(); if(!chat) return;
    chat.messages.forEach(function(m){ addMsg(m.text, m.who); });
  }
  function switchChat(id){
    if(id===activeChatId) return;
    activeChatId=id;
    resetCompanionContext(activeChat());
    saveChats(); renderHistory(); renderMessages();
    document.getElementById('chatInput').focus();
  }
  function deleteChat(id){
    chats=chats.filter(function(c){ return c.id!==id; });
    if(activeChatId===id){
      if(chats.length){
        var latest=chats.slice().sort(function(a,b){ return b.updatedAt-a.updatedAt; })[0];
        activeChatId=latest.id; resetCompanionContext(latest);
        saveChats(); renderHistory(); renderMessages();
      }else{
        activeChatId=null; makeChat();
      }
    }else{ saveChats(); renderHistory(); }
  }
  function addMsg(text, who){
    var div=document.createElement('div');
    div.className='msg '+who; div.textContent=text;
    chatLog.appendChild(div); chatLog.scrollTop=chatLog.scrollHeight;
  }
  function ask(q){
    if(!q.trim()) return;
    var chat=activeChat()||makeChat();
    addMsg(q,'user');
    chat.messages.push({who:'user', text:q, ts:Date.now()});
    if(!chat.title || chat.title==='New chat'){
      chat.title=q.trim().slice(0,48);
    }
    var replyLanguage=companion.resolveLanguage(q,(window.dashboardContext&&window.dashboardContext.lang)||localStorage.getItem('dashLang')||companion.dashboardLang);
    var languageState=companion.languageState();
    var finish=function(text,lang){addMsg(text,'bot');chat.messages.push({who:'bot',text:text,ts:Date.now(),language:lang||replyLanguage});chat.updatedAt=Date.now();saveChats();renderHistory();renderAlerts();};
    if(window.hybridNova){
      var prof=window.dashboardContext&&window.dashboardContext.profile;
      window.hybridNova.reply(q,{patient_id:window.dashboardContext?window.dashboardContext.patientId:(prof?prof.id:'PT-2026-001'),system_id:window.dashboardContext&&window.dashboardContext.deviceId,device_id:window.dashboardContext&&window.dashboardContext.deviceId,assignment_version:window.dashboardContext&&window.dashboardContext.assignmentVersion,account_id:window.novaAuth&&window.novaAuth.account()?window.novaAuth.account().id:'signed-out',role:window.novaAuth&&window.novaAuth.account()?window.novaAuth.account().role:'signed-out',dashboard_language:languageState.dashboard_language,explicit_language:languageState.explicit_language,reply_language:languageState.reply_language,language_resolved:true,voice_language:languageState.voice_language,tts_language:languageState.tts_language},function(){return companion.reply(q).text}).then(function(r){finish(r.text,r.language||r.reply_language)}).catch(function(){var local=companion.reply(q);finish(local.text,local.language)});
    }else {var localOnly=companion.reply(q);finish(localOnly.text,localOnly.language);}
  }
  document.getElementById('chatForm').addEventListener('submit',function(e){
    e.preventDefault();
    var input=document.getElementById('chatInput');
    if(!input.value.trim()){ input.setAttribute('aria-invalid','true'); input.placeholder='Type a question first…'; input.focus(); return; }
    input.removeAttribute('aria-invalid');
    ask(input.value); input.value=''; input.focus();
  });
  document.querySelectorAll('.chips button').forEach(function(b){
    b.addEventListener('click',function(){ ask(b.getAttribute('data-q')); });
  });
  function reloadScopedChats(){
    var account=window.novaAuth&&window.novaAuth.account();
    if(!account){chats=[];activeChatId=null;loadedStoreKey=null;chatLog.innerHTML='';chatHistoryEl.innerHTML='';return;}
    if(storeKey()===loadedStoreKey) return;
    loadChats(); resetCompanionContext(activeChat());
    if(!activeChat()){makeChat();return;}
    renderHistory(); renderMessages();
  }
  document.addEventListener('nova-auth-change',reloadScopedChats);
  document.addEventListener('dashboard-context',reloadScopedChats);
  document.getElementById('newChatBtn').addEventListener('click',function(){
    makeChat();
    document.getElementById('chatInput').focus();
  });

  var floatingAi=document.getElementById('floatingAi');
  var chatColumn=document.querySelector('.chat-column');
  function setChatOpen(open){
    chatColumn.classList.toggle('floating-open', open);
    document.body.classList.toggle('chat-open', open);
    floatingAi.setAttribute('aria-expanded', open?'true':'false');
    floatingAi.setAttribute('aria-label', open?'Close AI chatbot':'Open AI chatbot');
    chatColumn.setAttribute('aria-hidden', open?'false':'true');
    if(open) document.getElementById('chatInput').focus();
  }
  document.getElementById('closeChatBtn').addEventListener('click',function(e){ e.stopPropagation(); setChatOpen(false); floatingAi.focus(); });
  floatingAi.addEventListener('click',function(e){
    e.stopPropagation();
    setChatOpen(!chatColumn.classList.contains('floating-open'));
  });
  chatColumn.addEventListener('click',function(e){ e.stopPropagation(); });
  document.addEventListener('click',function(e){
    if(chatColumn.classList.contains('floating-open') && !chatColumn.contains(e.target) && !floatingAi.contains(e.target)){
      setChatOpen(false);
    }
  });
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape' && chatColumn.classList.contains('floating-open')) setChatOpen(false);
  });
  // No chat is created or shown before login. nova-auth-change loads the
  // signed-in account's scoped chats after login or session restore.
  if(window.novaAuth&&window.novaAuth.account()){loadChats();
  if(!chats.length || !activeChat()){
    if(chats.length){ activeChatId=chats.slice().sort(function(a,b){ return b.updatedAt-a.updatedAt; })[0].id; resetCompanionContext(activeChat()); saveChats(); renderHistory(); renderMessages(); }
    else makeChat();
  }else{
    resetCompanionContext(activeChat()); renderHistory(); renderMessages();
  }}
  document.addEventListener('dashboard-theme',function(){drawChart();});document.addEventListener('nova-language',function(e){companion.setDashboardLanguage(e.detail&&e.detail.lang);if(window.hybridNova&&window.hybridNova.setDashboardLanguage)window.hybridNova.setDashboardLanguage(companion.dashboardLang);drawChart();renderAlerts();renderHistory();});document.addEventListener('dashboard-context',function(e){companion.setContext({dashboardLanguage:e.detail.lang,role:e.detail.role,patient:e.detail.patient,patientId:e.detail.patientId,deviceId:e.detail.deviceId,assignmentVersion:e.detail.assignmentVersion,motion:e.detail.motion,profile:e.detail.profile});update(false);});
  window.refreshDashboardVitals=function(){update(false);};
  window.dashboardCompanion=companion;
  document.addEventListener('simulation-state',function(e){ update(false); if(e.detail.decision!=='SYSTEM NORMAL'){ var msg=e.detail.decision+': '+e.detail.detail; if(companion.alerts[companion.alerts.length-1]!==msg){ companion.alerts.push(msg); renderAlerts(); } } });
  update(false);
})();
