// ── BPMN Process Data Model ───────────────────────────────────────────────────
// Zeebe/Camunda-aligned task types and process definitions
// Manual → Automated status + MVP phasing per task

import type { AutomationLevel, BpmnElementType, ProcessDomain } from './processOntology'
export type { AutomationLevel, BpmnElementType, ProcessDomain }

/**
 * TaskType — legacy alias for BpmnElementType.
 * Kept for backwards-compatibility with existing static process data.
 * New code should use BpmnElementType from processOntology directly.
 */
export type TaskType =
  | 'startEvent'
  | 'endEvent'
  | 'userTask'              // person icon — manual / human operation
  | 'serviceTask'           // gear icon  — automated API/service call
  | 'businessRuleTask'      // table icon — rule engine / DMN
  | 'manualTask'            // hand icon  — explicit offline manual step
  | 'sendTask'              // envelope out — message send
  | 'receiveTask'           // envelope in  — waiting for message
  | 'scriptTask'            // script icon  — inline script execution
  | 'subProcess'            // double-border box — reusable sub-process
  | 'callActivity'          // thick-border box  — external process call
  | 'exclusiveGateway'      // diamond XOR
  | 'parallelGateway'       // diamond +
  | 'inclusiveGateway'      // diamond O
  | 'eventBasedGateway'     // diamond with circle
  | 'intermediateCatchEvent'
  | 'intermediateThrowEvent'
  | 'boundaryEvent'

/**
 * AutomationStatus — legacy display-level progression type.
 * For richer ontology alignment use AutomationLevel from processOntology.
 */
export type AutomationStatus =
  | 'manual'            // still 100% manual — no change
  | 'semi-automated'    // was fully manual, now only exceptions route here
  | 'automated'         // fully automated by system / API
  | 'system'            // always was a system task (no human involvement)

export type Lane = 'customer' | 'ops' | 'joc' | 'backend'

export interface BpmnTask {
  id: string
  type: TaskType
  label: string
  sublabel?: string          // e.g. sub-process ID or system name
  lane: Lane
  cx: number                 // centre x in SVG
  cy: number                 // centre y in SVG
  w?: number                 // box width (default 130)
  h?: number                 // box height (default 52)
  mvp: 1 | 2 | 3 | 0        // 0 = always existed (event/gateway)
  status: AutomationStatus
  wasBefore?: string         // what ops did manually before
  nowAfter?: string          // what the automation does
  fteSaveMin?: number        // FTE minutes saved per transaction
  subProcessRef?: string     // SP001 etc.
  connectorRef?: string      // C009 etc.
  // ── Ontology alignment (optional enrichment) ──────────────────────────────
  canonicalStepId?: string   // maps to CanonicalStep.id in processOntology
  domainId?: ProcessDomain   // process domain classification
  automationLevel?: AutomationLevel  // richer automation classification
  marketFilter?: string[]    // markets where this step applies (empty = all)
  channelFilter?: string[]   // channels: Branch | Mobile | Online | IVR etc.
  systemsUsed?: string[]     // IT asset references (assetId list)
  screenId?: string          // screen catalogue reference
  deviationRationale?: string // if step is a market deviation, explain why
}

export interface BpmnFlow {
  id: string
  from: string
  to: string
  label?: string
  condition?: 'yes' | 'no' | 'exception'
}

export interface MvpSummary {
  mvp: number
  label: string
  completedDate?: string
  targetDate?: string
  status: 'live' | 'in-progress' | 'planned'
  features: string[]
  fteSavePerTransaction: number
  stpRate: number
}

export interface JourneyProcess {
  journeyId: string
  journeyName: string
  description: string
  swimlanes: { id: Lane; label: string }[]
  tasks: BpmnTask[]
  flows: BpmnFlow[]
  mvpSummary: MvpSummary[]
}

