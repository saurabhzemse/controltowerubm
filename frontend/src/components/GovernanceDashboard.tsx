// GovernanceDashboard — Industrialisation & Scaling Governance
// Tabbed layout with persistent KPI strip:
//   Tab 1: Asset Inventory — SP catalogue, connector matrix, agents, reuse metrics
//   Tab 2: Market Scaling  — live per-market phase tracker + variation profiles
//   Tab 3: Process Analyser — cross-market step count + delta analysis

import { useEffect, useState } from 'react'
import MarketScalingPanel from './MarketScalingPanel'
import ProcessStepAnalyser from './ProcessStepAnalyser'
import type { CentralMetrics } from '../hooks/useMetrics'

const BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080'
const MARKETS = ['SGH','HK','MYH','UK','HASE','MX','FD']

// ── Types ─────────────────────────────────────────────────────────────────────

interface SubProcess {
  subprocess_id:    string
  subprocess_name:  string
  description:      string | null
  built_in_market:  string | null
  connector_needed: boolean
  market_agnostic:  boolean
  journey_count:    number
  build_effort_days: number | null
}

interface Connector {
  connector_id:   string
  connector_name: string
  system:         string | null
  scope:          string
  subprocess_id:  string | null
  markets:        Record<string, string>
}

interface PortfolioStats {
  totalJourneys:    number
  subProcessCount:  number
  connectorsBuilt:  number
}

type GovTab = 'assets' | 'scaling' | 'analyser'

// ── Agentic agents catalogue ──────────────────────────────────────────────────

const AGENTS = [
  {
    id: 'ARIA',    name: 'ARIA — Analysis & Readiness Intelligence Agent',
    role: 'Process Analyst',
    summary: 'Parses uploaded BPMN files and produces readiness scores, automation potential, FTE impact estimates, and sub-process match recommendations. Powers the Analysis Wizard.',
    capabilities: ['BPMN parse + element classification','Automation potential scoring','Sub-process catalogue matching','FTE saving simulation','Cycle time analysis'],
  },
  {
    id: 'FORGE',   name: 'FORGE — Future-State Orchestration & Generation Engine',
    role: 'To-Be Builder',
    summary: 'Generates to-be process designs from as-is inputs using reusable sub-processes and connectors. Produces sprint commitment recommendations accepted by delivery squads.',
    capabilities: ['To-be BPMN generation','Sub-process wiring','Sprint task decomposition','Build cost estimation','Replication pathway suggestion'],
  },
  {
    id: 'NEXUS',   name: 'NEXUS — Nexus Exchange & Unified Store',
    role: 'Data Ingestor',
    summary: 'Loads all BPMN uploads, normalises element data into the process master store, and maintains referential integrity between processes, sub-processes and connectors.',
    capabilities: ['BPMN batch ingest','Process versioning','Element normalisation','Journey-SP linkage','Audit trail write'],
  },
  {
    id: 'SUPERVISOR', name: 'SUPERVISOR — Cross-Agent Orchestration',
    role: 'Orchestrator',
    summary: 'Routes tasks between ARIA, FORGE and NEXUS, manages the sequential analysis pipeline, and surfaces blocker resolution recommendations for pod leads.',
    capabilities: ['Multi-agent pipeline routing','Pipeline error recovery','Dependency resolution','Progress broadcast','Human-in-loop escalation'],
  },
]

// ── Helpers ───────────────────────────────────────────────────────────────────

function flag(m: string): string {
  return ({ SGH:'🇸🇬', HK:'🇭🇰', MYH:'🇲🇾', UK:'🇬🇧', HASE:'🏦', MX:'🇲🇽', FD:'🌐' } as Record<string,string>)[m] ?? '🌐'
}

const STATUS_COLOR: Record<string, string> = {
  built:      'var(--accent-teal)',
  planned:    'var(--accent-orange)',
  not_needed: 'var(--border)',
}
const STATUS_LABEL: Record<string, string> = { built:'✓', planned:'○', not_needed:'—' }

// ── Tab config ────────────────────────────────────────────────────────────────

