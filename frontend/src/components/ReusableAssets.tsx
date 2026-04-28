// Reusable Assets Intelligence Panel
// Shows sub-process reuse across journeys + connector market availability
// Highlights the symbiotic "build once, reuse many" value proposition
import { useEffect, useState } from 'react'
import { getSubProcessUsage } from './bpmn/sprintCommitStore'
import type { SpUsageRow } from './bpmn/sprintCommitStore'
import { subscribeNewCommits, getNewCommits } from './bpmn/newCommitsStore'
import type { NewCommit } from './bpmn/newCommitsStore'

interface SubProcess {
  id: string
  name: string
  description: string
  builtIn: string
  journeyCount: number      // how many of the 50 journeys use this
  connectorNeeded: boolean
  marketAgnostic: boolean   // true = same connector works everywhere
}

interface Connector {
  id: string
  name: string
  system: string
  scope: 'global' | 'market_specific'
  subProcess?: string
  markets: Record<string, 'built' | 'planned' | 'not_needed'>
}

const MARKETS = ['SGH','HK','MYH','UK','HASE','MX','FD']

const SUB_PROCESSES: SubProcess[] = [
  { id:'SP001', name:'Document Verification',     description:'Doc compare + probability score → replaces manual review in 14 journeys', builtIn:'SGH', journeyCount:14, connectorNeeded:true,  marketAgnostic:true  },
  { id:'SP004', name:'Customer 360 Fetch',        description:'Full customer profile from CRM, used in every customer-touching journey',  builtIn:'SGH', journeyCount:10, connectorNeeded:true,  marketAgnostic:false },
  { id:'SP005', name:'Notification Dispatch',     description:'Email / SMS / push via messaging gateway, cross-journey standard',         builtIn:'SGH', journeyCount:10, connectorNeeded:true,  marketAgnostic:true  },
  { id:'SP008', name:'Audit Trail Write',         description:'Compliance-grade event log, mandatory for all regulated processes',        builtIn:'SGH', journeyCount: 9, connectorNeeded:false, marketAgnostic:true  },
  { id:'SP006', name:'Workflow Approval Routing', description:'Rules-based approval routing — eliminates manual escalation emails',       builtIn:'SGH', journeyCount:10, connectorNeeded:false, marketAgnostic:true  },
  { id:'SP009', name:'AML Screening',             description:'Submit to NICE Actimize, await result; reused in all KYC journeys',        builtIn:'SGH', journeyCount: 6, connectorNeeded:true,  marketAgnostic:true  },
  { id:'SP012', name:'Document Storage',          description:'Upload & index to DMS; all doc-intensive journeys call this',              builtIn:'SGH', journeyCount:10, connectorNeeded:true,  marketAgnostic:true  },
  { id:'SP003', name:'Identity Lookup',           description:'National registry check — NOTE: connector is market-specific',             builtIn:'SGH', journeyCount: 5, connectorNeeded:true,  marketAgnostic:false },
  { id:'SP015', name:'Case Creation',             description:'Open CRM case for Ops tracking / SLA monitoring',                         builtIn:'SGH', journeyCount: 9, connectorNeeded:true,  marketAgnostic:true  },
  { id:'SP002', name:'Address Validation',        description:'Postal authority geocode — connector differs per market',                  builtIn:'SGH', journeyCount: 2, connectorNeeded:true,  marketAgnostic:false },
  { id:'SP011', name:'Digital Signature',         description:'Adobe Sign e-signature capture — global connector',                       builtIn:'SGH', journeyCount: 4, connectorNeeded:true,  marketAgnostic:true  },
  { id:'SP007', name:'Duplicate Check',           description:'Pre-insert dedup check, prevents double records',                         builtIn:'SGH', journeyCount: 4, connectorNeeded:false, marketAgnostic:true  },
]

