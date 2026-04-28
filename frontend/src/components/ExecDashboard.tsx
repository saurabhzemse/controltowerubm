import KpiCard from './KpiCard'
import { useState, useEffect } from 'react'
import {
  ComposedChart, Bar, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'
import type { ExecMetrics } from '../hooks/useMetrics'

interface Props {
  metrics: ExecMetrics | null
  loading: boolean
  filters: { year: string; cluster: string; market: string; month: string }
  onFilterChange: (key: string, value: string) => void
  onNavigate?: (view: string, filter?: string) => void
}

interface PortfolioStats {
  totalJourneys:    number
  marketsActive:    number
  journeysInFlight: number
  journeysLive:     number
  subProcessCount:  number
  connectorsBuilt:  number
  fteTarget:        number
  totalRealisedFte: number
}

interface FteProjection {
  sprint:    string
  actual:    number
  projected: number
  cumActual: number
  cumTarget: number
}

const BASE = (import.meta?.env?.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8080'

// ── Inline sub-panels (all data from live DB via no-auth portfolio endpoints) ──

const clickable: React.CSSProperties = { cursor: 'pointer', transition: 'opacity 0.15s' }
const clickableRow: React.CSSProperties = { ...clickable, borderRadius: 4, padding: '2px 4px', margin: '-2px -4px' }

function FteImpactSummary({ stats, projection, onNavigate }: { stats: PortfolioStats | null; projection: FteProjection[]; onNavigate?: (view: string, filter?: string) => void }) {
  const realised = stats?.totalRealisedFte ?? 0
  const target   = stats?.fteTarget ?? 1400
  const pct      = target > 0 ? Math.round(realised / target * 100) : 0

  return (
    <div className="section-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="section-label" style={{ margin: 0 }}>FTE Impact — Actual vs Projected</div>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Mar → Sep 2026</span>
      </div>

      {/* Headline numbers */}
      <div style={{ display: 'flex', gap: 20, marginBottom: 10 }}>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Realised FTE Savings</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent-teal)', lineHeight: 1 }}>
            {realised.toFixed(1)}<span style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 400 }}> FTE</span>
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{pct}% of {target.toLocaleString()} FTE target</div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Year-End Target</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
            {target.toLocaleString()}<span style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 400 }}> FTE</span>
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
            Projected total: {projection[projection.length - 1]?.cumTarget?.toFixed(0) ?? '—'} FTE by Sep
          </div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Journeys In-Flight</div>
          <div
            onClick={() => onNavigate?.('portfolio', 'build')}
            title="View in-flight journeys in matrix"
            style={{ ...clickable, fontSize: 28, fontWeight: 800, color: 'var(--accent-blue)', lineHeight: 1 }}
            onMouseEnter={e => (e.currentTarget.style.opacity = '0.7')}
            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
          >
            {stats?.journeysInFlight ?? '—'}
            <span style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 400 }}>/{stats?.totalJourneys ?? 50}</span>
            <span style={{ fontSize: 9, color: 'var(--accent-teal)', opacity: 0.7, fontWeight: 700, marginLeft: 4 }}>↗</span>
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>journeys active in pipeline</div>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ marginBottom: 10 }}>
        <div style={{ height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, background: 'var(--accent-teal)', borderRadius: 3, transition: 'width 0.6s ease' }} />
        </div>
        <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 3 }}>{pct}% of annual FTE target realised</div>
      </div>

      {/* Monthly FTE projection chart */}
      {projection.length > 0 && (
        <ResponsiveContainer width="100%" height={120}>
          <ComposedChart data={projection} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="sprint" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{ background: 'var(--bg-card2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11 }}
              formatter={((v: number | undefined, name: string | undefined) => [`${(v ?? 0).toFixed(1)} FTE`, name ?? '']) as never}
            />
            <Bar dataKey="projected" fill="var(--chart-bar2)" opacity={0.6} radius={[2, 2, 0, 0]} name="Projected" />
            <Bar dataKey="actual"    fill="var(--chart-bar1)" opacity={0.9} radius={[2, 2, 0, 0]} name="Actual" />
            <Line type="monotone" dataKey="cumTarget" stroke="var(--chart-line2)" strokeWidth={1.5} dot={false} strokeDasharray="4 2" name="Cumulative Target" />
            <Line type="monotone" dataKey="cumActual" stroke="var(--chart-line1)" strokeWidth={2} dot={false} name="Cumulative Actual" />
          </ComposedChart>
        </ResponsiveContainer>
      )}
      <div style={{ display: 'flex', gap: 14, marginTop: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 10, height: 3, background: 'var(--chart-bar1)', display: 'inline-block', borderRadius: 2 }} /> Monthly Actual
        </span>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 10, height: 3, background: 'var(--chart-bar2)', opacity: 0.6, display: 'inline-block', borderRadius: 2 }} /> Projected
        </span>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 10, height: 2, background: 'var(--chart-line1)', display: 'inline-block', borderRadius: 2 }} /> Cum Actual
        </span>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 10, height: 2, borderTop: '2px dashed var(--chart-line2)', display: 'inline-block' }} /> Cum Target
        </span>
      </div>
    </div>
  )
}

