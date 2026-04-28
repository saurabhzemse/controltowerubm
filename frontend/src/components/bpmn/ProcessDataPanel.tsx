// ── Process Data Panel ────────────────────────────────────────────────────────
// Browse the JOCA-3 NEXUS process repository: registered processes, element
// inventory, and cross-process shared component map.

import { useState, useEffect, useCallback } from 'react'
import {
  listProcesses, getProcessDetail, getSharedComponents, deleteProcess,
  type ProcessRecord, type ElementRecord, type SharedComponent, type ProcessDetail,
} from './processDataStore'
import SubProcessModal from './SubProcessModal'

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmt(n: number | string | null | undefined, dp = 1, suffix = '') {
  if (n === null || n === undefined || n === '') return '—'
  const num = typeof n === 'string' ? parseFloat(n) : n
  if (isNaN(num)) return '—'
  return `${num.toFixed(dp)}${suffix}`
}
function money(n: number | string | null | undefined) {
  if (n === null || n === undefined || n === '') return '—'
  const num = typeof n === 'string' ? parseFloat(n) : n
  if (isNaN(num)) return '—'
  return num >= 1000 ? `£${(num / 1000).toFixed(0)}k` : `£${num}`
}
function relTime(iso: string) {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (secs < 60) return 'just now'
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`
  return `${Math.floor(secs / 86400)}d ago`
}

const TYPE_COLOR: Record<string, string> = {
  userTask: '#eab308', serviceTask: '#4c9eff', callActivity: '#9a6fff',
  subProcess: '#f97316', exclusiveGateway: '#6b7280', parallelGateway: '#6b7280',
  startEvent: '#22c55e', endEvent: '#ef4444',
}
const ACTION_COLOR: Record<string, string> = {
  already_auto: '#00d4aa', automate: '#4c9eff', call_activity: '#9a6fff',
  keep_manual: '#6b7280',
}
const ACTION_LABEL: Record<string, string> = {
  already_auto: 'Auto', automate: '→ Auto', call_activity: '→ Call', keep_manual: 'Manual',
}

// ── Sub-components ────────────────────────────────────────────────────────────
function StatChip({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div style={{ background: '#0c0c1e', border: `1px solid ${color}20`, borderRadius: 5,
      padding: '4px 10px', textAlign: 'center', minWidth: 60 }}>
      <div style={{ color, fontSize: 13, fontWeight: 900 }}>{value}</div>
      <div style={{ color: '#2a2a48', fontSize: 8 }}>{label}</div>
    </div>
  )
}

function ElementTable({ elements }: { elements: ElementRecord[] }) {
  const [filter, setFilter] = useState('')
  const visible = filter
    ? elements.filter(e =>
        (e.element_name ?? '').toLowerCase().includes(filter.toLowerCase()) ||
        e.element_type.toLowerCase().includes(filter.toLowerCase()) ||
        (e.catalogue_sp_id ?? '').toLowerCase().includes(filter.toLowerCase()))
    : elements

  return (
    <div>
      <input
        value={filter} onChange={e => setFilter(e.target.value)}
        placeholder="Filter elements…"
        style={{ width: '100%', boxSizing: 'border-box', padding: '5px 10px',
          background: '#0a0a14', border: '1px solid #1e1e38', color: '#9ca3af',
          borderRadius: 5, fontSize: 10, marginBottom: 8, outline: 'none' }} />
      <div style={{ fontSize: 9, color: '#2a2a48', marginBottom: 4, fontWeight: 700,
        textTransform: 'uppercase', letterSpacing: '0.06em',
        display: 'grid', gridTemplateColumns: '22px 1fr 80px 80px 60px 70px 90px 60px',
        gap: 4, padding: '0 6px' }}>
        <span/>
        <span>Name</span><span>Type</span><span>Lane</span>
        <span style={{ textAlign: 'center' }}>Action</span>
        <span style={{ textAlign: 'right' }}>SP ID</span>
        <span style={{ textAlign: 'right' }}>Screen</span>
        <span style={{ textAlign: 'right' }}>FTE/mo</span>
      </div>
      {visible.map(el => (
        <div key={el.element_uuid} style={{
          display: 'grid', gridTemplateColumns: '22px 1fr 80px 80px 60px 70px 90px 60px',
          gap: 4, padding: '5px 6px', borderBottom: '1px solid #0e0e18',
          alignItems: 'center' }}>
          <span style={{ fontSize: 9 }}>
            {el.is_automated ? '⚙️' : el.element_type.includes('Gateway') ? '◇' : '○'}
          </span>
          <span style={{ color: '#9ca3af', fontSize: 10, overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {el.element_name ?? el.element_id}
          </span>
          <span style={{ color: TYPE_COLOR[el.element_type] ?? '#4b5568', fontSize: 9,
            fontWeight: 600 }}>
            {el.element_type.replace(/([A-Z])/g, ' $1').trim()}
          </span>
          <span style={{ color: '#4b5568', fontSize: 9, overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {el.lane ?? '—'}
          </span>
          <span style={{ textAlign: 'center' }}>
            {el.automation_action ? (
              <span style={{ fontSize: 8, padding: '1px 5px', borderRadius: 3,
                color: ACTION_COLOR[el.automation_action] ?? '#4b5568',
                background: `${ACTION_COLOR[el.automation_action] ?? '#4b5568'}12` }}>
                {ACTION_LABEL[el.automation_action] ?? el.automation_action}
              </span>
            ) : <span style={{ color: '#1e1e38' }}>—</span>}
          </span>
          <span style={{ textAlign: 'right' }}>
            {el.catalogue_sp_id ? (
              <code style={{ color: '#00d4aa', fontSize: 8,
                background: 'rgba(0,212,170,0.08)', padding: '1px 5px', borderRadius: 3 }}>
                {el.catalogue_sp_id}
              </code>
            ) : <span style={{ color: '#1e1e38', fontSize: 9 }}>—</span>}
          </span>
          {/* P4: Screen overlay */}
          <span style={{ textAlign: 'right' }}>
            {el.screen_system || el.screen_ref ? (
              <span title={el.screen_ref ?? el.screen_system ?? ''}
                style={{ fontSize: 8, color: '#f97316', background: 'rgba(249,115,22,0.08)',
                  padding: '1px 5px', borderRadius: 3, cursor: 'help',
                  overflow: 'hidden', display: 'block',
                  textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 86 }}>
                🖥 {el.screen_system ?? el.screen_ref}
              </span>
            ) : <span style={{ color: '#1e1e38', fontSize: 9 }}>—</span>}
          </span>
          <span style={{ textAlign: 'right', color: el.fte_saving_monthly ? '#22c55e' : '#2a2a48',
            fontSize: 9, fontWeight: el.fte_saving_monthly ? 700 : 400 }}>
            {el.fte_saving_monthly ? Number(el.fte_saving_monthly).toFixed(3) : '—'}
          </span>
        </div>
      ))}
      {visible.length === 0 && (
        <div style={{ color: '#2a2a48', fontSize: 10, textAlign: 'center', padding: '12px 0' }}>
          No elements match filter
        </div>
      )}
    </div>
  )
}

function ProcessRow({ proc, onDelete }: {
  proc: ProcessRecord
  onDelete: (uuid: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [detail, setDetail] = useState<ProcessDetail | null>(null)
  const [loading, setLoading] = useState(false)

  async function expand() {
    if (!expanded && !detail) {
      setLoading(true)
      try {
        const d = await getProcessDetail(proc.process_uuid)
        setDetail(d)
      } catch {
        // silently fail — DB might not be running
      } finally {
        setLoading(false)
      }
    }
    setExpanded(o => !o)
  }

  const typeColor = proc.process_type === 'as_is' ? '#4c9eff' : '#00d4aa'
  const reuseColor = (proc.reuse_rate_pct ?? 0) >= 70 ? '#22c55e'
    : (proc.reuse_rate_pct ?? 0) >= 40 ? '#eab308' : '#ef4444'

  return (
    <div style={{ border: '1px solid #1e1e38', borderRadius: 8, marginBottom: 8, overflow: 'hidden' }}>
      {/* Row header */}
      <div style={{ padding: '9px 12px', background: '#0a0a18', display: 'flex',
        alignItems: 'center', gap: 10, cursor: 'pointer' }}
        onClick={expand}>
        <span style={{ color: '#2a2a48', fontSize: 9 }}>{expanded ? '▲' : '▼'}</span>
        <span style={{ fontSize: 9, padding: '1px 7px', borderRadius: 4, fontWeight: 700,
          color: typeColor, background: `${typeColor}12`, border: `1px solid ${typeColor}25` }}>
          {proc.process_type === 'as_is' ? 'AS-IS' : 'TO-BE'} v{proc.version}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: '#e2e8f0', fontSize: 11, fontWeight: 700,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {proc.process_name ?? proc.process_id}
          </div>
          <div style={{ color: '#2a2a48', fontSize: 9, marginTop: 1 }}>
            {proc.file_name} · {proc.element_count ?? 0} elements · {relTime(proc.loaded_at)}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
          {proc.reuse_rate_pct !== null && (
            <span style={{ fontSize: 9, color: reuseColor, fontWeight: 700,
              background: `${reuseColor}10`, padding: '1px 6px', borderRadius: 4 }}>
              {proc.reuse_rate_pct}% reuse
            </span>
          )}
          {proc.fte_saving_annual !== null && (
            <span style={{ fontSize: 9, color: '#9a6fff', fontWeight: 700,
              background: 'rgba(154,111,255,0.1)', padding: '1px 6px', borderRadius: 4 }}>
              {fmt(proc.fte_saving_annual)} FTE/yr
            </span>
          )}
        </div>
        <button onClick={e => { e.stopPropagation(); onDelete(proc.process_uuid) }}
          title="Delete"
          style={{ background: 'transparent', border: 'none', color: '#2a2a48',
            cursor: 'pointer', fontSize: 12, padding: '0 4px', flexShrink: 0 }}>
          ✕
        </button>
      </div>

      {/* Expanded metrics + elements */}
      {expanded && (
        <div style={{ padding: '10px 12px', background: '#07071a',
          borderTop: '1px solid #0e0e18' }}>
          {/* Metric chips */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            <StatChip label="Work tasks"   value={proc.work_task_count ?? '—'}           color="#e2e8f0" />
            <StatChip label="Auto tasks"   value={proc.auto_task_count ?? '—'}           color="#00d4aa" />
            <StatChip label="Reuse"        value={proc.reuse_rate_pct !== null ? `${proc.reuse_rate_pct}%` : '—'} color="#22c55e" />
            <StatChip label="Auto %"       value={proc.auto_pct !== null ? `${proc.auto_pct}%` : '—'}           color="#4c9eff" />
            <StatChip label="Potential"    value={proc.potential_auto_pct !== null ? `${proc.potential_auto_pct}%` : '—'} color="#9a6fff" />
            <StatChip label="FTE/mo"       value={fmt(proc.fte_saving_monthly, 2)}       color="#22c55e" />
            <StatChip label="FTE/yr"       value={fmt(proc.fte_saving_annual)}            color="#9a6fff" />
            <StatChip label="Build cost"   value={money(proc.build_cost_gbp)}             color="#f97316" />
            <StatChip label="Portfolio"    value={proc.all_market_fte !== null ? `${fmt(proc.all_market_fte)}/mo` : '—'} color="#4c9eff" />
            <StatChip label="STP lift"     value={proc.stp_lift_pct !== null ? `${proc.stp_lift_pct}%` : '—'}   color="#00d4aa" />
          </div>

          {/* Element table */}
          {loading && (
            <div style={{ color: '#2a2a48', fontSize: 10, textAlign: 'center', padding: 8 }}>
              Loading elements…
            </div>
          )}
          {detail && <ElementTable elements={detail.elements} />}
        </div>
      )}
    </div>
  )
}

// ── Main Panel ────────────────────────────────────────────────────────────────
type Tab = 'registry' | 'shared'

export default function ProcessDataPanel() {
  const [tab,        setTab]        = useState<Tab>('registry')
  const [procs,      setProcs]      = useState<ProcessRecord[]>([])
  const [shared,     setShared]     = useState<SharedComponent[]>([])
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [apiOk,      setApiOk]      = useState<boolean | null>(null)
  const [selectedSp, setSelectedSp] = useState<SharedComponent | null>(null)

  const loadRegistry = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const data = await listProcesses()
      setProcs(data)
      setApiOk(true)
    } catch {
      setError('Cannot connect to the API (is the backend running?)')
      setApiOk(false)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadShared = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const data = await getSharedComponents()
      setShared(data)
      setApiOk(true)
    } catch {
      setError('Cannot connect to the API (is the backend running?)')
      setApiOk(false)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (tab === 'registry') loadRegistry()
    else loadShared()
  }, [tab, loadRegistry, loadShared])

  async function handleDelete(uuid: string) {
    if (!confirm('Delete this process and all its elements?')) return
    try { await deleteProcess(uuid); loadRegistry() } catch { /* ignore */ }
  }

  // Totals for summary bar
  const totalProcesses = procs.length
  const asIs = procs.filter(p => p.process_type === 'as_is').length
  const tobe = procs.filter(p => p.process_type === 'to_be').length
  const totalElements = procs.reduce((a, b) => a + (b.element_count ?? 0), 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%',
      overflowY: 'auto', fontFamily: 'Inter,sans-serif', background: '#080812' }}>

      {/* API status banner */}
      {apiOk === false && (
        <div style={{ padding: '7px 14px', background: 'rgba(239,68,68,0.08)',
          borderBottom: '1px solid rgba(239,68,68,0.2)', flexShrink: 0,
          display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 12 }}>⚠️</span>
          <span style={{ color: '#fca5a5', fontSize: 11 }}>
            Backend not reachable. Start the stack with <code style={{ background: '#1a1a30',
              padding: '1px 6px', borderRadius: 3, fontSize: 10 }}>docker compose up</code> to persist data.
          </span>
        </div>
      )}

      {/* Header */}
      <div style={{ padding: '10px 14px 0', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <span style={{ fontSize: 14 }}>💾</span>
          <div>
            <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 800 }}>Process Repository</div>
            <div style={{ color: '#2a2a48', fontSize: 10 }}>
              Custodian: JOCA-3 NEXUS · Nexus Exchange & Unified Store
            </div>
          </div>
          <button onClick={() => tab === 'registry' ? loadRegistry() : loadShared()}
            style={{ marginLeft: 'auto', padding: '4px 10px', background: 'transparent',
              border: '1px solid #1e1e38', color: '#4b5568', borderRadius: 5,
              cursor: 'pointer', fontSize: 10 }}>
            ↺ Refresh
          </button>
        </div>

        {/* Summary chips */}
        {apiOk && (
          <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
            {[
              { label: 'Total processes', value: totalProcesses, color: '#e2e8f0' },
              { label: 'As-is',           value: asIs,           color: '#4c9eff' },
              { label: 'To-be',           value: tobe,           color: '#00d4aa' },
              { label: 'Total elements',  value: totalElements,  color: '#9a6fff' },
            ].map(({ label, value, color }) => (
              <div key={label} style={{ background: '#0c0c1e', border: `1px solid ${color}15`,
                borderRadius: 5, padding: '4px 10px', textAlign: 'center' }}>
                <div style={{ color, fontSize: 14, fontWeight: 900 }}>{value}</div>
                <div style={{ color: '#2a2a48', fontSize: 8 }}>{label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 2, borderBottom: '1px solid #1e1e38', marginBottom: 10 }}>
          {([
            { id: 'registry', label: '📋 Process Registry' },
            { id: 'shared',   label: '♻️ Shared Components' },
          ] as { id: Tab; label: string }[]).map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{ padding: '5px 12px', background: 'transparent', border: 'none',
                cursor: 'pointer', fontSize: 10, fontWeight: tab === t.id ? 700 : 400,
                color: tab === t.id ? '#4c9eff' : '#4b5568',
                borderBottom: tab === t.id ? '2px solid #4c9eff' : '2px solid transparent',
                marginBottom: -1 }}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, padding: '0 14px 14px', overflowY: 'auto' }}>

        {loading && (
          <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center', padding: '20px 0' }}>
            Loading…
          </div>
        )}

        {error && !loading && (
          <div style={{ color: '#4b5568', fontSize: 11, textAlign: 'center',
            padding: '30px 20px', lineHeight: 1.8 }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>🗄️</div>
            <div style={{ color: '#6b7280', fontWeight: 700, marginBottom: 8 }}>No data yet</div>
            <div>{error}</div>
            <div style={{ marginTop: 12, color: '#2a2a48', fontSize: 10 }}>
              Once the backend is running, load a BPMN file and run an AI Assessment.
              JOCA-3 NEXUS will persist the process data automatically when you accept the "Load to Repository" step.
            </div>
          </div>
        )}

        {/* ── Process Registry tab ── */}
        {tab === 'registry' && !loading && !error && (
          procs.length === 0 ? (
            <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center',
              padding: '30px 20px', lineHeight: 1.8 }}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>📭</div>
              <div>No processes persisted yet.</div>
              <div>Run an AI Assessment and accept the "Load to Repository" step.</div>
            </div>
          ) : (
            <div>
              {procs.map(proc => (
                <ProcessRow key={proc.process_uuid} proc={proc} onDelete={handleDelete} />
              ))}
            </div>
          )
        )}

        {/* ── Shared Components tab ── */}
        {tab === 'shared' && !loading && !error && (
          shared.length === 0 ? (
            <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center',
              padding: '30px 20px', lineHeight: 1.8 }}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>♻️</div>
              <div>No shared SP components yet.</div>
              <div>Components appear here when the same catalogue SP is referenced in multiple processes.</div>
            </div>
          ) : (
            <div>
              <div style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700,
                textTransform: 'uppercase', letterSpacing: '0.06em',
                display: 'grid', gridTemplateColumns: '100px 1fr 60px 60px 60px',
                gap: 8, padding: '0 10px 6px', marginBottom: 4,
                borderBottom: '1px solid #1e1e38' }}>
                <span>SP ID</span><span>Used by</span>
                <span style={{ textAlign: 'center' }}>Processes</span>
                <span style={{ textAlign: 'center' }}>Elements</span>
                <span style={{ textAlign: 'center' }}>Confidence</span>
              </div>
              <div style={{ fontSize: 9, color: '#2a2a48', padding: '4px 10px 6px',
                borderBottom: '1px solid #0e0e18', marginBottom: 2 }}>
                💡 Double-click any row to visualise the sub-process
              </div>
              {shared.map(sp => (
                <div key={sp.catalogue_sp_id}
                  onDoubleClick={() => setSelectedSp(sp)}
                  title="Double-click to visualise this sub-process"
                  style={{ display: 'grid', gridTemplateColumns: '100px 1fr 60px 60px 60px',
                    gap: 8, padding: '8px 10px', borderBottom: '1px solid #0e0e18',
                    alignItems: 'start', cursor: 'pointer',
                    transition: 'background 0.1s' }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#0f0f2a')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <code style={{ color: '#00d4aa', fontSize: 10, fontWeight: 700,
                    background: 'rgba(0,212,170,0.08)', padding: '2px 6px', borderRadius: 3,
                    display: 'block', whiteSpace: 'nowrap' }}>
                    {sp.catalogue_sp_id}
                  </code>
                  <div>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {(sp.process_names ?? []).map(n => (
                        <span key={n} style={{ fontSize: 9, color: '#6b7280',
                          background: '#0c0c1e', padding: '1px 6px', borderRadius: 3,
                          border: '1px solid #1e1e38' }}>
                          {n.length > 30 ? n.substring(0, 28) + '…' : n}
                        </span>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                      {(sp.actions ?? []).filter(Boolean).map(a => (
                        <span key={a} style={{ fontSize: 8, color: ACTION_COLOR[a] ?? '#4b5568',
                          background: `${ACTION_COLOR[a] ?? '#4b5568'}10`,
                          padding: '1px 5px', borderRadius: 3 }}>
                          {ACTION_LABEL[a] ?? a}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div style={{ color: sp.process_count >= 3 ? '#22c55e' : '#4c9eff',
                    fontSize: 13, fontWeight: 900, textAlign: 'center' }}>
                    {sp.process_count}
                  </div>
                  <div style={{ color: '#9ca3af', fontSize: 12, fontWeight: 700,
                    textAlign: 'center' }}>
                    {sp.element_count}
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <span style={{ fontSize: 10, color: (sp.avg_confidence ?? 0) >= 85 ? '#22c55e'
                      : (sp.avg_confidence ?? 0) >= 70 ? '#eab308' : '#4b5568',
                      fontWeight: 700 }}>
                      {sp.avg_confidence !== null ? `${sp.avg_confidence}%` : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* ── Sub-process visualisation modal ── */}
      {selectedSp && (
        <SubProcessModal
          spId={selectedSp.catalogue_sp_id}
          usage={{
            process_count:  selectedSp.process_count,
            element_count:  selectedSp.element_count,
            process_names:  selectedSp.process_names ?? [],
            actions:        selectedSp.actions ?? [],
            avg_confidence: selectedSp.avg_confidence !== null ? selectedSp.avg_confidence : undefined,
          }}
          onClose={() => setSelectedSp(null)}
        />
      )}
    </div>
  )
}
