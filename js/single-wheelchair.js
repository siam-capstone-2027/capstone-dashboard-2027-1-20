(function(root,factory){var api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.SingleWheelchair=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
var SYSTEM_ID='WC-2027.1.20-001';var DEVICE_ID=SYSTEM_ID;var COMPONENT_IDS={raspberry_pi:'PI-WC-2027.1.20-001',esp32:'ESP32-WC-2027.1.20-001',arduino_mega:'MEGA-WC-2027.1.20-001'};
var PERMISSIONS={
 doctor:{viewPatient:true,viewVitals:true,viewPrescription:true,verifyPrescription:true,changeAssignment:true,simulation:true},
 patient:{viewPatient:true,viewVitals:true,viewPrescription:true,verifyPrescription:false,changeAssignment:false,simulation:false},
 caregiver:{viewPatient:true,viewVitals:true,viewPrescription:true,verifyPrescription:true,changeAssignment:false,simulation:true},
 relative:{viewPatient:true,viewVitals:true,viewPrescription:false,verifyPrescription:false,changeAssignment:false,simulation:false},
 admin:{viewPatient:true,viewVitals:true,viewPrescription:true,verifyPrescription:true,changeAssignment:true,simulation:true}
};
function createAssignment(patientKey,patientId,role,previous){
 if(!PERMISSIONS[role]||!PERMISSIONS[role].changeAssignment)throw new Error('Only doctor or admin can assign the wheelchair patient.');
 if(!patientKey||!patientId)throw new Error('Patient is required.');
 return {mode:'single_wheelchair',system_id:SYSTEM_ID,device_id:DEVICE_ID,components:COMPONENT_IDS,patient_key:patientKey,patient_id:patientId,assigned_by_role:role,assigned_at:new Date().toISOString(),version:((previous&&previous.version)||0)+1};
}
function validateBinding(data,assignment){
 if(!assignment)return{ok:false,reason:'no_assignment'};
 data=data||{};
 if(data.device_id&&data.device_id!==assignment.device_id)return{ok:false,reason:'device_mismatch',expected:assignment.device_id,received:data.device_id};
 if((data.system_id||data.wheelchair_id)&&(data.system_id||data.wheelchair_id)!==(assignment.system_id||assignment.device_id))return{ok:false,reason:'system_mismatch',expected:assignment.system_id||assignment.device_id,received:data.system_id||data.wheelchair_id};
 if(data.component_id&&Object.values(COMPONENT_IDS).indexOf(data.component_id)<0)return{ok:false,reason:'component_mismatch',received:data.component_id};
 if(data.patient_id&&data.patient_id!==assignment.patient_id)return{ok:false,reason:'patient_mismatch',expected:assignment.patient_id,received:data.patient_id};
 if(data.assignment_version!=null&&Number(data.assignment_version)!==Number(assignment.version))return{ok:false,reason:'assignment_version_mismatch',expected:assignment.version,received:data.assignment_version};
 return{ok:true};
}
function stamp(data,assignment){var o=Object.assign({},data||{});o.system_id=assignment.system_id||assignment.device_id;o.device_id=assignment.device_id;o.patient_id=assignment.patient_id;o.assignment_version=assignment.version;return o;}
return{SYSTEM_ID:SYSTEM_ID,WHEELCHAIR_ID:SYSTEM_ID,DEVICE_ID:DEVICE_ID,COMPONENT_IDS:COMPONENT_IDS,PERMISSIONS:PERMISSIONS,createAssignment:createAssignment,validateBinding:validateBinding,stamp:stamp};
});
