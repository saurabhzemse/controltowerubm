// ── FTE Trajectory Panel (P5) ─────────────────────────────────────────────────
// Cumulative FTE save curve by quarter, with Tranche 2 what-if overlay and
// 1,400 FTE target line. Driven by live sprint_commitment data.

import { useState, useEffect, useCallback } from 'react'

const API = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080'

// ── Types ─────────────────────────────────────────────────────────────────────
interface CommitmentRow {
  journey_id:         string
  journey_name:       string | null
  market:             string
  mvp_phase:          number
  sprint_start_idx:   number
  sprint_end_idx:     number
  fte_saving_monthly: number | string
  build_cost_gbp:     number | string | null
  status:             string
}

// ── Quarter mapping ───────────────────────────────────────────────────────────
// Sprint 0,1 = Jan/Feb 2026 …  6 sprints per quarter (2-week sprints)
const QUARTERS = [
  { label: 'Q1 \'26', sprintEnd: 5  },
  { label: 'Q2 \'26', sprintEnd: 11 },
  { label: 'Q3 \'26', sprintEnd: 17 },  // target month
  { label: 'Q4 \'26', sprintEnd: 23 },
  { label: 'Q1 \'27', sprintEnd: 29 },
  { label: 'Q2 \'27', sprintEnd: 35 },
  { label: 'Q3 \'27', sprintEnd: 41 },
]
const TARGET_FTE   = 1400
const SVG_W        = 640
const SVG_H        = 260
const PAD_L        = 54
const PAD_R        = 20
const PAD_T        = 20
const PAD_B        = 34
const CHART_W      = SVG_W - PAD_L - PAD_R
const CHART_H      = SVG_H - PAD_T - PAD_B

function toX(qi: number) { return PAD_L + (qi / (QUARTERS.length - 1)) * CHART_W }
function toY(fte: number, maxFte: number) { return PAD_T + CHART_H - (fte / maxFte) * CHART_H }

function buildCurve(commitments: CommitmentRow[], scaleFactor = 1): number[] {
  // For each quarter, accumulate FTE from items that have gone live (sprint_end_idx ≤ quarter end)
  return QUARTERS.map(q => {
    return commitments
      .filter(c => c.sprint_end_idx <= q.sprintEnd)
      .reduce((sum, c) => {
        const fte = typeof c.fte_saving_monthly === 'string' ? parseFloat(c.fte_saving_monthly) : c.fte_saving_monthly
        return sum + (isNaN(fte) ? 0 : fte * 12 * scaleFactor)  // annualised
      }, 0)
  })
}

