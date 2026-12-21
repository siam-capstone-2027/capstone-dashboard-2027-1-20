(function(){'use strict';
function el(id){return document.getElementById(id)}function backend(){return (el('backendUrl').value||'').replace(/\/$/,'')}
var session=null;try{session=JSON.parse(localStorage.getItem('novaAuthSession')||'null')}catch(e){}
function save(){if(session)localStorage.setItem('novaAuthSession',JSON.stringify(session));else localStorage.removeItem('novaAuthSession')}
function apply(){
 var logged=!!(session&&session.account);el('authStatus').textContent=logged?('Signed in as '+session.account.username+' · '+session.account.role+(session.account.simulated?' · simulated demo account':'')):'Not signed in. Simulation preview role can be changed. Backend actions need login.';
 el('loginBtn').style.display=logged?'none':'';el('logoutBtn').style.display=logged?'':'none';el('authUsername').disabled=logged;el('authPassword').disabled=logged;
 if(logged){el('backendToken').value=session.access_token;var role=session.account.role==='admin'?'doctor':session.account.role;if(['doctor','patient','caregiver','relative'].indexOf(role)>=0){el('roleSelect').value=role;el('roleSelect').dispatchEvent(new Event('change',{bubbles:true}));}el('roleSelect').disabled=true;}
 else{el('roleSelect').disabled=false;if(el('backendToken').value=== (session&&session.access_token))el('backendToken').value='';}
 window.novaAuth={session:function(){return session},token:function(){return session?session.access_token:''},account:function(){return session?session.account:null},refresh:refresh};document.dispatchEvent(new CustomEvent('nova-auth-change',{detail:{account:session?session.account:null}}));
}
async function request(path,body,token){var r=await fetch(backend()+path,{method:'POST',headers:Object.assign({'Content-Type':'application/json'},token?{Authorization:'Bearer '+token}:{}),body:JSON.stringify(body||{})});var d=await r.json().catch(function(){return{}});if(!r.ok)throw new Error(d.message||d.error||('HTTP '+r.status));return d}
async function refresh(){if(!session||!session.refresh_token)return false;try{session=await request('/api/auth/refresh',{refresh_token:session.refresh_token});save();apply();return true}catch(e){session=null;save();apply();return false}}
async function restore(){if(!session)return apply();try{var r=await fetch(backend()+'/api/auth/me',{headers:{Authorization:'Bearer '+session.access_token}});if(r.ok){var d=await r.json();session.account=Object.assign({},session.account,d.account);save();apply()}else if(!(await refresh()))apply()}catch(e){/* Offline: keep cached session and role UI; backend actions retry later. */apply();el('authStatus').textContent+=' · Offline session restored'}}
el('loginBtn').addEventListener('click',async function(){el('authStatus').textContent='Signing in…';try{session=await request('/api/auth/login',{username:el('authUsername').value,password:el('authPassword').value});el('authPassword').value='';save();apply()}catch(e){el('authStatus').textContent='Login failed: '+e.message}});
el('logoutBtn').addEventListener('click',async function(){try{if(session)await request('/api/auth/logout',{},session.access_token)}catch(e){}session=null;save();el('backendToken').value='';apply()});
el('authPassword').addEventListener('keydown',function(e){if(e.key==='Enter')el('loginBtn').click()});
window.addEventListener('online',function(){restore()});
restore();
})();
