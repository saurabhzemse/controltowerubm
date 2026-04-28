// Sprint Roadmap — Forward-Looking Delivery View
// 7-month window: Feb 2026 → Sep 2026 (14 fortnightly sprints)
// Shows: journey delivery schedule, market rollout, FTE save projection
import { useEffect, useState } from 'react'
import { listCommitments } from './bpmn/sprintCommitStore'
import type { CommitmentRow } from './bpmn/sprintCommitStore'
import {
  subscribeNewCommits, getNewCommits, clearNewCommits,
} from './bpmn/newCommitsStore'
import type { NewCommit } from './bpmn/newCommitsStore'

// ── Sprint definitions ────────────────────────────────────────────────────
const SPRINT_STARTS: string[] = [
  '2026-02-02','2026-02-16','2026-03-02','2026-03-16',
  '2026-03-30','2026-04-13','2026-04-27','2026-05-11',
  '2026-05-25','2026-06-08','2026-06-22','2026-07-06',
  '2026-07-20','2026-08-03',
]

function sprintLabel(dateStr: string): string {
  const d = new Date(dateStr)
  return `${d.getDate()} ${d.toLocaleString('en',{month:'short'})}`
}

// Current sprint index (based on today = Feb 28 2026)
const TODAY = new Date('2026-02-28')
function currentSprintIndex() {
  for (let i = SPRINT_STARTS.length - 1; i >= 0; i--) {
    if (new Date(SPRINT_STARTS[i]) <= TODAY) return i
  }
  return 0
}

// ── Delivery lanes ────────────────────────────────────────────────────────
interface Lane {
  journey: string
  market: string
  pod: string
  type: 'build' | 'scale' | 'mvp2' | 'analysis'
  startSprint: number   // 0-based index
  endSprint: number
  fteSave: number
  milestone?: string
}