function polyline(pts: number[][]): string {
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

function fmt(n: number, dp = 0) { return n.toFixed(dp) }

// ── SVG Chart ─────────────────────────────────────────────────────────────────
function TrajectoryChart({
  t1Curve, t2Curve, maxFte
}: { t1Curve: number[]; t2Curve: number[]; maxFte: number }) {
  const yTarget = toY(TARGET_FTE, maxFte)

  const t1Pts = t1Curve.map((v, i) => [toX(i), toY(v, maxFte)])
  const t2Pts = t2Curve.map((v, i) => [toX(i), toY(v, maxFte)])

  // Area under T1
  const t1Area = [...t1Pts, [toX(QUARTERS.length - 1), PAD_T + CHART_H], [toX(0), PAD_T + CHART_H]]

  return (
    <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} style={{ width: '100%', height: SVG_H }}>
      {/* Grid lines */}
      {[0, 0.25, 0.5, 0.75, 1].map(f => {
        const y = PAD_T + CHART_H - f * CHART_H
        const val = Math.round(maxFte * f)
        return (
          <g key={f}>
            <line x1={PAD_L} x2={SVG_W - PAD_R} y1={y} y2={y}
              stroke="#1e1e38" strokeWidth={1} />
            <text x={PAD_L - 6} y={y + 3} fill="#2a2a48" fontSize={8}
              textAnchor="end">{val}</text>
          </g>
        )
      })}

      {/* Target line at 1400 FTE */}
      {TARGET_FTE <= maxFte && (
        <>
          <line x1={PAD_L} x2={SVG_W - PAD_R} y1={yTarget} y2={yTarget}
            stroke="#ef4444" strokeWidth={1.5} strokeDasharray="5,3" opacity={0.6} />
          <text x={SVG_W - PAD_R + 2} y={yTarget + 3} fill="#ef4444" fontSize={8}>
            1,400
          </text>
        </>
      )}

      {/* Milestone annotation — Q3 '26 */}
      {(() => {
        const q2idx = 2
        const q2x = toX(q2idx)
        return (
          <line x1={q2x} x2={q2x} y1={PAD_T} y2={PAD_T + CHART_H}
            stroke="#eab308" strokeWidth={1} strokeDasharray="3,3" opacity={0.4} />
        )
      })()}

      {/* T2 area fill */}
      <polygon
        points={[...t2Pts, [toX(QUARTERS.length - 1), PAD_T + CHART_H], [toX(0), PAD_T + CHART_H]].map(([x, y]) => `${x},${y}`).join(' ')}
        fill="rgba(234,179,8,0.05)" />

      {/* T1 area fill */}
      <polygon
        points={t1Area.map(([x, y]) => `${x},${y}`).join(' ')}
        fill="rgba(76,158,255,0.08)" />

      {/* T2 line */}
      <polyline points={polyline(t2Pts)}
        fill="none" stroke="#eab308" strokeWidth={1.5} strokeDasharray="5,3" />

      {/* T1 line */}
      <polyline points={polyline(t1Pts)}
        fill="none" stroke="#4c9eff" strokeWidth={2} />

      {/* Data points + labels */}
      {t1Pts.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={3} fill="#4c9eff" />
          {t1Curve[i] > 0 && (
            <text x={x} y={y - 6} fill="#4c9eff" fontSize={7} textAnchor="middle">
              {fmt(t1Curve[i])}
            </text>
          )}
        </g>
      ))}

      {/* X-axis labels */}
      {QUARTERS.map(({ label }, i) => (
        <g key={label}>
          <line x1={toX(i)} x2={toX(i)} y1={PAD_T + CHART_H} y2={PAD_T + CHART_H + 4}
            stroke="#2a2a48" strokeWidth={1} />
          <text x={toX(i)} y={SVG_H - 4} fill={i === 2 ? '#eab308' : '#2a2a48'}
            fontSize={i === 2 ? 9 : 8} textAnchor="middle"
            fontWeight={i === 2 ? '700' : '400'}>
            {label}{i === 2 ? ' 🎯' : ''}
          </text>
        </g>
      ))}

      {/* Y-axis label */}
      <text x={10} y={(PAD_T + PAD_T + CHART_H) / 2} fill="#2a2a48" fontSize={8}
        textAnchor="middle" transform={`rotate(-90, 10, ${(PAD_T * 2 + CHART_H) / 2})`}>
        FTE saves / year
      </text>

      {/* Chart border */}
      <rect x={PAD_L} y={PAD_T} width={CHART_W} height={CHART_H}
        fill="none" stroke="#1e1e38" strokeWidth={1} />
    </svg>
  )
}

