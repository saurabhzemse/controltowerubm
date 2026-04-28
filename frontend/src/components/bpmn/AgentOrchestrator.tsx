// ── Agentic AI Orchestrator ───────────────────────────────────────────────────
// Agent catalogue:
//   JOCA-1 "ARIA"  – Automated Reuse & Impact Assessor
//   JOCA-2 "FORGE" – Future Optimised Re-engineered Generation Engine
//
// Each step shows: AGENT · INTENT · CHAIN OF THOUGHT (process-specific) · CONCLUSION
// After completion each step expands to an inline detail panel mirroring the manual views.

import { useState, useEffect, useRef, useCallback } from 'react'
import type { ParsedProcess } from './bpmnParser'
import type { TaxonomyReport } from './taxonomyMatcher'
import { scoreProcess } from './processScorer'
import { simulateFte, buildDefaultConfigs, MARKET_WEIGHTS } from './fteSimulator'
import { analyseCycleTime, buildDefaultDurations, formatDuration } from './cycleTimeAnalyser'
import { buildToBeSuggestions } from './toBeSuggester'
import { buildSavePayload, saveProcessToDb } from './processDataStore'
import { commitSprintPlan } from './sprintCommitStore'

// ── Agent catalogue ───────────────────────────────────────────────────────────
export const AGENT_CATALOGUE = {
  ARIA:  { id: 'JOCA-1', name: 'ARIA',  role: 'Automated Reuse & Impact Assessor',        color: '#9a6fff', icon: '🔮' },
  FORGE: { id: 'JOCA-2', name: 'FORGE', role: 'Future Optimised Re-engineered Generator', color: '#00d4aa', icon: '⚡' },
  NEXUS: { id: 'JOCA-3', name: 'NEXUS', role: 'Nexus Exchange & Unified Store',            color: '#4c9eff', icon: '💾' },
} as const

type AgentKey = keyof typeof AGENT_CATALOGUE

// ── Types ─────────────────────────────────────────────────────────────────────
type StepStatus = 'pending' | 'running' | 'done'
type AgentPhase = 'choose' | 'running' | 'agent_transition' | 'complete' | 'validated'

export interface SprintItem {
  id:           string
  title:        string
  type:         'automate' | 'call_activity'
  effort:       string
  fteSaving:    number
  roi:          number
  priority:     'P1' | 'P2' | 'P3'
  zeebeJobType?: string
}

interface AgentStep {
  id:          string
  agent:       AgentKey
  icon:        string
  intent:      string
  thoughts:    string[]
  conclusion:  string
  status:      StepStatus
  badge?:      { label: string; color: string }
  detail?:     () => React.ReactNode
  canAccept?:  boolean
}

// ── Constants ─────────────────────────────────────────────────────────────────
const PRODUCTIVE_MINS   = 9450
const BUILD_DAYS_PER_SP = 3
const DAILY_COST_FTE    = 450

function pct(n: number, d: number) { return d > 0 ? Math.round((n / d) * 100) : 0 }
function money(n: number) { return n >= 1000 ? `£${(n/1000).toFixed(0)}k` : `£${n}` }

// ── Derive snapshot from live analysis data ────────────────────────────────────
function buildSnapshot(parsed: ParsedProcess, report: TaxonomyReport) {
  const score         = scoreProcess(parsed, report)
  const configs       = buildDefaultConfigs(parsed)
  const fte           = simulateFte(parsed, configs)
  const durations     = buildDefaultDurations(parsed)
  const ct            = analyseCycleTime(parsed, durations)
  const suggestions   = buildToBeSuggestions(parsed, report)

  const workTasks     = report.workTasks
  const linked        = report.summary.linked
  const reviewCount   = report.summary.review
  const newCount      = report.summary.newCandidates
  const alreadyAuto   = report.matches.filter(m => m.taskType === 'serviceTask' || m.taskType === 'callActivity').length
  const manualCount   = report.matches.filter(m => m.taskType === 'userTask').length
  const automateCount = suggestions.taskSuggestions.filter(s => s.action === 'automate').length
  const callCount     = suggestions.taskSuggestions.filter(s => s.action === 'call_activity').length
  const newSpNeeded   = newCount + reviewCount   // unmatched tasks that need new SPs
  const buildCostDays = newSpNeeded * BUILD_DAYS_PER_SP
  const buildCostGBP  = buildCostDays * DAILY_COST_FTE
  const annualFteSave = fte.annualisedFteSaving
  const allMarketFte  = Object.values(MARKET_WEIGHTS).reduce((s, w) => s + fte.totalFteSaving * w, 0)
  const breakEvenMos  = fte.breakEvenMonths

  // Sprint items: highest FTE-saving automation candidates first
  const sprintItems: SprintItem[] = []
  for (const sug of suggestions.taskSuggestions) {
    if (sug.action !== 'automate' && sug.action !== 'call_activity') continue
    const taskFte = (configs[sug.originalTask.id]?.monthlyVolume ?? 100) *
                    (configs[sug.originalTask.id]?.minutesPerInstance ?? 10) / PRODUCTIVE_MINS
    sprintItems.push({
      id:           sug.originalTask.id,
      title:        sug.originalTask.name || sug.originalTask.id,
      type:         sug.action,
      effort:       sug.match.bestMatch ? '1–2 days' : `${BUILD_DAYS_PER_SP} days`,
      fteSaving:    Math.round(taskFte * 100) / 100,
      roi:          sug.match.bestMatch ? 1 : BUILD_DAYS_PER_SP,
      priority:     taskFte >= 0.5 ? 'P1' : taskFte >= 0.2 ? 'P2' : 'P3',
      zeebeJobType: sug.proposedJobType ?? undefined,
    })
  }
  sprintItems.sort((a, b) => b.fteSaving - a.fteSaving)

  return {
    score, fte, ct, suggestions, configs, sprintItems,
    workTasks, linked, reviewCount, newCount, alreadyAuto, manualCount,
    automateCount, callCount, newSpNeeded, buildCostDays, buildCostGBP,
    annualFteSave, allMarketFte, breakEvenMos,
    reuseRate: pct(linked, workTasks),
    autoPct:   pct(alreadyAuto, workTasks),
    potentialAutoPct: pct(alreadyAuto + automateCount + callCount, workTasks),
  }
}
type Snap = ReturnType<typeof buildSnapshot>

// ── Detail panel components (inline, compact) ─────────────────────────────────
function DetailPanel({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ borderTop: '1px solid #10101e' }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ width: '100%', padding: '5px 13px', background: 'transparent', border: 'none',
          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left' }}>
        <span style={{ color: '#2a2a48', fontSize: 9 }}>{open ? '▲' : '▼'}</span>
        <span style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.08em' }}>
          {open ? 'Hide detail' : 'Show full assessment detail'}
        </span>
      </button>
      {open && (
        <div style={{ padding: '0 13px 12px', background: '#07071a',
          borderTop: '1px solid #10101e' }}>
          {children}
        </div>
      )}
    </div>
  )
}