const CONNECTORS: Connector[] = [
  { id:'C009', name:'AI-OCR Doc Compare',    system:'Internal AI',     scope:'global',          subProcess:'SP001',
    markets:{ SGH:'built', HK:'planned', MYH:'planned', UK:'planned', HASE:'planned', MX:'not_needed', FD:'not_needed' } },
  { id:'C010', name:'SMS/Email Gateway',     system:'Twilio',          scope:'global',          subProcess:'SP005',
    markets:{ SGH:'built', HK:'built',   MYH:'built',   UK:'planned', HASE:'planned', MX:'planned',    FD:'planned'  } },
  { id:'C013', name:'Compliance Audit Log',  system:'Internal',        scope:'global',          subProcess:'SP008',
    markets:{ SGH:'built', HK:'planned', MYH:'planned', UK:'planned', HASE:'planned', MX:'planned',    FD:'planned'  } },
  { id:'C014', name:'NICE Actimize AML',     system:'NICE Actimize',   scope:'global',          subProcess:'SP009',
    markets:{ SGH:'built', HK:'planned', MYH:'planned', UK:'planned', HASE:'planned', MX:'planned',    FD:'planned'  } },
  { id:'C012', name:'OpenText DMS',          system:'OpenText',        scope:'global',          subProcess:'SP012',
    markets:{ SGH:'built', HK:'planned', MYH:'planned', UK:'planned', HASE:'planned', MX:'planned',    FD:'planned'  } },
  { id:'C001', name:'T24 Customer API',      system:'T24 Temenos',     scope:'market_specific', subProcess:'SP004',
    markets:{ SGH:'built', HK:'not_needed', MYH:'planned', UK:'not_needed', HASE:'not_needed', MX:'not_needed', FD:'not_needed' } },
  { id:'C002', name:'Finacle Customer API',  system:'Infosys Finacle', scope:'market_specific', subProcess:'SP004',
    markets:{ SGH:'not_needed', HK:'planned', MYH:'not_needed', UK:'not_needed', HASE:'planned', MX:'not_needed', FD:'not_needed' } },
  { id:'C006', name:'NRIC Registry (SGH)',   system:'ICA Singapore',   scope:'market_specific', subProcess:'SP003',
    markets:{ SGH:'built', HK:'not_needed', MYH:'not_needed', UK:'not_needed', HASE:'not_needed', MX:'not_needed', FD:'not_needed' } },
  { id:'C007', name:'HKID Registry (HK)',    system:'HK Gov',          scope:'market_specific', subProcess:'SP003',
    markets:{ SGH:'not_needed', HK:'planned', MYH:'not_needed', UK:'not_needed', HASE:'not_needed', MX:'not_needed', FD:'not_needed' } },
  { id:'C003', name:'SingPost Address API',  system:'SingPost',        scope:'market_specific', subProcess:'SP002',
    markets:{ SGH:'built', HK:'not_needed', MYH:'not_needed', UK:'not_needed', HASE:'not_needed', MX:'not_needed', FD:'not_needed' } },
]

const statusColor: Record<string, string> = {
  built:      '#00d4aa',
  planned:    '#f97316',
  not_needed: '#252545',
}
const statusLabel: Record<string, string> = {
  built:      '✓',
  planned:    '○',
  not_needed: '—',
}

// ── Journey → Sub-process usage map (derived from BPMN analysis) ──
const JOURNEY_SP_MAP: Record<string, string[]> = {
  J001: ['SP002','SP004','SP005','SP008','SP015'],
  J002: ['SP001','SP003','SP004','SP005','SP008','SP011','SP015'],
  J003: ['SP001','SP003','SP004','SP005','SP008','SP015'],
  J004: ['SP004','SP005','SP008','SP015'],
  J005: ['SP004','SP005','SP008','SP015'],
  J006: ['SP004','SP005','SP007','SP008','SP015'],
  J007: ['SP001','SP004','SP005','SP008','SP011','SP015'],
  J008: ['SP004','SP005','SP008','SP015'],
  J009: ['SP004','SP005','SP006','SP007','SP008','SP015'],
  J010: ['SP004','SP005','SP006','SP008'],
  J019: ['SP004','SP005','SP006','SP008','SP012','SP015'],
  J027: ['SP004','SP005','SP006','SP008'],
  J031: ['SP003','SP004','SP005','SP006','SP008','SP015'],
  J033: ['SP004','SP005','SP006','SP008','SP015'],
  J035: ['SP004','SP005','SP008'],
  J041: ['SP001','SP003','SP004','SP005','SP008','SP009','SP012','SP015'],
  J044: ['SP001','SP008','SP012','SP015'],
}

function ReusabilityBar({ count, max = 14, color }: { count: number; max?: number; color: string }) {
  return (
    <div style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
      {Array.from({ length: max }, (_, i) => (
        <div key={i} style={{ width: 6, height: 8, borderRadius: 1, background: i < count ? color : 'var(--border)' }} />
      ))}
      <span style={{ fontSize: 11, fontWeight: 800, color, marginLeft: 4 }}>{count}</span>
    </div>
  )
}