const LANES: Lane[] = [
  // SGH – builds (origin)
  { journey:'Change of Address',      market:'SGH', pod:'Pod-Alpha', type:'mvp2',    startSprint:0,  endSprint:4,   fteSave:8.5,  milestone:'MVP2 Launch' },
  { journey:'Change of Name',         market:'SGH', pod:'Pod-Alpha', type:'mvp2',    startSprint:0,  endSprint:5,   fteSave:4.2,  milestone:'MVP2 Start' },
  { journey:'Change of ID',           market:'SGH', pod:'Pod-Alpha', type:'build',   startSprint:0,  endSprint:3,   fteSave:0,    milestone:'MVP1 Live' },
  { journey:'Account Closure',        market:'SGH', pod:'Pod-Beta',  type:'mvp2',    startSprint:0,  endSprint:4,   fteSave:5.5,  milestone:'MVP2 Start' },
  { journey:'Contact Details',        market:'SGH', pod:'Pod-Beta',  type:'mvp2',    startSprint:0,  endSprint:3,   fteSave:2.8,  milestone:'MVP2 Live' },
  { journey:'Term Deposit Open',      market:'SGH', pod:'Pod-Gamma', type:'mvp2',    startSprint:0,  endSprint:5,   fteSave:3.8,  milestone:'MVP2 Start' },
  { journey:'Standing Order Setup',   market:'SGH', pod:'Pod-Delta', type:'mvp2',    startSprint:0,  endSprint:4,   fteSave:2.5,  milestone:'MVP2 Start' },
  { journey:'Card Block/Unblock',     market:'SGH', pod:'Pod-Alpha', type:'mvp2',    startSprint:0,  endSprint:3,   fteSave:2.2,  milestone:'MVP2 Live' },
  { journey:'Doc Verification (SP)',  market:'SGH', pod:'Pod-Gamma', type:'mvp2',    startSprint:0,  endSprint:3,   fteSave:9.2,  milestone:'MVP2 → sub-process' },
  { journey:'KYC Refresh',            market:'SGH', pod:'Pod-Gamma', type:'build',   startSprint:0,  endSprint:5,   fteSave:0,    milestone:'MVP1 Target' },
  { journey:'Account Restrictions',   market:'SGH', pod:'Pod-Alpha', type:'build',   startSprint:0,  endSprint:4,   fteSave:0,    milestone:'MVP1 Target' },
  { journey:'Beneficiary Add',        market:'SGH', pod:'Pod-Delta', type:'build',   startSprint:1,  endSprint:5,   fteSave:0,    milestone:'MVP1 Target' },
  { journey:'Power of Attorney',      market:'SGH', pod:'Pod-Gamma', type:'build',   startSprint:0,  endSprint:5,   fteSave:0,    milestone:'MVP1 Target' },
  // HK – scaling + new builds
  { journey:'Change of Address',      market:'HK',  pod:'Pod-Scale', type:'scale',   startSprint:1,  endSprint:5,   fteSave:0,    milestone:'Scale from SGH' },
  { journey:'Doc Verification (SP)',  market:'HK',  pod:'Pod-Scale', type:'scale',   startSprint:1,  endSprint:4,   fteSave:0,    milestone:'Scale from SGH' },
  { journey:'Change of Name',         market:'HK',  pod:'Pod-HK',   type:'analysis', startSprint:0,  endSprint:3,   fteSave:0    },
  { journey:'Account Closure',        market:'HK',  pod:'Pod-HK',   type:'analysis', startSprint:0,  endSprint:3,   fteSave:0    },
  { journey:'Term Deposit',           market:'HK',  pod:'Pod-HK',   type:'analysis', startSprint:0,  endSprint:3,   fteSave:0    },
  { journey:'Payment Dispute',        market:'HK',  pod:'Pod-HK',   type:'analysis', startSprint:0,  endSprint:4,   fteSave:0    },
  { journey:'KYC Refresh',            market:'HK',  pod:'Pod-HK',   type:'build',   startSprint:4,  endSprint:8,   fteSave:0,    milestone:'Build after SGH' },
  { journey:'Card Block',             market:'HK',  pod:'Pod-HK',   type:'build',   startSprint:3,  endSprint:6,   fteSave:0,    milestone:'Build (connector)' },
  // MYH – scaling
  { journey:'Change of Address',      market:'MYH', pod:'Pod-Scale', type:'scale',   startSprint:1,  endSprint:4,   fteSave:0,    milestone:'Scale from SGH' },
  { journey:'Doc Verification (SP)',  market:'MYH', pod:'Pod-Scale', type:'scale',   startSprint:1,  endSprint:3,   fteSave:0,    milestone:'Scale from SGH' },
  { journey:'Contact Details',        market:'MYH', pod:'Pod-MYH',  type:'mvp2',    startSprint:0,  endSprint:3,   fteSave:2.0   },
  { journey:'Card Block',             market:'MYH', pod:'Pod-MYH',  type:'build',   startSprint:0,  endSprint:4,   fteSave:0,    milestone:'MVP1 Target' },
  // UK – analysis now, build later
  { journey:'Change of Address',      market:'UK',  pod:'Pod-UK',   type:'analysis', startSprint:0,  endSprint:3,   fteSave:0    },
  { journey:'Doc Verification (SP)',  market:'UK',  pod:'Pod-UK',   type:'analysis', startSprint:1,  endSprint:4,   fteSave:0    },
  { journey:'Account Closure',        market:'UK',  pod:'Pod-UK',   type:'build',   startSprint:6,  endSprint:11,  fteSave:0,    milestone:'Planned build' },
  { journey:'Change of Address',      market:'UK',  pod:'Pod-UK',   type:'build',   startSprint:4,  endSprint:9,   fteSave:0,    milestone:'Scale+adapt' },
  // HASE
  { journey:'Change of Address',      market:'HASE',pod:'Pod-HASE', type:'analysis', startSprint:1,  endSprint:4,   fteSave:0    },
  { journey:'Change of Address',      market:'HASE',pod:'Pod-HASE', type:'build',   startSprint:5,  endSprint:10,  fteSave:0,    milestone:'Planned' },
]

// ── FTE Projection data ────────────────────────────────────────────────────
const FTE_PROJECTION = [
  { sprint:'Mar', actual:  38.2, projected:  36.0, cumActual:  38.2, cumTarget:  50.0 },
  { sprint:'Apr', actual:  52.0, projected:  65.0, cumActual:  90.2, cumTarget: 150.0 },
  { sprint:'May', actual:   0.0, projected:  95.0, cumActual:  90.2, cumTarget: 280.0 },
  { sprint:'Jun', actual:   0.0, projected: 140.0, cumActual:  90.2, cumTarget: 490.0 },
  { sprint:'Jul', actual:   0.0, projected: 200.0, cumActual:  90.2, cumTarget: 750.0 },
  { sprint:'Aug', actual:   0.0, projected: 260.0, cumActual:  90.2, cumTarget:1050.0 },
  { sprint:'Sep', actual:   0.0, projected: 350.0, cumActual:  90.2, cumTarget:1400.0 },
]

