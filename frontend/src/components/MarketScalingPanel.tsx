// MarketScalingPanel
// Live view of how the global 50-journey portfolio is being scaled market by market.
// Data from /api/governance/market-scaling (market_journey_phase table)

import { useEffect, useState, useCallback } from 'react'

const BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080'

const TOTAL_JOURNEYS = 50

interface MarketRow {
  market_code:       string
  live_count:        number
  in_flight_count:   number
  analysis_count:    number
  not_started_count: number
  assigned_count:    number
  total_journeys:    number
}

type StatusFilter = 'live' | 'inflight' | 'analysis'

interface JourneyDetail {
  journey_id:    string
  journey_name:  string
  category:      string
  phase:         string
  pod:           string | null
  sprint_start:  string | null
  mvp1_target:   string | null
  mvp1_actual:   string | null
  mvp2_target:   string | null
  realised_fte:  number
  target_fte:    number
  sub_processes: { subprocess_id: string; subprocess_name: string }[]
}

const MARKET_META: Record<string, { flag: string; label: string; role: string }> = {
  SGH:  { flag:'🇸🇬', label:'Singapore',       role:'Origin · Build Market' },
  HK:   { flag:'🇭🇰', label:'Hong Kong',        role:'Priority Scale Market' },
  MYH:  { flag:'🇲🇾', label:'Malaysia (HSBC)', role:'Active Scale Market' },
  UK:   { flag:'🇬🇧', label:'UK',               role:'Regulatory Scale Market' },
  HASE: { flag:'🏦',   label:'HASE',             role:'Scale Market' },
  MX:   { flag:'🇲🇽', label:'Mexico',           role:'Pipeline' },
  FD:   { flag:'🌐',   label:'FD',               role:'Pipeline' },
}

const ALL_MARKETS = ['SGH','HK','MYH','UK','HASE','MX','FD']

const PHASE_LABEL: Record<string, string> = {
  not_started:    'Not Started',
  analysis:       'Analysis',
  mvp1_progress:  'MVP1 In Progress',
  mvp1_live:      'MVP1 Live',
  mvp2_live:      'MVP2 Live',
  mvp3_live:      'MVP3 Live',
  scaling:        'Scaling',
  scaled:         'Scaled',
}

// Variation breakdown: indicative (from process step analysis across assessed processes)
// Regulatory = required by local law | Platform = system differences | Preference = optional | Duplicate = saveable
const VARIATION_PROFILE: Record<string, { regulatory: number; platform: number; preference: number; duplicate: number }> = {
  SGH:  { regulatory:0, platform:0, preference:0, duplicate:0 },
  HK:   { regulatory:45, platform:12, preference:20, duplicate:23 },
  MYH:  { regulatory:55, platform:22, preference:10, duplicate:13 },
  UK:   { regulatory:50, platform:15, preference:18, duplicate:17 },
  HASE: { regulatory:60, platform:35, preference:5,  duplicate:0  },
  MX:   { regulatory:0,  platform:0,  preference:0,  duplicate:0  },
  FD:   { regulatory:0,  platform:0,  preference:0,  duplicate:0  },
}

function MiniBar({ live, inFlight, analysis, notStarted }: { live:number; inFlight:number; analysis:number; notStarted:number }) {
  return (
    <div style={{ display:'flex', height:10, width:'100%', borderRadius:3, overflow:'hidden', gap:1 }}>
      <div style={{ flex: live,        background:'var(--accent-teal)',   borderRadius:2 }} title={`Live: ${live}`} />
      <div style={{ flex: inFlight,    background:'var(--accent-orange)', borderRadius:2 }} title={`In flight: ${inFlight}`} />
      <div style={{ flex: analysis,    background:'var(--accent-blue)',   opacity:0.6, borderRadius:2 }} title={`Analysis: ${analysis}`} />
      <div style={{ flex: Math.max(TOTAL_JOURNEYS - live - inFlight - analysis - notStarted, 0), background:'var(--border)', borderRadius:2 }} title="Not assigned" />
    </div>
  )
}

