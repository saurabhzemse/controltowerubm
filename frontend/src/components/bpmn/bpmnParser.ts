// ── BPMN 2.0 XML Parser ───────────────────────────────────────────────────────
// Parses Camunda Modeler / Zeebe-compatible .bpmn files in-browser
// No external library — uses the native DOMParser
// Supports: userTask, serviceTask, manualTask, businessRuleTask, sendTask,
//           receiveTask, scriptTask, subProcess, callActivity, events, gateways,
//           lanes, zeebe:taskDefinition, zeebe:calledElement, bpmn:documentation,
//           camunda:property (ct:* custom enrichment namespace)

import type {
  BpmnElementType,
  AutomationLevel,
  Performer,
  DeviationType,
  ItAssetBinding,
} from './processOntology'
import {
  BPMN_ELEMENT_TYPE_MAP,
  inferAutomationLevel,
  inferPerformer,
  parseDeviationType,
  isWorkItem,
} from './processOntology'

// Re-export so existing consumers don't need to change imports
export type { BpmnElementType }

export interface ParsedTask {
  id: string
  type: BpmnElementType
  name: string
  documentation?: string
  lane?: string           // lane name from laneSet
  zeebeTaskType?: string  // zeebe:taskDefinition/@type
  zeebeCalledElement?: string // zeebe:calledElement/@processId
  zeebeFormKey?: string   // zeebe:formDefinition/@formKey
  candidateGroups?: string
  extensionProperties?: Record<string, string>  // zeebe:property + camunda:property key→value
  incoming: string[]
  outgoing: string[]
}

/**
 * EnrichedParsedTask — extends ParsedTask with ontology-aligned operational fields.
 * Populated by enrichParsedProcess() after initial XML parsing.
 * All ct:* custom properties override inferred defaults if present.
 */
export interface EnrichedParsedTask extends ParsedTask {
  // ── Ontology fields (inferred + overridable via ct:* properties) ──────────
  performedBy:       Performer
  automationLevel:   AutomationLevel
  deviationType:     DeviationType
  isMandatory:       boolean
  requiresRationale: boolean
  isWorkItem:        boolean

  // ── Parametric scope ──────────────────────────────────────────────────────
  marketFilter?:    string[]   // ct:marketFilter  e.g. "HK,UK" → ["HK","UK"]
  channelFilter?:   string[]   // ct:channelFilter e.g. "Branch,Mobile"

  // ── Sub-process / reuse references ───────────────────────────────────────
  subProcessRef?:   string     // ct:subProcessId or zeebeCalledElement
  isCallActivity:   boolean

  // ── IT asset bindings (parsed from ct:itAssetId + ct:itAssetMarketBinding) ─
  itAssetBindings:  ItAssetBinding[]
  screenId?:        string     // ct:screenId
  systemsUsed?:     string[]   // ct:systemsUsed (comma-separated in BPMN)

  // ── Operational intelligence (GSC annotation, may be empty until filled) ──
  avgDurationMin?:  number     // ct:avgDurationMin
  errorRatePct?:    number     // ct:errorRatePct
  volumeByMarket?:  Record<string, number>  // ct:volumeByMarket JSON

  // ── Deviation governance ─────────────────────────────────────────────────
  deviationRationale?:  string  // ct:deviationRationale
  deviationApprovedBy?: string  // ct:deviationApprovedBy

  // ── Simulation outputs (populated by what-if engine) ─────────────────────
  fteSaveMin?: number           // ct:fteSaveMin or computed
}

export interface ParsedFlow {
  id: string
  name?: string
  sourceRef: string
  targetRef: string
  conditionExpression?: string  // bpmn:conditionExpression text
}

export interface ParsedLane {
  id: string
  name: string
  flowNodeRefs: string[]   // task/event IDs assigned to this lane
}

export interface ParsedProcess {
  id: string
  name?: string
  isExecutable: boolean
  tasks: ParsedTask[]
  enrichedTasks?: EnrichedParsedTask[]  // populated by enrichParsedProcess()
  flows: ParsedFlow[]
  lanes: ParsedLane[]
  rawXml: string            // preserve original for round-trip export
  fileName: string
  parsedAt: string          // ISO timestamp
}

// ── Namespace helpers ─────────────────────────────────────────────────────────
// Supports both Zeebe (zeebe:) and Camunda Classic (camunda:) extension namespaces
// + namespace-unaware fallbacks for files without explicit xmlns declarations
const BPMN_NS    = 'http://www.omg.org/spec/BPMN/20100524/MODEL'
const ZEEBE_NS   = 'http://camunda.org/schema/zeebe/1.0'
const CAMUNDA_NS = 'http://camunda.org/schema/1.0/bpmn'  // classic Camunda 7 namespace
const CT_NS_PREFIX = 'ct:'   // our custom enrichment properties