function ParseDetail({ parsed, snap }:
  { parsed: ParsedProcess; snap: Snap }) {
  const typeGroups: Record<string, string[]> = {}
  for (const t of parsed.tasks) {
    if (!typeGroups[t.type]) typeGroups[t.type] = []
    typeGroups[t.type].push(t.name || t.id)
  }
  const TYPE_COLOR: Record<string, string> = {
    userTask:'#eab308', serviceTask:'#4c9eff', callActivity:'#00d4aa',
    subProcess:'#9a6fff', exclusiveGateway:'#6b7280', parallelGateway:'#6b7280',
    startEvent:'#22c55e', endEvent:'#ef4444',
  }
  const lanes = [...new Set(parsed.tasks.map(t => t.lane).filter(Boolean))]
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, marginBottom: 10, marginTop: 8 }}>
        {[
          { label: 'Total elements', value: parsed.tasks.length, color: '#4c9eff' },
          { label: 'Work tasks',     value: snap.workTasks,      color: '#e2e8f0' },
          { label: 'Lanes',          value: lanes.length || 1,   color: '#9a6fff' },
          { label: 'Sequence flows', value: parsed.flows.length, color: '#4b5568' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: '#0c0c1e', borderRadius: 5,
            padding: '6px 8px', textAlign: 'center', border: '1px solid #1e1e38' }}>
            <div style={{ color, fontSize: 15, fontWeight: 900 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 9 }}>{label}</div>
          </div>
        ))}
      </div>
      {Object.entries(typeGroups).map(([type, names]) => (
        <div key={type} style={{ marginBottom: 5 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
            <span style={{ color: TYPE_COLOR[type] ?? '#4b5568', fontSize: 9, fontWeight: 700,
              textTransform: 'uppercase', minWidth: 90 }}>{type}</span>
            <span style={{ color: '#4b5568', fontSize: 9 }}>×{names.length}</span>
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {names.map(n => (
              <span key={n} style={{ fontSize: 9, color: '#6b7280',
                background: `${TYPE_COLOR[type] ?? '#4b5568'}10`, padding: '1px 6px',
                borderRadius: 3, border: `1px solid ${TYPE_COLOR[type] ?? '#4b5568'}20` }}>
                {n.length > 30 ? n.substring(0,28)+'…' : n}
              </span>
            ))}
          </div>
        </div>
      ))}
      {lanes.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700,
            textTransform: 'uppercase', marginBottom: 4 }}>Lanes</div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {lanes.map(l => (
              <span key={l} style={{ fontSize: 10, color: '#9ca3af',
                background: '#0e0e20', padding: '2px 8px', borderRadius: 4,
                border: '1px solid #1e1e38' }}>{l}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function ReuseDetail({ report }: { report: TaxonomyReport }) {
  const SUG_META = {
    link:   { color: '#00d4aa', label: 'Link',   icon: '✓' },
    review: { color: '#eab308', label: 'Review', icon: '?' },
    new:    { color: '#9a6fff', label: 'New',    icon: '+' },
    skip:   { color: '#2a2a48', label: 'Skip',   icon: '—' },
  }
  const workMatches = report.matches.filter(m => m.suggestion !== 'skip')
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, marginBottom: 10 }}>
        {[
          { label: 'Linked to catalogue', value: report.summary.linked,        color: '#00d4aa' },
          { label: 'Needs SME review',    value: report.summary.review,        color: '#eab308' },
          { label: 'New candidates',      value: report.summary.newCandidates, color: '#9a6fff' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: '#0c0c1e', borderRadius: 5,
            padding: '6px 8px', textAlign: 'center', border: `1px solid ${color}20` }}>
            <div style={{ color, fontSize: 15, fontWeight: 900 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 9 }}>{label}</div>
          </div>
        ))}
      </div>
      {workMatches.map(m => {
        const meta = SUG_META[m.suggestion]
        return (
          <div key={m.taskId} style={{ display: 'flex', alignItems: 'center', gap: 8,
            padding: '5px 8px', borderBottom: '1px solid #0e0e1e' }}>
            <span style={{ color: meta.color, fontSize: 10, fontWeight: 700,
              minWidth: 14, textAlign: 'center' }}>{meta.icon}</span>
            <span style={{ flex: 1, color: '#9ca3af', fontSize: 10, overflow: 'hidden',
              textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.taskName}</span>
            {m.bestMatch ? (
              <>
                <code style={{ color: meta.color, fontSize: 9,
                  background: `${meta.color}10`, padding: '1px 6px', borderRadius: 3 }}>
                  {m.bestMatch.id}
                </code>
                <span style={{ color: '#4b5568', fontSize: 9, minWidth: 36, textAlign: 'right' }}>
                  {m.confidence}%
                </span>
              </>
            ) : (
              <span style={{ color: '#2a2a48', fontSize: 9 }}>no match</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function AutoDetail({ snap, report: _report }: { snap: Snap; report: TaxonomyReport }) {
  const suggestions = snap.suggestions.taskSuggestions
  const ACTION_META: Record<string, { color: string; label: string; icon: string }> = {
    already_auto:  { color: '#00d4aa', label: 'Already Auto',   icon: '⚙️' },
    automate:      { color: '#4c9eff', label: '→ Automate',     icon: '🚀' },
    call_activity: { color: '#9a6fff', label: '→ CallActivity', icon: '🔗' },
    keep_manual:   { color: '#6b7280', label: 'Keep Manual',    icon: '👤' },
  }
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, marginBottom: 10 }}>
        {Object.entries(ACTION_META).map(([action, meta]) => {
          const count = suggestions.filter(s => s.action === action).length
          return (
            <div key={action} style={{ background: '#0c0c1e', borderRadius: 5,
              padding: '6px 8px', textAlign: 'center', border: `1px solid ${meta.color}20` }}>
              <div style={{ color: meta.color, fontSize: 15, fontWeight: 900 }}>{count}</div>
              <div style={{ color: '#2a2a48', fontSize: 9 }}>{meta.label}</div>
            </div>
          )
        })}
      </div>
      {suggestions.filter(s => s.action !== 'keep_manual').map(sug => {
        const meta = ACTION_META[sug.action] ?? ACTION_META.keep_manual
        return (
          <div key={sug.originalTask.id} style={{ display: 'flex', alignItems: 'center', gap: 8,
            padding: '5px 8px', borderBottom: '1px solid #0e0e1e' }}>
            <span style={{ fontSize: 11 }}>{meta.icon}</span>
            <span style={{ flex: 1, color: '#9ca3af', fontSize: 10, overflow: 'hidden',
              textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {sug.originalTask.name || sug.originalTask.id}
            </span>
            <span style={{ color: '#4b5568', fontSize: 9 }}>{sug.originalTask.type}</span>
            {sug.proposedJobType && (
              <code style={{ color: meta.color, fontSize: 9,
                background: `${meta.color}10`, padding: '1px 6px', borderRadius: 3 }}>
                {sug.proposedJobType}
              </code>
            )}
          </div>
        )
      })}
    </div>
  )
}

function FteDetail({ snap }: { snap: Snap }) {
  const perTask = snap.fte.perTask.filter(t => t.fteSaving > 0)
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, marginBottom: 10 }}>
        {[
          { label: 'Baseline FTE/mo',  value: snap.fte.totalBaselineFte.toFixed(2),  color: '#6b7280' },
          { label: 'Simulated FTE/mo', value: snap.fte.totalSimulatedFte.toFixed(2), color: '#4c9eff' },
          { label: 'Annual saving',    value: `${snap.fte.annualisedFteSaving.toFixed(1)} FTE`, color: '#22c55e' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: '#0c0c1e', borderRadius: 5,
            padding: '6px 8px', textAlign: 'center', border: `1px solid ${color}20` }}>
            <div style={{ color, fontSize: 13, fontWeight: 900 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 9 }}>{label}</div>
          </div>
        ))}
      </div>
      {perTask.slice(0,8).map(t => {
        const savePct = t.baselineFte > 0 ? Math.round((t.fteSaving / t.baselineFte) * 100) : 0
        return (
          <div key={t.taskId} style={{ marginBottom: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
              <span style={{ color: '#6b7280', fontSize: 10, overflow: 'hidden',
                textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '70%' }}>
                {t.taskName}
              </span>
              <span style={{ color: '#00d4aa', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
                {t.fteSaving.toFixed(2)} FTE/mo
              </span>
            </div>
            <div style={{ height: 4, background: '#1a1a30', borderRadius: 2 }}>
              <div style={{ width: `${savePct}%`, height: '100%',
                background: '#00d4aa', borderRadius: 2 }}/>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function CostDetail({ snap }: { snap: Snap }) {
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, marginBottom: 10 }}>
        {[
          { label: 'Zero-cost (existing SP)',  value: snap.linked,      color: '#22c55e' },
          { label: 'Config needed (review)',   value: snap.reviewCount, color: '#eab308' },
          { label: 'New build required',       value: snap.newCount,    color: '#ef4444' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: '#0c0c1e', borderRadius: 5,
            padding: '6px 8px', textAlign: 'center', border: `1px solid ${color}20` }}>
            <div style={{ color, fontSize: 15, fontWeight: 900 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 9 }}>{label}</div>
          </div>
        ))}
      </div>
      <div style={{ background: '#0c0c1e', borderRadius: 6, padding: '8px 10px',
        border: '1px solid #1e1e38', marginBottom: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ color: '#6b7280', fontSize: 10 }}>Engineering estimate</span>
          <span style={{ color: '#f97316', fontSize: 12, fontWeight: 700 }}>
            {snap.buildCostDays} days · {money(snap.buildCostGBP)}
          </span>
        </div>
        <div style={{ color: '#2a2a48', fontSize: 9 }}>
          {snap.reviewCount + snap.newCount} tasks × {BUILD_DAYS_PER_SP} days/task @ £{DAILY_COST_FTE}/day
        </div>
      </div>
      <div style={{ color: '#4b5568', fontSize: 10, lineHeight: 1.6 }}>
        Break-even: <span style={{ color: '#eab308', fontWeight: 700 }}>
          {snap.breakEvenMos.toFixed(1)} months
        </span> — then pure FTE saving accrues.
      </div>
    </div>
  )
}

function ScaleDetail({ snap }: { snap: Snap }) {
  const maxSave = Math.max(...snap.fte.perMarket.map(m => m.fteSaving))
  return (
    <div style={{ marginTop: 8 }}>
      {snap.fte.perMarket.map(m => {
        const pctBar = maxSave > 0 ? Math.round((m.fteSaving / maxSave) * 100) : 0
        return (
          <div key={m.market} style={{ marginBottom: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
              <span style={{ color: '#9ca3af', fontSize: 10 }}>{m.market}</span>
              <span style={{ color: '#00d4aa', fontSize: 10, fontWeight: 700 }}>
                {m.fteSaving.toFixed(2)} FTE/mo
              </span>
            </div>
            <div style={{ height: 5, background: '#1a1a30', borderRadius: 3 }}>
              <div style={{ width: `${pctBar}%`, height: '100%',
                background: 'linear-gradient(90deg,#4c9eff,#00d4aa)', borderRadius: 3 }}/>
            </div>
          </div>
        )
      })}
      <div style={{ marginTop: 8, padding: '6px 10px', background: '#0c0c1e',
        borderRadius: 5, border: '1px solid #1e1e38' }}>
        <span style={{ color: '#6b7280', fontSize: 10 }}>7-market total: </span>
        <span style={{ color: '#4c9eff', fontSize: 12, fontWeight: 900 }}>
          {snap.allMarketFte.toFixed(1)} FTE/mo
        </span>
        <span style={{ color: '#4b5568', fontSize: 10 }}> = {(snap.allMarketFte * 12).toFixed(0)} FTE/yr</span>
      </div>
    </div>
  )
}

function CycleDetail({ snap }: { snap: Snap }) {
  const ct = snap.ct
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, marginBottom: 10 }}>
        {[
          { label: 'Min (happy path)',  value: formatDuration(ct.minMins),  color: '#22c55e' },
          { label: 'Avg cycle time',    value: formatDuration(ct.avgMins),  color: '#4c9eff' },
          { label: 'Max (critical)',    value: formatDuration(ct.maxMins),  color: '#ef4444' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: '#0c0c1e', borderRadius: 5,
            padding: '6px 8px', textAlign: 'center', border: `1px solid ${color}20` }}>
            <div style={{ color, fontSize: 12, fontWeight: 900 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 9 }}>{label}</div>
          </div>
        ))}
      </div>
      {ct.bottlenecks.slice(0,5).map((b, i) => (
        <div key={b.taskId} style={{ display: 'flex', alignItems: 'center', gap: 8,
          padding: '5px 8px', borderBottom: '1px solid #0e0e1e' }}>
          <span style={{ color: '#ef4444', fontSize: 10, fontWeight: 800,
            minWidth: 16, fontFamily: 'monospace' }}>#{i+1}</span>
          <span style={{ flex: 1, color: '#9ca3af', fontSize: 10, overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.taskName}</span>
          <span style={{ color: '#f97316', fontSize: 10, fontWeight: 700 }}>
            {formatDuration(b.durationMins)}
          </span>
        </div>
      ))}
    </div>
  )
}

function SprintDetail({ items }: { items: SprintItem[] }) {
  const P_COLOR = { P1: '#ef4444', P2: '#eab308', P3: '#4b5568' }
  return (
    <div style={{ marginTop: 8 }}>
      {(['P1','P2','P3'] as const).map(p => {
        const group = items.filter(i => i.priority === p)
        if (!group.length) return null
        return (
          <div key={p} style={{ marginBottom: 8 }}>
            <div style={{ color: P_COLOR[p], fontSize: 9, fontWeight: 700,
              textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
              {p} ({group.length})
            </div>
            {group.map(item => (
              <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8,
                padding: '5px 8px', borderBottom: '1px solid #0e0e1e' }}>
                <span style={{ fontSize: 10 }}>{item.type === 'automate' ? '⚙️' : '🔗'}</span>
                <span style={{ flex: 1, color: '#9ca3af', fontSize: 10, overflow: 'hidden',
                  textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                {item.zeebeJobType && (
                  <code style={{ color: '#00d4aa', fontSize: 9,
                    background: 'rgba(0,212,170,0.08)', padding: '1px 6px', borderRadius: 3 }}>
                    {item.zeebeJobType}
                  </code>
                )}
                <span style={{ color: '#4b5568', fontSize: 9, flexShrink: 0 }}>{item.effort}</span>
                <span style={{ color: P_COLOR[p], fontSize: 9, fontWeight: 700, flexShrink: 0 }}>
                  {item.fteSaving.toFixed(2)} FTE/mo
                </span>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

function ToBEDetail({ snap, parsed: _parsed }: { snap: Snap; parsed: ParsedProcess }) {
  const converted = snap.suggestions.taskSuggestions.filter(
    s => s.action === 'automate' || s.action === 'call_activity'
  )
  const kept = snap.suggestions.taskSuggestions.filter(s => s.action === 'keep_manual')
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, marginBottom: 10 }}>
        {[
          { label: 'Tasks automated',   value: converted.length,    color: '#4c9eff' },
          { label: 'Tasks kept manual', value: kept.length,         color: '#6b7280' },
          { label: 'Projected STP',     value: `${snap.suggestions.stpLiftEstimate}%`, color: '#00d4aa' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: '#0c0c1e', borderRadius: 5,
            padding: '6px 8px', textAlign: 'center', border: `1px solid ${color}20` }}>
            <div style={{ color, fontSize: 13, fontWeight: 900 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 9 }}>{label}</div>
          </div>
        ))}
      </div>
      {converted.slice(0, 8).map(sug => (
        <div key={sug.originalTask.id} style={{ display: 'flex', alignItems: 'center', gap: 8,
          padding: '5px 8px', borderBottom: '1px solid #0e0e1e' }}>
          <span style={{ fontSize: 10 }}>{sug.action === 'automate' ? '🚀' : '🔗'}</span>
          <span style={{ flex: 1, color: '#9ca3af', fontSize: 10, overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {sug.originalTask.name || sug.originalTask.id}
          </span>
          <span style={{ color: '#4b5568', fontSize: 9 }}>{sug.originalTask.type} →</span>
          <span style={{ color: sug.action === 'automate' ? '#4c9eff' : '#9a6fff', fontSize: 9 }}>
            {sug.action === 'automate' ? 'serviceTask' : 'callActivity'}
          </span>
          {sug.proposedJobType && (
            <code style={{ color: '#00d4aa', fontSize: 9,
              background: 'rgba(0,212,170,0.08)', padding: '1px 6px', borderRadius: 3 }}>
              {sug.proposedJobType}
            </code>
          )}
        </div>
      ))}
    </div>
  )
}

// ── Build enriched steps with process-specific CoT ────────────────────────────
function buildSteps(snap: Snap, parsed: ParsedProcess, report: TaxonomyReport): AgentStep[] {
  const name   = parsed.name || parsed.id
  const lanes  = [...new Set(parsed.tasks.map(t => t.lane).filter(Boolean))]
  const gwCount = parsed.tasks.filter(t => t.type.includes('Gateway')).length

  const linkedMatches = report.matches.filter(m => m.suggestion === 'link').slice(0, 5)
  const reviewMatches = report.matches.filter(m => m.suggestion === 'review').slice(0, 3)
  const newMatches    = report.matches.filter(m => m.suggestion === 'new').slice(0, 3)

  const autoTasks  = snap.suggestions.taskSuggestions.filter(s => s.action === 'automate').slice(0, 4)
  const callTasks  = snap.suggestions.taskSuggestions.filter(s => s.action === 'call_activity').slice(0, 2)
  const topFte     = snap.fte.perTask.sort((a,b) => b.fteSaving - a.fteSaving).slice(0, 3)
  const bottleneck = snap.ct.bottlenecks[0]

  const baseSteps: Omit<AgentStep,'canAccept'>[] = [
    // ── ARIA ─────────────────────────────────────────────────────────────────
    {
      id: 'parse', agent: 'ARIA', icon: '🔍',
      intent: `Parse and map the structural anatomy of "${name}"`,
      thoughts: [
        `Ingesting "${parsed.fileName}" — XML parsed via browser DOMParser, multi-namespace normalised`,
        `Process ID: ${parsed.id} · Name: "${name}" · ${parsed.tasks.length} BPMN elements extracted`,
        `Work task inventory: ${snap.workTasks} tasks — ${snap.alreadyAuto} already carry zeebe:taskDefinition annotations`,
        `Lane structure: ${lanes.length ? lanes.map(l => `"${l}"`).join(', ') : 'no lanes defined (flat process)'}`,
        `Decision points: ${gwCount} gateway element${gwCount !== 1 ? 's' : ''} — ${gwCount > 3 ? 'high exception-handling complexity' : gwCount > 0 ? 'moderate branching' : 'linear process, no branching'}`,
        `Sequence flows: ${parsed.flows.length} — adjacency graph built for cycle time DFS traversal`,
        snap.alreadyAuto > 0
          ? `Existing automation: ${snap.alreadyAuto} Zeebe-annotated task(s) detected — will be preserved in to-be`
          : `No existing automation detected — greenfield automation candidate`,
      ],
      conclusion: `${snap.workTasks} work tasks · ${snap.alreadyAuto} auto · ${snap.manualCount} manual · ${lanes.length || 1} lane(s) · ${gwCount} gateways`,
      status: 'pending',
      badge: { label: `${snap.workTasks} tasks`, color: '#4c9eff' },
      detail: () => <ParseDetail parsed={parsed} snap={snap} />,
    },
    {
      id: 'reuse', agent: 'ARIA', icon: '♻️',
      intent: `Cross-reference all ${snap.workTasks} tasks in "${name}" against the JOC SP/connector/asset catalogue`,
      thoughts: [
        `Tokenising and scoring each work task name against the 35-entry JOC catalogue (SP001–SP015, connectors, assets)`,
        ...(linkedMatches.length > 0
          ? [`High-confidence matches (≥ 85%):`,
             ...linkedMatches.map(m => `  ✓ "${m.taskName}" → ${m.bestMatch?.id} "${m.bestMatch?.name}" at ${m.confidence}% confidence`)]
          : [`No high-confidence catalogue links — all tasks are new candidates`]),
        ...(reviewMatches.length > 0
          ? [`Plausible matches requiring SME review:`,
             ...reviewMatches.map(m => `  ? "${m.taskName}" → ${m.bestMatch?.id} at ${m.confidence}% — confirmation needed`)]
          : []),
        ...(newMatches.length > 0
          ? [`Unmatched — potential new catalogue entries:`,
             ...newMatches.map(m => `  + "${m.taskName}" — no catalogue equivalent; new SP/connector required`)]
          : []),
        `Overall reuse rate: ${snap.reuseRate}% — ${snap.reuseRate >= 70 ? 'strong foundation, prioritise wiring over building' : snap.reuseRate >= 40 ? 'moderate — balance reuse with targeted new-build' : 'low — significant new component investment required'}`,
      ],
      conclusion: `${snap.reuseRate}% reuse · ${snap.linked} link · ${snap.reviewCount} review · ${snap.newCount} new`,
      status: 'pending',
      badge: { label: `${snap.reuseRate}% reuse`, color: snap.reuseRate >= 70 ? '#22c55e' : snap.reuseRate >= 40 ? '#eab308' : '#ef4444' },
      detail: () => <ReuseDetail report={report} />,
    },
    {
      id: 'auto_level', agent: 'ARIA', icon: '⚙️',
      intent: `Determine the current and achievable automation level for "${name}"`,
      thoughts: [
        `Current state: ${snap.autoPct}% automated — ${snap.alreadyAuto} of ${snap.workTasks} work tasks are serviceTask/callActivity`,
        `Assessing each manual (userTask) step for automation candidacy based on catalogue linkage and task type…`,
        ...(autoTasks.length > 0
          ? [`Recommend serviceTask conversion:`,
             ...autoTasks.map(s => `  🚀 "${s.originalTask.name}" → serviceTask${s.proposedJobType ? ` (job: ${s.proposedJobType})` : ''}`)]
          : [`No direct serviceTask conversions identified`]),
        ...(callTasks.length > 0
          ? [`Recommend callActivity (sub-process reuse):`,
             ...callTasks.map(s => `  🔗 "${s.originalTask.name}" → callActivity`)]
          : []),
        `Post-automation residual: ${snap.workTasks - snap.alreadyAuto - snap.automateCount - snap.callCount} manual steps retained`,
        `Automation ceiling: ${snap.potentialAutoPct}% → STP lift projection: ${snap.suggestions.stpLiftEstimate}%`,
      ],
      conclusion: `${snap.autoPct}% today → ${snap.potentialAutoPct}% potential · ${snap.automateCount + snap.callCount} conversions available`,
      status: 'pending',
      badge: { label: `+${snap.potentialAutoPct - snap.autoPct}pp uplift`, color: '#00d4aa' },
      detail: () => <AutoDetail snap={snap} report={report} />,
    },
    {
      id: 'fte', agent: 'ARIA', icon: '💰',
      intent: `Quantify the FTE saving achievable in "${name}" if all approved automation is implemented`,
      thoughts: [
        `FTE model: ${PRODUCTIVE_MINS.toLocaleString()} productive minutes/FTE/month (7.5h × 21 working days)`,
        `Default assumptions: 10 min/transaction, 1,000 tx/month per task (adjust in FTE Simulator for actuals)`,
        `Baseline (current state): ${snap.fte.totalBaselineFte.toFixed(2)} FTE/month for ${snap.workTasks} manually-touched tasks`,
        ...(topFte.length > 0
          ? [`Top FTE-saving opportunities:`,
             ...topFte.map(t => `  💰 "${t.taskName}" — saves ${t.fteSaving.toFixed(2)} FTE/mo (${t.baselineFte.toFixed(2)} → ${t.simulatedFte.toFixed(2)})`)]
          : []),
        `Post-automation: ${snap.fte.totalSimulatedFte.toFixed(2)} FTE/month residual (monitoring + manual exceptions)`,
        `Net saving: ${snap.fte.totalFteSaving.toFixed(2)} FTE/month = ${snap.fte.annualisedFteSaving.toFixed(1)} FTE/year`,
        `Break-even: ${snap.breakEvenMos.toFixed(1)} months assuming 3 FTE-month build cost`,
      ],
      conclusion: `${snap.fte.totalFteSaving.toFixed(2)} FTE/mo saving · ${snap.fte.annualisedFteSaving.toFixed(1)} FTE/yr · break-even ${snap.breakEvenMos.toFixed(1)} months`,
      status: 'pending',
      badge: { label: `${snap.fte.annualisedFteSaving.toFixed(1)} FTE/yr`, color: '#9a6fff' },
      detail: () => <FteDetail snap={snap} />,
    },
    {
      id: 'cost', agent: 'ARIA', icon: '🏗️',
      intent: `Estimate engineering cost to build automation components for "${name}"`,
      thoughts: [
        `Cost breakdown:`,
        `  ✓ ${snap.linked} tasks linked to existing catalogue → £0 build cost, configuration only`,
        snap.reviewCount > 0
          ? `  ? ${snap.reviewCount} task(s) need SME review but likely reuse existing SPs → minimal config`
          : `  No review-category tasks`,
        snap.newCount > 0
          ? `  + ${snap.newCount} task(s) have no catalogue match → new Zeebe worker per task`
          : `  No new-build tasks — all catalogue reuse`,
        `Build estimate: ${snap.newSpNeeded} new component(s) × ${BUILD_DAYS_PER_SP} days = ${snap.buildCostDays} engineering days`,
        `Indicative cost at £${DAILY_COST_FTE}/day: ${money(snap.buildCostGBP)}`,
        snap.buildCostDays <= 10
          ? `Fits in 1 sprint`
          : snap.buildCostDays <= 30
          ? `2–3 sprint commitment — recommend phased P1 → P2 delivery`
          : `Multi-sprint programme — break into quarterly milestones`,
      ],
      conclusion: `${snap.buildCostDays} days · ${money(snap.buildCostGBP)} · ${snap.newSpNeeded} new components · break-even ${snap.breakEvenMos.toFixed(1)} mo`,
      status: 'pending',
      badge: { label: `${money(snap.buildCostGBP)} build`, color: '#f97316' },
      detail: () => <CostDetail snap={snap} />,
    },
    {
      id: 'cycle', agent: 'ARIA', icon: '⏱',
      intent: `Analyse the end-to-end cycle time and critical path for "${name}"`,
      thoughts: [
        `DFS path enumeration across ${parsed.flows.length} sequence flows (max 64 paths)`,
        `${snap.ct.allPaths.length} executable path(s) identified`,
        `Happy path (shortest): ${formatDuration(snap.ct.minMins)}`,
        `Critical path (longest): ${formatDuration(snap.ct.maxMins)} — this drives the SLA`,
        `Average cycle time: ${formatDuration(snap.ct.avgMins)}`,
        ...(bottleneck
          ? [`Primary bottleneck: "${bottleneck.taskName}" — ${formatDuration(bottleneck.durationMins)} · appears on ${bottleneck.appearsInPaths} path(s)`,
             `Automating this task reduces critical path by up to ${formatDuration(bottleneck.durationMins)}`]
          : [`No significant bottleneck — tasks are evenly distributed`]),
      ],
      conclusion: `Min ${formatDuration(snap.ct.minMins)} · Max ${formatDuration(snap.ct.maxMins)} · ${snap.ct.bottlenecks.length} bottleneck(s)`,
      status: 'pending',
      badge: { label: `Max ${formatDuration(snap.ct.maxMins)}`, color: '#eab308' },
      detail: () => <CycleDetail snap={snap} />,
    },
    {
      id: 'scale', agent: 'ARIA', icon: '🌍',
      intent: `Extrapolate the FTE impact of automating "${name}" across all 7 HSBC markets`,
      thoughts: [
        `Process operates across: SGH · UK · HK · MYH · HASE · MX · FD`,
        `Applying JOC market volume weights to ${snap.fte.totalFteSaving.toFixed(2)} FTE/month single-market saving:`,
        ...snap.fte.perMarket.map(m => `  ${m.market} (${Math.round(m.weight * 100)}%): ${m.fteSaving.toFixed(2)} FTE/mo`),
        `Aggregate: ${snap.allMarketFte.toFixed(2)} FTE/month = ${(snap.allMarketFte * 12).toFixed(1)} FTE/year`,
        `Contribution to 1,400 FTE Sep 2026 target: ~${Math.round((snap.allMarketFte * 12) / 14 * 10) / 10}% of annual goal`,
      ],
      conclusion: `${snap.allMarketFte.toFixed(1)} FTE/mo portfolio-wide · ${(snap.allMarketFte * 12).toFixed(0)} FTE/yr at scale`,
      status: 'pending',
      badge: { label: `${snap.allMarketFte.toFixed(1)} FTE/mo @ scale`, color: '#4c9eff' },
      detail: () => <ScaleDetail snap={snap} />,
    },
    {
      id: 'sprint', agent: 'ARIA', icon: '📋',
      intent: `Generate a ROI-ranked sprint backlog for "${name}" automation programme`,
      thoughts: [
        `Sorting ${snap.sprintItems.length} automatable tasks by monthly FTE saving`,
        `P1 (≥ 0.5 FTE/mo): ${snap.sprintItems.filter(s => s.priority === 'P1').length} tasks — schedule now`,
        `P2 (0.2–0.5 FTE/mo): ${snap.sprintItems.filter(s => s.priority === 'P2').length} tasks — next sprint`,
        `P3 (< 0.2 FTE/mo): ${snap.sprintItems.filter(s => s.priority === 'P3').length} tasks — defer`,
        `Combined P1+P2 saving: ${snap.sprintItems.filter(s => s.priority !== 'P3').reduce((a,b)=>a+b.fteSaving,0).toFixed(2)} FTE/month`,
        `Governance flag: ${snap.reviewCount} task(s) need SME catalogue confirmation before sprint inclusion`,
        `ARIA assessment complete. Handing off to JOCA-2 FORGE to generate the to-be BPMN…`,
      ],
      conclusion: `${snap.sprintItems.filter(s => s.priority !== 'P3').length} sprint items · ${snap.sprintItems.filter(s => s.priority === 'P3').length} deferred · handoff to JOCA-2 FORGE`,
      status: 'pending',
      badge: { label: 'Handoff → FORGE', color: '#00d4aa' },
      detail: () => <SprintDetail items={snap.sprintItems} />,
    },

    // ── FORGE ─────────────────────────────────────────────────────────────────
    {
      id: 'tobe_gen', agent: 'FORGE', icon: '✨',
      intent: `Generate an optimised to-be BPMN for "${name}" implementing ARIA-approved recommendations`,
      thoughts: [
        `Receiving approved recommendations from JOCA-1 ARIA: ${snap.automateCount} userTask→serviceTask, ${snap.callCount} →callActivity`,
        `Reading as-is structure from "${parsed.fileName}" — ${parsed.tasks.length} elements, ${parsed.flows.length} flows`,
        ...(autoTasks.length > 0
          ? autoTasks.map(s => `  Converting "${s.originalTask.name}" → serviceTask with zeebe:taskDefinition type="${s.proposedJobType ?? s.match.bestMatch?.id ?? 'tbd'}"`)
          : [`No direct serviceTask conversions to apply`]),
        ...(callTasks.length > 0
          ? callTasks.map(s => `  Converting "${s.originalTask.name}" → callActivity`)
          : []),
        `Preserving: all sequence flows · gateway conditions · lane assignments · boundary events`,
        `Injecting zeebe:taskDefinition annotations with calledElement process IDs where applicable`,
        `Output: "${snap.suggestions.filename}" — valid .bpmn file, ready to review in Camunda Modeler`,
      ],
      conclusion: `To-be BPMN generated · ${snap.automateCount + snap.callCount} tasks converted · ${snap.suggestions.stpLiftEstimate}% projected STP`,
      status: 'pending',
      badge: { label: 'BPMN ready', color: '#00d4aa' },
      detail: () => <ToBEDetail snap={snap} parsed={parsed} />,
    },
    {
      id: 'validate', agent: 'FORGE', icon: '🧑‍💼',
      intent: `Present findings to process owner for human-in-the-loop validation before sprint commitment`,
      thoughts: [
        `JOCA-1 ARIA + JOCA-2 FORGE pipeline complete for "${name}"`,
        `Summary: ${snap.reuseRate}% reuse · ${snap.potentialAutoPct}% automation ceiling · ${snap.fte.annualisedFteSaving.toFixed(1)} FTE/yr saving · ${money(snap.buildCostGBP)} build cost`,
        `Questions requiring process owner sign-off:`,
        `  1. Do the ${snap.linked} matched SP IDs correctly represent the business intent?`,
        snap.reviewCount > 0
          ? `  2. Review tasks: "${reviewMatches.map(m => m.taskName).join('", "')}" — correctly proposed?`
          : `  2. No review tasks — all tasks fully matched`,
        `  3. Are there compliance, 4-eyes or regulatory steps that MUST remain manual?`,
        `  4. Does the 1,000 tx/month, 10 min/task default assumption match actual volumes?`,
        `  5. Review downloaded BPMN in Camunda Modeler — confirm business rules intact`,
        `Accept → commit sprint backlog · Reject → route to manual assessment tools`,
      ],
      conclusion: 'Awaiting process owner validation · accept = sprint committed · reject = manual override',
      status: 'pending',
      badge: { label: 'Human review', color: '#eab308' },
    },

    // ── NEXUS ─────────────────────────────────────────────────────────────────
    {
      id: 'nexus_load', agent: 'NEXUS', icon: '💾',
      intent: `Persist the complete process master data model for "${name}" to the JOC Process Repository`,
      thoughts: [
        `JOCA-3 NEXUS activated — custodian of the JOC Process Master Data Repository`,
        `Preparing persistence payload for "${name}" (process ID: ${parsed.id})`,
        `Cataloguing ${parsed.tasks.length} BPMN elements (${snap.workTasks} work tasks, ${snap.alreadyAuto} already automated)`,
        `Wiring ${snap.linked} catalogue SP reference${snap.linked !== 1 ? 's' : ''} — cross-process reuse map will update`,
        ...(linkedMatches.length > 0
          ? linkedMatches.map(m => `  ↗ "${m.taskName}" links to ${m.bestMatch?.id} at ${m.confidence}% confidence`)
          : [`  No catalogue SP links — all elements are new candidates`]),
        `Capturing ${parsed.flows.length} sequence flows — structural topology preserved for future diff analysis`,
        `Snapshotting ARIA metrics: ${snap.reuseRate}% reuse · ${snap.potentialAutoPct}% auto ceiling · ${snap.fte.annualisedFteSaving.toFixed(1)} FTE/yr · ${money(snap.buildCostGBP)} build cost`,
        `Repository record: process_type = as_is · version auto-incremented · loaded_by = JOCA-3 NEXUS`,
        `Accept below to commit to the Process Repository → view in 🗄 Process Data tab`,
      ],
      conclusion: `Ready to persist ${parsed.tasks.length} elements + ${parsed.flows.length} flows for "${name}"`,
      status: 'pending',
      badge: { label: 'Persist to DB', color: '#4c9eff' },
      detail: () => <NexusDetail snap={snap} parsed={parsed} />,
    },
  ]
  const ACCEPT_STEPS = new Set(['reuse','auto_level','fte','cost','cycle','scale','sprint','tobe_gen','nexus_load'])
  return baseSteps.map(s => ({ ...s, canAccept: ACCEPT_STEPS.has(s.id) })) as AgentStep[]
}

// ── NexusDetail ── preview of what will be persisted ─────────────────────────
function NexusDetail({ snap, parsed }: { snap: Snap; parsed: ParsedProcess }) {
  const typeGroups: Record<string, number> = {}
  for (const t of parsed.tasks) typeGroups[t.type] = (typeGroups[t.type] ?? 0) + 1
  const linked = snap.suggestions.taskSuggestions.filter(s => s.match?.bestMatch).length
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, marginBottom: 10 }}>
        {[
          { label: 'Elements',   value: parsed.tasks.length,  color: '#4c9eff' },
          { label: 'Flows',      value: parsed.flows.length,  color: '#2a2a48' },
          { label: 'SP links',   value: linked,               color: '#00d4aa' },
          { label: 'As-is v?+1', value: 'auto',               color: '#9a6fff' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: '#0c0c1e', borderRadius: 5,
            padding: '5px 8px', textAlign: 'center', border: `1px solid ${color}20` }}>
            <div style={{ color, fontSize: 14, fontWeight: 900 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 9 }}>{label}</div>
          </div>
        ))}
      </div>
      <div style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700,
        textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 5 }}>Element breakdown</div>
      {Object.entries(typeGroups).map(([type, count]) => (
        <div key={type} style={{ display: 'flex', justifyContent: 'space-between',
          padding: '3px 6px', borderBottom: '1px solid #0e0e18' }}>
          <span style={{ color: '#6b7280', fontSize: 10 }}>{type}</span>
          <span style={{ color: '#4b5568', fontSize: 10, fontWeight: 700 }}>×{count}</span>
        </div>
      ))}
      <div style={{ marginTop: 8, padding: '6px 8px', background: 'rgba(76,158,255,0.06)',
        borderRadius: 5, border: '1px solid rgba(76,158,255,0.15)', fontSize: 10, color: '#4b5568' }}>
        💾 Accepts this step to commit to the JOC Process Repository.
        View all stored processes in the <strong style={{ color: '#4c9eff' }}>🗄 Process Data</strong> tab.
      </div>
    </div>
  )
}

// ── StepCard ───────────────────────────────────────────────────────────────────
function StepCard({ step, visibleThoughts, decision, onDecide }:
  { step: AgentStep; visibleThoughts: number;
    decision?: 'accepted' | 'skipped' | null
    onDecide?: (d: 'accepted' | 'skipped' | null) => void }) {
  const agent      = AGENT_CATALOGUE[step.agent]
  const agentColor = agent.color
  const isAccepted = decision === 'accepted'

  return (
    <div style={{ marginBottom: 10,
      border: `1px solid ${step.status === 'running' ? `${agentColor}40` : isAccepted ? 'rgba(34,197,94,0.3)' : '#1e1e38'}`,
      borderRadius: 8, overflow: 'hidden',
      boxShadow: step.status === 'running' ? `0 0 14px ${agentColor}18` : isAccepted ? '0 0 8px rgba(34,197,94,0.08)' : 'none',
      transition: 'box-shadow 0.3s, border-color 0.3s' }}>

      {/* Header */}
      <div style={{ padding: '9px 13px', background: step.status === 'running' ? '#0e0e22' : '#0a0a18',
        display: 'flex', alignItems: 'center', gap: 10 }}>
        {step.status === 'pending' && (
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#1e1e38', flexShrink: 0 }}/>
        )}
        {step.status === 'running' && (
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: agentColor,
            flexShrink: 0, animation: 'ripple 1.2s ease-in-out infinite' }}/>
        )}
        {step.status === 'done' && !isAccepted && (
          <span style={{ color: '#22c55e', fontSize: 11, flexShrink: 0, fontWeight: 900 }}>✓</span>
        )}
        {step.status === 'done' && isAccepted && (
          <span style={{ fontSize: 11, flexShrink: 0 }}>✅</span>
        )}

        <span style={{ fontSize: 13, flexShrink: 0 }}>{step.icon}</span>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 2 }}>
            <span style={{ color: agentColor, fontSize: 8, fontWeight: 900,
              textTransform: 'uppercase', letterSpacing: '0.12em',
              background: `${agentColor}12`, padding: '1px 7px', borderRadius: 4,
              border: `1px solid ${agentColor}28`, flexShrink: 0 }}>
              {agent.id} {agent.name}
            </span>
            <span style={{ color: '#2a2a48', fontSize: 8, textTransform: 'uppercase',
              letterSpacing: '0.06em', fontWeight: 700 }}>INTENT</span>
          </div>
          <div style={{ color: step.status === 'pending' ? '#4b5568' : '#e2e8f0',
            fontSize: 11, fontWeight: 600, fontFamily: 'Inter,sans-serif',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {step.intent}
          </div>
        </div>

        {step.status === 'done' && step.badge && (
          <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 9px', borderRadius: 8,
            color: step.badge.color, background: `${step.badge.color}15`,
            border: `1px solid ${step.badge.color}30`, flexShrink: 0,
            fontFamily: 'Inter,sans-serif', whiteSpace: 'nowrap' }}>
            {step.badge.label}
          </span>
        )}
      </div>

      {/* Chain of thought */}
      {(step.status === 'running' || step.status === 'done') && visibleThoughts > 0 && (
        <div style={{ padding: '8px 13px 4px', background: '#08081a',
          borderTop: '1px solid #10101e' }}>
          <div style={{ color: '#1e1e38', fontSize: 8, fontWeight: 900,
            textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 5 }}>
            Chain of Thought
          </div>
          {step.thoughts.slice(0, visibleThoughts).map((t, i) => (
            <div key={i} style={{ display: 'flex', gap: 7, marginBottom: 4,
              opacity: i < visibleThoughts - 1 ? 0.7 : 1 }}>
              <span style={{ color: agentColor, fontSize: 10, marginTop: 1, flexShrink: 0 }}>›</span>
              <span style={{ color: '#6b7280', fontSize: 10, lineHeight: 1.5,
                fontFamily: 'Inter,sans-serif' }}>{t}</span>
            </div>
          ))}
        </div>
      )}

      {/* Conclusion */}
      {step.status === 'done' && (
        <div style={{ padding: '6px 13px', background: 'rgba(34,197,94,0.03)',
          borderTop: '1px solid #10101e', display: 'flex', alignItems: 'center', gap: 7 }}>
          <span style={{ color: '#2a2a48', fontSize: 8, fontWeight: 900,
            textTransform: 'uppercase', letterSpacing: '0.1em', flexShrink: 0 }}>CONCLUSION</span>
          <span style={{ color: '#6b7280', fontSize: 10, fontFamily: 'Inter,sans-serif' }}>
            {step.conclusion}
          </span>
        </div>
      )}

      {/* Inline detail panel (collapsed by default) */}
      {step.status === 'done' && step.detail && (
        <DetailPanel>{step.detail()}</DetailPanel>
      )}

      {/* ── Accept / Skip decision bar ── */}
      {step.status === 'done' && step.canAccept && (
        <div style={{ padding: '7px 13px', borderTop: '1px solid #10101e',
          display: 'flex', alignItems: 'center', gap: 8,
          background: isAccepted ? 'rgba(34,197,94,0.04)' : 'transparent' }}>
          {!decision && (
            <>
              <span style={{ color: '#2a2a48', fontSize: 9, textTransform: 'uppercase',
                letterSpacing: '0.06em', fontWeight: 600, flexShrink: 0 }}>
                Add to sprint plan?
              </span>
              <button onClick={() => onDecide?.('accepted')}
                style={{ padding: '3px 12px', background: 'rgba(34,197,94,0.12)',
                  border: '1px solid rgba(34,197,94,0.35)', color: '#22c55e',
                  borderRadius: 5, cursor: 'pointer', fontSize: 10, fontWeight: 700 }}>
                ✓ Accept
              </button>
              <button onClick={() => onDecide?.('skipped')}
                style={{ padding: '3px 10px', background: 'transparent',
                  border: '1px solid #1e1e38', color: '#4b5568',
                  borderRadius: 5, cursor: 'pointer', fontSize: 10 }}>
                Skip
              </button>
            </>
          )}
          {decision === 'accepted' && (
            <>
              <span style={{ color: '#22c55e', fontSize: 10, fontWeight: 700 }}>
                ✅ Accepted — added to sprint plan
              </span>
              <button onClick={() => onDecide?.(null)}
                style={{ marginLeft: 'auto', padding: '2px 8px', background: 'transparent',
                  border: '1px solid #1e1e38', color: '#4b5568', borderRadius: 4,
                  cursor: 'pointer', fontSize: 9 }}>
                Undo
              </button>
            </>
          )}
          {decision === 'skipped' && (
            <>
              <span style={{ color: '#4b5568', fontSize: 10 }}>— Skipped</span>
              <button onClick={() => onDecide?.('accepted')}
                style={{ marginLeft: 'auto', padding: '2px 10px', background: 'transparent',
                  border: '1px solid rgba(34,197,94,0.3)', color: '#22c55e', borderRadius: 4,
                  cursor: 'pointer', fontSize: 9 }}>
                ↺ Accept
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// ── Sprint Plan Tray (live accumulator shown at the bottom of the run view) ────
function SprintTray({ snap, decisions, nexusSave, nexusUuid, parsed }: {
  snap: Snap
  decisions: Record<string, 'accepted' | 'skipped'>
  nexusSave: 'idle'|'saving'|'saved'|'error'
  nexusUuid: string|null
  parsed: ParsedProcess
}) {
  const [open, setOpen] = useState(true)
  const [commitSave, setCommitSave] = useState<'idle'|'saving'|'saved'|'error'>('idle')
  const acc  = (id: string) => decisions[id] === 'accepted'

  const sprintItems   = acc('sprint') ? snap.sprintItems.filter(s => s.priority !== 'P3') : []
  const fteSaving     = acc('fte')     ? snap.fte.annualisedFteSaving : null
  const buildCost     = acc('cost')    ? snap.buildCostGBP : null
  const portfolioFte  = acc('scale')   ? snap.allMarketFte : null
  const bpmnReady     = acc('tobe_gen')

  const totalAccepted = Object.values(decisions).filter(d => d === 'accepted').length
  if (totalAccepted === 0) return null

  const sprintFteMo   = sprintItems.reduce((a, b) => a + b.fteSaving, 0)
  const P_COLOR       = { P1: '#ef4444', P2: '#eab308' } as Record<string, string>

  return (
    <div style={{ flexShrink: 0, borderTop: '2px solid rgba(34,197,94,0.25)',
      background: '#07071a' }}>

      {/* Tray header toggle */}
      <button onClick={() => setOpen(o => !o)}
        style={{ width: '100%', padding: '7px 14px', background: 'transparent', border: 'none',
          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7, textAlign: 'left' }}>
        <span style={{ fontSize: 12 }}>📋</span>
        <span style={{ color: '#22c55e', fontSize: 10, fontWeight: 800 }}>Sprint Plan</span>
        <span style={{ color: '#4b5568', fontSize: 9 }}>
          {totalAccepted} assessment{totalAccepted !== 1 ? 's' : ''} accepted
        </span>
        {sprintItems.length > 0 && (
          <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 8,
            color: '#22c55e', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)' }}>
            {sprintItems.length} items · {sprintFteMo.toFixed(2)} FTE/mo
          </span>
        )}
        {fteSaving !== null && (
          <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 8,
            color: '#9a6fff', background: 'rgba(154,111,255,0.1)', border: '1px solid rgba(154,111,255,0.25)' }}>
            {fteSaving.toFixed(1)} FTE/yr
          </span>
        )}
        {buildCost !== null && (
          <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 8,
            color: '#f97316', background: 'rgba(249,115,22,0.1)', border: '1px solid rgba(249,115,22,0.25)' }}>
            {money(buildCost)} build
          </span>
        )}
        {bpmnReady && (
          <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 8,
            color: '#00d4aa', background: 'rgba(0,212,170,0.1)', border: '1px solid rgba(0,212,170,0.25)' }}>
            ⚡ BPMN ready
          </span>
        )}
        {nexusSave === 'saving' && (
          <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 8,
            color: '#4c9eff', background: 'rgba(76,158,255,0.1)', border: '1px solid rgba(76,158,255,0.25)' }}>
            💾 Saving to repository…
          </span>
        )}
        {nexusSave === 'saved' && (
          <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 8,
            color: '#22c55e', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)' }}
            title={nexusUuid ?? undefined}>
            ✅ Saved to repository
          </span>
        )}
        {nexusSave === 'error' && (
          <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 8,
            color: '#fca5a5', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
            ⚠️ DB not reachable
          </span>
        )}
        <span style={{ marginLeft: 'auto', color: '#2a2a48', fontSize: 9 }}>{open ? '▼' : '▲'}</span>
      </button>

      {open && (
        <div style={{ padding: '0 14px 12px', borderTop: '1px solid #10101e',
          maxHeight: 280, overflowY: 'auto' }}>

          {/* Metrics grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, margin: '8px 0 10px' }}>
            {[
              { label: 'Sprint items',    value: sprintItems.length > 0 ? String(sprintItems.length) : '—', color: '#22c55e',  ok: sprintItems.length > 0 },
              { label: 'Annual FTE save', value: fteSaving    !== null ? `${fteSaving.toFixed(1)} FTE`  : '—', color: '#9a6fff',  ok: fteSaving !== null },
              { label: 'Build cost',      value: buildCost    !== null ? money(buildCost)                : '—', color: '#f97316',  ok: buildCost !== null },
              { label: 'Portfolio FTE/mo',value: portfolioFte !== null ? portfolioFte.toFixed(1)          : '—', color: '#4c9eff',  ok: portfolioFte !== null },
            ].map(({ label, value, color, ok }) => (
              <div key={label} style={{ background: ok ? '#0c0c1e' : '#0a0a14', borderRadius: 5,
                padding: '5px 8px', textAlign: 'center', border: `1px solid ${ok ? color + '22' : '#1e1e38'}` }}>
                <div style={{ color: ok ? color : '#2a2a48', fontSize: 13, fontWeight: 900 }}>{value}</div>
                <div style={{ color: '#2a2a48', fontSize: 9 }}>{label}</div>
              </div>
            ))}
          </div>

          {/* Sprint item list */}
          {sprintItems.length > 0 ? (
            <>
              <div style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700, textTransform: 'uppercase',
                letterSpacing: '0.06em', marginBottom: 6 }}>Committed Items</div>
              {(['P1','P2'] as const).map(p => {
                const group = sprintItems.filter(i => i.priority === p)
                if (!group.length) return null
                return (
                  <div key={p} style={{ marginBottom: 7 }}>
                    <div style={{ color: P_COLOR[p], fontSize: 9, fontWeight: 700,
                      marginBottom: 3 }}>{p} ({group.length})</div>
                    {group.map(item => (
                      <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 6,
                        padding: '4px 8px', background: '#0a0a14',
                        border: `1px solid ${P_COLOR[p]}15`, borderRadius: 4, marginBottom: 2 }}>
                        <span style={{ fontSize: 9 }}>{item.type === 'automate' ? '⚙️' : '🔗'}</span>
                        <span style={{ flex: 1, color: '#9ca3af', fontSize: 10, overflow: 'hidden',
                          textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                        {item.zeebeJobType && (
                          <code style={{ color: '#00d4aa', fontSize: 8,
                            background: 'rgba(0,212,170,0.08)', padding: '1px 5px', borderRadius: 3 }}>
                            {item.zeebeJobType}
                          </code>
                        )}
                        <span style={{ color: P_COLOR[p], fontSize: 9, fontWeight: 700, flexShrink: 0 }}>
                          {item.fteSaving.toFixed(2)} FTE/mo
                        </span>
                      </div>
                    ))}
                  </div>
                )
              })}
              <div style={{ marginTop: 6, padding: '5px 8px', background: 'rgba(34,197,94,0.06)',
                borderRadius: 5, border: '1px solid rgba(34,197,94,0.15)',
                display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#4b5568', fontSize: 10 }}>Total sprint unlock</span>
                <span style={{ color: '#22c55e', fontSize: 11, fontWeight: 800 }}>
                  {sprintFteMo.toFixed(2)} FTE/mo
                  {fteSaving !== null ? ` · ${fteSaving.toFixed(1)} FTE/yr` : ''}
                </span>
              </div>

              {/* ── Commit to Sprint Plan button ─────────────────────────── */}
              <button
                disabled={commitSave === 'saving' || commitSave === 'saved'}
                onClick={async () => {
                  setCommitSave('saving')
                  try {
                    const CUR_SPRINT = 2  // Mar 2 2026 — sprint index 2
                    const items = sprintItems.map(si => ({
                      task_id:            si.id,
                      task_title:         si.title,
                      task_type:          si.type,
                      priority:           si.priority,
                      mvp_phase:          (si.priority === 'P1' ? 1 : 2) as 1|2,
                      sprint_start_idx:   si.priority === 'P1' ? CUR_SPRINT     : CUR_SPRINT + 2,
                      sprint_end_idx:     si.priority === 'P1' ? CUR_SPRINT + 3 : CUR_SPRINT + 5,
                      fte_saving_monthly: si.fteSaving,
                      zeebe_job_type:     si.zeebeJobType,
                    }))
                    await commitSprintPlan({
                      process_uuid:  nexusUuid,
                      journey_id:    parsed.id,
                      journey_name:  parsed.name ?? parsed.fileName ?? parsed.id,
                      process_name:  parsed.fileName ?? parsed.id,
                      market:        'SGH',
                      pod:           'Pod-Alpha',
                      items,
                    })
                    setCommitSave('saved')
                  } catch {
                    setCommitSave('error')
                  }
                }}
                style={{
                  marginTop: 8, width: '100%', padding: '8px 0',
                  background: commitSave === 'saved'  ? 'rgba(34,197,94,0.12)'
                            : commitSave === 'error'  ? 'rgba(239,68,68,0.1)'
                            : commitSave === 'saving' ? 'rgba(76,158,255,0.08)'
                            : 'rgba(0,212,170,0.1)',
                  border: `1px solid ${
                    commitSave === 'saved'  ? 'rgba(34,197,94,0.4)'
                  : commitSave === 'error'  ? 'rgba(239,68,68,0.35)'
                  : commitSave === 'saving' ? 'rgba(76,158,255,0.25)'
                  : 'rgba(0,212,170,0.3)'}`,
                  borderRadius: 6, cursor: commitSave === 'saved' ? 'default' : 'pointer',
                  color: commitSave === 'saved'  ? '#22c55e'
                       : commitSave === 'error'  ? '#fca5a5'
                       : commitSave === 'saving' ? '#4c9eff'
                       : '#00d4aa',
                  fontSize: 11, fontWeight: 700, letterSpacing: '0.03em',
                }}>
                {commitSave === 'saving' ? '💾 Committing to Sprint Plan…'
               : commitSave === 'saved'  ? '✅ Committed to Sprint Plan'
               : commitSave === 'error'  ? '⚠️ Commit failed — retry'
               : '🚀 Commit to Sprint Plan →'}
              </button>
            </>
          ) : (
            <div style={{ color: '#2a2a48', fontSize: 10, textAlign: 'center', padding: '8px 0',
              fontStyle: 'italic' }}>
              Accept the "Sprint Backlog" step above to populate committed items
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ModeChooser({ onChoose }: { onChoose: (mode: 'manual' | 'agentic') => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100%', padding: '0 32px',
      fontFamily: 'Inter,sans-serif', gap: 22 }}>

      <div style={{ textAlign: 'center' }}>
        <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 800, textTransform: 'uppercase',
          letterSpacing: '0.12em', marginBottom: 8 }}>Choose your assessment approach</div>
        <div style={{ color: '#e2e8f0', fontSize: 16, fontWeight: 900 }}>
          How would you like to analyse this process?
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, width: '100%', maxWidth: 720 }}>
        {/* Manual */}
        <button onClick={() => onChoose('manual')}
          style={{ padding: '22px 18px', background: '#0c0c1a',
            border: '1px solid #2a2a48', borderRadius: 10, textAlign: 'left', cursor: 'pointer' }}
          onMouseEnter={e => (e.currentTarget.style.borderColor = '#4b5568')}
          onMouseLeave={e => (e.currentTarget.style.borderColor = '#2a2a48')}>
          <div style={{ fontSize: 26, marginBottom: 8 }}>🧑‍🔬</div>
          <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 700, marginBottom: 5 }}>
            Manual Assessment
          </div>
          <div style={{ color: '#4b5568', fontSize: 11, lineHeight: 1.6 }}>
            Navigate the 7 analysis tools yourself. Full control over every parameter.
          </div>
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {['Full parameter control','Inspect each tool independently','No auto-generated sprint plan'].map(t => (
              <div key={t} style={{ display: 'flex', gap: 6 }}>
                <span style={{ color: '#2a2a48', fontSize: 9 }}>◦</span>
                <span style={{ color: '#4b5568', fontSize: 10 }}>{t}</span>
              </div>
            ))}
          </div>
        </button>

        {/* Agentic */}
        <button onClick={() => onChoose('agentic')}
          style={{ padding: '22px 18px', background: 'rgba(154,111,255,0.05)',
            border: '1px solid rgba(154,111,255,0.3)', borderRadius: 10, textAlign: 'left',
            cursor: 'pointer', position: 'relative', overflow: 'hidden' }}
          onMouseEnter={e => {
            e.currentTarget.style.borderColor = '#9a6fff'
            e.currentTarget.style.boxShadow = '0 0 18px rgba(154,111,255,0.15)'
          }}
          onMouseLeave={e => {
            e.currentTarget.style.borderColor = 'rgba(154,111,255,0.3)'
            e.currentTarget.style.boxShadow = 'none'
          }}>
          <div style={{ position: 'absolute', top: 8, right: 10,
            fontSize: 8, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em',
            color: '#9a6fff', background: 'rgba(154,111,255,0.15)', padding: '2px 7px',
            borderRadius: 8, border: '1px solid rgba(154,111,255,0.3)' }}>RECOMMENDED</div>
          <div style={{ fontSize: 26, marginBottom: 8 }}>
            {AGENT_CATALOGUE.ARIA.icon}{AGENT_CATALOGUE.FORGE.icon}{AGENT_CATALOGUE.NEXUS.icon}
          </div>
          <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 700, marginBottom: 5 }}>
            Agentic Augmented Assessment
          </div>
          <div style={{ color: '#6b7280', fontSize: 11, lineHeight: 1.6 }}>
            Two specialist JOC agents orchestrate the full analysis chain and produce
            a sprint-ready recommendation with a downloadable to-be BPMN.
          </div>
          <div style={{ marginTop: 10, display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {Object.values(AGENT_CATALOGUE).map(a => (
              <span key={a.id} style={{ fontSize: 9, padding: '2px 8px', borderRadius: 8,
                color: a.color, background: `${a.color}12`, border: `1px solid ${a.color}28`,
                fontWeight: 700 }}>
                {a.id} {a.name}
                <span style={{ color: `${a.color}70`, fontWeight: 400 }}> · {a.role.split(' ')[0]}</span>
              </span>
            ))}
          </div>
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {['Process-specific chain-of-thought reasoning','Inline assessment detail per step',
              'ROI-ranked sprint backlog','Human validation gate before commit'].map(t => (
              <div key={t} style={{ display: 'flex', gap: 6 }}>
                <span style={{ color: '#9a6fff', fontSize: 9 }}>✦</span>
                <span style={{ color: '#9ca3af', fontSize: 10 }}>{t}</span>
              </div>
            ))}
          </div>
        </button>
      </div>

      {/* Agent catalogue */}
      <div style={{ borderTop: '1px solid #1e1e38', paddingTop: 12, width: '100%', maxWidth: 720 }}>
        <div style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.08em', marginBottom: 6 }}>JOC Agent Catalogue</div>
        <div style={{ display: 'flex', gap: 10 }}>
          {Object.values(AGENT_CATALOGUE).map(a => (
            <div key={a.id} style={{ background: '#0a0a18', border: `1px solid ${a.color}20`,
              borderRadius: 6, padding: '7px 10px', flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
                <span style={{ fontSize: 12 }}>{a.icon}</span>
                <span style={{ color: a.color, fontSize: 11, fontWeight: 800 }}>{a.id}</span>
                <span style={{ color: '#e2e8f0', fontSize: 11, fontWeight: 700 }}>{a.name}</span>
              </div>
              <div style={{ color: '#4b5568', fontSize: 10 }}>{a.role}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function SprintCard({ snap, parsed, onAccept, onReject }:
  { snap: Snap; parsed: ParsedProcess; onAccept: () => void; onReject: () => void }) {
  const p1 = snap.sprintItems.filter(s => s.priority === 'P1')
  const p2 = snap.sprintItems.filter(s => s.priority === 'P2')
  const p3 = snap.sprintItems.filter(s => s.priority === 'P3')
  const sprintSaving = [...p1, ...p2].reduce((a, b) => a + b.fteSaving, 0)

  function downloadBpmn() {
    const blob = new Blob([snap.suggestions.bpmnXml], { type: 'application/xml' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url; a.download = snap.suggestions.filename; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ margin: '12px 14px', fontFamily: 'Inter,sans-serif' }}>
      {/* Summary banner */}
      <div style={{ background: 'rgba(154,111,255,0.07)', border: '1px solid rgba(154,111,255,0.2)',
        borderRadius: 10, padding: '12px 14px', marginBottom: 12 }}>
        <div style={{ color: '#9a6fff', fontSize: 10, fontWeight: 800, textTransform: 'uppercase',
          letterSpacing: '0.1em', marginBottom: 8 }}>
          🔮⚡ JOCA-1 ARIA + JOCA-2 FORGE · Assessment Complete · {parsed.name || parsed.id}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 0 }}>
          {[
            { label: 'Reuse Rate',     value: `${snap.reuseRate}%`,           color: snap.reuseRate >= 70 ? '#22c55e' : snap.reuseRate >= 40 ? '#eab308' : '#ef4444' },
            { label: 'Auto Potential', value: `${snap.potentialAutoPct}%`,    color: '#00d4aa' },
            { label: 'FTE/yr saving',  value: snap.fte.annualisedFteSaving.toFixed(1), color: '#9a6fff' },
            { label: 'Build cost',     value: money(snap.buildCostGBP),       color: '#f97316' },
            { label: 'Portfolio FTE',  value: `${snap.allMarketFte.toFixed(1)}/mo`, color: '#4c9eff' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ textAlign: 'center', padding: '4px 0',
              borderRight: '1px solid rgba(154,111,255,0.15)' }}>
              <div style={{ color, fontSize: 17, fontWeight: 900 }}>{value}</div>
              <div style={{ color: '#4b5568', fontSize: 9 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Sprint backlog */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.06em', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
          Recommended Sprint Backlog
          <span style={{ color: '#22c55e', fontSize: 9, background: 'rgba(34,197,94,0.1)',
            padding: '1px 7px', borderRadius: 8 }}>{sprintSaving.toFixed(2)} FTE/mo unlock</span>
        </div>

        {[{ items: p1, label: 'P1 — High Impact (schedule now)', color: '#ef4444' },
          { items: p2, label: 'P2 — Medium Impact (next sprint)', color: '#eab308' },
          { items: p3, label: 'P3 — Low Impact (backlog)', color: '#4b5568' }]
          .filter(g => g.items.length > 0)
          .map(group => (
            <div key={group.label} style={{ marginBottom: 8 }}>
              <div style={{ color: group.color, fontSize: 9, fontWeight: 700,
                textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
                {group.label} ({group.items.length})
              </div>
              {group.items.map(item => (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8,
                  padding: '6px 10px', background: '#0c0c1a',
                  border: `1px solid ${group.color}18`, borderRadius: 5, marginBottom: 3 }}>
                  <span style={{ fontSize: 10 }}>{item.type === 'automate' ? '⚙️' : '🔗'}</span>
                  <span style={{ flex: 1, color: '#e2e8f0', fontSize: 11, overflow: 'hidden',
                    textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                  {item.zeebeJobType && (
                    <code style={{ color: '#00d4aa', fontSize: 9,
                      background: 'rgba(0,212,170,0.08)', padding: '1px 6px', borderRadius: 3 }}>
                      {item.zeebeJobType}
                    </code>
                  )}
                  <span style={{ color: '#4b5568', fontSize: 9, flexShrink: 0 }}>{item.effort}</span>
                  <span style={{ color: group.color, fontSize: 10, fontWeight: 700,
                    flexShrink: 0, minWidth: 60, textAlign: 'right' }}>
                    {item.fteSaving.toFixed(2)} FTE/mo
                  </span>
                </div>
              ))}
            </div>
          ))}
      </div>

      {/* Human-in-loop validation gate */}
      <div style={{ background: 'rgba(234,179,8,0.05)', border: '1px solid rgba(234,179,8,0.2)',
        borderRadius: 8, padding: '12px 14px', marginBottom: 12 }}>
        <div style={{ color: '#eab308', fontSize: 10, fontWeight: 800, textTransform: 'uppercase',
          letterSpacing: '0.08em', marginBottom: 6 }}>
          🧑‍💼 Human-in-the-Loop Validation — JOCA-2 FORGE
        </div>
        <div style={{ color: '#6b7280', fontSize: 11, lineHeight: 1.6, marginBottom: 10 }}>
          FORGE has generated an annotated to-be BPMN for "{parsed.name || parsed.id}".
          Open in Camunda Modeler to verify business rules, gateway logic, and 4-eyes controls
          are intact before committing the sprint.
        </div>
        <button onClick={downloadBpmn}
          style={{ padding: '7px 14px', background: 'rgba(0,212,170,0.1)',
            border: '1px solid rgba(0,212,170,0.3)', color: '#00d4aa', borderRadius: 6,
            cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
          ⬇ Download to-be .bpmn (JOCA-2 FORGE output)
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={onAccept}
          style={{ flex: 1, padding: '11px', background: 'rgba(34,197,94,0.1)',
            border: '1px solid rgba(34,197,94,0.35)', color: '#22c55e',
            borderRadius: 7, cursor: 'pointer', fontSize: 12, fontWeight: 800 }}>
          ✓ Accept — Commit to Sprint
        </button>
        <button onClick={onReject}
          style={{ padding: '11px 18px', background: 'rgba(239,68,68,0.07)',
            border: '1px solid rgba(239,68,68,0.25)', color: '#fca5a5',
            borderRadius: 7, cursor: 'pointer', fontSize: 12 }}>
          ✕ Reject / Override
        </button>
      </div>
    </div>
  )
}

// ── Main Orchestrator ─────────────────────────────────────────────────────────
export default function AgentOrchestrator({
  parsed, report, onSwitchToManual, marketCode,
}: {
  parsed: ParsedProcess
  report: TaxonomyReport
  onSwitchToManual?: () => void
  marketCode?: string | null
}) {
  const [phase,           setPhase]     = useState<AgentPhase>('choose')
  const [steps,           setSteps]     = useState<AgentStep[]>([])
  const [currentStep,     setCurrentStep] = useState(-1)
  const [visibleThoughts, setVisibleT]  = useState(0)
  const [validated,       setValidated] = useState<'accepted' | 'rejected' | null>(null)
  const [decisions,       setDecisions] = useState<Record<string, 'accepted' | 'skipped'>>({})
  const [nexusSave,       setNexusSave] = useState<'idle'|'saving'|'saved'|'error'>('idle')
  const [nexusUuid,       setNexusUuid] = useState<string|null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  function handleDecide(stepId: string, d: 'accepted' | 'skipped' | null) {
    setDecisions(prev => {
      const next = { ...prev }
      if (d === null) delete next[stepId]
      else next[stepId] = d
      return next
    })
  }

  const snap = useCallback(() => buildSnapshot(parsed, report), [parsed, report])

  function startRun() {
    const s = snap()
    setSteps(buildSteps(s, parsed, report))
    setCurrentStep(0)
    setPhase('running')
    setVisibleT(0)
    setValidated(null)
    setDecisions({})
    setNexusSave('idle')
    setNexusUuid(null)
  }

  // Drive thought-by-thought step execution
  useEffect(() => {
    if (currentStep < 0 || currentStep >= steps.length) return
    let thoughtIdx = 0
    const total = steps[currentStep].thoughts.length

    setSteps(prev => prev.map((s, i) => i === currentStep ? { ...s, status: 'running' } : s))
    setVisibleT(0)

    const iv = setInterval(() => {
      thoughtIdx++
      setVisibleT(thoughtIdx)
      if (thoughtIdx >= total) {
        clearInterval(iv)
        setTimeout(() => {
          setSteps(prev => prev.map((s, i) => i === currentStep ? { ...s, status: 'done' } : s))
          const next = currentStep + 1
          if (next < steps.length) {
            const switchingAgent = steps[next]?.agent !== steps[currentStep]?.agent
            if (switchingAgent) {
              setPhase('agent_transition')
              setTimeout(() => { setPhase('running'); setCurrentStep(next); setVisibleT(0) }, 1000)
            } else {
              setCurrentStep(next); setVisibleT(0)
            }
          } else {
            setPhase('complete')
          }
        }, 350)
      }
    }, 480)
    return () => clearInterval(iv)
  }, [currentStep])

  // Auto-scroll to latest content
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [visibleThoughts, currentStep, phase])

  // JOCA-3 NEXUS: persist process data when user accepts the nexus_load step
  useEffect(() => {
    if (decisions['nexus_load'] !== 'accepted' || nexusSave !== 'idle') return
    setNexusSave('saving')
    const s = snap()
    const payload = buildSavePayload(parsed, report, s, 'as_is', null, marketCode ?? null)
    saveProcessToDb(payload)
      .then(r => { setNexusSave('saved'); setNexusUuid(r.process_uuid) })
      .catch(() => setNexusSave('error'))
  }, [decisions, nexusSave, snap, parsed, report])

  if (phase === 'choose') {
    return <ModeChooser onChoose={m => m === 'manual' ? onSwitchToManual?.() : startRun()} />
  }

  const s = snap()
  const activeAgentKey: AgentKey =
    currentStep >= 0 && currentStep < steps.length ? steps[currentStep]?.agent ?? 'ARIA' : 'ARIA'
  const activeAgent = AGENT_CATALOGUE[activeAgentKey]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      fontFamily: 'Inter,sans-serif' }}>

      {/* Phase header */}
      <div style={{ padding: '7px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0,
        display: 'flex', alignItems: 'center', gap: 10, background: '#08081a' }}>
        <span style={{ fontSize: 12 }}>{activeAgent.icon}</span>
        <span style={{ color: activeAgent.color, fontSize: 9, fontWeight: 900,
          textTransform: 'uppercase', letterSpacing: '0.1em',
          background: `${activeAgent.color}12`, padding: '2px 8px', borderRadius: 5,
          border: `1px solid ${activeAgent.color}25` }}>
          {phase === 'running'
            ? `${activeAgent.id} ${activeAgent.name} · running`
            : phase === 'agent_transition' ? 'Handing off to JOCA-2 FORGE…'
            : phase === 'complete'   ? 'Both agents complete · awaiting validation'
            : 'Assessment complete'}
        </span>
        <span style={{ color: '#2a2a48', fontSize: 10 }}>{parsed.name || parsed.id}</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 4, alignItems: 'center' }}>
          {Object.values(AGENT_CATALOGUE).map(a => {
            const done  = steps.filter(st => st.agent === (a.name as AgentKey) && st.status === 'done').length
            const total = steps.filter(st => st.agent === (a.name as AgentKey)).length
            return total > 0 ? (
              <span key={a.id} style={{ fontSize: 8, padding: '1px 7px', borderRadius: 4,
                color: a.color, background: `${a.color}10`, border: `1px solid ${a.color}20` }}>
                {a.id} {done}/{total}
              </span>
            ) : null
          })}
          <button onClick={() => { setPhase('choose'); setSteps([]); setCurrentStep(-1); setValidated(null); setDecisions({}) }}
            style={{ fontSize: 9, padding: '2px 8px', background: 'rgba(107,114,128,0.08)',
              border: '1px solid #2a2a48', color: '#4b5568', borderRadius: 4, cursor: 'pointer',
              marginLeft: 4 }}>↺ Restart</button>
        </div>
      </div>

      {/* Scrollable step pane */}
      <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '12px 14px' }}>

        {steps.map((step, i) => (
          (step.status !== 'pending' || i <= currentStep) ? (
            <StepCard key={step.id} step={step}
              visibleThoughts={i === currentStep ? visibleThoughts : step.thoughts.length}
              decision={decisions[step.id] ?? null}
              onDecide={(d) => handleDecide(step.id, d)} />
          ) : null
        ))}

        {/* Agent transition banner */}
        {phase === 'agent_transition' && (
          <div style={{ padding: '10px 12px', marginBottom: 10,
            background: 'rgba(0,212,170,0.05)', border: '1px solid rgba(0,212,170,0.2)',
            borderRadius: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 14 }}>⚡</span>
            <div>
              <div style={{ color: '#00d4aa', fontSize: 10, fontWeight: 700 }}>
                JOCA-2 FORGE spawned by JOCA-1 ARIA
              </div>
              <div style={{ color: '#4b5568', fontSize: 10 }}>
                Analysis complete · generating optimised to-be BPMN with Zeebe annotations…
              </div>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
              {[0,1,2].map(j => (
                <div key={j} style={{ width: 5, height: 5, borderRadius: '50%',
                  background: '#00d4aa', opacity: 0.6,
                  animation: `bounce ${0.5 + j * 0.15}s ease-in-out infinite alternate` }}/>
              ))}
            </div>
          </div>
        )}

        {/* Sprint recommendation + human-in-loop validation */}
        {phase === 'complete' && validated === null && (
          <SprintCard snap={s} parsed={parsed}
            onAccept={() => setValidated('accepted')}
            onReject={() => setValidated('rejected')} />
        )}

        {validated === 'accepted' && (
          <div style={{ margin: '12px 0', padding: '20px', textAlign: 'center',
            background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.25)',
            borderRadius: 10 }}>
            <div style={{ fontSize: 26, marginBottom: 8 }}>✅</div>
            <div style={{ color: '#22c55e', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
              Sprint Committed
            </div>
            <div style={{ color: '#6b7280', fontSize: 11, lineHeight: 1.6 }}>
              {s.sprintItems.filter(i => i.priority !== 'P3').length} automation items added to sprint
              for "{parsed.name || parsed.id}". Projected saving: {s.fte.annualisedFteSaving.toFixed(1)} FTE/year.
              Portfolio impact: {s.allMarketFte.toFixed(1)} FTE/month across all 7 markets.
            </div>
          </div>
        )}

        {validated === 'rejected' && (
          <div style={{ margin: '12px 0', padding: '16px',
            background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)',
            borderRadius: 8, textAlign: 'center' }}>
            <div style={{ color: '#fca5a5', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
              Recommendations rejected
            </div>
            <div style={{ color: '#6b7280', fontSize: 11, marginBottom: 10, lineHeight: 1.6 }}>
              Sprint commitment cancelled. Use the manual assessment tools to define your own scope.
            </div>
            <button onClick={onSwitchToManual}
              style={{ padding: '7px 16px', background: 'rgba(76,158,255,0.1)',
                border: '1px solid rgba(76,158,255,0.3)', color: '#4c9eff',
                borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>
              Switch to Manual Assessment →
            </button>
          </div>
        )}
      </div>

      {/* Sprint Plan Tray — live accumulator, shown when any step accepted */}
      <SprintTray snap={s} decisions={decisions} nexusSave={nexusSave} nexusUuid={nexusUuid} parsed={parsed} />

      <style>{`
        @keyframes ripple { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.3;transform:scale(1.4)} }
        @keyframes bounce { from{transform:translateY(0)} to{transform:translateY(-5px)} }
      `}</style>
    </div>
  )
}
