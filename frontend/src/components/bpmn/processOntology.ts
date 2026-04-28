/**
 * processOntology.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Canonical process ontology for the Zero-Ops platform.
 *
 * Aligned with:
 *   • OMG BPMN 2.0 — element taxonomy
 *   • APQC Process Classification Framework v7 — L0/L1 domain hierarchy
 *   • BIAN v12 (Banking Industry Architecture Network) — service domains
 *   • Camunda 8 / Zeebe extension namespace — executable properties
 *
 * Hierarchy:
 *   L0  Value Chain      (e.g. "Retail Banking Operations")
 *   L1  Process Domain   (e.g. "Customer Data Management")   ← APQC category
 *   L2  Process          (e.g. "Change of Address" P001)     ← single canonical instance
 *   L3  Sub-Process      (e.g. "Identity Verification" SP003)← reusable call activity
 *   L4  Activity / Step  (e.g. "Verify NRIC document" S06)   ← task in the flow
 *   L5  Flow / Gateway   (sequence flows, routing)
 *
 * IMPORTANT — the "build once, scale" principle:
 *   There is ONE CanonicalProcess per business process (one P001, not P001_SGH + P001_HK).
 *   Market/channel variations are expressed as parametric filters on each step,
 *   not as separate process definitions.
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ── L0: Value Chain ──────────────────────────────────────────────────────────
export type ValueChain =
  | 'Retail_Banking_Operations'
  | 'Business_Banking_Operations'
  | 'Wealth_Operations'
  | 'Risk_And_Compliance'
  | 'Corporate_Functions'

// ── L1: Process Domain (APQC PCF-aligned, banking-specific) ─────────────────
export type ProcessDomain =
  | 'Customer_Data'         // CIF updates, profile, identification
  | 'Account_Management'    // opening, closing, dormancy, restrictions
  | 'Product_Management'    // deposits, loans, insurance
  | 'Payments'              // standing orders, direct debits, FX
  | 'Card_Services'         // block/unblock, PIN, replacement
  | 'KYC_Compliance'        // KYC refresh, AML, sanctions
  | 'Business_SME'          // corporate/SME-specific journeys

// ── BIAN v12 Service Domains (banking semantic layer) ────────────────────────
export type BianServiceDomain =
  | 'Customer_Management'
  | 'Party_Reference_Data_Management'
  | 'Identity_Verification'
  | 'KYC_Compliance_Monitoring'
  | 'AML_Analysis'
  | 'Card_Transaction_Switch'
  | 'Payment_Order'
  | 'Deposit_Account_Administration'
  | 'Regulatory_Reporting'
  | 'Correspondence'
  | 'Document_Management'

// ── L4: BPMN 2.0 Element Types (complete taxonomy per OMG spec) ─────────────
export type BpmnElementType =
  // ── Events ──────────────────────────────────────────────────────────────
  | 'startEvent'
  | 'endEvent'
  | 'intermediateCatchEvent'
  | 'intermediateThrowEvent'
  | 'boundaryEvent'
  // ── Tasks (leaf activities — no children) ───────────────────────────────
  | 'userTask'           // human performs this in a system UI (lane = ops/GSC)
  | 'serviceTask'        // system-to-system; automated API / connector call
  | 'businessRuleTask'   // evaluates a DMN decision table
  | 'manualTask'         // human, zero system involvement (paper, phone)
  | 'sendTask'           // outbound message (email, SMS, event emit)
  | 'receiveTask'        // waits for inbound message or event
  | 'scriptTask'         // in-process transformation / computation
  | 'task'               // unspecified / legacy plain task
  // ── Compound activities ─────────────────────────────────────────────────
  | 'subProcess'         // embedded sub-process (children inline)
  | 'callActivity'       // references a reusable process / sub-process
  // ── Gateways ────────────────────────────────────────────────────────────
  | 'exclusiveGateway'   // XOR — exactly one outgoing path
  | 'inclusiveGateway'   // OR  — one or more outgoing paths
  | 'parallelGateway'    // AND — all outgoing paths triggered
  | 'eventBasedGateway'  // waits for first matching event
  // ── Catch-all ───────────────────────────────────────────────────────────
  | 'unknown'

// ── L4 sub-classification: Automation Level ───────────────────────────────
export type AutomationLevel =
  | 'stp'             // Straight-through — zero human touch
  | 'agent_assisted'  // AI/bot surfaces recommendation; human confirms
  | 'hybrid'          // mix of automated sub-steps and human review
  | 'manual'          // 100% human, no system automation
  | 'conditional'     // runtime decision — market / channel dependent

// ── Who performs the activity ────────────────────────────────────────────────
export type Performer =
  | 'GSC_Global'    // Global Service Centre — shared ops (JOC)
  | 'GSC_Local'     // Local market ops team
  | 'Market_Ops'    // Market operations / regulatory oversight
  | 'IT_System'     // Fully automated, IT-owned service task
  | 'Customer'      // Self-service by the end customer
  | 'Branch_Staff'  // In-branch human execution
  | 'Compliance'    // Compliance / risk team

// ── Deviation classification vs global standard ──────────────────────────────
export type DeviationType =
  | 'global_standard'   // identical globally — no deviation
  | 'system_variant'    // same logic, different backend connector (OBS vs RPS vs HUB)
  | 'justified_market'  // regulation or policy confirmed by Market Ops
  | 'unjustified'       // no rationale — optimisation candidate, FTE cost quantified
  | 'pending_review'    // flagged, awaiting Market Ops sign-off

// ── IT Asset Binding ─────────────────────────────────────────────────────────
// A single asset may be bound differently per market (e.g. OBS in HK, RPS in UK)
export interface ItAssetBinding {
  assetId:            string                    // "ASSET-007"
  assetName:          string                    // "Address Postal Validation API"
  assetType:          'api' | 'agent' | 'connector' | 'sub_process' | 'dmn_rule' | 'rpa'
  isMarketSpecific:   boolean
  marketBindings?:    Record<string, string>    // { HK: 'HKPost-API', UK: 'RoyalMail-API' }
  coverageConfidence?: number                  // 0–100 from AI assessment
  buildStatus?:        'built' | 'planned' | 'not_needed'
}

// ── L4: Canonical Process Step (single definition, never market-duplicated) ──
export interface CanonicalStep {
  // Identity
  stepId:           string          // "S06" — stable, globally unique
  processId:        string          // "P001" — always the canonical process
  bpmnElementId:    string          // raw id from BPMN XML (may differ per market file)
  bpmnElementType:  BpmnElementType
  name:             string

  // Narrative
  documentation?:   string
  wasBefore?:       string          // manual as-is description (GSC input)
  nowAfter?:        string          // to-be automated description

  // Flow topology
  sequence:         number          // ordinal in happy path
  laneRef?:         string          // raw swimlane name from BPMN
  incoming:         string[]        // flow IDs
  outgoing:         string[]        // flow IDs

  // Parametric scope — determines whether this step runs at runtime
  isMandatory:      boolean         // false = conditional on filter below
  marketFilter?:    string[]        // undefined = all markets; ["HK","UK"] = only these
  channelFilter?:   string[]        // undefined = all channels; ["Branch"] = branch only

  // Performer & automation
  performedBy:      Performer
  automationLevel:  AutomationLevel

  // Sub-process ref (if this step delegates to a reusable sub-process)
  subProcessRef?:   string          // "SP002"  (CanonicalSubProcess.subProcessId)
  isCallActivity:   boolean

  // IT asset bindings
  itAssetBindings:  ItAssetBinding[]
  screenId?:        string          // "OBS-TXN-042" — screen catalogue ref (GSC input)
  systemsUsed?:     string[]        // ["T24","OBS","DocVerifyAgent"]

  // Operational intelligence (from annotation wizard / GSC input)
  avgDurationMin?:  number
  errorRatePct?:    number
  volumeByMarket?:  Record<string, number>  // cases/month per market

  // Deviation governance
  deviationType:    DeviationType
  deviationRationale?:    string
  deviationApprovedBy?:   string
  requiresRationale:      boolean   // true = Market Ops must classify this step

  // Simulation outputs (populated by what-if engine)
  simulatedDurationMin?:  number
  simulatedAutomation?:   AutomationLevel
  fteSaveMin?:            number    // minutes saved vs manual per case
}

// ── L3: Canonical Sub-Process (reusable cross-journey module) ────────────────
export interface CanonicalSubProcess {
  subProcessId:       string        // "SP002"
  name:               string        // "Address Postal Validation"
  description:        string
  domain:             ProcessDomain
  calledByProcesses:  string[]      // processIds that invoke this via CallActivity
  calledBySteps:      string[]      // stepIds of the calling CallActivity steps
  itAssetBindings:    ItAssetBinding[]
  marketAgnostic:     boolean       // true = same connector works in all markets
  buildStatus:        'built' | 'planned' | 'not_built'
  builtInMarket?:     string        // first market where this was implemented
  conformanceByMarket?: Record<string, number>  // % conformance per market
}

// ── L2: Canonical Process (single global definition) ─────────────────────────
export interface CanonicalProcess {
  processId:          string        // "P001" — stable, never per-market
  bpmnDefinitionId:   string        // xmlns id from the BPMN file
  name:               string        // "Change of Address"
  journeyId:          string        // "J001" — JourneyMatrix link
  domain:             ProcessDomain
  valueChain:         ValueChain
  bianServiceDomain?: BianServiceDomain
  owner:              string        // Ops Transformation team / person
  version:            string        // semantic version of canonical definition
  markets:            string[]      // markets in scope
  steps:              CanonicalStep[]
  subProcessRefs:     string[]      // subProcessIds called by this process
  // Market variant summary (computed)
  conformanceByMarket?: Record<string, number>  // % steps that are global_standard
}

// ── Process Diff (any two markets of the same canonical process) ─────────────
export interface StepDiff {
  stepId:         string
  stepName:       string
  status:         'identical' | 'system_variant' | 'justified' | 'unjustified' | 'added' | 'removed' | 'pending'
  baseValue?:     Partial<CanonicalStep>
  compareValue?:  Partial<CanonicalStep>
  fteCostDiff?:   number          // extra FTE/month cost of the difference
  rationaleRequired: boolean
}

export interface ProcessMarketDiff {
  processId:              string
  processName:            string
  baseMarket:             string    // "SGH" — origin / global standard
  compareMarket:          string    // "HK"
  stepDiffs:              StepDiff[]
  conformanceScore:       number    // % identical + system_variant + justified
  unjustifiedCount:       number
  pendingRationaleCount:  number
  estimatedFteSaving:     number    // FTE/month if divergences resolved
  totalStepsBase:         number
  totalStepsCompare:      number
}

// ── Screen Catalogue (GSC and Market Ops inputs) ─────────────────────────────
export interface ScreenCatalogueEntry {
  screenId:     string      // "OBS-TXN-042"
  screenName:   string      // "Address Update — OBS Transaction"
  system:       string      // "OBS" | "T24" | "RPS" | "HUB" | "Finacle"
  market:       string      // which market this screen belongs to
  stepIds?:     string[]    // steps that use this screen
}

// ── IT Asset Catalogue ───────────────────────────────────────────────────────
export interface ItAsset {
  assetId:      string
  assetName:    string
  assetType:    ItAssetBinding['assetType']
  description:  string
  system:       string
  scope:        'global' | 'market_specific'
  markets:      Record<string, 'built' | 'planned' | 'not_needed'>
  subProcessId?: string    // which SP this asset implements
  readinessScore?: number  // 0-100 from AI assessment
}

// ─────────────────────────────────────────────────────────────────────────────
// INFERENCE UTILITIES
// Used by the parser to infer ontology fields from raw BPMN data
// ─────────────────────────────────────────────────────────────────────────────

/** Infer AutomationLevel from BPMN element type (default inference, overridable by ct:property) */
export function inferAutomationLevel(type: BpmnElementType): AutomationLevel {
  switch (type) {
    case 'serviceTask':      return 'stp'
    case 'businessRuleTask': return 'stp'        // DMN is system-executed
    case 'scriptTask':       return 'stp'
    case 'sendTask':         return 'stp'
    case 'receiveTask':      return 'conditional'
    case 'userTask':         return 'agent_assisted'
    case 'manualTask':       return 'manual'
    case 'callActivity':     return 'conditional' // depends on the called process
    case 'subProcess':       return 'conditional'
    default:                 return 'manual'
  }
}