function qs(root: Element | Document, localName: string): Element | null {
  // Try namespaced, then prefix-based fallback
  let el = root.getElementsByTagNameNS(BPMN_NS, localName)[0] ?? null
  if (!el) el = root.getElementsByTagName(`bpmn:${localName}`)[0] ?? null
  if (!el) el = root.getElementsByTagName(`bpmn2:${localName}`)[0] ?? null
  if (!el) el = root.getElementsByTagName(localName)[0] ?? null
  return el
}

function qsAll(root: Element | Document, localName: string): Element[] {
  let els = Array.from(root.getElementsByTagNameNS(BPMN_NS, localName))
  if (!els.length) els = Array.from(root.getElementsByTagName(`bpmn:${localName}`))
  if (!els.length) els = Array.from(root.getElementsByTagName(`bpmn2:${localName}`))
  if (!els.length) els = Array.from(root.getElementsByTagName(localName))
  return els
}

function zeebeEl(parent: Element, localName: string): Element | null {
  let el = parent.getElementsByTagNameNS(ZEEBE_NS, localName)[0] ?? null
  if (!el) el = parent.getElementsByTagName(`zeebe:${localName}`)[0] ?? null
  return el
}

function zeebeEls(parent: Element, localName: string): Element[] {
  let els = Array.from(parent.getElementsByTagNameNS(ZEEBE_NS, localName))
  if (!els.length) els = Array.from(parent.getElementsByTagName(`zeebe:${localName}`))
  return els
}

/** Get camunda:properties elements (Camunda 7 / classic namespace) */
function camundaEls(parent: Element, localName: string): Element[] {
  let els = Array.from(parent.getElementsByTagNameNS(CAMUNDA_NS, localName))
  if (!els.length) els = Array.from(parent.getElementsByTagName(`camunda:${localName}`))
  return els
}

// ── Task type classifier ──────────────────────────────────────────────────────
function classifyTagName(tagName: string): BpmnElementType {
  const local = tagName.replace(/^(bpmn:|bpmn2:)/, '')
  return BPMN_ELEMENT_TYPE_MAP[local] ?? 'unknown'
}

