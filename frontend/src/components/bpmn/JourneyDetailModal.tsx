// Journey Detail Modal — As-Is vs To-Be BPMN Compare
// Three view modes: To-Be only · As-Is only · Compare ↕ (stacked)
// Falls back to live DB summary when static processData not available

import { useState, useEffect } from 'react'
import BpmnDiagram from './BpmnDiagram'
import { JOURNEY_PAIR_DATA, JOURNEY_PROCESSES, type BpmnTask, type MvpSummary, type JourneyProcess } from './processData'

const API = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080'

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_LEGEND = [
  { label: 'Manual',    color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
  { label: 'Semi-auto', color: '#eab308', bg: 'rgba(234,179,8,0.12)' },
  { label: 'Automated', color: '#00d4aa', bg: 'rgba(0,212,170,0.12)' },
  { label: 'System',    color: '#4c9eff', bg: 'rgba(76,158,255,0.1)'  },
]

const MVP_INFO: Record<number, { color: string; bg: string; icon: string }> = {
  1: { color: '#00d4aa', bg: 'rgba(0,212,170,0.08)',  icon: '✅' },
  2: { color: '#4c9eff', bg: 'rgba(76,158,255,0.08)', icon: '🔄' },
  3: { color: '#9a6fff', bg: 'rgba(154,111,255,0.08)',icon: '📋' },
}

const STATUS_MAP: Record<string, { color: string; label: string }> = {
  manual:          { color: '#ef4444', label: 'Manual' },
  'semi-automated':{ color: '#eab308', label: 'Semi-automated' },
  automated:       { color: '#00d4aa', label: 'Automated' },
  system:          { color: '#4c9eff', label: 'System' },
}

const PHASE_COLOR: Record<string, string> = {
  live: '#00d4aa', build: '#4c9eff', test: '#22c55e', design: '#a78bfa',
  analysis: '#4c9eff', planned: '#eab308', not_started: '#2a2a48',
}

type ViewMode = 'tobe' | 'asis' | 'compare'

interface JourneySummary {
  journey: { journey_id: string; journey_name: string; category: string; description: string; target_fte_save: number } | null
  phases:  { journey_id: string; market_code: string; phase: string; pod: string | null; target_fte: number; realised_fte: number; notes: string | null }[]
  processes: { process_uuid: string; process_name: string; process_type: string; version: number; market_code: string; fte_saving_monthly: string; build_cost_gbp: string | null; work_task_count: number | null; potential_auto_pct: string | null }[]
  sprint_items: { task_title: string; task_type: string; priority: string; status: string; market: string; pod: string; fte_saving_monthly: string; build_cost_gbp: string | null; sprint_start_idx: number; sprint_end_idx: number; mvp_phase: number }[]
}

// ── Props ─────────────────────────────────────────────────────────────────────
interface Props {
  journeyId: string
  onClose: () => void
}

// ── Mini Stat badge used in the DB-fallback header ───────────────────────────
function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ background:`${color}10`, border:`1px solid ${color}30`,
      borderRadius:6, padding:'6px 12px', textAlign:'center', minWidth:80 }}>
      <div style={{ color, fontSize:15, fontWeight:800, fontFamily:'Inter,sans-serif' }}>{value}</div>
      <div style={{ color:'#4b5568', fontSize:9, textTransform:'uppercase',
        letterSpacing:'0.06em', fontFamily:'Inter,sans-serif' }}>{label}</div>
    </div>
  )
}

