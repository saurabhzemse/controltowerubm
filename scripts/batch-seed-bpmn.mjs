/**
 * scripts/batch-seed-bpmn.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Batch seeds 10 as-is BPMN processes into the ControlTower DB via the Node API.
 * Pre-calculates ARIA-style analysis results (automation scoring, SP matching,
 * FTE estimates) so all downstream views reflect realistic data.
 *
 * Usage:
 *   node scripts/batch-seed-bpmn.mjs
 *
 * Requires: controltower-node-api running on localhost:8080
 */

const API = 'http://localhost:8080';

// ── Sub-process catalogue IDs (mirrors subprocess_catalogue table) ────────────
const SP = {
  DOC_VERIFY:     'SP001',
  ADDR_VALIDATE:  'SP002',
  ID_LOOKUP:      'SP003',
  CUST360:        'SP004',
  NOTIFICATION:   'SP005',
  APPROVAL_ROUTE: 'SP006',
  DEDUP_CHECK:    'SP007',
  AUDIT_TRAIL:    'SP008',
  AML_SCREEN:     'SP009',
  DIGITAL_SIG:    'SP011',
  DOC_STORAGE:    'SP012',
  CASE_CREATION:  'SP015',
}

// ── Helper ─────────────────────────────────────────────────────────────────────
function el(id, name, type, lane, opts = {}) {
  return { element_id: id, element_name: name, element_type: type, lane, ...opts }
}
function flow(id, src, tgt, name = null) {
  return { flow_id: id, source_id: src, target_id: tgt, flow_name: name }
}

// ─────────────────────────────────────────────────────────────────────────────
// PROCESS DEFINITIONS
// automation_action: 'keep_manual' | 'automate' | 'call_activity' | 'already_auto'
// ─────────────────────────────────────────────────────────────────────────────

