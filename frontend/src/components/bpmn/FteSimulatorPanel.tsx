// ── FTE What-If Simulator Panel ───────────────────────────────────────────────
import { useState, useMemo } from 'react'
import type { ParsedProcess } from './bpmnParser'
import { simulateFte, buildDefaultConfigs, type TaskConfig, type FteSimResult }
  from './fteSimulator'

const WORK_TYPES = new Set(['userTask','serviceTask','subProcess','callActivity','task'])
const TYPE_ICON: Record<string, string> = {
  userTask:'👤', serviceTask:'⚙️', subProcess:'📦', callActivity:'🔗', task:'▪️',
}

function FteBar({ baseline, simulated }: { baseline: number; simulated: number }) {
  const max = Math.max(baseline, 0.01)
  const savingPct = baseline > 0 ? Math.round(((baseline - simulated) / baseline) * 100) : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ flex: 1, height: 6, background: '#1a1a30', borderRadius: 3, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, height: '100%',
          width: `${Math.min(100,(baseline/max)*100)}%`, background: '#374151', borderRadius: 3 }}/>
        <div style={{ position: 'absolute', left: 0, top: 0, height: '100%',
          width: `${Math.min(100,(simulated/max)*100)}%`, background: '#4c9eff', borderRadius: 3 }}/>
      </div>
      <span style={{ fontSize: 10, color: savingPct > 0 ? '#00d4aa' : '#6b7280',
        fontWeight: 700, flexShrink: 0, fontFamily: 'Inter,sans-serif',
        minWidth: 36, textAlign: 'right' }}>
        {savingPct > 0 ? `-${savingPct}%` : '—'}
      </span>
    </div>
  )
}

