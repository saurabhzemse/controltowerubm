import { useState } from 'react'
import './App.css'
import ExecDashboard from './components/ExecDashboard'
import HelpPanel from './components/HelpPanel'
import GovernanceDashboard from './components/GovernanceDashboard'
import PortfolioDashboard from './components/PortfolioDashboard'
import AnalyticsDashboard from './components/AnalyticsDashboard'
import PersonaDashboard from './components/PersonaDashboard'
import WhatIfCanvas from './components/WhatIfCanvas'
import { PersonaProvider, PersonaSelector, usePersona } from './components/PersonaContext'
import { useExecMetrics, useCentralMetrics, usePortfolioStats } from './hooks/useMetrics'
import { useAnalytics } from './hooks/useAnalytics'
import { useTheme } from './hooks/useTheme'

type View = 'both' | 'exec' | 'governance' | 'portfolio' | 'analytics' | 'persona' | 'whatif'

const VIEW_LABELS: Record<View, string> = {
  both:       'Exec + Governance',
  exec:       'Exec View',
  governance: 'Governance',
  portfolio:  'Portfolio & Roadmap',
  analytics:  'Analytics',
  persona:    'My Workspace',
  whatif:     'What-If Canvas',
}

const VIEW_ACCENT: Record<View, string> = {
  both:       'var(--accent-teal)',
  exec:       'var(--accent-teal)',
  governance: 'var(--accent-teal)',
  portfolio:  'var(--accent-purple)',
  analytics:  '#f97316',
  persona:    '#4c9eff',
  whatif:     '#9a6fff',
}

function hashView(): View {
  const seg = window.location.hash.replace('#','').split('/')[0] as View
  return (['both','exec','governance','portfolio','analytics','persona','whatif'] as View[]).includes(seg) ? seg : 'both'
}

export default function App() {
  return (
    <PersonaProvider>
      <AppInner />
    </PersonaProvider>
  )
}

