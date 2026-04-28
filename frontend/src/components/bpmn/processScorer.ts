// ── Process Readiness & Complexity Scorer ────────────────────────────────────
// Scores an imported BPMN process on 5 dimensions and outputs a headline
// "industrialisation readiness" rating with traffic-light RAG and recommendations.

import type { ParsedProcess } from './bpmnParser'
import type { TaxonomyReport } from './taxonomyMatcher'

export type RagStatus = 'green' | 'amber' | 'red'

export interface DimensionScore {
  label:       string
  score:       number        // 0–100
  rag:         RagStatus
  value:       string        // human-readable metric e.g. "72 %"
  description: string
}

export interface ReadinessScore {
  overall:          number
  rag:              RagStatus
  dimensions:       DimensionScore[]
  recommendations:  Recommendation[]
  automatable:      number   // count of tasks that COULD be automated
  alreadyAutomated: number   // count already service tasks
  manualTasks:      number
}

export interface Recommendation {
  priority: 'high' | 'medium' | 'low'
  icon:     string
  title:    string
  detail:   string
}

const WORK_TYPES = new Set(['userTask','serviceTask','subProcess','callActivity','task'])
const MANUAL_TYPES = new Set(['userTask'])
const AUTO_TYPES   = new Set(['serviceTask','callActivity'])
const GW_TYPES     = new Set(['exclusiveGateway','parallelGateway','inclusiveGateway','eventBasedGateway'])

function rag(score: number): RagStatus {
  if (score >= 70) return 'green'
  if (score >= 40) return 'amber'
  return 'red'
}