function ReplicationPanel({ stats, onNavigate }: { stats: PortfolioStats | null; onNavigate?: (view: string, filter?: string) => void }) {
  const live        = stats?.journeysLive ?? 0
  const total       = stats?.totalJourneys ?? 50
  const inFlight    = stats?.journeysInFlight ?? 0
  const notStarted  = total - inFlight
  const spCount     = stats?.subProcessCount ?? 0
  const connectors  = stats?.connectorsBuilt ?? 0

  // Build-once replication stats based on live numbers
  // SGH is the origin market — journeys replicating to 4+ other markets
  const MARKET_COUNT = 7
  const replicationMultiplier = live > 0 ? (stats ? Math.max(1, stats.marketsActive / Math.max(live, 1)).toFixed(1) : '—') : '—'

  const stages = [
    { label: 'Not Started',  count: notStarted, color: '#454a62', bg: '#16162a', nav: undefined as string | undefined },
    { label: 'In-Flight',    count: inFlight - live, color: '#eab308', bg: '#2a2010', nav: 'build' },
    { label: 'Live',         count: live,       color: '#00d4aa', bg: '#0d2420', nav: 'live' },
  ]

  return (
    <div className="section-card">
      <div className="section-label">Build-Once, Replicate</div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* Funnel bars */}
          {stages.map(s => (
            <div
              key={s.label}
              onClick={s.nav ? () => onNavigate?.('portfolio', s.nav) : undefined}
              title={s.nav ? `View ${s.label.toLowerCase()} journeys` : undefined}
              style={s.nav ? { ...clickable, borderRadius: 4, padding: '3px 4px', margin: '-3px -4px' } : undefined}
              onMouseEnter={s.nav ? e => (e.currentTarget.style.background = 'var(--bg-card2)') : undefined}
              onMouseLeave={s.nav ? e => (e.currentTarget.style.background = 'transparent') : undefined}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                <span style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{s.label} {s.nav && <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span>}</span>
                <span style={{ fontSize: 12, fontWeight: 800, color: s.color }}>{s.count}</span>
              </div>
              <div style={{ height: 6, background: 'var(--border)', borderRadius: 3 }}>
                <div style={{ height: '100%', width: `${Math.round(s.count / total * 100)}%`, background: s.color, opacity: 0.7, borderRadius: 3 }} />
              </div>
            </div>
          ))}
          <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div
              onClick={() => onNavigate?.('portfolio', 'reuse')}
              title="View sub-process reuse intelligence"
              style={{ ...clickableRow, display: 'flex', justifyContent: 'space-between', fontSize: 10 }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card2)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <span style={{ color: 'var(--text-secondary)' }}>Sub-Processes Built <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span></span>
              <strong style={{ color: 'var(--accent-purple)' }}>{spCount}</strong>
            </div>
            <div
              onClick={() => onNavigate?.('portfolio', 'reuse')}
              title="View connector deployment status"
              style={{ ...clickableRow, display: 'flex', justifyContent: 'space-between', fontSize: 10 }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card2)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <span style={{ color: 'var(--text-secondary)' }}>Connectors Deployed <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span></span>
              <strong style={{ color: 'var(--accent-teal)' }}>{connectors}</strong>
            </div>
            <div
              onClick={() => onNavigate?.('portfolio', 'markets')}
              title="View market activity in matrix"
              style={{ ...clickableRow, display: 'flex', justifyContent: 'space-between', fontSize: 10 }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-card2)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <span style={{ color: 'var(--text-secondary)' }}>Markets Active <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span></span>
              <strong style={{ color: 'var(--text-primary)' }}>{stats?.marketsActive ?? '—'} / {MARKET_COUNT}</strong>
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'center', minWidth: 70 }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: 4 }}>Replication Factor</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--accent-teal)', lineHeight: 1 }}>{replicationMultiplier}<span style={{ fontSize: 14 }}>x</span></div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>markets/live journey</div>
          <div style={{ marginTop: 12, fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>SGH Origin</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--accent-blue)', lineHeight: 1 }}>{live}<span style={{ fontSize: 10, color: 'var(--text-muted)' }}> live</span></div>
        </div>
      </div>
    </div>
  )
}