// ── LANE LAYOUT (SVG coordinate system) ──────────────────────────────────────
// SVG total: 1560 wide × 540 tall
// Header row: 40px
// Each lane: 125px tall
// Lane centre Y values:
export const LANE_CENTRES: Record<Lane, number> = {
  customer: 80,   // lane 0: 40-165
  ops:      205,  // lane 1: 165-290
  joc:      325,  // lane 2: 290-415
  backend:  450,  // lane 3: 415-540
}

// ── CHANGE OF ADDRESS ─────────────────────────────────────────────────────────
export const changeOfAddressProcess: JourneyProcess = {
  journeyId: 'J001',
  journeyName: 'Change of Address',
  description:
    'Customer requests address update via any channel (Mobile, Branch, Contact Centre, Internet Banking). ' +
    'The JOC platform orchestrates document verification, address validation, AML screening and core banking update. ' +
    'Before automation: 25 min/case (5 manual screens). After MVP2: <2 min/case, 85% straight-through.',

  swimlanes: [
    { id: 'customer', label: 'Customer / Channel' },
    { id: 'ops',      label: 'Ops Team (Exceptions only in MVP2+)' },
    { id: 'joc',      label: 'JOC Platform — Camunda Zeebe' },
    { id: 'backend',  label: 'Backend Systems & APIs' },
  ],

  tasks: [
    // ── Start ────────────────────────────────────────────────────────────────
    {
      id: 'start', type: 'startEvent', label: 'Customer Submits CoA Request',
      sublabel: 'Mobile · Branch · Contact Centre',
      lane: 'customer', cx: 70, cy: LANE_CENTRES.customer, mvp: 0, status: 'system',
    },

    // ── Customer lane ─────────────────────────────────────────────────────────
    {
      id: 'T1', type: 'userTask', label: 'Upload Proof of Address',
      sublabel: 'Utility bill · Bank letter · Gov ID',
      lane: 'customer', cx: 230, cy: LANE_CENTRES.customer, w: 140, h: 52, mvp: 1, status: 'manual',
      wasBefore: 'Customer visits branch with paper documents',
      nowAfter: 'Digital upload via mobile app or portal — no branch visit required for 80% of cases',
    },

    // ── JOC Lane — MVP 1 tasks ─────────────────────────────────────────────
    {
      id: 'T2', type: 'serviceTask', label: 'Auto-Create Zeebe Process Instance',
      sublabel: 'Zeebe REST / MQTT trigger',
      lane: 'joc', cx: 400, cy: LANE_CENTRES.joc, w: 138, h: 52, mvp: 1, status: 'automated',
      wasBefore: 'Ops manually opens ticket in 3 separate systems (CRM + SharePoint + T24 worklist) — 5 min',
      nowAfter: 'Channel events auto-trigger a Zeebe BPMN process instance in <1s. Zero manual logging.',
      fteSaveMin: 5,
      connectorRef: 'Zeebe Gateway',
    },

    {
      id: 'T3', type: 'subProcess', label: 'Document Verification  SP001',
      sublabel: 'AI-OCR + LLM Comparison Model',
      lane: 'joc', cx: 570, cy: LANE_CENTRES.joc, w: 148, h: 56, mvp: 1, status: 'automated',
      wasBefore: 'Ops agent opens uploaded PDF + T24 record side-by-side, manually reads and compares name, address, dates — 8 min/case. 3–5% error rate.',
      nowAfter: 'LLM model extracts fields from both documents and computes a match probability score (0–100%). Score ≥85% → auto-approve. Result in <3 seconds.',
      fteSaveMin: 8,
      subProcessRef: 'SP001',
      connectorRef: 'C009',
    },

    // ── Backend lane — Address Validation ────────────────────────────────────
    {
      id: 'T4', type: 'serviceTask', label: 'Address Format Validation',
      sublabel: 'SP002 · SingPost API',
      lane: 'backend', cx: 570, cy: LANE_CENTRES.backend, w: 138, h: 52, mvp: 1, status: 'automated',
      wasBefore: 'Ops agent manually checks address format, looks up postal code in separate portal — 3 min',
      nowAfter: 'Postal authority API validates & normalises address in real time. Invalid formats rejected before core banking write.',
      fteSaveMin: 3,
      subProcessRef: 'SP002',
      connectorRef: 'C003',
    },

    // ── Gateway 1 ─────────────────────────────────────────────────────────────
    {
      id: 'GW1', type: 'exclusiveGateway', label: 'Confidence ≥ 85%?',
      lane: 'joc', cx: 750, cy: LANE_CENTRES.joc, mvp: 0, status: 'system',
    },

    // ── Ops lane — Exception path (MVP2 reduces volume) ───────────────────────
    {
      id: 'T5', type: 'userTask', label: 'Manual Review (Exception)',
      sublabel: '<15% of cases in MVP2',
      lane: 'ops', cx: 900, cy: LANE_CENTRES.ops, w: 138, h: 52, mvp: 2, status: 'semi-automated',
      wasBefore: '100% of cases required manual ops review — 12 min/case average',
      nowAfter: 'Only cases with confidence score <85% or AML flag route to ops. Target <15% exception rate. Ops UI shows AI score + highlighted discrepancies.',
      fteSaveMin: 10.2,
    },

    // ── Backend lane — AML Screening ─────────────────────────────────────────
    {
      id: 'T6', type: 'serviceTask', label: 'AML Screening',
      sublabel: 'SP009 · NICE Actimize',
      lane: 'backend', cx: 900, cy: LANE_CENTRES.backend, w: 138, h: 52, mvp: 2, status: 'automated',
      wasBefore: 'Ops agent logs into Actimize portal, manually submits customer data, waits for result — 5 min',
      nowAfter: 'Actimize API called automatically by Zeebe service task. Result returned in <2s. Flags auto-create cases in CRM.',
      fteSaveMin: 5,
      subProcessRef: 'SP009',
      connectorRef: 'C014',
    },

    // ── Gateway 2 ─────────────────────────────────────────────────────────────
    {
      id: 'GW2', type: 'exclusiveGateway', label: 'AML Clear?',
      lane: 'joc', cx: 1060, cy: LANE_CENTRES.joc, mvp: 0, status: 'system',
    },

    // ── Backend lane — Core Banking Update ───────────────────────────────────
    {
      id: 'T7', type: 'serviceTask', label: 'Update Core Banking (T24)',
      sublabel: 'C015 · T24 REST API',
      lane: 'backend', cx: 1230, cy: LANE_CENTRES.backend, w: 148, h: 52, mvp: 2, status: 'automated',
      wasBefore: 'Ops opens T24, navigates 5 screens (Customer Record → Address tab → Edit → Verify → Submit), types new address — 12 min. Risk of typos.',
      nowAfter: 'T24 REST API called directly by Zeebe. Address updated in <1s. Zero manual data entry. No typo risk.',
      fteSaveMin: 12,
      connectorRef: 'C015',
    },

    // ── JOC lane — Notification ────────────────────────────────────────────
    {
      id: 'T8', type: 'serviceTask', label: 'Send Confirmation Notification',
      sublabel: 'SP005 · Twilio SMS + Email',
      lane: 'joc', cx: 1230, cy: LANE_CENTRES.joc, w: 148, h: 52, mvp: 1, status: 'automated',
      wasBefore: 'Ops manually drafts email from template, sends confirmation letter — 3 min. Letter post adds 3–5 day delay.',
      nowAfter: 'Twilio API sends SMS + email immediately on completion. Confirmation in <10s. Letter suppressed.',
      fteSaveMin: 3,
      subProcessRef: 'SP005',
      connectorRef: 'C010',
    },

    // ── JOC lane — Audit ──────────────────────────────────────────────────────
    {
      id: 'T9', type: 'serviceTask', label: 'Audit Trail Write',
      sublabel: 'SP008 · Compliance Log',
      lane: 'joc', cx: 1390, cy: LANE_CENTRES.joc, w: 138, h: 52, mvp: 1, status: 'system',
      wasBefore: 'No consistent audit trail — compliance gap identified in 2024 audit.',
      nowAfter: 'Every process step and decision written to immutable compliance log automatically.',
      fteSaveMin: 2,
      subProcessRef: 'SP008',
      connectorRef: 'C013',
    },

    // ── End ───────────────────────────────────────────────────────────────────
    {
      id: 'end', type: 'endEvent', label: 'Address Updated · Customer Notified',
      lane: 'customer', cx: 1490, cy: LANE_CENTRES.customer, mvp: 0, status: 'system',
    },
  ],

  flows: [
    { id: 'f01', from: 'start', to: 'T1' },
    { id: 'f02', from: 'T1',    to: 'T2' },
    { id: 'f03', from: 'T2',    to: 'T3' },
    { id: 'f04', from: 'T3',    to: 'T4', label: 'calls' },
    { id: 'f05', from: 'T4',    to: 'GW1', label: 'score + valid' },
    { id: 'f06', from: 'GW1',   to: 'T5', label: '< 85%', condition: 'exception' },
    { id: 'f07', from: 'GW1',   to: 'T6', label: '≥ 85%', condition: 'yes' },
    { id: 'f08', from: 'T5',    to: 'T6', label: 'reviewed' },
    { id: 'f09', from: 'T6',    to: 'GW2' },
    { id: 'f10', from: 'GW2',   to: 'T7', label: 'Clear', condition: 'yes' },
    { id: 'f11', from: 'T7',    to: 'T8', label: 'updated' },
    { id: 'f12', from: 'T8',    to: 'T9' },
    { id: 'f13', from: 'T9',    to: 'end' },
  ],

  mvpSummary: [
    {
      mvp: 1,
      label: 'MVP 1 — Digital Foundation',
      completedDate: 'Nov 2025',
      status: 'live',
      features: [
        'Digital document upload (replaces paper branch visit)',
        'Auto-create Zeebe process instance on channel submission',
        'AI-OCR + LLM document comparison (SP001) — 8-min manual check eliminated',
        'Address format validation via postal API (SP002)',
        'Automated confirmation notification via Twilio (SP005)',
        'Immutable audit trail write (SP008)',
      ],
      fteSavePerTransaction: 19,
      stpRate: 0,
    },
    {
      mvp: 2,
      label: 'MVP 2 — Straight-Through Processing',
      targetDate: 'Mar 2026',
      status: 'in-progress',
      features: [
        'Confidence gateway: ≥85% score → fully automated (no ops touch)',
        'AML Screening via Actimize API (SP009) — 5-min portal check eliminated',
        'T24 core banking auto-update via REST API — 12-min 5-screen entry eliminated',
        'Exception ops UI with AI score highlights (only <15% of cases)',
      ],
      fteSavePerTransaction: 36,
      stpRate: 85,
    },
    {
      mvp: 3,
      label: 'MVP 3 — Full STP + Market Scale',
      targetDate: 'May 2026',
      status: 'planned',
      features: [
        'Real-time Zeebe metrics dashboard (process execution time, throughput)',
        'Cross-market connector reuse: HK HKID registry, MYH MyKad registry',
        'Process variant management — single BPMN def, market-specific connectors',
        'Predictive exception routing using historical ML model',
      ],
      fteSavePerTransaction: 36,
      stpRate: 95,
    },
  ],
}

