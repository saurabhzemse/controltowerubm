// ── Cycle Time Path Analyser ──────────────────────────────────────────────────
// Walks all execution paths through a parsed process, computing min/max/avg
// cycle time, the critical path, and bottleneck tasks.
// Uses iterative DFS with a path-limit to avoid infinite loops on cycles.

import type { ParsedProcess, ParsedTask, BpmnElementType } from './bpmnParser'

const START_TYPES = new Set<BpmnElementType>(['startEvent'])
const END_TYPES   = new Set<BpmnElementType>(['endEvent'])
const WORK_TYPES = new Set<BpmnElementType>(['userTask','serviceTask','subProcess','callActivity','task'])
const MAX_PATHS  = 64   // cap enumeration to avoid combinatorial explosion

export interface PathResult {
  nodes:       string[]   // task/event ids in order
  labels:      string[]   // human-readable names
  totalMins:   number
  isCritical:  boolean
  isHappyPath: boolean    // no exception-only gateways in path
}

export interface BottleneckTask {
  taskId:    string
  taskName:  string
  durationMins: number
  appearsInPaths: number
  isCriticalPath: boolean
}

export interface CycleTimeResult {
  minMins:      number
  maxMins:      number
  avgMins:      number
  criticalPath: string[]
  criticalPathMins: number
  allPaths:     PathResult[]
  bottlenecks:  BottleneckTask[]
  totalTasks:   number
  workTasks:    number
}

// ── Build adjacency and node maps ─────────────────────────────────────────────
function buildGraph(parsed: ParsedProcess): {
  outEdges: Map<string, string[]>
  nodeMap:  Map<string, ParsedTask>
  starts:   string[]
  ends:     Set<string>
} {
  const nodeMap  = new Map<string, ParsedTask>(parsed.tasks.map(t => [t.id, t]))
  const outEdges = new Map<string, string[]>()

  for (const task of parsed.tasks) outEdges.set(task.id, [])

  for (const flow of parsed.flows) {
    const list = outEdges.get(flow.sourceRef) ?? []
    list.push(flow.targetRef)
    outEdges.set(flow.sourceRef, list)
    // Ensure target node exists in map (might be an event not in tasks list)
    if (!nodeMap.has(flow.targetRef)) {
      nodeMap.set(flow.targetRef, {
        id: flow.targetRef, type: 'unknown', name: flow.targetRef,
        incoming: [], outgoing: [],
      })
    }
  }

  const starts = parsed.tasks
    .filter(t => START_TYPES.has(t.type))
    .map(t => t.id)

  const ends = new Set(
    parsed.tasks.filter(t => END_TYPES.has(t.type)).map(t => t.id)
  )

  return { outEdges, nodeMap, starts, ends }
}

// ── DFS to enumerate paths ────────────────────────────────────────────────────
function enumeratePaths(
  outEdges: Map<string, string[]>,
  ends: Set<string>,
  starts: string[]
): string[][] {
  const result: string[][] = []
  const stack: { path: string[]; visited: Set<string> }[] = starts.map(s => ({
    path: [s], visited: new Set([s]),
  }))

  while (stack.length > 0 && result.length < MAX_PATHS) {
    const { path, visited } = stack.pop()!
    const current = path[path.length - 1]

    if (ends.has(current)) { result.push(path); continue }

    const nexts = outEdges.get(current) ?? []
    for (const next of nexts) {
      if (!visited.has(next)) {
        stack.push({ path: [...path, next], visited: new Set([...visited, next]) })
      }
    }
  }
  return result.length > 0 ? result : (starts.length > 0 ? [starts] : [])
}

// ── Main analyser ─────────────────────────────────────────────────────────────
export function analyseCycleTime(
  parsed:    ParsedProcess,
  durations: Record<string, number>   // taskId → minutes
): CycleTimeResult {
  const { outEdges, nodeMap, starts, ends } = buildGraph(parsed)
  const rawPaths = enumeratePaths(outEdges, ends, starts)

  const pathResults: PathResult[] = rawPaths.map(path => {
    let total = 0
    const labels: string[] = []
    for (const nodeId of path) {
      const task = nodeMap.get(nodeId)
      labels.push(task?.name || nodeId)
      total += durations[nodeId] ?? 0
    }
    return { nodes: path, labels, totalMins: total, isCritical: false, isHappyPath: true }
  })

  if (pathResults.length === 0) {
    return {
      minMins: 0, maxMins: 0, avgMins: 0,
      criticalPath: [], criticalPathMins: 0,
      allPaths: [], bottlenecks: [], totalTasks: parsed.tasks.length, workTasks: 0,
    }
  }

  const times = pathResults.map(p => p.totalMins)
  const minMins = Math.min(...times)
  const maxMins = Math.max(...times)
  const avgMins = Math.round(times.reduce((s, t) => s + t, 0) / times.length)

  // Mark critical path (longest)
  const critIdx = times.indexOf(maxMins)
  pathResults[critIdx].isCritical = true
  const criticalPath     = pathResults[critIdx].nodes
  const criticalPathMins = maxMins

  // Bottleneck analysis: tasks in critical path with highest individual durations
  const taskPathCount = new Map<string, number>()
  for (const pr of pathResults) {
    for (const nid of pr.nodes) {
      taskPathCount.set(nid, (taskPathCount.get(nid) ?? 0) + 1)
    }
  }

  const bottlenecks: BottleneckTask[] = criticalPath
    .filter(nid => {
      const task = nodeMap.get(nid)
      return task && WORK_TYPES.has(task.type)
    })
    .map(nid => {
      const task = nodeMap.get(nid)!
      return {
        taskId:       nid,
        taskName:     task.name || nid,
        durationMins: durations[nid] ?? 0,
        appearsInPaths: taskPathCount.get(nid) ?? 0,
        isCriticalPath: true,
      }
    })
    .sort((a, b) => b.durationMins - a.durationMins)
    .slice(0, 5)

  const workTasks = parsed.tasks.filter(t => WORK_TYPES.has(t.type)).length

  return {
    minMins,
    maxMins,
    avgMins,
    criticalPath,
    criticalPathMins,
    allPaths: pathResults,
    bottlenecks,
    totalTasks: parsed.tasks.length,
    workTasks,
  }
}

// ── Default duration builder ──────────────────────────────────────────────────
export function buildDefaultDurations(parsed: ParsedProcess): Record<string, number> {
  const defaults: Record<string, number> = {}
  for (const task of parsed.tasks) {
    if (task.type === 'userTask')    defaults[task.id] = 15
    else if (task.type === 'serviceTask' || task.type === 'callActivity') defaults[task.id] = 1
    else if (task.type === 'subProcess') defaults[task.id] = 30
    else defaults[task.id] = 0
  }
  return defaults
}

export function formatDuration(mins: number): string {
  if (mins < 60)  return `${mins}m`
  if (mins < 480) return `${Math.floor(mins/60)}h ${mins%60}m`
  return `${(mins/60/7.5).toFixed(1)} days`
}
