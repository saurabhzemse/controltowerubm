import { useEffect } from 'react'

type View = 'both' | 'exec' | 'governance' | 'portfolio' | 'analytics' | 'persona' | 'whatif'

interface HelpSection {
  title: string
  body: string[]
}

interface HelpContent {
  heading: string
  intro: string
  sections: HelpSection[]
}

const HELP: Record<View, HelpContent> = {
  both: {
    heading: 'Exec + Governance — Split View',
    intro:
      'Shows both the Executive Dashboard and the Governance Dashboard side by side. Use this view to monitor high-level KPIs alongside detailed journey governance at the same time.',
    sections: [
      {
        title: 'Left Panel — Executive Dashboard',
        body: [
          'Five headline KPI cards: Journeys Live, Markets Live, STP Rate %, Automation Savings and NPS Uplift.',
          'KPIs are fetched live from the portfolio stats endpoint and refreshed every 30 seconds.',
          'Colour-coded banners (green = target met, amber = within 10%, red = gap).',
        ],
      },
      {
        title: 'Right Panel — Governance Dashboard',
        body: [
          'Journey-level scorecard with phase, STP %, cycle-time, FTE realised and defect rate per row.',
          'Use the "Journey" and "Version" filter dropdowns in the header to narrow the view.',
          'Click any row to drill into the journey detail modal (BPMN diagram + sub-process breakdown).',
        ],
      },
      {
        title: 'Top-bar Filters',
        body: [
          'Year, Cluster, Market and Month selectors affect both panels simultaneously.',
          'Filters persist within the session but reset on page reload.',
        ],
      },
    ],
  },

  exec: {
    heading: 'Executive Dashboard',
    intro:
      'A single-panel view of the five headline KPIs that an executive sponsor needs at a glance. All data is pulled directly from the live database — no authentication token required.',
    sections: [
      {
        title: 'KPI Cards',
        body: [
          'Journeys Live — count of distinct journeys that have at least one market in mvp1_live, mvp2_live, mvp3_live or scaled phase. Denominator is 50 (total portfolio).',
          'Markets Live — count of distinct markets with at least one live journey. Denominator is 7.',
          'STP Rate % — straight-through processing rate averaged across live journeys.',
          'Automation Savings — annualised FTE savings from the fte_impact table.',
          'NPS Uplift — net promoter score improvement vs baseline.',
        ],
      },
      {
        title: 'Data Refresh',
        body: [
          'The metrics endpoint is polled every 30 seconds automatically.',
          'A spinner appears beneath the KPI cards during the initial load.',
          'If the analytics service is unreachable the cards fall back to the last known values.',
        ],
      },
    ],
  },

  governance: {
    heading: 'Governance Dashboard',
    intro:
      'Journey-by-journey health monitoring. Each row represents one journey variant across a specific market, showing its phase, efficiency metrics and quality indicators.',
    sections: [
      {
        title: 'Reading the Table',
        body: [
          'Phase — where the journey sits in the delivery lifecycle (Analysis → MVP1 Progress → MVP1 Live → MVP2 → Scaled).',
          'STP % — percentage of transactions that complete end-to-end without manual intervention.',
          'Cycle Time — median end-to-end processing time in hours.',
          'FTE Realised — actual headcount savings recorded in the fte_impact table.',
          'Defect Rate — number of incidents raised per 1,000 transactions.',
        ],
      },
      {
        title: 'Filters',
        body: [
          '"Journey" dropdown filters the table to a single journey family (e.g., Change of Address).',
          '"Version" dropdown isolates a specific release version of a journey.',
          'Both filters are independent — clear one without affecting the other.',
        ],
      },
      {
        title: 'Drill-down',
        body: [
          'Click any journey row to open the Journey Detail Modal.',
          'The modal shows the BPMN as-is process diagram, sub-process list and connector usage.',
          'Use the modal to verify process design decisions against the governance criteria.',
        ],
      },
    ],
  },

  portfolio: {
    heading: 'Portfolio & Roadmap',
    intro:
      'A comprehensive view of all 50 journeys across 7 markets, the sprint delivery roadmap, reusable sub-process assets and connector catalogue.',
    sections: [
      {
        title: 'Journey Matrix (Phase Heat-Map)',
        body: [
          'Rows = 50 journeys from the journey_catalogue table. Columns = 7 markets.',
          'Cell colour shows the delivery phase: grey (not started), blue (analysis), amber (in build), green (live), dark green (scaled).',
          'Click any cell to open the Journey Detail Modal for that journey + market combination.',
          'The legend at the bottom explains all colour codes.',
        ],
      },
      {
        title: 'Sprint Roadmap',
        body: [
          'Gantt-style bar chart spanning the year showing planned delivery sprints per journey cluster.',
          'The header KPIs show FTE Realised (from fte_impact table) vs the FTE target (from journey_catalogue).',
          'The FTE Projection chart below the Gantt uses the fte-projection endpoint to show the cumulative savings curve.',
        ],
      },
      {
        title: 'Reusable Assets',
        body: [
          'Sub-Process Intelligence — 15 reusable sub-processes from the subprocess_catalogue table. Each card shows how many journeys share it and which markets have built it.',
          'Connector Availability Matrix — 20 connectors from the connector_catalogue. The heat-map shows built / planned / not-needed per market.',
          'Use this view to find re-use opportunities before building new integrations.',
        ],
      },
    ],
  },

  analytics: {
    heading: 'Analytics & User Behaviour',
    intro:
      'Portal usage telemetry: which views are most visited, session durations, feature engagement and click-path analysis. Data comes from browser-side event tracking.',
    sections: [
      {
        title: 'View Usage Chart',
        body: [
          'Bar chart showing how many times each view (Exec, Governance, Portfolio…) has been navigated to.',
          'Useful for understanding which dashboards stakeholders rely on most.',
        ],
      },
      {
        title: 'Active Sessions',
        body: [
          'Real-time count of browser sessions active within the last 5 minutes.',
          'Sessions are tracked via a lightweight ping to the analytics endpoint.',
        ],
      },
      {
        title: 'Feature Engagement',
        body: [
          'Tracks specific feature interactions: filter changes, modal opens, BPMN imports, What-If scenario saves.',
          'Each interaction is logged with a timestamp and persona type.',
        ],
      },
    ],
  },

  persona: {
    heading: 'My Workspace',
    intro:
      'A personalised home tailored to your role. The content adapts based on the persona you have selected in the top-right corner of the navigation bar.',
    sections: [
      {
        title: 'Changing Your Persona',
        body: [
          'Use the persona selector in the top-bar (top-right) to switch between: Exec Sponsor, Delivery Lead, Market Ops and Process Analyst.',
          'Each persona controls which nav items are visible and which KPIs are emphasised.',
        ],
      },
      {
        title: 'Workspace Content',
        body: [
          'Exec Sponsor — headline KPIs, delivery confidence, board-level commentary.',
          'Delivery Lead — sprint commitments, blockers, upcoming milestones.',
          'Market Ops — market-by-market journey status, escalation flags.',
          'Process Analyst — BPMN toolkit shortcut, gap analysis queue, variation tracker.',
        ],
      },
    ],
  },

  whatif: {
    heading: 'What-If Canvas',
    intro:
      'An interactive scenario modeller. Drag sliders to simulate the impact of delivery acceleration, resource changes or STP rate improvements on the overall FTE savings trajectory.',
    sections: [
      {
        title: 'Scenario Parameters',
        body: [
          'Sprint velocity multiplier — increase/decrease the assumed throughput of the delivery team.',
          'STP rate target — the assumed digital straight-through rate at scale.',
          'Markets in scope — toggle individual markets in or out of the projection.',
          'FTE cost per head — adjust the per-FTE fully-loaded cost assumption.',
        ],
      },
      {
        title: 'Reading the Output',
        body: [
          'The cumulative FTE savings chart updates in real-time as you move sliders.',
          'The NPV panel shows net present value of the automation programme under the current scenario.',
          'The gap-to-target line shows how many months ahead or behind the current trajectory puts the programme.',
        ],
      },
      {
        title: 'Saving Scenarios',
        body: [
          'Click "Save Scenario" to store the current parameter set with a name.',
          'Saved scenarios appear in the scenario library on the left and can be compared side-by-side.',
          'Scenarios are stored in browser local storage — they persist across sessions on the same device.',
        ],
      },
    ],
  },
}

