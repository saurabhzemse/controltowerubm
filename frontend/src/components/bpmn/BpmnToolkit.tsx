// ── BPMN Toolkit Hub ──────────────────────────────────────────────────────────
// Left-nav shell that hosts all 8 analysis tools. Holds parsed/report context
// so any sub-panel can access the currently loaded process.

import { useState } from 'react'
import type { ParsedProcess } from './bpmnParser'
import type { TaxonomyReport } from './taxonomyMatcher'
import { scoreProcess } from './processScorer'
import { registerToHistory } from './VersionHistoryPanel'
import { parseBpmnXml } from './bpmnParser'
import { analyseProcess } from './taxonomyMatcher'

import AnalysisWizard      from './AnalysisWizard'
import AgentOrchestrator   from './AgentOrchestrator'
import BpmnImportPanel     from './BpmnImportPanel'
import ReadinessScoreCard  from './ReadinessScoreCard'
import FteSimulatorPanel   from './FteSimulatorPanel'
import ProcessDiffPanel    from './ProcessDiffPanel'
import CycleTimePanel      from './CycleTimePanel'
import BatchGapPanel       from './BatchGapPanel'
import ToBeSuggesterPanel  from './ToBeSuggesterPanel'
import VersionHistoryPanel from './VersionHistoryPanel'
import ProcessDataPanel             from './ProcessDataPanel'
import JourneyClassificationPanel   from './JourneyClassificationPanel'
import SystemsCoveragePanel         from './SystemsCoveragePanel'
import FteTrajectoryPanel           from './FteTrajectoryPanel'

// ── Tool metadata ─────────────────────────────────────────────────────────────
type ToolId = 'agent' | 'import' | 'score' | 'fte' | 'diff' | 'cycle' | 'batch' | 'tobe' | 'history' | 'processdata' | 'classify' | 'systems' | 'trajectory'

interface Tool {
  id:    ToolId
  icon:  string
  label: string
  desc:  string
  needsProcess: boolean
}

const TOOLS: Tool[] = [
  { id: 'agent',       icon: '🤖', label: 'AI Assessment',     desc: 'Agentic chain-of-thought analysis',     needsProcess: true  },
  { id: 'import',      icon: '📥', label: 'Import & Match',    desc: 'Parse BPMN · match catalogue',         needsProcess: false },
  { id: 'score',       icon: '🏆', label: 'Readiness Score',   desc: '5-dimension RAG assessment',            needsProcess: true  },
  { id: 'fte',         icon: '💰', label: 'FTE Simulator',      desc: 'What-if automation savings',            needsProcess: true  },
  { id: 'diff',        icon: '↔',  label: 'BPMN Diff',          desc: 'As-is vs to-be change analysis',       needsProcess: false },
  { id: 'cycle',       icon: '⏱',  label: 'Cycle Time',         desc: 'Critical path & bottleneck finder',    needsProcess: true  },
  { id: 'batch',       icon: '📦', label: 'Batch Analysis',     desc: 'Cross-process gap & reuse mapping',    needsProcess: false },
  { id: 'tobe',        icon: '✨', label: 'To-Be Generator',    desc: 'Auto-suggest automated process',        needsProcess: true  },
  { id: 'history',     icon: '🕐', label: 'Version History',    desc: 'Process change timeline',              needsProcess: false },
  { id: 'processdata', icon: '🗄️', label: 'Process Data',      desc: 'JOCA-3 NEXUS · process repository',     needsProcess: false },
  { id: 'classify',    icon: '🗺️', label: 'Classification',    desc: 'Global · Variant · Market-unique',       needsProcess: false },
  { id: 'systems',     icon: '🔌', label: 'Systems & APIs',     desc: 'API coverage · connector map',           needsProcess: false },
  { id: 'trajectory',  icon: '📈', label: 'FTE Trajectory',     desc: 'Tranche phasing · 1,400 FTE curve',     needsProcess: false },
]

