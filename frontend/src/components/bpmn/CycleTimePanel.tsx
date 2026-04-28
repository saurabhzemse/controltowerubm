// ── Cycle Time Analyser Panel ─────────────────────────────────────────────────
import { useState, useMemo } from 'react'
import type { ParsedProcess } from './bpmnParser'
import { analyseCycleTime, buildDefaultDurations, formatDuration }
  from './cycleTimeAnalyser'

const TYPE_ICON: Record<string,string> = {
  userTask:'👤', serviceTask:'⚙️', subProcess:'📦', callActivity:'🔗',
  startEvent:'◯', endEvent:'⊛', exclusiveGateway:'⬦', parallelGateway:'⊕', task:'▪️',
}

export default function CycleTimePanel({ parsed }: { parsed: ParsedProcess }) {
  const [durations, setDurations] = useState<Record<string, number>>(
    buildDefaultDurations(parsed)
  )
  const [showAll, setShowAll] = useState(false)

  const result = useMemo(() => analyseCycleTime(parsed, durations), [durations, parsed])

  function set(id: string, val: number) {
    setDurations(prev => ({ ...prev, [id]: Math.max(0, val) }))
  }

  const maxPath = result.maxMins
  const allTasks = parsed.tasks

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      fontFamily: 'Inter,sans-serif' }}>

      {/* Summary strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)',
        borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
        {[
          { label: 'Min Cycle Time', value: formatDuration(result.minMins), color: '#22c55e',
            sub: 'Happy path' },
          { label: 'Max Cycle Time', value: formatDuration(result.maxMins), color: '#ef4444',
            sub: 'Critical path' },
          { label: 'Avg Cycle Time', value: formatDuration(result.avgMins), color: '#4c9eff',
            sub: `${result.allPaths.length} paths` },
          { label: 'Bottleneck',
            value: result.bottlenecks[0]
              ? result.bottlenecks[0].taskName.substring(0,20) + (result.bottlenecks[0].taskName.length > 20 ? '…' : '')
              : 'None',
            color: '#f97316', sub: result.bottlenecks[0] ? formatDuration(result.bottlenecks[0].durationMins) : '—' },
        ].map(({ label, value, color, sub }) => (
          <div key={label} style={{ padding: '10px 12px', borderRight: '1px solid #1e1e38',
            textAlign: 'center' }}>
            <div style={{ color: '#4b5568', fontSize: 9, textTransform: 'uppercase',
              letterSpacing: '0.06em', marginBottom: 3 }}>{label}</div>
            <div style={{ color, fontSize: 15, fontWeight: 900, lineHeight: 1.2 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 9, marginTop: 2 }}>{sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Task duration inputs */}
        <div style={{ width: 340, borderRight: '1px solid #1e1e38', overflowY: 'auto', flexShrink: 0 }}>
          <div style={{ padding: '8px 12px', borderBottom: '1px solid #1e1e38',
            color: '#4b5568', fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: '0.06em' }}>
            Task Durations (minutes)
          </div>
          {allTasks
            .filter(t => t.type !== 'startEvent' && t.type !== 'endEvent' ||
              Object.keys(durations).includes(t.id))
            .map(task => {
              const onCritical = result.criticalPath.includes(task.id)
              return (
                <div key={task.id} style={{ padding: '6px 12px',
                  borderBottom: '1px solid #0e0e1e', display: 'flex',
                  alignItems: 'center', gap: 8,
                  background: onCritical ? 'rgba(239,68,68,0.04)' : 'transparent',
                  borderLeft: onCritical ? '3px solid #ef4444' : '3px solid transparent' }}>
                  <span style={{ fontSize: 12, flexShrink: 0 }}>{TYPE_ICON[task.type] ?? '▪️'}</span>
                  <span style={{ flex: 1, color: onCritical ? '#fca5a5' : '#9ca3af',
                    fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {task.name || task.id}
                  </span>
                  <input type="number" min={0} max={9999} value={durations[task.id] ?? 0}
                    onChange={e => set(task.id, Number(e.target.value))}
                    style={{ width: 60, padding: '2px 5px', background: '#1a1a30',
                      border: `1px solid ${onCritical ? '#ef444440' : '#252545'}`,
                      color: onCritical ? '#fca5a5' : '#e2e8f0',
                      borderRadius: 4, fontSize: 11, textAlign: 'right',
                      fontFamily: 'Inter,sans-serif' }}/>
                  <span style={{ color: '#2a2a48', fontSize: 9 }}>min</span>
                </div>
              )
            })}
        </div>

        {/* Path visualisation */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            marginBottom: 10 }}>
            <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700,
              textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Execution Paths ({result.allPaths.length})
            </div>
            {result.allPaths.length > 5 && (
              <button onClick={() => setShowAll(s => !s)}
                style={{ fontSize: 9, padding: '3px 8px', background: 'rgba(76,158,255,0.08)',
                  border: '1px solid rgba(76,158,255,0.2)', color: '#4c9eff',
                  borderRadius: 5, cursor: 'pointer' }}>
                {showAll ? 'Show top 5' : `Show all ${result.allPaths.length}`}
              </button>
            )}
          </div>

          {(showAll ? result.allPaths : result.allPaths.slice(0,8))
            .sort((a,b) => b.totalMins - a.totalMins)
            .map((path, i) => {
              const pct = maxPath > 0 ? Math.round((path.totalMins / maxPath) * 100) : 0
              const color = path.isCritical ? '#ef4444' : pct >= 80 ? '#f97316'
                : pct >= 60 ? '#eab308' : '#22c55e'
              return (
                <div key={i} style={{ marginBottom: 10, padding: '8px 12px',
                  background: path.isCritical ? 'rgba(239,68,68,0.06)' : '#10101e',
                  border: `1px solid ${path.isCritical ? 'rgba(239,68,68,0.25)' : '#1e1e38'}`,
                  borderRadius: 7 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                    {path.isCritical && (
                      <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 4,
                        background: 'rgba(239,68,68,0.15)', color: '#ef4444',
                        fontWeight: 800, textTransform: 'uppercase' as const }}>Critical</span>
                    )}
                    <span style={{ color, fontSize: 12, fontWeight: 700, marginLeft: 'auto' }}>
                      {formatDuration(path.totalMins)}
                    </span>
                  </div>
                  <div style={{ height: 5, background: '#1a1a30', borderRadius: 3, marginBottom: 6 }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: color,
                      borderRadius: 3 }}/>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {path.labels.slice(0,8).map((l, j) => (
                      <span key={j} style={{ fontSize: 9, color: '#4b5568',
                        fontFamily: 'Inter,sans-serif' }}>
                        {l.substring(0,18)}{l.length > 18 ? '…' : ''}
                        {j < path.labels.length - 1 && <span style={{ color: '#1e1e38' }}> → </span>}
                      </span>
                    ))}
                    {path.labels.length > 8 && (
                      <span style={{ color: '#2a2a48', fontSize: 9 }}>+{path.labels.length-8} more</span>
                    )}
                  </div>
                </div>
              )
            })}

          {/* Bottleneck table */}
          {result.bottlenecks.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ color: '#f97316', fontSize: 10, fontWeight: 700,
                textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                🔴 Critical Path Bottlenecks
              </div>
              {result.bottlenecks.map((b, i) => (
                <div key={b.taskId} style={{ display: 'flex', gap: 10, alignItems: 'center',
                  marginBottom: 5, padding: '6px 10px',
                  background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.12)',
                  borderRadius: 5 }}>
                  <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 800,
                    fontFamily: 'monospace', minWidth: 16 }}>#{i+1}</span>
                  <span style={{ flex: 1, color: '#e2e8f0', fontSize: 11 }}>{b.taskName}</span>
                  <span style={{ color: '#f97316', fontSize: 11, fontWeight: 700 }}>
                    {formatDuration(b.durationMins)}
                  </span>
                  <span style={{ color: '#4b5568', fontSize: 9 }}>
                    in {b.appearsInPaths} path{b.appearsInPaths !== 1 ? 's' : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
