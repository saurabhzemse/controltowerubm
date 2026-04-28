// ── To-Be Suggester Panel ─────────────────────────────────────────────────────
import type { ParsedProcess } from './bpmnParser'
import type { TaxonomyReport } from './taxonomyMatcher'
import { buildToBeSuggestions, type ToBeSuggestion, type TaskSuggestion } from './toBeSuggester'
import { useMemo, useState, useCallback } from 'react'

// ── BFS layout (mirrors AnalysisWizard) ──────────────────────────────────────
function bfsLevels(parsed: ParsedProcess): Map<string, number> {
  const outMap = new Map<string, string[]>()
  for (const f of parsed.flows) {
    if (!outMap.has(f.sourceRef)) outMap.set(f.sourceRef, [])
    outMap.get(f.sourceRef)!.push(f.targetRef)
  }
  const levels = new Map<string, number>()
  const starts = parsed.tasks.filter(t => t.type === 'startEvent').map(t => t.id)
  const seeds  = starts.length > 0 ? starts : parsed.tasks[0] ? [parsed.tasks[0].id] : []
  const queue: [string, number][] = seeds.map(id => [id, 0])
  const visited = new Set<string>()
  while (queue.length) {
    const [id, level] = queue.shift()!
    if (visited.has(id)) continue; visited.add(id)
    levels.set(id, level)
    for (const n of outMap.get(id) ?? []) if (!visited.has(n)) queue.push([n, level + 1])
  }
  parsed.tasks.forEach((t, i) => { if (!levels.has(t.id)) levels.set(t.id, i) })
  return levels
}

function layoutTasks(parsed: ParsedProcess) {
  const raw = bfsLevels(parsed)
  const laneOrder: string[] = parsed.lanes.length > 0
    ? parsed.lanes.map(l => l.name)
    : [...new Set(parsed.tasks.map(t => t.lane ?? 'Unknown').filter(Boolean))]
  const occupancy = new Map<string, Set<number>>()
  const levels    = new Map<string, number>()
  const sorted    = [...parsed.tasks].sort((a, b) => (raw.get(a.id) ?? 0) - (raw.get(b.id) ?? 0))
  for (const task of sorted) {
    const lane = task.lane ?? 'Unknown'
    if (!occupancy.has(lane)) occupancy.set(lane, new Set())
    const occ = occupancy.get(lane)!
    let col = raw.get(task.id) ?? 0
    while (occ.has(col)) col++
    occ.add(col); levels.set(task.id, col)
  }
  const maxLevel = Math.max(...Array.from(levels.values()), 0)
  return { laneOrder, levels, maxLevel }
}

// ── To-Be Flow Diagram ────────────────────────────────────────────────────────
const TW = 130, TH = 44, COL_W = 158, LANE_H = 88, LLABEL_W = 112, SVG_HDR = 24

const ACT_STYLE: Record<string, { fill: string; stroke: string; label: string }> = {
  automate:      { fill: 'rgba(76,158,255,0.18)',   stroke: '#4c9eff', label: 'Automate'      },
  call_activity: { fill: 'rgba(154,111,255,0.18)',  stroke: '#9a6fff', label: 'Call Activity' },
  keep_manual:   { fill: 'rgba(107,114,128,0.15)',  stroke: '#6b7280', label: 'Keep Manual'   },
  already_auto:  { fill: 'rgba(0,212,170,0.15)',    stroke: '#00d4aa', label: 'Already Auto'  },
}
const DEFAULT_STYLE = { fill: 'rgba(28,28,38,0.9)', stroke: '#333', label: '' }