/** Infer Performer from lane name (case-insensitive pattern match) */
export function inferPerformer(laneName?: string): Performer {
  if (!laneName) return 'IT_System'
  const l = laneName.toLowerCase()
  if (l.includes('customer') || l.includes('client'))       return 'Customer'
  if (l.includes('branch'))                                  return 'Branch_Staff'
  if (l.includes('compliance') || l.includes('risk'))       return 'Compliance'
  if (l.includes('market ops') || l.includes('local ops'))  return 'Market_Ops'
  if (l.includes('gsc') || l.includes('ops') || l.includes('back office')) return 'GSC_Global'
  if (l.includes('it') || l.includes('system') || l.includes('platform')
    || l.includes('joc') || l.includes('backend') || l.includes('api'))  return 'IT_System'
  return 'GSC_Global'  // default for unmatched lanes
}

/** Infer DeviationType from ct:deviationType property string */
export function parseDeviationType(val?: string): DeviationType {
  switch (val) {
    case 'global_standard':   return 'global_standard'
    case 'system_variant':    return 'system_variant'
    case 'justified_market':  return 'justified_market'
    case 'unjustified':       return 'unjustified'
    default:                  return 'pending_review'
  }
}

/**
 * Map a BPMN element type string (with or without prefix) to our BpmnElementType.
 * Extended to cover the full OMG BPMN 2.0 + Camunda task types.
 */
