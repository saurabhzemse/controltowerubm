// Portfolio & Roadmap Dashboard
// Full-width panel — three sub-views via tab bar:
//   1. Journey Matrix  — 50 journeys × 7 markets phase grid
//   2. Reuse Intelligence — sub-process + connector registry
//   3. Sprint Roadmap  — forward-looking delivery + FTE projection

import { useState, useEffect } from 'react'
import JourneyMatrix from './JourneyMatrix'
import ReusableAssets from './ReusableAssets'
import SprintRoadmap  from './SprintRoadmap'
import JourneyDetailModal from './bpmn/JourneyDetailModal'
import BpmnToolkit from './bpmn/BpmnToolkit'
import { useTrack } from '../hooks/useAnalytics'

type SubView = 'matrix' | 'reuse' | 'roadmap' | 'import'

interface PortfolioStats {
  totalJourneys:    number
  marketsActive:    number
  fteTarget:        number
  journeysInFlight: number
  subProcessCount:  number
  connectorsBuilt:  number
}

const SUB_TABS: { id: SubView; label: string; badge?: string }[] = [
  { id: 'matrix',  label: 'Journey × Market Matrix',  badge: 'Journey phases' },
  { id: 'reuse',   label: 'Reuse Intelligence',        badge: 'Sub-processes' },
  { id: 'roadmap', label: 'Sprint Roadmap & FTE',      badge: 'Feb → Sep 2026' },
  { id: 'import',  label: 'Import & Analyse',          badge: 'BPMN files' },
]

// Static fallback stats (shown while fetching or if API is unavailable)
const FALLBACK_STATS: PortfolioStats = {
  totalJourneys:    50,
  marketsActive:    7,
  fteTarget:        1400,
  journeysInFlight: 18,
  subProcessCount:  15,
  connectorsBuilt:  5,
}

function buildStats(s: PortfolioStats): { label: string; value: string; color: string }[] {
  return [
    { label: 'Total Journeys',      value: String(s.totalJourneys),            color: 'var(--text-primary)' },
    { label: 'Markets Active',      value: String(s.marketsActive),            color: 'var(--accent-teal)' },
    { label: 'FTE Target',          value: s.fteTarget.toLocaleString(),       color: 'var(--accent-orange)' },
    { label: 'Journeys In-Flight',  value: String(s.journeysInFlight),         color: 'var(--accent-blue)' },
    { label: 'Sub-Processes',       value: String(s.subProcessCount),          color: 'var(--accent-purple)' },
    { label: 'Connectors Built',    value: String(s.connectorsBuilt),          color: 'var(--green)' },
  ]
}

function hashSub(): SubView {
  const seg = window.location.hash.replace('#','').split('/')[1] as SubView
  return (['matrix','reuse','roadmap','import'] as SubView[]).includes(seg) ? seg : 'matrix'
}

function hashFilter(): string | null {
  const parts = window.location.hash.replace('#','').split('/')
  const sub = parts[1]
  const filter = parts[2]
  if (sub === 'matrix' && filter && ['live','markets','build','analysis'].includes(filter)) return filter
  return null
}

export default function PortfolioDashboard() {
  const [subView, setSubView] = useState<SubView>(hashSub)
  const [selectedJourneyId, setSelectedJourneyId] = useState<string | null>(null)
  const [dbStats, setDbStats] = useState<PortfolioStats | null>(null)
  const [matrixPhaseFilter, setMatrixPhaseFilter] = useState<string | null>(hashFilter)
  const { track } = useTrack()

  useEffect(() => {
    const base = (import.meta?.env?.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8080'
    fetch(`${base}/api/portfolio/stats`)
      .then(r => r.json())
      .then((data: PortfolioStats) => { if (data?.totalJourneys) setDbStats(data) })
      .catch(() => {})
  }, [])

  const STATS = buildStats(dbStats ?? FALLBACK_STATS)

  function switchTab(id: SubView) {
    setSubView(id)
    setMatrixPhaseFilter(null)  // clear filter when user manually switches tab
    const view = window.location.hash.replace('#','').split('/')[0] || 'portfolio'
    window.location.hash = `${view}/${id}`
    track('tab_switch', `tab/${id}`)
  }

  function openJourney(id: string) {
    setSelectedJourneyId(id)
    track('feature_click', 'feature/journey_modal', { journeyId: id })
  }

  return (
    <div className="panel" style={{ gridColumn: '1 / -1' }}>
      {/* Panel header */}
      <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="panel-logo" style={{ background: 'var(--accent-purple)' }} />
        <div>
          <div className="panel-title">Zero-Ops Portfolio & Roadmap</div>
          <div className="panel-subtitle">{dbStats ? `${dbStats.totalJourneys} Journeys · ${dbStats.marketsActive} Markets Active · ${dbStats.fteTarget.toLocaleString()} FTE Target · Sep 2026` : '50 Journeys · 7 Markets · 1,400 FTE Target · Sep 2026'}</div>
        </div>
        {/* Header KPI chips */}
        <div style={{ display: 'flex', gap: 10, marginLeft: 'auto', flexWrap: 'wrap', alignItems: 'center' }}>
          {STATS.map(s => (
            <div key={s.label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
              <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Sub-view tab bar */}
      <div className="tab-bar">
        {SUB_TABS.map(t => (
          <button
            key={t.id}
            className={`tab-btn${subView === t.id ? ' active' : ''}`}
            onClick={() => switchTab(t.id)}
          >
            {t.label}
            {t.badge && (
              <span style={{
                marginLeft: 6,
                fontSize: 9,
                padding: '1px 5px',
                borderRadius: 8,
                background: subView === t.id ? 'rgba(0,212,170,0.15)' : 'var(--bg-input)',
                color: subView === t.id ? 'var(--accent-teal)' : 'var(--text-muted)',
                fontWeight: 600,
              }}>
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Panel body */}
      <div className="panel-body" style={{ padding: 10, overflow: 'auto' }}>
        {subView === 'matrix'  && <JourneyMatrix onJourneyClick={openJourney} initialPhaseFilter={matrixPhaseFilter} />}
        {subView === 'reuse'   && <ReusableAssets />}
        {subView === 'roadmap' && <SprintRoadmap />}
        {subView === 'import'  && <BpmnToolkit initialTool={(window.location.hash.replace('#','').split('/')[2] as import('./bpmn/BpmnToolkit').ToolId) || undefined} />}
      </div>

      {/* Journey BPMN drill-down modal */}
      {selectedJourneyId && (
        <JourneyDetailModal
          journeyId={selectedJourneyId}
          onClose={() => setSelectedJourneyId(null)}
        />
      )}
    </div>
  )
}