// ── Main parser ───────────────────────────────────────────────────────────────
export function parseBpmnXml(xmlString: string, fileName: string): ParsedProcess | { error: string } {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlString, 'application/xml')

  // Check parse error
  const parseErr = doc.querySelector('parsererror')
  if (parseErr) return { error: `XML parse error: ${parseErr.textContent?.slice(0, 200)}` }

  // Find the first process element
  const processEl = qs(doc, 'process')
  if (!processEl) return { error: 'No <bpmn:process> element found in file.' }

  const processId   = processEl.getAttribute('id') ?? 'unknown'
  const processName = processEl.getAttribute('name') ?? fileName.replace(/\.bpmn$/i, '')
  const isExecutable = processEl.getAttribute('isExecutable') === 'true'

  // ── Parse lanes ──────────────────────────────────────────────────────────
  const laneEls = qsAll(processEl, 'lane')
  const lanes: ParsedLane[] = laneEls.map(laneEl => {
    const refs = qsAll(laneEl, 'flowNodeRef').map(r => r.textContent?.trim() ?? '')
    return {
      id:   laneEl.getAttribute('id') ?? '',
      name: laneEl.getAttribute('name') ?? 'Unknown Lane',
      flowNodeRefs: refs.filter(Boolean),
    }
  })

  // Build a nodeId → lane name lookup
  const nodeToLane: Record<string, string> = {}
  lanes.forEach(l => l.flowNodeRefs.forEach(ref => { nodeToLane[ref] = l.name }))

  // ── Task element tag names to scan (full BPMN 2.0 taxonomy) ─────────────
  const ELEMENT_TAGS = [
    'startEvent', 'endEvent', 'intermediateCatchEvent', 'intermediateThrowEvent',
    'userTask', 'serviceTask', 'businessRuleTask', 'manualTask',
    'sendTask', 'receiveTask', 'scriptTask',
    'subProcess', 'callActivity',
    'exclusiveGateway', 'parallelGateway', 'inclusiveGateway', 'eventBasedGateway',
    'boundaryEvent', 'task',  // plain <task> is also valid
  ]

  const tasks: ParsedTask[] = []
  const seenIds = new Set<string>()

  for (const tag of ELEMENT_TAGS) {
    for (const el of qsAll(processEl, tag)) {
      const id = el.getAttribute('id') ?? ''
      if (!id || seenIds.has(id)) continue
      seenIds.add(id)

      const name          = el.getAttribute('name') ?? ''
      const type          = classifyTagName(el.tagName)
      const lane          = nodeToLane[id]
      const documentation = qs(el, 'documentation')?.textContent?.trim()

      // Zeebe extension elements
      const extEl = qs(el, 'extensionElements')
      let zeebeTaskType: string | undefined
      let zeebeCalledElement: string | undefined
      let zeebeFormKey: string | undefined
      let candidateGroups: string | undefined
      const extensionProperties: Record<string, string> = {}

      if (extEl) {
        const taskDef = zeebeEl(extEl, 'taskDefinition')
        if (taskDef) zeebeTaskType = taskDef.getAttribute('type') ?? undefined

        const calledEl = zeebeEl(extEl, 'calledElement')
        if (calledEl) zeebeCalledElement = calledEl.getAttribute('processId') ?? undefined

        // Also handle Camunda 7 calledElement attribute directly on callActivity
        if (!zeebeCalledElement && type === 'callActivity') {
          zeebeCalledElement = el.getAttribute('calledElement') ?? undefined
        }

        const formDef = zeebeEl(extEl, 'formDefinition')
        if (formDef) zeebeFormKey = formDef.getAttribute('formKey') ?? undefined

        // Camunda 7 formKey
        if (!zeebeFormKey) zeebeFormKey = el.getAttribute('camunda:formKey') ?? undefined

        const assignDef = zeebeEl(extEl, 'assignmentDefinition')
        if (assignDef) candidateGroups = assignDef.getAttribute('candidateGroups') ?? undefined

        // Camunda 7 candidateGroups
        if (!candidateGroups) candidateGroups = el.getAttribute('camunda:candidateGroups') ?? undefined

        // zeebe:properties (Zeebe/Camunda 8)
        for (const propEl of zeebeEls(extEl, 'property')) {
          const key = propEl.getAttribute('name')
          const val = propEl.getAttribute('value')
          if (key && val !== null) extensionProperties[key] = val ?? ''
        }

        // camunda:properties → camunda:property (Camunda 7 classic)
        for (const propsEl of camundaEls(extEl, 'properties')) {
          for (const propEl of camundaEls(propsEl, 'property')) {
            const key = propEl.getAttribute('name')
            const val = propEl.getAttribute('value')
            if (key && val !== null) extensionProperties[key] = val ?? ''
          }
        }
      } // end if (extEl)

      const incoming = qsAll(el, 'incoming').map(n => n.textContent?.trim() ?? '').filter(Boolean)
      const outgoing = qsAll(el, 'outgoing').map(n => n.textContent?.trim() ?? '').filter(Boolean)

      tasks.push({
        id, type, name, documentation, lane,
        zeebeTaskType, zeebeCalledElement, zeebeFormKey,
        candidateGroups, extensionProperties,
        incoming, outgoing,
      })
    }
  }

  // ── Parse sequence flows ──────────────────────────────────────────────────
  const flows: ParsedFlow[] = qsAll(processEl, 'sequenceFlow').map(flowEl => {
    const condEl = qs(flowEl, 'conditionExpression')
    return {
      id:                 flowEl.getAttribute('id') ?? '',
      name:               flowEl.getAttribute('name') ?? undefined,
      sourceRef:          flowEl.getAttribute('sourceRef') ?? '',
      targetRef:          flowEl.getAttribute('targetRef') ?? '',
      conditionExpression: condEl?.textContent?.trim(),
    }
  })

  return {
    id: processId,
    name: processName,
    isExecutable,
    tasks,
    flows,
    lanes,
    rawXml: xmlString,
    fileName,
    parsedAt: new Date().toISOString(),
  }
}

// ── Utility: count task types ─────────────────────────────────────────────────
export function summariseProcess(p: ParsedProcess) {
  const counts: Partial<Record<BpmnElementType, number>> = {}
  p.tasks.forEach(t => { counts[t.type] = (counts[t.type] ?? 0) + 1 })
  const work = p.tasks.filter(t => isWorkItem(t.type))
  const auto = work.filter(t => ['serviceTask','businessRuleTask','scriptTask','sendTask'].includes(t.type))
  const human = work.filter(t => ['userTask','manualTask'].includes(t.type))
  return {
    totalElements:   p.tasks.length,
    workItems:       work.length,
    userTasks:       counts.userTask ?? 0,
    serviceTasks:    counts.serviceTask ?? 0,
    businessRuleTasks: counts.businessRuleTask ?? 0,
    manualTasks:     counts.manualTask ?? 0,
    sendTasks:       counts.sendTask ?? 0,
    receiveTask:     counts.receiveTask ?? 0,
    subProcesses:    counts.subProcess ?? 0,
    callActivities:  counts.callActivity ?? 0,
    gateways:        (counts.exclusiveGateway ?? 0) + (counts.parallelGateway ?? 0)
                   + (counts.inclusiveGateway ?? 0) + (counts.eventBasedGateway ?? 0),
    lanes:           p.lanes.length,
    flows:           p.flows.length,
    automatedCount:  auto.length,
    manualCount:     human.length,
    automationRate:  work.length > 0 ? Math.round(auto.length / work.length * 100) : 0,
  }
}

