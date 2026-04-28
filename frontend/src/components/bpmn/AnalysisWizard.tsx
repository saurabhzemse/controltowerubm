// ── Analysis Wizard ──────────────────────────────────────────────────────────
// Guided 5-step breadcrumb walkthrough:
//   1 → Select Journey   2 → Import BPMN   3 → AI Assessment
//   4 → Insights         5 → Decision Gate

import { useState, useEffect, useCallback, useMemo } from 'react'
import type { ParsedProcess }  from './bpmnParser'
import type { TaxonomyReport } from './taxonomyMatcher'
import { parseBpmnXml }        from './bpmnParser'
import { analyseProcess }      from './taxonomyMatcher'
import { scoreProcess }        from './processScorer'
import { registerToHistory }   from './VersionHistoryPanel'
import { commitSprintPlan }    from './sprintCommitStore'
import type { CommitPayload }  from './sprintCommitStore'
import { addNewCommit }        from './newCommitsStore'
import AgentOrchestrator       from './AgentOrchestrator'
import ReadinessScoreCard      from './ReadinessScoreCard'
import FteSimulatorPanel       from './FteSimulatorPanel'
import ToBeSuggesterPanel      from './ToBeSuggesterPanel'
import CycleTimePanel          from './CycleTimePanel'
import type { DeviationType }  from './processOntology'

const API = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080'

// ── Journey catalogue (50 journeys, grouped) ─────────────────────────────────
const JOURNEY_GROUPS: { category: string; journeys: { id: string; name: string }[] }[] = [
  { category: 'Customer Data', journeys: [
    { id:'J001', name:'Change of Address' },{ id:'J002', name:'Change of Name' },
    { id:'J003', name:'Change of ID Document' },{ id:'J004', name:'Change of Nationality' },
    { id:'J005', name:'Contact Details Update' },{ id:'J006', name:'Date of Birth Correction' },
    { id:'J007', name:'Customer Status Update' },{ id:'J008', name:'Deceased Customer Processing' },
    { id:'J009', name:'Account Closure' },      { id:'J010', name:'Customer Merge / Dedup' },
  ]},
  { category: 'Account Services', journeys: [
    { id:'J011', name:'Account Opening — Retail' },{ id:'J012', name:'Account Opening — Business' },
    { id:'J013', name:'Account Reactivation' },    { id:'J014', name:'Dormant Account Management' },
    { id:'J015', name:'Account Limit Change' },    { id:'J016', name:'Mandate Update' },
    { id:'J017', name:'Signatory Change' },        { id:'J018', name:'Account Freeze / Unfreeze' },
    { id:'J019', name:'Term Deposit Open' },       { id:'J020', name:'Term Deposit Break' },
  ]},
  { category: 'Payments & Cards', journeys: [
    { id:'J021', name:'International Wire Transfer' },{ id:'J022', name:'RTGS / SWIFT Repair' },
    { id:'J023', name:'Direct Debit Setup' },         { id:'J024', name:'Direct Debit Cancel' },
    { id:'J025', name:'Chargeback Processing' },      { id:'J026', name:'Dispute Resolution' },
    { id:'J027', name:'Standing Order Setup' },       { id:'J028', name:'Payment Stop' },
    { id:'J029', name:'Card Replacement' },           { id:'J030', name:'Card Limit Change' },
  ]},
  { category: 'Lending & Investments', journeys: [
    { id:'J031', name:'Beneficiary Add / Amend' },  { id:'J032', name:'Loan Drawdown' },
    { id:'J033', name:'Loan Restructure' },          { id:'J034', name:'Early Redemption' },
    { id:'J035', name:'Card Block / Unblock' },      { id:'J036', name:'Collateral Update' },
    { id:'J037', name:'Overdraft Request' },         { id:'J038', name:'Investment Switch' },
    { id:'J039', name:'Dividend Instruction' },      { id:'J040', name:'Portfolio Rebalance' },
  ]},
  { category: 'Compliance & Risk', journeys: [
    { id:'J041', name:'KYC Refresh' },               { id:'J042', name:'CDD Review' },
    { id:'J043', name:'Sanctions Screening Override'},{ id:'J044', name:'Restriction Management' },
    { id:'J045', name:'PEP Review' },                { id:'J046', name:'AML Alert Disposition' },
    { id:'J047', name:'Regulatory Reporting' },      { id:'J048', name:'Audit Trail Request' },
    { id:'J049', name:'Data Subject Access Request'},{ id:'J050', name:'Right to Erasure' },
  ]},
]
const ALL_JOURNEYS = JOURNEY_GROUPS.flatMap(g => g.journeys)
const MARKETS = ['SGH', 'HK', 'MYH', 'UK', 'HASE', 'MX', 'FD']

// ── Decision options ──────────────────────────────────────────────────────────
type Decision = 'commit' | 'defer' | 'flag' | null
const DECISION_META: Record<NonNullable<Decision>, { label: string; icon: string; color: string; desc: string }> = {
  commit: { label:'Commit to Sprint', icon:'✅', color:'var(--accent-teal)',   desc:'Add to next sprint backlog under the assigned pod' },
  defer:  { label:'Defer',            icon:'⏸', color:'var(--accent-yellow)', desc:'Park for future prioritisation — add to backlog' },
  flag:   { label:'Raise for Review', icon:'⚠️', color:'var(--accent-orange)', desc:'Flag governance concern — requires lead sign-off' },
}

// ── Task Annotation Types ────────────────────────────────────────────────────
// Aligns with CanonicalStep fields from processOntology
export type ExecutionMode = 'manual' | 'semi-automated' | 'automated' | 'system' | ''

export interface TaskAnnotation {
  // ── Operational basics ──────────────────────────────────────────────
  durationValue: string
  durationUnit: 'mins' | 'hours' | 'days'
  executionMode: ExecutionMode
  responsibleTeam: string
  volumePerMonth: string
  errorRate: string
  systems: string         // comma-separated asset names (free text)
  painPoints: string
  // ── Ontology alignment ──────────────────────────────────────────────
  deviationType: DeviationType | ''     // canonical deviation classification
  deviationRationale: string            // required if deviationType is not 'global_standard'
  marketFilter: string                  // comma-separated market codes: HK,UK,SGH…
  channelFilter: string                 // comma-separated: Branch,Mobile,Online,IVR
  screenId: string                      // screen catalogue ID e.g. SCR-0042
  itAssetIds: string                    // comma-separated asset IDs e.g. CBS-CORE,CRM-SF
}
const BLANK_ANNOTATION: TaskAnnotation = {
  durationValue: '', durationUnit: 'mins', executionMode: '',
  responsibleTeam: '', volumePerMonth: '', errorRate: '', systems: '', painPoints: '',
  deviationType: '', deviationRationale: '', marketFilter: '', channelFilter: '',
  screenId: '', itAssetIds: '',
}
const EXEC_META: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  manual:           { label: 'Manual',         color: '#ef4444', bg: 'rgba(239,68,68,0.14)',   icon: '👤' },
  'semi-automated': { label: 'Semi-Automated', color: '#eab308', bg: 'rgba(234,179,8,0.14)',   icon: '⚙' },
  automated:        { label: 'Automated',      color: '#00d4aa', bg: 'rgba(0,212,170,0.14)',   icon: '🤖' },
  system:           { label: 'System',         color: '#4c9eff', bg: 'rgba(76,158,255,0.14)',  icon: '💻' },
  '':               { label: 'Not set',        color: '#6b7280', bg: 'rgba(107,114,128,0.1)', icon: '?' },
}
function defaultExecMode(type: string): ExecutionMode {
  if (type === 'serviceTask') return 'automated'
  if (type === 'userTask') return 'manual'
  if (type.includes('Event')) return 'system'
  return ''
}

// ── Step definitions ──────────────────────────────────────────────────────────
type WizardStep = 1 | 2 | 3 | 4 | 5 | 6
interface StepMeta { n: WizardStep; label: string; shortLabel: string; icon: string }
const STEPS: StepMeta[] = [
  { n:1, icon:'🗺',  label:'Select Journey',         shortLabel:'Journey'  },
  { n:2, icon:'📥', label:'Import BPMN',             shortLabel:'Import'   },
  { n:3, icon:'🔍', label:'Process Flow & Annotate', shortLabel:'Annotate' },
  { n:4, icon:'🤖', label:'AI Assessment',           shortLabel:'Assess'   },
  { n:5, icon:'📊', label:'Insights',                shortLabel:'Insights' },
  { n:6, icon:'✅', label:'Decision',                shortLabel:'Decision' },
]

