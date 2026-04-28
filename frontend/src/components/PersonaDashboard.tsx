// ── Persona Dashboard ─────────────────────────────────────────────────────────
// Renders a role-fit workspace for each of the four personas:
//   gsc              → annotation task list + quick-entry form
//   market_ops       → sign-off queue + market-filtered matrix view
//   it               → IT asset catalogue + system coverage map
//   ops_transformation → programme overview with persona activity feed

import { useState } from 'react'
import { usePersona } from './PersonaContext'
import { MARKETS, PERSONA_CONFIG } from './PersonaContext'

// ── Shared helpers ────────────────────────────────────────────────────────────
function SectionHeader({ title, sub, icon, color = 'var(--accent-teal)' }: {
  title: string; sub?: string; icon?: string; color?: string
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
      {icon && <span style={{ fontSize: 20 }}>{icon}</span>}
      <div>
        <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>{title}</div>
        {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>}
      </div>
      <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, ${color}44, transparent)`, marginLeft: 10 }} />
    </div>
  )
}

function Badge({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <span style={{ padding: '2px 7px', borderRadius: 4, fontSize: 9, fontWeight: 700,
      color, background: bg, border: `1px solid ${color}44` }}>
      {label}
    </span>
  )
}

function StatBox({ label, value, sub, color = '#00d4aa' }: {
  label: string; value: string; sub?: string; color?: string
}) {
  return (
    <div style={{ background: 'var(--bg-card2)', border: '1px solid var(--border)',
      borderRadius: 8, padding: '12px 16px', flex: 1, minWidth: 110 }}>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color }}>{value}</div>
      {sub && <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 3 }}>{sub}</div>}
    </div>
  )
}

// ── Mock data shared across views ─────────────────────────────────────────────
const MOCK_JOURNEYS = [
  { id: 'J001', name: 'Change of Address',       annotated: 8, total: 12, category: 'Customer Data' },
  { id: 'J002', name: 'Change of Name',           annotated: 5, total: 10, category: 'Customer Data' },
  { id: 'J005', name: 'Contact Details Update',   annotated: 3, total: 9,  category: 'Customer Data' },
  { id: 'J009', name: 'Account Closure',          annotated: 0, total: 14, category: 'Account Mgmt' },
  { id: 'J019', name: 'Term Deposit Open',        annotated: 0, total: 11, category: 'Account Mgmt' },
  { id: 'J027', name: 'Standing Order Setup',     annotated: 0, total: 8,  category: 'Payments' },
  { id: 'J031', name: 'Beneficiary Add / Amend',  annotated: 2, total: 7,  category: 'Payments' },
  { id: 'J035', name: 'Card Block / Unblock',     annotated: 0, total: 6,  category: 'Card Services' },
  { id: 'J041', name: 'KYC Refresh',              annotated: 0, total: 16, category: 'KYC & Compliance' },
  { id: 'J003', name: 'Change of ID Document',    annotated: 0, total: 9,  category: 'Customer Data' },
]

const SIGN_OFF_QUEUE = [
  { journey: 'J001', step: 'Address Verification', market: 'HK',  deviation: 'justified_market',   rationale: 'HKMA requires dual-address confirmation', author: 'Maria C.', daysOpen: 3 },
  { journey: 'J002', step: 'ID Document Scan',      market: 'MYH', deviation: 'system_variant',      rationale: 'BNM-compliant OCR system in MY',          author: 'Raj P.',   daysOpen: 1 },
  { journey: 'J009', step: 'Cooling-off Period',    market: 'UK',  deviation: 'justified_market',   rationale: 'FCA 7-day cooling-off requirement',        author: 'Sam T.',   daysOpen: 5 },
  { journey: 'J041', step: 'PEP Screening',         market: 'SGH', deviation: 'pending_review',      rationale: 'Additional MAS requirement under review',  author: 'Li W.',    daysOpen: 7 },
  { journey: 'J027', step: 'Dual Authorisation',    market: 'HASE',deviation: 'unjustified',         rationale: 'Legacy process — not aligned to standard', author: 'Priya M.', daysOpen: 14 },
  { journey: 'J003', step: 'Biometric Check',       market: 'HK',  deviation: 'system_variant',      rationale: 'FaceID integration — HK only',            author: 'Kai L.',   daysOpen: 2 },
]

const IT_ASSETS = [
  { id: 'CBS-CORE',  name: 'Core Banking System',    type: 'Core System',  journeys: 28, markets: 7, status: 'live',    vendor: 'Temenos',     sla: '99.9%' },
  { id: 'CRM-SF',    name: 'Salesforce CRM',         type: 'CRM',          journeys: 12, markets: 7, status: 'live',    vendor: 'Salesforce',  sla: '99.7%' },
  { id: 'OCR-ABBYY', name: 'ABBYY OCR Engine',       type: 'AI/ML API',    journeys: 9,  markets: 4, status: 'live',    vendor: 'ABBYY',       sla: '99.5%' },
  { id: 'IDV-JUMIO', name: 'Jumio Identity Check',   type: 'Identity API', journeys: 7,  markets: 6, status: 'live',    vendor: 'Jumio',       sla: '99.8%' },
  { id: 'KYC-WORLD', name: 'WorldCheck PEP/Sanction',type: 'Risk API',     journeys: 5,  markets: 7, status: 'live',    vendor: 'Refinitiv',   sla: '99.9%' },
  { id: 'SIGN-DOCUSIGN',name: 'DocuSign eSign',      type: 'eSignature',   journeys: 11, markets: 5, status: 'partial', vendor: 'DocuSign',    sla: '99.5%' },
  { id: 'ADDR-LOQATE',name: 'Loqate Address API',    type: 'Validation',   journeys: 4,  markets: 3, status: 'live',    vendor: 'GBG',         sla: '99.6%' },
  { id: 'MSG-TWILIO', name: 'Twilio Notify',         type: 'Messaging',    journeys: 18, markets: 7, status: 'live',    vendor: 'Twilio',      sla: '99.9%' },
  { id: 'WF-ZEEBE',   name: 'Zeebe Workflow Engine', type: 'Orchestration',journeys: 22, markets: 7, status: 'live',    vendor: 'Camunda',     sla: '99.95%'},
  { id: 'DOC-MGMT',   name: 'OpenText Documentum',  type: 'Document Mgmt',journeys: 16, markets: 7, status: 'partial', vendor: 'OpenText',    sla: '99.2%' },
  { id: 'AI-REVIEW',  name: 'HSBC AI Review Engine', type: 'AI/ML API',    journeys: 6,  markets: 2, status: 'pilot',   vendor: 'Internal',    sla: '98.0%' },
  { id: 'NOTIF-FCM',  name: 'Push Notification',    type: 'Messaging',    journeys: 14, markets: 6, status: 'live',    vendor: 'Google/Apple',sla: '99.5%' },
]

const DEVIATION_META: Record<string, { label: string; color: string; bg: string }> = {
  justified_market: { label: 'Justified', color: '#22c55e', bg: 'rgba(34,197,94,0.1)' },
  system_variant:   { label: 'Sys Variant', color: '#4c9eff', bg: 'rgba(76,158,255,0.1)' },
  pending_review:   { label: 'Pending', color: '#eab308', bg: 'rgba(234,179,8,0.1)' },
  unjustified:      { label: 'Unjustified', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  global_standard:  { label: 'Standard', color: '#00d4aa', bg: 'rgba(0,212,170,0.1)' },
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  live:    { label: 'Live',    color: '#00d4aa' },
  partial: { label: 'Partial', color: '#eab308' },
  pilot:   { label: 'Pilot',   color: '#9a6fff' },
  planned: { label: 'Planned', color: '#4c9eff' },
}

// ── 1. GSC View ───────────────────────────────────────────────────────────────

function GscView() {
  const [selectedJourney, setSelectedJourney] = useState<string | null>('J001')
  const [filter, setFilter] = useState<'all' | 'incomplete' | 'complete'>('incomplete')

  const filtered = MOCK_JOURNEYS.filter(j => {
    if (filter === 'complete')   return j.annotated === j.total
    if (filter === 'incomplete') return j.annotated < j.total
    return true
  })

  const totalSteps     = MOCK_JOURNEYS.reduce((s, j) => s + j.total, 0)
  const annotatedSteps = MOCK_JOURNEYS.reduce((s, j) => s + j.annotated, 0)
  const pctDone        = Math.round(annotatedSteps / totalSteps * 100)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0, height: '100%', overflow: 'hidden' }}>

      {/* Header */}
      <div style={{ padding: '16px 20px 0', flexShrink: 0 }}>
        <SectionHeader title="GSC Annotation Workspace" icon="📋" color="#4c9eff"
          sub="Capture process step metadata — durations, systems, volumes and pain points" />

        {/* Stats row */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
          <StatBox label="Journeys Assigned" value="10"    color="#4c9eff" />
          <StatBox label="Steps Annotated"   value={`${annotatedSteps}`} sub={`of ${totalSteps} total`} color="#00d4aa" />
          <StatBox label="Completion"        value={`${pctDone}%`}  color={pctDone > 70 ? '#22c55e' : '#eab308'} />
          <StatBox label="Pending Review"    value="3"    color="#eab308" sub="awaiting Market Ops" />
        </div>

        {/* Progress bar */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text-muted)', marginBottom: 4 }}>
            <span>Overall annotation progress</span>
            <span>{pctDone}%</span>
          </div>
          <div style={{ height: 6, borderRadius: 4, background: 'var(--bg-input)', overflow: 'hidden' }}>
            <div style={{ height: '100%', borderRadius: 4, width: `${pctDone}%`,
              background: 'linear-gradient(to right, #4c9eff, #00d4aa)', transition: 'width 0.4s' }} />
          </div>
        </div>

        {/* Filter pills */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
          {(['all', 'incomplete', 'complete'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              style={{ padding: '4px 12px', borderRadius: 12, fontSize: 9, fontWeight: filter === f ? 700 : 400,
                cursor: 'pointer', border: '1px solid',
                borderColor: filter === f ? '#4c9eff' : 'var(--border)',
                background: filter === f ? 'rgba(76,158,255,0.12)' : 'var(--bg-input)',
                color: filter === f ? '#4c9eff' : 'var(--text-muted)' }}>
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Body: two-column split */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', gap: 0 }}>

        {/* Journey list */}
        <div style={{ width: 280, borderRight: '1px solid var(--border)', overflowY: 'auto', flexShrink: 0 }}>
          {filtered.length === 0 && (
            <div style={{ padding: '20px 16px', color: 'var(--text-muted)', fontSize: 11, textAlign: 'center' }}>
              No journeys match filter
            </div>
          )}
          {filtered.map(j => {
            const pct = Math.round(j.annotated / j.total * 100)
            const sel = selectedJourney === j.id
            return (
              <button key={j.id} onClick={() => setSelectedJourney(j.id)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px',
                  cursor: 'pointer', border: 'none', borderBottom: '1px solid var(--border-light)',
                  background: sel ? 'rgba(76,158,255,0.08)' : 'transparent',
                  borderLeft: sel ? '3px solid #4c9eff' : '3px solid transparent',
                }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                  <span style={{ fontSize: 10, fontWeight: sel ? 700 : 400,
                    color: sel ? '#4c9eff' : 'var(--text-primary)' }}>
                    {j.id} · {j.name}
                  </span>
                  <span style={{ fontSize: 9, color: pct === 100 ? '#22c55e' : 'var(--text-muted)' }}>
                    {j.annotated}/{j.total}
                  </span>
                </div>
                <div style={{ height: 3, borderRadius: 2, background: 'var(--bg-input)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', borderRadius: 2, width: `${pct}%`,
                    background: pct === 100 ? '#22c55e' : pct > 60 ? '#00d4aa' : '#4c9eff',
                    transition: 'width 0.3s' }} />
                </div>
                <div style={{ fontSize: 8, color: 'var(--text-muted)', marginTop: 3 }}>{j.category}</div>
              </button>
            )
          })}
        </div>

        {/* Annotation task panel */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
          {selectedJourney ? (() => {
            const jrn = MOCK_JOURNEYS.find(j => j.id === selectedJourney)!
            const pct = Math.round(jrn.annotated / jrn.total * 100)
            const stepsArr = Array.from({ length: jrn.total }, (_, i) => ({
              id: `T${String(i + 1).padStart(2, '0')}`,
              name: ['Customer submits request', 'Identity document check', 'Address verification',
                'System lookup', 'Ops review', 'Manager approval', 'Core banking update',
                'Notification send', 'Document archive', 'Case closure',
                'Audit log entry', 'Email confirmation', 'Letter generation', 'Quality check',
                'Compliance check', 'Risk assessment'][i] ?? `Step ${i + 1}`,
              annotated: i < jrn.annotated,
              type: ['userTask', 'serviceTask', 'userTask', 'serviceTask', 'userTask',
                'userTask', 'serviceTask', 'serviceTask', 'serviceTask', 'userTask',
                'serviceTask', 'serviceTask', 'serviceTask', 'userTask', 'userTask', 'userTask'][i] ?? 'userTask',
            }))

            return (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
                      {jrn.id} — {jrn.name}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      {jrn.annotated}/{jrn.total} steps annotated · {pct}% complete
                    </div>
                  </div>
                  <button style={{ padding: '6px 14px', borderRadius: 5, fontSize: 10, fontWeight: 700,
                    cursor: 'pointer', border: '1px solid #4c9eff',
                    background: 'rgba(76,158,255,0.12)', color: '#4c9eff' }}>
                    📥 Open in Wizard
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {stepsArr.map((step, idx) => (
                    <div key={step.id} style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
                      borderRadius: 6, background: 'var(--bg-card2)',
                      border: `1px solid ${step.annotated ? 'rgba(34,197,94,0.2)' : 'var(--border)'}`,
                    }}>
                      <span style={{ fontSize: 16, lineHeight: 1, flexShrink: 0 }}>
                        {step.annotated ? '✅' : '⬜'}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 10, fontWeight: step.annotated ? 400 : 600,
                          color: step.annotated ? 'var(--text-muted)' : 'var(--text-primary)',
                          textDecoration: step.annotated ? 'line-through' : 'none' }}>
                          {idx + 1}. {step.name}
                        </div>
                        <div style={{ fontSize: 8, color: step.type === 'serviceTask' ? '#00d4aa' : '#4c9eff', marginTop: 1 }}>
                          {step.type === 'serviceTask' ? '⚙ Service Task' : '👤 User Task'}
                        </div>
                      </div>
                      {!step.annotated && (
                        <button style={{ padding: '3px 10px', borderRadius: 4, fontSize: 9, fontWeight: 700,
                          cursor: 'pointer', border: '1px solid #4c9eff',
                          background: 'rgba(76,158,255,0.08)', color: '#4c9eff', flexShrink: 0 }}>
                          Annotate
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Submit button */}
                <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: 8,
                  background: 'rgba(76,158,255,0.06)', border: '1px dashed rgba(76,158,255,0.3)' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8 }}>
                    Once all steps are annotated, submit for Market Ops review.
                  </div>
                  <button disabled={jrn.annotated < jrn.total}
                    style={{ padding: '8px 18px', borderRadius: 5, fontSize: 11, fontWeight: 700,
                      cursor: jrn.annotated >= jrn.total ? 'pointer' : 'not-allowed',
                      border: 'none',
                      background: jrn.annotated >= jrn.total ? '#4c9eff' : 'var(--bg-input)',
                      color: jrn.annotated >= jrn.total ? '#fff' : 'var(--text-muted)',
                      opacity: jrn.annotated >= jrn.total ? 1 : 0.5 }}>
                    📤 Submit for Review
                  </button>
                </div>
              </>
            )
          })() : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
              height: '100%', color: 'var(--text-muted)', fontSize: 12 }}>
              ← Select a journey to view annotation tasks
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── 2. Market Ops View ────────────────────────────────────────────────────────

function MarketOpsView() {
  const { activeMarket, setActiveMarket } = usePersona()
  const [decisions, setDecisions] = useState<Record<number, 'approved' | 'rejected'>>({})
  const [notes, setNotes]         = useState<Record<number, string>>({})
  const [activeTab, setActiveTab] = useState<'queue' | 'matrix'>('queue')

  const marketQueue = SIGN_OFF_QUEUE.filter(q => q.market === activeMarket)
  const pending     = marketQueue.filter((_, i) => !decisions[i])

  function decide(i: number, d: 'approved' | 'rejected') {
    setDecisions(prev => ({ ...prev, [i]: d }))
  }

  const PHASE_SUMMARY: Record<string, { phase: string; color: string; count: number }[]> = {
    SGH:  [{ phase: 'Scaled/Live', color: '#22c55e', count: 8 }, { phase: 'MVP1 Live', color: '#00d4aa', count: 12 }, { phase: 'In Progress', color: '#eab308', count: 7 }, { phase: 'Analysis', color: '#4c9eff', count: 6 }, { phase: 'Not Started', color: '#454a62', count: 17 }],
    HK:   [{ phase: 'Scaled/Live', color: '#22c55e', count: 3 }, { phase: 'MVP1 Live', color: '#00d4aa', count: 5  }, { phase: 'In Progress', color: '#eab308', count: 4 }, { phase: 'Analysis', color: '#4c9eff', count: 12 }, { phase: 'Not Started', color: '#454a62', count: 26 }],
    MYH:  [{ phase: 'Scaled/Live', color: '#22c55e', count: 2 }, { phase: 'MVP1 Live', color: '#00d4aa', count: 4  }, { phase: 'In Progress', color: '#eab308', count: 3 }, { phase: 'Analysis', color: '#4c9eff', count: 9 },  { phase: 'Not Started', color: '#454a62', count: 32 }],
    UK:   [{ phase: 'Scaled/Live', color: '#22c55e', count: 1 }, { phase: 'MVP1 Live', color: '#00d4aa', count: 2  }, { phase: 'In Progress', color: '#eab308', count: 2 }, { phase: 'Analysis', color: '#4c9eff', count: 8 },  { phase: 'Not Started', color: '#454a62', count: 37 }],
    HASE: [{ phase: 'Scaled/Live', color: '#22c55e', count: 0 }, { phase: 'MVP1 Live', color: '#00d4aa', count: 1  }, { phase: 'In Progress', color: '#eab308', count: 1 }, { phase: 'Analysis', color: '#4c9eff', count: 5 },  { phase: 'Not Started', color: '#454a62', count: 43 }],
    MX:   [{ phase: 'Scaled/Live', color: '#22c55e', count: 0 }, { phase: 'MVP1 Live', color: '#00d4aa', count: 0  }, { phase: 'In Progress', color: '#eab308', count: 0 }, { phase: 'Analysis', color: '#4c9eff', count: 2 },  { phase: 'Not Started', color: '#454a62', count: 48 }],
    FD:   [{ phase: 'Scaled/Live', color: '#22c55e', count: 0 }, { phase: 'MVP1 Live', color: '#00d4aa', count: 0  }, { phase: 'In Progress', color: '#eab308', count: 0 }, { phase: 'Analysis', color: '#4c9eff', count: 1 },  { phase: 'Not Started', color: '#454a62', count: 49 }],
  }

  return (
    <div style={{ height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Header */}
      <div style={{ padding: '16px 20px 0', flexShrink: 0 }}>
        <SectionHeader title="Market Ops Workspace" icon="🏦" color="#9a6fff"
          sub="Review market-specific process deviations and approve or reject sign-off requests" />

        {/* Market selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>My Market:</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {MARKETS.map(m => {
              const active = m === activeMarket
              const qCount = SIGN_OFF_QUEUE.filter(q => q.market === m && !decisions[SIGN_OFF_QUEUE.indexOf(q)]).length
              return (
                <button key={m} onClick={() => setActiveMarket(m)}
                  style={{ padding: '4px 10px', borderRadius: 5, fontSize: 9, fontWeight: active ? 700 : 400,
                    cursor: 'pointer', border: '1px solid',
                    borderColor: active ? '#9a6fff' : 'var(--border)',
                    background: active ? 'rgba(154,111,255,0.14)' : 'var(--bg-input)',
                    color: active ? '#9a6fff' : 'var(--text-secondary)',
                    position: 'relative' as const }}>
                  {m}
                  {qCount > 0 && (
                    <span style={{ position: 'absolute', top: -4, right: -4, width: 14, height: 14,
                      borderRadius: '50%', background: '#ef4444', color: '#fff',
                      fontSize: 7, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {qCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <StatBox label="Pending Sign-offs" value={String(pending.length)} color="#eab308" sub="require your decision" />
          <StatBox label="Approved Today"    value={String(Object.values(decisions).filter(d => d === 'approved').length)} color="#22c55e" />
          <StatBox label="Rejected Today"    value={String(Object.values(decisions).filter(d => d === 'rejected').length)} color="#ef4444" />
          <StatBox label="Unjustified Flags" value={String(SIGN_OFF_QUEUE.filter(q => q.market === activeMarket && q.deviation === 'unjustified').length)} color="#ef4444" sub="need rationale" />
        </div>

        {/* Tab toggle */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
          {(['queue', 'matrix'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              style={{ padding: '5px 14px', borderRadius: 5, fontSize: 10, fontWeight: activeTab === tab ? 700 : 400,
                cursor: 'pointer', border: '1px solid',
                borderColor: activeTab === tab ? '#9a6fff' : 'var(--border)',
                background: activeTab === tab ? 'rgba(154,111,255,0.12)' : 'var(--bg-input)',
                color: activeTab === tab ? '#9a6fff' : 'var(--text-muted)' }}>
              {tab === 'queue' ? `⚠ Sign-off Queue (${pending.length})` : '📊 Journey Matrix'}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px 20px' }}>
        {activeTab === 'queue' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {marketQueue.length === 0 && (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', fontSize: 12 }}>
                ✅ No pending sign-offs for {activeMarket}
              </div>
            )}
            {marketQueue.map((item, idx) => {
              const d = decisions[idx]
              const dm = DEVIATION_META[item.deviation]
              return (
                <div key={idx} style={{
                  borderRadius: 8, border: `1px solid ${d === 'approved' ? 'rgba(34,197,94,0.3)' : d === 'rejected' ? 'rgba(239,68,68,0.3)' : item.deviation === 'unjustified' ? 'rgba(239,68,68,0.25)' : 'var(--border)'}`,
                  background: d ? `${d === 'approved' ? 'rgba(34,197,94,0.04)' : 'rgba(239,68,68,0.04)'}` : 'var(--bg-card2)',
                  padding: '12px 16px',
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {item.journey} — {item.step}
                        </span>
                        <Badge label={dm.label} color={dm.color} bg={dm.bg} />
                        {item.daysOpen > 5 && (
                          <Badge label={`${item.daysOpen}d overdue`} color="#ef4444" bg="rgba(239,68,68,0.1)" />
                        )}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 6, fontStyle: 'italic' }}>
                        "{item.rationale}"
                      </div>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                        Submitted by <strong>{item.author}</strong> · {item.daysOpen} day{item.daysOpen !== 1 ? 's' : ''} ago
                      </div>
                      {!d && (
                        <div style={{ marginTop: 8 }}>
                          <input
                            placeholder="Add approval note (optional)…"
                            value={notes[idx] ?? ''}
                            onChange={e => setNotes(prev => ({ ...prev, [idx]: e.target.value }))}
                            style={{ width: '100%', padding: '5px 9px', borderRadius: 4, fontSize: 10,
                              background: 'var(--bg-input)', border: '1px solid var(--border)',
                              color: 'var(--text-primary)', outline: 'none', boxSizing: 'border-box' as const }} />
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0 }}>
                      {d ? (
                        <div style={{ padding: '5px 12px', borderRadius: 5, fontSize: 10, fontWeight: 700,
                          background: d === 'approved' ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                          color: d === 'approved' ? '#22c55e' : '#ef4444',
                          border: `1px solid ${d === 'approved' ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}` }}>
                          {d === 'approved' ? '✓ Approved' : '✗ Rejected'}
                        </div>
                      ) : (
                        <>
                          <button onClick={() => decide(idx, 'approved')}
                            style={{ padding: '6px 14px', borderRadius: 5, fontSize: 10, fontWeight: 700,
                              cursor: 'pointer', border: '1px solid rgba(34,197,94,0.4)',
                              background: 'rgba(34,197,94,0.08)', color: '#22c55e' }}>
                            ✓ Approve
                          </button>
                          <button onClick={() => decide(idx, 'rejected')}
                            style={{ padding: '6px 14px', borderRadius: 5, fontSize: 10, fontWeight: 700,
                              cursor: 'pointer', border: '1px solid rgba(239,68,68,0.35)',
                              background: 'rgba(239,68,68,0.07)', color: '#ef4444' }}>
                            ✗ Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {activeTab === 'matrix' && (
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 12 }}>
              Journey phase distribution for <strong style={{ color: '#9a6fff' }}>{activeMarket}</strong>
            </div>
            {/* Bar breakdown */}
            {(PHASE_SUMMARY[activeMarket] ?? []).map(p => (
              <div key={p.phase} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                <div style={{ width: 110, fontSize: 9, color: 'var(--text-muted)', textAlign: 'right' }}>{p.phase}</div>
                <div style={{ flex: 1, height: 16, background: 'var(--bg-input)', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ height: '100%', borderRadius: 4, width: `${p.count / 50 * 100}%`,
                    background: p.color, transition: 'width 0.4s' }} />
                </div>
                <div style={{ width: 32, fontSize: 10, fontWeight: 700, color: p.color }}>{p.count}</div>
              </div>
            ))}
            <div style={{ marginTop: 16, padding: '10px 14px', borderRadius: 6,
              background: 'rgba(154,111,255,0.06)', border: '1px dashed rgba(154,111,255,0.3)',
              fontSize: 10, color: 'var(--text-muted)' }}>
              Market coverage: {(PHASE_SUMMARY[activeMarket] ?? []).filter(p => p.phase !== 'Not Started').reduce((s, p) => s + p.count, 0)}/50 journeys active
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── 3. IT View ─────────────────────────────────────────────────────────────────

function ItView() {
  const [activeTab, setActiveTab] = useState<'catalogue' | 'coverage'>('catalogue')
  const [search, setSearch]       = useState('')
  const [sortBy, setSortBy]       = useState<'journeys' | 'name' | 'status'>('journeys')

  const filtered = IT_ASSETS
    .filter(a => search === '' ||
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.id.toLowerCase().includes(search.toLowerCase()) ||
      a.type.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === 'journeys') return b.journeys - a.journeys
      if (sortBy === 'name')     return a.name.localeCompare(b.name)
      return a.status.localeCompare(b.status)
    })

  const totalLive    = IT_ASSETS.filter(a => a.status === 'live').length
  const totalJourney = IT_ASSETS.reduce((s, a) => s + a.journeys, 0)
  const avgCoverage  = Math.round(IT_ASSETS.reduce((s, a) => s + a.markets, 0) / IT_ASSETS.length * 10 / 7)

  // Coverage heatmap — use first 6 journeys × first 8 assets
  const COVERAGE_J = MOCK_JOURNEYS.slice(0, 8).map(j => j.id)
  const COVERAGE_A = IT_ASSETS.slice(0, 8).map(a => a.id)
  // Deterministic mock coverage matrix
  function hasCoverage(jIdx: number, aIdx: number) {
    return (jIdx * 3 + aIdx * 7) % 11 > 3
  }

  return (
    <div style={{ height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Header */}
      <div style={{ padding: '16px 20px 0', flexShrink: 0 }}>
        <SectionHeader title="IT / Technology Asset Registry" icon="🔌" color="#f97316"
          sub="Manage IT assets, API integrations, connector status and system change impact" />
        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <StatBox label="Total IT Assets"    value={String(IT_ASSETS.length)} color="#f97316" />
          <StatBox label="Live Integrations"  value={String(totalLive)} sub="of 12" color="#22c55e" />
          <StatBox label="Journey References" value={String(totalJourney)} color="#4c9eff" sub="cross-asset" />
          <StatBox label="Avg Market Coverage" value={`${avgCoverage * 10}%`} color="#9a6fff" />
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
          {(['catalogue', 'coverage'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              style={{ padding: '5px 14px', borderRadius: 5, fontSize: 10, fontWeight: activeTab === tab ? 700 : 400,
                cursor: 'pointer', border: '1px solid',
                borderColor: activeTab === tab ? '#f97316' : 'var(--border)',
                background: activeTab === tab ? 'rgba(249,115,22,0.12)' : 'var(--bg-input)',
                color: activeTab === tab ? '#f97316' : 'var(--text-muted)' }}>
              {tab === 'catalogue' ? '📋 Asset Catalogue' : '🗺 Coverage Heatmap'}
            </button>
          ))}
        </div>
      </div>

      {/* Catalogue tab */}
      {activeTab === 'catalogue' && (
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {/* Search + sort */}
          <div style={{ padding: '0 20px 10px', flexShrink: 0, display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              placeholder="Search assets…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ flex: 1, padding: '6px 10px', borderRadius: 5, fontSize: 10,
                background: 'var(--bg-input)', border: '1px solid var(--border)',
                color: 'var(--text-primary)', outline: 'none' }} />
            <select value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}
              style={{ padding: '6px 10px', borderRadius: 5, fontSize: 10,
                background: 'var(--bg-input)', border: '1px solid var(--border)',
                color: 'var(--text-muted)', outline: 'none' }}>
              <option value="journeys">Sort: Most Used</option>
              <option value="name">Sort: Name</option>
              <option value="status">Sort: Status</option>
            </select>
          </div>

          {/* Table header */}
          <div style={{ padding: '0 20px', flexShrink: 0 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr 110px 60px 60px 60px 70px',
              gap: 8, padding: '5px 10px', borderRadius: '5px 5px 0 0',
              background: 'var(--bg-input)', fontSize: 8, fontWeight: 800,
              textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
              <span>Asset ID</span><span>Asset Name</span><span>Type</span>
              <span style={{ textAlign: 'center' }}>Journeys</span>
              <span style={{ textAlign: 'center' }}>Markets</span>
              <span style={{ textAlign: 'center' }}>SLA</span>
              <span style={{ textAlign: 'center' }}>Status</span>
            </div>
          </div>

          {/* Table body */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px 16px' }}>
            {filtered.map((asset, idx) => {
              const sm = STATUS_META[asset.status] ?? STATUS_META.live
              return (
                <div key={asset.id} style={{
                  display: 'grid', gridTemplateColumns: '140px 1fr 110px 60px 60px 60px 70px',
                  gap: 8, padding: '9px 10px', alignItems: 'center',
                  background: idx % 2 === 0 ? 'transparent' : 'var(--bg-card2)',
                  borderBottom: '1px solid var(--border-light)',
                  borderRadius: idx % 2 !== 0 ? 4 : 0,
                }}>
                  <span style={{ fontSize: 9, fontFamily: 'monospace', color: '#f97316', fontWeight: 700 }}>
                    {asset.id}
                  </span>
                  <span style={{ fontSize: 10, color: 'var(--text-primary)' }}>
                    {asset.name}
                  </span>
                  <span style={{ fontSize: 9, color: 'var(--text-muted)', padding: '2px 6px',
                    background: 'var(--bg-input)', borderRadius: 3, display: 'inline-block' }}>
                    {asset.type}
                  </span>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      width: 28, height: 20, borderRadius: 10, fontSize: 10, fontWeight: 700,
                      background: 'rgba(76,158,255,0.12)', color: '#4c9eff' }}>
                      {asset.journeys}
                    </div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ height: 4, borderRadius: 2, background: 'var(--bg-input)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 2, width: `${asset.markets / 7 * 100}%`,
                        background: asset.markets === 7 ? '#22c55e' : asset.markets > 4 ? '#4c9eff' : '#eab308' }} />
                    </div>
                    <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>{asset.markets}/7</span>
                  </div>
                  <span style={{ fontSize: 9, textAlign: 'center', color: 'var(--text-muted)' }}>
                    {asset.sla}
                  </span>
                  <div style={{ textAlign: 'center' }}>
                    <Badge label={sm.label} color={sm.color} bg={`${sm.color}18`} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Coverage heatmap tab */}
      {activeTab === 'coverage' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px 20px' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 12 }}>
            Which journeys use which IT systems — shows cross-cutting impact of system changes
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 9 }}>
              <thead>
                <tr>
                  <th style={{ padding: '5px 8px', textAlign: 'left', color: 'var(--text-muted)',
                    fontSize: 8, fontWeight: 700, borderBottom: '1px solid var(--border)', minWidth: 100 }}>
                    Journey ↓ · Asset →
                  </th>
                  {COVERAGE_A.map(a => (
                    <th key={a} style={{ padding: '4px 8px', textAlign: 'center', color: '#f97316',
                      fontSize: 8, fontWeight: 700, borderBottom: '1px solid var(--border)',
                      maxWidth: 60, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {a.replace('CBS-','').replace('CRM-','').replace('OCR-','').replace('IDV-','').replace('KYC-','').replace('SIGN-','').replace('ADDR-','')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COVERAGE_J.map((jId, jIdx) => {
                  const jrn = MOCK_JOURNEYS.find(j => j.id === jId)
                  return (
                    <tr key={jId}>
                      <td style={{ padding: '5px 8px', fontSize: 9, color: 'var(--text-primary)',
                        borderBottom: '1px solid var(--border-light)', whiteSpace: 'nowrap' }}>
                        {jId} {jrn?.name.slice(0,18)}…
                      </td>
                      {COVERAGE_A.map((aId, aIdx) => {
                        const has = hasCoverage(jIdx, aIdx)
                        return (
                          <td key={aId} style={{ padding: '4px 8px', textAlign: 'center',
                            borderBottom: '1px solid var(--border-light)' }}>
                            {has
                              ? <div style={{ width: 16, height: 16, borderRadius: 3, margin: '0 auto',
                                  background: '#f97316', opacity: 0.7 + (jIdx + aIdx) % 4 * 0.075 }} />
                              : <div style={{ width: 16, height: 16, borderRadius: 3, margin: '0 auto',
                                  background: 'var(--bg-input)', opacity: 0.4 }} />
                            }
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 12, fontSize: 9, color: 'var(--text-muted)', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 12, height: 12, borderRadius: 2, background: '#f97316', opacity: 0.8 }} />
              Asset used
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 12, height: 12, borderRadius: 2, background: 'var(--bg-input)' }} />
              Not used
            </div>
            <span>· Darker = higher dependency</span>
          </div>
        </div>
      )}
    </div>
  )
}

// ── 4. Ops Transformation Overview ────────────────────────────────────────────

function OpsTransformView() {
  const PERSONA_ACTIVITY = [
    { persona: 'gsc',        icon: '📋', color: '#4c9eff', label: 'GSC Ops',       activity: '18/50 journeys annotated · 3 batches pending review',    time: '2 hrs ago' },
    { persona: 'market_ops', icon: '🏦', color: '#9a6fff', label: 'Market Ops (SGH)', activity: '2 deviations approved · 1 unjustified flag raised',    time: '4 hrs ago' },
    { persona: 'market_ops', icon: '🏦', color: '#9a6fff', label: 'Market Ops (HK)',  activity: '1 deviation pending review · 6 journeys in analysis',  time: '1 day ago' },
    { persona: 'it',         icon: '🔌', color: '#f97316', label: 'IT Team',       activity: 'CBS-CORE connector updated · 2 new API keys provisioned', time: '6 hrs ago' },
  ]

  const PROGRAMME_KPIs = [
    { label: 'Journeys Annotated',  value: '18', sub: '/ 50 total',  color: '#4c9eff' },
    { label: 'Deviations Reviewed', value: '12', sub: '8 approved · 4 pending', color: '#9a6fff' },
    { label: 'IT Assets Live',      value: '9',  sub: '/ 12 planned', color: '#f97316' },
    { label: 'Sprint Velocity',     value: '14', sub: 'SPs / sprint',  color: '#00d4aa' },
    { label: 'Risk Flags',          value: '3',  sub: 'open',          color: '#ef4444' },
  ]

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '16px 20px' }}>
      <SectionHeader title="Ops Transformation — Programme Overview" icon="🎯" color="#00d4aa"
        sub="Cross-persona activity feed, programme KPIs and team collaboration status" />

      {/* KPI strip */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        {PROGRAMME_KPIs.map(kpi => (
          <StatBox key={kpi.label} label={kpi.label} value={kpi.value} sub={kpi.sub} color={kpi.color} />
        ))}
      </div>

      {/* Two-column layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

        {/* Activity feed */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>
            🕐 Recent Activity
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {PERSONA_ACTIVITY.map((a, i) => (
              <div key={i} style={{ padding: '10px 12px', borderRadius: 7,
                background: 'var(--bg-card2)', border: '1px solid var(--border)',
                borderLeft: `3px solid ${a.color}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <span style={{ fontSize: 13 }}>{a.icon}</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: a.color }}>{a.label}</span>
                  <span style={{ fontSize: 8, color: 'var(--text-muted)', marginLeft: 'auto' }}>{a.time}</span>
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{a.activity}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Collaboration summary */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>
            🤝 Team Personas
          </div>
          {(Object.values(PERSONA_CONFIG) as typeof PERSONA_CONFIG[keyof typeof PERSONA_CONFIG][]).map(cfg => (
            <div key={cfg.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
              borderRadius: 7, background: 'var(--bg-card2)', border: `1px solid var(--border)`,
              marginBottom: 6 }}>
              <span style={{ fontSize: 18 }}>{cfg.icon}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: cfg.color }}>{cfg.label}</div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>{cfg.desc}</div>
              </div>
              <div style={{ fontSize: 8, padding: '3px 8px', borderRadius: 4,
                background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}44`, fontWeight: 700 }}>
                {cfg.views.length} view{cfg.views.length !== 1 ? 's' : ''}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Root export ───────────────────────────────────────────────────────────────
export default function PersonaDashboard() {
  const { persona } = usePersona()

  return (
    <div style={{ height: '100%', overflow: 'hidden' }}>
      {persona === 'gsc'              && <GscView />}
      {persona === 'market_ops'       && <MarketOpsView />}
      {persona === 'it'               && <ItView />}
      {persona === 'ops_transformation' && <OpsTransformView />}
    </div>
  )
}
