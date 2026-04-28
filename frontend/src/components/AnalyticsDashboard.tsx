// ── Analytics & User Behaviour Dashboard ─────────────────────────────────────
// Shows real-time and historical usage data pulled from /api/analytics/*
// Gracefully falls back to mock data when the API is unavailable (dev mode)

import { useState, useEffect, useRef } from 'react'
import { fetchAnalyticsSummary, fetchOnlineCount, TARGET_LABELS, type AnalyticsSummary } from '../hooks/useAnalytics'

// ── Mock data (shown when API is unreachable) ─────────────────────────────────
const MOCK: AnalyticsSummary = {
  totalSessions:  247,
  todaySessions:  31,
  onlineNow:      7,
  topTargets: [
    { event_target: 'view/exec',           count: 312 },
    { event_target: 'view/governance',     count: 234 },
    { event_target: 'view/portfolio',      count: 197 },
    { event_target: 'tab/matrix',          count: 181 },
    { event_target: 'tab/reuse',           count: 143 },
    { event_target: 'feature/journey_modal', count: 112 },
    { event_target: 'tab/import',          count: 89 },
    { event_target: 'feature/bpmn_sample', count: 74 },
    { event_target: 'tab/roadmap',         count: 63 },
    { event_target: 'view/analytics',      count: 41 },
  ],
  topEventTypes: [
    { event_type: 'page_view',      count: 247 },
    { event_type: 'view_switch',    count: 893 },
    { event_type: 'tab_switch',     count: 621 },
    { event_type: 'feature_click',  count: 354 },
    { event_type: 'bpmn_import',    count: 74  },
    { event_type: 'session_start',  count: 247 },
    { event_type: 'session_end',    count: 198 },
  ],
  hourlyActivity: Array.from({ length: 24 }, (_, i) => {
    const h = new Date(); h.setHours(h.getHours() - (23 - i)); h.setMinutes(0, 0, 0)
    const base = (i >= 8 && i <= 17) ? 8 + Math.round(Math.random() * 6) : Math.round(Math.random() * 2)
    return { hour: h.toISOString(), sessions: base }
  }),
  recentEvents: [
    { event_type: 'tab_switch',    event_target: 'tab/import',          seconds_ago: 12  },
    { event_type: 'view_switch',   event_target: 'view/portfolio',       seconds_ago: 45  },
    { event_type: 'feature_click', event_target: 'feature/journey_modal',seconds_ago: 67  },
    { event_type: 'tab_switch',    event_target: 'tab/matrix',           seconds_ago: 103 },
    { event_type: 'view_switch',   event_target: 'view/exec',            seconds_ago: 180 },
    { event_type: 'bpmn_import',   event_target: 'feature/bpmn_sample',  seconds_ago: 245 },
    { event_type: 'tab_switch',    event_target: 'tab/reuse',            seconds_ago: 310 },
    { event_type: 'view_switch',   event_target: 'view/governance',      seconds_ago: 420 },
    { event_type: 'feature_click', event_target: 'feature/journey_compare', seconds_ago: 502 },
    { event_type: 'session_start', event_target: 'app',                  seconds_ago: 590 },
  ],
}

// ── Colour coding per event type ──────────────────────────────────────────────
const EVENT_COLOURS: Record<string, string> = {
  session_start: '#00d4aa',
  session_end:   '#4b5568',
  view_switch:   '#4c9eff',
  tab_switch:    '#9a6fff',
  feature_click: '#eab308',
  bpmn_import:   '#f97316',
  journey_click: '#22c55e',
  page_view:     '#6b7280',
}
function eventColor(type: string) { return EVENT_COLOURS[type] ?? '#4b5568' }

function label(target: string | null) {
  if (!target) return '—'
  return TARGET_LABELS[target] ?? target.replace('/', ' › ')
}

function ago(s: number) {
  if (s < 60)  return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  return `${Math.floor(s / 3600)}h ago`
}