// ── Sub-components ────────────────────────────────────────────────────────────
function Breadcrumb({
  step, completed, onNav,
}: { step: WizardStep; completed: Set<WizardStep>; onNav: (s: WizardStep) => void }) {
  return (
    <div style={{ display:'flex', alignItems:'center', padding:'10px 20px',
      borderBottom:'1px solid var(--border)', background:'var(--bg-header)',
      flexShrink:0, overflowX:'auto', gap:0 }}>
      {STEPS.map((s, i) => {
        const done    = completed.has(s.n)
        const active  = step === s.n
        const locked  = !done && !active
        const canNav  = done && !active
        return (
          <div key={s.n} style={{ display:'flex', alignItems:'center', gap:0 }}>
            {/* Step pill */}
            <button
              onClick={() => canNav && onNav(s.n)}
              style={{
                display:'flex', alignItems:'center', gap:6,
                padding:'5px 12px', borderRadius:6,
                border: active  ? '1.5px solid var(--accent-blue)'
                       : done   ? '1.5px solid var(--accent-teal)'
                       :          '1.5px solid var(--border)',
                background: active  ? 'rgba(76,158,255,0.1)'
                           : done   ? 'rgba(0,212,170,0.07)'
                           :          'transparent',
                cursor: canNav ? 'pointer' : 'default',
                transition:'all 0.15s', flexShrink:0,
              }}>
              {/* Circle number */}
              <div style={{
                width:20, height:20, borderRadius:'50%', display:'flex',
                alignItems:'center', justifyContent:'center',
                fontSize:10, fontWeight:800, flexShrink:0,
                background: active  ? 'var(--accent-blue)'
                           : done   ? 'var(--accent-teal)'
                           :          'var(--border)',
                color: locked ? 'var(--text-muted)' : '#fff',
              }}>
                {done && !active ? '✓' : s.n}
              </div>
              <span style={{
                fontSize:11, fontWeight: active ? 700 : 400,
                color: active  ? 'var(--accent-blue)'
                      : done   ? 'var(--accent-teal)'
                      :          'var(--text-muted)',
                whiteSpace:'nowrap',
              }}>
                {s.shortLabel}
              </span>
            </button>
            {/* Chevron */}
            {i < STEPS.length - 1 && (
              <span style={{ color:'var(--border)', fontSize:14, margin:'0 4px', flexShrink:0 }}>›</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Step 1: Select Journey ────────────────────────────────────────────────────
function StepSelectJourney({
  journeyId, setJourneyId, market, setMarket, processType, setProcessType, onNext,
}: {
  journeyId: string; setJourneyId: (v:string) => void
  market: string;    setMarket:    (v:string) => void
  processType: string; setProcessType: (v:string) => void
  onNext: () => void
}) {
  const [search, setSearch]   = useState('')
  const [phase,  setPhase]    = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const selectedJourney = ALL_JOURNEYS.find(j => j.id === journeyId)

  useEffect(() => {
    if (!journeyId || !market) { setPhase(null); return }
    setLoading(true)
    fetch(`${API}/api/journey/${journeyId}/summary`)
      .then(r => r.json())
      .then(d => {
        const p = d.phases?.find((ph: { market_code: string; phase: string }) => ph.market_code === market)
        setPhase(p?.phase ?? 'not_started')
        setLoading(false)
      })
      .catch(() => { setPhase(null); setLoading(false) })
  }, [journeyId, market])

  const filtered = ALL_JOURNEYS.filter(j =>
    !search || j.name.toLowerCase().includes(search.toLowerCase()) || j.id.includes(search.toUpperCase())
  )

  const phaseColor: Record<string,string> = {
    live:'var(--accent-teal)', build:'var(--accent-blue)', analysis:'var(--accent-blue)',
    planned:'var(--accent-yellow)', not_started:'var(--text-muted)',
    mvp1_live:'var(--accent-teal)', mvp1_progress:'var(--accent-blue)',
  }

  return (
    <div style={{ flex:1, overflowY:'auto', padding:24, display:'flex', flexDirection:'column', gap:20 }}>
      <StepHeader n={1} title="Select Journey & Market" subtitle="Choose the business process journey and target market you want to analyse." />

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
        {/* Journey picker */}
        <div>
          <Label>Journey</Label>
          <input
            placeholder="Search by name or ID (e.g. J001)…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width:'100%', padding:'7px 10px', borderRadius:5, marginBottom:8,
              background:'var(--bg-input)', border:'1px solid var(--border)',
              color:'var(--text-primary)', fontSize:11, fontFamily:'Inter,sans-serif', outline:'none' }}
          />
          <div style={{ border:'1px solid var(--border)', borderRadius:7, overflow:'hidden',
            maxHeight:280, overflowY:'auto' }}>
            {JOURNEY_GROUPS.map(grp => {
              const items = grp.journeys.filter(j =>
                !search || j.name.toLowerCase().includes(search.toLowerCase()) || j.id.includes(search.toUpperCase())
              )
              if (items.length === 0) return null
              return (
                <div key={grp.category}>
                  <div style={{ padding:'5px 12px', background:'var(--bg-card2)',
                    fontSize:9, fontWeight:800, textTransform:'uppercase',
                    letterSpacing:'0.07em', color:'var(--text-muted)',
                    borderBottom:'1px solid var(--border)' }}>
                    {grp.category}
                  </div>
                  {items.map(j => (
                    <button key={j.id} onClick={() => { setJourneyId(j.id); setSearch('') }}
                      style={{ display:'flex', alignItems:'center', gap:10, width:'100%',
                        padding:'8px 12px', background: journeyId === j.id ? 'rgba(76,158,255,0.1)' : 'var(--bg-card)',
                        border:'none', borderBottom:'1px solid var(--border-light)',
                        cursor:'pointer', textAlign:'left',
                        borderLeft: journeyId === j.id ? '3px solid var(--accent-blue)' : '3px solid transparent' }}>
                      <span style={{ fontFamily:'monospace', fontSize:9, color:'var(--text-muted)',
                        minWidth:34 }}>{j.id}</span>
                      <span style={{ fontSize:11, color: journeyId === j.id ? 'var(--accent-blue)' : 'var(--text-primary)',
                        fontWeight: journeyId === j.id ? 700 : 400 }}>{j.name}</span>
                    </button>
                  ))}
                </div>
              )
            })}
            {filtered.length === 0 && (
              <div style={{ padding:20, textAlign:'center', color:'var(--text-muted)', fontSize:11 }}>No journeys match "{search}"</div>
            )}
          </div>
        </div>

        {/* Right panel: Market + Process type + Status */}
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div>
            <Label>Market</Label>
            <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
              {MARKETS.map(m => (
                <button key={m} onClick={() => setMarket(m)}
                  style={{ padding:'5px 14px', borderRadius:5, fontSize:11, fontWeight:700,
                    cursor:'pointer', border:'1px solid',
                    borderColor: market === m ? 'var(--accent-teal)' : 'var(--border)',
                    background:  market === m ? 'rgba(0,212,170,0.1)' : 'var(--bg-input)',
                    color:       market === m ? 'var(--accent-teal)' : 'var(--text-secondary)',
                  }}>{m}</button>
              ))}
            </div>
          </div>

          <div>
            <Label>Process Type</Label>
            <div style={{ display:'flex', gap:8 }}>
              {(['as_is', 'to_be'] as const).map(pt => (
                <button key={pt} onClick={() => setProcessType(pt)}
                  style={{ flex:1, padding:'7px 12px', borderRadius:5, fontSize:11, fontWeight:700,
                    cursor:'pointer', border:'1px solid',
                    borderColor: processType === pt ? 'var(--accent-purple)' : 'var(--border)',
                    background:  processType === pt ? 'rgba(154,111,255,0.1)' : 'var(--bg-input)',
                    color:       processType === pt ? 'var(--accent-purple)' : 'var(--text-secondary)',
                  }}>
                  {pt === 'as_is' ? '← As-Is (Current)' : '→ To-Be (Target)'}
                </button>
              ))}
            </div>
          </div>

          {/* Context card */}
          {selectedJourney && (
            <div style={{ border:'1px solid var(--border)', borderRadius:8, padding:14,
              background:'var(--bg-card2)' }}>
              <div style={{ fontSize:9, textTransform:'uppercase', fontWeight:800,
                letterSpacing:'0.08em', color:'var(--text-muted)', marginBottom:8 }}>Selected</div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
                <span style={{ fontFamily:'monospace', fontSize:10, background:'var(--bg-input)',
                  color:'var(--accent-blue)', padding:'2px 7px', borderRadius:4,
                  border:'1px solid var(--border)' }}>{selectedJourney.id}</span>
                <span style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)' }}>
                  {selectedJourney.name}
                </span>
              </div>
              <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                <span style={{ fontSize:11, color:'var(--text-secondary)' }}>{market}</span>
                <span style={{ fontSize:10, color:'var(--border)' }}>·</span>
                <span style={{ fontSize:10, fontWeight:700, textTransform:'uppercase',
                  color: phaseColor[phase ?? 'not_started'] ?? 'var(--text-muted)' }}>
                  {loading ? '…' : (phase ?? 'unknown')}
                </span>
                <span style={{ fontSize:10, color:'var(--border)' }}>·</span>
                <span style={{ fontSize:10, color:'var(--text-muted)' }}>
                  {processType === 'as_is' ? 'As-Is process' : 'To-Be target'}
                </span>
              </div>

              {phase === 'live' || phase === 'mvp1_live' ? (
                <div style={{ marginTop:10, padding:'6px 10px', borderRadius:5,
                  background:'rgba(0,212,170,0.07)', border:'1px solid rgba(0,212,170,0.2)',
                  fontSize:10, color:'var(--accent-teal)' }}>
                  ✓ This journey is already live in {market}. Analysing a new version will generate a diff.
                </div>
              ) : phase === 'analysis' || phase === 'build' ? (
                <div style={{ marginTop:10, padding:'6px 10px', borderRadius:5,
                  background:'rgba(76,158,255,0.07)', border:'1px solid rgba(76,158,255,0.2)',
                  fontSize:10, color:'var(--accent-blue)' }}>
                  ⚙ In progress in {market}. Uploading an updated BPMN will enrich the analysis.
                </div>
              ) : (
                <div style={{ marginTop:10, padding:'6px 10px', borderRadius:5,
                  background:'rgba(234,179,8,0.06)', border:'1px solid rgba(234,179,8,0.2)',
                  fontSize:10, color:'var(--accent-yellow)' }}>
                  ○ Not yet started in {market}. This will be a new analysis.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <NextButton disabled={!journeyId || !market} onClick={onNext} label="Next: Import BPMN →" />
    </div>
  )
}

// ── Step 2: Import BPMN ───────────────────────────────────────────────────────
function StepImport({
  journeyId, market, processType,
  parsed, onParsed, onNext, onBack,
}: {
  journeyId: string; market: string; processType: string
  parsed: ParsedProcess | null
  onParsed: (p: ParsedProcess | null, r: TaxonomyReport | null) => void
  onNext: () => void; onBack: () => void
}) {
  const [drag, setDrag]   = useState(false)
  const [error, setError] = useState<string | null>(null)

  const journeyName = ALL_JOURNEYS.find(j => j.id === journeyId)?.name ?? journeyId

  function process(xml: string, fileName: string) {
    setError(null)
    const result = parseBpmnXml(xml, fileName)
    if ('error' in result) { setError(result.error); return }
    const r = analyseProcess(result)
    const score = scoreProcess(result, r)
    registerToHistory(result, r, score.overall)
    onParsed(result, r)
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDrag(false)
    const file = e.dataTransfer.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => process(ev.target?.result as string, file.name)
    reader.readAsText(file)
  }, [process])

  function onFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => process(ev.target?.result as string, file.name)
    reader.readAsText(file)
  }

  function loadSample() {
    fetch('/sample-processes/change-of-address.bpmn')
      .then(r => r.ok ? r.text() : null)
      .then(xml => {
        if (xml) { process(xml, `${journeyId}-sample.bpmn`); return }
        // Fallback to inline sample
        process(SAMPLE_BPMN_XML, `${journeyId}-sample.bpmn`)
      })
      .catch(() => process(SAMPLE_BPMN_XML, `${journeyId}-sample.bpmn`))
  }

  return (
    <div style={{ flex:1, overflowY:'auto', padding:24, display:'flex', flexDirection:'column', gap:20 }}>
      <StepHeader n={2} title="Import BPMN File"
        subtitle={`Upload the ${processType === 'as_is' ? 'as-is' : 'to-be'} BPMN for ${journeyName} · ${market}`} />

      {!parsed ? (
        <>
          {/* Drop zone */}
          <div onDrop={onDrop} onDragOver={e => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            style={{ border:`2px dashed ${drag ? 'var(--accent-blue)' : 'var(--border)'}`,
              borderRadius:10, padding:'40px 30px', textAlign:'center',
              background: drag ? 'rgba(76,158,255,0.04)' : 'var(--bg-card2)',
              transition:'all 0.15s', cursor:'pointer' }}
            onClick={() => document.getElementById('wiz-file-input')?.click()}>
            <div style={{ fontSize:32, marginBottom:10 }}>📂</div>
            <div style={{ color:'var(--text-primary)', fontWeight:700, fontSize:13 }}>
              Drop .bpmn file here or click to browse
            </div>
            <div style={{ color:'var(--text-muted)', fontSize:11, marginTop:4 }}>
              Camunda 7/8 BPMN 2.0 XML files accepted
            </div>
            <input id="wiz-file-input" type="file" accept=".bpmn,.xml" onChange={onFileInput}
              style={{ display:'none' }} />
          </div>

          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            <div style={{ flex:1, height:1, background:'var(--border)' }} />
            <span style={{ color:'var(--text-muted)', fontSize:10 }}>or</span>
            <div style={{ flex:1, height:1, background:'var(--border)' }} />
          </div>

          <button onClick={loadSample}
            style={{ padding:'10px 20px', borderRadius:7, fontSize:11, fontWeight:700,
              cursor:'pointer', border:'1px solid var(--border)',
              background:'var(--bg-input)', color:'var(--text-secondary)',
              display:'flex', alignItems:'center', gap:8, alignSelf:'center' }}>
            🧪 Load sample BPMN for {journeyName}
          </button>

          {error && (
            <div style={{ padding:'10px 14px', borderRadius:6, background:'rgba(239,68,68,0.08)',
              border:'1px solid rgba(239,68,68,0.25)', color:'var(--red)', fontSize:11 }}>
              ✕ {error}
            </div>
          )}
        </>
      ) : (
        /* Parsed summary */
        <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
          <div style={{ padding:16, borderRadius:8, background:'rgba(0,212,170,0.05)',
            border:'1px solid rgba(0,212,170,0.2)' }}>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
              <span style={{ fontSize:16 }}>✅</span>
              <span style={{ color:'var(--accent-teal)', fontWeight:700, fontSize:13 }}>
                BPMN parsed successfully
              </span>
              <span style={{ marginLeft:'auto', fontSize:10, color:'var(--text-muted)' }}>{parsed.fileName}</span>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10 }}>
              {[
                { label:'Process ID',  value: parsed.id?.substring(0,18) ?? '—' },
                { label:'Total Tasks', value: String(parsed.tasks.length) },
                { label:'Lanes',       value: String(new Set(parsed.tasks.map(t => t.lane).filter(Boolean)).size) },
                { label:'Service Tasks', value: String(parsed.tasks.filter(t => t.type === 'serviceTask').length) },
              ].map(s => (
                <div key={s.label} style={{ textAlign:'center', padding:'8px 4px',
                  background:'var(--bg-card2)', borderRadius:6, border:'1px solid var(--border-light)' }}>
                  <div style={{ fontSize:16, fontWeight:800, color:'var(--text-primary)' }}>{s.value}</div>
                  <div style={{ fontSize:9, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.05em' }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>
          <button onClick={() => onParsed(null as unknown as ParsedProcess, null as unknown as TaxonomyReport)}
            style={{ padding:'6px 14px', borderRadius:5, fontSize:10, cursor:'pointer',
              border:'1px solid var(--border)', background:'transparent',
              color:'var(--text-muted)', alignSelf:'flex-start' }}>
            ↺ Upload a different file
          </button>
        </div>
      )}

      <div style={{ display:'flex', gap:10, marginTop:'auto', paddingTop:8 }}>
        <BackButton onClick={onBack} />
        <NextButton disabled={!parsed} onClick={onNext} label="Next: Annotate Process →" style={{ flex:1 }} />
      </div>
    </div>
  )
}

// ── Flow Layout Helpers ─────────────────────────────────────────────────────
function bfsLevels(parsed: ParsedProcess): Map<string, number> {
  const outMap = new Map<string, string[]>()
  for (const f of parsed.flows) {
    if (!outMap.has(f.sourceRef)) outMap.set(f.sourceRef, [])
    outMap.get(f.sourceRef)!.push(f.targetRef)
  }
  const levels = new Map<string, number>()
  const starts = parsed.tasks.filter(t => t.type === 'startEvent').map(t => t.id)
  const seeds: string[] = starts.length > 0 ? starts : parsed.tasks[0] ? [parsed.tasks[0].id] : []
  const queue: [string, number][] = seeds.map(id => [id, 0])
  const visited = new Set<string>()
  while (queue.length) {
    const [id, level] = queue.shift()!
    if (visited.has(id)) continue; visited.add(id)
    levels.set(id, level)
    for (const n of outMap.get(id) ?? []) if (!visited.has(n)) queue.push([n, level + 1])
  }
  parsed.tasks.forEach((t, i) => { if (!levels.has(t.id)) levels.set(t.id, i) })
  return levels
}

function layoutTasks(parsed: ParsedProcess) {
  const rawLevels = bfsLevels(parsed)
  const laneOrder: string[] = parsed.lanes.length > 0
    ? parsed.lanes.map(l => l.name)
    : [...new Set(parsed.tasks.map(t => t.lane ?? 'Unknown').filter(Boolean))]
  // Deconflict: within each lane, bump tasks that share the same column slot
  const occupancy = new Map<string, Set<number>>()
  const levels = new Map<string, number>()
  const sorted = [...parsed.tasks].sort((a, b) => (rawLevels.get(a.id) ?? 0) - (rawLevels.get(b.id) ?? 0))
  for (const task of sorted) {
    const lane = task.lane ?? 'Unknown'
    if (!occupancy.has(lane)) occupancy.set(lane, new Set())
    const occupied = occupancy.get(lane)!
    let col = rawLevels.get(task.id) ?? 0
    while (occupied.has(col)) col++
    occupied.add(col)
    levels.set(task.id, col)
  }
  const maxLevel = Math.max(...Array.from(levels.values()), 0)
  return { laneOrder, levels, maxLevel }
}

// ── Process Flow Diagram (SVG swimlane) ───────────────────────────────────────
const TW = 130, TH = 44, COL_W = 158, LANE_H = 88, LLABEL_W = 112, SVG_HDR = 24

function ProcessFlowDiagram({ parsed, annotations, selectedId, onSelect }: {
  parsed: ParsedProcess
  annotations: Record<string, TaskAnnotation>
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const { laneOrder, levels, maxLevel } = useMemo(() => layoutTasks(parsed), [parsed])
  const numLanes = Math.max(laneOrder.length, 1)
  const svgW = LLABEL_W + (maxLevel + 1) * COL_W + 24
  const svgH = SVG_HDR + numLanes * LANE_H

  const pos = new Map<string, { cx: number; cy: number }>()
  for (const t of parsed.tasks) {
    const laneIdx = laneOrder.indexOf(t.lane ?? 'Unknown')
    const col = levels.get(t.id) ?? 0
    pos.set(t.id, {
      cx: LLABEL_W + col * COL_W + COL_W / 2,
      cy: SVG_HDR + Math.max(laneIdx, 0) * LANE_H + LANE_H / 2,
    })
  }

  const isEv  = (tp: string) => tp.includes('Event')
  const isGw  = (tp: string) => tp.includes('Gateway')
  const halfW = (tp: string) => isEv(tp) ? 18 : isGw(tp) ? 20 : TW / 2

  return (
    <div style={{ overflowX: 'auto', overflowY: 'hidden', flexShrink: 0, paddingBottom: 4 }}>
      <svg width={svgW} height={svgH} style={{ display: 'block', fontFamily: 'Inter,sans-serif', userSelect: 'none' }}>
        <defs>
          <marker id="wiz-arr" markerWidth={6} markerHeight={6} refX={5} refY={3} orient="auto">
            <path d="M 0 0 L 6 3 L 0 6 Z" fill="#555" />
          </marker>
        </defs>

        {/* Lane bands */}
        {laneOrder.map((lane, i) => (
          <g key={lane}>
            <rect x={0} y={SVG_HDR + i * LANE_H} width={svgW} height={LANE_H}
              fill={i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.07)'}
              stroke="rgba(255,255,255,0.06)" strokeWidth={0.5} />
            <rect x={0} y={SVG_HDR + i * LANE_H} width={LLABEL_W} height={LANE_H}
              fill="rgba(0,0,0,0.18)" />
            <text x={10} y={SVG_HDR + i * LANE_H + LANE_H / 2}
              fill="#888" fontSize={9} fontWeight={700}
              dominantBaseline="middle" letterSpacing={0.5}>
              {lane.length > 14 ? lane.slice(0, 13) + '…' : lane}
            </text>
          </g>
        ))}

        {/* Header */}
        <rect x={0} y={0} width={svgW} height={SVG_HDR} fill="rgba(0,0,0,0.3)" />
        <text x={LLABEL_W + 10} y={SVG_HDR / 2} fill="#666"
          fontSize={8} fontWeight={800} dominantBaseline="middle" letterSpacing={1}>PROCESS FLOW
        </text>

        {/* Flow arrows */}
        {parsed.flows.map(f => {
          const src = pos.get(f.sourceRef)
          const dst = pos.get(f.targetRef)
          if (!src || !dst) return null
          const srcType = parsed.tasks.find(t => t.id === f.sourceRef)?.type ?? ''
          const dstType = parsed.tasks.find(t => t.id === f.targetRef)?.type ?? ''
          const x1 = src.cx + halfW(srcType)
          const x2 = dst.cx - halfW(dstType)
          const spread = Math.max(18, Math.abs(x2 - x1) * 0.4)
          const cp1x = x1 + spread, cp2x = x2 - spread
          const d = `M ${x1} ${src.cy} C ${cp1x} ${src.cy} ${cp2x} ${dst.cy} ${x2} ${dst.cy}`
          return (
            <path key={f.id} d={d} fill="none" stroke="#444" strokeWidth={1.2}
              markerEnd="url(#wiz-arr)" />
          )
        })}

        {/* Task nodes */}
        {parsed.tasks.map(task => {
          const p = pos.get(task.id)
          if (!p) return null
          const ann  = annotations[task.id]
          const mode = ann?.executionMode || defaultExecMode(task.type)
          const meta = EXEC_META[mode] ?? EXEC_META['']
          const sel  = selectedId === task.id
          const hasAnn = !!(ann?.executionMode || ann?.durationValue)
          const tp   = task.type

          return (
            <g key={task.id} onClick={() => onSelect(task.id)}
              style={{ cursor: 'pointer' }}>
              {isEv(tp) ? (
                <circle cx={p.cx} cy={p.cy} r={18}
                  fill={sel ? meta.bg : 'rgba(30,30,40,0.9)'}
                  stroke={sel ? meta.color : hasAnn ? meta.color : '#444'}
                  strokeWidth={sel ? 2 : 1.5} />
              ) : isGw(tp) ? (
                <polygon
                  points={`${p.cx},${p.cy-21} ${p.cx+21},${p.cy} ${p.cx},${p.cy+21} ${p.cx-21},${p.cy}`}
                  fill={sel ? 'rgba(76,158,255,0.15)' : 'rgba(30,30,40,0.9)'}
                  stroke={sel ? '#4c9eff' : '#444'} strokeWidth={sel ? 2 : 1.5} />
              ) : (
                <rect x={p.cx - TW/2} y={p.cy - TH/2} width={TW} height={TH} rx={6}
                  fill={sel ? meta.bg : 'rgba(28,28,38,0.95)'}
                  stroke={sel ? meta.color : hasAnn ? meta.color : '#444'}
                  strokeWidth={sel ? 2 : 1.5} />
              )}
              {/* Annotated pip */}
              {hasAnn && (
                <circle cx={p.cx + (isEv(tp) ? 14 : TW/2-5)} cy={p.cy - (isEv(tp) ? 14 : TH/2-5)}
                  r={4.5} fill={meta.color} />
              )}
              {/* Labels */}
              {!isEv(tp) && !isGw(tp) && (
                <>
                  <text x={p.cx} y={p.cy - 5} textAnchor="middle"
                    fill="#e0e0e0" fontSize={9} fontWeight={600} dominantBaseline="middle">
                    {(task.name ?? task.id).length > 17
                      ? (task.name ?? task.id).slice(0, 16) + '…'
                      : (task.name ?? task.id)}
                  </text>
                  <text x={p.cx} y={p.cy + 9} textAnchor="middle"
                    fill={ann?.executionMode ? meta.color : '#666'} fontSize={8} dominantBaseline="middle">
                    {ann?.executionMode
                      ? (ann.durationValue ? `${meta.label} · ${ann.durationValue}${ann.durationUnit[0]}` : meta.label)
                      : tp.replace('Task','').replace('Event','').toLowerCase()}
                  </text>
                </>
              )}
              {isEv(tp) && (
                <text x={p.cx} y={p.cy + 26} textAnchor="middle" fill="#666" fontSize={8}>
                  {(task.name ?? '').slice(0, 13)}
                </text>
              )}
              {isGw(tp) && (
                <text x={p.cx} y={p.cy + 30} textAnchor="middle" fill="#666" fontSize={8}>
                  {(task.name ?? '').slice(0, 13)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ── Step 3: Process Flow & Annotate ──────────────────────────────────────────
function StepAnnotate({
  parsed, annotations, onAnnotations, onNext, onBack,
}: {
  parsed: ParsedProcess
  annotations: Record<string, TaskAnnotation>
  onAnnotations: (a: Record<string, TaskAnnotation>) => void
  onNext: () => void
  onBack: () => void
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    parsed.tasks.find(t => !t.type.includes('Event') && !t.type.includes('Gateway'))?.id
      ?? parsed.tasks[0]?.id ?? null
  )

  const actionable = parsed.tasks.filter(
    t => !t.type.includes('Event') && !t.type.includes('Gateway') && t.type !== 'unknown'
  )
  const annotatedCount = actionable.filter(t => {
    const a = annotations[t.id]
    return a && (a.executionMode || a.durationValue)
  }).length

  const selectedTask = parsed.tasks.find(t => t.id === selectedId)
  const selectedAnn: TaskAnnotation = { ...BLANK_ANNOTATION, ...annotations[selectedId ?? ''] }

  function update(field: keyof TaskAnnotation, value: string) {
    if (!selectedId) return
    onAnnotations({ ...annotations, [selectedId]: { ...selectedAnn, [field]: value } })
  }

  function autoDetect() {
    const next = { ...annotations }
    for (const t of actionable) {
      if (!next[t.id]?.executionMode) {
        next[t.id] = { ...BLANK_ANNOTATION, ...next[t.id], executionMode: defaultExecMode(t.type) }
      }
    }
    onAnnotations(next)
  }

  const taskIcon = (type: string) =>
    type === 'startEvent' ? '▶' : type === 'endEvent' ? '⏹'
    : type.includes('Gateway') ? '◇'
    : type === 'serviceTask' ? '⚙' : type === 'userTask' ? '👤' : '▭'

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Header bar */}
      <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)', flexShrink: 0,
        display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <StepHeader n={3} title="Process Flow & Annotations"
          subtitle="Review the visualised process and enrich each step with operational data — time, execution mode, volumes, pain points." inline />
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
            {annotatedCount}/{actionable.length} annotated
          </span>
          <div style={{ width: 72, height: 5, borderRadius: 4, background: 'var(--bg-input)', overflow: 'hidden' }}>
            <div style={{ height: '100%', borderRadius: 4, background: 'var(--accent-teal)', transition: 'width 0.3s',
              width: actionable.length > 0 ? `${(annotatedCount / actionable.length) * 100}%` : '0%' }} />
          </div>
          <button onClick={autoDetect}
            style={{ padding: '4px 10px', borderRadius: 5, fontSize: 9, fontWeight: 700, cursor: 'pointer',
              border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text-muted)',
              whiteSpace: 'nowrap' }}>
            ⚡ Auto-detect
          </button>
        </div>
      </div>

      {/* Flow diagram */}
      <div style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-card2)', flexShrink: 0, padding: '10px 0 6px 0' }}>
        <ProcessFlowDiagram
          parsed={parsed} annotations={annotations}
          selectedId={selectedId} onSelect={setSelectedId} />
      </div>

      {/* Task list + annotation form */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>

        {/* Task sidebar */}
        <div style={{ width: 210, borderRight: '1px solid var(--border)', overflowY: 'auto',
          flexShrink: 0, background: 'var(--bg-card2)' }}>
          <div style={{ padding: '6px 12px', fontSize: 9, fontWeight: 800,
            textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)',
            borderBottom: '1px solid var(--border)' }}>Steps</div>
          {parsed.tasks.map(task => {
            const ann  = annotations[task.id]
            const mode = ann?.executionMode || (ann ? '' : defaultExecMode(task.type))
            const meta = EXEC_META[mode] ?? EXEC_META['']
            const hasAnn = !!(ann?.executionMode || ann?.durationValue)
            return (
              <button key={task.id} onClick={() => setSelectedId(task.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                  padding: '7px 12px', textAlign: 'left', cursor: 'pointer',
                  background: selectedId === task.id ? 'rgba(76,158,255,0.1)' : 'transparent',
                  border: 'none', borderBottom: '1px solid var(--border-light)',
                  borderLeft: selectedId === task.id ? '3px solid var(--accent-blue)' : '3px solid transparent' }}>
                <span style={{ fontSize: 11 }}>{taskIcon(task.type)}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    fontWeight: selectedId === task.id ? 700 : 400,
                    color: selectedId === task.id ? 'var(--accent-blue)' : 'var(--text-primary)' }}>
                    {task.name || task.id}
                  </div>
                  {hasAnn && (
                    <div style={{ fontSize: 8, color: meta.color, marginTop: 1 }}>
                      {meta.label}{ann?.durationValue ? ` · ${ann.durationValue}${ann.durationUnit[0]}` : ''}
                    </div>
                  )}
                </div>
                {hasAnn
                  ? <div style={{ width: 6, height: 6, borderRadius: '50%', background: meta.color, flexShrink: 0 }} />
                  : <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--border)', flexShrink: 0 }} />
                }
              </button>
            )
          })}
        </div>

        {/* Annotation form */}
        {selectedTask ? (
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Task title */}
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 5 }}>
                {selectedTask.name || selectedTask.id}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 3,
                  background: 'var(--bg-input)', border: '1px solid var(--border)',
                  color: 'var(--text-muted)', fontFamily: 'monospace' }}>{selectedTask.type}</span>
                {selectedTask.lane && (
                  <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 3,
                    background: 'var(--bg-input)', border: '1px solid var(--border)',
                    color: 'var(--text-muted)' }}>{selectedTask.lane}</span>
                )}
                {selectedTask.zeebeTaskType && (
                  <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 3,
                    background: 'rgba(154,111,255,0.1)', border: '1px solid rgba(154,111,255,0.3)',
                    color: 'var(--accent-purple)', fontFamily: 'monospace' }}>{selectedTask.zeebeTaskType}</span>
                )}
              </div>
            </div>

            {/* Execution mode */}
            <div>
              <Label>Execution Mode</Label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(['manual', 'semi-automated', 'automated', 'system'] as ExecutionMode[]).map(mode => {
                  const m = EXEC_META[mode]
                  const active = selectedAnn.executionMode === mode
                  return (
                    <button key={mode} onClick={() => update('executionMode', active ? '' : mode)}
                      style={{ padding: '5px 12px', borderRadius: 5, fontSize: 10,
                        fontWeight: active ? 700 : 400, cursor: 'pointer', border: '1px solid',
                        borderColor: active ? m.color : 'var(--border)',
                        background: active ? m.bg : 'var(--bg-input)',
                        color: active ? m.color : 'var(--text-secondary)',
                        display: 'flex', alignItems: 'center', gap: 5 }}>
                      <span style={{ fontSize: 13 }}>{m.icon}</span>{m.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Duration */}
            <div>
              <Label>Time Taken per Instance</Label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input type="number" min={0} placeholder="e.g. 15"
                  value={selectedAnn.durationValue}
                  onChange={e => update('durationValue', e.target.value)}
                  style={{ width: 90, padding: '6px 10px', borderRadius: 5,
                    background: 'var(--bg-input)', border: '1px solid var(--border)',
                    color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif', outline: 'none' }} />
                <div style={{ display: 'flex', gap: 4 }}>
                  {(['mins', 'hours', 'days'] as const).map(unit => (
                    <button key={unit} onClick={() => update('durationUnit', unit)}
                      style={{ padding: '5px 10px', borderRadius: 4, fontSize: 10, cursor: 'pointer',
                        border: '1px solid',
                        borderColor: selectedAnn.durationUnit === unit ? 'var(--accent-blue)' : 'var(--border)',
                        background: selectedAnn.durationUnit === unit ? 'rgba(76,158,255,0.1)' : 'var(--bg-input)',
                        color: selectedAnn.durationUnit === unit ? 'var(--accent-blue)' : 'var(--text-secondary)' }}>
                      {unit}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Volume + Error rate */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <Label>Monthly Volume</Label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="number" min={0} placeholder="e.g. 500"
                    value={selectedAnn.volumePerMonth}
                    onChange={e => update('volumePerMonth', e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                      background: 'var(--bg-input)', border: '1px solid var(--border)',
                      color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                      outline: 'none', boxSizing: 'border-box' }} />
                  <span style={{ fontSize: 9, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>/mo</span>
                </div>
              </div>
              <div>
                <Label>Exception / Error Rate</Label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="number" min={0} max={100} placeholder="e.g. 5"
                    value={selectedAnn.errorRate}
                    onChange={e => update('errorRate', e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                      background: 'var(--bg-input)', border: '1px solid var(--border)',
                      color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                      outline: 'none', boxSizing: 'border-box' }} />
                  <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>%</span>
                </div>
              </div>
            </div>

            {/* Responsible team */}
            <div>
              <Label>Responsible Team / Owner</Label>
              <input placeholder="e.g. Operations Team, KYC Ops, Technology…"
                value={selectedAnn.responsibleTeam}
                onChange={e => update('responsibleTeam', e.target.value)}
                style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                  background: 'var(--bg-input)', border: '1px solid var(--border)',
                  color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                  outline: 'none', boxSizing: 'border-box' }} />
            </div>

            {/* Systems */}
            <div>
              <Label>Systems / Tools Used</Label>
              <input placeholder="e.g. Core Banking, Salesforce, SharePoint, Email…"
                value={selectedAnn.systems}
                onChange={e => update('systems', e.target.value)}
                style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                  background: 'var(--bg-input)', border: '1px solid var(--border)',
                  color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                  outline: 'none', boxSizing: 'border-box' }} />
            </div>

            {/* Deviation classification (ontology) */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <div style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase',
                letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 10 }}>
                □ Process Governance
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <Label>Deviation Type</Label>
                  <select
                    value={selectedAnn.deviationType}
                    onChange={e => update('deviationType', e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                      background: 'var(--bg-input)', border: '1px solid var(--border)',
                      color: 'var(--text-primary)', fontSize: 11, outline: 'none' }}>
                    <option value="">Not set</option>
                    <option value="global_standard">🌐 Global Standard</option>
                    <option value="system_variant">🔧 System Variant (same intent, diff system)</option>
                    <option value="justified_market">✅ Justified Market Deviation</option>
                    <option value="unjustified">⚠️ Unjustified Divergence</option>
                    <option value="pending_review">🔍 Pending Review</option>
                  </select>
                </div>
                <div>
                  <Label>Screen ID</Label>
                  <input placeholder="e.g. SCR-0042"
                    value={selectedAnn.screenId}
                    onChange={e => update('screenId', e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                      background: 'var(--bg-input)', border: '1px solid var(--border)',
                      color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                      outline: 'none', boxSizing: 'border-box' }} />
                </div>
              </div>

              {selectedAnn.deviationType && selectedAnn.deviationType !== 'global_standard' && (
                <div style={{ marginBottom: 12 }}>
                  <Label>Deviation Rationale {selectedAnn.deviationType === 'unjustified' ? '⚠️ required' : '(optional)'}</Label>
                  <input placeholder="Explain why this step differs from the global standard…"
                    value={selectedAnn.deviationRationale}
                    onChange={e => update('deviationRationale', e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                      background: selectedAnn.deviationType === 'unjustified' ? 'rgba(239,68,68,0.06)' : 'var(--bg-input)',
                      border: '1px solid',
                      borderColor: selectedAnn.deviationType === 'unjustified' ? 'rgba(239,68,68,0.4)' : 'var(--border)',
                      color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                      outline: 'none', boxSizing: 'border-box' }} />
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <Label>Market Filter (leave blank = all)</Label>
                  <input placeholder="e.g. HK, UK, SGH"
                    value={selectedAnn.marketFilter}
                    onChange={e => update('marketFilter', e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                      background: 'var(--bg-input)', border: '1px solid var(--border)',
                      color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                      outline: 'none', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <Label>Channel Filter (leave blank = all)</Label>
                  <input placeholder="e.g. Branch, Mobile, Online"
                    value={selectedAnn.channelFilter}
                    onChange={e => update('channelFilter', e.target.value)}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 5,
                      background: 'var(--bg-input)', border: '1px solid var(--border)',
                      color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                      outline: 'none', boxSizing: 'border-box' }} />
                </div>
              </div>
            </div>

            {/* Pain points */}
            <div>
              <Label>Pain Points / Notes</Label>
              <textarea rows={3}
                placeholder="Known bottlenecks, manual workarounds, data quality issues, SLA pressure…"
                value={selectedAnn.painPoints}
                onChange={e => update('painPoints', e.target.value)}
                style={{ width: '100%', padding: '6px 10px', borderRadius: 5, resize: 'vertical',
                  background: 'var(--bg-input)', border: '1px solid var(--border)',
                  color: 'var(--text-primary)', fontSize: 11, fontFamily: 'Inter,sans-serif',
                  outline: 'none', boxSizing: 'border-box' }} />
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--text-muted)', fontSize: 12 }}>
            ← Select a task from the list to annotate it
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{ padding: '8px 20px', borderTop: '1px solid var(--border)', flexShrink: 0,
        display: 'flex', gap: 8, alignItems: 'center' }}>
        <BackButton onClick={onBack} />
        <span style={{ flex: 1, fontSize: 10, color: 'var(--text-muted)', textAlign: 'center' }}>
          Annotation is optional — all data feeds the AI assessment
        </span>
        <NextButton onClick={onNext} label="Run AI Assessment →" />
      </div>
    </div>
  )
}

// ── Step 4: AI Assessment ─────────────────────────────────────────────────────
function StepAssess({
  parsed, report, market, onNext, onBack,
}: {
  parsed: ParsedProcess; report: TaxonomyReport
  market: string; onNext: () => void; onBack: () => void
}) {
  return (
    <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column', gap:0 }}>
      <div style={{ padding:'12px 20px', borderBottom:'1px solid var(--border)', flexShrink:0 }}>
        <StepHeader n={4} title="AI Assessment" subtitle="ARIA · FORGE · NEXUS agent chain analyses your process and generates recommendations." inline />
      </div>
      <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column', position:'relative' }}>
        <AgentOrchestrator parsed={parsed} report={report}
          onSwitchToManual={() => {}} marketCode={market} />
        {/* Floating next button when user has scrolled through results */}
        <div style={{ position:'absolute', bottom:16, right:20, zIndex:10 }}>
          <NextButton onClick={onNext} label="View Insights →"
            style={{ boxShadow:'0 4px 16px rgba(0,0,0,0.35)' }} />
        </div>
      </div>
      <div style={{ padding:'8px 20px', borderTop:'1px solid var(--border)', flexShrink:0,
        display:'flex', gap:8 }}>
        <BackButton onClick={onBack} />
      </div>
    </div>
  )
}

// ── Step 5: Insights ──────────────────────────────────────────────────────────
type InsightTab = 'score' | 'fte' | 'tobe' | 'cycle'
const INSIGHT_TABS: { id: InsightTab; label: string; icon: string }[] = [
  { id:'score', label:'Readiness Score', icon:'🏆' },
  { id:'fte',   label:'FTE Impact',      icon:'💰' },
  { id:'tobe',  label:'To-Be Preview',   icon:'✨' },
  { id:'cycle', label:'Cycle Time',      icon:'⏱' },
]

function StepInsights({
  parsed, report, onNext, onBack,
}: {
  parsed: ParsedProcess; report: TaxonomyReport
  onNext: () => void; onBack: () => void
}) {
  const [tab, setTab] = useState<InsightTab>('score')
  const score = scoreProcess(parsed, report)

  return (
    <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column' }}>
      {/* Summary bar */}
      <div style={{ padding:'10px 20px', borderBottom:'1px solid var(--border)',
        flexShrink:0, display:'flex', gap:16, flexWrap:'wrap', alignItems:'center' }}>
        <StepHeader n={5} title="Insights" inline />
        <div style={{ display:'flex', gap:12, marginLeft:16 }}>
          {[
            { label:'Readiness',  value:`${score.overall}/100`, color:'var(--accent-blue)' },
            { label:'Tasks',      value:String(parsed.tasks.length), color:'var(--text-primary)' },
            { label:'Automate',   value:`${parsed.tasks.filter(t => t.type === 'serviceTask').length}`, color:'var(--accent-teal)' },
            { label:'Catalogue ✓',value:`${report.summary.linked}`, color:'var(--accent-purple)' },
          ].map(s => (
            <div key={s.label} style={{ textAlign:'center' }}>
              <div style={{ fontSize:17, fontWeight:800, color:s.color, lineHeight:1 }}>{s.value}</div>
              <div style={{ fontSize:9, color:'var(--text-muted)', textTransform:'uppercase' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tab bar */}
      <div style={{ display:'flex', borderBottom:'1px solid var(--border)', flexShrink:0,
        padding:'0 20px', background:'var(--bg-card2)' }}>
        {INSIGHT_TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ padding:'7px 14px', fontSize:11, fontWeight: tab === t.id ? 700 : 400,
              background:'transparent', border:'none', cursor:'pointer',
              borderBottom: tab === t.id ? '2px solid var(--accent-blue)' : '2px solid transparent',
              color: tab === t.id ? 'var(--accent-blue)' : 'var(--text-secondary)',
              display:'flex', alignItems:'center', gap:5 }}>
            <span>{t.icon}</span>{t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column' }}>
        {tab === 'score' && (
          <div style={{ flex:1, overflowY:'auto' }}>
            <ReadinessScoreCard score={score} />
          </div>
        )}
        {tab === 'fte'   && <FteSimulatorPanel parsed={parsed} />}
        {tab === 'tobe'  && <ToBeSuggesterPanel parsed={parsed} report={report} />}
        {tab === 'cycle' && <CycleTimePanel parsed={parsed} />}
      </div>

      <div style={{ padding:'8px 20px', borderTop:'1px solid var(--border)', flexShrink:0,
        display:'flex', gap:8 }}>
        <BackButton onClick={onBack} />
        <NextButton onClick={onNext} label="Go to Decision →" style={{ flex:1 }} />
      </div>
    </div>
  )
}

// ── Step 5: Decision Gate ─────────────────────────────────────────────────────
const CURRENT_SPRINT_IDX = 2  // Mar 2026 sprint index (matches SprintRoadmap)

function StepDecision({
  journeyId, market, processType, parsed, report, onBack, onRestart,
}: {
  journeyId: string; market: string; processType: string
  parsed: ParsedProcess; report: TaxonomyReport
  onBack: () => void; onRestart: () => void
}) {
  const [decision,     setDecision]     = useState<Decision>(null)
  const [committing,   setCommitting]   = useState(false)
  const [commitDone,   setCommitDone]   = useState(false)
  const [commitError,  setCommitError]  = useState<string | null>(null)
  const score = scoreProcess(parsed, report)
  const journeyName = ALL_JOURNEYS.find(j => j.id === journeyId)?.name ?? journeyId

  // FTE estimate: automated tasks × 12 min/transaction ÷ 9000 min/FTE-month × 500 transactions/month
  const automatedTasks = parsed.tasks.filter(t => t.type === 'serviceTask').length
  const fteMonthly = Math.round((automatedTasks * 12 * 500) / 9000 * 10) / 10
  const sprintEnd  = CURRENT_SPRINT_IDX + Math.max(2, Math.round(parsed.tasks.length / 4))

  const recommendation: Decision =
    score.overall >= 70 ? 'commit' : score.overall >= 45 ? 'defer' : 'flag'

  async function confirm() {
    if (!decision) return
    if (decision === 'commit') {
      setCommitting(true)
      setCommitError(null)
      try {
        const payload: CommitPayload = {
          journey_id:   journeyId,
          journey_name: journeyName,
          process_name: parsed.name ?? parsed.id,
          market,
          pod:          'Pod-Alpha',
          items: parsed.tasks
            .filter(t => ['userTask','serviceTask','subProcess','callActivity','task'].includes(t.type))
            .map((t, idx) => ({
              task_id:            t.id,
              task_title:         t.name ?? t.id,
              task_type:          t.type === 'serviceTask' ? 'automate' : 'check',
              priority:           idx < 3 ? 'P1' : idx < 6 ? 'P2' : 'P3',
              mvp_phase:          1,
              sprint_start_idx:   CURRENT_SPRINT_IDX,
              sprint_end_idx:     sprintEnd,
              fte_saving_monthly: t.type === 'serviceTask' ? Math.round(fteMonthly / Math.max(automatedTasks,1) * 100) / 100 : 0,
              zeebe_job_type:     t.zeebeTaskType ?? undefined,
            })),
        }
        await commitSprintPlan(payload).catch(() => null)  // degrade gracefully if API offline
        addNewCommit({
          journeyId,
          journeyName,
          market,
          pod:         'Pod-Alpha',
          processName: parsed.name ?? parsed.id,
          sprintStart: CURRENT_SPRINT_IDX,
          sprintEnd,
          fteMonthly,
          itemCount:   payload.items.length,
          committedAt: new Date().toISOString(),
        })
      } catch (e: unknown) {
        setCommitError(e instanceof Error ? e.message : 'Commit failed')
        setCommitting(false)
        return
      }
    }
    setCommitting(false)
    setCommitDone(true)
  }

  if (commitDone && decision) {
    const meta = DECISION_META[decision]
    const isCommit = decision === 'commit'
    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center',
        justifyContent:'center', gap:0, padding:40 }}>
        <div style={{ fontSize:52, marginBottom:12 }}>{meta.icon}</div>
        <div style={{ fontSize:20, fontWeight:800, color:'var(--text-primary)', marginBottom:6 }}>
          {isCommit ? 'Committed to Sprint!' : decision === 'defer' ? 'Added to Backlog' : 'Flagged for Review'}
        </div>
        <div style={{ fontSize:12, color:'var(--text-secondary)', textAlign:'center', maxWidth:400, lineHeight:1.7, marginBottom:20 }}>
          {isCommit
            ? `${journeyName} (${market}) has been added to the sprint backlog starting sprint ${CURRENT_SPRINT_IDX + 1}. The Sprint Roadmap and FTE projection will now reflect this commitment.`
            : decision === 'defer'
            ? `${journeyName} (${market}) has been deferred for future prioritisation.`
            : `${journeyName} (${market}) has been flagged for governance review before progressing.`
          }
        </div>

        {/* Commit details card */}
        {isCommit && (
          <div style={{ border:'1px solid rgba(0,212,170,0.3)', borderRadius:10,
            background:'rgba(0,212,170,0.05)', padding:'16px 24px', marginBottom:20,
            minWidth:320, maxWidth:480 }}>
            <div style={{ fontSize:9, fontWeight:800, textTransform:'uppercase', letterSpacing:'0.1em',
              color:'var(--text-muted)', marginBottom:10 }}>Committed to Sprint Plan</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
              {[
                { label:'Journey',      value: journeyName,                     color:'var(--accent-blue)' },
                { label:'Market',       value: market,                          color:'var(--accent-teal)' },
                { label:'Sprint Start', value: `Sprint ${CURRENT_SPRINT_IDX+1}`, color:'var(--accent-purple)' },
                { label:'Duration',     value: `${sprintEnd - CURRENT_SPRINT_IDX} sprints`,  color:'var(--text-primary)' },
                { label:'Tasks',        value: String(parsed.tasks.filter(t => ['userTask','serviceTask','subProcess','callActivity','task'].includes(t.type)).length), color:'var(--text-primary)' },
                { label:'FTE Saving',   value: `${fteMonthly} FTE/mo`,          color: fteMonthly > 0 ? 'var(--accent-teal)' : 'var(--text-muted)' },
              ].map(s => (
                <div key={s.label} style={{ textAlign:'center', padding:'8px 6px',
                  background:'var(--bg-card2)', borderRadius:6, border:'1px solid var(--border-light)' }}>
                  <div style={{ fontSize:13, fontWeight:800, color:s.color, lineHeight:1 }}>{s.value}</div>
                  <div style={{ fontSize:8, color:'var(--text-muted)', marginTop:2,
                    textTransform:'uppercase', letterSpacing:'0.05em' }}>{s.label}</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop:12, padding:'8px 10px', borderRadius:6,
              background:'rgba(0,212,170,0.07)', border:'1px solid rgba(0,212,170,0.15)',
              fontSize:10, color:'var(--accent-teal)', display:'flex', alignItems:'center', gap:8 }}>
              <span style={{ fontSize:14 }}>📊</span>
              Navigate to <strong>Sprint Roadmap</strong> to see the new lane highlighted in the delivery timeline.
            </div>
          </div>
        )}

        <div style={{ display:'flex', gap:12 }}>
          <button onClick={onRestart}
            style={{ padding:'9px 20px', borderRadius:7, fontSize:12, fontWeight:700, cursor:'pointer',
              border:'1px solid var(--border)', background:'var(--bg-input)', color:'var(--text-secondary)' }}>
            Analyse Another Journey
          </button>
          <button onClick={() => { setCommitDone(false); setDecision(null) }}
            style={{ padding:'9px 20px', borderRadius:7, fontSize:12, fontWeight:700, cursor:'pointer',
              border:'1px solid var(--border)', background:'var(--bg-input)', color:'var(--text-secondary)' }}>
            Review Decision
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ flex:1, overflowY:'auto', padding:24, display:'flex', flexDirection:'column', gap:20 }}>
      <StepHeader n={6} title="Decision Gate"
        subtitle="Review the AI recommendation and make your commitment decision." />

      {/* Summary card */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:10 }}>
        {[
          { label:'Journey',    value: journeyId,   sub: journeyName.substring(0,22), color:'var(--accent-blue)' },
          { label:'Market',     value: market,      sub: processType === 'as_is' ? 'As-Is' : 'To-Be', color:'var(--accent-teal)' },
          { label:'Readiness',  value: `${score.overall}`, sub: score.overall >= 70 ? 'Good' : score.overall >= 45 ? 'Fair' : 'Low',
            color: score.overall >= 70 ? 'var(--green)' : score.overall >= 45 ? 'var(--accent-yellow)' : 'var(--red)' },
          { label:'FTE/month',  value: fteMonthly > 0 ? `${fteMonthly}` : '—', sub: fteMonthly > 0 ? 'FTE saved/mo' : 'manual work', color:'var(--accent-purple)' },
          { label:'Catalogue',  value: `${report.summary.linked}/${report.totalTasks}`, sub:'tasks matched', color:'var(--text-primary)' },
        ].map(s => (
          <div key={s.label} style={{ padding:'12px 10px', borderRadius:8, textAlign:'center',
            background:'var(--bg-card2)', border:'1px solid var(--border-light)' }}>
            <div style={{ fontSize:18, fontWeight:800, color:s.color, lineHeight:1 }}>{s.value}</div>
            <div style={{ fontSize:9, color:'var(--text-muted)', marginTop:2, textTransform:'uppercase', letterSpacing:'0.05em' }}>{s.label}</div>
            <div style={{ fontSize:9, color:'var(--text-secondary)', marginTop:3 }}>{s.sub}</div>
          </div>
        ))}
      </div>

      {/* AI recommendation */}
      <div style={{ padding:'12px 16px', borderRadius:8,
        background: recommendation === 'commit' ? 'rgba(0,212,170,0.06)' : recommendation === 'defer' ? 'rgba(234,179,8,0.06)' : 'rgba(249,115,22,0.06)',
        border:`1px solid ${recommendation === 'commit' ? 'rgba(0,212,170,0.25)' : recommendation === 'defer' ? 'rgba(234,179,8,0.25)' : 'rgba(249,115,22,0.25)'}` }}>
        <div style={{ fontSize:9, fontWeight:800, textTransform:'uppercase', letterSpacing:'0.08em',
          color:'var(--text-muted)', marginBottom:4 }}>AI Recommendation</div>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ fontSize:16 }}>{DECISION_META[recommendation].icon}</span>
          <span style={{ fontSize:13, fontWeight:700,
            color: recommendation === 'commit' ? 'var(--accent-teal)' : recommendation === 'defer' ? 'var(--accent-yellow)' : 'var(--accent-orange)' }}>
            {DECISION_META[recommendation].label}
          </span>
          <span style={{ fontSize:11, color:'var(--text-secondary)', marginLeft:4 }}>
            — {recommendation === 'commit' ? `Readiness score (${score.overall}/100) is strong. Recommend committing to next sprint.`
               : recommendation === 'defer'  ? `Readiness score (${score.overall}/100) is moderate. Address gaps before committing.`
               : `Readiness score (${score.overall}/100) is low. Flag for governance review before progressing.`}
          </span>
        </div>
      </div>

      {/* Decision buttons */}
      <div>
        <div style={{ fontSize:9, fontWeight:800, textTransform:'uppercase', letterSpacing:'0.08em',
          color:'var(--text-muted)', marginBottom:10 }}>Your Decision</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12 }}>
          {(Object.entries(DECISION_META) as [Decision, typeof DECISION_META[NonNullable<Decision>]][]).map(([key, meta]) => (
            <button key={key} onClick={() => setDecision(key)}
              style={{ padding:'16px 14px', borderRadius:8, textAlign:'left', cursor:'pointer',
                border:`2px solid ${decision === key ? meta.color : 'var(--border)'}`,
                background: decision === key ? `color-mix(in srgb, ${meta.color} 8%, transparent)` : 'var(--bg-card2)',
                transition:'all 0.15s' }}>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
                <span style={{ fontSize:18 }}>{meta.icon}</span>
                <span style={{ fontSize:12, fontWeight:700, color: decision === key ? meta.color : 'var(--text-primary)' }}>
                  {meta.label}
                </span>
                {key === recommendation && (
                  <span style={{ marginLeft:'auto', fontSize:8, background:'rgba(0,212,170,0.15)',
                    color:'var(--accent-teal)', padding:'1px 6px', borderRadius:3,
                    fontWeight:800, textTransform:'uppercase' }}>AI rec.</span>
                )}
              </div>
              <div style={{ fontSize:10, color:'var(--text-secondary)', lineHeight:1.5 }}>{meta.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {commitError && (
        <div style={{ padding:'8px 12px', borderRadius:6, background:'rgba(239,68,68,0.08)',
          border:'1px solid rgba(239,68,68,0.25)', color:'var(--red)', fontSize:11 }}>
          ✕ {commitError}
        </div>
      )}
      <div style={{ display:'flex', gap:10, paddingTop:4 }}>
        <BackButton onClick={onBack} />
        <button onClick={confirm} disabled={!decision || committing}
          style={{ flex:1, padding:'10px 20px', borderRadius:7, fontSize:12, fontWeight:700,
            cursor: (decision && !committing) ? 'pointer' : 'not-allowed',
            opacity: (decision && !committing) ? 1 : 0.5,
            border:'1px solid',
            borderColor: decision ? 'var(--accent-teal)' : 'var(--border)',
            background: decision ? 'rgba(0,212,170,0.1)' : 'var(--bg-input)',
            color: decision ? 'var(--accent-teal)' : 'var(--text-muted)' }}>
          {committing ? '⏳ Committing…' : 'Confirm Decision →'}
        </button>
      </div>
    </div>
  )
}

// ── Shared small components ───────────────────────────────────────────────────
function StepHeader({ n, title, subtitle, inline }: { n: WizardStep; title: string; subtitle?: string; inline?: boolean }) {
  return (
    <div style={{ display: inline ? 'flex' : 'block', alignItems:'center', gap:10 }}>
      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
        <span style={{ fontFamily:'monospace', fontSize:11, background:'var(--bg-input)',
          color:'var(--accent-blue)', padding:'2px 8px', borderRadius:4,
          border:'1px solid var(--border)', flexShrink:0 }}>Step {n}</span>
        <h3 style={{ margin:0, fontSize:14, fontWeight:800, color:'var(--text-primary)' }}>{title}</h3>
      </div>
      {subtitle && !inline && (
        <p style={{ margin:'4px 0 0 0', color:'var(--text-secondary)', fontSize:11, lineHeight:1.5 }}>{subtitle}</p>
      )}
    </div>
  )
}
function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize:9, fontWeight:800, textTransform:'uppercase', letterSpacing:'0.08em',
      color:'var(--text-muted)', marginBottom:6 }}>{children}</div>
  )
}
function NextButton({ onClick, label, disabled, style }: { onClick: () => void; label?: string; disabled?: boolean; style?: React.CSSProperties }) {
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ padding:'9px 20px', borderRadius:7, fontSize:11, fontWeight:700,
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.4 : 1,
        border:'1px solid',
        borderColor: disabled ? 'var(--border)' : 'var(--accent-blue)',
        background: disabled ? 'var(--bg-input)' : 'rgba(76,158,255,0.1)',
        color: disabled ? 'var(--text-muted)' : 'var(--accent-blue)',
        ...style }}>
      {label ?? 'Next →'}
    </button>
  )
}
function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick}
      style={{ padding:'9px 16px', borderRadius:7, fontSize:11, fontWeight:600,
        cursor:'pointer', border:'1px solid var(--border)',
        background:'var(--bg-input)', color:'var(--text-secondary)' }}>
      ← Back
    </button>
  )
}

// ── Minimal fallback BPMN for sample loader ───────────────────────────────────
const SAMPLE_BPMN_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="Def_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Sample_Process" name="Sample As-Is Process" isExecutable="true">
    <bpmn:laneSet>
      <bpmn:lane id="L_Customer" name="Customer"><bpmn:flowNodeRef>Start</bpmn:flowNodeRef><bpmn:flowNodeRef>T1</bpmn:flowNodeRef><bpmn:flowNodeRef>End</bpmn:flowNodeRef></bpmn:lane>
      <bpmn:lane id="L_Ops" name="Operations"><bpmn:flowNodeRef>T2</bpmn:flowNodeRef><bpmn:flowNodeRef>T3</bpmn:flowNodeRef><bpmn:flowNodeRef>GW1</bpmn:flowNodeRef></bpmn:lane>
      <bpmn:lane id="L_Backend" name="Backend Systems"><bpmn:flowNodeRef>T4</bpmn:flowNodeRef><bpmn:flowNodeRef>T5</bpmn:flowNodeRef></bpmn:lane>
    </bpmn:laneSet>
    <bpmn:startEvent id="Start" name="Request Received"/>
    <bpmn:userTask id="T1" name="Submit Request Form"/>
    <bpmn:userTask id="T2" name="Operations Review"/>
    <bpmn:exclusiveGateway id="GW1" name="Approved?"/>
    <bpmn:serviceTask id="T3" name="AML Screening Check"><bpmn:extensionElements><zeebe:taskDefinition type="aml-screening-worker"/></bpmn:extensionElements></bpmn:serviceTask>
    <bpmn:serviceTask id="T4" name="Core System Update"><bpmn:extensionElements><zeebe:taskDefinition type="core-banking-update"/></bpmn:extensionElements></bpmn:serviceTask>
    <bpmn:userTask id="T5" name="Send Confirmation to Customer"/>
    <bpmn:endEvent id="End" name="Process Complete"/>
  </bpmn:process>
</bpmn:definitions>`

// ── Main Wizard export ────────────────────────────────────────────────────────
export default function AnalysisWizard() {
  const [step,        setStep]        = useState<WizardStep>(1)
  const [completed,   setCompleted]   = useState<Set<WizardStep>>(new Set())
  const [journeyId,   setJourneyId]   = useState('')
  const [market,      setMarket]      = useState('SGH')
  const [processType, setProcessType] = useState('as_is')
  const [parsed,      setParsed]      = useState<ParsedProcess | null>(null)
  const [report,      setReport]      = useState<TaxonomyReport | null>(null)
  const [annotations, setAnnotations] = useState<Record<string, TaskAnnotation>>({})

  function advance(from: WizardStep) {
    setCompleted(prev => new Set([...prev, from]))
    setStep((from + 1) as WizardStep)
  }

  function handleParsed(p: ParsedProcess | null, r: TaxonomyReport | null) {
    setParsed(p); setReport(r)
    if (!p) { setAnnotations({}); return }
    // Pre-populate execution modes from task types
    const auto: Record<string, TaskAnnotation> = {}
    for (const t of p.tasks) {
      const mode = defaultExecMode(t.type)
      if (mode) auto[t.id] = { ...BLANK_ANNOTATION, executionMode: mode }
    }
    setAnnotations(auto)
  }

  function restart() {
    setStep(1); setCompleted(new Set())
    setJourneyId(''); setMarket('SGH'); setProcessType('as_is')
    setParsed(null); setReport(null); setAnnotations({})
  }

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', fontFamily:'Inter,sans-serif' }}>
      <Breadcrumb step={step} completed={completed} onNav={setStep} />

      <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column' }}>
        {step === 1 && (
          <StepSelectJourney
            journeyId={journeyId} setJourneyId={setJourneyId}
            market={market}       setMarket={setMarket}
            processType={processType} setProcessType={setProcessType}
            onNext={() => advance(1)}
          />
        )}
        {step === 2 && (
          <StepImport
            journeyId={journeyId} market={market} processType={processType}
            parsed={parsed} onParsed={handleParsed}
            onNext={() => advance(2)} onBack={() => setStep(1)}
          />
        )}
        {step === 3 && parsed && (
          <StepAnnotate
            parsed={parsed}
            annotations={annotations} onAnnotations={setAnnotations}
            onNext={() => advance(3)} onBack={() => setStep(2)}
          />
        )}
        {step === 4 && parsed && report && (
          <StepAssess
            parsed={parsed} report={report} market={market}
            onNext={() => advance(4)} onBack={() => setStep(3)}
          />
        )}
        {step === 5 && parsed && report && (
          <StepInsights
            parsed={parsed} report={report}
            onNext={() => advance(5)} onBack={() => setStep(4)}
          />
        )}
        {step === 6 && parsed && report && (
          <StepDecision
            journeyId={journeyId} market={market} processType={processType}
            parsed={parsed} report={report}
            onBack={() => setStep(5)} onRestart={restart}
          />
        )}
        {/* Guard: if step 3+ but no parsed yet, redirect */}
        {step === 3 && !parsed && (
          <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center',
            flexDirection:'column', gap:12 }}>
            <div style={{ color:'var(--text-muted)', fontSize:13 }}>No process loaded — returning to import step.</div>
            <NextButton onClick={() => setStep(2)} label="← Go to Import" />
          </div>
        )}
        {step >= 4 && (!parsed || !report) && (
          <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center',
            flexDirection:'column', gap:12 }}>
            <div style={{ color:'var(--text-muted)', fontSize:13 }}>No process loaded — returning to import step.</div>
            <NextButton onClick={() => setStep(2)} label="← Go to Import" />
          </div>
        )}
      </div>
    </div>
  )
}
