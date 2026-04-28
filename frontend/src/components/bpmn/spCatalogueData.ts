// spCatalogueData.ts
// ─────────────────────────────────────────────────────────────────────────────
// Design-time BPMN definitions for each reusable sub-process in the catalogue.
// Used to render the interactive swimlane visualisation in SubProcessModal.
//
// SVG coordinate system:
//   Total canvas:  720 wide × 260 tall
//   Left label column: 80px
//   Flow area: 640px wide  (x: 80 → 720)
//   Lanes: 3 lanes × 80px each, starting y=30 after 30px header
//   Lane Y centres: Caller=70, SP=150, External=230

export type NodeType = 'start' | 'end' | 'task' | 'gateway'

export interface SpNode {
  id:       string
  type:     NodeType
  label:    string
  sublabel?: string
  lane:     'caller' | 'sp' | 'external'
  x:        number
  y:        number
}

export interface SpFlow {
  from: string
  to:   string
  label?: string
  exception?: boolean   // dashed line
}

export interface SpDefinition {
  id:          string
  name:        string
  category:    string
  description: string
  technology:  string
  connector:   string | null
  sla:         string
  inputs:      string[]
  outputs:     string[]
  lanes: {
    caller:   string
    sp:       string
    external: string
  }
  nodes:  SpNode[]
  flows:  SpFlow[]
}

// ── Lane Y centres ────────────────────────────────────────────────────────────
const Y = { caller: 75, sp: 155, external: 230 }

// ── Factory helpers ───────────────────────────────────────────────────────────
function s(id: string, x: number, lane: SpNode['lane'] = 'caller'): SpNode {
  return { id, type: 'start', label: 'Start', lane, x, y: Y[lane] }
}
function e(id: string, x: number, lane: SpNode['lane'] = 'caller'): SpNode {
  return { id, type: 'end', label: 'End', lane, x, y: Y[lane] }
}
function t(id: string, label: string, lane: SpNode['lane'], x: number, sublabel?: string): SpNode {
  return { id, type: 'task', label, sublabel, lane, x, y: Y[lane] }
}
function gw(id: string, label: string, lane: SpNode['lane'], x: number): SpNode {
  return { id, type: 'gateway', label, lane, x, y: Y[lane] }
}
function f(from: string, to: string, label?: string, exception?: boolean): SpFlow {
  return { from, to, label, exception }
}

