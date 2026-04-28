// ── Catalogue Gap Analyser ────────────────────────────────────────────────────
// Aggregate multiple TaxonomyReports (from batch-uploaded BPMNs) to surface
// cross-process reuse opportunities and catalogue gaps.

import type { TaxonomyReport, MatchResult, CatalogueEntry } from './taxonomyMatcher'

// ── Types ─────────────────────────────────────────────────────────────────────
export interface NewCandidateCluster {
  representativeName: string
  tokens:             string[]
  taskIds:            string[]
  taskNames:          string[]
  processIds:         string[]
  occurrenceCount:    number
  suggestedId:        string
  suggestedType:      'subprocess' | 'connector'
}

export interface ReuseOpportunity {
  catalogueId:   string
  catalogueName: string
  type:          string
  usedInProcess: string[]
  usageCount:    number
  notUsedIn:     string[]   // processes that could benefit but don't reference it
  reusePotential:'high' | 'medium' | 'low'
}

export interface GapAnalysisResult {
  totalProcesses:   number
  totalWorkTasks:   number
  totalLinked:      number
  totalReview:      number
  totalNew:         number
  overallReuseRate: number
  newCandidateClusters: NewCandidateCluster[]
  reuseOpportunities:   ReuseOpportunity[]
  topReusedSPs:         { id: string; name: string; usageCount: number }[]
  unusedSPs:            CatalogueEntry[]
  processReuseScores:   { processId: string; processName: string; reuseRate: number }[]
}

// ── Token helpers ─────────────────────────────────────────────────────────────
function tokenise(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(t => t.length > 2)
}

function jaccard(a: string[], b: string[]): number {
  const sa = new Set(a); const sb = new Set(b)
  const intersection = [...sa].filter(t => sb.has(t)).length
  const union = new Set([...sa, ...sb]).size
  return union === 0 ? 0 : intersection / union
}

// ── Cluster 'new' tasks across processes by name similarity ──────────────────
function clusterNewTasks(newMatches: (MatchResult & { processId: string; processName: string })[])
  : NewCandidateCluster[] {

  if (newMatches.length === 0) return []

  // Greedy single-linkage clustering on Jaccard(tokens)
  const THRESHOLD = 0.3
  const clusters: (MatchResult & { processId: string; processName: string })[][] = []

  for (const m of newMatches) {
    const toks = tokenise(m.taskName)
    let placed = false
    for (const cluster of clusters) {
      const repToks = tokenise(cluster[0].taskName)
      if (jaccard(toks, repToks) >= THRESHOLD) {
        cluster.push(m); placed = true; break
      }
    }
    if (!placed) clusters.push([m])
  }

  let counter = 16
  return clusters
    .filter(c => c.length > 0)
    .sort((a, b) => b.length - a.length)
    .map(cluster => {
      const allNames = cluster.map(m => m.taskName)
      const rep      = allNames[0]
      const procs    = [...new Set(cluster.map(m => m.processId))]
      const sugId    = `SP0${counter++}`
      return {
        representativeName: rep,
        tokens:             [...new Set(cluster.flatMap(m => tokenise(m.taskName)))].slice(0, 8),
        taskIds:            cluster.map(m => m.taskId),
        taskNames:          allNames,
        processIds:         procs,
        occurrenceCount:    cluster.length,
        suggestedId:        sugId,
        suggestedType:      'subprocess' as const,
      }
    })
}

// ── Main analyser ─────────────────────────────────────────────────────────────
export function analyseGaps(reports: TaxonomyReport[]): GapAnalysisResult {
  if (reports.length === 0) {
    return {
      totalProcesses: 0, totalWorkTasks: 0, totalLinked: 0,
      totalReview: 0, totalNew: 0, overallReuseRate: 0,
      newCandidateClusters: [], reuseOpportunities: [],
      topReusedSPs: [], unusedSPs: [], processReuseScores: [],
    }
  }

  const totalWorkTasks = reports.reduce((s, r) => s + r.workTasks, 0)
  const totalLinked    = reports.reduce((s, r) => s + r.summary.linked,    0)
  const totalReview    = reports.reduce((s, r) => s + r.summary.review,    0)
  const totalNew       = reports.reduce((s, r) => s + r.summary.newCandidates, 0)
  const overallReuseRate = totalWorkTasks > 0
    ? Math.round((totalLinked / totalWorkTasks) * 100) : 0

  // Collect all 'new' tasks with process context
  const allNew: (MatchResult & { processId: string; processName: string })[] = []
  for (const r of reports) {
    for (const m of r.matches) {
      if (m.suggestion === 'new') {
        allNew.push({ ...m, processId: r.processId, processName: r.processName })
      }
    }
  }

  const newCandidateClusters = clusterNewTasks(allNew)

  // SP usage across processes
  const spUsage = new Map<string, { name: string; procs: Set<string>; type: string }>()
  for (const r of reports) {
    for (const m of r.matches) {
      if (m.suggestion === 'link' && m.bestMatch) {
        const entry = spUsage.get(m.bestMatch.id) ?? {
          name: m.bestMatch.name, procs: new Set<string>(), type: m.bestMatch.type
        }
        entry.procs.add(r.processId)
        spUsage.set(m.bestMatch.id, entry)
      }
    }
  }

  const topReusedSPs = [...spUsage.entries()]
    .sort((a, b) => b[1].procs.size - a[1].procs.size)
    .slice(0, 8)
    .map(([id, v]) => ({ id, name: v.name, usageCount: v.procs.size }))

  // Reuse opportunities: SPs used in some processes but not others
  const allProcessIds = reports.map(r => r.processId)
  const reuseOpportunities: ReuseOpportunity[] = [...spUsage.entries()]
    .filter(([, v]) => v.procs.size >= 2 && v.procs.size < reports.length)
    .map(([id, v]) => {
      const usedIn   = [...v.procs]
      const notUsedIn = allProcessIds.filter(pid => !v.procs.has(pid))
      const potential: ReuseOpportunity['reusePotential'] =
        usedIn.length >= 3 ? 'high' : usedIn.length === 2 ? 'medium' : 'low'
      return {
        catalogueId:   id,
        catalogueName: v.name,
        type:          v.type,
        usedInProcess: usedIn,
        usageCount:    usedIn.length,
        notUsedIn,
        reusePotential: potential,
      }
    })
    .sort((a, b) => b.usageCount - a.usageCount)

  // Per-process reuse score
  const processReuseScores = reports.map(r => ({
    processId:   r.processId,
    processName: r.processName,
    reuseRate:   r.workTasks > 0
      ? Math.round((r.summary.linked / r.workTasks) * 100) : 0,
  })).sort((a, b) => b.reuseRate - a.reuseRate)

  return {
    totalProcesses:   reports.length,
    totalWorkTasks,
    totalLinked,
    totalReview,
    totalNew,
    overallReuseRate,
    newCandidateClusters,
    reuseOpportunities,
    topReusedSPs,
    unusedSPs: [],   // populated by caller with full catalogue if desired
    processReuseScores,
  }
}