function ToBeDiagram({
  parsed,
  suggestion,
  tooltip,
  onHover,
}: {
  parsed: ParsedProcess
  suggestion: ToBeSuggestion
  tooltip: string | null
  onHover: (id: string | null) => void
}) {
  const { laneOrder, levels, maxLevel } = useMemo(() => layoutTasks(parsed), [parsed])
  const actionMap = useMemo(() => {
    const m = new Map<string, TaskSuggestion>()
    for (const s of suggestion.taskSuggestions) m.set(s.originalTask.id, s)
    return m
  }, [suggestion])

  const numLanes = Math.max(laneOrder.length, 1)
  const svgW = LLABEL_W + (maxLevel + 1) * COL_W + 24
  const svgH = SVG_HDR + numLanes * LANE_H

  const pos = useMemo(() => {
    const p = new Map<string, { cx: number; cy: number }>()
    for (const t of parsed.tasks) {
      const li  = laneOrder.indexOf(t.lane ?? 'Unknown')
      const col = levels.get(t.id) ?? 0
      p.set(t.id, {
        cx: LLABEL_W + col * COL_W + COL_W / 2,
        cy: SVG_HDR + Math.max(li, 0) * LANE_H + LANE_H / 2,
      })
    }
    return p
  }, [parsed, laneOrder, levels])

  const isEv = (tp: string) => tp.includes('Event')
  const isGw = (tp: string) => tp.includes('Gateway')
  const hw   = (tp: string) => isEv(tp) ? 18 : isGw(tp) ? 20 : TW / 2

  return (
    <div style={{ overflowX: 'auto', flexShrink: 0, paddingBottom: 4 }}>
      <svg width={svgW} height={svgH}
        style={{ display: 'block', fontFamily: 'Inter,sans-serif', userSelect: 'none' }}>
        <defs>
          <marker id="tobe-arr" markerWidth={6} markerHeight={6} refX={5} refY={3} orient="auto">
            <path d="M 0 0 L 6 3 L 0 6 Z" fill="#555" />
          </marker>
        </defs>

        {/* Lane bands */}
        {laneOrder.map((lane, i) => (
          <g key={lane}>
            <rect x={0} y={SVG_HDR + i * LANE_H} width={svgW} height={LANE_H}
              fill={i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.07)'}
              stroke="rgba(255,255,255,0.05)" strokeWidth={0.5} />
            <rect x={0} y={SVG_HDR + i * LANE_H} width={LLABEL_W} height={LANE_H}
              fill="rgba(0,0,0,0.18)" />
            <text x={10} y={SVG_HDR + i * LANE_H + LANE_H / 2}
              fill="#888" fontSize={9} fontWeight={700}
              dominantBaseline="middle" letterSpacing={0.5}>
              {lane.length > 14 ? lane.slice(0, 13) + '…' : lane}
            </text>
          </g>
        ))}

        {/* Header bar */}
        <rect x={0} y={0} width={svgW} height={SVG_HDR} fill="rgba(0,0,0,0.3)" />
        <text x={LLABEL_W + 10} y={SVG_HDR / 2} fill="#4c9eff"
          fontSize={8} fontWeight={800} dominantBaseline="middle" letterSpacing={1}>
          TO-BE PROCESS FLOW
        </text>

        {/* Arrows */}
        {parsed.flows.map(f => {
          const src = pos.get(f.sourceRef), dst = pos.get(f.targetRef)
          if (!src || !dst) return null
          const srcTp = parsed.tasks.find(t => t.id === f.sourceRef)?.type ?? ''
          const dstTp = parsed.tasks.find(t => t.id === f.targetRef)?.type ?? ''
          const x1 = src.cx + hw(srcTp), x2 = dst.cx - hw(dstTp)
          const spread = Math.max(18, Math.abs(x2 - x1) * 0.4)
          const d = `M ${x1} ${src.cy} C ${x1 + spread} ${src.cy} ${x2 - spread} ${dst.cy} ${x2} ${dst.cy}`
          return <path key={f.id} d={d} fill="none" stroke="#3a3a50" strokeWidth={1.2}
            markerEnd="url(#tobe-arr)" />
        })}

        {/* Task nodes */}
        {parsed.tasks.map(task => {
          const p   = pos.get(task.id); if (!p) return null
          const sug = actionMap.get(task.id)
          const st  = sug ? (ACT_STYLE[sug.action] ?? DEFAULT_STYLE) : DEFAULT_STYLE
          const tp  = task.type
          const isHovered = tooltip === task.id
          const strokeW = isHovered ? 2.5 : 1.5

          return (
            <g key={task.id}
              onMouseEnter={() => onHover(task.id)}
              onMouseLeave={() => onHover(null)}
              style={{ cursor: sug ? 'pointer' : 'default' }}>
              {isEv(tp) ? (
                <circle cx={p.cx} cy={p.cy} r={18}
                  fill={isHovered ? st.fill : 'rgba(22,22,32,0.95)'}
                  stroke={st.stroke} strokeWidth={strokeW} />
              ) : isGw(tp) ? (
                <polygon
                  points={`${p.cx},${p.cy - 21} ${p.cx + 21},${p.cy} ${p.cx},${p.cy + 21} ${p.cx - 21},${p.cy}`}
                  fill={isHovered ? st.fill : 'rgba(22,22,32,0.95)'}
                  stroke={isHovered ? st.stroke : '#444'} strokeWidth={strokeW} />
              ) : (
                <rect x={p.cx - TW / 2} y={p.cy - TH / 2} width={TW} height={TH} rx={6}
                  fill={st.fill}
                  stroke={st.stroke} strokeWidth={strokeW} />
              )}
              {/* Action badge dot */}
              {sug && sug.action !== 'keep_manual' && (
                <circle cx={p.cx + (isEv(tp) ? 14 : TW / 2 - 5)}
                  cy={p.cy - (isEv(tp) ? 14 : TH / 2 - 5)}
                  r={4.5} fill={st.stroke} />
              )}
              {/* Task label */}
              {!isEv(tp) && !isGw(tp) && (
                <>
                  <text x={p.cx} y={p.cy - 5} textAnchor="middle"
                    fill="#e0e0e0" fontSize={9} fontWeight={600} dominantBaseline="middle">
                    {(task.name ?? task.id).length > 17
                      ? (task.name ?? task.id).slice(0, 16) + '…'
                      : (task.name ?? task.id)}
                  </text>
                  <text x={p.cx} y={p.cy + 9} textAnchor="middle"
                    fill={st.stroke} fontSize={8} dominantBaseline="middle">
                    {st.label || tp.replace('Task', '').toLowerCase()}
                  </text>
                </>
              )}
              {isEv(tp) && (
                <text x={p.cx} y={p.cy + 27} textAnchor="middle" fill="#777" fontSize={8}>
                  {(task.name ?? '').slice(0, 13)}
                </text>
              )}
              {isGw(tp) && (
                <text x={p.cx} y={p.cy + 30} textAnchor="middle" fill="#777" fontSize={8}>
                  {(task.name ?? '').slice(0, 13)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ── Legend ────────────────────────────────────────────────────────────────────
function FlowLegend() {
  return (
    <div style={{ display: 'flex', gap: 14, padding: '6px 14px', flexWrap: 'wrap',
      borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
      {Object.entries(ACT_STYLE).map(([key, v]) => (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ width: 10, height: 10, borderRadius: 3,
            background: v.fill, border: `1.5px solid ${v.stroke}` }} />
          <span style={{ fontSize: 9, color: '#6b7280', fontFamily: 'Inter,sans-serif' }}>{v.label}</span>
        </div>
      ))}
    </div>
  )
}

const ACTION_META = {
  already_auto: { color: '#00d4aa', label: 'Already automated', icon: '⚙️' },
  automate:     { color: '#4c9eff', label: 'Automate → serviceTask', icon: '🚀' },
  call_activity:{ color: '#9a6fff', label: 'Replace with callActivity', icon: '🔗' },
  keep_manual:  { color: '#6b7280',  label: 'Keep manual for now', icon: '👤' },
}

function TaskSuggestionRow({ sug }: { sug: TaskSuggestion }) {
  const [open, setOpen] = useState(false)
  const am = ACTION_META[sug.action]
  return (
    <div style={{ borderBottom: '1px solid #12121e' }}>
      <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center',
        gap: 10, padding: '9px 14px', cursor: 'pointer',
        background: open ? 'rgba(255,255,255,0.02)' : 'transparent' }}>
        <span style={{ fontSize: 13 }}>{am.icon}</span>
        <span style={{ flex: 1, color: '#e2e8f0', fontSize: 12, fontWeight: 600,
          fontFamily: 'Inter,sans-serif', overflow: 'hidden', textOverflow: 'ellipsis',
          whiteSpace: 'nowrap' }}>
          {sug.originalTask.name || sug.originalTask.id}
        </span>
        {sug.match.bestMatch && (
          <span style={{ fontFamily: 'monospace', fontSize: 10, color: am.color,
            background: `${am.color}12`, padding: '1px 7px', borderRadius: 4 }}>
            {sug.match.bestMatch.id}
          </span>
        )}
        <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 8, fontWeight: 700,
          color: am.color, background: `${am.color}15`, border: `1px solid ${am.color}30`,
          flexShrink: 0, fontFamily: 'Inter,sans-serif' }}>
          {am.label}
        </span>
        <span style={{ color: '#4b5568', fontSize: 11 }}>{open ? '▲' : '▼'}</span>
      </div>
      {open && (
        <div style={{ padding: '6px 14px 12px 44px', borderTop: '1px solid #0e0e1e' }}>
          <p style={{ margin: '0 0 6px', color: '#6b7280', fontSize: 11, lineHeight: 1.5,
            fontFamily: 'Inter,sans-serif' }}>{sug.rationale}</p>
          {sug.proposedJobType && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ color: '#4b5568', fontSize: 10 }}>Proposed job type:</span>
              <code style={{ color: '#4c9eff', fontSize: 10, background: 'rgba(76,158,255,0.08)',
                padding: '1px 7px', borderRadius: 4 }}>{sug.proposedJobType}</code>
            </div>
          )}
          <div style={{ marginTop: 4, color: '#4b5568', fontSize: 10 }}>
            Est. saving: <span style={{ color: am.color }}>{sug.estimatedSaving}</span>
          </div>
        </div>
      )}
    </div>
  )
}

function downloadBpmn(xml: string, filename: string) {
  const blob = new Blob([xml], { type: 'application/xml' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

export default function ToBeSuggesterPanel({
  parsed, report
}: { parsed: ParsedProcess; report: TaxonomyReport }) {
  const suggestion: ToBeSuggestion = useMemo(
    () => buildToBeSuggestions(parsed, report),
    [parsed, report]
  )

  const [view, setView] = useState<'flow' | 'list'>('flow')
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const hoveredSug = useMemo(
    () => suggestion.taskSuggestions.find(s => s.originalTask.id === hoveredId) ?? null,
    [hoveredId, suggestion]
  )

  const handleHover = useCallback((id: string | null) => setHoveredId(id), [])

  const byAction = useMemo(() => ({
    automate:      suggestion.taskSuggestions.filter(s => s.action === 'automate'),
    call_activity: suggestion.taskSuggestions.filter(s => s.action === 'call_activity'),
    keep_manual:   suggestion.taskSuggestions.filter(s => s.action === 'keep_manual'),
    already_auto:  suggestion.taskSuggestions.filter(s => s.action === 'already_auto'),
  }), [suggestion])

  const stpColor = suggestion.stpLiftEstimate >= 70 ? '#22c55e'
    : suggestion.stpLiftEstimate >= 40 ? '#eab308' : '#ef4444'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      fontFamily: 'Inter,sans-serif' }}>

      {/* Header */}
      <div style={{ padding: '12px 14px', borderBottom: '1px solid #1e1e38',
        flexShrink: 0, background: 'rgba(76,158,255,0.03)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ color: '#4c9eff', fontSize: 10, fontWeight: 800,
              textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 2 }}>
              Auto-Generated To-Be Proposal
            </div>
            <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 700 }}>
              {parsed.name || parsed.id}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, marginLeft: 16 }}>
            {[
              { label: 'To automate', value: byAction.automate.length + byAction.call_activity.length, color: '#4c9eff' },
              { label: 'Keep manual', value: byAction.keep_manual.length, color: '#6b7280' },
              { label: 'Already auto', value: byAction.already_auto.length, color: '#00d4aa' },
              { label: 'Projected STP', value: `${suggestion.stpLiftEstimate}%`, color: stpColor },
            ].map(({ label, value, color }) => (
              <div key={label} style={{ textAlign: 'center' }}>
                <div style={{ color, fontSize: 15, fontWeight: 900, lineHeight: 1 }}>{value}</div>
                <div style={{ color: '#4b5568', fontSize: 9 }}>{label}</div>
              </div>
            ))}
          </div>
          <button onClick={() => downloadBpmn(suggestion.bpmnXml, suggestion.filename)}
            style={{ marginLeft: 'auto', padding: '7px 14px',
              background: 'rgba(76,158,255,0.1)', border: '1px solid rgba(76,158,255,0.3)',
              color: '#4c9eff', cursor: 'pointer', borderRadius: 6,
              fontSize: 11, fontWeight: 700 }}>
            ⬇ Download to-be .bpmn
          </button>

          {/* View toggle */}
          <div style={{ display: 'flex', border: '1px solid #2a2a40', borderRadius: 6, overflow: 'hidden', flexShrink: 0 }}>
            {(['flow', 'list'] as const).map(v => (
              <button key={v} onClick={() => setView(v)}
                style={{ padding: '5px 12px', fontSize: 10, fontWeight: view === v ? 700 : 400,
                  cursor: 'pointer', border: 'none',
                  background: view === v ? 'rgba(76,158,255,0.15)' : 'transparent',
                  color: view === v ? '#4c9eff' : '#6b7280',
                  fontFamily: 'Inter,sans-serif' }}>
                {v === 'flow' ? '🗺 Flow' : '☰ List'}
              </button>
            ))}
          </div>
        </div>

        {/* STP progress bar */}
        <div style={{ marginTop: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
            <span style={{ color: '#4b5568', fontSize: 10 }}>Projected STP rate</span>
            <span style={{ color: stpColor, fontSize: 10, fontWeight: 700 }}>
              {suggestion.stpLiftEstimate}%
            </span>
          </div>
          <div style={{ height: 6, background: '#1a1a30', borderRadius: 3 }}>
            <div style={{ width: `${suggestion.stpLiftEstimate}%`, height: '100%',
              background: `linear-gradient(90deg, #4c9eff, ${stpColor})`, borderRadius: 3 }}/>
          </div>
        </div>
      </div>

      {/* Instructions */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0,
        background: 'rgba(234,179,8,0.04)' }}>
        <span style={{ color: '#eab308', fontSize: 10, fontWeight: 700 }}>ℹ How to use: </span>
        <span style={{ color: '#4b5568', fontSize: 10 }}>
          Download the .bpmn file and open it in Camunda Modeler. Each task has been annotated with
          the proposed Zeebe job type. Review, adjust, then deploy to your Zeebe engine.
          Tasks marked "Keep manual" need catalogue entries before they can be automated.
        </span>
      </div>

      {/* Task list OR flow view */}
      {view === 'flow' ? (
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <FlowLegend />

          {/* Diagram */}
          <div style={{ overflowX: 'auto', overflowY: 'hidden', flexShrink: 0,
            background: 'rgba(14,14,24,0.8)', padding: '10px 0 6px 0',
            borderBottom: '1px solid #1e1e38' }}>
            <ToBeDiagram
              parsed={parsed} suggestion={suggestion}
              tooltip={hoveredId} onHover={handleHover}
            />
          </div>

          {/* Hover tooltip / task detail */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
            {hoveredSug ? (
              <div style={{ border: `1px solid ${ACT_STYLE[hoveredSug.action]?.stroke ?? '#333'}`,
                borderRadius: 8, padding: 14,
                background: ACT_STYLE[hoveredSug.action]?.fill ?? 'rgba(28,28,38,0.9)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 15 }}>{ACTION_META[hoveredSug.action].icon}</span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#e2e8f0',
                    fontFamily: 'Inter,sans-serif' }}>
                    {hoveredSug.originalTask.name || hoveredSug.originalTask.id}
                  </span>
                  <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 8, fontWeight: 700,
                    color: ACTION_META[hoveredSug.action].color,
                    background: `${ACTION_META[hoveredSug.action].color}18`,
                    border: `1px solid ${ACTION_META[hoveredSug.action].color}35`,
                    marginLeft: 'auto' }}>
                    {ACTION_META[hoveredSug.action].label}
                  </span>
                </div>
                <p style={{ margin: '0 0 8px', color: '#9ca3af', fontSize: 11, lineHeight: 1.6,
                  fontFamily: 'Inter,sans-serif' }}>{hoveredSug.rationale}</p>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  {hoveredSug.proposedJobType && (
                    <div>
                      <div style={{ fontSize: 9, color: '#4b5568', marginBottom: 2,
                        textTransform: 'uppercase', letterSpacing: '0.06em' }}>Proposed job type</div>
                      <code style={{ fontSize: 10, color: '#4c9eff',
                        background: 'rgba(76,158,255,0.08)', padding: '2px 8px', borderRadius: 4 }}>
                        {hoveredSug.proposedJobType}
                      </code>
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: 9, color: '#4b5568', marginBottom: 2,
                      textTransform: 'uppercase', letterSpacing: '0.06em' }}>Estimated saving</div>
                    <span style={{ fontSize: 10, color: ACTION_META[hoveredSug.action].color }}>
                      {hoveredSug.estimatedSaving}
                    </span>
                  </div>
                  {hoveredSug.match.bestMatch && (
                    <div>
                      <div style={{ fontSize: 9, color: '#4b5568', marginBottom: 2,
                        textTransform: 'uppercase', letterSpacing: '0.06em' }}>Catalogue match</div>
                      <span style={{ fontSize: 10, color: '#9ca3af' }}>
                        {hoveredSug.match.bestMatch.id} · {hoveredSug.match.confidence}% confidence
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11, color: '#4b5568', fontFamily: 'Inter,sans-serif',
                  marginBottom: 6 }}>
                  Hover a task node above to see its to-be proposal. Summary:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8 }}>
                  {Object.entries(byAction).filter(([,v]) => v.length > 0).map(([action, items]) => {
                    const am = ACTION_META[action as keyof typeof ACTION_META]
                    const st = ACT_STYLE[action]
                    return (
                      <div key={action} style={{ padding: '10px 12px', borderRadius: 7,
                        border: `1px solid ${st.stroke}30`, background: st.fill }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <span style={{ fontSize: 12 }}>{am.icon}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: st.stroke }}>{am.label}</span>
                          <span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 800,
                            color: st.stroke }}>{items.length}</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {items.slice(0, 3).map(s => (
                            <div key={s.originalTask.id} style={{ fontSize: 9, color: '#6b7280',
                              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {s.originalTask.name || s.originalTask.id}
                            </div>
                          ))}
                          {items.length > 3 && (
                            <div style={{ fontSize: 9, color: '#4b5568' }}>+{items.length - 3} more</div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ── List view (original task-by-task rows) ── */
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {(['automate','call_activity','keep_manual','already_auto'] as const)
            .flatMap(action => byAction[action])
            .map(sug => <TaskSuggestionRow key={sug.originalTask.id} sug={sug} />)
          }
        </div>
      )}
    </div>
  )
}