// ═════════════════════════════════════════════════════════════════════════════
export const SP_CATALOGUE: Record<string, SpDefinition> = {

  SP001: {
    id: 'SP001', name: 'Document Verification', category: 'Compliance',
    description: 'AI-OCR reads the uploaded document, extracts fields and computes a tamper/authenticity probability score. Replaces the manual visual review step across 14 journeys.',
    technology: 'Internal AI-OCR model (CNN + NLP pipeline)',
    connector: 'C009 — AI-OCR Doc Compare',
    sla: '< 2 s (AI path)  ·  < 4 hr (manual exception)',
    inputs:  ['documentBase64', 'documentType (passport|nric|fin)', 'customerId'],
    outputs: ['verificationStatus (PASS|FAIL|MANUAL)', 'confidenceScore 0–100', 'extractedFields {}'],
    lanes: { caller: 'Calling Journey', sp: 'SP001 — Doc Verify Engine', external: 'AI-OCR Service' },
    nodes: [
      s('n0', 100),
      t('n1', 'Receive Doc', 'caller', 195),
      t('n2', 'Extract & OCR', 'external', 295, 'AI-OCR pipeline'),
      t('n3', 'Score Authenticity', 'sp', 395, 'Confidence ≥ 80?'),
      gw('n4', 'Score OK?', 'sp', 495),
      t('n5', 'Manual Review', 'caller', 570, 'Exception path'),
      e('n6', 645, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'),
      f('n4','n5','< 80',true), f('n4','n6','≥ 80'),
      f('n5','n6'),
    ],
  },

  SP002: {
    id: 'SP002', name: 'Address Validation', category: 'Data Quality',
    description: 'Calls the market-specific postal authority geocode API to validate and standardise a raw address string. Returns ISO-formatted address + lat/long. Connector is market-specific.',
    technology: 'REST adapter → Postal Authority API (per-market)',
    connector: 'C003 — SingPost (SGH)  ·  Royal Mail (UK)  ·  HK Post (HK)',
    sla: '< 500 ms',
    inputs:  ['rawAddressText', 'countryCode (ISO 3166-1)'],
    outputs: ['validatedAddress (structured)', 'geocode {lat, lng}', 'confidence 0–100'],
    lanes: { caller: 'Calling Journey', sp: 'SP002 — Address Engine', external: 'Postal Authority API' },
    nodes: [
      s('n0', 100),
      t('n1', 'Parse Input', 'sp', 210, 'Normalise text'),
      t('n2', 'Call Postal API', 'external', 330, 'Market-specific'),
      gw('n3', 'Valid?', 'sp', 440),
      t('n4', 'Return Error', 'caller', 530, 'Invalid address'),
      t('n5', 'Return Geocode', 'caller', 530),
      e('n6', 640, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'),
      f('n3','n4','No',true), f('n3','n5','Yes'),
      f('n4','n6'), f('n5','n6'),
    ],
  },

  SP003: {
    id: 'SP003', name: 'Identity Lookup', category: 'Compliance',
    description: "Queries the national identity registry for the customer's ID number. Confirms name, DOB and photo match. Connector is market-specific (ICA Singapore, HK GovTech, etc.).",
    technology: 'REST adapter → National Registry API (per-market)',
    connector: 'C006 — ICA Singapore (SGH)  ·  C007 — HK GovTech (HK)',
    sla: '< 1 s',
    inputs:  ['idNumber', 'idType (nric|fin|passport|hkid)', 'name', 'dob'],
    outputs: ['matchStatus (MATCH|NO_MATCH|PARTIAL)', 'registryRecord {}', 'riskFlags []'],
    lanes: { caller: 'Calling Journey', sp: 'SP003 — Identity Engine', external: 'National Registry API' },
    nodes: [
      s('n0', 100),
      t('n1', 'Build Query', 'sp', 205, 'Map ID params'),
      t('n2', 'Call Registry', 'external', 320, 'Govt API'),
      t('n3', 'Score Match', 'sp', 435, 'Name + DOB + photo'),
      gw('n4', 'Match?', 'sp', 540),
      t('n5', 'Flag for EDD', 'external', 630, 'Compliance alert'),
      e('n6', 645, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'),
      f('n4','n5','No match',true), f('n5','n6'),
      f('n4','n6','Match'),
    ],
  },

  SP004: {
    id: 'SP004', name: 'Customer 360 Fetch', category: 'Data',
    description: 'Aggregates the full customer profile from core banking (T24/Finacle), CRM and risk systems in one call. Returns a unified 360° view. Core banking connector is market-specific.',
    technology: 'Orchestration layer: T24 API + Salesforce CRM + Risk DB',
    connector: 'C001 — T24 Customer API  ·  C002 — Finacle API (per market)',
    sla: '< 800 ms (parallel fetch)',
    inputs:  ['customerId (CIF)', 'scope ("full" | "summary" | "risk")'],
    outputs: ['customerProfile360 {personal, accounts, risk, KYC, CRM history}'],
    lanes: { caller: 'Calling Journey', sp: 'SP004 — 360 Aggregator', external: 'Core Banking + CRM' },
    nodes: [
      s('n0', 100),
      t('n1', 'Extract CIF', 'sp', 195),
      t('n2', 'Parallel Fetch', 'external', 310, 'T24 + CRM + Risk — async'),
      t('n3', 'Merge & Cache', 'sp', 435, '15 min TTL'),
      t('n4', 'Return Profile', 'caller', 555),
      e('n5', 645, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'), f('n4','n5'),
    ],
  },

  SP005: {
    id: 'SP005', name: 'Notification Dispatch', category: 'Communication',
    description: 'Resolves the right communication channel, populates the brand-compliant template and dispatches via Twilio (SMS/WhatsApp) or SendGrid (email) or push notification. Tracks delivery.',
    technology: 'Twilio SMS/WhatsApp  ·  SendGrid Email  ·  FCM Push',
    connector: 'C010 — Twilio / SendGrid Gateway (global)',
    sla: '< 200 ms dispatch  ·  90 s max delivery SLA',
    inputs:  ['customerId', 'templateId', 'variables {}', 'preferredChannel ("sms"|"email"|"push"|"auto")'],
    outputs: ['notificationId', 'deliveryStatus ("sent"|"delivered"|"failed")', 'channel used'],
    lanes: { caller: 'Calling Journey', sp: 'SP005 — Notify Engine', external: 'Twilio / SendGrid' },
    nodes: [
      s('n0', 100),
      t('n1', 'Resolve Template', 'sp', 200, 'i18n + branding'),
      t('n2', 'Personalise', 'sp', 310, 'Merge variables'),
      t('n3', 'Select Channel', 'sp', 415, 'Preference rules'),
      t('n4', 'Send via Gateway', 'external', 510, 'Twilio / SendGrid'),
      gw('n5', 'Delivered?', 'sp', 585),
      t('n6', 'Retry (×3)', 'external', 645, 'Backoff'),
      e('n7', 700, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'), f('n4','n5'),
      f('n5','n6','Failed',true), f('n6','n4'),
      f('n5','n7','Delivered'),
    ],
  },

  SP006: {
    id: 'SP006', name: 'Workflow Approval Routing', category: 'Governance',
    description: 'Applies configurable approval rules (amount threshold, risk tier, product type) to route the case to the correct approver queue. Eliminates manual email escalations.',
    technology: 'Camunda DMN decision table  ·  Zeebe user task',
    connector: null,
    sla: '< 100 ms routing  ·  SLA-monitored per tier (2 hr / 4 hr / 24 hr)',
    inputs:  ['caseId', 'requestType', 'amount', 'riskTier ("L"|"M"|"H")'],
    outputs: ['approvalStatus ("APPROVED"|"REJECTED"|"ESCALATED")', 'approverUserId', 'approvalTimestamp'],
    lanes: { caller: 'Calling Journey', sp: 'SP006 — Approval Router', external: 'Approver / DMN Engine' },
    nodes: [
      s('n0', 100),
      t('n1', 'Get Approval Rules', 'sp', 200, 'DMN lookup'),
      t('n2', 'Evaluate Tier', 'external', 310, 'DMN decision table'),
      t('n3', 'Route to Queue', 'sp', 420, 'Zeebe user task'),
      gw('n4', 'Decision?', 'sp', 520),
      t('n5', 'Escalate', 'sp', 600, 'SLA breach'),
      e('n6', 660, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'),
      f('n4','n5','Escalate',true), f('n4','n6','Approved/Rejected'),
      f('n5','n6'),
    ],
  },

  SP007: {
    id: 'SP007', name: 'Duplicate Check', category: 'Data Quality',
    description: 'Normalises the input entity and runs a fuzzy similarity check against the dedup index. Prevents duplicate customer records, beneficiaries and standing orders.',
    technology: 'Elasticsearch fuzzy match  ·  Levenshtein distance scoring',
    connector: null,
    sla: '< 300 ms',
    inputs:  ['entityType ("customer"|"beneficiary"|"contact")', 'entityData {}'],
    outputs: ['isDuplicate (bool)', 'matchedRecordId', 'similarityScore 0–100', 'matchedFields []'],
    lanes: { caller: 'Calling Journey', sp: 'SP007 — Dedup Engine', external: 'Elasticsearch Index' },
    nodes: [
      s('n0', 100),
      t('n1', 'Normalise Input', 'sp', 210, 'Lowercase + tokenise'),
      t('n2', 'Query Dedup Index', 'external', 330, 'ES fuzzy search'),
      t('n3', 'Score Similarity', 'sp', 450, 'Levenshtein'),
      gw('n4', 'Score ≥ 85?', 'sp', 555),
      t('n5', 'Flag Duplicate', 'caller', 640),
      e('n6', 650, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'),
      f('n4','n5','Yes: duplicate',true), f('n5','n6'),
      f('n4','n6','No: unique'),
    ],
  },

  SP008: {
    id: 'SP008', name: 'Audit Trail Write', category: 'Compliance',
    description: 'Validates the audit event schema, enriches with process context, and appends to the immutable compliance log. MAS/FCA-grade tamper-evident store. Mandatory for all regulated processes.',
    technology: 'Immutable append-only event store  ·  WORM-compliant storage',
    connector: 'C013 — Compliance Audit Log (internal, global)',
    sla: '< 100 ms  ·  async acknowledgement acceptable',
    inputs:  ['processId', 'eventType', 'actorId', 'eventData {}', 'correlationId'],
    outputs: ['auditEventId (UUID)', 'timestamp (ISO 8601)', 'sequenceNumber'],
    lanes: { caller: 'Calling Journey', sp: 'SP008 — Audit Engine', external: 'Immutable Audit Store' },
    nodes: [
      s('n0', 100),
      t('n1', 'Validate Schema', 'sp', 210, 'Event schema check'),
      t('n2', 'Enrich Context', 'sp', 330, 'Add trace + actor'),
      t('n3', 'Append to Log', 'external', 450, 'WORM store'),
      t('n4', 'Ack Receipt', 'sp', 560, 'Return event ID'),
      e('n5', 640, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'), f('n4','n5'),
    ],
  },

  SP009: {
    id: 'SP009', name: 'AML Screening', category: 'Compliance',
    description: 'Prepares the subject record and submits to NICE Actimize for AML, sanctions and PEP screening. Returns risk score and hit reasons. Supports both synchronous and batch modes.',
    technology: 'NICE Actimize WL+  ·  OFAC / EU / UN sanctions lists',
    connector: 'C014 — NICE Actimize AML (global)',
    sla: '< 30 s synchronous  ·  < 4 hr batch',
    inputs:  ['subjectName', 'dob', 'nationality', 'idNumber', 'transactionContext {}'],
    outputs: ['screeningId', 'status ("CLEAR"|"HIT"|"PENDING")', 'riskScore', 'hitReasons []'],
    lanes: { caller: 'Calling Journey', sp: 'SP009 — AML Engine', external: 'NICE Actimize' },
    nodes: [
      s('n0', 100),
      t('n1', 'Build Subject Record', 'sp', 200, 'Map to Actimize schema'),
      t('n2', 'Submit to Actimize', 'external', 320, 'WL+ screening'),
      t('n3', 'Poll / Await Result', 'sp', 440, 'Timeout: 30s'),
      gw('n4', 'HIT?', 'sp', 535),
      t('n5', 'Alert MLRO', 'external', 620, 'Compliance escalation'),
      e('n6', 660, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'),
      f('n4','n5','HIT',true), f('n5','n6'),
      f('n4','n6','Clear'),
    ],
  },

  SP011: {
    id: 'SP011', name: 'Digital Signature', category: 'Document',
    description: 'Creates an Adobe Sign envelope, sends to the signatory and waits for completion. Downloads the signed PDF and stores via SP012. Supports multi-party signing workflows.',
    technology: 'Adobe Sign API (eIDAS- and PDPA-compliant)',
    connector: 'Adobe Sign — global connector',
    sla: '< 500 ms initiation  ·  24 hr max customer action',
    inputs:  ['documentId', 'signatoryEmail', 'documentBase64', 'workflowType ("single"|"sequential")'],
    outputs: ['signedDocumentUrl', 'signatureTimestamp', 'envelopeId', 'signatoryAuditTrail'],
    lanes: { caller: 'Calling Journey', sp: 'SP011 — eSign Engine', external: 'Adobe Sign API' },
    nodes: [
      s('n0', 100),
      t('n1', 'Create Envelope', 'external', 205, 'Adobe Sign'),
      t('n2', 'Send to Signatory', 'sp', 320, 'Email invite'),
      t('n3', 'Await Signature', 'caller', 430, 'Customer action'),
      gw('n4', 'Signed?', 'sp', 530),
      t('n5', 'Handle Decline', 'sp', 615, 'Notify caller'),
      t('n6', 'Download Signed', 'external', 615, 'Retrieve PDF'),
      e('n7', 660, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'),
      f('n4','n5','Declined',true), f('n5','n7'),
      f('n4','n6','Signed'), f('n6','n7'),
    ],
  },

  SP012: {
    id: 'SP012', name: 'Document Storage', category: 'Document',
    description: 'Validates document metadata, creates a business-keyed index record (caseId, customerId, docType, expiry) and uploads the document to OpenText DMS with full audit trail.',
    technology: 'OpenText Content Manager  ·  SHA-256 integrity hash',
    connector: 'C012 — OpenText DMS (global)',
    sla: '< 1.5 s',
    inputs:  ['documentBase64', 'documentType', 'caseId', 'customerId', 'expiryDate (ISO)'],
    outputs: ['dmsDocumentId', 'storageUrl', 'integrityHash (SHA-256)', 'indexRecord {}'],
    lanes: { caller: 'Calling Journey', sp: 'SP012 — Doc Storage Engine', external: 'OpenText DMS' },
    nodes: [
      s('n0', 100),
      t('n1', 'Validate Metadata', 'sp', 210, 'Schema + required fields'),
      t('n2', 'Hash & Encrypt', 'sp', 330, 'SHA-256 + AES-256'),
      t('n3', 'Upload to OpenText', 'external', 450, 'DMS persist'),
      t('n4', 'Create Index Record', 'sp', 560, 'Business keys'),
      e('n5', 650, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'), f('n4','n5'),
    ],
  },

  SP015: {
    id: 'SP015', name: 'Case Creation', category: 'Ops',
    description: 'Maps the incoming request to the CRM case structure, assigns an SLA tier and priority queue, opens the case record, and links all related entities (customer, accounts, documents).',
    technology: 'Salesforce CRM API  ·  Zeebe call activity',
    connector: 'Salesforce Service Cloud (global)',
    sla: '< 500 ms',
    inputs:  ['journeyId', 'customerId', 'requestType', 'channel ("portal"|"branch"|"IVR")', 'requestDetails {}'],
    outputs: ['caseId (Salesforce)', 'caseRef (human-readable)', 'slaDeadline (ISO)', 'assignedQueue'],
    lanes: { caller: 'Calling Journey', sp: 'SP015 — Case Engine', external: 'Salesforce CRM' },
    nodes: [
      s('n0', 100),
      t('n1', 'Map to CRM Schema', 'sp', 210, 'Journey → case type'),
      t('n2', 'Assign SLA & Priority', 'sp', 330, 'Rules engine'),
      t('n3', 'Create Case in CRM', 'external', 450, 'SF API POST'),
      t('n4', 'Link Entities', 'sp', 560, 'Customer, docs, accts'),
      e('n5', 645, 'caller'),
    ],
    flows: [
      f('n0','n1'), f('n1','n2'), f('n2','n3'), f('n3','n4'), f('n4','n5'),
    ],
  },
}