function AppInner() {
  const [view, setView] = useState<View>(hashView)
  const { track } = useAnalytics()
  const { theme, toggleTheme } = useTheme()
  const { config: personaConfig } = usePersona()

  function switchView(v: View) {
    setView(v)
    const rest = window.location.hash.replace('#','').split('/').slice(1).join('/')
    window.location.hash = rest ? `${v}/${rest}` : v
    track('view_switch', `view/${v}`)
  }

  function handleExecNavigate(targetView: string, filter?: string) {
    const v = targetView as View
    setView(v)
    // filter can be "live", "markets" (→ matrix sub-tab) or a sub-tab id like "reuse", "roadmap"
    const subTab = filter && ['reuse', 'roadmap', 'import'].includes(filter) ? filter : 'matrix'
    const matrixFilter = subTab === 'matrix' && filter ? `/${filter}` : ''
    window.location.hash = `${v}/${subTab}${matrixFilter}`
    track('kpi_navigate', `kpi/${filter ?? targetView}`)
  }

  const [helpOpen, setHelpOpen] = useState(false)

  const [execFilters, setExecFilters] = useState({
    year: '2026', cluster: 'Cluster', market: '', month: '2026-03'
  })
  const [govFilters, setGovFilters] = useState({
    journey: 'Customer Maintenance', version: 'Version: All'
  })

  // Attempt live data — gracefully falls back to mock data in components
  const { data: execData, loading: execLoading } = useExecMetrics()
  const { data: centralData, loading: centralLoading } = useCentralMetrics()
  const { data: portfolioStats } = usePortfolioStats()

  function handleExecFilter(key: string, value: string) {
    setExecFilters(f => ({ ...f, [key]: value }))
  }
  function handleGovFilter(key: string, value: string) {
    setGovFilters(f => ({ ...f, [key]: value }))
  }

  const isPortfolio  = view === 'portfolio'
  const isAnalytics  = view === 'analytics'
  const isPersona    = view === 'persona'
  const isWhatIf     = view === 'whatif'
  const isSinglePanel = isPortfolio || isAnalytics || isPersona || isWhatIf

  return (
    <div className="app-shell">
      {/* Top nav */}
      <div className="top-bar">
        {/* HSBC Logo mark */}
        <svg viewBox="0 0 32 32" width="28" height="28" style={{ flexShrink: 0 }} aria-label="HSBC">
          <polygon points="0,0 32,0 16,16"  fill="#DB0011" />
          <polygon points="32,0 32,32 16,16" fill="#ffffff" opacity="0.9" />
          <polygon points="32,32 0,32 16,16" fill="#DB0011" />
          <polygon points="0,32 0,0 16,16"   fill="#ffffff" opacity="0.9" />
          {/* Thin white dividers */}
          <line x1="0" y1="0"  x2="16" y2="16" stroke="#DB0011" strokeWidth="0.5"/>
          <line x1="32" y1="0" x2="16" y2="16" stroke="#DB0011" strokeWidth="0.5"/>
          <line x1="32" y1="32" x2="16" y2="16" stroke="#DB0011" strokeWidth="0.5"/>
          <line x1="0"  y1="32" x2="16" y2="16" stroke="#DB0011" strokeWidth="0.5"/>
        </svg>

        {/* Brand block */}
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15, marginLeft: 4 }}>
          <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase',
            color: '#DB0011', fontFamily: 'Inter,sans-serif' }}>
            HSBC · JOC Suite
          </span>
          <span className="top-bar-title" style={{ margin: 0, fontSize: 11 }}>
            JOC Zero-Ops Control Tower
          </span>
        </div>

        {/* Live status indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'var(--text-muted)', marginLeft: 12 }}>
          <span className="dot dot-orange" style={{ animation: 'pulse 2s infinite' }} />
          <span>
            {portfolioStats ? portfolioStats.totalJourneys : 50} journeys
            {' · '}
            {portfolioStats ? portfolioStats.marketsActive : 7} markets
            {' · '}
            <strong style={{ color: 'var(--accent-teal)' }}>
              {portfolioStats ? portfolioStats.totalRealisedFte.toFixed(1) : '38.2'}
            </strong>
            {' / '}
            {portfolioStats ? portfolioStats.fteTarget.toLocaleString() : '1,400'} FTE
          </span>
        </div>

        <div className="top-bar-filters" style={{ gap: 4, marginLeft: 'auto' }}>
          {/* Theme toggle */}
          <button
            className={`theme-toggle${theme === 'light' ? ' light-active' : ''}`}
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label="Toggle theme"
          >
            <span className="toggle-icon">{theme === 'dark' ? '☀' : '☾'}</span>
            <div className="toggle-track">
              <div className="toggle-thumb" />
            </div>
            <span style={{ fontSize: 11 }}>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>

          {(['both', 'exec', 'governance', 'portfolio', 'analytics', 'persona', 'whatif'] as View[]).map(v => {
            const accent = VIEW_ACCENT[v]
            const active = view === v
            const accessible = personaConfig.views.includes(v)
            if (!accessible) return null
            return (
              <button
                key={v}
                onClick={() => switchView(v)}
                style={{
                  borderColor: active ? accent : '',
                  color:       active ? accent : '',
                  fontWeight:  active ? 700 : undefined,
                  background:  active ? `${accent}14` : undefined,
                  position:    'relative' as const,
                }}
              >
                {v === 'analytics' && (
                  <span style={{ position: 'absolute', top: -3, right: -3, width: 7, height: 7,
                    borderRadius: '50%', background: '#f97316', border: '1px solid #090912' }} />
                )}
                {v === 'whatif' && (
                  <span style={{ position: 'absolute', top: -3, right: -3, width: 7, height: 7,
                    borderRadius: '50%', background: '#9a6fff', border: '1px solid #090912' }} />
                )}
                {VIEW_LABELS[v]}
              </button>
            )
          })}
          {/* Persona selector */}
          <div style={{ width: 1, height: 22, background: 'var(--border)', flexShrink: 0, margin: '0 2px' }} />
          <PersonaSelector />

          {/* Help button */}
          <div style={{ width: 1, height: 22, background: 'var(--border)', flexShrink: 0, margin: '0 2px' }} />
          <button
            onClick={() => setHelpOpen(o => !o)}
            title="How to use this page"
            aria-label="Open help"
            style={{
              background: helpOpen ? 'rgba(0,212,170,0.12)' : 'none',
              border: `1px solid ${helpOpen ? 'var(--accent-teal)' : 'var(--border)'}`,
              borderRadius: '50%',
              width: 26, height: 26,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer',
              color: helpOpen ? 'var(--accent-teal)' : 'var(--text-muted)',
              fontSize: 13, fontWeight: 700,
              flexShrink: 0,
              padding: 0,
              transition: 'all 0.15s',
            }}
          >
            ?
          </button>
        </div>
      </div>

      {helpOpen && <HelpPanel view={view} onClose={() => setHelpOpen(false)} />}

      {/* Panels */}
      <div
        className="dashboard-panels"
        style={
          isSinglePanel
            ? { gridTemplateColumns: '1fr', padding: isPersona || isWhatIf ? 0 : 10 }
            : view !== 'both'
              ? { gridTemplateColumns: '1fr' }
              : {}
        }
      >
        {isAnalytics && (
          <div className="panel" style={{ gridColumn: '1 / -1' }}>
            <div className="panel-header">
              <div className="panel-logo" style={{ background: '#f97316' }} />
              <div>
                <div className="panel-title">Analytics &amp; User Behaviour</div>
                <div className="panel-subtitle">Portal usage · Active sessions · Feature engagement</div>
              </div>
            </div>
            <div className="panel-body" style={{ overflow: 'auto' }}>
              <AnalyticsDashboard />
            </div>
          </div>
        )}

        {isPersona && (
          <div style={{ gridColumn: '1 / -1', height: '100%', overflow: 'hidden' }}>
            <PersonaDashboard />
          </div>
        )}

        {isWhatIf && (
          <div style={{ gridColumn: '1 / -1', height: '100%', overflow: 'hidden' }}>
            <WhatIfCanvas />
          </div>
        )}

        {isPortfolio && <PortfolioDashboard />}

        {!isSinglePanel && (view === 'both' || view === 'exec') && (
          <ExecDashboard
            metrics={execData}
            loading={execLoading}
            filters={execFilters}
            onFilterChange={handleExecFilter}
            onNavigate={handleExecNavigate}
          />
        )}
        {!isSinglePanel && (view === 'both' || view === 'governance') && (
          <GovernanceDashboard
            metrics={centralData}
            loading={centralLoading}
            filters={govFilters}
            onFilterChange={handleGovFilter}
          />
        )}
      </div>
    </div>
  )
}