function PipelineStatusPanel({ stats, onNavigate }: { stats: PortfolioStats | null; onNavigate?: (view: string, filter?: string) => void }) {
  const live       = stats?.journeysLive ?? 0
  const inFlight   = stats?.journeysInFlight ?? 0
  const total      = stats?.totalJourneys ?? 50
  const notStarted = total - inFlight

  const phases = [
    { label: 'Live / Scaling', count: live,                              pct: Math.round(live / total * 100),                 color: '#00d4aa', nav: 'live' },
    { label: 'In Build',       count: Math.max(0, inFlight - live),       pct: Math.round((inFlight - live) / total * 100),    color: '#eab308', nav: 'build' },
    { label: 'Not Entered',    count: notStarted,                          pct: Math.round(notStarted / total * 100),            color: '#454a62', nav: undefined as string | undefined },
  ]

  return (
    <div className="section-card">
      <div className="section-label">Journey Pipeline Status</div>
      {/* Stacked progress bar */}
      <div style={{ display: 'flex', height: 18, borderRadius: 4, overflow: 'hidden', gap: 1, marginBottom: 10 }}>
        {phases.map(p => (
          <div
            key={p.label}
            title={`${p.label}: ${p.count}${p.nav ? ' — click to view' : ''}`}
            onClick={p.nav ? () => onNavigate?.('portfolio', p.nav) : undefined}
            style={{ flex: p.count, background: p.color, opacity: 0.75, minWidth: p.count > 0 ? 4 : 0, cursor: p.nav ? 'pointer' : 'default', transition: 'opacity 0.15s' }}
            onMouseEnter={p.nav ? e => (e.currentTarget.style.opacity = '1') : undefined}
            onMouseLeave={p.nav ? e => (e.currentTarget.style.opacity = '0.75') : undefined}
          />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {phases.map(p => (
          <div
            key={p.label}
            onClick={p.nav ? () => onNavigate?.('portfolio', p.nav) : undefined}
            title={p.nav ? `View ${p.label.toLowerCase()} journeys in matrix` : undefined}
            style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: p.nav ? 'pointer' : 'default', borderRadius: 4, padding: '2px 4px', margin: '-2px -4px', transition: 'background 0.15s' }}
            onMouseEnter={p.nav ? e => (e.currentTarget.style.background = 'var(--bg-card2)') : undefined}
            onMouseLeave={p.nav ? e => (e.currentTarget.style.background = 'transparent') : undefined}
          >
            <span style={{ width: 8, height: 8, borderRadius: 2, background: p.color, flexShrink: 0 }} />
            <span style={{ fontSize: 10, color: 'var(--text-secondary)', flex: 1 }}>{p.label} {p.nav && <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span>}</span>
            <span style={{ fontSize: 13, fontWeight: 800, color: p.color, width: 28, textAlign: 'right' }}>{p.count}</span>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', width: 32, textAlign: 'right' }}>{p.pct}%</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10, padding: '8px 10px', background: 'var(--bg-card2)', borderRadius: 5, border: '1px solid var(--border)' }}>
        <div
          onClick={() => onNavigate?.('portfolio', 'roadmap')}
          title="View FTE trajectory & sprint roadmap"
          style={{ ...clickableRow, display: 'flex', justifyContent: 'space-between', fontSize: 10 }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--border)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <span style={{ color: 'var(--text-muted)' }}>FTE target (year-end) <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span></span>
          <strong style={{ color: 'var(--text-primary)' }}>{stats?.fteTarget?.toLocaleString() ?? '—'} FTE</strong>
        </div>
        <div
          onClick={() => onNavigate?.('portfolio', 'roadmap')}
          title="View FTE trajectory & sprint roadmap"
          style={{ ...clickableRow, display: 'flex', justifyContent: 'space-between', fontSize: 10, marginTop: 4 }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--border)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <span style={{ color: 'var(--text-muted)' }}>Realised to date <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span></span>
          <strong style={{ color: 'var(--accent-teal)' }}>{stats?.totalRealisedFte?.toFixed(1) ?? '—'} FTE</strong>
        </div>
        <div
          onClick={() => onNavigate?.('portfolio', 'reuse')}
          title="View sub-process reuse intelligence"
          style={{ ...clickableRow, display: 'flex', justifyContent: 'space-between', fontSize: 10, marginTop: 4 }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--border)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <span style={{ color: 'var(--text-muted)' }}>Sub-processes reusable <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span></span>
          <strong style={{ color: 'var(--accent-purple)' }}>{stats?.subProcessCount ?? '—'}</strong>
        </div>
        <div
          onClick={() => onNavigate?.('portfolio', 'reuse')}
          title="View connector deployment status"
          style={{ ...clickableRow, display: 'flex', justifyContent: 'space-between', fontSize: 10, marginTop: 4 }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--border)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <span style={{ color: 'var(--text-muted)' }}>Connectors deployed <span style={{ fontSize: 8, opacity: 0.6 }}>↗</span></span>
          <strong style={{ color: 'var(--accent-blue)' }}>{stats?.connectorsBuilt ?? '—'}</strong>
        </div>
      </div>
    </div>
  )
}

export default function ExecDashboard({ metrics: _metrics, loading: _loading, filters, onFilterChange, onNavigate }: Props) {
  const [stats,      setStats]      = useState<PortfolioStats | null>(null)
  const [projection, setProjection] = useState<FteProjection[]>([])
  const [statsLoading, setStatsLoading] = useState(true)

  // Build query string from current filters
  const marketParam = filters.market ? `market=${encodeURIComponent(filters.market)}` : ''
  const qs = marketParam ? `?${marketParam}` : ''

  useEffect(() => {
    setStatsLoading(true)
    Promise.all([
      fetch(`${BASE}/api/portfolio/stats${qs}`).then(r => r.json()),
      fetch(`${BASE}/api/portfolio/fte-projection${qs}`).then(r => r.json()),
    ])
      .then(([s, p]) => {
        setStats(s)
        if (Array.isArray(p)) setProjection(p)
        setStatsLoading(false)
      })
      .catch(() => setStatsLoading(false))
  }, [qs])

  const live    = stats?.journeysLive ?? null
  const markets = stats?.marketsActive ?? null

  const kpiCards = [
    {
      label: 'FTE Realised',
      value: statsLoading ? '—' : `${stats?.totalRealisedFte?.toFixed(1) ?? '—'}<span style="color:var(--text-muted)"> FTE</span>`,
      delta: `of ${stats?.fteTarget?.toLocaleString() ?? '—'} target`,
      deltaPos: true,
      sub: 'Year-to-date savings',
      onClick: onNavigate ? () => onNavigate('portfolio', 'roadmap') : undefined,
    },
    {
      label: 'Journeys Live',
      value: statsLoading ? '—' : `${live ?? '—'}<span style="color:var(--text-muted)">/${stats?.totalJourneys ?? 50}</span>`,
      delta: `${stats?.journeysInFlight ?? '—'} in-flight`,
      deltaPos: true,
      onClick: onNavigate ? () => onNavigate('portfolio', 'live') : undefined,
    },
    {
      label: 'Markets Active',
      value: statsLoading ? '—' : `${markets ?? '—'}<span style="color:var(--text-muted)">/7</span>`,
      delta: 'SGH → replicating',
      deltaPos: true,
      onClick: onNavigate ? () => onNavigate('portfolio', 'markets') : undefined,
    },
    {
      label: 'Sub-Processes',
      value: statsLoading ? '—' : `${stats?.subProcessCount ?? '—'}`,
      delta: 'reusable components',
      deltaPos: true,
      onClick: onNavigate ? () => onNavigate('portfolio', 'reuse') : undefined,
    },
    {
      label: 'Connectors',
      value: statsLoading ? '—' : `${stats?.connectorsBuilt ?? '—'}`,
      delta: 'deployed',
      deltaPos: true,
      onClick: onNavigate ? () => onNavigate('portfolio', 'reuse') : undefined,
    },
  ]

  return (
    <div className="panel">
      {/* Panel header */}
      <div className="panel-header">
        <div className="panel-logo" />
        <div>
          <div className="panel-title">Zero-Ops Industrialisation Control Tower</div>
          <div className="panel-subtitle">
            Exec Summary{filters.market ? ` · ${filters.market}` : ''} · {stats ? `${stats.journeysLive} live · ${stats.journeysInFlight} in-flight · ${stats.totalRealisedFte.toFixed(1)} FTE realised` : 'Loading...'}
          </div>
        </div>
        <div className="panel-filters">
          <select value={filters.market} onChange={e => onFilterChange('market', e.target.value)}>
            <option value="">All Markets</option>
            <option value="SGH">SGH</option>
            <option value="HK">HK</option>
            <option value="MYH">MYH</option>
            <option value="UK">UK</option>
            <option value="HASE">HASE</option>
            <option value="MX">MX</option>
            <option value="FD">FD</option>
          </select>
          <select value={filters.month} onChange={e => onFilterChange('month', e.target.value)}>
            <option value="2026-03">March 2026</option>
            <option value="2026-02">February 2026</option>
            <option value="2026-01">January 2026</option>
          </select>
        </div>
      </div>

      <div className="panel-body">
        {/* KPI row — all live from DB */}
        <div className="kpi-row">
          {kpiCards.map(c => (
            <KpiCard key={c.label} {...c} />
          ))}
        </div>

        {/* Row 1: FTE Impact chart (live) + Replication panel (live) */}
        <div className="grid-2">
          <FteImpactSummary stats={stats} projection={projection} onNavigate={onNavigate} />
          <ReplicationPanel stats={stats} onNavigate={onNavigate} />
        </div>

        {/* Row 2: Pipeline Status (live) */}
        <PipelineStatusPanel stats={stats} onNavigate={onNavigate} />
      </div>
    </div>
  )
}
