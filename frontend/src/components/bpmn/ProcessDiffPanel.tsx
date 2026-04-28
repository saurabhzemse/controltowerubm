// ── Process Diff Panel ────────────────────────────────────────────────────────
import { useState, useCallback } from 'react'
import { parseBpmnXml, type ParsedProcess } from './bpmnParser'
import { diffProcesses, type DiffResult } from './processDiff'

type DiffView = 'summary' | 'added' | 'removed' | 'modified' | 'lanes'

const TYPE_COLOR: Record<string, string> = {
  userTask: '#eab308', serviceTask: '#4c9eff', callActivity: '#00d4aa',
  subProcess: '#9a6fff', task: '#6b7280',
}

function DropZone({ label, color, process: proc, onFile }:
  { label: string; color: string; process: ParsedProcess | null; onFile: (f: File) => void }) {
  const [drag, setDrag] = useState(false)

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDrag(false)
    const f = e.dataTransfer.files[0]; if (f) onFile(f)
  }, [onFile])

  return (
    <div onDragOver={e => { e.preventDefault(); setDrag(true) }}
      onDragLeave={() => setDrag(false)} onDrop={onDrop}
      style={{ flex: 1, border: `2px dashed ${drag ? color : '#2a2a48'}`,
        borderRadius: 8, padding: 14, textAlign: 'center', cursor: 'pointer',
        background: drag ? `${color}08` : proc ? `${color}04` : 'transparent',
        transition: 'all 0.15s' }}
      onClick={() => {
        const inp = document.createElement('input')
        inp.type = 'file'; inp.accept = '.bpmn,.xml'
        inp.onchange = () => { if (inp.files?.[0]) onFile(inp.files[0]) }
        inp.click()
      }}>
      <div style={{ color, fontSize: 9, fontWeight: 800, textTransform: 'uppercase',
        letterSpacing: '0.1em', marginBottom: 4, fontFamily: 'Inter,sans-serif' }}>{label}</div>
      {proc ? (
        <>
          <div style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 700,
            fontFamily: 'Inter,sans-serif' }}>{proc.name || proc.id}</div>
          <div style={{ color: '#4b5568', fontSize: 10, marginTop: 2,
            fontFamily: 'Inter,sans-serif' }}>
            {proc.fileName} · {proc.tasks.length} elements
          </div>
        </>
      ) : (
        <div style={{ color: '#2a2a48', fontSize: 11, fontFamily: 'Inter,sans-serif' }}>
          Drop .bpmn file here
        </div>
      )}
    </div>
  )
}