export default function JourneyDetailModal({ journeyId, onClose }: Props) {
  const pair   = JOURNEY_PAIR_DATA[journeyId]
  const single = JOURNEY_PROCESSES[journeyId]
  const [selectedTask, setSelectedTask] = useState<BpmnTask | null>(null)
  const [activeMvp,    setActiveMvp]    = useState<number>(3)
  const [viewMode,     setViewMode]     = useState<ViewMode>(pair ? 'compare' : 'tobe')
  const [dbSummary,    setDbSummary]    = useState<JourneySummary | null>(null)
  const [dbLoading,    setDbLoading]    = useState(false)

  // Escape key to close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  // Load from DB when no static data
  useEffect(() => {
    if (pair || single) return
    setDbLoading(true)
    fetch(`${API}/api/journey/${journeyId}/summary`)
      .then(r => r.json())
      .then((d: JourneySummary) => { setDbSummary(d); setDbLoading(false) })
      .catch(() => setDbLoading(false))
  }, [journeyId, pair, single])

  if (!pair && !single) {
    return (
      <div style={overlayStyle} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
        <div style={{ ...panelStyle, overflow: 'auto' }}>
          {/* Header */}
          <div style={{ padding:'13px 20px 10px', borderBottom:'1px solid #1e1e38',
            display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:8 }}>
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <span style={{ fontFamily:'monospace', fontSize:11, background:'#1a1a30', color:'#4c9eff',
                padding:'2px 8px', borderRadius:4, border:'1px solid #2a2a48' }}>{journeyId}</span>
              <h2 style={{ margin:0, color:'#e2e8f0', fontSize:16, fontWeight:700, fontFamily:'Inter,sans-serif' }}>
                {dbSummary?.journey?.journey_name ?? (dbLoading ? 'Loading…' : 'Journey Detail')}
              </h2>
              {dbSummary?.journey?.category && (
                <span style={{ fontSize:10, color:'#9a6fff', background:'rgba(154,111,255,0.1)',
                  border:'1px solid rgba(154,111,255,0.3)', borderRadius:4, padding:'1px 7px' }}>
                  {dbSummary.journey.category}
                </span>
              )}
            </div>
            <button onClick={onClose} style={btnClose}>✕  Close</button>
          </div>

          {dbLoading && (
            <div style={{ padding:40, textAlign:'center', color:'#4b5568', fontFamily:'Inter,sans-serif' }}>
              Loading journey data…
            </div>
          )}

          {!dbLoading && dbSummary && (
            <div style={{ display:'flex', flexDirection:'column', gap:0 }}>
              {/* Stats bar */}
              {dbSummary.journey && (
                <div style={{ display:'flex', gap:16, padding:'10px 20px',
                  borderBottom:'1px solid #1e1e38', flexWrap:'wrap' }}>
                  <Stat label="FTE Target/mo" value={`${dbSummary.journey.target_fte_save} FTE`} color="#00d4aa" />
                  <Stat label="Markets Active" value={String(dbSummary.phases.filter(p => p.phase !== 'not_started').length)} color="#4c9eff" />
                  <Stat label="BPMN Processes" value={String(dbSummary.processes.length)} color="#9a6fff" />
                  <Stat label="Sprint Items"   value={String(dbSummary.sprint_items.length)} color="#eab308" />
                  <Stat label="Live Realised"
                    value={`${dbSummary.phases.reduce((s,p) => s + Number(p.realised_fte), 0).toFixed(1)} FTE`}
                    color="#22c55e" />
                </div>
              )}

              {/* Description */}
              {dbSummary.journey?.description && (
                <div style={{ padding:'10px 20px', borderBottom:'1px solid #1e1e38',
                  color:'#6b7280', fontSize:12, fontFamily:'Inter,sans-serif', lineHeight:1.6 }}>
                  {dbSummary.journey.description}
                </div>
              )}

              {/* 3-column body */}
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:0,
                borderBottom:'1px solid #1e1e38', minHeight:300 }}>

                {/* Market Phases */}
                <div style={{ borderRight:'1px solid #1e1e38', padding:'12px 16px' }}>
                  <div style={{ color:'#4b5568', fontSize:9, fontWeight:800, textTransform:'uppercase',
                    letterSpacing:'0.08em', marginBottom:8, fontFamily:'Inter,sans-serif' }}>Market Phases</div>
                  {dbSummary.phases.length === 0
                    ? <p style={{ color:'#2a2a48', fontSize:11 }}>No market phases seeded</p>
                    : dbSummary.phases.map(p => (
                    <div key={p.market_code} style={{ display:'flex', alignItems:'center', gap:8,
                      marginBottom:6, padding:'6px 8px', borderRadius:5,
                      background: p.phase === 'live' ? 'rgba(0,212,170,0.05)' : 'rgba(255,255,255,0.01)',
                      border:`1px solid ${(PHASE_COLOR[p.phase] ?? '#2a2a48')}25` }}>
                      <span style={{ fontWeight:800, fontSize:11, color: PHASE_COLOR[p.phase] ?? '#6b7280',
                        minWidth:38, fontFamily:'Inter,sans-serif' }}>{p.market_code}</span>
                      <span style={{ fontSize:10, color: PHASE_COLOR[p.phase] ?? '#6b7280',
                        textTransform:'uppercase', fontWeight:700, fontFamily:'monospace' }}>{p.phase}</span>
                      {p.pod && <span style={{ fontSize:9, color:'#4b5568', marginLeft:'auto' }}>{p.pod}</span>}
                    </div>
                  ))}
                </div>

                {/* BPMN Processes */}
                <div style={{ borderRight:'1px solid #1e1e38', padding:'12px 16px' }}>
                  <div style={{ color:'#4b5568', fontSize:9, fontWeight:800, textTransform:'uppercase',
                    letterSpacing:'0.08em', marginBottom:8, fontFamily:'Inter,sans-serif' }}>BPMN Processes in DB</div>
                  {dbSummary.processes.length === 0
                    ? <p style={{ color:'#2a2a48', fontSize:11 }}>No processes committed yet. Upload a BPMN file and run the AI agent to get started.</p>
                    : dbSummary.processes.map(proc => (
                    <div key={proc.process_uuid} style={{ marginBottom:8, padding:'8px 10px', borderRadius:5,
                      border:`1px solid ${proc.process_type === 'to_be' ? 'rgba(0,212,170,0.3)' : 'rgba(239,68,68,0.25)'}`,
                      background: proc.process_type === 'to_be' ? 'rgba(0,212,170,0.04)' : 'rgba(239,68,68,0.03)' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:3 }}>
                        <span style={{ fontSize:9, fontWeight:800, padding:'1px 6px', borderRadius:3,
                          background: proc.process_type === 'to_be' ? 'rgba(0,212,170,0.15)' : 'rgba(239,68,68,0.12)',
                          color: proc.process_type === 'to_be' ? '#00d4aa' : '#f87171',
                          fontFamily:'monospace' }}>{proc.process_type === 'to_be' ? 'TO-BE' : 'AS-IS'}</span>
                        <span style={{ fontSize:10, color:'#e2e8f0', fontFamily:'Inter,sans-serif', fontWeight:600 }}>
                          {proc.process_name ?? journeyId} v{proc.version}
                        </span>
                      </div>
                      <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
                        {proc.work_task_count !== null && (
                          <span style={{ fontSize:9, color:'#6b7280' }}>{proc.work_task_count} tasks</span>
                        )}
                        {proc.fte_saving_monthly && (
                          <span style={{ fontSize:9, color:'#00d4aa' }}>
                            {Number(proc.fte_saving_monthly).toFixed(1)} FTE/mo
                          </span>
                        )}
                        {proc.potential_auto_pct && (
                          <span style={{ fontSize:9, color:'#4c9eff' }}>
                            {Number(proc.potential_auto_pct).toFixed(0)}% auto
                          </span>
                        )}
                        {proc.market_code && (
                          <span style={{ fontSize:9, color:'#9a6fff' }}>{proc.market_code}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Sprint Items */}
                <div style={{ padding:'12px 16px', overflowY:'auto', maxHeight:420 }}>
                  <div style={{ color:'#4b5568', fontSize:9, fontWeight:800, textTransform:'uppercase',
                    letterSpacing:'0.08em', marginBottom:8, fontFamily:'Inter,sans-serif' }}>Sprint Commitments</div>
                  {dbSummary.sprint_items.length === 0
                    ? <p style={{ color:'#2a2a48', fontSize:11 }}>No sprint items yet.</p>
                    : dbSummary.sprint_items.map((item, i) => (
                    <div key={i} style={{ marginBottom:6, padding:'6px 8px', borderRadius:4,
                      border:`1px solid ${item.status === 'live' ? 'rgba(0,212,170,0.3)' : 'rgba(255,255,255,0.05)'}`,
                      background: item.status === 'live' ? 'rgba(0,212,170,0.04)' : 'transparent' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                        <span style={{ fontSize:9, fontWeight:700, color:
                          item.status === 'live' ? '#00d4aa' : item.status === 'in_progress' ? '#eab308' : '#6b7280',
                          fontFamily:'monospace', padding:'0 4px' }}>
                          {item.status?.toUpperCase()}
                        </span>
                        <span style={{ fontSize:10, color:'#c0c8d8', fontFamily:'Inter,sans-serif' }}>
                          {item.task_title}
                        </span>
                        <span style={{ marginLeft:'auto', fontSize:9, color:'#4b5568', fontWeight:700 }}>
                          {item.priority}
                        </span>
                      </div>
                      <div style={{ fontSize:9, color:'#4b5568', marginTop:2, paddingLeft:2 }}>
                        MVP{item.mvp_phase} · Sprint {item.sprint_start_idx}→{item.sprint_end_idx}
                        {Number(item.fte_saving_monthly) > 0 && ` · ${Number(item.fte_saving_monthly).toFixed(1)} FTE/mo`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer hint */}
              <div style={{ padding:'8px 20px', color:'#2a2a48', fontSize:11, fontFamily:'Inter,sans-serif' }}>
                💡 Full BPMN diagram view available for J001 (Change of Address). Upload &amp; commit additional BPMNs via <strong>Portfolio → Import &amp; Analyse</strong>.
              </div>
            </div>
          )}

          {!dbLoading && !dbSummary && (
            <div style={{ padding:40, textAlign:'center', color:'#4b5568', fontFamily:'Inter,sans-serif' }}>
              No data found for journey <strong>{journeyId}</strong>.
              <br/><br/>
              <button onClick={onClose} style={btnClose}>Close</button>
            </div>
          )}
        </div>
      </div>
    )
  }

  const toBe = pair?.toBe ?? single!
  const asIs = pair?.asIs

  const totalFteSave   = toBe.tasks.reduce((s, t) => s + (t.fteSaveMin ?? 0), 0)
  const automatedCount = toBe.tasks.filter(t => t.status === 'automated' || t.status === 'system').length
  const totalTasks     = toBe.tasks.filter(t => !['startEvent','endEvent','exclusiveGateway','parallelGateway'].includes(t.type)).length
  const asIsTotalMin   = asIs?.tasks.reduce((s,t) => s + (t.fteSaveMin ?? 0), 0) ?? 0

  const currentProcess = viewMode === 'asis' ? (asIs ?? toBe) : toBe

  return (
    <div style={overlayStyle} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div style={panelStyle}>

        {/* ── Header ───────────────────────────────────────────────────── */}
        <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between',
          padding:'13px 20px 10px', borderBottom:'1px solid #1e1e38', flexWrap:'wrap', gap:8 }}>
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <span style={{ fontFamily:'monospace', fontSize:11, background:'#1a1a30', color:'#4c9eff',
                padding:'2px 8px', borderRadius:4, border:'1px solid #2a2a48' }}>{journeyId}</span>
              <h2 style={{ margin:0, color:'#e2e8f0', fontSize:16, fontWeight:700, fontFamily:'Inter,sans-serif' }}>
                {toBe.journeyName.replace(' — To-Be (Zeebe Automated)','').replace(' — As-Is (Pre-Automation)','')}
              </h2>
            </div>
            <p style={{ margin:'3px 0 0 0', color:'#4b5568', fontSize:11, fontFamily:'Inter,sans-serif' }}>
              {viewMode === 'compare'
                ? 'Side-by-side: legacy manual process vs incremental Zeebe automation build'
                : viewMode === 'asis' ? 'Legacy manual process — pre-automation baseline'
                : 'Target state — Zeebe orchestrated, AI-augmented'}
            </p>
          </div>

          <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
            {viewMode !== 'asis' && <StatPill label="FTE save/case (target)"  value={`−${totalFteSave} min`}           color="#00d4aa" />}
            {viewMode !== 'asis' && <StatPill label="Tasks automated"         value={`${automatedCount}/${totalTasks}`} color="#4c9eff" />}
            {viewMode !== 'tobe' && asIs && <StatPill label="Legacy handle time" value={`${asIsTotalMin} min saved`}   color="#ef4444" />}

            {/* View mode toggle */}
            {pair && (
              <div style={{ display:'flex', gap:3, background:'#0d0d1f', border:'1px solid #1e1e38', borderRadius:8, padding:3 }}>
                {([['tobe','To-Be ⟶','#00d4aa'],['compare','↕ Compare','#9a6fff'],['asis','⟵ As-Is','#ef4444']] as [ViewMode,string,string][]).map(([mode,lbl,col]) => (
                  <button key={mode} onClick={() => { setViewMode(mode); setSelectedTask(null) }}
                    style={{ padding:'4px 12px', borderRadius:6, fontSize:11, fontWeight:700, cursor:'pointer',
                      fontFamily:'Inter,sans-serif', transition:'all 0.15s',
                      background: viewMode === mode ? `${col}20`      : 'transparent',
                      color:      viewMode === mode ? col              : '#4b5568',
                      border:     viewMode === mode ? `1px solid ${col}60` : '1px solid transparent',
                    }}>{lbl}</button>
                ))}
              </div>
            )}
            <button onClick={onClose} style={btnClose}>✕</button>
          </div>
        </div>

        {/* ── Body ─────────────────────────────────────────────────────── */}
        {viewMode === 'compare' && asIs ? (
          <CompareView
            asIs={asIs} toBe={toBe}
            activeMvp={activeMvp} setActiveMvp={setActiveMvp}
            selectedTask={selectedTask} setSelectedTask={setSelectedTask}
          />
        ) : (
          <SingleView
            process={currentProcess}
            activeMvp={activeMvp} setActiveMvp={setActiveMvp}
            selectedTask={selectedTask} setSelectedTask={setSelectedTask}
            showMvpFilter={viewMode === 'tobe'}
          />
        )}
      </div>
    </div>
  )
}

// ── Compare view — To-Be on top, As-Is on bottom ──────────────────────────────
function CompareView({ asIs, toBe, activeMvp, setActiveMvp, selectedTask, setSelectedTask }: {
  asIs: JourneyProcess; toBe: JourneyProcess
  activeMvp: number; setActiveMvp: (n: number) => void
  selectedTask: BpmnTask | null; setSelectedTask: (t: BpmnTask | null) => void
}) {
  const [activePane, setActivePane] = useState<'tobe'|'asis'|null>(null)

  function handleClick(task: BpmnTask, pane: 'tobe'|'asis') {
    setSelectedTask(task); setActivePane(pane)
  }

  // Try to highlight the corresponding as-is task when a to-be task is selected
  const counterpart = (activePane === 'tobe' && selectedTask)
    ? asIs.tasks.find(t => {
        const kws = selectedTask.label.toLowerCase().split(' ').filter(w => w.length > 4)
        return kws.some(kw => t.label.toLowerCase().includes(kw))
      }) ?? null
    : null

  return (
    <div style={{ display:'flex', flexDirection:'column', flex:1, overflow:'hidden' }}>

      {/* TO-BE (top) */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden', minHeight:0 }}>
        <DiagramPane
          label="TO-BE" accentColor="#00d4aa"
          subtitle="Zeebe-Orchestrated · Incremental Automation (MVP1 → MVP3)"
          process={toBe} showMvpFilter activeMvp={activeMvp} setActiveMvp={setActiveMvp}
          selectedTaskId={activePane === 'tobe' ? selectedTask?.id : undefined}
          onTaskClick={t => handleClick(t, 'tobe')}
        />
      </div>

      {/* Divider */}
      <div style={{ borderTop:'2px solid #1a1a36', borderBottom:'2px solid #1a1a36',
        background:'#080810', padding:'4px 16px', display:'flex', alignItems:'center', gap:12, flexShrink:0 }}>
        <div style={{ flex:1, height:1, background:'linear-gradient(90deg,transparent,#1e1e38,transparent)' }} />
        <span style={{ fontSize:9, color:'#2a2a48', fontWeight:900, letterSpacing:'0.14em',
          fontFamily:'Inter,sans-serif', whiteSpace:'nowrap' }}>
          ▲ NEW AUTOMATED PROCESS &nbsp;·&nbsp; PROCESS TRANSFORMATION &nbsp;·&nbsp; LEGACY MANUAL PROCESS ▼
        </span>
        <div style={{ flex:1, height:1, background:'linear-gradient(90deg,transparent,#1e1e38,transparent)' }} />
      </div>

      {/* AS-IS (bottom) */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden', minHeight:0 }}>
        <DiagramPane
          label="AS-IS" accentColor="#ef4444"
          subtitle="Legacy Manual Process · Pre-Automation Baseline · Avg 47–65 min/case"
          process={asIs} showMvpFilter={false}
          selectedTaskId={activePane === 'asis' ? selectedTask?.id : (counterpart?.id)}
          onTaskClick={t => handleClick(t, 'asis')}
        />
      </div>

      {/* Bottom drawer — task detail */}
      {selectedTask && (
        <TaskDetailDrawer
          task={selectedTask}
          counterpart={activePane === 'tobe' ? counterpart : null}
          onClear={() => { setSelectedTask(null); setActivePane(null) }}
        />
      )}
    </div>
  )
}

// ── Single view ───────────────────────────────────────────────────────────────
function SingleView({ process, activeMvp, setActiveMvp, selectedTask, setSelectedTask, showMvpFilter }: {
  process: JourneyProcess; activeMvp: number; setActiveMvp: (n: number) => void
  selectedTask: BpmnTask | null; setSelectedTask: (t: BpmnTask | null) => void
  showMvpFilter: boolean
}) {
  return (
    <div style={{ display:'flex', flex:1, overflow:'hidden' }}>
      <div style={{ flex:'1 1 0', display:'flex', flexDirection:'column', overflow:'hidden', padding:'8px 0 6px 10px' }}>
        <DiagramPane
          label={showMvpFilter ? 'TO-BE' : 'AS-IS'}
          accentColor={showMvpFilter ? '#00d4aa' : '#ef4444'}
          subtitle={showMvpFilter ? 'Zeebe-Orchestrated · Incremental Automation' : 'Legacy Manual · Pre-Automation Baseline'}
          process={process} showMvpFilter={showMvpFilter}
          activeMvp={activeMvp} setActiveMvp={showMvpFilter ? setActiveMvp : undefined}
          selectedTaskId={selectedTask?.id} onTaskClick={setSelectedTask}
        />
        <p style={{ color:'#2a2a48', fontSize:10, fontFamily:'Inter,sans-serif', marginTop:5, paddingLeft:4 }}>
          Click any task to see details  ·  Esc to close
        </p>
      </div>
      <div style={{ width:306, borderLeft:'1px solid #1e1e38', display:'flex', flexDirection:'column', overflow:'hidden' }}>
        {selectedTask
          ? <TaskDetailPanel task={selectedTask} onClear={() => setSelectedTask(null)} />
          : showMvpFilter
            ? <MvpPanel summaries={process.mvpSummary} />
            : <AsIsStatsPanel process={process} />
        }
      </div>
    </div>
  )
}

// ── Diagram Pane ──────────────────────────────────────────────────────────────
function DiagramPane({ label, subtitle, accentColor, process, showMvpFilter, activeMvp, setActiveMvp, selectedTaskId, onTaskClick }: {
  label: string; subtitle: string; accentColor: string; process: JourneyProcess
  showMvpFilter: boolean; activeMvp?: number; setActiveMvp?: (n: number) => void
  selectedTaskId?: string; onTaskClick: (t: BpmnTask) => void
}) {
  return (
    <div style={{ display:'flex', flexDirection:'column', flex:1, overflow:'hidden' }}>
      <div style={{ display:'flex', alignItems:'center', gap:9, padding:'4px 12px',
        background:'#08080f', borderBottom:'1px solid #181830', flexShrink:0, flexWrap:'wrap', rowGap:4 }}>
        <span style={{ fontWeight:800, fontSize:10, color:accentColor, letterSpacing:'0.1em',
          fontFamily:'Inter,sans-serif', padding:'2px 8px', borderRadius:4,
          background:`${accentColor}18`, border:`1px solid ${accentColor}44` }}>{label}</span>
        <span style={{ fontSize:9, color:'#252545', fontFamily:'Inter,sans-serif' }}>{subtitle}</span>

        {showMvpFilter && activeMvp !== undefined && setActiveMvp && (
          <div style={{ display:'flex', alignItems:'center', gap:5, marginLeft:6 }}>
            <span style={{ color:'#252545', fontSize:9, fontFamily:'Inter,sans-serif' }}>Show:</span>
            {[1,2,3].map(m => (
              <button key={m} onClick={() => setActiveMvp(m)}
                style={{ padding:'1px 8px', borderRadius:9, fontSize:9, fontWeight:700, cursor:'pointer',
                  background: activeMvp >= m ? MVP_INFO[m].bg   : 'transparent',
                  color:      activeMvp >= m ? MVP_INFO[m].color : '#252545',
                  border:     `1px solid ${activeMvp >= m ? MVP_INFO[m].color : '#181830'}`,
                  fontFamily:'Inter,sans-serif' }}>MVP{m}</button>
            ))}
            <div style={{ marginLeft:8, display:'flex', gap:7 }}>
              {STATUS_LEGEND.map(s => (
                <div key={s.label} style={{ display:'flex', alignItems:'center', gap:3 }}>
                  <div style={{ width:8, height:8, borderRadius:2, background:s.bg, border:`1.5px solid ${s.color}` }} />
                  <span style={{ color:'#252545', fontSize:8, fontFamily:'Inter,sans-serif' }}>{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {!showMvpFilter && (
          <span style={{ fontSize:9, color:'#252545', fontFamily:'Inter,sans-serif', marginLeft:'auto' }}>
            All tasks manual — no automation, no STP
          </span>
        )}
      </div>
      <div style={{ flex:1, overflow:'auto' }}>
        <BpmnDiagram process={process} onTaskClick={onTaskClick}
          selectedTaskId={selectedTaskId} activeMvp={showMvpFilter ? activeMvp : undefined} />
      </div>
    </div>
  )
}

// ── Task detail bottom drawer (compare mode) ──────────────────────────────────
function TaskDetailDrawer({ task, counterpart, onClear }: {
  task: BpmnTask; counterpart: BpmnTask | null; onClear: () => void
}) {
  const si = STATUS_MAP[task.status]
  return (
    <div style={{ borderTop:'2px solid #181830', background:'#080810',
      padding:'9px 18px', flexShrink:0, maxHeight:175, overflowY:'auto' }}>
      <div style={{ display:'flex', alignItems:'flex-start', gap:16 }}>
        <div style={{ minWidth:160 }}>
          <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:3 }}>
            <span style={{ fontFamily:'monospace', fontSize:9, color:'#2a2a48' }}>{task.id.toUpperCase()}</span>
            <span style={{ padding:'1px 7px', borderRadius:8, fontSize:9, fontWeight:700,
              background:`${si.color}22`, color:si.color, border:`1px solid ${si.color}`, fontFamily:'Inter,sans-serif' }}>{si.label}</span>
            {task.mvp > 0 && (
              <span style={{ padding:'1px 7px', borderRadius:8, fontSize:9, fontWeight:700,
                background:MVP_INFO[task.mvp].bg, color:MVP_INFO[task.mvp].color,
                border:`1px solid ${MVP_INFO[task.mvp].color}`, fontFamily:'Inter,sans-serif' }}>MVP{task.mvp}</span>
            )}
          </div>
          <div style={{ color:'#c4cad8', fontSize:11, fontWeight:600, fontFamily:'Inter,sans-serif', lineHeight:1.3 }}>{task.label}</div>
          {task.fteSaveMin && (
            <div style={{ marginTop:4, display:'inline-flex', alignItems:'center', gap:4,
              background:'rgba(0,212,170,0.08)', border:'1px solid rgba(0,212,170,0.2)',
              borderRadius:4, padding:'1px 7px' }}>
              <span style={{ color:'#00d4aa', fontSize:10, fontWeight:800, fontFamily:'Inter,sans-serif' }}>−{task.fteSaveMin} min/case</span>
            </div>
          )}
        </div>
        <div style={{ flex:1, display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
          <div>
            <div style={{ fontSize:9, color:'#ef4444', fontWeight:700, fontFamily:'Inter,sans-serif',
              textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:3 }}>⟵ Before (As-Is)</div>
            <div style={{ background:'rgba(239,68,68,0.05)', border:'1px solid rgba(239,68,68,0.15)',
              borderRadius:5, padding:'5px 9px', color:'#fca5a5', fontSize:10,
              fontFamily:'Inter,sans-serif', lineHeight:1.4 }}>
              {task.wasBefore ?? counterpart?.wasBefore ?? '—'}
            </div>
          </div>
          <div>
            <div style={{ fontSize:9, color:'#00d4aa', fontWeight:700, fontFamily:'Inter,sans-serif',
              textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:3 }}>⟶ After (To-Be)</div>
            <div style={{ background:'rgba(0,212,170,0.05)', border:'1px solid rgba(0,212,170,0.15)',
              borderRadius:5, padding:'5px 9px', color:'#5eead4', fontSize:10,
              fontFamily:'Inter,sans-serif', lineHeight:1.4 }}>
              {task.nowAfter ?? '—'}
            </div>
          </div>
        </div>
        <button onClick={onClear} style={{ background:'none', border:'none', color:'#252545',
          cursor:'pointer', fontSize:15, alignSelf:'flex-start', flexShrink:0 }}>✕</button>
      </div>
    </div>
  )
}

// ── Task detail right panel (single mode) ─────────────────────────────────────
function TaskDetailPanel({ task, onClear }: { task: BpmnTask; onClear: () => void }) {
  const si = STATUS_MAP[task.status]
  return (
    <div style={{ padding:14, overflowY:'auto', flex:1 }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:9 }}>
        <span style={{ color:'#252545', fontSize:9, fontFamily:'monospace' }}>{task.id.toUpperCase()}</span>
        <button onClick={onClear} style={{ background:'none', border:'none', color:'#4b5568', cursor:'pointer', fontSize:11 }}>✕ back</button>
      </div>
      <h3 style={{ margin:'0 0 3px', color:'#e2e8f0', fontSize:12, fontFamily:'Inter,sans-serif', lineHeight:1.3 }}>{task.label}</h3>
      {task.sublabel && <p style={{ margin:'0 0 9px', color:'#4b5568', fontSize:10, fontFamily:'Inter,sans-serif' }}>{task.sublabel}</p>}
      <div style={{ display:'flex', gap:5, marginBottom:12 }}>
        <span style={{ padding:'2px 9px', borderRadius:9, fontSize:9, fontWeight:700, fontFamily:'Inter,sans-serif',
          background:`${si?.color}22`, color:si?.color, border:`1px solid ${si?.color}` }}>{si?.label}</span>
        {task.mvp > 0 && (
          <span style={{ padding:'2px 9px', borderRadius:9, fontSize:9, fontWeight:700, fontFamily:'Inter,sans-serif',
            background:MVP_INFO[task.mvp].bg, color:MVP_INFO[task.mvp].color, border:`1px solid ${MVP_INFO[task.mvp].color}` }}>
            MVP{task.mvp}</span>
        )}
      </div>
      {task.wasBefore && (
        <div style={{ marginBottom:9 }}>
          <div style={{ fontSize:9, color:'#ef4444', fontWeight:700, fontFamily:'Inter,sans-serif', marginBottom:3, textTransform:'uppercase', letterSpacing:'0.05em' }}>⟵ Before</div>
          <div style={{ background:'rgba(239,68,68,0.06)', border:'1px solid rgba(239,68,68,0.2)', borderRadius:5, padding:'6px 9px',
            color:'#fca5a5', fontSize:11, fontFamily:'Inter,sans-serif', lineHeight:1.5 }}>{task.wasBefore}</div>
        </div>
      )}
      {task.nowAfter && (
        <div style={{ marginBottom:9 }}>
          <div style={{ fontSize:9, color:'#00d4aa', fontWeight:700, fontFamily:'Inter,sans-serif', marginBottom:3, textTransform:'uppercase', letterSpacing:'0.05em' }}>⟶ After</div>
          <div style={{ background:'rgba(0,212,170,0.06)', border:'1px solid rgba(0,212,170,0.2)', borderRadius:5, padding:'6px 9px',
            color:'#5eead4', fontSize:11, fontFamily:'Inter,sans-serif', lineHeight:1.5 }}>{task.nowAfter}</div>
        </div>
      )}
      {task.fteSaveMin && (
        <div style={{ background:'rgba(0,212,170,0.05)', border:'1px solid rgba(0,212,170,0.15)', borderRadius:5,
          padding:'7px 11px', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <span style={{ color:'#252545', fontSize:10, fontFamily:'Inter,sans-serif' }}>FTE saved per case</span>
          <span style={{ color:'#00d4aa', fontSize:14, fontWeight:800, fontFamily:'Inter,sans-serif' }}>−{task.fteSaveMin} min</span>
        </div>
      )}
      {task.subProcessRef && (
        <div style={{ marginTop:7, display:'flex', alignItems:'center', gap:7 }}>
          <span style={{ fontSize:8, color:'#252545', fontFamily:'Inter,sans-serif', textTransform:'uppercase' }}>Sub-process</span>
          <span style={{ fontFamily:'monospace', fontSize:10, color:'#4c9eff', background:'rgba(76,158,255,0.08)', padding:'1px 7px', borderRadius:4 }}>{task.subProcessRef}</span>
        </div>
      )}
    </div>
  )
}

// ── As-Is stats right panel ───────────────────────────────────────────────────
function AsIsStatsPanel({ process }: { process: JourneyProcess }) {
  const manualTasks = process.tasks.filter(t => !['startEvent','endEvent','exclusiveGateway','parallelGateway'].includes(t.type))
  const totalMin = manualTasks.reduce((s,t) => s + (t.fteSaveMin ?? 0), 0)
  return (
    <div style={{ padding:'14px 13px', overflowY:'auto', flex:1 }}>
      <h4 style={{ margin:'0 0 11px', color:'#4b5568', fontSize:10, textTransform:'uppercase', letterSpacing:'0.08em', fontFamily:'Inter,sans-serif' }}>
        As-Is Baseline Metrics
      </h4>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:7, marginBottom:14 }}>
        <MetricTile label="Manual steps"  value={String(manualTasks.length)} color="#ef4444" />
        <MetricTile label="Handle time"   value="47–65 min"                  color="#ef4444" />
        <MetricTile label="To automate"   value={`${totalMin} min`}          color="#eab308" />
        <MetricTile label="STP rate"      value="0%"                         color="#4b5568" />
      </div>
      <div style={{ fontSize:10, color:'#252545', fontFamily:'Inter,sans-serif', lineHeight:1.6, marginBottom:12 }}>
        {process.description}
      </div>
      <div style={{ background:'rgba(239,68,68,0.05)', border:'1px solid rgba(239,68,68,0.15)', borderRadius:7, padding:'9px 11px' }}>
        <div style={{ fontSize:9, color:'#ef4444', fontWeight:700, fontFamily:'Inter,sans-serif', marginBottom:5, textTransform:'uppercase', letterSpacing:'0.05em' }}>Key pain points</div>
        {['Multiple system logins (Avaya · Actimize · T24 · SharePoint)',
          'No real-time case tracking — status via phone/email',
          'Manual document handling: scan, email, physical file',
          '3.2 avg callbacks before successful submission',
          'Compliance escalation by spreadsheet — no SLA visibility'].map((p,i) => (
          <div key={i} style={{ display:'flex', gap:5, marginBottom:3, alignItems:'baseline' }}>
            <span style={{ color:'#ef4444', fontSize:8, flexShrink:0 }}>▸</span>
            <span style={{ color:'#4b5568', fontSize:10, fontFamily:'Inter,sans-serif' }}>{p}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── MVP summary panel ─────────────────────────────────────────────────────────
function MvpPanel({ summaries }: { summaries: MvpSummary[] }) {
  return (
    <div style={{ padding:'14px 13px', overflowY:'auto', flex:1 }}>
      <h4 style={{ margin:'0 0 12px', color:'#4b5568', fontSize:10, textTransform:'uppercase', letterSpacing:'0.08em', fontFamily:'Inter,sans-serif' }}>
        MVP Delivery Phases
      </h4>
      {summaries.map(mvp => {
        const info = MVP_INFO[mvp.mvp]
        return (
          <div key={mvp.mvp} style={{ marginBottom:12, background:info.bg, border:`1px solid ${info.color}22`, borderRadius:7, padding:'10px 12px' }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:6 }}>
              <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                <span style={{ fontSize:12 }}>{info.icon}</span>
                <span style={{ color:info.color, fontSize:12, fontWeight:800, fontFamily:'Inter,sans-serif' }}>MVP {mvp.mvp}</span>
              </div>
              <div style={{ textAlign:'right' }}>
                <div style={{ color:info.color, fontSize:9, fontWeight:600, fontFamily:'Inter,sans-serif' }}>{mvp.targetDate}</div>
                <div style={{ color: mvp.status==='live'?'#00d4aa':mvp.status==='in-progress'?'#eab308':'#9a6fff',
                  fontSize:8, fontFamily:'Inter,sans-serif', textTransform:'uppercase', letterSpacing:'0.04em', fontWeight:700 }}>{mvp.status}</div>
              </div>
            </div>
            <div style={{ display:'flex', gap:7, marginBottom:7 }}>
              <MvpStat label="FTE save" value={`−${mvp.fteSavePerTransaction}m`} color={info.color} />
              <MvpStat label="STP rate" value={`${mvp.stpRate}%`}               color={info.color} />
            </div>
            <ul style={{ margin:0, padding:0, listStyle:'none' }}>
              {mvp.features.map((f: string, i: number) => (
                <li key={i} style={{ display:'flex', alignItems:'baseline', gap:5, marginBottom:3 }}>
                  <span style={{ color:info.color, fontSize:8, flexShrink:0 }}>▸</span>
                  <span style={{ color:'#6b7280', fontSize:10, fontFamily:'Inter,sans-serif', lineHeight:1.4 }}>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

// ── Small helpers ─────────────────────────────────────────────────────────────
function StatPill({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center',
      background:`${color}12`, border:`1px solid ${color}33`, borderRadius:6, padding:'3px 10px', minWidth:70 }}>
      <span style={{ color, fontSize:12, fontWeight:800, fontFamily:'Inter,sans-serif' }}>{value}</span>
      <span style={{ color:'#4b5568', fontSize:9, fontFamily:'Inter,sans-serif', marginTop:1, textAlign:'center' }}>{label}</span>
    </div>
  )
}
function MvpStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ flex:1, background:'rgba(255,255,255,0.02)', borderRadius:4, padding:'4px 6px', textAlign:'center' }}>
      <div style={{ color, fontSize:11, fontWeight:800, fontFamily:'Inter,sans-serif' }}>{value}</div>
      <div style={{ color:'#252545', fontSize:8, fontFamily:'Inter,sans-serif' }}>{label}</div>
    </div>
  )
}
function MetricTile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ background:'rgba(255,255,255,0.02)', border:`1px solid ${color}20`, borderRadius:5, padding:'7px 9px', textAlign:'center' }}>
      <div style={{ color, fontSize:13, fontWeight:800, fontFamily:'Inter,sans-serif' }}>{value}</div>
      <div style={{ color:'#252545', fontSize:9, fontFamily:'Inter,sans-serif', marginTop:2 }}>{label}</div>
    </div>
  )
}

// ── Styles ────────────────────────────────────────────────────────────────────
const overlayStyle: React.CSSProperties = {
  position:'fixed', inset:0, background:'rgba(0,0,0,0.78)', zIndex:100,
  display:'flex', alignItems:'center', justifyContent:'center', backdropFilter:'blur(4px)',
}
const panelStyle: React.CSSProperties = {
  background:'#0c0c1a', border:'1px solid #1e1e38', borderRadius:10,
  width:'calc(100vw - 40px)', height:'calc(100vh - 40px)',
  display:'flex', flexDirection:'column', overflow:'hidden',
  boxShadow:'0 24px 80px rgba(0,0,0,0.72)',
}
const btnClose: React.CSSProperties = {
  background:'rgba(255,255,255,0.04)', border:'1px solid #2a2a48',
  borderRadius:6, color:'#6b7280', cursor:'pointer',
  padding:'5px 11px', fontSize:12, fontFamily:'Inter,sans-serif',
}
