(function(){
  'use strict';
  var companion = new Companion(window.PHRASES || []);
  var history = [75];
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
    var ctx=chart.getContext('2d'); var w=chart.width,h=chart.height;
    ctx.clearRect(0,0,w,h);
    ctx.strokeStyle=getComputedStyle(document.body).getPropertyValue('--line')||'#dbe3ea'; ctx.beginPath();
    [60,100].forEach(function(v){ var y=h-((v-30)/150)*(h-24)-12; ctx.moveTo(8,y); ctx.lineTo(w-8,y); });
    ctx.stroke();
    ctx.strokeStyle=getComputedStyle(document.body).getPropertyValue('--accent')||'#0f6b5c'; ctx.lineWidth=2.5; ctx.beginPath();
    history.forEach(function(v,i){
      var x=history.length===1? w/2 : 12+(i/(history.length-1))*(w-24);
      var y=h-((v-30)/150)*(h-24)-12;
      if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    });
    ctx.stroke();
    ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--muted')||'#5b6b7a'; ctx.font='12px system-ui';
    ctx.fillText('HR screening band 60-100 BPM',12,16);
  }
  function renderAlerts(){
    if(!companion.alerts.length){ alertsList.innerHTML='<li class="muted">'+((window.dashboardContext&&window.dashboardContext.lang==='bn')?'এখনো কোনো সতর্কতা নেই।':'No alerts yet.')+'</li>'; return; }
    alertsList.innerHTML=companion.alerts.slice(-6).map(function(a){
      return '<li>'+a.replace(/</g,'&lt;')+'</li>';
    }).join('');
  }
  function update(pushHistory){
    var v=vitals(); companion.setVitals(v);
    els.hrValue.textContent=v.hr; els.spo2Value.textContent=v.spo2;
    els.tempValue.textContent=v.temp.toFixed(1); els.batteryValue.textContent=els.batteryRange.value;
    els.hrOut.textContent=v.hr+' BPM'; els.spo2Out.textContent=v.spo2+'%';
    els.tempOut.textContent=v.temp.toFixed(1)+'°C'; els.batteryOut.textContent=els.batteryRange.value+'%';
    ['hr','spo2','temp','battery'].forEach(function(k){var r=els[k+'Range'];r.style.setProperty('--fill',((r.value-r.min)/(r.max-r.min)*100)+'%');r.setAttribute('aria-valuetext',els[k+'Out'].textContent);});
    var st=companion.status();
    var sim=window.simulationState;
    var bn=window.dashboardContext&&window.dashboardContext.lang==='bn';
    statusBadge.textContent = sim && sim.decision!=='SYSTEM NORMAL' ? sim.decision : (st==='normal' ? (bn?'সিস্টেম স্বাভাবিক':'SYSTEM NORMAL') : (bn?'মনোযোগ প্রয়োজন':'NEEDS ATTENTION'));
    statusBadge.className = 'status '+((!sim||sim.decision==='SYSTEM NORMAL')&&st==='normal'?'normal':'attention');
    statusDetail.textContent = sim && sim.decision!=='SYSTEM NORMAL' ? sim.detail+' Screening only, not diagnosis.' : st==='normal'
      ? (bn?'স্ক্রিনিং ফল স্বাভাবিক। শুধু স্ক্রিনিং, রোগ নির্ণয় নয়।':'Screening result normal. Screening only, not diagnosis.')
      : (bn?'তথ্যে মনোযোগ প্রয়োজন। ঠিকভাবে আবার পরীক্ষা করে পরিবার বা ডাক্তারকে জানান। শুধু স্ক্রিনিং, রোগ নির্ণয় নয়।':'Readings need attention. Recheck properly and inform family or doctor. Screening only, not diagnosis.');
    if(pushHistory){ history.push(v.hr); if(history.length>40) history.shift(); }
    drawChart(); renderAlerts();
  }
  ['hr','spo2','temp','battery'].forEach(function(k){
    els[k+'Range'].addEventListener('input',function(){ update(k==='hr'); });
  });
  function preset(hr,spo2,temp){
    els.hrRange.value=hr; els.spo2Range.value=spo2; els.tempRange.value=temp;
    ['hr','spo2','temp'].forEach(function(k){els[k+'Range'].dispatchEvent(new Event('input',{bubbles:true}));});
    update(true);
  }
  document.getElementById('presetNormal').addEventListener('click',function(){ preset(75,97,36.5); });
  document.getElementById('presetAttention').addEventListener('click',function(){ preset(125,88,38.6); });
  document.getElementById('presetFever').addEventListener('click',function(){ preset(76,98,39); });

  var GREETING='Hello, my friend. I am your wheelchair companion. Ask me about condition, medicine time, doctor appointment, or just talk with me. How is your day going so far?';
  var chats=[]; var activeChatId=null; var loadedStoreKey=null;
  function storeKey(){
    var a=window.novaAuth&&window.novaAuth.account();
    var c=window.dashboardContext||{};
    var parts=[c.deviceId||'WC-2027.1.20-001',c.patientId||'PT-2026-001',a?a.id:'preview',a?a.role:(c.role||'preview')];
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
    companion.lang='en'; companion.turn=0; companion.lastTopic=null; companion.variantCursor={}; companion.variantBags={}; companion.replyHistory={}; companion.frameCursor=0; companion.lastReply=''; companion.repeatCounts={}; companion.alerts=[];
    // Fresh chat (only greeting) waits for day check-in answer.
    if(chat && chat.messages.length<=1) companion.pending='day_check';
  }
  function makeChat(){
    var now=Date.now();
    var chat={ id:'chat-'+now+'-'+Math.random().toString(36).slice(2,8),
      title:'New chat', createdAt:now, updatedAt:now,
      messages:[{who:'bot', text:GREETING, ts:now}] };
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
      title.textContent=chat.title||'New chat'; title.title=chat.title||'New chat';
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
    var finish=function(text){addMsg(text,'bot');chat.messages.push({who:'bot',text:text,ts:Date.now()});chat.updatedAt=Date.now();saveChats();renderHistory();renderAlerts();};
    if(window.hybridNova){
      var prof=window.dashboardContext&&window.dashboardContext.profile;
      window.hybridNova.reply(q,{patient_id:window.dashboardContext?window.dashboardContext.patientId:(prof?prof.id:'PT-2026-001'),system_id:window.dashboardContext&&window.dashboardContext.deviceId,device_id:window.dashboardContext&&window.dashboardContext.deviceId,assignment_version:window.dashboardContext&&window.dashboardContext.assignmentVersion,account_id:window.novaAuth&&window.novaAuth.account()?window.novaAuth.account().id:'preview',role:window.novaAuth&&window.novaAuth.account()?window.novaAuth.account().role:(window.dashboardContext&&window.dashboardContext.role)},function(){return companion.reply(q).text}).then(function(r){finish(r.text)}).catch(function(){finish(companion.reply(q).text)});
    }else finish(companion.reply(q).text);
  }
  document.getElementById('chatForm').addEventListener('submit',function(e){
    e.preventDefault();
    var input=document.getElementById('chatInput');
    ask(input.value); input.value=''; input.focus();
  });
  document.querySelectorAll('.chips button').forEach(function(b){
    b.addEventListener('click',function(){ ask(b.getAttribute('data-q')); });
  });
  function reloadScopedChats(){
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
    floatingAi.setAttribute('aria-expanded', open?'true':'false');
    floatingAi.setAttribute('aria-label', open?'Close AI chatbot':'Open AI chatbot');
    chatColumn.setAttribute('aria-hidden', open?'false':'true');
    if(open) document.getElementById('chatInput').focus();
  }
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
  loadChats();
  if(!chats.length || !activeChat()){
    if(chats.length){ activeChatId=chats.slice().sort(function(a,b){ return b.updatedAt-a.updatedAt; })[0].id; resetCompanionContext(activeChat()); saveChats(); renderHistory(); renderMessages(); }
    else makeChat();
  }else{
    resetCompanionContext(activeChat()); renderHistory(); renderMessages();
  }
  document.addEventListener('dashboard-context',function(e){companion.setContext({role:e.detail.role,patient:e.detail.patient,patientId:e.detail.patientId,deviceId:e.detail.deviceId,assignmentVersion:e.detail.assignmentVersion,motion:e.detail.motion,profile:e.detail.profile});update(false);});
  window.refreshDashboardVitals=function(){update(false);};
  window.dashboardCompanion=companion;
  document.addEventListener('simulation-state',function(e){ update(false); if(e.detail.decision!=='SYSTEM NORMAL'){ var msg=e.detail.decision+': '+e.detail.detail; if(companion.alerts[companion.alerts.length-1]!==msg){ companion.alerts.push(msg); renderAlerts(); } } });
  update(false);
})();