// ── Enrichment: promote ParsedTask → EnrichedParsedTask ──────────────────────
/**
 * Takes the raw ParsedProcess output and enriches each task with:
 * - Ontology-inferred fields (performedBy, automationLevel, deviationType)
 * - ct:* custom property overrides from extensionProperties
 * - Resolved subProcessRef (from zeebeCalledElement or ct:subProcessId)
 * - Parsed market/channel filters, asset bindings, operational metrics
 *
 * Returns a new ParsedProcess with the enrichedTasks field populated.
 */
export function enrichParsedProcess(p: ParsedProcess): ParsedProcess {
  const enrichedTasks: EnrichedParsedTask[] = p.tasks.map((t, _idx) => {
    const props = t.extensionProperties ?? {}

    // ── ct: property helpers ──────────────────────────────────────────────
    const ctStr  = (key: string) => props[`${CT_NS_PREFIX}${key}`] ?? props[key] ?? undefined
    const ctNum  = (key: string) => { const v = ctStr(key); return v !== undefined ? parseFloat(v) : undefined }
    const ctBool = (key: string, def: boolean) => { const v = ctStr(key); return v !== undefined ? v === 'true' : def }
    const ctList = (key: string): string[] | undefined => { const v = ctStr(key); return v ? v.split(',').map(s => s.trim()).filter(Boolean) : undefined }

    // ── Infer from element type + lane, override with ct: properties ─────
    const automationLevel: AutomationLevel =
      (ctStr('automationLevel') as AutomationLevel | undefined) ?? inferAutomationLevel(t.type)

    const performedBy: Performer =
      (ctStr('performedBy') as Performer | undefined) ?? inferPerformer(t.lane)

    const deviationType: DeviationType = parseDeviationType(ctStr('deviationType'))

    const subProcessRef = ctStr('subProcessId') ?? t.zeebeCalledElement ?? undefined
    const isCallActivity = t.type === 'callActivity' || !!t.zeebeCalledElement

    // ── IT Asset Bindings (ct:itAssetId is comma-separated list) ─────────
    const assetIds = ctList('itAssetId') ?? []
    let marketBindings: Record<string, string> | undefined
    try { marketBindings = ctStr('itAssetMarketBinding') ? JSON.parse(ctStr('itAssetMarketBinding')!) : undefined } catch { /* ignore */ }
    const itAssetBindings: ItAssetBinding[] = assetIds.map(id => ({
      assetId:          id,
      assetName:        id,
      assetType:        'api' as const,
      isMarketSpecific: !!marketBindings,
      marketBindings,
    }))

    // ── Volume by market ─────────────────────────────────────────────────
    let volumeByMarket: Record<string, number> | undefined
    try { volumeByMarket = ctStr('volumeByMarket') ? JSON.parse(ctStr('volumeByMarket')!) : undefined } catch { /* ignore */ }

    return {
      ...t,
      performedBy,
      automationLevel,
      deviationType,
      isMandatory:      ctBool('isMandatory', true),
      requiresRationale: deviationType === 'pending_review',
      isWorkItem:       isWorkItem(t.type),
      marketFilter:     ctList('marketFilter'),
      channelFilter:    ctList('channelFilter'),
      subProcessRef,
      isCallActivity,
      itAssetBindings,
      screenId:         ctStr('screenId'),
      systemsUsed:      ctList('systemsUsed'),
      avgDurationMin:   ctNum('avgDurationMin'),
      errorRatePct:     ctNum('errorRatePct'),
      volumeByMarket,
      deviationRationale:  ctStr('deviationRationale'),
      deviationApprovedBy: ctStr('deviationApprovedBy'),
      fteSaveMin:          ctNum('fteSaveMin'),
      // ordinal sequence from parse order (gateway/events retain position)
    } satisfies EnrichedParsedTask
  })

  return { ...p, enrichedTasks }
}