const PROCESSES = [

  // ── J001: Change of Address ─────────────────────────────────────────────────
  {
    process: {
      process_id:           'J001_change_of_address_asis',
      process_name:         'Change of Address — As-Is',
      file_name:            'J001_change_of_address.bpmn',
      process_type:         'as_is',
      journey_id:           'J001',
      work_task_count:      10,
      auto_task_count:      1,
      reuse_rate_pct:       72,
      auto_pct:             10,
      potential_auto_pct:   78,
      fte_saving_monthly:   4.2,
      fte_saving_annual:    50.4,
      build_cost_gbp:       38000,
      all_market_fte:       29.4,
      stp_lift_pct:         65,
    },
    elements: [
      el('Start_1',             'Customer requests address change',        'startEvent',    'Customer'),
      el('Task_SubmitRequest',  'Complete address change form',            'userTask',      'Customer',    { automation_action: 'automate',    catalogue_sp_id: null,         match_confidence: null,  fte_saving_monthly: 0.08, monthly_volume: 420, minutes_per_instance: 10 }),
      el('Task_UploadProof',    'Upload proof of new address',             'userTask',      'Customer',    { automation_action: 'keep_manual', catalogue_sp_id: null,         match_confidence: null,  fte_saving_monthly: 0,    monthly_volume: 420 }),
      el('Task_ReceiveRequest', 'Receive and log request in CRM',          'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CASE_CREATION, match_confidence: 82, fte_saving_monthly: 0.55, monthly_volume: 420, minutes_per_instance: 18 }),
      el('Task_VerifyIdentity', 'Verify customer identity (T24 lookup)',   'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 88, fte_saving_monthly: 0.49, monthly_volume: 420, minutes_per_instance: 7  }),
      el('Task_CheckProofAddress','Manually review proof of address doc',  'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DOC_VERIFY,  match_confidence: 91, fte_saving_monthly: 0.91, monthly_volume: 420, minutes_per_instance: 13 }),
      el('GW_DocCheck',         'Document acceptable?',                    'exclusiveGateway','Operations Team'),
      el('Task_RequestMoreDocs','Contact customer to request alt proof',   'userTask',      'Operations Team', { automation_action: 'automate',    catalogue_sp_id: SP.NOTIFICATION, match_confidence: 75, fte_saving_monthly: 0.21, monthly_volume: 140, minutes_per_instance: 8  }),
      el('Task_ManualApproval', 'Supervisor approval for high-risk',       'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.APPROVAL_ROUTE, match_confidence: 79, fte_saving_monthly: 0.35, monthly_volume: 105, minutes_per_instance: 12 }),
      el('Task_UpdateCorebanking','Update address in T24',                 'userTask',      'Operations Team', { automation_action: 'automate',    catalogue_sp_id: null,         match_confidence: null,  fte_saving_monthly: 0.49, monthly_volume: 420, minutes_per_instance: 7  }),
      el('Task_UpdateCRM',      'Update address in CRM',                   'userTask',      'Operations Team', { automation_action: 'automate',    catalogue_sp_id: null,         match_confidence: null,  fte_saving_monthly: 0.35, monthly_volume: 420, minutes_per_instance: 5  }),
      el('Task_AuditLog',       'Write audit trail entry',                 'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL, match_confidence: 95, fte_saving_monthly: 0.28, monthly_volume: 420, minutes_per_instance: 4  }),
      el('Task_SendConfirmation','Send confirmation to customer',          'serviceTask',   'Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true, zeebe_job_type: 'notification-dispatch', fte_saving_monthly: 0 }),
      el('End_CustomerConfirm', 'Customer receives confirmation',          'endEvent',      'Customer'),
      el('End_Complete',        'Address change complete',                 'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_SubmitRequest'), flow('f2','Task_SubmitRequest','Task_UploadProof'),
      flow('f3','Task_UploadProof','Task_ReceiveRequest'), flow('f4','Task_ReceiveRequest','Task_VerifyIdentity'),
      flow('f5','Task_VerifyIdentity','Task_CheckProofAddress'), flow('f6','Task_CheckProofAddress','GW_DocCheck'),
      flow('f7','GW_DocCheck','Task_RequestMoreDocs','No'), flow('f8','Task_RequestMoreDocs','Task_CheckProofAddress'),
      flow('f9','GW_DocCheck','Task_ManualApproval','Yes'), flow('f10','Task_ManualApproval','Task_UpdateCorebanking'),
      flow('f11','Task_UpdateCorebanking','Task_UpdateCRM'), flow('f12','Task_UpdateCRM','Task_AuditLog'),
      flow('f13','Task_AuditLog','Task_SendConfirmation'), flow('f14','Task_SendConfirmation','End_CustomerConfirm'),
      flow('f15','Task_SendConfirmation','End_Complete'),
    ],
  },

  // ── J002: Change of Name ────────────────────────────────────────────────────
  {
    process: {
      process_id:           'J002_change_of_name_asis',
      process_name:         'Change of Name — As-Is',
      file_name:            'J002_change_of_name.bpmn',
      process_type:         'as_is',
      journey_id:           'J002',
      work_task_count:      12,
      auto_task_count:      1,
      reuse_rate_pct:       68,
      auto_pct:             8,
      potential_auto_pct:   72,
      fte_saving_monthly:   3.8,
      fte_saving_annual:    45.6,
      build_cost_gbp:       46000,
      all_market_fte:       26.6,
      stp_lift_pct:         58,
    },
    elements: [
      el('Start_1',             'Customer requests name change',           'startEvent',    'Customer'),
      el('Task_SubmitForm',     'Complete statutory declaration form',     'userTask',      'Customer',    { automation_action: 'automate', fte_saving_monthly: 0.07, monthly_volume: 280 }),
      el('Task_UploadLegalDocs','Upload deed poll / marriage certificate', 'userTask',      'Customer',    { automation_action: 'keep_manual' }),
      el('Task_LogRequest',     'Log request and create CRM case',         'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CASE_CREATION, match_confidence: 84, fte_saving_monthly: 0.47, monthly_volume: 280, minutes_per_instance: 18 }),
      el('Task_VerifyLegalDoc', 'Verify legal name change document',       'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DOC_VERIFY,  match_confidence: 89, fte_saving_monthly: 0.78, monthly_volume: 280, minutes_per_instance: 25 }),
      el('GW_DocValid',         'Legal document valid?',                   'exclusiveGateway','Operations Team'),
      el('Task_RejectAndReturn','Return case with rejection reason',       'userTask',      'Operations Team', { automation_action: 'automate', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 70, fte_saving_monthly: 0.07, monthly_volume: 56 }),
      el('Task_AMLCheck',       'Run AML / sanctions on new name',         'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AML_SCREEN, match_confidence: 93, fte_saving_monthly: 0.49, monthly_volume: 224, minutes_per_instance: 12 }),
      el('GW_AMLClear',         'AML clear?',                              'exclusiveGateway','Operations Team'),
      el('Task_EscalateAML',    'Escalate to Compliance — AML alert',      'userTask',      'Operations Team', { automation_action: 'keep_manual', fte_saving_monthly: 0 }),
      el('Task_SupervisorApproval','Supervisor approves name change',      'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.APPROVAL_ROUTE, match_confidence: 81, fte_saving_monthly: 0.35, monthly_volume: 224, minutes_per_instance: 8 }),
      el('Task_UpdateAllSystems','Update name across T24, CRM, digital',   'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.56, monthly_volume: 224, minutes_per_instance: 18 }),
      el('Task_UpdatePassportRecord','Schedule card/doc reprint',          'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.14, monthly_volume: 168 }),
      el('Task_StoreDocuments', 'Scan and file documents in DMS',          'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DOC_STORAGE,  match_confidence: 92, fte_saving_monthly: 0.28, monthly_volume: 224, minutes_per_instance: 7 }),
      el('Task_WriteAudit',     'Write compliance audit entry',            'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL,  match_confidence: 96, fte_saving_monthly: 0.28, monthly_volume: 224, minutes_per_instance: 5 }),
      el('Task_NotifyCustomer', 'Send name change confirmation',           'serviceTask',   'Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true }),
      el('End_Confirmed',       'Customer notified',                       'endEvent',      'Customer'),
      el('End_Complete',        'Name change recorded',                    'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_SubmitForm'), flow('f2','Task_SubmitForm','Task_UploadLegalDocs'),
      flow('f3','Task_UploadLegalDocs','Task_LogRequest'), flow('f4','Task_LogRequest','Task_VerifyLegalDoc'),
      flow('f5','Task_VerifyLegalDoc','GW_DocValid'), flow('f6','GW_DocValid','Task_RejectAndReturn','No'),
      flow('f7','GW_DocValid','Task_AMLCheck','Yes'), flow('f8','Task_AMLCheck','GW_AMLClear'),
      flow('f9','GW_AMLClear','Task_EscalateAML','Alert'), flow('f10','GW_AMLClear','Task_SupervisorApproval','Clear'),
      flow('f11','Task_SupervisorApproval','Task_UpdateAllSystems'), flow('f12','Task_UpdateAllSystems','Task_UpdatePassportRecord'),
      flow('f13','Task_UpdatePassportRecord','Task_StoreDocuments'), flow('f14','Task_StoreDocuments','Task_WriteAudit'),
      flow('f15','Task_WriteAudit','Task_NotifyCustomer'), flow('f16','Task_NotifyCustomer','End_Confirmed'),
      flow('f17','Task_NotifyCustomer','End_Complete'),
    ],
  },

  // ── J003: Change of ID Document ─────────────────────────────────────────────
  {
    process: {
      process_id:           'J003_change_of_id_asis',
      process_name:         'Change of ID Document — As-Is',
      file_name:            'J003_change_of_id.bpmn',
      process_type:         'as_is',
      journey_id:           'J003',
      work_task_count:      11,
      auto_task_count:      1,
      reuse_rate_pct:       65,
      auto_pct:             9,
      potential_auto_pct:   70,
      fte_saving_monthly:   3.5,
      fte_saving_annual:    42.0,
      build_cost_gbp:       42000,
      all_market_fte:       24.5,
      stp_lift_pct:         60,
    },
    elements: [
      el('Start_1',             'Customer submits new ID document',        'startEvent',    'Customer'),
      el('Task_SubmitNewID',    'Upload new NRIC / passport / FIN',        'userTask',      'Customer',    { automation_action: 'automate', fte_saving_monthly: 0.05, monthly_volume: 310 }),
      el('Task_CreateCase',     'Create case in CRM',                      'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CASE_CREATION, match_confidence: 80, fte_saving_monthly: 0.43, monthly_volume: 310, minutes_per_instance: 14 }),
      el('Task_FetchCustomerRecord','Pull customer file from T24 and CRM', 'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 86, fte_saving_monthly: 0.38, monthly_volume: 310, minutes_per_instance: 7  }),
      el('Task_VerifyIDAuthenticity','Visual inspection of ID for fraud',  'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DOC_VERIFY,  match_confidence: 94, fte_saving_monthly: 0.73, monthly_volume: 310, minutes_per_instance: 17 }),
      el('GW_IDValid',          'ID document authentic?',                  'exclusiveGateway','Operations Team'),
      el('Task_RejectCase',     'Reject with reason',                      'userTask',      'Operations Team', { automation_action: 'automate', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 72, fte_saving_monthly: 0.06, monthly_volume: 62 }),
      el('Task_NRICLookup',     'NRIC lookup via ICA national registry',   'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.ID_LOOKUP,  match_confidence: 91, fte_saving_monthly: 0.43, monthly_volume: 248, minutes_per_instance: 10 }),
      el('GW_NRICMatch',        'Registry match confirmed?',               'exclusiveGateway','Operations Team'),
      el('Task_EscalateNoMatch','Escalate to compliance — identity mismatch','userTask',    'Operations Team', { automation_action: 'keep_manual' }),
      el('Task_SanctionsCheck', 'Run sanctions / PEP check',               'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AML_SCREEN, match_confidence: 88, fte_saving_monthly: 0.41, monthly_volume: 248, minutes_per_instance: 12 }),
      el('Task_UpdateIDInSystem','Update ID across T24, CRM, KYC',         'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.52, monthly_volume: 248, minutes_per_instance: 15 }),
      el('Task_StoreIDScan',    'Store scanned ID in DMS',                 'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DOC_STORAGE, match_confidence: 91, fte_saving_monthly: 0.21, monthly_volume: 248, minutes_per_instance: 5 }),
      el('Task_AuditEntry',     'Record ID change in audit log',           'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL, match_confidence: 95, fte_saving_monthly: 0.21, monthly_volume: 248, minutes_per_instance: 5 }),
      el('Task_Notify',         'Notify customer of ID update',            'serviceTask',   'Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true }),
      el('End_Confirmed',       'Customer notified',                       'endEvent',      'Customer'),
      el('End_Complete',        'ID update recorded',                      'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_SubmitNewID'), flow('f2','Task_SubmitNewID','Task_CreateCase'),
      flow('f3','Task_CreateCase','Task_FetchCustomerRecord'), flow('f4','Task_FetchCustomerRecord','Task_VerifyIDAuthenticity'),
      flow('f5','Task_VerifyIDAuthenticity','GW_IDValid'), flow('f6','GW_IDValid','Task_RejectCase','No'),
      flow('f7','GW_IDValid','Task_NRICLookup','Yes'), flow('f8','Task_NRICLookup','GW_NRICMatch'),
      flow('f9','GW_NRICMatch','Task_EscalateNoMatch','No match'), flow('f10','GW_NRICMatch','Task_SanctionsCheck','Confirmed'),
      flow('f11','Task_SanctionsCheck','Task_UpdateIDInSystem'), flow('f12','Task_UpdateIDInSystem','Task_StoreIDScan'),
      flow('f13','Task_StoreIDScan','Task_AuditEntry'), flow('f14','Task_AuditEntry','Task_Notify'),
      flow('f15','Task_Notify','End_Confirmed'), flow('f16','Task_Notify','End_Complete'),
    ],
  },

  // ── J005: Contact Details Update ────────────────────────────────────────────
  {
    process: {
      process_id:           'J005_contact_details_update_asis',
      process_name:         'Contact Details Update — As-Is',
      file_name:            'J005_contact_details_update.bpmn',
      process_type:         'as_is',
      journey_id:           'J005',
      work_task_count:      9,
      auto_task_count:      1,
      reuse_rate_pct:       60,
      auto_pct:             11,
      potential_auto_pct:   80,
      fte_saving_monthly:   2.8,
      fte_saving_annual:    33.6,
      build_cost_gbp:       26000,
      all_market_fte:       19.6,
      stp_lift_pct:         70,
    },
    elements: [
      el('Start_1',           'Customer requests contact details change',  'startEvent',    'Customer'),
      el('Task_SubmitChange', 'Submit new phone / email via portal',       'userTask',      'Customer',    { automation_action: 'automate', fte_saving_monthly: 0.07, monthly_volume: 580 }),
      el('Task_ReceiveRequest','Receive and queue contact change request', 'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CASE_CREATION, match_confidence: 78, fte_saving_monthly: 0.48, monthly_volume: 580, minutes_per_instance: 10 }),
      el('Task_FetchProfile', 'Fetch customer 360 from CRM and T24',       'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 90, fte_saving_monthly: 0.32, monthly_volume: 580, minutes_per_instance: 5  }),
      el('Task_DuplicateCheck','Check new details not used by another',    'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DEDUP_CHECK,match_confidence: 83, fte_saving_monthly: 0.32, monthly_volume: 580, minutes_per_instance: 5  }),
      el('GW_ChangeType',     'Change type?',                              'exclusiveGateway','Operations Team'),
      el('Task_UpdatePhone',  'Update phone number in T24',                'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.16, monthly_volume: 290, minutes_per_instance: 5 }),
      el('Task_UpdateEmail',  'Update email in CRM',                       'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.16, monthly_volume: 232, minutes_per_instance: 5 }),
      el('Task_UpdateBoth',   'Update both phone and email',               'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.19, monthly_volume: 58, minutes_per_instance: 10 }),
      el('Task_SyncSystems',  'Sync contact across T24, CRM, digital, stmts','userTask',   'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.64, monthly_volume: 580, minutes_per_instance: 16 }),
      el('Task_AuditEntry',   'Log contact change in audit trail',         'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL,  match_confidence: 95, fte_saving_monthly: 0.19, monthly_volume: 580, minutes_per_instance: 3 }),
      el('Task_SendOTP',      'Send OTP to new contact channel',           'serviceTask',   'Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true, zeebe_job_type: 'notification-dispatch' }),
      el('Task_OTPVerify',    'Enter OTP sent to new contact channel',     'userTask',      'Customer',    { automation_action: 'keep_manual' }),
      el('End_Done',          'Contact change confirmed',                  'endEvent',      'Customer'),
      el('End_Updated',       'Contact details updated',                   'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_SubmitChange'), flow('f2','Task_SubmitChange','Task_ReceiveRequest'),
      flow('f3','Task_ReceiveRequest','Task_FetchProfile'), flow('f4','Task_FetchProfile','Task_DuplicateCheck'),
      flow('f5','Task_DuplicateCheck','GW_ChangeType'), flow('f6','GW_ChangeType','Task_UpdatePhone','Phone only'),
      flow('f7','GW_ChangeType','Task_UpdateEmail','Email only'), flow('f8','GW_ChangeType','Task_UpdateBoth','Both'),
      flow('f9','Task_UpdatePhone','Task_SyncSystems'), flow('f10','Task_UpdateEmail','Task_SyncSystems'),
      flow('f11','Task_UpdateBoth','Task_SyncSystems'), flow('f12','Task_SyncSystems','Task_AuditEntry'),
      flow('f13','Task_AuditEntry','Task_SendOTP'), flow('f14','Task_SendOTP','Task_OTPVerify'),
      flow('f15','Task_OTPVerify','End_Done'), flow('f16','Task_SendOTP','End_Updated'),
    ],
  },

  // ── J009: Account Closure ───────────────────────────────────────────────────
  {
    process: {
      process_id:           'J009_account_closure_asis',
      process_name:         'Account Closure — As-Is',
      file_name:            'J009_account_closure.bpmn',
      process_type:         'as_is',
      journey_id:           'J009',
      work_task_count:      14,
      auto_task_count:      1,
      reuse_rate_pct:       64,
      auto_pct:             7,
      potential_auto_pct:   68,
      fte_saving_monthly:   5.5,
      fte_saving_annual:    66.0,
      build_cost_gbp:       52000,
      all_market_fte:       38.5,
      stp_lift_pct:         55,
    },
    elements: [
      el('Start_1',                'Customer requests account closure',       'startEvent',    'Customer'),
      el('Task_SubmitClosureRequest','Submit closure request via portal/branch','userTask',    'Customer',    { automation_action: 'automate', fte_saving_monthly: 0.07, monthly_volume: 380 }),
      el('Task_CreateClosureCase', 'Create closure case in CRM',              'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CASE_CREATION, match_confidence: 85, fte_saving_monthly: 0.62, monthly_volume: 380, minutes_per_instance: 18 }),
      el('Task_FetchAccountData',  'Fetch full account data from T24',        'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 84, fte_saving_monthly: 0.76, monthly_volume: 380, minutes_per_instance: 22 }),
      el('Task_CheckStandingOrders','Identify standing orders / DDs',         'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.29, monthly_volume: 380, minutes_per_instance: 8 }),
      el('Task_CheckLinkedProducts','Identify all linked products',           'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.43, monthly_volume: 380, minutes_per_instance: 12 }),
      el('GW_BalanceClear',        'Outstanding balance cleared?',            'exclusiveGateway','Operations Team'),
      el('Task_RequestFundsTransfer','Arrange transfer of remaining balance', 'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.35, monthly_volume: 190, minutes_per_instance: 20 }),
      el('Task_ConfirmOutstanding', 'Customer confirms settlement',           'userTask',      'Customer',    { automation_action: 'keep_manual' }),
      el('Task_CancelLinkedServices','Cancel standing orders and DDs',        'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.43, monthly_volume: 380, minutes_per_instance: 12 }),
      el('Task_GenerateFinalStatement','Generate final account statement',    'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.29, monthly_volume: 380, minutes_per_instance: 8 }),
      el('Task_AMLExitCheck',      'Perform exit AML check',                  'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AML_SCREEN, match_confidence: 87, fte_saving_monthly: 0.43, monthly_volume: 380, minutes_per_instance: 12 }),
      el('Task_CloseAccountInT24', 'Execute account closure in T24',          'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.55, monthly_volume: 380, minutes_per_instance: 15 }),
      el('Task_CancelCards',       'Cancel all cards linked to account',      'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.35, monthly_volume: 380, minutes_per_instance: 10 }),
      el('Task_UpdateCRM',         'Update CRM status to CLOSED',             'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.21, monthly_volume: 380, minutes_per_instance: 6 }),
      el('Task_WriteAudit',        'Write account closure audit entry',       'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL,  match_confidence: 96, fte_saving_monthly: 0.21, monthly_volume: 380, minutes_per_instance: 5 }),
      el('Task_SendConfirmation',  'Send closure confirmation + final statement','serviceTask','Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true }),
      el('End_Confirmed',          'Customer receives confirmation',          'endEvent',      'Customer'),
      el('End_Complete',           'Account closure complete',                'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_SubmitClosureRequest'), flow('f2','Task_SubmitClosureRequest','Task_CreateClosureCase'),
      flow('f3','Task_CreateClosureCase','Task_FetchAccountData'), flow('f4','Task_FetchAccountData','Task_CheckStandingOrders'),
      flow('f5','Task_CheckStandingOrders','Task_CheckLinkedProducts'), flow('f6','Task_CheckLinkedProducts','GW_BalanceClear'),
      flow('f7','GW_BalanceClear','Task_RequestFundsTransfer','No'), flow('f8','Task_RequestFundsTransfer','Task_ConfirmOutstanding'),
      flow('f9','Task_ConfirmOutstanding','Task_CancelLinkedServices'), flow('f10','GW_BalanceClear','Task_CancelLinkedServices','Yes'),
      flow('f11','Task_CancelLinkedServices','Task_GenerateFinalStatement'), flow('f12','Task_GenerateFinalStatement','Task_AMLExitCheck'),
      flow('f13','Task_AMLExitCheck','Task_CloseAccountInT24'), flow('f14','Task_CloseAccountInT24','Task_CancelCards'),
      flow('f15','Task_CancelCards','Task_UpdateCRM'), flow('f16','Task_UpdateCRM','Task_WriteAudit'),
      flow('f17','Task_WriteAudit','Task_SendConfirmation'), flow('f18','Task_SendConfirmation','End_Confirmed'),
      flow('f19','Task_SendConfirmation','End_Complete'),
    ],
  },

  // ── J019: Term Deposit Open ─────────────────────────────────────────────────
  {
    process: {
      process_id:           'J019_term_deposit_open_asis',
      process_name:         'Term Deposit Open — As-Is',
      file_name:            'J019_term_deposit_open.bpmn',
      process_type:         'as_is',
      journey_id:           'J019',
      work_task_count:      11,
      auto_task_count:      1,
      reuse_rate_pct:       62,
      auto_pct:             9,
      potential_auto_pct:   72,
      fte_saving_monthly:   3.8,
      fte_saving_annual:    45.6,
      build_cost_gbp:       41000,
      all_market_fte:       26.6,
      stp_lift_pct:         62,
    },
    elements: [
      el('Start_1',              'Customer requests term deposit opening',   'startEvent',    'Customer'),
      el('Task_SubmitApplication','Submit TD application',                   'userTask',      'Customer',    { automation_action: 'automate', fte_saving_monthly: 0.07, monthly_volume: 320 }),
      el('Task_FetchCustomer360','Retrieve customer 360 profile',            'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 89, fte_saving_monthly: 0.37, monthly_volume: 320, minutes_per_instance: 8  }),
      el('Task_KYCStatusCheck',  'Check KYC status and expiry',              'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.21, monthly_volume: 320, minutes_per_instance: 5 }),
      el('GW_KYCPass',           'KYC current and passing?',                 'exclusiveGateway','Operations Team'),
      el('Task_TriggerKYCRefresh','Trigger KYC refresh workflow',            'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.07, monthly_volume: 64 }),
      el('Task_EligibilityCheck','Check product eligibility',                'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.37, monthly_volume: 320, minutes_per_instance: 10 }),
      el('Task_CalculateTDTerms','Calculate interest rate, maturity date',   'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.37, monthly_volume: 320, minutes_per_instance: 10 }),
      el('Task_ManualApproval',  'Manager approves TD over SGD 500k',        'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.APPROVAL_ROUTE, match_confidence: 80, fte_saving_monthly: 0.14, monthly_volume: 64, minutes_per_instance: 8 }),
      el('Task_OpenTDInT24',     'Open term deposit account in T24',         'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.55, monthly_volume: 320, minutes_per_instance: 15 }),
      el('Task_LinkToCurrentAccount','Link TD to settlement account',        'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.21, monthly_volume: 320, minutes_per_instance: 6 }),
      el('Task_FundAccount',     'Transfer funds to new TD account',         'userTask',      'Customer',    { automation_action: 'keep_manual' }),
      el('Task_UpdateCRM',       'Update CRM with new product relationship', 'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.21, monthly_volume: 320, minutes_per_instance: 6 }),
      el('Task_AuditWrite',      'Write audit trail — TD opened',            'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL,  match_confidence: 95, fte_saving_monthly: 0.21, monthly_volume: 320, minutes_per_instance: 5 }),
      el('Task_SendConfirmation','Send TD confirmation letter to customer',  'serviceTask',   'Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true }),
      el('End_CustomerDone',     'Customer receives TD confirmation',        'endEvent',      'Customer'),
      el('End_TDOpen',           'Term deposit active in T24',               'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_SubmitApplication'), flow('f2','Task_SubmitApplication','Task_FetchCustomer360'),
      flow('f3','Task_FetchCustomer360','Task_KYCStatusCheck'), flow('f4','Task_KYCStatusCheck','GW_KYCPass'),
      flow('f5','GW_KYCPass','Task_TriggerKYCRefresh','No'), flow('f6','GW_KYCPass','Task_EligibilityCheck','Yes'),
      flow('f7','Task_TriggerKYCRefresh','Task_EligibilityCheck'), flow('f8','Task_EligibilityCheck','Task_CalculateTDTerms'),
      flow('f9','Task_CalculateTDTerms','Task_ManualApproval'), flow('f10','Task_ManualApproval','Task_OpenTDInT24'),
      flow('f11','Task_OpenTDInT24','Task_LinkToCurrentAccount'), flow('f12','Task_LinkToCurrentAccount','Task_FundAccount'),
      flow('f13','Task_FundAccount','Task_UpdateCRM'), flow('f14','Task_UpdateCRM','Task_AuditWrite'),
      flow('f15','Task_AuditWrite','Task_SendConfirmation'), flow('f16','Task_SendConfirmation','End_CustomerDone'),
      flow('f17','Task_SendConfirmation','End_TDOpen'),
    ],
  },

  // ── J027: Standing Order Setup ──────────────────────────────────────────────
  {
    process: {
      process_id:           'J027_standing_order_setup_asis',
      process_name:         'Standing Order Setup — As-Is',
      file_name:            'J027_standing_order_setup.bpmn',
      process_type:         'as_is',
      journey_id:           'J027',
      work_task_count:      9,
      auto_task_count:      1,
      reuse_rate_pct:       58,
      auto_pct:             11,
      potential_auto_pct:   75,
      fte_saving_monthly:   2.5,
      fte_saving_annual:    30.0,
      build_cost_gbp:       28000,
      all_market_fte:       17.5,
      stp_lift_pct:         68,
    },
    elements: [
      el('Start_1',               'Customer requests standing order setup',  'startEvent',    'Customer'),
      el('Task_SubmitSORequest',  'Submit SO details — payee, amount, freq', 'userTask',      'Customer',    { automation_action: 'automate', fte_saving_monthly: 0.07, monthly_volume: 610 }),
      el('Task_LogRequest',       'Log SO request in CRM',                   'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CASE_CREATION, match_confidence: 77, fte_saving_monthly: 0.42, monthly_volume: 610, minutes_per_instance: 10 }),
      el('Task_FetchCustomer',    'Retrieve customer account details',       'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 88, fte_saving_monthly: 0.21, monthly_volume: 610, minutes_per_instance: 5  }),
      el('Task_VerifyBeneficiary','Verify beneficiary — FAST/SWIFT lookup',  'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.35, monthly_volume: 610, minutes_per_instance: 8 }),
      el('GW_BeneficiaryValid',   'Beneficiary account valid?',              'exclusiveGateway','Operations Team'),
      el('Task_RejectInvalidBeneficiary','Return with rejection reason',     'userTask',      'Operations Team', { automation_action: 'automate', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 72, fte_saving_monthly: 0.05, monthly_volume: 61 }),
      el('Task_CheckAccountBalance','Verify sufficient balance for first pmt','userTask',     'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.21, monthly_volume: 549, minutes_per_instance: 5 }),
      el('Task_SetupSOInT24',     'Configure standing order in T24',         'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.64, monthly_volume: 549, minutes_per_instance: 16 }),
      el('Task_ScheduleFirstPayment','Confirm first execution date',         'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.14, monthly_volume: 549, minutes_per_instance: 4 }),
      el('Task_AuditLog',         'Write audit entry — SO setup',            'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL,  match_confidence: 94, fte_saving_monthly: 0.14, monthly_volume: 549, minutes_per_instance: 3 }),
      el('Task_SendConfirmation', 'Send SO confirmation to customer',        'serviceTask',   'Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true }),
      el('End_Confirmed',         'Customer receives confirmation',          'endEvent',      'Customer'),
      el('End_SOActive',          'Standing order active',                   'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_SubmitSORequest'), flow('f2','Task_SubmitSORequest','Task_LogRequest'),
      flow('f3','Task_LogRequest','Task_FetchCustomer'), flow('f4','Task_FetchCustomer','Task_VerifyBeneficiary'),
      flow('f5','Task_VerifyBeneficiary','GW_BeneficiaryValid'), flow('f6','GW_BeneficiaryValid','Task_RejectInvalidBeneficiary','No'),
      flow('f7','GW_BeneficiaryValid','Task_CheckAccountBalance','Yes'), flow('f8','Task_CheckAccountBalance','Task_SetupSOInT24'),
      flow('f9','Task_SetupSOInT24','Task_ScheduleFirstPayment'), flow('f10','Task_ScheduleFirstPayment','Task_AuditLog'),
      flow('f11','Task_AuditLog','Task_SendConfirmation'), flow('f12','Task_SendConfirmation','End_Confirmed'),
      flow('f13','Task_SendConfirmation','End_SOActive'),
    ],
  },

  // ── J031: Beneficiary Add ───────────────────────────────────────────────────
  {
    process: {
      process_id:           'J031_beneficiary_add_asis',
      process_name:         'Beneficiary Add — As-Is',
      file_name:            'J031_beneficiary_add.bpmn',
      process_type:         'as_is',
      journey_id:           'J031',
      work_task_count:      12,
      auto_task_count:      1,
      reuse_rate_pct:       66,
      auto_pct:             8,
      potential_auto_pct:   74,
      fte_saving_monthly:   3.2,
      fte_saving_annual:    38.4,
      build_cost_gbp:       35000,
      all_market_fte:       22.4,
      stp_lift_pct:         62,
    },
    elements: [
      el('Start_1',                'Customer requests beneficiary addition', 'startEvent',    'Customer'),
      el('Task_SubmitBeneficiary', 'Enter beneficiary name, bank, account',  'userTask',      'Customer',    { automation_action: 'automate', fte_saving_monthly: 0.07, monthly_volume: 740 }),
      el('Task_ReceiveRequest',    'Receive and queue beneficiary add request','userTask',    'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CASE_CREATION, match_confidence: 76, fte_saving_monthly: 0.37, monthly_volume: 370, minutes_per_instance: 10 }),
      el('Task_FetchCustomerProfile','Fetch customer risk profile',          'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 87, fte_saving_monthly: 0.21, monthly_volume: 370, minutes_per_instance: 5  }),
      el('Task_ValidateBeneficiaryBank','Validate bank BIC/IBAN via SWIFT',  'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.31, monthly_volume: 370, minutes_per_instance: 8 }),
      el('GW_BankValid',           'Bank and account valid?',                'exclusiveGateway','Operations Team'),
      el('Task_RejectUnknownBank', 'Reject — unknown routing code',          'userTask',      'Operations Team', { automation_action: 'automate', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 70, fte_saving_monthly: 0.06, monthly_volume: 74 }),
      el('Task_DuplicateBeneficiaryCheck','Check for duplicate beneficiary', 'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DEDUP_CHECK,match_confidence: 84, fte_saving_monthly: 0.21, monthly_volume: 370, minutes_per_instance: 5 }),
      el('Task_FraudPatternCheck', 'Check beneficiary against fraud watch list','userTask',   'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AML_SCREEN, match_confidence: 85, fte_saving_monthly: 0.31, monthly_volume: 370, minutes_per_instance: 8 }),
      el('GW_FraudRisk',           'Fraud risk acceptable?',                 'exclusiveGateway','Operations Team'),
      el('Task_EscalateFraud',     'Escalate to Fraud team',                 'userTask',      'Operations Team', { automation_action: 'keep_manual' }),
      el('Task_AddBeneficiaryInSystem','Add beneficiary to payee list',      'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.31, monthly_volume: 370, minutes_per_instance: 8 }),
      el('Task_SetCoolingOffPeriod','Apply 12-hour cooling-off period',      'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.12, monthly_volume: 370, minutes_per_instance: 3 }),
      el('Task_AuditEntry',        'Record beneficiary addition in audit',   'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL,  match_confidence: 95, fte_saving_monthly: 0.18, monthly_volume: 370, minutes_per_instance: 4 }),
      el('Task_SendOTP',           'Send OTP confirmation to customer',      'serviceTask',   'Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true }),
      el('Task_AuthoriseViaOTP',   'Authorise beneficiary add via OTP',      'userTask',      'Customer',    { automation_action: 'keep_manual' }),
      el('End_Added',              'Beneficiary activated',                  'endEvent',      'Customer'),
      el('End_Complete',           'Beneficiary add complete',               'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_SubmitBeneficiary'), flow('f2','Task_SubmitBeneficiary','Task_ReceiveRequest'),
      flow('f3','Task_ReceiveRequest','Task_FetchCustomerProfile'), flow('f4','Task_FetchCustomerProfile','Task_ValidateBeneficiaryBank'),
      flow('f5','Task_ValidateBeneficiaryBank','GW_BankValid'), flow('f6','GW_BankValid','Task_RejectUnknownBank','No'),
      flow('f7','GW_BankValid','Task_DuplicateBeneficiaryCheck','Yes'), flow('f8','Task_DuplicateBeneficiaryCheck','Task_FraudPatternCheck'),
      flow('f9','Task_FraudPatternCheck','GW_FraudRisk'), flow('f10','GW_FraudRisk','Task_EscalateFraud','High risk'),
      flow('f11','GW_FraudRisk','Task_AddBeneficiaryInSystem','Clear'), flow('f12','Task_AddBeneficiaryInSystem','Task_SetCoolingOffPeriod'),
      flow('f13','Task_SetCoolingOffPeriod','Task_AuditEntry'), flow('f14','Task_AuditEntry','Task_SendOTP'),
      flow('f15','Task_SendOTP','Task_AuthoriseViaOTP'), flow('f16','Task_AuthoriseViaOTP','End_Added'),
      flow('f17','Task_SendOTP','End_Complete'),
    ],
  },

  // ── J035: Card Block / Unblock ──────────────────────────────────────────────
  {
    process: {
      process_id:           'J035_card_block_unblock_asis',
      process_name:         'Card Block / Unblock — As-Is',
      file_name:            'J035_card_block_unblock.bpmn',
      process_type:         'as_is',
      journey_id:           'J035',
      work_task_count:      10,
      auto_task_count:      1,
      reuse_rate_pct:       54,
      auto_pct:             10,
      potential_auto_pct:   82,
      fte_saving_monthly:   2.2,
      fte_saving_annual:    26.4,
      build_cost_gbp:       22000,
      all_market_fte:       15.4,
      stp_lift_pct:         75,
    },
    elements: [
      el('Start_1',              'Customer reports lost/stolen card',        'startEvent',    'Customer'),
      el('Task_ContactBank',     'Contact bank via phone / app / branch',    'userTask',      'Customer',    { automation_action: 'automate', fte_saving_monthly: 0.07, monthly_volume: 820 }),
      el('Task_ReceiveRequest',  'Receive and verify request type',          'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.27, monthly_volume: 820, minutes_per_instance: 5 }),
      el('Task_VerifyCustomerIdentity','Authenticate customer — T24 check',  'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 85, fte_saving_monthly: 0.27, monthly_volume: 820, minutes_per_instance: 4  }),
      el('Task_FetchCardDetails','Retrieve card details — status, accounts', 'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.27, monthly_volume: 820, minutes_per_instance: 4 }),
      el('GW_RequestType',       'Block or Unblock?',                        'exclusiveGateway','Operations Team'),
      el('GW_BlockReason',       'Temp or permanent block?',                 'exclusiveGateway','Operations Team'),
      el('Task_TempBlock',       'Apply temporary block',                    'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.18, monthly_volume: 328, minutes_per_instance: 5 }),
      el('Task_PermanentBlock',  'Permanently block lost/stolen card',       'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.16, monthly_volume: 246, minutes_per_instance: 5 }),
      el('Task_UnblockCard',     'Remove block from card',                   'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.16, monthly_volume: 246, minutes_per_instance: 5 }),
      el('Task_OrderReplacementCard','Initiate replacement card dispatch',   'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.12, monthly_volume: 246, minutes_per_instance: 3 }),
      el('Task_UpdateCardSystem','Update card status in T24, CRM, digital', 'userTask',      'Operations Team', { automation_action: 'automate', fte_saving_monthly: 0.27, monthly_volume: 820, minutes_per_instance: 5 }),
      el('Task_AuditEntry',      'Write audit log — card action',            'userTask',      'Operations Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL,  match_confidence: 95, fte_saving_monthly: 0.14, monthly_volume: 820, minutes_per_instance: 2 }),
      el('Task_SendConfirmation','Send SMS/email confirmation of status',    'serviceTask',   'Operations Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true }),
      el('End_Confirmed',        'Customer notified',                        'endEvent',      'Customer'),
      el('End_Complete',         'Card status updated',                      'endEvent',      'Operations Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_ContactBank'), flow('f2','Task_ContactBank','Task_ReceiveRequest'),
      flow('f3','Task_ReceiveRequest','Task_VerifyCustomerIdentity'), flow('f4','Task_VerifyCustomerIdentity','Task_FetchCardDetails'),
      flow('f5','Task_FetchCardDetails','GW_RequestType'), flow('f6','GW_RequestType','GW_BlockReason','Block'),
      flow('f7','GW_RequestType','Task_UnblockCard','Unblock'), flow('f8','GW_BlockReason','Task_TempBlock','Temp'),
      flow('f9','GW_BlockReason','Task_PermanentBlock','Permanent'), flow('f10','Task_PermanentBlock','Task_OrderReplacementCard'),
      flow('f11','Task_TempBlock','Task_UpdateCardSystem'), flow('f12','Task_OrderReplacementCard','Task_UpdateCardSystem'),
      flow('f13','Task_UnblockCard','Task_UpdateCardSystem'), flow('f14','Task_UpdateCardSystem','Task_AuditEntry'),
      flow('f15','Task_AuditEntry','Task_SendConfirmation'), flow('f16','Task_SendConfirmation','End_Confirmed'),
      flow('f17','Task_SendConfirmation','End_Complete'),
    ],
  },

  // ── J041: KYC Refresh ───────────────────────────────────────────────────────
  {
    process: {
      process_id:           'J041_kyc_refresh_asis',
      process_name:         'KYC Refresh — As-Is',
      file_name:            'J041_kyc_refresh.bpmn',
      process_type:         'as_is',
      journey_id:           'J041',
      work_task_count:      18,
      auto_task_count:      1,
      reuse_rate_pct:       75,
      auto_pct:             6,
      potential_auto_pct:   65,
      fte_saving_monthly:   8.4,
      fte_saving_annual:    100.8,
      build_cost_gbp:       72000,
      all_market_fte:       58.8,
      stp_lift_pct:         48,
    },
    elements: [
      el('Start_1',               'KYC renewal due date reached',            'startEvent',    'Compliance Team'),
      el('Task_IdentifyDueRenewal','Run report — customers with KYC due',   'userTask',      'Compliance Team', { automation_action: 'automate', fte_saving_monthly: 0.56, monthly_volume: 1400, minutes_per_instance: 45 }),
      el('Task_FetchCustomerProfile','Fetch full customer profile — 3 systems','userTask',   'Compliance Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CUST360,     match_confidence: 88, fte_saving_monthly: 0.63, monthly_volume: 1400, minutes_per_instance: 13 }),
      el('Task_AssessRiskTier',   'Manually assign customer to risk tier',   'userTask',      'Compliance Team', { automation_action: 'automate', fte_saving_monthly: 0.98, monthly_volume: 1400, minutes_per_instance: 18 }),
      el('Task_SendOutreachLetter','Send KYC renewal outreach letter',       'userTask',      'Compliance Team', { automation_action: 'call_activity', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 82, fte_saving_monthly: 0.49, monthly_volume: 1400, minutes_per_instance: 8  }),
      el('Task_ReceiveKYCNotice', 'Customer receives KYC notice',            'userTask',      'Customer',    { automation_action: 'keep_manual' }),
      el('Task_SubmitDocuments',  'Submit updated ID, income proof, SOF',    'userTask',      'Customer',    { automation_action: 'keep_manual' }),
      el('Task_ReceiveSubmission','Receive and log customer document submission','userTask',  'Compliance Team', { automation_action: 'call_activity', catalogue_sp_id: SP.CASE_CREATION, match_confidence: 80, fte_saving_monthly: 0.49, monthly_volume: 1400, minutes_per_instance: 15 }),
      el('Task_VerifyIDDocuments','Manually verify all KYC documents',       'userTask',      'Compliance Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DOC_VERIFY,  match_confidence: 90, fte_saving_monthly: 1.12, monthly_volume: 1400, minutes_per_instance: 25 }),
      el('GW_DocOK',              'Documents complete and valid?',           'exclusiveGateway','Compliance Team'),
      el('Task_ChaseCustomer',    'Chase customer for missing documents',    'userTask',      'Compliance Team', { automation_action: 'automate', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 75, fte_saving_monthly: 0.35, monthly_volume: 700, minutes_per_instance: 10 }),
      el('Task_AMLScreening',     'Submit to AML batch screening',           'userTask',      'Compliance Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AML_SCREEN, match_confidence: 94, fte_saving_monthly: 0.77, monthly_volume: 1400, minutes_per_instance: 45 }),
      el('GW_AMLResult',          'AML — any hits?',                         'exclusiveGateway','Compliance Team'),
      el('Task_EscalateAML',      'Escalate AML alert to MLRO',              'userTask',      'Compliance Team', { automation_action: 'keep_manual' }),
      el('Task_PEPSanctionCheck', 'Run PEP and sanctions screening',         'userTask',      'Compliance Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AML_SCREEN, match_confidence: 92, fte_saving_monthly: 0.63, monthly_volume: 1400, minutes_per_instance: 18 }),
      el('GW_PEPResult',          'PEP / Sanctions — flagged?',              'exclusiveGateway','Compliance Team'),
      el('Task_EscalatePEP',      'Escalate PEP/sanction hit — EDD',         'userTask',      'Compliance Team', { automation_action: 'keep_manual' }),
      el('Task_AdverseMediaSearch','Manual adverse media search',            'userTask',      'Compliance Team', { automation_action: 'automate', fte_saving_monthly: 0.35, monthly_volume: 420, minutes_per_instance: 45 }),
      el('Task_UpdateKYCRecord',  'Update KYC record — all findings',        'userTask',      'Compliance Team', { automation_action: 'automate', fte_saving_monthly: 0.77, monthly_volume: 1400, minutes_per_instance: 18 }),
      el('Task_StoreDocuments',   'Archive KYC docs in DMS with expiry',     'userTask',      'Compliance Team', { automation_action: 'call_activity', catalogue_sp_id: SP.DOC_STORAGE,  match_confidence: 93, fte_saving_monthly: 0.49, monthly_volume: 1400, minutes_per_instance: 10 }),
      el('Task_SetNextReviewDate','Calculate and set next KYC review date',  'userTask',      'Compliance Team', { automation_action: 'automate', fte_saving_monthly: 0.28, monthly_volume: 1400, minutes_per_instance: 6 }),
      el('Task_SignDeclaration',  'Sign digital KYC declaration form',       'userTask',      'Customer',    { automation_action: 'call_activity', catalogue_sp_id: SP.DIGITAL_SIG,  match_confidence: 85, fte_saving_monthly: 0, monthly_volume: 1400 }),
      el('Task_AuditEntry',       'Write full KYC audit trail',              'userTask',      'Compliance Team', { automation_action: 'call_activity', catalogue_sp_id: SP.AUDIT_TRAIL,  match_confidence: 97, fte_saving_monthly: 0.35, monthly_volume: 1400, minutes_per_instance: 7 }),
      el('Task_NotifyCompletion', 'Notify customer — KYC refresh complete',  'serviceTask',   'Compliance Team', { automation_action: 'already_auto', catalogue_sp_id: SP.NOTIFICATION, match_confidence: 90, is_automated: true }),
      el('End_CustomerDone',      'Customer declaration signed',             'endEvent',      'Customer'),
      el('End_KYCComplete',       'KYC refresh complete',                    'endEvent',      'Compliance Team'),
    ],
    flows: [
      flow('f1','Start_1','Task_IdentifyDueRenewal'), flow('f2','Task_IdentifyDueRenewal','Task_FetchCustomerProfile'),
      flow('f3','Task_FetchCustomerProfile','Task_AssessRiskTier'), flow('f4','Task_AssessRiskTier','Task_SendOutreachLetter'),
      flow('f5','Task_SendOutreachLetter','Task_ReceiveKYCNotice'), flow('f6','Task_ReceiveKYCNotice','Task_SubmitDocuments'),
      flow('f7','Task_SubmitDocuments','Task_ReceiveSubmission'), flow('f8','Task_ReceiveSubmission','Task_VerifyIDDocuments'),
      flow('f9','Task_VerifyIDDocuments','GW_DocOK'), flow('f10','GW_DocOK','Task_ChaseCustomer','No'),
      flow('f11','Task_ChaseCustomer','Task_ReceiveSubmission'), flow('f12','GW_DocOK','Task_AMLScreening','Yes'),
      flow('f13','Task_AMLScreening','GW_AMLResult'), flow('f14','GW_AMLResult','Task_EscalateAML','Hits'),
      flow('f15','GW_AMLResult','Task_PEPSanctionCheck','Clear'), flow('f16','Task_PEPSanctionCheck','GW_PEPResult'),
      flow('f17','GW_PEPResult','Task_EscalatePEP','Flagged'), flow('f18','GW_PEPResult','Task_AdverseMediaSearch','Clear'),
      flow('f19','Task_AdverseMediaSearch','Task_UpdateKYCRecord'), flow('f20','Task_UpdateKYCRecord','Task_StoreDocuments'),
      flow('f21','Task_StoreDocuments','Task_SetNextReviewDate'), flow('f22','Task_SetNextReviewDate','Task_SignDeclaration'),
      flow('f23','Task_SignDeclaration','Task_AuditEntry'), flow('f24','Task_AuditEntry','Task_NotifyCompletion'),
      flow('f25','Task_NotifyCompletion','End_CustomerDone'), flow('f26','Task_NotifyCompletion','End_KYCComplete'),
    ],
  },

]

// ── Seeder ────────────────────────────────────────────────────────────────────
async function seed() {
  console.log('═══════════════════════════════════════════════════════')
  console.log('  JOC Zero-Ops — Batch BPMN Seed (10 Journeys)')
  console.log(`  Target: ${API}`)
  console.log('═══════════════════════════════════════════════════════\n')

  const results = []

  for (const p of PROCESSES) {
    const start = Date.now()
    process.stdout.write(`  ► ${p.process.process_id.padEnd(42)} `)
    try {
      const resp = await fetch(`${API}/api/process-data/process`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(p),
      })
      const json = await resp.json()
      const ms   = Date.now() - start
      if (resp.ok) {
        console.log(`✅  uuid=${json.process_uuid?.slice(0,8)}… ver=${json.version} els=${json.element_count} (${ms}ms)`)
        results.push({ ok: true, id: p.process.process_id, uuid: json.process_uuid, version: json.version })
      } else {
        console.log(`❌  error=${json.error}`)
        results.push({ ok: false, id: p.process.process_id, error: json.error })
      }
    } catch (err) {
      console.log(`❌  ${err.message}`)
      results.push({ ok: false, id: p.process.process_id, error: err.message })
    }
  }

  const ok  = results.filter(r => r.ok).length
  const bad = results.filter(r => !r.ok).length

  console.log('\n───────────────────────────────────────────────────────')
  console.log(`  ${ok}/${PROCESSES.length} processes seeded successfully`)
  if (bad) console.log(`  ${bad} failed — check API is running on ${API}`)

  // FTE summary
  const totalFteMo = PROCESSES.reduce((s, p) => s + (p.process.fte_saving_monthly ?? 0), 0)
  const totalFteYr = PROCESSES.reduce((s, p) => s + (p.process.fte_saving_annual  ?? 0), 0)
  const totalBuild = PROCESSES.reduce((s, p) => s + (p.process.build_cost_gbp ?? 0), 0)
  console.log(`\n  Portfolio summary (10 journeys · SGH only):`)
  console.log(`    FTE saving / month : ${totalFteMo.toFixed(1)} FTE`)
  console.log(`    FTE saving / year  : ${totalFteYr.toFixed(0)} FTE`)
  console.log(`    Total build cost   : £${(totalBuild/1000).toFixed(0)}k`)
  console.log(`    BPMN files at      : frontend/public/bpmn/as-is/`)
  console.log('═══════════════════════════════════════════════════════\n')
}

seed()
