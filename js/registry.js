(function(){'use strict';
function el(id){return document.getElementById(id)}
function val(id){var n=el(id);return n?n.value.trim():''}
function backend(){return ((window.NovaConfig&&window.NovaConfig.get().backendUrl)||val('backendUrl')).replace(/\/$/,'')}
function token(){return (window.novaAuth&&window.novaAuth.token())||val('backendToken')}
function isAdmin(){var a=window.novaAuth&&window.novaAuth.account();return !!(a&&a.role==='admin')}
function status(text){el('registryStatus').textContent=text}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function render(system){
 if(!system){el('registryResult').textContent='';return}
 var components=(system.components||[]).map(function(c){return '<li><strong>'+esc(c.component_type)+'</strong> · '+esc(c.component_id)+' · '+esc(c.status)+(c.serial_number?' · Serial '+esc(c.serial_number):' · Serial pending')+(c.firmware_version?' · Firmware '+esc(c.firmware_version):'')+'</li>'}).join('');
 var circle=(system.care_circle||[]).map(function(m){return '<li>'+esc(m.role)+': '+esc(m.name)+' · '+esc(m.person_public_id)+'</li>'}).join('');
 el('registryResult').innerHTML='<p><strong>'+esc(system.system_id)+'</strong> · '+esc(system.name)+' · '+esc(system.status)+' · Patient '+esc(system.patient_public_id||'not assigned')+'</p>'+(components?'<ul>'+components+'</ul>':'')+(circle?'<p><strong>Care circle</strong></p><ul>'+circle+'</ul>':'');
}
async function request(method,path,body){
 if(!isAdmin())throw new Error('Admin login required');
 var ctl=typeof AbortController!=='undefined'?new AbortController():null;
 var tm=ctl?setTimeout(function(){ctl.abort()},8000):null;
 var r;
 try{r=await fetch(backend()+path,{method:method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},body:body?JSON.stringify(body):undefined,signal:ctl?ctl.signal:undefined});}
 finally{if(tm)clearTimeout(tm)}
 var d=await r.json().catch(function(){return{}});if(!r.ok)throw new Error(d.error||('HTTP '+r.status));return d;
}
function refreshAccess(){
 var admin=isAdmin();el('registryAccess').textContent=admin?'Admin access active. Manual enrollment is enabled.':'Sign in as admin to enroll or change registry records.';
 ['enrollSystem','loadRegistry','enrollComponent','enrollCareCircle'].forEach(function(id){el(id).disabled=!admin});
}
el('regComponentType').addEventListener('change',function(){
 var ids={raspberry_pi:'PI-WC-2027.1.20-001',esp32:'ESP32-WC-2027.1.20-001',arduino_mega:'MEGA-WC-2027.1.20-001'};
 el('regComponentId').value=ids[this.value]||'';
});
el('enrollSystem').addEventListener('click',async function(){try{status('Enrolling system…');var d=await request('POST','/api/admin/systems',{system_id:val('regSystemId'),name:val('regSystemName'),status:val('regSystemStatus'),patient_id:val('regSystemPatient')||undefined,notes:val('regSystemNotes')});render(d.system);status('System enrolled.')}catch(e){status('System enrollment failed: '+e.message)}});
el('loadRegistry').addEventListener('click',async function(){try{status('Loading registry…');var d=await request('GET','/api/systems/'+encodeURIComponent(val('regSystemId')));render(d.system);status('Registry loaded.')}catch(e){status('Registry load failed: '+e.message)}});
el('enrollComponent').addEventListener('click',async function(){try{status('Enrolling component…');var body={component_id:val('regComponentId'),component_type:val('regComponentType'),serial_number:val('regComponentSerial')||undefined,model:val('regComponentModel'),firmware_version:val('regComponentFirmware'),status:val('regComponentStatus'),patient_id:val('regComponentPatient')||undefined};
 if(val('regDeviceUsername')||val('regDevicePassword'))body.account={username:val('regDeviceUsername'),password:val('regDevicePassword')};
 var d=await request('POST','/api/admin/systems/'+encodeURIComponent(val('regComponentSystem'))+'/components',body);el('regDevicePassword').value='';render(d.system);status('Component enrolled: '+d.component.component_id)}catch(e){status('Component enrollment failed: '+e.message)}});
function list(id){return val(id)?val(id).split(',').map(function(x){return x.trim()}).filter(Boolean):[]}
el('enrollCareCircle').addEventListener('click',async function(){try{status('Enrolling care circle…');
 var relatives=[{name:val('careRelativeName'),relationship:val('careRelativeRelationship'),account:{username:val('careRelativeUsername'),password:val('careRelativePassword')}}];
 if(val('careRelative2Name')||val('careRelative2Username'))relatives.push({name:val('careRelative2Name'),relationship:val('careRelative2Relationship'),account:{username:val('careRelative2Username'),password:val('careRelative2Password')}});
 var body={system_id:val('careSystemId'),assign_to_system:el('careAssign').checked,
  patient:{name:val('carePatientName'),public_id:val('carePatientId')||undefined,age:Number(val('carePatientAge')||60),sex:val('carePatientSex'),blood_group:val('carePatientBlood')||'O+',district:val('carePatientDistrict')||'Dhaka',conditions:list('carePatientConditions'),allergies:list('carePatientAllergies'),account:{username:val('carePatientUsername'),password:val('carePatientPassword')}},
  doctor:{name:val('careDoctorName'),specialty:val('careDoctorSpecialty'),hospital:val('careDoctorHospital'),district:val('careDoctorDistrict')||'Dhaka',account:{username:val('careDoctorUsername'),password:val('careDoctorPassword')}},
  caregiver:{name:val('careCaregiverName'),district:val('careCaregiverDistrict')||'Dhaka',training_level:val('careCaregiverTraining'),account:{username:val('careCaregiverUsername'),password:val('careCaregiverPassword')}},
  relatives:relatives};
 var d=await request('POST','/api/admin/care-circle',body);
 ['carePatientPassword','careDoctorPassword','careCaregiverPassword','careRelativePassword','careRelative2Password'].forEach(function(id){el(id).value=''});
 render(d.system);status('Care circle enrolled for '+d.patient.name+' ('+d.patient.public_id+'). Accounts created: '+d.accounts.length+'.');
}catch(e){status('Care circle enrollment failed: '+e.message)}});
['enrollSystem','loadRegistry','enrollComponent','enrollCareCircle'].forEach(function(id){el(id).addEventListener('click',function(){var b=el(id);if(b.disabled)return;b.setAttribute('aria-busy','true');setTimeout(function(){b.removeAttribute('aria-busy')},8500);});});
refreshAccess();setInterval(refreshAccess,1000);
window.novaRegistry={refreshAccess:refreshAccess,render:render};
})();