// ── Main Panel ────────────────────────────────────────────────────────────────
export default function FteTrajectoryPanel() {
  const [commitments,    setCommitments]    = useState<CommitmentRow[]>([])
  const [loading,        setLoading]        = useState(false)
  const [error,          setError]          = useState<string | null>(null)
  const [showT2,         setShowT2]         = useState(true)
  const [t2Scale,        setT2Scale]        = useState(3)
  const [filterMarket,   setFilterMarket]   = useState<string>('ALL')

  const MARKETS = ['ALL', 'SGH', 'MYH', 'UK', 'HK', 'HASE', 'MX', 'FD']
  const MARKET_COLOR: Record<string, string> = {
    SGH: '#4c9eff', MYH: '#00d4aa', UK: '#9a6fff', HK: '#f97316',
    HASE: '#eab308', MX: '#e84393', FD: '#22c55e',
  }

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch(`${API}/api/fte/trajectory`)
      if (!r.ok) throw new Error('API error')
      const d = await r.json()
      setCommitments(d.commitments ?? [])
    } catch {
      setError('Cannot reach API')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = filterMarket === 'ALL'
    ? commitments
    : commitments.filter(c => c.market === filterMarket)

  const t1Curve = buildCurve(filtered)
  const t2Curve = buildCurve(filtered, t2Scale)

  const t1Final = t1Curve[t1Curve.length - 1]
  const t2Final = t2Curve[t2Curve.length - 1]
  const gapToTarget = Math.max(0, TARGET_FTE - t1Final)
  const maxFte = Math.max(TARGET_FTE * 1.1, t2Final * 1.1, 100)

  const totalCommitted     = filtered.length
  const totalFteCommitted  = filtered.reduce((s, c) => {
    const v = typeof c.fte_saving_monthly === 'string' ? parseFloat(c.fte_saving_monthly) : c.fte_saving_monthly
    return s + (isNaN(v) ? 0 : v)
  }, 0)
  const totalBuildCost = filtered.reduce((s, c) => {
    const v = typeof c.build_cost_gbp === 'string' ? parseFloat(c.build_cost_gbp as string) : (c.build_cost_gbp ?? 0)
    return s + (isNaN(v as number) ? 0 : (v as number))
  }, 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%',
      fontFamily: 'Inter,sans-serif', background: '#080812', overflowY: 'auto' }}>

      {/* Header */}
      <div style={{ padding: '10px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 15 }}>📈</span>
          <div>
            <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 800 }}>FTE Trajectory</div>
            <div style={{ color: '#2a2a48', fontSize: 10 }}>
              Tranche phasing · 1,400 FTE target by Sep 2026 · What-if simulator
            </div>
          </div>
          <button onClick={load} style={{ marginLeft: 'auto', padding: '4px 10px',
            background: 'transparent', border: '1px solid #1e1e38', color: '#4b5568',
            borderRadius: 5, cursor: 'pointer', fontSize: 10 }}>↺ Refresh</button>
        </div>

        {/* KPI chips */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {[
            { label: 'Committed items',    value: totalCommitted,                          color: '#e2e8f0' },
            { label: 'FTE/mo committed',   value: `${totalFteCommitted.toFixed(1)}`,       color: '#4c9eff' },
            { label: 'T1 FTE/yr (Q3\'27)', value: `${fmt(t1Final)}`,                      color: '#22c55e' },
            { label: 'Gap to 1,400',       value: `${fmt(gapToTarget)}`,                  color: gapToTarget > 0 ? '#ef4444' : '#22c55e' },
            { label: 'Total build cost',   value: totalBuildCost >= 1000 ? `£${(totalBuildCost/1000).toFixed(0)}k` : `£${fmt(totalBuildCost)}`, color: '#f97316' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ background: '#0c0c1e', border: `1px solid ${color}15`,
              borderRadius: 5, padding: '4px 10px', textAlign: 'center', minWidth: 80 }}>
              <div style={{ color, fontSize: 13, fontWeight: 900 }}>{value}</div>
              <div style={{ color: '#2a2a48', fontSize: 8 }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Controls row */}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Tranche 2 toggle */}
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input type="checkbox" checked={showT2} onChange={e => setShowT2(e.target.checked)}
              style={{ accentColor: '#eab308' }} />
            <span style={{ fontSize: 10, color: showT2 ? '#eab308' : '#4b5568' }}>
              Show Tranche 2 (what-if)
            </span>
          </label>

          {/* T2 scale */}
          {showT2 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 9, color: '#4b5568' }}>T2 scale:</span>
              <input type="range" min={1} max={10} step={0.5} value={t2Scale}
                onChange={e => setT2Scale(parseFloat(e.target.value))}
                style={{ width: 80, accentColor: '#eab308' }} />
              <span style={{ fontSize: 9, color: '#eab308', fontWeight: 700, minWidth: 24 }}>
                {t2Scale}×
              </span>
              <span style={{ fontSize: 8, color: '#2a2a48' }}>(additional build investment)</span>
            </div>
          )}

          {/* Market filter */}
          <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            {MARKETS.map(m => (
              <button key={m} onClick={() => setFilterMarket(m)}
                style={{ padding: '2px 7px', fontSize: 8, borderRadius: 3, cursor: 'pointer',
                  background: filterMarket === m ? `${MARKET_COLOR[m] ?? '#6b7280'}20` : 'transparent',
                  border: `1px solid ${filterMarket === m ? MARKET_COLOR[m] ?? '#6b7280' : '#1e1e38'}`,
                  color: filterMarket === m ? MARKET_COLOR[m] ?? '#6b7280' : '#4b5568',
                  fontWeight: filterMarket === m ? 700 : 400 }}>
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, padding: '14px', overflowY: 'auto' }}>

        {loading && <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center', padding: 20 }}>Loading…</div>}

        {error && (
          <div style={{ color: '#4b5568', fontSize: 11, textAlign: 'center', padding: 30 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>⚠️</div>{error}
          </div>
        )}

        {!loading && !error && (

          <>
            {/* Chart */}
            <div style={{ background: '#09091a', border: '1px solid #1e1e38', borderRadius: 10,
              padding: '12px 8px 6px', marginBottom: 14 }}>
              <TrajectoryChart
                t1Curve={t1Curve}
                t2Curve={showT2 ? t2Curve : t1Curve}
                maxFte={maxFte}
              />
              {/* Legend */}
              <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 6,
                flexWrap: 'wrap' }}>
                {[
                  { color: '#4c9eff', dash: false, label: `Tranche 1 — committed (${t1Final.toFixed(0)} FTE/yr by Q3 '27)` },
                  ...(showT2 ? [{ color: '#eab308', dash: true, label: `Tranche 2 what-if ×${t2Scale} (${t2Final.toFixed(0)} FTE/yr)` }] : []),
                  { color: '#ef4444', dash: true, label: '1,400 FTE target (Sep 2026)' },
                ].map(({ color, dash, label }) => (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <svg width={20} height={8}>
                      <line x1={0} x2={20} y1={4} y2={4} stroke={color} strokeWidth={dash ? 1.5 : 2}
                        strokeDasharray={dash ? '4,2' : undefined} />
                    </svg>
                    <span style={{ color: '#4b5568', fontSize: 9 }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Tranche breakdown table */}
            {filtered.length > 0 ? (
              <div>
                <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, marginBottom: 8 }}>
                  Sprint commitment breakdown — {filterMarket} · {filtered.length} items
                </div>
                <div style={{ fontSize: 9, color: '#2a2a48', fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: '0.06em',
                  display: 'grid', gridTemplateColumns: '60px 1fr 45px 45px 60px 60px 55px',
                  gap: 6, padding: '0 6px 4px', borderBottom: '1px solid #1e1e38', marginBottom: 2 }}>
                  <span>Journey</span><span>Name</span><span>Market</span>
                  <span>Phase</span><span>Sprint</span>
                  <span style={{ textAlign: 'right' }}>FTE/mo</span>
                  <span style={{ textAlign: 'right' }}>Build £</span>
                </div>
                {filtered.slice(0, 30).map((c, i) => {
                  const fte = typeof c.fte_saving_monthly === 'string' ? parseFloat(c.fte_saving_monthly) : c.fte_saving_monthly
                  const cost = typeof c.build_cost_gbp === 'string' ? parseFloat(c.build_cost_gbp) : (c.build_cost_gbp ?? 0)
                  const qLabel = QUARTERS.find(q => c.sprint_end_idx <= q.sprintEnd)?.label ?? 'Q3 \'27'
                  return (
                    <div key={i} style={{ display: 'grid',
                      gridTemplateColumns: '60px 1fr 45px 45px 60px 60px 55px',
                      gap: 6, padding: '5px 6px', borderBottom: '1px solid #0e0e18',
                      alignItems: 'center' }}>
                      <code style={{ color: '#4c9eff', fontSize: 8 }}>{c.journey_id ?? '—'}</code>
                      <span style={{ color: '#9ca3af', fontSize: 9, overflow: 'hidden',
                        textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {(c.journey_name ?? c.journey_id ?? '—').substring(0, 35)}
                      </span>
                      <span style={{ fontSize: 8, color: '#6b7280' }}>{c.market}</span>
                      <span style={{ fontSize: 8, color: '#9a6fff' }}>MVP{c.mvp_phase}</span>
                      <span style={{ fontSize: 8, color: '#2a2a48' }}>→ {qLabel}</span>
                      <span style={{ textAlign: 'right', fontSize: 9, color: '#22c55e', fontWeight: 700 }}>
                        {isNaN(fte) ? '—' : fte.toFixed(2)}
                      </span>
                      <span style={{ textAlign: 'right', fontSize: 9, color: '#f97316' }}>
                        {cost && !isNaN(cost) ? (cost >= 1000 ? `£${(cost/1000).toFixed(0)}k` : `£${cost}`) : '—'}
                      </span>
                    </div>
                  )
                })}
                {filtered.length > 30 && (
                  <div style={{ color: '#2a2a48', fontSize: 9, textAlign: 'center', padding: 6 }}>
                    + {filtered.length - 30} more items
                  </div>
                )}
              </div>
            ) : (
              <div style={{ color: '#2a2a48', fontSize: 11, textAlign: 'center', padding: 30 }}>
                <div style={{ fontSize: 24, marginBottom: 8 }}>📭</div>
                No sprint commitments yet. Commit processes via the AI Assessment → Sprint Tray flow.
              </div>
            )}

            {/* What-if narrative */}
            <div style={{ marginTop: 14, padding: '10px 14px', background: '#0c0c1e',
              border: '1px solid #1e1e38', borderRadius: 8 }}>
              <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, marginBottom: 6 }}>
                💡 Reading this chart
              </div>
              {[
                { color: '#4c9eff', text: `Tranche 1 (blue): ${filtered.filter(c=>c.mvp_phase===1).length} committed items, no additional API build needed — go now.` },
                { color: '#eab308', text: `Tranche 2 (amber): ${t2Scale}× scale factor includes new API builds (6–9 months build lead time). Adjust slider for different investment scenarios.` },
                { color: '#ef4444', text: `Red dashed line = 1,400 FTE/yr target by Q3 2026. Current T1 trajectory reaches ${fmt(t1Curve[2])} FTE/yr at that milestone.` },
              ].map(({ color, text }) => (
                <div key={text} style={{ display: 'flex', gap: 8, marginBottom: 5, alignItems: 'flex-start' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: color,
                    flexShrink: 0, marginTop: 2, display: 'block' }} />
                  <span style={{ color: '#6b7280', fontSize: 9, lineHeight: 1.6 }}>{text}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
