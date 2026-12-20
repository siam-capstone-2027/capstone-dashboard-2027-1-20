(function(root,factory){var api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.SingleWheelchair=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
var DEVICE_ID='WC-2027.1.20-001';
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
 return {mode:'single_wheelchair',device_id:DEVICE_ID,patient_key:patientKey,patient_id:patientId,assigned_by_role:role,assigned_at:new Date().toISOString(),version:((previous&&previous.version)||0)+1};
}
function validateBinding(data,assignment){
 if(!assignment)return{ok:false,reason:'no_assignment'};
 data=data||{};
 if(data.device_id&&data.device_id!==assignment.device_id)return{ok:false,reason:'device_mismatch',expected:assignment.device_id,received:data.device_id};
 if(data.patient_id&&data.patient_id!==assignment.patient_id)return{ok:false,reason:'patient_mismatch',expected:assignment.patient_id,received:data.patient_id};
 if(data.assignment_version!=null&&Number(data.assignment_version)!==Number(assignment.version))return{ok:false,reason:'assignment_version_mismatch',expected:assignment.version,received:data.assignment_version};
 return{ok:true};
}
function stamp(data,assignment){var o=Object.assign({},data||{});o.device_id=assignment.device_id;o.patient_id=assignment.patient_id;o.assignment_version=assignment.version;return o;}
return{DEVICE_ID:DEVICE_ID,PERMISSIONS:PERMISSIONS,createAssignment:createAssignment,validateBinding:validateBinding,stamp:stamp};
});