// ── Component ─────────────────────────────────────────────────────────────────
export type { ToolId }
export default function BpmnToolkit({ initialTool }: { initialTool?: ToolId } = {}) {
  const [activeTool,     setActiveTool]     = useState<ToolId>(initialTool ?? 'import')
  const [parsed,         setParsed]         = useState<ParsedProcess | null>(null)
  const [report,         setReport]         = useState<TaxonomyReport | null>(null)
  const [collapsed,      setCollapsed]      = useState(false)
  const [showAgentNudge, setShowAgentNudge] = useState(false)
  const [selectedMarket, setSelectedMarket] = useState('SGH')
  const [wizardMode,     setWizardMode]     = useState(true)

  // Lifted callback from BpmnImportPanel
  function handleAnalysis(p: ParsedProcess, r: TaxonomyReport) {
    setParsed(p); setReport(r)
    setShowAgentNudge(true)
    // Auto-register to version history
    const score = scoreProcess(p, r)
    registerToHistory(p, r, score.overall)
  }

  // Called from VersionHistoryPanel "Restore" button
  function handleRestore(xml: string, fileName: string) {
    const result = parseBpmnXml(xml, fileName)
    if ('error' in result) return
    const r = analyseProcess(result)
    setParsed(result); setReport(r)
    setActiveTool('import')
  }

  const processLabel = parsed
    ? (parsed.name || parsed.fileName).substring(0, 28) + ((parsed.name || parsed.fileName).length > 28 ? '…' : '')
    : null

  // ── Guided Wizard mode ──────────────────────────────────────────────────
  if (wizardMode) {
    return (
      <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden',
        fontFamily:'Inter,sans-serif' }}>
        {/* Mode toggle bar */}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end',
          padding:'5px 14px', borderBottom:'1px solid var(--border)',
          background:'var(--bg-header)', flexShrink:0 }}>
          <span style={{ fontSize:9, color:'var(--text-muted)', marginRight:10 }}>Guided mode</span>
          <button onClick={() => setWizardMode(false)}
            style={{ fontSize:10, padding:'3px 10px', borderRadius:4, cursor:'pointer',
              border:'1px solid var(--border)', background:'var(--bg-input)',
              color:'var(--text-secondary)' }}>
            Expert Mode (all tools) →
          </button>
        </div>
        <div style={{ flex:1, overflow:'hidden' }}>
          <AnalysisWizard />
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden', fontFamily: 'Inter,sans-serif' }}>

      {/* ── Left sidebar ───────────────────────────────────────────────────── */}
      <div style={{ width: collapsed ? 48 : 192, flexShrink: 0, display: 'flex',
        flexDirection: 'column', borderRight: '1px solid #1e1e38',
        background: '#080812', transition: 'width 0.2s ease', overflow: 'hidden' }}>

        {/* Collapse toggle */}
        <button onClick={() => setCollapsed(c => !c)}
          style={{ padding: '8px', background: 'transparent', border: 'none',
            borderBottom: '1px solid #1e1e38', color: '#4b5568', cursor: 'pointer',
            textAlign: 'right', fontSize: 11, flexShrink: 0 }}>
          {collapsed ? '»' : '«'}
        </button>

        {/* Loaded process badge */}
        {!collapsed && (
          <div style={{ padding: '8px 10px', borderBottom: '1px solid #1e1e38', flexShrink: 0,
            minHeight: 42 }}>
            {processLabel ? (
              <>
                <div style={{ color: '#00d4aa', fontSize: 8, fontWeight: 800,
                  textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 2 }}>
                  Loaded process
                </div>
                <div style={{ color: '#e2e8f0', fontSize: 10, fontWeight: 700,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {processLabel}
                </div>
              </>
            ) : (
              <div style={{ color: '#2a2a48', fontSize: 10 }}>No process loaded yet</div>
            )}
          </div>
        )}

        {/* Nav items */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '6px 0' }}>
          {TOOLS.map(tool => {
            const isActive  = activeTool === tool.id
            const isLocked  = tool.needsProcess && !parsed
            return (
              <button key={tool.id}
                onClick={() => !isLocked && setActiveTool(tool.id)}
                title={collapsed ? tool.label : undefined}
                style={{ display: 'flex', alignItems: 'center', gap: 9,
                  width: '100%', padding: collapsed ? '9px 0' : '8px 10px',
                  justifyContent: collapsed ? 'center' : 'flex-start',
                  background: isActive ? 'rgba(76,158,255,0.09)' : 'transparent',
                  border: 'none',
                  borderLeft: isActive ? '3px solid #4c9eff' : '3px solid transparent',
                  cursor: isLocked ? 'not-allowed' : 'pointer',
                  opacity: isLocked ? 0.35 : 1,
                  transition: 'background 0.12s' }}>
                <span style={{ fontSize: collapsed ? 16 : 13, flexShrink: 0 }}>{tool.icon}</span>
                {!collapsed && (
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ color: isActive ? '#4c9eff' : '#9ca3af',
                      fontSize: 11, fontWeight: isActive ? 700 : 400,
                      lineHeight: 1.2 }}>
                      {tool.label}
                    </div>
                    <div style={{ color: '#2a2a48', fontSize: 9, lineHeight: 1.2, marginTop: 1 }}>
                      {tool.desc}
                    </div>
                  </div>
                )}
              </button>
            )
          })}
        </div>

        {/* Bottom hint */}
        {!collapsed && !parsed && (
          <div style={{ padding: '8px 10px', borderTop: '1px solid #1e1e38', flexShrink: 0 }}>
            <div style={{ color: '#2a2a48', fontSize: 9, lineHeight: 1.6 }}>
              Upload a .bpmn file in Import & Match to unlock analysis tools
            </div>
          </div>
        )}
      </div>

      {/* ── Content area ───────────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

        {/* Panel title bar */}
        <div style={{ padding: '8px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0,
          display: 'flex', alignItems: 'center', gap: 8,
          background: '#0a0a18' }}>
          <span style={{ fontSize: 14 }}>{TOOLS.find(t => t.id === activeTool)?.icon}</span>
          <span style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 700 }}>
            {TOOLS.find(t => t.id === activeTool)?.label}
          </span>
          {activeTool !== 'import' && parsed && (
            <>
              <span style={{ color: '#1e1e38', fontSize: 12, margin: '0 2px' }}>·</span>
              <span style={{ color: '#2a2a48', fontSize: 11 }}>{processLabel}</span>
            </>
          )}
          <button onClick={() => setWizardMode(true)}
            style={{ marginLeft:'auto', fontSize:9, padding:'3px 10px', borderRadius:4,
              cursor:'pointer', border:'1px solid #1e1e38', background:'transparent',
              color:'#4b5568' }}>
            ← Guided Mode
          </button>
        </div>

        {/* Agent nudge banner — shown once after import */}
        {showAgentNudge && activeTool === 'import' && parsed && (
          <div style={{ padding: '7px 14px', background: 'rgba(154,111,255,0.07)',
            borderBottom: '1px solid rgba(154,111,255,0.18)', flexShrink: 0,
            display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 13 }}>🤖</span>
            <span style={{ color: '#9ca3af', fontSize: 11 }}>
              Process loaded. Want the AI to run the full analysis chain?
            </span>
            <button onClick={() => { setActiveTool('agent'); setShowAgentNudge(false) }}
              style={{ padding: '3px 12px', background: 'rgba(154,111,255,0.15)',
                border: '1px solid rgba(154,111,255,0.35)', color: '#9a6fff',
                borderRadius: 5, cursor: 'pointer', fontSize: 10, fontWeight: 700 }}>
              Run AI Assessment →
            </button>
            <button onClick={() => setShowAgentNudge(false)}
              style={{ marginLeft: 'auto', background: 'transparent', border: 'none',
                color: '#2a2a48', cursor: 'pointer', fontSize: 12 }}>✕</button>
          </div>
        )}

        {/* Locked state — needs process */}
        {TOOLS.find(t => t.id === activeTool)?.needsProcess && !parsed ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexDirection: 'column', gap: 10, color: '#2a2a48' }}>
            <div style={{ fontSize: 26 }}>📥</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#4b5568' }}>
              No process loaded
            </div>
            <div style={{ fontSize: 11, maxWidth: 300, textAlign: 'center', lineHeight: 1.6 }}>
              Go to <strong style={{ color: '#9ca3af' }}>Import & Match</strong> and upload or load
              a sample .bpmn file first.
            </div>
            <button onClick={() => setActiveTool('import')}
              style={{ marginTop: 6, padding: '7px 16px',
                background: 'rgba(76,158,255,0.1)', border: '1px solid rgba(76,158,255,0.3)',
                color: '#4c9eff', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>
              Go to Import & Match →
            </button>
          </div>
        ) : (
          /* Active panel */
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {activeTool === 'agent'   && parsed && report && (
              <AgentOrchestrator parsed={parsed} report={report}
                onSwitchToManual={() => setActiveTool('import')}
                marketCode={selectedMarket} />
            )}
            {activeTool === 'import'  && <BpmnImportPanel onAnalysis={handleAnalysis}
              selectedMarket={selectedMarket} onMarketChange={setSelectedMarket} />}
            {activeTool === 'score'   && parsed && report && (
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <ReadinessScoreCard score={scoreProcess(parsed, report)} />
              </div>
            )}
            {activeTool === 'fte'     && parsed && <FteSimulatorPanel parsed={parsed} />}
            {activeTool === 'diff'    && <ProcessDiffPanel />}
            {activeTool === 'cycle'   && parsed && <CycleTimePanel    parsed={parsed} />}
            {activeTool === 'batch'   && <BatchGapPanel />}
            {activeTool === 'tobe'    && parsed && report && (
              <ToBeSuggesterPanel parsed={parsed} report={report} />
            )}
            {activeTool === 'history' && (
              <VersionHistoryPanel onRestore={handleRestore} />
            )}
            {activeTool === 'processdata'  && <ProcessDataPanel />}
            {activeTool === 'classify'      && <JourneyClassificationPanel />}
            {activeTool === 'systems'       && <SystemsCoveragePanel />}
            {activeTool === 'trajectory'    && <FteTrajectoryPanel />}
          </div>
        )}
      </div>
    </div>
  )
}