export default function FteSimulatorPanel({ parsed }: { parsed: ParsedProcess }) {
  const workTasks = parsed.tasks.filter(t => WORK_TYPES.has(t.type))
  const [configs, setConfigs] = useState<Record<string, TaskConfig>>(buildDefaultConfigs(parsed))
  const [globalVolume, setGlobalVolume] = useState(1000)

  const result: FteSimResult = useMemo(() =>
    simulateFte(parsed, configs), [configs, parsed])

  function update(taskId: string, field: keyof TaskConfig, value: number | boolean) {
    setConfigs(prev => ({
      ...prev,
      [taskId]: { ...prev[taskId], [field]: value },
    }))
  }

  function applyGlobalVolume() {
    setConfigs(prev => {
      const next = { ...prev }
      for (const id of Object.keys(next)) next[id] = { ...next[id], monthlyVolume: globalVolume }
      return next
    })
  }

  const RAG = result.totalSavingPct >= 50 ? '#22c55e'
    : result.totalSavingPct >= 25 ? '#eab308' : '#ef4444'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      fontFamily: 'Inter,sans-serif' }}>

      {/* ── Summary strip ──────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 0,
        borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
        {[
          { label: 'Baseline FTE',   value: result.totalBaselineFte,    color: '#6b7280', unit: 'FTE/mo' },
          { label: 'Simulated FTE',  value: result.totalSimulatedFte,   color: '#4c9eff', unit: 'FTE/mo' },
          { label: 'Saving',         value: result.totalFteSaving,      color: RAG,        unit: 'FTE/mo' },
          { label: 'Annual Saving',  value: result.annualisedFteSaving, color: '#9a6fff',  unit: 'FTE/yr' },
          { label: 'Break-even',     value: result.breakEvenMonths,     color: '#eab308',  unit: 'months' },
        ].map(({ label, value, color, unit }) => (
          <div key={label} style={{ padding: '10px 12px', borderRight: '1px solid #1e1e38',
            textAlign: 'center' }}>
            <div style={{ color: '#4b5568', fontSize: 9, textTransform: 'uppercase',
              letterSpacing: '0.06em', marginBottom: 3 }}>{label}</div>
            <div style={{ color, fontSize: 18, fontWeight: 900, lineHeight: 1 }}>
              {typeof value === 'number' ? value.toFixed(value < 10 ? 2 : 1) : value}
            </div>
            <div style={{ color: '#2a2a48', fontSize: 9, marginTop: 1 }}>{unit}</div>
          </div>
        ))}
      </div>

      {/* ── Global volume control ───────────────────────────────────────────── */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0,
        display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ color: '#4b5568', fontSize: 10 }}>Global monthly volume:</span>
        <input type="number" value={globalVolume} onChange={e => setGlobalVolume(Number(e.target.value))}
          style={{ width: 80, padding: '3px 7px', background: '#1a1a30', border: '1px solid #2a2a48',
            color: '#e2e8f0', borderRadius: 5, fontSize: 11, fontFamily: 'Inter,sans-serif' }}/>
        <button onClick={applyGlobalVolume}
          style={{ padding: '3px 10px', background: 'rgba(76,158,255,0.08)',
            border: '1px solid rgba(76,158,255,0.25)', color: '#4c9eff',
            borderRadius: 5, cursor: 'pointer', fontSize: 10 }}>
          Apply to all tasks
        </button>
        <span style={{ marginLeft: 'auto', color: '#2a2a48', fontSize: 10 }}>
          ← Grey bar = baseline, blue bar = simulated
        </span>
      </div>

      {/* ── Task table ─────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {/* Header */}
        <div style={{ display: 'grid',
          gridTemplateColumns: '28px 1fr 90px 90px 80px 80px 110px',
          gap: 0, padding: '5px 14px', borderBottom: '1px solid #1e1e38',
          position: 'sticky', top: 0, background: '#0c0c1a', zIndex: 1 }}>
          {['','Task','Mins/tx','Volume/mo','Auto %','On/Off','Saving'].map(h => (
            <span key={h} style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700,
              textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</span>
          ))}
        </div>

        {workTasks.map(task => {
          const cfg = configs[task.id]
          if (!cfg) return null
          const sim = result.perTask.find(p => p.taskId === task.id)
          return (
            <div key={task.id} style={{ display: 'grid',
              gridTemplateColumns: '28px 1fr 90px 90px 80px 80px 110px',
              gap: 0, padding: '7px 14px', borderBottom: '1px solid #12121e',
              alignItems: 'center',
              opacity: cfg.included ? 1 : 0.35 }}>
              <span style={{ fontSize: 13 }}>{TYPE_ICON[task.type] ?? '▪️'}</span>
              <div>
                <div style={{ color: '#e2e8f0', fontSize: 11, fontWeight: 600,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {task.name || task.id}
                </div>
                {task.lane && <div style={{ color: '#2a2a48', fontSize: 9 }}>{task.lane}</div>}
              </div>
              {/* Mins per tx */}
              <input type="number" min={0} max={999} value={cfg.minutesPerInstance}
                onChange={e => update(task.id, 'minutesPerInstance', Number(e.target.value))}
                style={{ width: '80%', padding: '3px 6px', background: '#1a1a30',
                  border: '1px solid #252545', color: '#e2e8f0', borderRadius: 4,
                  fontSize: 11, fontFamily: 'Inter,sans-serif' }} />
              {/* Volume */}
              <input type="number" min={0} value={cfg.monthlyVolume}
                onChange={e => update(task.id, 'monthlyVolume', Number(e.target.value))}
                style={{ width: '80%', padding: '3px 6px', background: '#1a1a30',
                  border: '1px solid #252545', color: '#e2e8f0', borderRadius: 4,
                  fontSize: 11, fontFamily: 'Inter,sans-serif' }} />
              {/* Automation % */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <input type="range" min={0} max={100} step={5} value={cfg.automationPct}
                  onChange={e => update(task.id, 'automationPct', Number(e.target.value))}
                  style={{ width: '85%', accentColor: '#00d4aa' }}/>
                <span style={{ color: '#00d4aa', fontSize: 9, fontWeight: 700 }}>
                  {cfg.automationPct}%
                </span>
              </div>
              {/* Toggle */}
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input type="checkbox" checked={cfg.included}
                  onChange={e => update(task.id, 'included', e.target.checked)}
                  style={{ accentColor: '#9a6fff' }}/>
                <span style={{ color: '#4b5568', fontSize: 9 }}>include</span>
              </label>
              {/* Saving bar */}
              {sim ? (
                <FteBar baseline={sim.baselineFte} simulated={sim.simulatedFte} />
              ) : <span/>}
            </div>
          )
        })}
      </div>

      {/* ── Market extrapolation ────────────────────────────────────────────── */}
      <div style={{ borderTop: '1px solid #1e1e38', padding: '10px 14px', flexShrink: 0 }}>
        <div style={{ color: '#4b5568', fontSize: 9, fontWeight: 700,
          textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
          FTE saving extrapolated across 7 markets
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {result.perMarket.map(m => (
            <div key={m.market} style={{ background: '#10101e', border: '1px solid #1e1e38',
              borderRadius: 6, padding: '6px 10px', textAlign: 'center', minWidth: 80 }}>
              <div style={{ color: '#00d4aa', fontSize: 13, fontWeight: 900 }}>
                {m.fteSaving.toFixed(1)}
              </div>
              <div style={{ color: '#4b5568', fontSize: 9 }}>{m.market}</div>
              <div style={{ color: '#2a2a48', fontSize: 8 }}>FTE/mo</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