const GOV_TABS: { id: GovTab; label: string; icon: string }[] = [
  { id: 'assets',   label: 'Asset Inventory',    icon: '⊞' },
  { id: 'scaling',  label: 'Market Scaling',      icon: '🌏' },
  { id: 'analyser', label: 'Process Analyser',    icon: '⚙' },
]

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  metrics: CentralMetrics | null
  loading?: boolean
  filters: { journey: string; version: string }
  onFilterChange: (key: string, value: string) => void
}

// ══════════════════════════════════════════════════════════════════════════════
// ── ASSET INVENTORY TAB ──────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

function AssetInventoryTab({
  stats, subProcs, connectors, dailyRate,
}: {
  stats: PortfolioStats | null
  subProcs: SubProcess[]
  connectors: Connector[]
  dailyRate: number
}) {
  const [section, setSection] = useState<'sp' | 'connectors' | 'agents'>('sp')
  const [spSearch, setSpSearch] = useState('')
  const [connFilter, setConnFilter] = useState<'all'|'global'|'market_specific'>('all')

  const spCount   = stats?.subProcessCount ?? (subProcs.length || 15)
  const connBuilt = stats?.connectorsBuilt ?? 52
  const connTotal = connectors.length || 29
  const totalJourneys = stats?.totalJourneys ?? 50

  const totalSpJourneyLinks = subProcs.reduce((s, sp) => s + sp.journey_count, 0)
  const reuseApplied = subProcs.filter(sp => sp.journey_count > 1).reduce((s, sp) => s + (sp.journey_count - 1), 0)
  const agnostic = subProcs.filter(s => s.market_agnostic).length
  const specific = subProcs.length - agnostic

  // ── Reuse ROI calculations ──────────────────────────────────────────────
  const totalBuildDays = subProcs.reduce((s, sp) => s + Number(sp.build_effort_days ?? 0), 0)
  const totalBuildCost = totalBuildDays * dailyRate
  const effortSavedDays = subProcs
    .filter(sp => sp.journey_count > 1 && sp.build_effort_days)
    .reduce((s, sp) => s + (sp.journey_count - 1) * Number(sp.build_effort_days ?? 0), 0)
  const costSaved = effortSavedDays * dailyRate
  const roiMultiplier = totalBuildCost > 0 ? costSaved / totalBuildCost : 0

  const filteredSp   = subProcs.filter(sp =>
    !spSearch || sp.subprocess_name.toLowerCase().includes(spSearch.toLowerCase())
  )
  const filteredConn = connectors.filter(c => connFilter === 'all' || c.scope === connFilter)

  const sections: { id: typeof section; label: string; icon: string; count: number | string }[] = [
    { id: 'sp',         label: 'Sub-Processes',  icon: '⊞', count: spCount },
    { id: 'connectors', label: 'Connectors',     icon: '⟳', count: `${connBuilt}/${connTotal}` },
    { id: 'agents',     label: 'Agentic Agents', icon: '🤖', count: AGENTS.length },
  ]

  return (
    <>
      {/* ── Reuse summary strip ──────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:8, marginBottom:12 }}>
        {[
          { label: 'Sub-Processes Built',    value: spCount,              color: 'var(--accent-blue)',   sub: `avg ${totalJourneys > 0 ? (totalSpJourneyLinks / totalJourneys).toFixed(1) : '—'} per journey` },
          { label: 'Connector-Market Pairs', value: connBuilt,            color: 'var(--accent-teal)',   sub: `${connTotal} unique connectors` },
          { label: 'Reuse Events Applied',   value: totalSpJourneyLinks || '—', color: 'var(--green)',   sub: `${reuseApplied} custom builds saved` },
          { label: 'Market-Agnostic SPs',    value: `${agnostic}/${subProcs.length || spCount}`, color: 'var(--accent-purple)', sub: 'deploy once globally' },
        ].map(kpi => (
          <div key={kpi.label} style={{ padding:'10px 12px', borderRadius:6, background:'var(--bg-card)', border:'1px solid var(--border)', textAlign:'center' }}>
            <div style={{ fontSize:22, fontWeight:800, color:kpi.color, lineHeight:1 }}>{kpi.value}</div>
            <div style={{ fontSize:9, color:'var(--text-muted)', marginTop:4, textTransform:'uppercase', letterSpacing:'0.06em' }}>{kpi.label}</div>
            <div style={{ fontSize:8, color:'var(--text-muted)', opacity:0.7, marginTop:2 }}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* ── Reuse ROI Summary ────────────────────────────────────────── */}
      {totalBuildDays > 0 && (
        <div style={{ background:'linear-gradient(135deg, rgba(0,212,170,0.06), rgba(0,150,255,0.06))', border:'1px solid var(--border)', borderRadius:8, padding:'14px 16px', marginBottom:12 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:10 }}>
            <span style={{ fontSize:14 }}>💰</span>
            <span style={{ fontSize:12, fontWeight:700, color:'var(--text-primary)' }}>Reuse ROI Summary</span>
            <span style={{ fontSize:9, color:'var(--text-muted)', marginLeft:'auto' }}>@ £{dailyRate.toLocaleString()}/day blended rate</span>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:8, marginBottom:12 }}>
            {[
              { label: 'Build Investment', value: `${totalBuildDays}d`, sub: `£${(totalBuildCost/1000).toFixed(0)}k`, color: 'var(--accent-blue)' },
              { label: 'IT Effort Saved',  value: `${effortSavedDays}d`, sub: `${reuseApplied} reuse events`, color: 'var(--accent-teal)' },
              { label: 'Cost Avoided',     value: `£${(costSaved/1000).toFixed(0)}k`, sub: `vs building each from scratch`, color: 'var(--green)' },
              { label: 'ROI Multiplier',   value: `${roiMultiplier.toFixed(1)}×`, sub: 'return on build investment', color: 'var(--accent-purple)' },
            ].map(kpi => (
              <div key={kpi.label} style={{ padding:'8px 10px', borderRadius:6, background:'var(--bg-card)', textAlign:'center' }}>
                <div style={{ fontSize:20, fontWeight:800, color:kpi.color, lineHeight:1 }}>{kpi.value}</div>
                <div style={{ fontSize:9, color:'var(--text-muted)', marginTop:3, textTransform:'uppercase', letterSpacing:'0.06em' }}>{kpi.label}</div>
                <div style={{ fontSize:8, color:'var(--text-muted)', opacity:0.7, marginTop:2 }}>{kpi.sub}</div>
              </div>
            ))}
          </div>
          {/* Per-SP breakdown bar chart */}
          <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
            <div style={{ fontSize:9, fontWeight:600, color:'var(--text-secondary)', marginBottom:2 }}>Top Savings by Sub-Process</div>
            {subProcs
              .filter(sp => sp.journey_count > 1 && sp.build_effort_days)
              .sort((a, b) => ((b.journey_count - 1) * Number(b.build_effort_days ?? 0)) - ((a.journey_count - 1) * Number(a.build_effort_days ?? 0)))
              .slice(0, 8)
              .map(sp => {
                const saved = (sp.journey_count - 1) * Number(sp.build_effort_days ?? 0)
                const pct = effortSavedDays > 0 ? (saved / effortSavedDays) * 100 : 0
                return (
                  <div key={sp.subprocess_id} style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <span style={{ fontSize:9, fontWeight:600, color:'var(--accent-blue)', width:38, flexShrink:0 }}>{sp.subprocess_id}</span>
                    <span style={{ fontSize:9, color:'var(--text-secondary)', width:140, flexShrink:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{sp.subprocess_name}</span>
                    <div style={{ flex:1, height:12, background:'var(--bg-panel)', borderRadius:3, overflow:'hidden' }}>
                      <div style={{ width:`${pct}%`, height:'100%', background:'var(--accent-teal)', borderRadius:3, transition:'width 0.3s' }} />
                    </div>
                    <span style={{ fontSize:9, fontWeight:700, color:'var(--text-primary)', width:30, textAlign:'right', flexShrink:0 }}>{saved}d</span>
                    <span style={{ fontSize:9, color:'var(--text-muted)', width:42, textAlign:'right', flexShrink:0 }}>£{((saved * dailyRate) / 1000).toFixed(0)}k</span>
                  </div>
                )
              })
            }
          </div>
        </div>
      )}

      {/* ── Section switcher ─────────────────────────────────────────── */}
      <div style={{ display:'flex', gap:6, marginBottom:12 }}>
        {sections.map(s => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            style={{
              flex: 1, display:'flex', alignItems:'center', justifyContent:'center', gap:6,
              padding:'8px 10px', fontSize:11, fontWeight: section === s.id ? 700 : 500,
              border: `1px solid ${section === s.id ? 'var(--accent-teal)' : 'var(--border)'}`,
              background: section === s.id ? 'rgba(0,212,170,0.08)' : 'var(--bg-card)',
              color: section === s.id ? 'var(--accent-teal)' : 'var(--text-secondary)',
              borderRadius:6, cursor:'pointer', transition:'all 0.15s',
            }}
          >
            <span style={{ fontSize:14 }}>{s.icon}</span>
            {s.label}
            <span style={{ fontSize:10, fontWeight:800, opacity:0.8 }}>{s.count}</span>
          </button>
        ))}
      </div>

      {/* ── Sub-Process Catalogue ─────────────────────────────────────── */}
      {section === 'sp' && (
        <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:8, padding:'14px 16px' }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
            <span style={{ fontSize:12, fontWeight:700, color:'var(--text-primary)' }}>⊞ Sub-Process Catalogue ({subProcs.length})</span>
            <input
              placeholder="Search…"
              value={spSearch}
              onChange={e => setSpSearch(e.target.value)}
              style={{ fontSize:10, padding:'4px 8px', background:'var(--bg-panel)', color:'var(--text-primary)', border:'1px solid var(--border)', borderRadius:4, width:160 }}
            />
          </div>
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr>
                  {['ID','Name','Description','Journeys','Build (days)','Saved','Connector?','Agnostic?','Origin'].map(h => (
                    <th key={h} style={{ textAlign: ['Journeys','Build (days)','Saved','Connector?','Agnostic?','Origin'].includes(h) ? 'center' : 'left', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 8px 3px 0', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredSp.map(sp => {
                  const saved = sp.journey_count > 1 && sp.build_effort_days ? (sp.journey_count - 1) * Number(sp.build_effort_days) : 0
                  return (
                  <tr key={sp.subprocess_id} style={{ borderBottom:'1px solid var(--border-light)' }}>
                    <td style={{ padding:'5px 8px 5px 0', fontSize:10, color:'var(--accent-blue)', fontWeight:700, whiteSpace:'nowrap' }}>{sp.subprocess_id}</td>
                    <td style={{ padding:'5px 8px', fontSize:11, fontWeight:600, color:'var(--text-primary)', whiteSpace:'nowrap' }}>{sp.subprocess_name}</td>
                    <td style={{ padding:'5px 8px', fontSize:10, color:'var(--text-secondary)', lineHeight:1.4, maxWidth:280 }}>{sp.description ?? '—'}</td>
                    <td style={{ padding:'5px 8px', textAlign:'center' }}>
                      <span style={{ fontSize:13, fontWeight:800, color: sp.journey_count >= 8 ? 'var(--accent-teal)' : sp.journey_count >= 4 ? 'var(--accent-orange)' : 'var(--text-primary)' }}>
                        {sp.journey_count}
                      </span>
                    </td>
                    <td style={{ padding:'5px 8px', textAlign:'center', fontSize:10, fontWeight:600, color:'var(--text-secondary)' }}>
                      {sp.build_effort_days ?? '—'}
                    </td>
                    <td style={{ padding:'5px 8px', textAlign:'center', fontSize:10, fontWeight:700, color: saved > 0 ? 'var(--green)' : 'var(--text-muted)' }}>
                      {saved > 0 ? `${saved}d · £${((saved * dailyRate) / 1000).toFixed(0)}k` : '—'}
                    </td>
                    <td style={{ padding:'5px 8px', textAlign:'center', fontSize:10 }}>
                      {sp.connector_needed
                        ? <span style={{ color:'var(--accent-orange)', fontWeight:700 }}>● needed</span>
                        : <span style={{ color:'var(--text-muted)' }}>—</span>}
                    </td>
                    <td style={{ padding:'5px 8px', textAlign:'center', fontSize:10 }}>
                      {sp.market_agnostic
                        ? <span style={{ color:'var(--accent-teal)', fontWeight:700 }}>✓ global</span>
                        : <span style={{ color:'var(--accent-orange)' }}>market</span>}
                    </td>
                    <td style={{ padding:'5px 8px', textAlign:'center', fontSize:10, color:'var(--text-muted)', whiteSpace:'nowrap' }}>
                      {sp.built_in_market ? `${flag(sp.built_in_market)} ${sp.built_in_market}` : '—'}
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop:8, fontSize:9, color:'var(--text-muted)' }}>
            {reuseApplied} saved custom builds · {agnostic} market-agnostic SPs deploy the same connector globally
          </div>
        </div>
      )}

      {/* ── Connector Catalogue ───────────────────────────────────────── */}
      {section === 'connectors' && (
        <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:8, padding:'14px 16px' }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10, flexWrap:'wrap' }}>
            <span style={{ fontSize:12, fontWeight:700, color:'var(--text-primary)' }}>⟳ Connector Catalogue ({connectors.length})</span>
            {(['all','global','market_specific'] as const).map(f => (
              <button key={f}
                onClick={() => setConnFilter(f)}
                style={{ fontSize:9, padding:'3px 8px', borderRadius:3, border:`1px solid ${connFilter===f ? 'var(--accent-teal)' : 'var(--border)'}`,
                  background: connFilter===f ? 'rgba(0,212,170,0.1)' : 'transparent',
                  color: connFilter===f ? 'var(--accent-teal)' : 'var(--text-muted)', cursor:'pointer' }}>
                {f === 'all' ? 'All' : f === 'global' ? 'Global' : 'Market-specific'}
              </button>
            ))}
            <span style={{ fontSize:9, color:'var(--text-muted)', marginLeft:'auto' }}>
              <span style={{ color:'var(--accent-teal)' }}>✓ built</span>
              &nbsp;·&nbsp;<span style={{ color:'var(--accent-orange)' }}>○ planned</span>
              &nbsp;·&nbsp;<span style={{ color:'var(--text-muted)' }}>— not needed</span>
            </span>
          </div>
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign:'left', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 8px 3px 0', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>ID</th>
                  <th style={{ textAlign:'left', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 8px', borderBottom:'1px solid var(--border)', minWidth:160 }}>Connector</th>
                  <th style={{ textAlign:'left', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 8px', borderBottom:'1px solid var(--border)' }}>System</th>
                  <th style={{ textAlign:'center', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 8px', borderBottom:'1px solid var(--border)' }}>Scope</th>
                  {MARKETS.map(m => (
                    <th key={m} style={{ textAlign:'center', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'3px 8px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>
                      {flag(m)} {m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredConn.map(c => (
                  <tr key={c.connector_id} style={{ borderBottom:'1px solid var(--border-light)' }}>
                    <td style={{ padding:'5px 8px 5px 0', fontSize:10, color:'var(--accent-teal)', fontWeight:700, whiteSpace:'nowrap' }}>{c.connector_id}</td>
                    <td style={{ padding:'5px 8px', fontSize:11, fontWeight:600, color:'var(--text-primary)', whiteSpace:'nowrap' }}>{c.connector_name}</td>
                    <td style={{ padding:'5px 8px', fontSize:10, color:'var(--text-secondary)', whiteSpace:'nowrap' }}>{c.system ?? '—'}</td>
                    <td style={{ padding:'5px 8px', textAlign:'center' }}>
                      <span style={{ fontSize:9, padding:'2px 6px', borderRadius:3,
                        background: c.scope === 'global' ? 'rgba(0,212,170,0.12)' : 'rgba(249,115,22,0.12)',
                        color: c.scope === 'global' ? 'var(--accent-teal)' : 'var(--accent-orange)', fontWeight:700 }}>
                        {c.scope === 'global' ? 'global' : 'market'}
                      </span>
                    </td>
                    {MARKETS.map(m => {
                      const st = c.markets[m]
                      return (
                        <td key={m} style={{ textAlign:'center', padding:'5px 8px', fontSize:13,
                          color: st ? STATUS_COLOR[st] ?? 'var(--text-muted)' : 'var(--text-muted)' }}>
                          {st ? STATUS_LABEL[st] ?? '—' : '—'}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop:8, fontSize:9, color:'var(--text-muted)' }}>
            {connBuilt} market-connector pairs built · {connectors.filter(c => c.scope === 'global').length} global connectors deploy once across all markets
          </div>

          {/* ── Scale progress bars ─────────────────────────────────────── */}
          <div style={{ marginTop:12, borderTop:'1px solid var(--border)', paddingTop:10, display:'flex', flexDirection:'column', gap:8 }}>
            <div>
              <div style={{ display:'flex', justifyContent:'space-between', marginBottom:3 }}>
                <span style={{ fontSize:10, color:'var(--text-secondary)' }}>Scale potential (all markets)</span>
                <span style={{ fontSize:11, fontWeight:700, color:'var(--accent-orange)' }}>{spCount} SPs × 7 = {spCount * 7} deployments</span>
              </div>
              <div style={{ display:'flex', height:8, borderRadius:3, overflow:'hidden', gap:1 }}>
                <div style={{ flex: connBuilt, background:'var(--accent-teal)', borderRadius:2 }} title={`Built: ${connBuilt}`} />
                <div style={{ flex: Math.max(0, spCount * 7 - connBuilt), background:'var(--accent-orange)', opacity:0.4, borderRadius:2 }} title="Remaining" />
              </div>
              <div style={{ display:'flex', gap:10, marginTop:2 }}>
                <span style={{ fontSize:8, color:'var(--text-muted)' }}>Built: <strong style={{ color:'var(--accent-teal)' }}>{connBuilt}</strong></span>
                <span style={{ fontSize:8, color:'var(--text-muted)' }}>Remaining: <strong style={{ color:'var(--accent-orange)' }}>{Math.max(0, spCount * 7 - connBuilt)}</strong></span>
              </div>
            </div>
            <div>
              <div style={{ display:'flex', justifyContent:'space-between', marginBottom:3 }}>
                <span style={{ fontSize:10, color:'var(--text-secondary)' }}>Market-agnostic sub-processes</span>
                <span style={{ fontSize:11, fontWeight:700, color:'var(--accent-blue)' }}>{agnostic} / {subProcs.length || spCount}</span>
              </div>
              <div style={{ display:'flex', height:8, borderRadius:3, overflow:'hidden', gap:1 }}>
                <div style={{ flex:agnostic, background:'var(--accent-blue)', opacity:0.85, borderRadius:2 }} />
                <div style={{ flex:specific, background:'var(--accent-orange)', opacity:0.4, borderRadius:2 }} />
              </div>
              <div style={{ display:'flex', gap:10, marginTop:2 }}>
                <span style={{ fontSize:8, color:'var(--text-muted)' }}><span style={{ color:'var(--accent-blue)' }}>■</span> Global {agnostic}</span>
                <span style={{ fontSize:8, color:'var(--text-muted)' }}><span style={{ color:'var(--accent-orange)' }}>■</span> Market-specific {specific}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Agentic Agents ────────────────────────────────────────────── */}
      {section === 'agents' && (
        <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:8, padding:'14px 16px' }}>
          <div style={{ fontSize:12, fontWeight:700, color:'var(--text-primary)', marginBottom:12 }}>🤖 Agentic Agent Catalogue</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(260px, 1fr))', gap:10 }}>
            {AGENTS.map(a => (
              <div key={a.id} style={{ padding:'10px 12px', border:'1px solid var(--border)', borderRadius:6, background:'var(--bg-panel)' }}>
                <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
                  <span style={{ fontSize:10, padding:'2px 7px', borderRadius:3, background:'rgba(0,212,170,0.12)', color:'var(--accent-teal)', fontWeight:700 }}>{a.id}</span>
                  <span style={{ fontSize:9, color:'var(--text-muted)' }}>{a.role}</span>
                  <span style={{ marginLeft:'auto', fontSize:8, padding:'1px 6px', borderRadius:10, background:'rgba(34,197,94,0.12)', color:'var(--green)', fontWeight:700 }}>● ACTIVE</span>
                </div>
                <div style={{ fontSize:11, fontWeight:700, color:'var(--text-primary)', marginBottom:4, lineHeight:1.3 }}>{a.name}</div>
                <div style={{ fontSize:10, color:'var(--text-secondary)', marginBottom:8, lineHeight:1.5 }}>{a.summary}</div>
                <div style={{ display:'flex', flexWrap:'wrap', gap:4 }}>
                  {a.capabilities.map(cap => (
                    <span key={cap} style={{ fontSize:8, padding:'2px 6px', borderRadius:3, background:'var(--bg-card)', border:'1px solid var(--border)', color:'var(--text-muted)' }}>
                      {cap}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}


// ══════════════════════════════════════════════════════════════════════════════
// ── MAIN COMPONENT ───────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

export default function GovernanceDashboard({ filters, onFilterChange }: Props) {
  const [stats,      setStats]      = useState<PortfolioStats | null>(null)
  const [subProcs,   setSubProcs]   = useState<SubProcess[]>([])
  const [connectors, setConnectors] = useState<Connector[]>([])
  const [dailyRate,  setDailyRate]  = useState<number>(1200)
  const [activeTab,  setActiveTab]  = useState<GovTab>('assets')

  useEffect(() => {
    Promise.all([
      fetch(`${BASE}/api/portfolio/stats`).then(r => r.json()),
      fetch(`${BASE}/api/portfolio/subprocesses`).then(r => r.json()),
      fetch(`${BASE}/api/portfolio/connectors`).then(r => r.json()),
      fetch(`${BASE}/api/config/blended_daily_rate`).then(r => r.ok ? r.json() : null),
    ]).then(([s, sp, co, cfg]: [PortfolioStats, SubProcess[], Connector[], { config_value: string } | null]) => {
      setStats(s)
      setSubProcs(sp)
      setConnectors(co)
      if (cfg?.config_value) setDailyRate(Number(cfg.config_value))
    }).catch(console.error)
  }, [])

  const spCount      = stats?.subProcessCount ?? (subProcs.length || 15)
  const connBuilt    = stats?.connectorsBuilt ?? 52
  const totalSpLinks = subProcs.reduce((s, sp) => s + sp.journey_count, 0)

  return (
    <div className="panel">
      {/* ── Panel header ─────────────────────────────────────────────────── */}
      <div className="panel-header">
        <div className="panel-logo" />
        <div>
          <div className="panel-title">Industrialisation &amp; Scaling Governance</div>
          <div className="panel-subtitle">
            {spCount} sub-processes · {connBuilt} connector-markets built · {totalSpLinks || '—'} reuse events
          </div>
        </div>
        <div className="panel-filters">
          <select value={filters.journey} onChange={e => onFilterChange('journey', e.target.value)}>
            <option value="">All Journeys</option>
            <option>Customer Maintenance</option>
            <option>Account Operations</option>
          </select>
        </div>
      </div>

      {/* ── Tab bar ──────────────────────────────────────────────────────── */}
      <div style={{ display:'flex', gap:2, padding:'0 16px', borderBottom:'1px solid var(--border)', background:'var(--bg-card)' }}>
        {GOV_TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              display:'flex', alignItems:'center', gap:5,
              padding:'10px 16px', fontSize:11, fontWeight: activeTab === t.id ? 700 : 500,
              color: activeTab === t.id ? 'var(--accent-teal)' : 'var(--text-muted)',
              background:'transparent', border:'none', borderBottom: activeTab === t.id ? '2px solid var(--accent-teal)' : '2px solid transparent',
              cursor:'pointer', transition:'all 0.15s', marginBottom:-1,
            }}
          >
            <span style={{ fontSize:13 }}>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      <div className="panel-body">
        {activeTab === 'assets' && (
          <AssetInventoryTab stats={stats} subProcs={subProcs} connectors={connectors} dailyRate={dailyRate} />
        )}

        {activeTab === 'scaling' && (
          <MarketScalingPanel />
        )}

        {activeTab === 'analyser' && (
          <ProcessStepAnalyser />
        )}
      </div>
    </div>
  )
}