const TYPE_META: Record<Lane['type'], { label: string; bg: string; text: string }> = {
  build:    { label: 'BUILD',    bg: 'var(--phase-build-bg)',    text: 'var(--accent-blue)' },
  scale:    { label: 'SCALE',   bg: 'var(--phase-scale-bg)',    text: 'var(--accent-purple)' },
  mvp2:     { label: 'MVP2',    bg: 'var(--phase-mvp-bg)',      text: 'var(--accent-teal)' },
  analysis: { label: 'ANLYS',   bg: 'var(--phase-analysis-bg)', text: 'var(--accent-yellow)' },
}

const MARKET_COLORS: Record<string, string> = {
  SGH:'#00d4aa', HK:'#4c9eff', MYH:'#9a6fff', UK:'#f97316', HASE:'#eab308', MX:'#ef4444', FD:'#ec4899',
}

const MARKET_LIST = ['SGH','HK','MYH','UK','HASE']

function commitRowToLane(row: CommitmentRow): Lane {
  const mvpType = row.mvp_phase === 1 ? 'build' : 'mvp2'
  return {
    journey: row.journey_name || row.journey_id,
    market:  row.market,
    pod:     row.pod,
    type:    mvpType as Lane['type'],
    startSprint: row.sprint_start,
    endSprint:   row.sprint_end,
    fteSave: Number(row.fte_saving_total) || 0,
    milestone: '💾 Committed',
  }
}

