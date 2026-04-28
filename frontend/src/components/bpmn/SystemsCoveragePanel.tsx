// ── Systems & API Coverage Panel (P2) ────────────────────────────────────────
// Shows per-journey automation coverage bars (green=existing API, amber=needs
// build, red=manual) and an API catalogue × 7-market availability heat matrix.

import { useState, useEffect, useCallback } from 'react'

const API = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080'

// ── Types ─────────────────────────────────────────────────────────────────────
interface MarketCoverage { market: string; status: 'built' | 'planned' | 'not_needed'; built_date: string | null }
interface ConnectorRow {
  connector_id:    string
  connector_name:  string
  system:          string
  scope:           string
  market_coverage: MarketCoverage[]
}
interface JourneyRow {
  process_uuid:       string
  process_id:         string
  process_name:       string | null
  classification:     string
  market_code:        string
  total_elements:     number
  already_auto:       number
  can_automate:       number
  keep_manual:        number
  call_activity:      number
  fte_saving_monthly: number | null
  build_cost_gbp:     number | null
  potential_auto_pct: number | null
}

const MARKETS = ['SGH', 'MYH', 'UK', 'HK', 'HASE', 'MX', 'FD']
const MARKET_COLOR: Record<string, string> = {
  SGH: '#4c9eff', MYH: '#00d4aa', UK: '#9a6fff', HK: '#f97316',
  HASE: '#eab308', MX: '#e84393', FD: '#22c55e',
}

function pct(a: number, total: number) {
  if (!total) return 0
  return Math.max(1, Math.round((a / total) * 100))
}
function fmt(n: number | string | null | undefined, dp = 1) {
  if (n === null || n === undefined) return '—'
  const num = typeof n === 'string' ? parseFloat(n) : n
  if (isNaN(num)) return '—'
  return num.toFixed(dp)
}
function money(n: number | string | null | undefined) {
  if (!n) return '—'
  const num = typeof n === 'string' ? parseFloat(n) : n
  return num >= 1000 ? `£${(num / 1000).toFixed(0)}k` : `£${num}`
}

