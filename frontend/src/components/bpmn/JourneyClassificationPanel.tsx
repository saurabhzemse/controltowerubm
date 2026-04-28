// ── Journey Classification Panel (P1) ────────────────────────────────────────
// Shows all seeded processes grouped by journey family, with inline-editable
// classification badges (Global Standard / Global Variant / Market Unique)
// and a variant-delta summary for non-standard journeys.

import { useState, useEffect, useCallback } from 'react'

const API = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080'

// ── Types ─────────────────────────────────────────────────────────────────────
interface ClassifiedProcess {
  process_uuid:      string
  process_id:        string
  process_name:      string | null
  classification:    'global_standard' | 'global_variant' | 'market_unique'
  market_code:       string
  element_count:     number
  already_auto:      number
  can_automate:      number
  keep_manual:       number
  call_activity:     number
  fte_saving_monthly: number | null
  build_cost_gbp:    number | null
  potential_auto_pct: number | null
  loaded_at:         string
}

// ── Classification config ─────────────────────────────────────────────────────
const CLS_CONFIG = {
  global_standard: { label: '🌐 Global Standard', color: '#22c55e', bg: 'rgba(34,197,94,0.1)',  desc: 'Identical process logic across all markets' },
  global_variant:  { label: '⚡ Global Variant',  color: '#eab308', bg: 'rgba(234,179,8,0.1)',  desc: 'Core process is global; 1–3 market-specific steps differ' },
  market_unique:   { label: '🏷️ Market Unique',  color: '#9a6fff', bg: 'rgba(154,111,255,0.1)', desc: 'Bespoke journey; not in global simplification programme' },
}
const CLS_CYCLE: Array<ClassifiedProcess['classification']> = ['global_standard', 'global_variant', 'market_unique']

const MARKETS = ['SGH', 'MYH', 'UK', 'HK', 'HASE', 'MX', 'FD']
const MARKET_COLOR: Record<string, string> = {
  SGH: '#4c9eff', MYH: '#00d4aa', UK: '#9a6fff', HK: '#f97316',
  HASE: '#eab308', MX: '#e84393', FD: '#22c55e',
}

function fmt(n: number | string | null | undefined, dp = 1) {
  if (n === null || n === undefined || n === '') return '—'
  const num = typeof n === 'string' ? parseFloat(n) : n
  if (isNaN(num)) return '—'
  return num.toFixed(dp)
}
function money(n: number | string | null | undefined) {
  if (n === null || n === undefined || n === '') return '—'
  const num = typeof n === 'string' ? parseFloat(n) : n
  if (isNaN(num)) return '—'
  return num >= 1000 ? `£${(num / 1000).toFixed(0)}k` : `£${num}`
}