interface Props {
  view: View
  onClose: () => void
}

export default function HelpPanel({ view, onClose }: Props) {
  const content = HELP[view]

  // Close on Escape key
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
          zIndex: 999, backdropFilter: 'blur(2px)',
        }}
      />

      {/* Drawer */}
      <div
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0, width: 420,
          background: 'var(--panel-bg, #13131f)',
          borderLeft: '1px solid var(--border, #2a2a3d)',
          zIndex: 1000,
          display: 'flex', flexDirection: 'column',
          boxShadow: '-8px 0 32px rgba(0,0,0,0.5)',
          animation: 'helpSlideIn 0.22s ease',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          padding: '18px 20px 14px',
          borderBottom: '1px solid var(--border, #2a2a3d)',
          flexShrink: 0,
        }}>
          <div>
            <div style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '0.12em',
              textTransform: 'uppercase', color: 'var(--accent-teal, #00d4aa)',
              marginBottom: 4,
            }}>
              How to use this page
            </div>
            <div style={{
              fontSize: 14, fontWeight: 700, color: 'var(--text-primary, #e8e8f0)',
              lineHeight: 1.3,
            }}>
              {content.heading}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close help"
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text-muted, #888)',
              fontSize: 20, lineHeight: 1, padding: '2px 4px',
              flexShrink: 0, marginLeft: 12,
            }}
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px 24px' }}>
          {/* Intro */}
          <p style={{
            fontSize: 12.5, color: 'var(--text-muted, #aaa)', lineHeight: 1.6,
            marginTop: 0, marginBottom: 20,
          }}>
            {content.intro}
          </p>

          {/* Sections */}
          {content.sections.map((sec, i) => (
            <div key={i} style={{ marginBottom: 20 }}>
              <div style={{
                fontSize: 11, fontWeight: 700, letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--accent-teal, #00d4aa)',
                marginBottom: 8,
              }}>
                {sec.title}
              </div>
              <ul style={{
                margin: 0, paddingLeft: 16,
                listStyle: 'disc',
              }}>
                {sec.body.map((line, j) => (
                  <li key={j} style={{
                    fontSize: 12.5, color: 'var(--text-primary, #e8e8f0)',
                    lineHeight: 1.6, marginBottom: 6,
                  }}>
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 20px',
          borderTop: '1px solid var(--border, #2a2a3d)',
          flexShrink: 0,
          fontSize: 11, color: 'var(--text-muted, #888)',
        }}>
          Press <kbd style={{
            background: 'var(--border, #2a2a3d)', padding: '1px 5px',
            borderRadius: 3, fontSize: 10,
          }}>Esc</kbd> or click anywhere outside to close
        </div>
      </div>

      <style>{`
        @keyframes helpSlideIn {
          from { transform: translateX(100%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
      `}</style>
    </>
  )
}