export const BPMN_ELEMENT_TYPE_MAP: Record<string, BpmnElementType> = {
  startEvent:             'startEvent',
  endEvent:               'endEvent',
  intermediateCatchEvent: 'intermediateCatchEvent',
  intermediateThrowEvent: 'intermediateThrowEvent',
  boundaryEvent:          'boundaryEvent',
  userTask:               'userTask',
  serviceTask:            'serviceTask',
  businessRuleTask:       'businessRuleTask',
  manualTask:             'manualTask',
  sendTask:               'sendTask',
  receiveTask:            'receiveTask',
  scriptTask:             'scriptTask',
  task:                   'task',
  subProcess:             'subProcess',
  callActivity:           'callActivity',
  exclusiveGateway:       'exclusiveGateway',
  inclusiveGateway:       'inclusiveGateway',
  parallelGateway:        'parallelGateway',
  eventBasedGateway:      'eventBasedGateway',
}

/** True if this element type is a "work item" (not an event or gateway) */
export function isWorkItem(type: BpmnElementType): boolean {
  return [
    'userTask','serviceTask','businessRuleTask','manualTask',
    'sendTask','receiveTask','scriptTask','task',
    'subProcess','callActivity',
  ].includes(type)
}

/** True if this element type is a gateway */
export function isGateway(type: BpmnElementType): boolean {
  return [
    'exclusiveGateway','inclusiveGateway',
    'parallelGateway','eventBasedGateway',
  ].includes(type)
}

/** Build process conformance score from a list of steps */
export function computeConformanceScore(steps: CanonicalStep[]): number {
  const work = steps.filter(s => isWorkItem(s.bpmnElementType))
  if (!work.length) return 100
  const conformant = work.filter(s =>
    s.deviationType === 'global_standard' ||
    s.deviationType === 'system_variant'  ||
    s.deviationType === 'justified_market'
  ).length
  return Math.round((conformant / work.length) * 100)
}

/** Estimate FTE cost of unjustified divergences in a diff */
export function estimateDivergenceFteCost(diffs: StepDiff[]): number {
  return diffs
    .filter(d => d.status === 'unjustified')
    .reduce((sum, d) => sum + (d.fteCostDiff ?? 0), 0)
}