export default function ReusableAssets() {
  const [dbUsage, setDbUsage] = useState<Record<string, SpUsageRow>>({})
  const [newCommits, setNewCommits] = useState<NewCommit[]>(() => getNewCommits())
  const [apiSubProcesses, setApiSubProcesses] = useState<SubProcess[]>([])
  const [apiConnectors,   setApiConnectors]   = useState<Connector[]>([])

  useEffect(() => {
    const base = (import.meta?.env?.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8080'
    fetch(`${base}/api/portfolio/subprocesses`)
      .then(r => r.json())
      .then((rows: { subprocess_id: string; subprocess_name: string; description: string; built_in_market: string; connector_needed: boolean; market_agnostic: boolean; journey_count: number }[]) => {
        if (Array.isArray(rows) && rows.length > 0) {
          setApiSubProcesses(rows.map(r => ({
            id:             r.subprocess_id,
            name:           r.subprocess_name,
            description:    r.description ?? '',
            builtIn:        r.built_in_market,
            journeyCount:   r.journey_count,
            connectorNeeded: r.connector_needed,
            marketAgnostic:  r.market_agnostic,
          })))
        }
      })
      .catch(() => {})
    fetch(`${base}/api/portfolio/connectors`)
      .then(r => r.json())
      .then((rows: { connector_id: string; connector_name: string; system: string; scope: string; subprocess_id: string | null; markets: Record<string, string> }[]) => {
        if (Array.isArray(rows) && rows.length > 0) {
          setApiConnectors(rows.map(r => ({
            id:         r.connector_id,
            name:       r.connector_name,
            system:     r.system,
            scope:      r.scope as 'global' | 'market_specific',
            subProcess: r.subprocess_id ?? undefined,
            markets:    r.markets as Record<string, 'built' | 'planned' | 'not_needed'>,
          })))
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    return subscribeNewCommits(commits => setNewCommits(commits))
  }, [])

  useEffect(() => {
    getSubProcessUsage()
      .then(rows => {
        const map: Record<string, SpUsageRow> = {}
        rows.forEach(r => { map[r.sp_id] = r })
        setDbUsage(map)
      })
      .catch(() => {/* silently degrade */})
  }, [])

  // ── Active source: DB when available, static fallback ──
  const activeSubProcesses = apiSubProcesses.length > 0 ? apiSubProcesses : SUB_PROCESSES
  const activeConnectors   = apiConnectors.length   > 0 ? apiConnectors   : CONNECTORS

  // ── Derived: which SPs / markets are newly activated by session commits ──
  const flashSpIds = new Set<string>(newCommits.flatMap(c => JOURNEY_SP_MAP[c.journeyId] ?? []))
  const glowMarkets = new Set<string>(newCommits.map(c => c.market))
  // connector cells to highlight: linked SP is flash AND market column is glow AND status is 'planned'
  const highlightConnectorKeys = new Set<string>(
    activeConnectors.flatMap(c =>
      (c.subProcess && flashSpIds.has(c.subProcess))
        ? MARKETS.filter(m => glowMarkets.has(m) && c.markets[m] === 'planned').map(m => `${c.id}:${m}`)
        : []
    )
  )

  const liveCount = Object.keys(dbUsage).length
  const globalConnectors = activeConnectors.filter(c => c.scope === 'global').length
  const builtConnectors = activeConnectors.filter(c => Object.values(c.markets).includes('built')).length
  const totalSubProcUsage = activeSubProcesses.reduce((s, sp) => {
    const db = dbUsage[sp.id]
    return s + (db ? Math.max(db.process_count, sp.journeyCount) : sp.journeyCount)
  }, 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <style>{`
        @keyframes ra-pulse { 0%,100%{opacity:1} 50%{opacity:0.35} }
        @keyframes ra-col-glow { 0%,100%{background:rgba(0,212,170,0.07)} 50%{background:rgba(0,212,170,0.18)} }
        .ra-flash-badge { animation: ra-pulse 1.4s ease-in-out 4; }
        .ra-glow-col { animation: ra-col-glow 1.4s ease-in-out 4; }
      `}</style>
      {/* ── Summary KPIs ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8 }}>
        {[
          { label: 'Sub-Processes',   value: String(activeSubProcesses.length), sub: 'reusable segments',     color: 'var(--accent-teal)' },
          { label: 'Total SP Usages',  value: String(totalSubProcUsage),         sub: 'across 50 journeys',    color: 'var(--accent-blue)' },
          { label: 'Global Connectors',value: String(globalConnectors),          sub: `of ${activeConnectors.length} total`, color: 'var(--green)' },
          { label: liveCount > 0 ? 'Live SP in DB' : 'Connectors Built',
            value: liveCount > 0 ? String(liveCount) : String(builtConnectors),
            sub:   liveCount > 0 ? '💾 from bpmn_element' : 'in SGH (origin)',
            color: liveCount > 0 ? 'var(--accent-teal)' : 'var(--accent-orange)' },
        ].map(k => (
          <div key={k.label} className="kpi-card" style={{ padding: '8px 10px' }}>
            <div className="kpi-label">{k.label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: k.color, lineHeight: 1 }}>{k.value}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* ── Latest Analysis Impact ── */}
      {newCommits.length > 0 && (
        <div style={{ background: 'rgba(0,212,170,0.06)', border: '1px solid rgba(0,212,170,0.25)', borderRadius: 6, padding: '8px 10px' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#00d4aa', marginBottom: 6 }}>
            ⚡ Latest Analysis Impact — {newCommits.length} journey{newCommits.length > 1 ? 's' : ''} confirmed this session
          </div>
          {newCommits.map(c => {
            const spIds = JOURNEY_SP_MAP[c.journeyId] ?? []
            const spNames = spIds.map(id => activeSubProcesses.find(s => s.id === id)?.name).filter(Boolean)
            return (
              <div key={c.committedAt + c.journeyId} style={{ marginBottom: 6 }}>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 3, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{c.journeyName}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 9 }}>·</span>
                  <span style={{ background: 'rgba(76,158,255,0.2)', color: '#4c9eff', borderRadius: 3, padding: '1px 5px', fontWeight: 700, fontSize: 9 }}>{c.market}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 9 }}>activates {spIds.length} sub-processes:</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                  {spNames.map(name => (
                    <span key={name} style={{ fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 3, background: 'rgba(0,212,170,0.12)', color: '#00d4aa', border: '1px solid rgba(0,212,170,0.3)' }}>{name}</span>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── Sub-process Reuse Table ── */}
      <div className="section-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="section-label" style={{ margin: 0 }}>Sub-Process Reuse Intelligence</div>
          <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
            Build once in SGH → called by N journeys across all markets
          </span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '4px 6px', fontSize: 9, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>Sub-Process</th>
                <th style={{ textAlign: 'center', padding: '4px 6px', fontSize: 9, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', width: 60 }}>Connector</th>
                <th style={{ textAlign: 'center', padding: '4px 6px', fontSize: 9, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', width: 60 }}>Scope</th>
                <th style={{ padding: '4px 6px', fontSize: 9, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>Journey Reuse (of 50)</th>
              </tr>
            </thead>
            <tbody>
              {activeSubProcesses.map(sp => (
                <tr key={sp.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                  <td style={{ padding: '5px 6px' }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{sp.name}</div>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 1, maxWidth: 260 }}>{sp.description}</div>
                  </td>
                  <td style={{ padding: '5px 6px', textAlign: 'center' }}>
                    {sp.connectorNeeded ? (
                      <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 3,
                        background: 'rgba(239,68,68,0.1)', color: 'var(--red)' }}>
                        API
                      </span>
                    ) : (
                      <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 3,
                        background: 'rgba(34,197,94,0.1)', color: 'var(--green)' }}>
                        Internal
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '5px 6px', textAlign: 'center' }}>
                    {sp.marketAgnostic ? (
                      <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 3,
                        background: 'rgba(0,212,170,0.1)', color: 'var(--accent-teal)', fontWeight: 700 }}>
                        Global
                      </span>
                    ) : (
                      <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 3,
                        background: 'rgba(249,115,22,0.1)', color: 'var(--accent-orange)', fontWeight: 700 }}>
                        Mkt-Specific
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '5px 6px' }}>
                    {(() => {
                      const db = dbUsage[sp.id]
                      const liveJourneyCount = db ? Math.max(db.process_count, sp.journeyCount) : sp.journeyCount
                      const isLive = !!db
                      const isFlash = flashSpIds.has(sp.id)
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <ReusabilityBar count={liveJourneyCount}
                            color={liveJourneyCount >= 8 ? 'var(--accent-teal)' : liveJourneyCount >= 5 ? 'var(--accent-blue)' : 'var(--text-secondary)'} />
                          {isFlash && (
                            <span className="ra-flash-badge" style={{ fontSize: 8, fontWeight: 800, padding: '1px 4px', borderRadius: 3,
                              background: 'rgba(0,212,170,0.2)', color: '#00d4aa',
                              border: '1px solid rgba(0,212,170,0.5)', whiteSpace: 'nowrap' }}>+1 ⚡</span>
                          )}
                          {isLive && (
                            <span title={`${db!.element_count} elements in DB`}
                              style={{ fontSize: 8, padding: '1px 4px', borderRadius: 3,
                                background: 'rgba(0,212,170,0.1)', color: '#00d4aa',
                                border: '1px solid rgba(0,212,170,0.25)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                              💾 {db!.avg_confidence}%
                            </span>
                          )}
                        </div>
                      )
                    })()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Connector × Market matrix ── */}
      <div className="section-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="section-label" style={{ margin: 0 }}>Connector & API Registry – Market Availability</div>
          <div style={{ display: 'flex', gap: 10 }}>
            {[['built','var(--accent-teal)','Built ✓'],['planned','var(--accent-orange)','Planned ○'],['not_needed','var(--text-muted)','N/A']].map(([k,c,l]) => (
              <span key={k} style={{ fontSize: 9, color: c as string }}>{l}</span>
            ))}
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 460 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '4px 6px', fontSize: 9, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', minWidth: 160 }}>Connector</th>
                <th style={{ textAlign: 'center', padding: '4px 4px', fontSize: 9, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', width: 50 }}>Scope</th>
                {MARKETS.map(m => (
                  <th key={m} className={glowMarkets.has(m) ? 'ra-glow-col' : undefined}
                    style={{ textAlign: 'center', padding: '4px 4px', fontSize: 10, borderBottom: '1px solid var(--border)', width: 46, fontWeight: 800,
                      color: glowMarkets.has(m) ? '#00d4aa' : 'var(--text-secondary)',
                      background: glowMarkets.has(m) ? 'rgba(0,212,170,0.07)' : undefined }}>
                    {m}{glowMarkets.has(m) ? ' ⚡' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeConnectors.map(c => (
                <tr key={c.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                  <td style={{ padding: '4px 6px' }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{c.name}</div>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{c.system}{c.subProcess ? ` · ${c.subProcess}` : ''}</div>
                  </td>
                  <td style={{ padding: '4px 4px', textAlign: 'center' }}>
                    <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 5px', borderRadius: 3,
                      background: c.scope === 'global' ? 'rgba(0,212,170,0.1)' : 'rgba(249,115,22,0.1)',
                      color: c.scope === 'global' ? 'var(--accent-teal)' : 'var(--accent-orange)' }}>
                      {c.scope === 'global' ? 'Global' : 'Mkt'}
                    </span>
                  </td>
                  {MARKETS.map(m => {
                    const st = c.markets[m] ?? 'not_needed'
                    const isHighlight = highlightConnectorKeys.has(`${c.id}:${m}`)
                    return (
                      <td key={m} style={{ padding: '4px 4px', textAlign: 'center', background: isHighlight ? 'rgba(0,212,170,0.08)' : undefined }}>
                        <span className={isHighlight ? 'ra-flash-badge' : undefined}
                          style={{ fontSize: 13, fontWeight: 800, color: isHighlight ? '#00d4aa' : statusColor[st],
                            display: 'inline-block', ...(isHighlight ? { border: '1px solid rgba(0,212,170,0.5)', borderRadius: 3, padding: '0 3px' } : {}) }}>
                          {statusLabel[st]}
                        </span>
                        {isHighlight && <div style={{ fontSize: 7, color: '#00d4aa', fontWeight: 700, lineHeight: 1.2 }}>needed</div>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: 8, fontSize: 9, color: 'var(--text-muted)' }}>
          Global connectors (teal) are built once and available to all markets immediately.&nbsp;
          Market-specific connectors (orange) require a local integration build per market backend (T24 · Finacle · Murex etc.)
        </div>
      </div>
    </div>
  )
}