// ── Journey row ───────────────────────────────────────────────────────────────
function JourneyRow({ proc, onReclassify }: {
  proc: ClassifiedProcess
  onReclassify: (uuid: string, cls: ClassifiedProcess['classification']) => void
}) {
  const [saving, setSaving] = useState(false)
  const cfg = CLS_CONFIG[proc.classification]
  const total = proc.element_count || 1
  const autoW   = Math.round((proc.already_auto / total) * 100)
  const autoateW = Math.round((proc.can_automate / total) * 100)
  const manualW = Math.round((proc.keep_manual   / total) * 100)
  const callW   = 100 - autoW - autoateW - manualW

  async function cycleClassification() {
    const idx  = CLS_CYCLE.indexOf(proc.classification)
    const next = CLS_CYCLE[(idx + 1) % CLS_CYCLE.length]
    setSaving(true)
    try {
      await fetch(`${API}/api/process-data/process/${proc.process_uuid}/meta`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classification: next }),
      })
      onReclassify(proc.process_uuid, next)
    } finally {
      setSaving(false)
    }
  }

  // derive base journey ID
  const baseId = proc.process_id.match(/^(J\d+)/)?.[1] ?? proc.process_id.substring(0, 6).toUpperCase()

  return (
    <div style={{ border: '1px solid #1e1e38', borderRadius: 8, marginBottom: 7,
      overflow: 'hidden', background: '#09091a' }}>
      <div style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>

        {/* Journey ID badge */}
        <code style={{ color: '#4c9eff', fontSize: 10, fontWeight: 700, minWidth: 44,
          background: 'rgba(76,158,255,0.1)', padding: '2px 7px', borderRadius: 4,
          textAlign: 'center', flexShrink: 0 }}>
          {baseId}
        </code>

        {/* Name */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: '#e2e8f0', fontSize: 11, fontWeight: 700,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {proc.process_name ?? proc.process_id}
          </div>
          <div style={{ color: '#2a2a48', fontSize: 9, marginTop: 1 }}>
            {proc.element_count} elements · {fmt(proc.fte_saving_monthly, 2)} FTE/mo · {money(proc.build_cost_gbp)} build
          </div>
        </div>

        {/* Market chip */}
        <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4,
          color: MARKET_COLOR[proc.market_code] ?? '#6b7280',
          background: `${MARKET_COLOR[proc.market_code] ?? '#6b7280'}14`,
          border: `1px solid ${MARKET_COLOR[proc.market_code] ?? '#6b7280'}28`,
          flexShrink: 0 }}>
          {proc.market_code}
        </span>

        {/* Classification badge — click to cycle */}
        <button
          onClick={cycleClassification}
          disabled={saving}
          title="Click to change classification"
          style={{ fontSize: 9, fontWeight: 700, padding: '3px 9px', borderRadius: 4,
            cursor: saving ? 'wait' : 'pointer', border: `1px solid ${cfg.color}40`,
            color: cfg.color, background: cfg.bg, flexShrink: 0, transition: 'opacity 0.15s',
            opacity: saving ? 0.5 : 1 }}>
          {saving ? '…' : cfg.label}
        </button>

        {/* Potential auto pct */}
        {proc.potential_auto_pct !== null && (
          <span style={{ fontSize: 9, color: '#9a6fff', fontWeight: 700,
            background: 'rgba(154,111,255,0.08)', padding: '2px 7px', borderRadius: 4,
            flexShrink: 0 }}>
            {proc.potential_auto_pct}% potential
          </span>
        )}
      </div>

      {/* Coverage mini-bar */}
      <div style={{ height: 5, display: 'flex', gap: 0, borderTop: '1px solid #0e0e18' }}>
        <div style={{ width: `${autoW}%`,   background: '#22c55e', transition: 'width 0.3s' }} title="Already automated" />
        <div style={{ width: `${autoateW}%`, background: '#4c9eff', transition: 'width 0.3s' }} title="Can automate (existing APIs)" />
        <div style={{ width: `${callW}%`,   background: '#9a6fff', transition: 'width 0.3s' }} title="Call activity / SP reuse" />
        <div style={{ width: `${manualW}%`, background: '#6b7280', transition: 'width 0.3s' }} title="Keep manual" />
      </div>

      {/* Variant delta panel */}
      {proc.classification === 'global_variant' && (
        <div style={{ padding: '6px 12px', background: 'rgba(234,179,8,0.04)',
          borderTop: '1px solid rgba(234,179,8,0.12)' }}>
          <div style={{ fontSize: 9, color: '#eab308', fontWeight: 700, marginBottom: 3 }}>
            ⚡ Variant delta — differs from global standard:
          </div>
          <div style={{ fontSize: 9, color: '#6b7280', lineHeight: 1.6 }}>
            {proc.keep_manual > 0 && (
              <span style={{ marginRight: 12 }}>
                +{proc.keep_manual} regulatory manual step{proc.keep_manual > 1 ? 's' : ''} (market compliance)
              </span>
            )}
            {proc.market_code !== 'GLOBAL' && (
              <span>Market [{proc.market_code}] specific backend connector required</span>
            )}
          </div>
        </div>
      )}

      {/* Market unique warning */}
      {proc.classification === 'market_unique' && (
        <div style={{ padding: '6px 12px', background: 'rgba(154,111,255,0.04)',
          borderTop: '1px solid rgba(154,111,255,0.12)' }}>
          <div style={{ fontSize: 9, color: '#9a6fff', lineHeight: 1.6 }}>
            🏷️ Not in global programme — requires dedicated business case for automation.
            Review benefit stack-up before committing to build.
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main Panel ────────────────────────────────────────────────────────────────
type FilterCls = 'all' | ClassifiedProcess['classification']

export default function JourneyClassificationPanel() {
  const [procs,   setProcs]   = useState<ClassifiedProcess[]>([])
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [filter,  setFilter]  = useState<FilterCls>('all')
  const [search,  setSearch]  = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch(`${API}/api/journey-catalogue/classified`)
      if (!r.ok) throw new Error('API error')
      setProcs(await r.json())
    } catch {
      setError('Cannot reach API')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function handleReclassify(uuid: string, cls: ClassifiedProcess['classification']) {
    setProcs(ps => ps.map(p => p.process_uuid === uuid ? { ...p, classification: cls } : p))
  }

  const gs = procs.filter(p => p.classification === 'global_standard').length
  const gv = procs.filter(p => p.classification === 'global_variant').length
  const mu = procs.filter(p => p.classification === 'market_unique').length

  const visible = procs.filter(p => {
    const matchCls    = filter === 'all' || p.classification === filter
    const matchSearch = !search || (p.process_name ?? p.process_id).toLowerCase().includes(search.toLowerCase())
    return matchCls && matchSearch
  })

  // Projected market reach: unique base IDs × 7 markets
  const baseIds = new Set(procs.map(p => p.process_id.match(/^(J\d+)/)?.[1] ?? p.process_id))
  const projectedTotal = gs * MARKETS.length + gv * MARKETS.length + mu

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%',
      fontFamily: 'Inter,sans-serif', background: '#080812', overflowY: 'auto' }}>

      {/* Header */}
      <div style={{ padding: '10px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 15 }}>🗺️</span>
          <div>
            <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 800 }}>
              Journey Classification
            </div>
            <div style={{ color: '#2a2a48', fontSize: 10 }}>
              50 ops exception journeys · 7 markets · Global vs Variant vs Unique
            </div>
          </div>
          <button onClick={load} style={{ marginLeft: 'auto', padding: '4px 10px',
            background: 'transparent', border: '1px solid #1e1e38', color: '#4b5568',
            borderRadius: 5, cursor: 'pointer', fontSize: 10 }}>
            ↺ Refresh
          </button>
        </div>

        {/* Summary chips */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          {[
            { key: 'all',             label: 'Total',            value: procs.length, color: '#e2e8f0' },
            { key: 'global_standard', label: '🌐 Global Std',    value: gs,           color: '#22c55e' },
            { key: 'global_variant',  label: '⚡ Variant',       value: gv,           color: '#eab308' },
            { key: 'market_unique',   label: '🏷️ Mkt Unique',     value: mu,           color: '#9a6fff' },
            { key: 'all',             label: 'Projected cells',  value: projectedTotal, color: '#4c9eff' },
          ].map(({ key, label, value, color }, i) => (
            <button key={i}
              onClick={() => setFilter(key as FilterCls)}
              style={{ background: filter === key && key !== 'all' ? `${color}18` : '#0c0c1e',
                border: `1px solid ${filter === key ? color : color}18`,
                borderRadius: 6, padding: '5px 12px', textAlign: 'center', cursor: 'pointer',
                minWidth: 70 }}>
              <div style={{ color, fontSize: 13, fontWeight: 900 }}>{value}</div>
              <div style={{ color: '#2a2a48', fontSize: 8 }}>{label}</div>
            </button>
          ))}
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', gap: 14, marginBottom: 8, flexWrap: 'wrap' }}>
          {[
            { color: '#22c55e', label: 'Already automated' },
            { color: '#4c9eff', label: 'Can automate (existing APIs)' },
            { color: '#9a6fff', label: 'Call activity / SP' },
            { color: '#6b7280', label: 'Keep manual' },
          ].map(({ color, label }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 8, height: 8, borderRadius: 2, background: color }} />
              <span style={{ color: '#4b5568', fontSize: 9 }}>{label}</span>
            </div>
          ))}
        </div>

        {/* Search + filter */}
        <div style={{ display: 'flex', gap: 6 }}>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search journeys…"
            style={{ flex: 1, padding: '5px 10px', background: '#0a0a14',
              border: '1px solid #1e1e38', color: '#9ca3af', borderRadius: 5,
              fontSize: 10, outline: 'none' }} />
          {(['all', 'global_standard', 'global_variant', 'market_unique'] as FilterCls[]).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              style={{ padding: '4px 10px', fontSize: 9, borderRadius: 4, cursor: 'pointer',
                background: filter === f ? 'rgba(76,158,255,0.15)' : 'transparent',
                border: `1px solid ${filter === f ? '#4c9eff' : '#1e1e38'}`,
                color: filter === f ? '#4c9eff' : '#4b5568' }}>
              {f === 'all' ? 'All' : f === 'global_standard' ? '🌐' : f === 'global_variant' ? '⚡' : '🏷️'}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, padding: '10px 14px', overflowY: 'auto' }}>

        {loading && <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center', padding: 20 }}>Loading…</div>}

        {error && (
          <div style={{ color: '#4b5568', fontSize: 11, textAlign: 'center', padding: 30 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>⚠️</div>
            <div>{error}</div>
            <div style={{ marginTop: 8, color: '#1e1e38', fontSize: 10 }}>Ensure backend is running at port 8080</div>
          </div>
        )}

        {!loading && !error && visible.length === 0 && (
          <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center', padding: 30 }}>
            {procs.length === 0 ? 'No processes in repository yet.' : 'No matches for current filter.'}
          </div>
        )}

        {/* Classification description */}
        {!loading && !error && Object.entries(CLS_CONFIG).map(([key, cfg]) => {
          const group = visible.filter(p => p.classification === key)
          if (group.length === 0) return null
          return (
            <div key={key} style={{ marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6,
                paddingBottom: 4, borderBottom: `1px solid ${cfg.color}1a` }}>
                <span style={{ fontSize: 10, fontWeight: 800, color: cfg.color }}>{cfg.label}</span>
                <span style={{ fontSize: 9, color: '#2a2a48', flex: 1 }}>{cfg.desc}</span>
                <span style={{ fontSize: 9, color: cfg.color, fontWeight: 700,
                  background: cfg.bg, padding: '1px 7px', borderRadius: 10 }}>
                  {group.length}
                </span>
              </div>
              {group.map(proc => (
                <JourneyRow key={proc.process_uuid} proc={proc} onReclassify={handleReclassify} />
              ))}
            </div>
          )
        })}

        {/* Market reach projection */}
        {!loading && !error && procs.length > 0 && (
          <div style={{ marginTop: 12, padding: '10px 14px', background: '#0c0c1e',
            border: '1px solid #1e1e38', borderRadius: 8 }}>
            <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, marginBottom: 8 }}>
              📊 Journey × Market projection
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4 }}>
              {MARKETS.map(m => (
                <div key={m} style={{ textAlign: 'center', padding: '4px 0' }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: MARKET_COLOR[m],
                    background: `${MARKET_COLOR[m]}14`, padding: '2px 0', borderRadius: 4 }}>
                    {m}
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 900, color: '#e2e8f0', marginTop: 2 }}>
                    {baseIds.size}
                  </div>
                  <div style={{ fontSize: 8, color: '#2a2a48' }}>journeys</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
