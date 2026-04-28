// ── BPMN Process Diff Engine ──────────────────────────────────────────────────
// Compares two ParsedProcess objects (as-is vs to-be) and produces a structured
// diff: added/removed/modified tasks, lane changes, new job types, summary stats.

import type { ParsedTask, ParsedProcess } from './bpmnParser'

export interface TaskChange {
  field:  string
  before: string
  after:  string
}

export interface ModifiedTask {
  id:      string
  name:    string
  changes: TaskChange[]
}

export interface LaneChange {
  taskId:   string
  taskName: string
  from:     string
  to:       string
}

export interface DiffSummary {
  tasksAdded:        number
  tasksRemoved:      number
  tasksModified:     number
  laneChanges:       number
  newJobTypes:       string[]
  removedJobTypes:   string[]
  manualToAuto:      number   // user tasks → service tasks
  autoToManual:      number   // regressions
  netTaskDelta:      number   // after - before total work tasks
  complexity:        'simpler' | 'same' | 'more complex'
}

export interface DiffResult {
  added:      ParsedTask[]
  removed:    ParsedTask[]
  modified:   ModifiedTask[]
  laneChanges: LaneChange[]
  summary:    DiffSummary
  unchanged:  ParsedTask[]
}

const WORK_TYPES = new Set(['userTask','serviceTask','subProcess','callActivity','task'])
const GW_TYPES   = new Set(['exclusiveGateway','parallelGateway','inclusiveGateway','eventBasedGateway'])

function normName(s: string) { return (s || '').trim().toLowerCase() }

// Match tasks between processes by id first, then by normalised name
function buildMapping(before: ParsedTask[], after: ParsedTask[]): Map<string,ParsedTask> {
  const map = new Map<string, ParsedTask>()
  for (const a of after) {
    const byId   = before.find(b => b.id   === a.id)
    if (byId) { map.set(a.id, byId); continue }
    const byName = before.find(b => normName(b.name) === normName(a.name))
    if (byName) map.set(a.id, byName)
  }
  return map
}

function diffTask(before: ParsedTask, after: ParsedTask): TaskChange[] {
  const changes: TaskChange[] = []
  if (before.type !== after.type)
    changes.push({ field: 'Type', before: before.type, after: after.type })
  if (normName(before.name) !== normName(after.name))
    changes.push({ field: 'Name', before: before.name || '(unnamed)', after: after.name || '(unnamed)' })
  if ((before.lane || '') !== (after.lane || ''))
    changes.push({ field: 'Lane', before: before.lane || '(none)', after: after.lane || '(none)' })
  if ((before.zeebeTaskType || '') !== (after.zeebeTaskType || ''))
    changes.push({ field: 'Zeebe job type',
      before: before.zeebeTaskType || '(none)',
      after:  after.zeebeTaskType  || '(none)' })
  if ((before.zeebeCalledElement || '') !== (after.zeebeCalledElement || ''))
    changes.push({ field: 'Called element',
      before: before.zeebeCalledElement || '(none)',
      after:  after.zeebeCalledElement  || '(none)' })
  return changes
}

export function diffProcesses(aProcess: ParsedProcess, bProcess: ParsedProcess): DiffResult {
  const aTasks = aProcess.tasks
  const bTasks = bProcess.tasks

  // Map each b-task to its a-counterpart (null if genuinely new)
  const matchMap = buildMapping(aTasks, bTasks)
  const matchedAIds = new Set([...matchMap.values()].map(t => t.id))

  const added:     ParsedTask[]   = []
  const modified:  ModifiedTask[] = []
  const unchanged: ParsedTask[]   = []

  for (const bTask of bTasks) {
    const aTask = matchMap.get(bTask.id)
    if (!aTask) {
      added.push(bTask)
    } else {
      const changes = diffTask(aTask, bTask)
      if (changes.length > 0) modified.push({ id: bTask.id, name: bTask.name || aTask.name, changes })
      else unchanged.push(bTask)
    }
  }

  // Removed = a-tasks that were never matched by any b-task
  const removed = aTasks.filter(t => !matchedAIds.has(t.id))

  // Lane changes (subset of modified)
  const laneChanges: LaneChange[] = modified
    .flatMap(m => {
      const lc = m.changes.find(c => c.field === 'Lane')
      if (!lc) return []
      return [{ taskId: m.id, taskName: m.name, from: lc.before, to: lc.after }]
    })

  // Job type sets
  const aJobTypes = new Set(aTasks.filter(t => t.zeebeTaskType).map(t => t.zeebeTaskType!))
  const bJobTypes = new Set(bTasks.filter(t => t.zeebeTaskType).map(t => t.zeebeTaskType!))
  const newJobTypes     = [...bJobTypes].filter(j => !aJobTypes.has(j))
  const removedJobTypes = [...aJobTypes].filter(j => !bJobTypes.has(j))

  // manual→auto: was userTask, now serviceTask/callActivity
  let manualToAuto = 0, autoToManual = 0
  for (const m of modified) {
    const change = m.changes.find(c => c.field === 'Type')
    if (!change) continue
    if (['userTask'].includes(change.before) && ['serviceTask','callActivity'].includes(change.after)) manualToAuto++
    if (['serviceTask','callActivity'].includes(change.before) && ['userTask'].includes(change.after)) autoToManual++
  }

  const aWork = aTasks.filter(t => WORK_TYPES.has(t.type)).length
  const bWork = bTasks.filter(t => WORK_TYPES.has(t.type)).length
  const aGw   = aTasks.filter(t => GW_TYPES.has(t.type)).length
  const bGw   = bTasks.filter(t => GW_TYPES.has(t.type)).length

  let complexity: DiffSummary['complexity'] = 'same'
  const complexityDelta = (bWork + bGw) - (aWork + aGw)
  if (complexityDelta < -1) complexity = 'simpler'
  else if (complexityDelta > 1) complexity = 'more complex'

  return {
    added,
    removed,
    modified,
    laneChanges,
    unchanged,
    summary: {
      tasksAdded:      added.length,
      tasksRemoved:    removed.length,
      tasksModified:   modified.length,
      laneChanges:     laneChanges.length,
      newJobTypes,
      removedJobTypes,
      manualToAuto,
      autoToManual,
      netTaskDelta:    bWork - aWork,
      complexity,
    },
  }
}