export default function MarketScalingPanel() {
  const [rows,    setRows]    = useState<MarketRow[]>([])
  const [loading, setLoading] = useState(true)
  const [focus,   setFocus]   = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter | null>(null)
  const [detail,       setDetail]       = useState<JourneyDetail[]>([])
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    fetch(`${BASE}/api/governance/market-scaling`)
      .then(r => r.json())
      .then((data: MarketRow[]) => { setRows(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const fetchDetail = useCallback((market: string, status: StatusFilter) => {
    setDetailLoading(true)
    fetch(`${BASE}/api/governance/market-journeys?market=${encodeURIComponent(market)}&status=${encodeURIComponent(status)}`)
      .then(r => r.json())
      .then((data: JourneyDetail[]) => { setDetail(data); setDetailLoading(false) })
      .catch(() => { setDetail([]); setDetailLoading(false) })
  }, [])

  const handleStatusClick = (market: string, status: StatusFilter, count: number, e: React.MouseEvent) => {
    e.stopPropagation()
    if (count === 0) return
    if (focus === market && statusFilter === status) {
      // toggle off
      setStatusFilter(null)
      setDetail([])
    } else {
      setFocus(market)
      setStatusFilter(status)
      fetchDetail(market, status)
    }
  }

  const handleRowClick = (market: string) => {
    if (market === focus) {
      setFocus(null)
      setStatusFilter(null)
      setDetail([])
    } else {
      setFocus(market)
      setStatusFilter(null)
      setDetail([])
    }
  }

  // Build a full list including markets that may not have any rows yet
  const rowMap: Record<string, MarketRow> = {}
  for (const r of rows) rowMap[r.market_code] = r
  const allRows: MarketRow[] = ALL_MARKETS.map(m => rowMap[m] ?? {
    market_code: m, live_count:0, in_flight_count:0, analysis_count:0, not_started_count:0, assigned_count:0, total_journeys: TOTAL_JOURNEYS,
  })

  const focusRow = focus ? allRows.find(r => r.market_code === focus) : null
  const vp = focus ? VARIATION_PROFILE[focus] : null

  return (
    <div className="section-card" style={{ height:'100%' }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
        <div className="section-label" style={{ margin:0 }}>Market Scaling Tracker</div>
        <div style={{ display:'flex', gap:6 }}>
          {[['bg-teal','Live'],['bg-orange','In Flight'],['bg-blue','Analysis']].map(([cls, lbl]) => (
            <span key={lbl} style={{ fontSize:9, display:'flex', alignItems:'center', gap:3, color:'var(--text-muted)' }}>
              <span style={{ width:7, height:7, borderRadius:1, display:'inline-block',
                background: cls === 'bg-teal' ? 'var(--accent-teal)' : cls === 'bg-orange' ? 'var(--accent-orange)' : 'var(--accent-blue)' }} />
              {lbl}
            </span>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ fontSize:11, color:'var(--text-muted)', padding:'16px 0' }}>Loading…</div>
      ) : (
        <>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign:'left',   fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 6px 3px 0', borderBottom:'1px solid var(--border)' }}>Market</th>
                <th style={{ textAlign:'center', fontSize:9, color:'var(--accent-teal)',   fontWeight:700, padding:'3px 6px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>Live</th>
                <th style={{ textAlign:'center', fontSize:9, color:'var(--accent-orange)', fontWeight:700, padding:'3px 6px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>In Flight</th>
                <th style={{ textAlign:'center', fontSize:9, color:'var(--accent-blue)',   fontWeight:700, padding:'3px 6px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>ANLYS</th>
                <th style={{ textAlign:'left',   fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 0 3px 6px', borderBottom:'1px solid var(--border)', width:'30%' }}>Coverage · 50 journeys</th>
              </tr>
            </thead>
            <tbody>
              {allRows.map(r => {
                const m = r.market_code
                const meta = MARKET_META[m] ?? { flag:'🌐', label:m, role:'Market' }
                const isFocus = m === focus
                const coverage = r.live_count + r.in_flight_count + r.analysis_count
                return (
                  <tr key={m}
                    style={{ borderBottom:'1px solid var(--border-light)', cursor:'pointer', background: isFocus ? 'rgba(0,212,170,0.05)' : 'transparent' }}
                    onClick={() => handleRowClick(m)}
                  >
                    <td style={{ padding:'6px 6px 6px 0' }}>
                      <div style={{ fontSize:11, fontWeight: isFocus ? 700 : 500, color: isFocus ? 'var(--accent-teal)' : 'var(--text-primary)' }}>
                        {meta.flag} {m}
                      </div>
                      <div style={{ fontSize:9, color:'var(--text-muted)' }}>{meta.role}</div>
                    </td>
                    <td
                      style={{ textAlign:'center', padding:'6px', fontSize:13, fontWeight:800, color:'var(--accent-teal)', cursor: r.live_count > 0 ? 'pointer' : 'default', borderRadius:4, background: isFocus && statusFilter === 'live' ? 'rgba(0,212,170,0.12)' : 'transparent' }}
                      onClick={e => handleStatusClick(m, 'live', r.live_count, e)}
                    >
                      {r.live_count > 0 ? r.live_count : <span style={{ color:'var(--text-muted)', fontWeight:400, fontSize:10 }}>—</span>}
                    </td>
                    <td
                      style={{ textAlign:'center', padding:'6px', fontSize:12, fontWeight:700, color:'var(--accent-orange)', cursor: r.in_flight_count > 0 ? 'pointer' : 'default', borderRadius:4, background: isFocus && statusFilter === 'inflight' ? 'rgba(255,170,51,0.12)' : 'transparent' }}
                      onClick={e => handleStatusClick(m, 'inflight', r.in_flight_count, e)}
                    >
                      {r.in_flight_count > 0 ? r.in_flight_count : <span style={{ color:'var(--text-muted)', fontWeight:400, fontSize:10 }}>—</span>}
                    </td>
                    <td
                      style={{ textAlign:'center', padding:'6px', fontSize:12, fontWeight:700, color:'var(--accent-blue)', cursor: r.analysis_count > 0 ? 'pointer' : 'default', borderRadius:4, background: isFocus && statusFilter === 'analysis' ? 'rgba(0,150,255,0.12)' : 'transparent' }}
                      onClick={e => handleStatusClick(m, 'analysis', r.analysis_count, e)}
                    >
                      {r.analysis_count > 0 ? r.analysis_count : <span style={{ color:'var(--text-muted)', fontWeight:400, fontSize:10 }}>—</span>}
                    </td>
                    <td style={{ padding:'6px 0 6px 6px' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                        <div style={{ flex:1 }}>
                          <MiniBar live={r.live_count} inFlight={r.in_flight_count} analysis={r.analysis_count} notStarted={r.not_started_count} />
                        </div>
                        <span style={{ fontSize:9, color:'var(--text-muted)', whiteSpace:'nowrap', minWidth:32, textAlign:'right' }}>
                          {coverage}/{TOTAL_JOURNEYS}
                        </span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {/* Focus: variation breakdown */}
          {focus && focusRow && vp && (
            <div style={{ marginTop:10, padding:'8px 10px', borderRadius:6, background:'var(--bg-card)', border:'1px solid var(--border)' }}>
              <div style={{ fontSize:10, fontWeight:700, color:'var(--text-primary)', marginBottom:6 }}>
                {MARKET_META[focus]?.flag} {focus} — Process Variation Profile
              </div>
              {focus === 'SGH' ? (
                <div style={{ fontSize:10, color:'var(--text-muted)' }}>SGH is the origin build market — all processes run as defined. Variation index: 0x.</div>
              ) : (focus === 'MX' || focus === 'FD') ? (
                <div style={{ fontSize:10, color:'var(--text-muted)' }}>Market not yet assessed — variation data available once journeys are in analysis phase.</div>
              ) : (
                <>
                  <div style={{ fontSize:9, color:'var(--text-muted)', marginBottom:6 }}>
                    Share of extra steps vs SGH baseline (indicative · based on assessed journeys)
                  </div>
                  <div style={{ display:'flex', gap:4, marginBottom:6 }}>
                    {[
                      { label:'Regulatory', val:vp.regulatory, color:'#60a5fa' },
                      { label:'Platform',   val:vp.platform,   color:'#a78bfa' },
                      { label:'Preference', val:vp.preference, color:'var(--accent-orange)' },
                      { label:'Duplicate',  val:vp.duplicate,  color:'#f43f5e' },
                    ].filter(x => x.val > 0).map(x => (
                      <div key={x.label} style={{ flex:x.val, height:20, borderRadius:3, background:x.color, opacity:0.8, position:'relative', overflow:'hidden' }}
                        title={`${x.label}: ${x.val}%`}
                      >
                        {x.val >= 15 && (
                          <span style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', fontSize:8, color:'#fff', fontWeight:700 }}>
                            {x.val}%
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div style={{ display:'flex', gap:12, flexWrap:'wrap' }}>
                    {[
                      { label:'Regulatory', val:vp.regulatory, color:'#60a5fa', note:'keep' },
                      { label:'Platform',   val:vp.platform,   color:'#a78bfa', note:'review' },
                      { label:'Preference', val:vp.preference, color:'var(--accent-orange)', note:'rationalisable' },
                      { label:'Duplicate',  val:vp.duplicate,  color:'#f43f5e', note:'remove' },
                    ].map(x => (
                      <div key={x.label} style={{ display:'flex', alignItems:'center', gap:4, fontSize:9, color:'var(--text-muted)' }}>
                        <span style={{ width:7, height:7, borderRadius:2, background:x.color, display:'inline-block' }} />
                        <span>{x.label}</span>
                        <span style={{ fontWeight:700, color:x.color }}>{x.val}%</span>
                        <span style={{ color:'var(--text-muted)', opacity:0.7 }}>· {x.note}</span>
                      </div>
                    ))}
                  </div>
                  {(vp.preference + vp.duplicate) > 0 && (
                    <div style={{ marginTop:8, fontSize:10, color:'#f43f5e', background:'rgba(244,63,94,0.06)', padding:'4px 8px', borderRadius:4 }}>
                      {vp.preference + vp.duplicate}% of variation is avoidable — use Process Step Analyser ↓ to identify specific steps
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Journey detail panel — shown when a status cell is clicked */}
          {focus && statusFilter && (
            <div style={{ marginTop:10, padding:'10px 12px', borderRadius:6, background:'var(--bg-card)', border:'1px solid var(--border)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                <span style={{
                  width:8, height:8, borderRadius:2, display:'inline-block',
                  background: statusFilter === 'live' ? 'var(--accent-teal)' : statusFilter === 'inflight' ? 'var(--accent-orange)' : 'var(--accent-blue)',
                }} />
                <span style={{ fontSize:11, fontWeight:700, color:'var(--text-primary)' }}>
                  {MARKET_META[focus]?.flag} {focus} — {statusFilter === 'live' ? 'Live' : statusFilter === 'inflight' ? 'In Flight' : 'Analysis'} Journeys ({detail.length})
                </span>
                <button
                  onClick={() => { setStatusFilter(null); setDetail([]) }}
                  style={{ marginLeft:'auto', fontSize:9, color:'var(--text-muted)', background:'transparent', border:'1px solid var(--border)', borderRadius:4, padding:'2px 8px', cursor:'pointer' }}
                >✕ close</button>
              </div>

              {detailLoading ? (
                <div style={{ fontSize:10, color:'var(--text-muted)', padding:'8px 0' }}>Loading…</div>
              ) : detail.length === 0 ? (
                <div style={{ fontSize:10, color:'var(--text-muted)', padding:'8px 0' }}>No journeys found.</div>
              ) : (
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead>
                      <tr>
                        {['Journey','Category','Phase','Pod','Sprint Start','MVP1 Target','FTE','Sub-Processes Used'].map(h => (
                          <th key={h} style={{
                            textAlign: h === 'FTE' ? 'center' : 'left',
                            fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 6px 3px 0',
                            borderBottom:'1px solid var(--border)', whiteSpace:'nowrap',
                          }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.map(j => {
                        const phaseLabel = PHASE_LABEL[j.phase] ?? j.phase
                        const phaseColor = statusFilter === 'live' ? 'var(--accent-teal)' : statusFilter === 'inflight' ? 'var(--accent-orange)' : 'var(--accent-blue)'
                        return (
                          <tr key={j.journey_id} style={{ borderBottom:'1px solid var(--border-light)' }}>
                            <td style={{ padding:'5px 6px 5px 0' }}>
                              <div style={{ fontSize:10, fontWeight:700, color:'var(--accent-blue)' }}>{j.journey_id}</div>
                              <div style={{ fontSize:10, color:'var(--text-primary)', fontWeight:500 }}>{j.journey_name}</div>
                            </td>
                            <td style={{ padding:'5px 6px', fontSize:9, color:'var(--text-secondary)', whiteSpace:'nowrap' }}>{j.category}</td>
                            <td style={{ padding:'5px 6px' }}>
                              <span style={{ fontSize:9, fontWeight:700, color: phaseColor, background: `${phaseColor}15`, padding:'2px 6px', borderRadius:3 }}>
                                {phaseLabel}
                              </span>
                            </td>
                            <td style={{ padding:'5px 6px', fontSize:9, color:'var(--text-secondary)', whiteSpace:'nowrap' }}>{j.pod ?? '—'}</td>
                            <td style={{ padding:'5px 6px', fontSize:9, color:'var(--text-muted)', whiteSpace:'nowrap' }}>{j.sprint_start ? new Date(j.sprint_start).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'2-digit' }) : '—'}</td>
                            <td style={{ padding:'5px 6px', fontSize:9, color:'var(--text-muted)', whiteSpace:'nowrap' }}>{j.mvp1_target ? new Date(j.mvp1_target).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'2-digit' }) : '—'}</td>
                            <td style={{ padding:'5px 6px', textAlign:'center', fontSize:10 }}>
                              <span style={{ fontWeight:700, color: Number(j.realised_fte) > 0 ? 'var(--accent-teal)' : 'var(--text-muted)' }}>
                                {Number(j.realised_fte).toFixed(1)}
                              </span>
                              <span style={{ color:'var(--text-muted)', fontSize:8 }}> / {Number(j.target_fte).toFixed(1)}</span>
                            </td>
                            <td style={{ padding:'5px 6px' }}>
                              {j.sub_processes.length > 0 ? (
                                <div style={{ display:'flex', flexWrap:'wrap', gap:3 }}>
                                  {j.sub_processes.map(sp => (
                                    <span key={sp.subprocess_id} style={{ fontSize:8, fontWeight:600, color:'var(--accent-purple)', background:'rgba(168,139,250,0.1)', padding:'1px 5px', borderRadius:3, whiteSpace:'nowrap' }}
                                      title={sp.subprocess_name}
                                    >{sp.subprocess_id}</span>
                                  ))}
                                </div>
                              ) : (
                                <span style={{ fontSize:9, color:'var(--text-muted)' }}>—</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  <div style={{ marginTop:6, fontSize:9, color:'var(--text-muted)' }}>
                    {detail.length} journeys · {detail.reduce((s, j) => s + j.sub_processes.length, 0)} sub-process linkages
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