// ── Main component ────────────────────────────────────────────────────────────
export default function AnalyticsDashboard() {
  const [data,    setData]    = useState<AnalyticsSummary>(MOCK)
  const [online,  setOnline]  = useState(MOCK.onlineNow)
  const [isMock,  setIsMock]  = useState(true)
  const [lastRefresh, setLastRefresh] = useState(new Date())
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  async function refresh() {
    try {
      const [summary, onlineCount] = await Promise.all([fetchAnalyticsSummary(), fetchOnlineCount()])
      setData(summary)
      setOnline(onlineCount)
      setIsMock(false)
      setLastRefresh(new Date())
    } catch {
      // API unreachable — keep mock data, pulse the online count slightly
      setOnline(prev => Math.max(1, prev + Math.round((Math.random() - 0.5) * 2)))
      setLastRefresh(new Date())
    }
  }

  useEffect(() => {
    refresh()
    timerRef.current = setInterval(refresh, 30_000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [])

  const maxTarget = Math.max(...data.topTargets.map(t => t.count), 1)
  const totalEvents = data.topEventTypes.reduce((acc, e) => acc + e.count, 0)

  return (
    <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 16,
      fontFamily: 'Inter,sans-serif' }}>

      {/* ── Header bar ─────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div>
          <div style={{ color: '#9a6fff', fontSize: 10, fontWeight: 800, textTransform: 'uppercase',
            letterSpacing: '0.12em', marginBottom: 2 }}>Portal Usage Intelligence</div>
          <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 700 }}>
            User Analytics &amp; Behaviour
          </div>
        </div>
        {isMock && (
          <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 8,
            background: 'rgba(234,179,8,0.1)', color: '#eab308', border: '1px solid rgba(234,179,8,0.25)',
            fontWeight: 700 }}>
            ⚠ Demo data — API offline
          </span>
        )}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#2a2a48', fontSize: 9 }}>
            Last refresh {lastRefresh.toLocaleTimeString()}
          </span>
          <button onClick={refresh} style={{ fontSize: 9, padding: '3px 10px', borderRadius: 5,
            background: 'rgba(154,111,255,0.08)', border: '1px solid rgba(154,111,255,0.25)',
            color: '#9a6fff', cursor: 'pointer' }}>
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* ── Hero KPIs ──────────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
        {[
          { label: 'Online Now',       value: online,              color: '#00d4aa', pulse: true,
            sub: 'Active in last 5 min' },
          { label: 'Total Sessions',   value: data.totalSessions,  color: '#4c9eff', pulse: false,
            sub: 'All time unique visits' },
          { label: 'Today\'s Sessions',value: data.todaySessions,  color: '#9a6fff', pulse: false,
            sub: 'Last 24 hours' },
          { label: 'Total Events',     value: totalEvents,         color: '#eab308', pulse: false,
            sub: 'Interactions recorded' },
        ].map(({ label: l, value, color, pulse, sub }) => (
          <div key={l} style={{ background: '#10101e', border: `1px solid ${color}28`,
            borderRadius: 8, padding: '14px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              {pulse && (
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: color,
                  display: 'inline-block', boxShadow: `0 0 6px ${color}` }} />
              )}
              <span style={{ color: '#4b5568', fontSize: 10, textTransform: 'uppercase',
                letterSpacing: '0.08em', fontWeight: 700 }}>{l}</span>
            </div>
            <div style={{ color, fontSize: 28, fontWeight: 900, lineHeight: 1 }}>{value}</div>
            <div style={{ color: '#2a2a48', fontSize: 10, marginTop: 4 }}>{sub}</div>
          </div>
        ))}
      </div>

      {/* ── Two-column middle row ──────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>

        {/* Feature engagement */}
        <div style={{ background: '#10101e', border: '1px solid #1e1e38', borderRadius: 8, padding: '14px 16px' }}>
          <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: '0.08em', marginBottom: 12 }}>Feature Engagement</div>
          {data.topTargets.map(({ event_target, count }) => {
            const pct = Math.round((count / maxTarget) * 100)
            const barColor = event_target.startsWith('view') ? '#4c9eff'
              : event_target.startsWith('tab')  ? '#9a6fff'
              : '#f97316'
            return (
              <div key={event_target} style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span style={{ color: '#9ca3af', fontSize: 11 }}>{label(event_target)}</span>
                  <span style={{ color: barColor, fontSize: 11, fontWeight: 700 }}>{count}</span>
                </div>
                <div style={{ height: 4, background: '#1a1a30', borderRadius: 2 }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: barColor,
                    borderRadius: 2, transition: 'width 0.6s ease' }} />
                </div>
              </div>
            )
          })}
          <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[['View switch', '#4c9eff'], ['Tab switch', '#9a6fff'], ['Feature', '#f97316']].map(([l, c]) => (
              <span key={l} style={{ fontSize: 9, color: c as string, background: `${c as string}15`,
                padding: '1px 7px', borderRadius: 8 }}>{l}</span>
            ))}
          </div>
        </div>

        {/* Event type breakdown doughnut-style */}
        <div style={{ background: '#10101e', border: '1px solid #1e1e38', borderRadius: 8, padding: '14px 16px' }}>
          <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: '0.08em', marginBottom: 12 }}>Interaction Type Breakdown</div>
          {data.topEventTypes.filter(e => !['session_end'].includes(e.event_type)).map(({ event_type, count }) => {
            const pct = totalEvents > 0 ? Math.round((count / totalEvents) * 100) : 0
            const color = eventColor(event_type)
            return (
              <div key={event_type} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                  background: `conic-gradient(${color} ${pct * 3.6}deg, #1a1a30 0deg)`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ width: 26, height: 26, borderRadius: '50%', background: '#10101e',
                    display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ color, fontSize: 9, fontWeight: 800 }}>{pct}%</span>
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ color: '#9ca3af', fontSize: 11, fontWeight: 600, textTransform: 'capitalize' }}>
                    {event_type.replace(/_/g, ' ')}
                  </div>
                  <div style={{ color: '#2a2a48', fontSize: 9 }}>{count.toLocaleString()} events</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Hourly activity sparkline ──────────────────────────────────────── */}
      <div style={{ background: '#10101e', border: '1px solid #1e1e38', borderRadius: 8, padding: '14px 16px' }}>
        <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.08em', marginBottom: 12 }}>Hourly Activity — Last 24 Hours</div>
        <HourlyChart data={data.hourlyActivity} />
      </div>

      {/* ── Bottom row: live feed + insights ──────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>

        {/* Live activity feed */}
        <div style={{ background: '#10101e', border: '1px solid #1e1e38', borderRadius: 8,
          padding: '14px 16px', maxHeight: 280, overflowY: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#00d4aa',
              boxShadow: '0 0 6px #00d4aa', flexShrink: 0 }} />
            <span style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
              letterSpacing: '0.08em' }}>Live Activity Feed</span>
          </div>
          {data.recentEvents.map((ev, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8,
              paddingBottom: 8, borderBottom: '1px solid #12121e' }}>
              <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 6, flexShrink: 0,
                marginTop: 1, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em',
                background: `${eventColor(ev.event_type)}18`,
                color: eventColor(ev.event_type), border: `1px solid ${eventColor(ev.event_type)}30` }}>
                {ev.event_type.replace(/_/g, ' ')}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: '#9ca3af', fontSize: 11, overflow: 'hidden',
                  textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {label(ev.event_target)}
                </div>
              </div>
              <span style={{ color: '#2a2a48', fontSize: 9, flexShrink: 0, marginTop: 2 }}>
                {ago(ev.seconds_ago)}
              </span>
            </div>
          ))}
        </div>

        {/* UX Insights panel */}
        <div style={{ background: '#10101e', border: '1px solid #1e1e38', borderRadius: 8, padding: '14px 16px' }}>
          <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: '0.08em', marginBottom: 12 }}>💡 Behavioural Insights</div>
          <InsightsPanel data={data} />
          <div style={{ marginTop: 14, padding: '10px 12px', background: 'rgba(154,111,255,0.05)',
            border: '1px solid rgba(154,111,255,0.15)', borderRadius: 6 }}>
            <div style={{ color: '#9a6fff', fontSize: 10, fontWeight: 700, marginBottom: 4 }}>
              Roadmap suggestion
            </div>
            <div style={{ color: '#6b7280', fontSize: 11, lineHeight: 1.5 }}>
              Based on engagement patterns, consider adding an onboarding tooltip to
              the <strong style={{ color: '#e2e8f0' }}>Import &amp; Analyse</strong> tab —
              users switch away quickly, suggesting the interface needs more guidance.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Hourly bar chart ──────────────────────────────────────────────────────────