export default function SprintRoadmap() {
  const curSprint = currentSprintIndex()
  const [dbCommitments,     setDbCommitments]     = useState<CommitmentRow[]>([])
  const [newCommits,        setNewCommits]        = useState<NewCommit[]>(getNewCommits())
  const [fteProjFromDb,     setFteProjFromDb]     = useState<typeof FTE_PROJECTION>([])
  const [realisedFteFromDb, setRealisedFteFromDb] = useState<number | null>(null)
  const [targetFteFromDb,   setTargetFteFromDb]   = useState<number | null>(null)

  const staticFte     = realisedFteFromDb ?? 38.2
  const committedFte  = dbCommitments.reduce((s, r) => s + (Number(r.fte_saving_total) || 0), 0)
  const newSessionFte = newCommits.reduce((s, c) => s + c.fteMonthly, 0)
  const totalFte      = staticFte + committedFte
  const targetFte     = targetFteFromDb ?? 1400

  function refetchCommitments() {
    listCommitments()
      .then(setDbCommitments)
      .catch(() => {})
  }

  useEffect(() => {
    const base = (import.meta?.env?.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8080'
    fetch(`${base}/api/portfolio/fte-projection`)
      .then(r => r.json())
      .then((data: typeof FTE_PROJECTION) => { if (Array.isArray(data) && data.length > 0) setFteProjFromDb(data) })
      .catch(() => {})
    fetch(`${base}/api/portfolio/stats`)
      .then(r => r.json())
      .then((data: { totalRealisedFte?: number; fteTarget?: number }) => {
        if (typeof data?.totalRealisedFte === 'number') setRealisedFteFromDb(data.totalRealisedFte)
        if (typeof data?.fteTarget === 'number') setTargetFteFromDb(data.fteTarget)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    refetchCommitments()
    // Subscribe to session commits so we re-render immediately & refetch
    const unsub = subscribeNewCommits(commits => {
      setNewCommits([...commits])
      refetchCommitments()
    })
    return unsub
  }, [])

  const allLanes: Lane[] = [...LANES, ...dbCommitments.map(commitRowToLane)]

  // Use live FTE projection from DB when available, fall back to static data
  const fteProjection = fteProjFromDb.length > 0 ? fteProjFromDb : FTE_PROJECTION

  // Helper: is this lane a new session commit?
  function isNewLane(lane: Lane) {
    return newCommits.some(c =>
      c.market === lane.market &&
      (c.journeyName?.toLowerCase() === lane.journey?.toLowerCase() ||
       c.journeyId   === lane.journey)
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Pulse keyframe injection */}
      <style>{`
        @keyframes sr-pulse {
          0%,100% { box-shadow: 0 0 0 2px rgba(0,212,170,0.2); }
          50%      { box-shadow: 0 0 0 4px rgba(0,212,170,0.5); }
        }
        .sr-new-bar { animation: sr-pulse 2s ease-in-out 4; }
        @keyframes sr-row-fade {
          from { background: rgba(0,212,170,0.12); }
          to   { background: transparent; }
        }
        .sr-new-row { animation: sr-row-fade 4s ease-out forwards; }
      `}</style>

      {/* ── New Commits Banner ── */}
      {newCommits.length > 0 && (
        <div style={{
          borderRadius: 8, border: '1px solid rgba(0,212,170,0.35)',
          background: 'rgba(0,212,170,0.06)', padding: '10px 14px',
          display: 'flex', alignItems: 'flex-start', gap: 12,
        }}>
          <span style={{ fontSize: 18, flexShrink: 0, marginTop: 1 }}>📊</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <span style={{ fontWeight: 800, fontSize: 12, color: 'var(--accent-teal)' }}>
                {newCommits.length} new commitment{newCommits.length > 1 ? 's' : ''} added this session
              </span>
              {newSessionFte > 0 && (
                <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10,
                  background: 'rgba(0,212,170,0.12)', border: '1px solid rgba(0,212,170,0.3)',
                  color: 'var(--accent-teal)', fontWeight: 700 }}>
                  +{newSessionFte.toFixed(1)} FTE/month projected
                </span>
              )}
              <button onClick={clearNewCommits}
                style={{ marginLeft: 'auto', padding: '2px 8px', borderRadius: 4, fontSize: 9,
                  cursor: 'pointer', border: '1px solid var(--border)',
                  background: 'transparent', color: 'var(--text-muted)' }}>
                Dismiss
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {newCommits.map(c => (
                <div key={`${c.journeyId}-${c.market}-${c.committedAt}`}
                  style={{ display: 'flex', alignItems: 'center', gap: 6,
                    padding: '4px 10px', borderRadius: 6, fontSize: 10,
                    background: 'var(--bg-card2)', border: '1px solid rgba(0,212,170,0.25)' }}>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{c.journeyName}</span>
                  <span style={{ color: MARKET_COLORS[c.market] ?? 'var(--text-muted)',
                    fontWeight: 700, fontSize: 9 }}>{c.market}</span>
                  {c.fteMonthly > 0 && (
                    <span style={{ color: 'var(--accent-teal)', fontSize: 9 }}>+{c.fteMonthly} FTE/mo</span>
                  )}
                  <span style={{ fontSize: 8, color: 'var(--text-muted)',
                    background: 'rgba(0,212,170,0.1)', padding: '1px 5px', borderRadius: 3,
                    border: '1px solid rgba(0,212,170,0.2)', fontWeight: 800 }}>NEW</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Header KPIs ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8 }}>
        {[
          { label: 'FTE Saves Realised', value: totalFte.toFixed(1), suffix: ' FTE', sub: `vs ${targetFte.toLocaleString()} target`, color: 'var(--accent-teal)', pct: (totalFte/targetFte*100).toFixed(1)+'%' },
          { label: 'Time Remaining',     value: '7', suffix: ' months', sub: 'Sep 2026 deadline', color: 'var(--accent-orange)', pct: '' },
          { label: 'Sprints Left',       value: String(SPRINT_STARTS.length - curSprint - 1), suffix: ' sprints', sub: '2-week cadence', color: 'var(--accent-blue)', pct: '' },
          { label: 'Velocity Required',  value: `${((targetFte - totalFte) / (SPRINT_STARTS.length - curSprint - 1)).toFixed(0)}`, suffix: ' FTE/sprint', sub: 'to hit target', color: 'var(--red)', pct: '' },
        ].map(k => (
          <div key={k.label} className="kpi-card" style={{ padding: '8px 10px' }}>
            <div className="kpi-label">{k.label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: k.color, lineHeight: 1 }}>
              {k.value}<span style={{ fontSize: 13, fontWeight: 600 }}>{k.suffix}</span>
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* ── Gantt Timeline ── */}
      <div className="section-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="section-label" style={{ margin: 0 }}>Sprint Delivery Roadmap — Feb → Sep 2026</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {Object.entries(TYPE_META).map(([t,m]) => (
              <span key={t} style={{ fontSize: 9, display:'flex', alignItems:'center', gap:3 }}>
                <span style={{ background:m.bg, color:m.text, padding:'1px 5px', borderRadius:3, border:`1px solid ${m.text}40`, fontWeight:700, fontSize:9 }}>{m.label}</span>
              </span>
            ))}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          {/* Sprint header */}
          <div style={{ display: 'grid', gridTemplateColumns: `160px 50px repeat(${SPRINT_STARTS.length}, 1fr)`, gap: 0, minWidth: 700 }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', padding: '2px 4px', borderBottom: '1px solid var(--border)' }}>Journey · Market</div>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', padding: '2px 4px', borderBottom: '1px solid var(--border)', textAlign: 'center' }}>Pod</div>
            {SPRINT_STARTS.map((s, i) => (
              <div key={s} style={{
                fontSize: 9, fontWeight: i === curSprint ? 700 : 400,
                color: i === curSprint ? 'var(--accent-teal)' : 'var(--text-muted)',
                padding: '2px 2px', borderBottom: '1px solid var(--border)', textAlign: 'center',
                background: i === curSprint ? 'rgba(0,212,170,0.05)' : undefined,
              }}>
                {sprintLabel(s)}
              </div>
            ))}

            {/* Current sprint marker */}
            <div style={{ gridColumn: 1, borderBottom: 'none' }} />
            <div style={{ gridColumn: 2, borderBottom: 'none' }} />
            {SPRINT_STARTS.map((s, i) => (
              <div key={`cur-${s}`} style={{
                borderLeft: i === curSprint ? '2px solid var(--accent-teal)' : undefined,
                height: 4,
                marginTop: -1,
              }} />
            ))}

            {/* Lanes */}
            {MARKET_LIST.map(mkt => {
              const mktLanes = allLanes.filter(l => l.market === mkt)
              if (!mktLanes.length) return null
              return [
                // Market separator row
                <div key={`sep-${mkt}`} style={{ gridColumn: `1 / ${SPRINT_STARTS.length + 3}`, background: `${MARKET_COLORS[mkt]}12`, padding: '3px 6px', fontSize: 9, fontWeight: 800, color: MARKET_COLORS[mkt], borderTop: '1px solid var(--border)' }}>
                  ▸ {mkt}
                </div>,
                ...mktLanes.map((lane, li) => (
                  [
                    <div key={`name-${mkt}-${li}`}
                      className={isNewLane(lane) ? 'sr-new-row' : undefined}
                      style={{ padding: '3px 4px 3px 10px', fontSize: 10, color: 'var(--text-primary)',
                        borderBottom: '1px solid var(--border-light)', lineHeight: 1.3,
                        borderLeft: isNewLane(lane) ? '3px solid var(--accent-teal)' : '3px solid transparent' }}>
                      {lane.journey}
                      {lane.fteSave > 0 && <span style={{ color: 'var(--accent-teal)', marginLeft: 4, fontSize: 9, fontWeight: 700 }}>+{lane.fteSave} FTE</span>}
                      {isNewLane(lane) && (
                        <span style={{ marginLeft: 5, fontSize: 7, padding: '1px 5px', borderRadius: 3,
                          background: 'rgba(0,212,170,0.15)', border: '1px solid rgba(0,212,170,0.4)',
                          color: 'var(--accent-teal)', fontWeight: 800, verticalAlign: 'middle' }}>NEW</span>
                      )}
                    </div>,
                    <div key={`pod-${mkt}-${li}`} style={{ padding: '3px 2px', fontSize: 9, color: 'var(--text-secondary)', textAlign: 'center', borderBottom: '1px solid var(--border-light)' }}>
                      {lane.pod.replace('Pod-','')}
                    </div>,
                    ...SPRINT_STARTS.map((_, si) => {
                      const inRange = si >= lane.startSprint && si <= lane.endSprint
                      const m = TYPE_META[lane.type]
                      const isMilestone = inRange && si === lane.endSprint && lane.milestone
                      return (
                        <div key={`cell-${mkt}-${li}-${si}`} style={{
                          padding: '3px 2px',
                          borderBottom: '1px solid var(--border-light)',
                          background: si === curSprint ? 'rgba(0,212,170,0.03)' : undefined,
                        }}>
                          {inRange && (
                            <div
                              className={isNewLane(lane) ? 'sr-new-bar' : undefined}
                              style={{
                                background: isNewLane(lane)
                                  ? 'rgba(0,212,170,0.22)'
                                  : m.bg,
                                borderLeft:  si === lane.startSprint ? `3px solid ${isNewLane(lane) ? 'var(--accent-teal)' : m.text}` : undefined,
                                borderRight: si === lane.endSprint   ? `3px solid ${isNewLane(lane) ? 'var(--accent-teal)' : m.text}` : undefined,
                                height: isNewLane(lane) ? 16 : 14,
                                borderRadius: si === lane.startSprint ? '3px 0 0 3px' : si === lane.endSprint ? '0 3px 3px 0' : 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden',
                                outline: isNewLane(lane) && si === lane.startSprint ? '1px solid rgba(0,212,170,0.5)' : undefined,
                              }}>
                              {isMilestone && (
                                <span style={{ fontSize: 7, color: isNewLane(lane) ? 'var(--accent-teal)' : m.text, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', padding: '0 2px' }}>
                                  {isNewLane(lane) ? '⚡' : '◆'}{lane.milestone?.slice(0,8)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })
                  ]
                ))
              ]
            })}
          </div>
        </div>
      </div>

      {/* ── FTE Save Projection ── */}
      <div className="section-card">
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
          <div className="section-label" style={{ margin:0 }}>Cumulative FTE Save Projection vs 1,400 Target</div>
          {newSessionFte > 0 && (
            <span style={{ fontSize:10, padding:'2px 9px', borderRadius:10,
              background:'rgba(0,212,170,0.1)', border:'1px solid rgba(0,212,170,0.3)',
              color:'var(--accent-teal)', fontWeight:700 }}>
              +{newSessionFte.toFixed(1)} FTE/mo from new commits
            </span>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 0 }}>
          {fteProjection.map(r => {
            const actualPct  = Math.min(r.cumActual / targetFte * 100, 100)
            const targetPct  = Math.min(r.cumTarget / targetFte * 100, 100)
            const isActual   = r.actual > 0
            return (
              <div key={r.sprint} style={{ padding: '6px 6px', borderRight: '1px solid var(--border-light)' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>{r.sprint}</div>
                {/* Target bar */}
                <div style={{ height: 50, background: 'var(--border)', borderRadius: 3, overflow: 'hidden', position: 'relative' }}>
                  <div style={{ position: 'absolute', bottom: 0, width: '100%', height: `${targetPct}%`, background: 'var(--phase-build-bg)', transition: 'height 0.4s' }} />
                  {isActual && <div style={{ position: 'absolute', bottom: 0, width: '100%', height: `${actualPct}%`, background: 'var(--accent-teal)', opacity: 0.9, transition: 'height 0.4s' }} />}
                </div>
                <div style={{ fontSize: 9, color: isActual ? 'var(--accent-teal)' : 'var(--text-muted)', fontWeight: 700, marginTop: 3, textAlign: 'center' }}>
                  {isActual ? `${r.cumActual} ✓` : `${r.cumTarget}`}
                </div>
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 10, color: 'var(--text-muted)' }}>
          <span style={{ display:'flex', alignItems:'center', gap:4 }}><span style={{ width:10, height:6, background:'var(--accent-teal)', borderRadius:1, display:'inline-block' }} />Realised</span>
          <span style={{ display:'flex', alignItems:'center', gap:4 }}><span style={{ width:10, height:6, background:'var(--phase-build-bg)', borderRadius:1, display:'inline-block', border:'1px solid var(--accent-blue)', opacity:0.8 }} />Projected target</span>
          <span style={{ color:'var(--text-secondary)', marginLeft:'auto' }}>1,400 FTE global target by Sep 2026 · 7 markets · 50 journeys</span>
        </div>
      </div>

      {/* ── 3-pronged insight ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
        {[
          { num:'①', title:'As-Is → To-Be', color:'var(--accent-blue)',
            points:['Process taxonomy first — why does it land in Ops?','End-to-end view, not screen-by-screen','Identify referral / exception root causes','Design globally, implement locally'] },
          { num:'②', title:'Benefits & Reuse', color:'var(--accent-teal)',
            points:['Doc Verification sub-process → 14 journeys benefit','Connector built once → all markets call it','FTE saves compound as reuse grows','Measure sub-process call counts via Zeebe'] },
          { num:'③', title:'Scale & Replicate', color:'var(--accent-purple)',
            points:['SGH = origin market for every journey','Same process definition, different connectors','Scaling pod takes SGH build → next market','JOC platform (Zeebe) deployed per market'] },
        ].map(card => (
          <div key={card.num} className="section-card" style={{ padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <span style={{ fontSize: 18, fontWeight: 900, color: card.color }}>{card.num}</span>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>{card.title}</span>
            </div>
            {card.points.map(p => (
              <div key={p} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, marginBottom: 5 }}>
                <span style={{ color: card.color, fontSize: 10, flexShrink: 0, marginTop: 1 }}>▸</span>
                <span style={{ fontSize: 10, color: 'var(--text-secondary)', lineHeight: 1.4 }}>{p}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