// ── Registry of all journey processes ─────────────────────────────────────────
// Other journeys get a stub — detailed BPMN only for seeded ones
export const JOURNEY_PROCESSES: Record<string, JourneyProcess> = {
  J001: changeOfAddressProcess,
}

// ═══════════════════════════════════════════════════════════════════════════════
// AS-IS PROCESS — Change of Address (pre-automation, fully manual)
// Reflects the bank ops reality before Zeebe/AI automation
// All tasks: manual, no MVP phasing
// ═══════════════════════════════════════════════════════════════════════════════
export const changeOfAddressAsIs: JourneyProcess = {
  journeyId:   'J001-AS-IS',
  journeyName: 'Change of Address — As-Is (Pre-Automation)',
  description: 'The legacy manual process: customer contacts bank via call/branch, ops agent manually handles each step across disparate systems. Average handle time: 47–65 min/case.',
  swimlanes: [
    { id: 'customer', label: 'Customer / Channel' },
    { id: 'ops',      label: 'Ops Agent (Manual)' },
    { id: 'joc',      label: 'Compliance / Actimize' },
    { id: 'backend',  label: 'Core Banking (T24 — manual entry)' },
  ],
  tasks: [
    {
      id: 'as_start', type: 'startEvent',
      label: 'Customer Request Received', sublabel: 'Call / Branch / Post',
      lane: 'customer', cx: 70, cy: 80, mvp: 0, status: 'manual',
    },
    {
      id: 'as_T1', type: 'userTask',
      label: 'Log Request in Call Handling System',
      sublabel: 'Avaya CRM — manual screen pop',
      lane: 'ops', cx: 230, cy: 205, mvp: 0, status: 'manual',
      wasBefore: 'Agent opens Avaya, searches customer record manually, types free-text note. No structured field — relies on agent memory.',
      nowAfter: 'Zeebe process instance auto-created on channel event; structured form pre-populated from core banking.',
      fteSaveMin: 6,
    },
    {
      id: 'as_T2', type: 'userTask',
      label: 'Request & Physically Verify ID Documents',
      sublabel: 'Branch visit or fax/email scan',
      lane: 'ops', cx: 430, cy: 205, mvp: 0, status: 'manual',
      wasBefore: 'Ask customer to bring/post physical ID. Agent visually inspects, no machine check. Documents filed in local folder.',
      nowAfter: 'Customer uploads document via digital channel. AI-OCR (SP001) reads + validates in seconds. 98% straight-through.',
      fteSaveMin: 14,
    },
    {
      id: 'as_T3', type: 'userTask',
      label: 'Validate Address Format Manually',
      sublabel: 'Royal Mail PAF lookup — paper checklist',
      lane: 'ops', cx: 630, cy: 205, mvp: 0, status: 'manual',
      wasBefore: 'Agent types address into Royal Mail PAF website in separate browser tab, cross-checks manually. No API integration.',
      nowAfter: 'SP002 Address Format Validator calls Royal Mail API — sub-second check, country-specific format rules for 7 markets.',
      fteSaveMin: 4,
    },
    {
      id: 'as_GW1', type: 'exclusiveGateway',
      label: 'Documents Valid + Address OK?',
      lane: 'ops', cx: 820, cy: 205, mvp: 0, status: 'manual',
    },
    {
      id: 'as_T4', type: 'userTask',
      label: 'Phone / Write Back to Customer to Resubmit',
      sublabel: 'Manual call or letter — 3–7 day wait',
      lane: 'customer', cx: 960, cy: 80, mvp: 0, status: 'manual',
      wasBefore: 'Agent phones customer back or sends letter. Average 3.2 callbacks before successful submission. Case sits open in queue.',
      nowAfter: 'Automated exception notification sent via preferred channel (SMS/app/email) with a deep link to re-upload. Resolved same session.',
      fteSaveMin: 18,
    },
    {
      id: 'as_T5', type: 'userTask',
      label: 'Log into Actimize — Run Manual AML Screening',
      sublabel: 'Separate system, manual input',
      lane: 'joc', cx: 960, cy: 325, mvp: 0, status: 'manual',
      wasBefore: 'Agent logs into Actimize separately, re-types customer details. Screens for PEP/sanctions. Manual judgement call on result.',
      nowAfter: 'SP009 AML Screening Service calls Actimize API automatically within the Zeebe flow. Results structured + stored.',
      fteSaveMin: 10,
    },
    {
      id: 'as_GW2', type: 'exclusiveGateway',
      label: 'AML Screening Clear?',
      lane: 'joc', cx: 1100, cy: 325, mvp: 0, status: 'manual',
    },
    {
      id: 'as_T6', type: 'userTask',
      label: 'Escalate to Compliance Queue (Manual)',
      sublabel: 'Spreadsheet tracker + email chain',
      lane: 'joc', cx: 1240, cy: 325, mvp: 0, status: 'manual',
      wasBefore: 'Agent emails compliance team, adds to spreadsheet tracker. Average 4.5 days resolution. No audit trail in core system.',
      nowAfter: 'Zeebe timer + escalation boundary event: auto-assigns to compliance user task with SLA counter. Full audit trail.',
    },
    {
      id: 'as_T7', type: 'userTask',
      label: 'Manually Update Address in T24 (Field-by-Field)',
      sublabel: 'T24 browser client — 23 fields',
      lane: 'backend', cx: 960, cy: 450, mvp: 0, status: 'manual',
      wasBefore: 'Agent opens T24 in another window, navigates 4 screens, types each address field. Prone to typos. No confirmation workflow.',
      nowAfter: 'Service task calls T24 REST API — structured payload from validated form. Atomic. Auto-rollback on error.',
      fteSaveMin: 12,
    },
    {
      id: 'as_T8', type: 'userTask',
      label: 'Print & Post Confirmation Letter (Batch Overnight)',
      sublabel: 'Batch print queue — 24–48h delay',
      lane: 'ops', cx: 1240, cy: 205, mvp: 0, status: 'manual',
      wasBefore: 'Agent queues letter in batch print system. Posted next day. Customer has no digital confirmation. Can\'t track delivery.',
      nowAfter: 'SP005 sends instant digital confirmation (app push + email) with address summary. Physical letter optional for certain markets.',
      fteSaveMin: 4,
    },
    {
      id: 'as_T9', type: 'userTask',
      label: 'Update Audit Spreadsheet + File Documents',
      sublabel: 'SharePoint folder + Excel log',
      lane: 'ops', cx: 1390, cy: 205, mvp: 0, status: 'manual',
      wasBefore: 'Agent copies details to shared Excel spreadsheet, attaches scanned docs to SharePoint folder. No searchable audit trail.',
      nowAfter: 'SP008 Audit Trail Service writes structured record to immutable event store. Queryable in real time. FCA/MAS compliant.',
      fteSaveMin: 5,
    },
    {
      id: 'as_end', type: 'endEvent',
      label: 'Case Closed',
      sublabel: 'Avg 47–65 min',
      lane: 'customer', cx: 1490, cy: 80, mvp: 0, status: 'manual',
    },
  ],
  flows: [
    { id: 'af01', from: 'as_start', to: 'as_T1'  },
    { id: 'af02', from: 'as_T1',   to: 'as_T2'  },
    { id: 'af03', from: 'as_T2',   to: 'as_T3'  },
    { id: 'af04', from: 'as_T3',   to: 'as_GW1' },
    { id: 'af05', from: 'as_GW1',  to: 'as_T4',  label: 'invalid', condition: 'exception' },
    { id: 'af06', from: 'as_GW1',  to: 'as_T5',  label: 'valid' },
    { id: 'af07', from: 'as_T4',   to: 'as_end', label: 'abandoned / retry later' },
    { id: 'af08', from: 'as_T5',   to: 'as_GW2' },
    { id: 'af09', from: 'as_GW2',  to: 'as_T6',  label: 'flagged', condition: 'exception' },
    { id: 'af10', from: 'as_GW2',  to: 'as_T7',  label: 'clear' },
    { id: 'af11', from: 'as_T7',   to: 'as_T8'  },
    { id: 'af12', from: 'as_T8',   to: 'as_T9'  },
    { id: 'af13', from: 'as_T9',   to: 'as_end' },
  ],
  mvpSummary: [], // as-is has no MVP phasing — it's the baseline
}

// ── Paired journey data (as-is + to-be together) ──────────────────────────────
export interface JourneyPairData {
  asIs: JourneyProcess
  toBe: JourneyProcess
}

export const JOURNEY_PAIR_DATA: Record<string, JourneyPairData> = {
  J001: { asIs: changeOfAddressAsIs, toBe: changeOfAddressProcess },
}
