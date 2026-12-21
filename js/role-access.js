/* Single source of truth for dashboard sections by signed-in role.
   Backend permissions remain authoritative for every data/action request.
   No account, or a device account, means no human dashboard sections. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RoleAccess = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var HUMAN_ROLES = ['admin', 'doctor', 'patient', 'caregiver', 'relative'];
  var MATRIX = {
    admin:     { views: ['overview', 'care', 'maps', 'simulation', 'system'],
                 panels: ['careProfile', 'prescription', 'assignment', 'advancedConnection', 'registry', 'project'],
                 actions: ['prescriptionUpload', 'prescriptionVerify', 'assignmentChange'] },
    doctor:    { views: ['overview', 'care', 'maps', 'simulation', 'system'],
                 panels: ['careProfile', 'prescription', 'assignment', 'advancedConnection', 'project'],
                 actions: ['prescriptionUpload', 'prescriptionVerify', 'assignmentChange'] },
    patient:   { views: ['overview', 'care', 'maps'],
                 panels: ['careProfile', 'prescription'],
                 actions: ['prescriptionUpload'] },
    caregiver: { views: ['overview', 'care', 'maps', 'simulation', 'system'],
                 panels: ['careProfile', 'prescription'],
                 actions: ['prescriptionUpload', 'prescriptionVerify'] },
    relative:  { views: ['overview', 'care', 'maps'],
                 panels: ['careProfile'],
                 actions: [] },
    device:    { views: [], panels: [], actions: [] }
  };
  function isHumanRole(role) { return HUMAN_ROLES.indexOf(role) >= 0; }
  function forRole(role) {
    var row = MATRIX[role];
    if (!row) return { views: [], panels: [], actions: [] };
    return { views: row.views.slice(), panels: row.panels.slice(), actions: row.actions.slice() };
  }
  function canSeeView(role, view) { return forRole(role).views.indexOf(view) >= 0; }
  function canSeePanel(role, panel) { return forRole(role).panels.indexOf(panel) >= 0; }
  function canDo(role, action) { return forRole(role).actions.indexOf(action) >= 0; }
  function firstView(role) { return forRole(role).views[0] || null; }
  return { HUMAN_ROLES: HUMAN_ROLES.slice(), MATRIX: MATRIX, isHumanRole: isHumanRole,
           forRole: forRole, canSeeView: canSeeView, canSeePanel: canSeePanel,
           canDo: canDo, firstView: firstView };
});