export default function ProcessDiffPanel() {
  const [aProcess, setAProcess] = useState<ParsedProcess | null>(null)
  const [bProcess, setBProcess] = useState<ParsedProcess | null>(null)
  const [diff,     setDiff]     = useState<DiffResult | null>(null)
  const [view,     setView]     = useState<DiffView>('summary')
  const [error,    setError]    = useState<string | null>(null)

  function loadFile(file: File, setter: (p: ParsedProcess) => void) {
    const reader = new FileReader()
    reader.onload = e => {
      const result = parseBpmnXml(e.target?.result as string, file.name)
      if ('error' in result) { setError(result.error); return }
      setter(result); setError(null)
    }
    reader.readAsText(file)
  }

  function runDiff(a: ParsedProcess, b: ParsedProcess) {
    setDiff(diffProcesses(a, b)); setView('summary')
  }

  const S = diff?.summary

  const VIEWS: { id: DiffView; label: string; count?: number; color: string }[] = [
    { id: 'summary',  label: 'Summary',  color: '#4c9eff' },
    { id: 'added',    label: '+ Added',    count: S?.tasksAdded,    color: '#22c55e' },
    { id: 'removed',  label: '− Removed',  count: S?.tasksRemoved,  color: '#ef4444' },
    { id: 'modified', label: '~ Modified', count: S?.tasksModified, color: '#eab308' },
    { id: 'lanes',    label: '⇄ Lanes',   count: S?.laneChanges,   color: '#9a6fff' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      fontFamily: 'Inter,sans-serif' }}>

      {/* Upload row */}
      <div style={{ display: 'flex', gap: 10, padding: '12px 14px',
        borderBottom: '1px solid #1e1e38', flexShrink: 0, alignItems: 'stretch' }}>
        <DropZone label="AS-IS Process" color="#eab308" process={aProcess}
          onFile={f => { loadFile(f, p => { setAProcess(p); if (bProcess) runDiff(p, bProcess) }) }} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', color: '#4b5568', fontSize: 18, padding: '0 8px' }}>→</div>
        <DropZone label="TO-BE Process" color="#00d4aa" process={bProcess}
          onFile={f => { loadFile(f, p => { setBProcess(p); if (aProcess) runDiff(aProcess, p) }) }} />
        {aProcess && bProcess && (
          <button onClick={() => runDiff(aProcess, bProcess)}
            style={{ padding: '8px 14px', background: 'rgba(0,212,170,0.1)',
              border: '1px solid rgba(0,212,170,0.3)', color: '#00d4aa',
              borderRadius: 6, cursor: 'pointer', fontSize: 11, flexShrink: 0 }}>
            ↻ Re-diff
          </button>
        )}
      </div>

      {error && (
        <div style={{ margin: '8px 14px', padding: '7px 12px',
          background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
          borderRadius: 5, color: '#fca5a5', fontSize: 11 }}>{error}</div>
      )}

      {!diff && (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#2a2a48', fontSize: 12 }}>
          Upload both an as-is and to-be .bpmn file to see the diff
        </div>
      )}

      {diff && (
        <>
          {/* Tab bar */}
          <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
            {VIEWS.map(v => (
              <button key={v.id} onClick={() => setView(v.id)}
                style={{ padding: '7px 14px', background: 'transparent',
                  border: 'none', borderBottom: view === v.id ? `2px solid ${v.color}` : '2px solid transparent',
                  color: view === v.id ? v.color : '#4b5568', cursor: 'pointer',
                  fontSize: 11, fontWeight: view === v.id ? 700 : 400 }}>
                {v.label}
                {v.count !== undefined && (
                  <span style={{ marginLeft: 5, padding: '0 5px', borderRadius: 8,
                    background: v.count > 0 ? `${v.color}18` : 'transparent',
                    color: v.count > 0 ? v.color : '#2a2a48', fontSize: 10, fontWeight: 700 }}>
                    {v.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Content */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px' }}>
            {view === 'summary' && <DiffSummaryView diff={diff} aProcess={aProcess!} bProcess={bProcess!} />}
            {view === 'added'   && <TaskList tasks={diff.added}   color="#22c55e" label="New tasks in to-be" prefix="+" />}
            {view === 'removed' && <TaskList tasks={diff.removed} color="#ef4444" label="Tasks removed from to-be" prefix="−" />}
            {view === 'modified' && (
              <div>
                {diff.modified.length === 0
                  ? <Empty text="No tasks were modified" />
                  : diff.modified.map(m => (
                    <div key={m.id} style={{ background: 'rgba(234,179,8,0.05)',
                      border: '1px solid rgba(234,179,8,0.15)', borderRadius: 7,
                      padding: '10px 12px', marginBottom: 8 }}>
                      <div style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                        {m.name || m.id}
                      </div>
                      {m.changes.map(c => (
                        <div key={c.field} style={{ display: 'flex', gap: 8, alignItems: 'center',
                          marginBottom: 3 }}>
                          <span style={{ color: '#4b5568', fontSize: 10, minWidth: 90 }}>{c.field}</span>
                          <span style={{ color: '#ef4444', fontSize: 10, fontFamily: 'monospace',
                            textDecoration: 'line-through' }}>{c.before}</span>
                          <span style={{ color: '#2a2a48' }}>→</span>
                          <span style={{ color: '#22c55e', fontSize: 10, fontFamily: 'monospace' }}>{c.after}</span>
                        </div>
                      ))}
                    </div>
                  ))
                }
              </div>
            )}
            {view === 'lanes' && (
              <div>
                {diff.laneChanges.length === 0
                  ? <Empty text="No lane ownership changes" />
                  : diff.laneChanges.map(lc => (
                    <div key={lc.taskId} style={{ display: 'flex', gap: 10, alignItems: 'center',
                      marginBottom: 8, padding: '8px 12px',
                      background: 'rgba(154,111,255,0.06)', border: '1px solid rgba(154,111,255,0.15)',
                      borderRadius: 6 }}>
                      <span style={{ color: '#e2e8f0', fontSize: 11, flex: 1 }}>{lc.taskName}</span>
                      <span style={{ color: '#eab308', fontSize: 10, fontFamily: 'monospace' }}>{lc.from}</span>
                      <span style={{ color: '#4b5568' }}>→</span>
                      <span style={{ color: '#9a6fff', fontSize: 10, fontFamily: 'monospace' }}>{lc.to}</span>
                    </div>
                  ))
                }
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function DiffSummaryView({ diff, aProcess, bProcess }:
  { diff: DiffResult; aProcess: ParsedProcess; bProcess: ParsedProcess }) {
  const S = diff.summary
  const chips = [
    { label: 'Tasks added',    value: S.tasksAdded,    color: '#22c55e' },
    { label: 'Tasks removed',  value: S.tasksRemoved,  color: '#ef4444' },
    { label: 'Tasks modified', value: S.tasksModified, color: '#eab308' },
    { label: 'Lane changes',   value: S.laneChanges,   color: '#9a6fff' },
    { label: 'Manual→Auto',    value: S.manualToAuto,  color: '#00d4aa' },
    { label: 'Regressions',    value: S.autoToManual,  color: '#f97316' },
  ]
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 14 }}>
        {chips.map(({ label, value, color }) => (
          <div key={label} style={{ background: `${color}08`, border: `1px solid ${color}25`,
            borderRadius: 7, padding: '10px 12px', textAlign: 'center' }}>
            <div style={{ color, fontSize: 20, fontWeight: 900 }}>{value}</div>
            <div style={{ color: '#4b5568', fontSize: 9 }}>{label}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        {[
          { label: aProcess.fileName, tasks: aProcess.tasks.length, color: '#eab308' },
          { label: bProcess.fileName, tasks: bProcess.tasks.length, color: '#00d4aa' },
        ].map(({ label, tasks, color }) => (
          <div key={label} style={{ flex: 1, background: '#10101e', border: `1px solid ${color}25`,
            borderRadius: 6, padding: '8px 12px' }}>
            <div style={{ color: '#4b5568', fontSize: 9, marginBottom: 2 }}>{color === '#eab308' ? 'As-Is' : 'To-Be'}</div>
            <div style={{ color: '#e2e8f0', fontSize: 11, fontWeight: 700 }}>{label}</div>
            <div style={{ color: '#4b5568', fontSize: 10 }}>{tasks} elements</div>
          </div>
        ))}
        <div style={{ flex: 1, background: '#10101e', border: '1px solid #1e1e38',
          borderRadius: 6, padding: '8px 12px', textAlign: 'center' }}>
          <div style={{ color: '#4b5568', fontSize: 9, marginBottom: 2 }}>Net work task delta</div>
          <div style={{ color: S.netTaskDelta < 0 ? '#22c55e' : S.netTaskDelta > 0 ? '#ef4444' : '#6b7280',
            fontSize: 18, fontWeight: 900 }}>
            {S.netTaskDelta > 0 ? '+' : ''}{S.netTaskDelta}
          </div>
          <div style={{ color: S.complexity === 'simpler' ? '#22c55e' : S.complexity === 'more complex' ? '#ef4444' : '#6b7280', fontSize: 9 }}>
            {S.complexity}
          </div>
        </div>
      </div>

      {S.newJobTypes.length > 0 && (
        <div style={{ background: 'rgba(0,212,170,0.05)', border: '1px solid rgba(0,212,170,0.15)',
          borderRadius: 6, padding: '8px 12px', marginBottom: 8 }}>
          <div style={{ color: '#00d4aa', fontSize: 10, fontWeight: 700, marginBottom: 4 }}>
            New Zeebe job types in to-be
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {S.newJobTypes.map(jt => (
              <span key={jt} style={{ fontFamily: 'monospace', fontSize: 10, color: '#00d4aa',
                background: 'rgba(0,212,170,0.1)', padding: '1px 7px', borderRadius: 4 }}>{jt}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function TaskList({ tasks, color, label, prefix }:
  { tasks: any[]; color: string; label: string; prefix: string }) {
  if (tasks.length === 0) return <Empty text={`No tasks ${prefix === '+' ? 'added' : 'removed'}`} />
  return (
    <div>
      <div style={{ color: '#4b5568', fontSize: 10, marginBottom: 8 }}>{label}</div>
      {tasks.map(t => (
        <div key={t.id} style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 6,
          padding: '7px 12px', background: `${color}06`, border: `1px solid ${color}20`,
          borderRadius: 6 }}>
          <span style={{ color, fontSize: 12, fontWeight: 900, fontFamily: 'monospace' }}>{prefix}</span>
          <span style={{ color: '#e2e8f0', fontSize: 11, flex: 1 }}>{t.name || t.id}</span>
          <span style={{ color: TYPE_COLOR[t.type] ?? '#4b5568', fontSize: 9,
            padding: '1px 6px', borderRadius: 4, background: `${TYPE_COLOR[t.type] ?? '#4b5568'}15` }}>
            {t.type}
          </span>
          {t.lane && <span style={{ color: '#2a2a48', fontSize: 9 }}>{t.lane}</span>}
        </div>
      ))}
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return (
    <div style={{ textAlign: 'center', padding: 30, color: '#2a2a48',
      fontSize: 12, fontFamily: 'Inter,sans-serif' }}>{text}</div>
  )
}