export function scoreProcess(parsed: ParsedProcess, report: TaxonomyReport): ReadinessScore {
  const allTasks   = parsed.tasks
  const workTasks  = allTasks.filter(t => WORK_TYPES.has(t.type))
  const manual     = allTasks.filter(t => MANUAL_TYPES.has(t.type))
  const automated  = allTasks.filter(t => AUTO_TYPES.has(t.type))
  const gateways   = allTasks.filter(t => GW_TYPES.has(t.type))
  const lanes      = parsed.lanes.length || 1

  // ── Dimension 1: Automation Readiness ──────────────────────────────────────
  // % of work tasks already implemented as service tasks
  const autoRatio = workTasks.length > 0
    ? Math.round((automated.length / workTasks.length) * 100) : 0
  const d1: DimensionScore = {
    label: 'Automation Readiness',
    score: autoRatio,
    rag: rag(autoRatio),
    value: `${autoRatio}%`,
    description: `${automated.length} of ${workTasks.length} work tasks are service/call tasks`,
  }

  // ── Dimension 2: Exception Risk ────────────────────────────────────────────
  // More gateways per task = more branching = harder to fully automate
  const gwDensity = workTasks.length > 0 ? gateways.length / workTasks.length : 0
  // Ideal < 0.3, risky > 0.7
  const exScore = Math.max(0, Math.round(100 - gwDensity * 150))
  const d2: DimensionScore = {
    label: 'Exception Risk',
    score: exScore,
    rag: rag(exScore),
    value: `${gateways.length} gateways / ${workTasks.length} tasks`,
    description: gwDensity > 0.6
      ? 'High branching complexity — exception paths need active governance'
      : gwDensity > 0.3
        ? 'Moderate exception handling — review major decision points'
        : 'Low gateway density — process is well-linearised',
  }

  // ── Dimension 3: Reuse Score ───────────────────────────────────────────────
  const linked  = report.summary.linked
  const work    = report.workTasks || 1
  const reuseRatio = Math.round((linked / work) * 100)
  const d3: DimensionScore = {
    label: 'Catalogue Reuse',
    score: reuseRatio,
    rag: rag(reuseRatio),
    value: `${linked} / ${work} tasks`,
    description: `${linked} tasks map to existing SP/connector catalogue entries`,
  }

  // ── Dimension 4: Integration Surface ──────────────────────────────────────
  // Distinct Zeebe job types — more unique types = more connector work needed
  const jobTypes = new Set(
    allTasks.filter(t => t.zeebeTaskType).map(t => t.zeebeTaskType!)
  )
  // Score inversely: 0 job types = 0, up to 4 = great (100), 10+ = risky (30)
  const intScore = jobTypes.size === 0
    ? 0
    : Math.max(30, Math.round(100 - Math.max(0, jobTypes.size - 4) * 7))
  const d4: DimensionScore = {
    label: 'Integration Surface',
    score: intScore,
    rag: rag(intScore),
    value: `${jobTypes.size} distinct job types`,
    description: jobTypes.size === 0
      ? 'No Zeebe job types defined — process not Zeebe-wired yet'
      : `${[...jobTypes].slice(0,3).join(', ')}${jobTypes.size > 3 ? '…' : ''}`,
  }

  // ── Dimension 5: Lane Complexity ───────────────────────────────────────────
  // More lanes = more cross-team handoffs = slower cycle time
  const laneScore = lanes <= 2 ? 100
    : lanes === 3 ? 80
    : lanes === 4 ? 60
    : lanes === 5 ? 40
    : 20
  const d5: DimensionScore = {
    label: 'Lane Complexity',
    score: laneScore,
    rag: rag(laneScore),
    value: `${lanes} swim lane${lanes !== 1 ? 's' : ''}`,
    description: lanes <= 2
      ? 'Simple ownership structure — easy to automate end-to-end'
      : lanes <= 4
        ? 'Moderate cross-team coordination — identify handoff bottlenecks'
        : 'High lane count — significant coordination overhead to manage',
  }

  const dimensions = [d1, d2, d3, d4, d5]
  const overall = Math.round(dimensions.reduce((s, d) => s + d.score, 0) / dimensions.length)

  // ── Recommendations ────────────────────────────────────────────────────────
  const recs: Recommendation[] = []

  if (manual.length > 0 && reuseRatio >= 60) {
    recs.push({
      priority: 'high', icon: '🚀',
      title: `Automate ${manual.length} manual task${manual.length > 1 ? 's' : ''} using matched SPs`,
      detail: `${linked} tasks already have high-confidence catalogue matches. Wire them to Zeebe service tasks to eliminate manual handling immediately.`,
    })
  }
  if (manual.length > 0 && reuseRatio < 40) {
    recs.push({
      priority: 'high', icon: '📋',
      title: 'Catalogue gap — create new SP entries before automating',
      detail: `${report.summary.newCandidates} tasks have no catalogue match. Register them as new sub-processes first, then automate.`,
    })
  }
  if (gateways.length > workTasks.length * 0.5) {
    recs.push({
      priority: 'medium', icon: '⚠️',
      title: 'Reduce exception branching',
      detail: `${gateways.length} gateways for ${workTasks.length} tasks is high. Consider consolidating exception paths into a single supervised review queue.`,
    })
  }
  if (lanes > 4) {
    recs.push({
      priority: 'medium', icon: '🏊',
      title: `Simplify swim lane ownership (${lanes} lanes)`,
      detail: 'Processes with 5+ lanes have significantly longer cycle times. Consider whether some lanes can share ownership or be handled asynchronously.',
    })
  }
  if (jobTypes.size === 0 && workTasks.length > 0) {
    recs.push({
      priority: 'high', icon: '🔌',
      title: 'No Zeebe wiring detected',
      detail: 'None of the tasks have zeebe:taskDefinition types. This process cannot be deployed to Camunda Cloud without adding job type annotations.',
    })
  }
  if (report.potentialDuplicateSPs.length > 0) {
    recs.push({
      priority: 'medium', icon: '♻️',
      title: `Deduplicate ${report.potentialDuplicateSPs.length} modelled SP${report.potentialDuplicateSPs.length > 1 ? 's' : ''}`,
      detail: `${report.potentialDuplicateSPs.join(', ')} appear more than once. Replace duplicate tasks with a single callActivity referencing the canonical SP.`,
    })
  }
  if (recs.length === 0) {
    recs.push({
      priority: 'low', icon: '✅',
      title: 'Process is well-structured for industrialisation',
      detail: 'High reuse, good automation coverage, and manageable exception paths. Focus on validating business rules before deployment.',
    })
  }

  return {
    overall,
    rag: rag(overall),
    dimensions,
    recommendations: recs,
    automatable:      manual.length,
    alreadyAutomated: automated.length,
    manualTasks:      manual.length,
  }
}