// ── Journey coverage bar ──────────────────────────────────────────────────────
function CoverageBar({ j }: { j: JourneyRow }) {
  const t   = j.total_elements || 1
  const g   = pct(j.already_auto, t)
  const b   = pct(j.can_automate, t)
  const cv  = pct(j.call_activity, t)
  const red = pct(j.keep_manual, t)
  const name = (j.process_name ?? j.process_id).replace(/_/g, ' ')
  const baseId = j.process_id.match(/^(J\d+)/)?.[1] ?? j.process_id.substring(0, 6)

  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
        <code style={{ fontSize: 9, color: '#4c9eff', background: 'rgba(76,158,255,0.1)',
          padding: '1px 6px', borderRadius: 3, minWidth: 38, textAlign: 'center',
          flexShrink: 0 }}>{baseId}</code>
        <span style={{ fontSize: 10, color: '#9ca3af', flex: 1, overflow: 'hidden',
          textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {name.length > 42 ? name.substring(0, 40) + '…' : name}
        </span>
        <span style={{ fontSize: 9, color: '#2a2a48', flexShrink: 0 }}>
          {j.total_elements} steps
        </span>
        <span style={{ fontSize: 9, color: '#22c55e', fontWeight: 700, flexShrink: 0 }}>
          {j.potential_auto_pct !== null ? `${j.potential_auto_pct}% auto` : '—'}
        </span>
      </div>
      {/* Stacked bar */}
      <div style={{ height: 10, display: 'flex', borderRadius: 3, overflow: 'hidden',
        background: '#0e0e18' }}>
        <div style={{ width: `${g}%`,   background: '#22c55e' }} title={`${j.already_auto} already automated`} />
        <div style={{ width: `${b}%`,   background: '#4c9eff' }} title={`${j.can_automate} can automate with existing APIs`} />
        <div style={{ width: `${cv}%`,  background: '#9a6fff' }} title={`${j.call_activity} call activity / SP reuse`} />
        <div style={{ width: `${red}%`, background: '#6b7280' }} title={`${j.keep_manual} keep manual`} />
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
        <span style={{ fontSize: 8, color: '#22c55e' }}>{j.already_auto} auto</span>
        <span style={{ fontSize: 8, color: '#4c9eff' }}>{j.can_automate} API-ready</span>
        <span style={{ fontSize: 8, color: '#9a6fff' }}>{j.call_activity} SP</span>
        <span style={{ fontSize: 8, color: '#6b7280' }}>{j.keep_manual} manual</span>
        <span style={{ marginLeft: 'auto', fontSize: 8, color: '#2a2a48' }}>
          FTE {fmt(j.fte_saving_monthly, 2)}/mo · Build {money(j.build_cost_gbp)}
        </span>
      </div>
    </div>
  )
}

// ── API matrix cell ───────────────────────────────────────────────────────────
function StatusDot({ status }: { status: 'built' | 'planned' | 'not_needed' | undefined }) {
  const col = status === 'built' ? '#22c55e' : status === 'planned' ? '#eab308' : status === 'not_needed' ? '#2a2a48' : '#1e1e38'
  const label = status === 'built' ? '✓' : status === 'planned' ? '○' : status === 'not_needed' ? '—' : '·'
  return (
    <div style={{ textAlign: 'center', fontSize: 10, fontWeight: 700,
      color: col, padding: '2px 0' }} title={status ?? 'unknown'}>
      {label}
    </div>
  )
}

// ── Main Panel ────────────────────────────────────────────────────────────────
type Tab = 'journeys' | 'apis'

export default function SystemsCoveragePanel() {
  const [connectors, setConnectors] = useState<ConnectorRow[]>([])
  const [journeys,   setJourneys]   = useState<JourneyRow[]>([])
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [tab,        setTab]        = useState<Tab>('journeys')

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch(`${API}/api/systems/coverage`)
      if (!r.ok) throw new Error('API error')
      const d = await r.json()
      setConnectors(d.connectors ?? [])
      setJourneys(d.journeys ?? [])
    } catch {
      setError('Cannot reach API')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Aggregate coverage stats across all journeys
  const totalSteps    = journeys.reduce((a, j) => a + j.total_elements, 0)
  const autoSteps     = journeys.reduce((a, j) => a + j.already_auto, 0)
  const apiReadySteps = journeys.reduce((a, j) => a + j.can_automate, 0)
  const manualSteps   = journeys.reduce((a, j) => a + j.keep_manual, 0)
  const builtApis     = connectors.filter(c => c.market_coverage.some(m => m.status === 'built')).length
  const pendingApis   = connectors.filter(c => c.market_coverage.some(m => m.status === 'planned')).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%',
      fontFamily: 'Inter,sans-serif', background: '#080812', overflowY: 'auto' }}>

      {/* Header */}
      <div style={{ padding: '10px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 15 }}>🔌</span>
          <div>
            <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 800 }}>Systems & API Coverage</div>
            <div style={{ color: '#2a2a48', fontSize: 10 }}>
              Automation feasibility per journey · {connectors.length} connectors · 7 markets
            </div>
          </div>
          <button onClick={load} style={{ marginLeft: 'auto', padding: '4px 10px',
            background: 'transparent', border: '1px solid #1e1e38', color: '#4b5568',
            borderRadius: 5, cursor: 'pointer', fontSize: 10 }}>↺ Refresh</button>
        </div>

        {/* Summary stats */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
          {[
            { label: 'Total steps',    value: totalSteps,    color: '#e2e8f0' },
            { label: 'Already auto',   value: autoSteps,     color: '#22c55e' },
            { label: 'API-ready',       value: apiReadySteps, color: '#4c9eff' },
            { label: 'Keep manual',    value: manualSteps,   color: '#6b7280' },
            { label: 'APIs built',     value: builtApis,     color: '#00d4aa' },
            { label: 'APIs pending',   value: pendingApis,   color: '#eab308' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ background: '#0c0c1e', border: `1px solid ${color}15`,
              borderRadius: 5, padding: '4px 10px', textAlign: 'center', minWidth: 60 }}>
              <div style={{ color, fontSize: 13, fontWeight: 900 }}>{value}</div>
              <div style={{ color: '#2a2a48', fontSize: 8 }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', gap: 14, marginBottom: 8, flexWrap: 'wrap' }}>
          {[
            { color: '#22c55e', label: 'Already automated' },
            { color: '#4c9eff', label: 'Existing API covers this step' },
            { color: '#9a6fff', label: 'Shared sub-process (SP)' },
            { color: '#6b7280', label: 'Keep manual (by design)' },
          ].map(({ color, label }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 8, height: 8, borderRadius: 2, background: color }} />
              <span style={{ color: '#4b5568', fontSize: 9 }}>{label}</span>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 2, borderBottom: '1px solid #1e1e38' }}>
          {([
            { id: 'journeys', label: '📋 Journey Coverage' },
            { id: 'apis',     label: '🔌 API Catalogue' },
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

      {/* Body */}
      <div style={{ flex: 1, padding: '10px 14px', overflowY: 'auto' }}>

        {loading && <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center', padding: 20 }}>Loading…</div>}

        {error && (
          <div style={{ color: '#4b5568', fontSize: 11, textAlign: 'center', padding: 30 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>⚠️</div>{error}
          </div>
        )}

        {/* ── Journey coverage tab ── */}
        {!loading && !error && tab === 'journeys' && (
          journeys.length === 0
            ? <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center', padding: 30 }}>No as-is processes in repository yet.</div>
            : <>
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 9, color: '#2a2a48', fontWeight: 700,
                    textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                    Automation feasibility per journey — bars show step breakdown
                  </div>
                  {journeys.map(j => <CoverageBar key={j.process_uuid} j={j} />)}
                </div>

                {/* Business decision framework */}
                <div style={{ marginTop: 14, padding: '10px 14px', background: '#0c0c1e',
                  border: '1px solid #1e1e38', borderRadius: 8 }}>
                  <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, marginBottom: 6 }}>
                    💡 Business Decision Framework
                  </div>
                  {[
                    { threshold: '≥ 70% API-ready', action: 'Automate now — Tranche 1', color: '#22c55e' },
                    { threshold: '40–69% API-ready', action: 'Build missing APIs — Tranche 2 (6–9 months)', color: '#eab308' },
                    { threshold: '< 40% API-ready', action: 'Review benefit case before committing to build', color: '#ef4444' },
                    { threshold: 'Manual by design', action: 'Leave as is — regulation / customer judgement required', color: '#6b7280' },
                  ].map(r => (
                    <div key={r.threshold} style={{ display: 'flex', gap: 8, alignItems: 'center',
                      marginBottom: 4 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: r.color,
                        flexShrink: 0, display: 'block' }} />
                      <span style={{ color: r.color, fontSize: 9, fontWeight: 700, minWidth: 120 }}>
                        {r.threshold}
                      </span>
                      <span style={{ color: '#4b5568', fontSize: 9 }}>{r.action}</span>
                    </div>
                  ))}
                </div>
              </>
        )}

        {/* ── API catalogue tab ── */}
        {!loading && !error && tab === 'apis' && (
          connectors.length === 0
            ? <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center', padding: 30 }}>No connectors in catalogue yet.</div>
            : (
              <div>
                <div style={{ fontSize: 9, color: '#2a2a48', marginBottom: 8, lineHeight: 1.6 }}>
                  ✓ Built · ○ Planned · — Not needed · · Unknown status
                </div>

                {/* Matrix header */}
                <div style={{ display: 'grid',
                  gridTemplateColumns: '22px 200px 120px 60px repeat(7, 52px)',
                  gap: 4, padding: '0 4px 6px', borderBottom: '1px solid #1e1e38',
                  marginBottom: 2 }}>
                  <span />
                  <span style={{ color: '#2a2a48', fontSize: 8, fontWeight: 700 }}>Connector / API</span>
                  <span style={{ color: '#2a2a48', fontSize: 8, fontWeight: 700 }}>System</span>
                  <span style={{ color: '#2a2a48', fontSize: 8, fontWeight: 700 }}>Scope</span>
                  {MARKETS.map(m => (
                    <span key={m} style={{ color: MARKET_COLOR[m], fontSize: 8, fontWeight: 700,
                      textAlign: 'center' }}>{m}</span>
                  ))}
                </div>

                {connectors.map((c, i) => {
                  const mMap = Object.fromEntries(c.market_coverage.map(m => [m.market, m.status]))
                  const builtCount = c.market_coverage.filter(m => m.status === 'built').length
                  return (
                    <div key={c.connector_id}
                      style={{ display: 'grid',
                        gridTemplateColumns: '22px 200px 120px 60px repeat(7, 52px)',
                        gap: 4, padding: '6px 4px',
                        borderBottom: '1px solid #0e0e18',
                        background: i % 2 === 0 ? 'transparent' : '#0a0a14',
                        alignItems: 'center' }}>
                      <code style={{ color: '#4c9eff', fontSize: 7, background: 'rgba(76,158,255,0.08)',
                        padding: '1px 3px', borderRadius: 2, textAlign: 'center' }}>
                        {c.connector_id}
                      </code>
                      <div>
                        <div style={{ color: '#e2e8f0', fontSize: 9, fontWeight: 600 }}>
                          {c.connector_name}
                        </div>
                        <div style={{ color: '#2a2a48', fontSize: 8 }}>
                          {builtCount}/7 markets live
                        </div>
                      </div>
                      <span style={{ color: '#6b7280', fontSize: 9 }}>{c.system}</span>
                      <span style={{ fontSize: 8, color: c.scope === 'global' ? '#22c55e' : '#eab308',
                        background: c.scope === 'global' ? 'rgba(34,197,94,0.08)' : 'rgba(234,179,8,0.08)',
                        padding: '1px 5px', borderRadius: 3, textAlign: 'center' }}>
                        {c.scope}
                      </span>
                      {MARKETS.map(m => (
                        <StatusDot key={m} status={mMap[m] as 'built' | 'planned' | 'not_needed' | undefined} />
                      ))}
                    </div>
                  )
                })}

                {/* Market completeness summary */}
                <div style={{ marginTop: 14, padding: '10px 14px', background: '#0c0c1e',
                  border: '1px solid #1e1e38', borderRadius: 8 }}>
                  <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, marginBottom: 8 }}>
                    📊 APIs by market — build completeness
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 6 }}>
                    {MARKETS.map(m => {
                      const built   = connectors.filter(c => c.market_coverage.find(mc => mc.market === m)?.status === 'built').length
                      const planned = connectors.filter(c => c.market_coverage.find(mc => mc.market === m)?.status === 'planned').length
                      const pctBuilt = connectors.length ? Math.round((built / connectors.length) * 100) : 0
                      return (
                        <div key={m} style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: 9, fontWeight: 700, color: MARKET_COLOR[m],
                            background: `${MARKET_COLOR[m]}14`, padding: '2px 0', borderRadius: 4,
                            marginBottom: 3 }}>
                            {m}
                          </div>
                          <div style={{ height: 40, background: '#0e0e18', borderRadius: 3, overflow: 'hidden',
                            display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                            <div style={{ height: `${pctBuilt}%`, background: MARKET_COLOR[m],
                              transition: 'height 0.4s ease', minHeight: 2 }} />
                          </div>
                          <div style={{ fontSize: 9, fontWeight: 700, color: '#e2e8f0', marginTop: 2 }}>
                            {pctBuilt}%
                          </div>
                          <div style={{ fontSize: 8, color: '#2a2a48' }}>
                            {built} built · {planned} pending
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )
        )}
      </div>
    </div>
  )
}