function HourlyChart({ data }: { data: { hour: string; sessions: number }[] }) {
  const maxVal = Math.max(...data.map(d => d.sessions), 1)
  const HEIGHT = 52
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: HEIGHT + 20 }}>
      {data.map(({ hour, sessions }, i) => {
        const barH = Math.max(2, Math.round((sessions / maxVal) * HEIGHT))
        const h = new Date(hour).getHours()
        const isNow = i === data.length - 1
        const color = isNow ? '#00d4aa' : h >= 8 && h <= 18 ? '#4c9eff' : '#1e1e38'
        return (
          <div key={hour} style={{ flex: 1, display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: 4 }} title={`${h}:00 — ${sessions} sessions`}>
            <div style={{ width: '100%', height: barH, background: color, borderRadius: '2px 2px 0 0',
              transition: 'height 0.4s ease',
              boxShadow: isNow ? `0 0 6px #00d4aa` : 'none' }} />
            {(h % 6 === 0 || isNow) && (
              <span style={{ fontSize: 8, color: isNow ? '#00d4aa' : '#2a2a48',
                fontFamily: 'monospace' }}>{isNow ? 'now' : `${h}h`}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Insight generator ─────────────────────────────────────────────────────────
function InsightsPanel({ data }: { data: AnalyticsSummary }) {
  const top = data.topTargets[0]
  const leastUsed = [...data.topTargets].sort((a, b) => a.count - b.count)[0]
  const returnRate = data.totalSessions > 0
    ? Math.round(((data.totalSessions - data.todaySessions) / data.totalSessions) * 100)
    : 0

  const insights = [
    {
      icon: '🔥',
      color: '#f97316',
      text: `Most visited: <strong>${label(top?.event_target ?? '')}</strong> with ${top?.count ?? 0} interactions — this section is your power users' home.`,
    },
    {
      icon: '📉',
      color: '#eab308',
      text: `Lowest engagement: <strong>${label(leastUsed?.event_target ?? '')}</strong> (${leastUsed?.count ?? 0} visits) — may benefit from a prominent entry point or better labelling.`,
    },
    {
      icon: '🔁',
      color: '#4c9eff',
      text: `Approx. <strong>${returnRate}%</strong> of sessions are returning users — indicates the dashboard is becoming habitual for core team members.`,
    },
    {
      icon: '⏱',
      color: '#9a6fff',
      text: `Peak usage observed during business hours (08:00–18:00) — consider scheduling batch data refreshes outside this window.`,
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {insights.map(({ icon, color, text }) => (
        <div key={text} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 13, flexShrink: 0 }}>{icon}</span>
          <span style={{ color: '#6b7280', fontSize: 11, lineHeight: 1.5 }}
            dangerouslySetInnerHTML={{ __html: text.replace('<strong>', `<strong style="color:${color}">`) }} />
        </div>
      ))}
    </div>
  )
}
