// Journey × Market Portfolio Matrix
// Shows all 50 journeys across 7 markets with MVP phase colour coding
// Build-once-replicate: SGH is always the origin market
import { useEffect, useState } from 'react'
import { getJourneyPhases } from './bpmn/sprintCommitStore'
import type { PhaseRow } from './bpmn/sprintCommitStore'
import { subscribeNewCommits, getNewCommits, clearNewCommits } from './bpmn/newCommitsStore'
import type { NewCommit } from './bpmn/newCommitsStore'

const MARKETS = ['SGH','HK','MYH','UK','HASE','MX','FD']

export type Phase =
  | 'not_started'
  | 'analysis'
  | 'mvp1_progress'
  | 'mvp1_live'
  | 'mvp2_live'
  | 'mvp3_live'
  | 'scaling'
  | 'scaled'

export interface JourneyRow {
  journey_id: string
  journey_name: string
  category: string
  subProcessCount: number   // how many reusable sub-processes
  markets: Partial<Record<string, Phase>>
}

const PHASE_META: Record<Phase, { label: string; bg: string; text: string; rank: number }> = {
  not_started:   { label: '—',      bg: '#16162a', text: '#454a62', rank: 0 },
  analysis:      { label: 'ANLYS',  bg: '#1a1f3c', text: '#4c9eff', rank: 1 },
  mvp1_progress: { label: 'MVP1 ▶', bg: '#2a2010', text: '#eab308', rank: 2 },
  mvp1_live:     { label: 'MVP1 ✓', bg: '#0d2420', text: '#00d4aa', rank: 3 },
  mvp2_live:     { label: 'MVP2 ✓', bg: '#0d2010', text: '#22c55e', rank: 4 },
  mvp3_live:     { label: 'MVP3 ✓', bg: '#162010', text: '#86efac', rank: 5 },
  scaling:       { label: 'SCALE▶', bg: '#1e1030', text: '#9a6fff', rank: 6 },
  scaled:        { label: 'SCALED', bg: '#2a1040', text: '#c084fc', rank: 7 },
}

const CATEGORY_COLOR: Record<string, string> = {
  'Customer Data':  '#4c9eff',
  'Account Mgmt':   '#00d4aa',
  'Product Mgmt':   '#9a6fff',
  'Payments':       '#f97316',
  'Card Services':  '#eab308',
  'KYC & Compliance':'#ef4444',
  'Business/SME':   '#a78bfa',
}

// ── Static data (mirrors seed.sql, will be replaced by API data via props) ──
const JOURNEYS: JourneyRow[] = [
  // Customer Data Management
  { journey_id:'J001', journey_name:'Change of Address',      category:'Customer Data', subProcessCount:5,
    markets:{ SGH:'mvp2_live', HK:'scaling', MYH:'mvp1_progress', UK:'analysis', HASE:'analysis', MX:'not_started', FD:'not_started' } },
  { journey_id:'J002', journey_name:'Change of Name',         category:'Customer Data', subProcessCount:6,
    markets:{ SGH:'mvp1_live', HK:'analysis', MYH:'analysis', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J003', journey_name:'Change of ID Document',  category:'Customer Data', subProcessCount:5,
    markets:{ SGH:'mvp1_progress', HK:'analysis', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J004', journey_name:'Next of Kin Update',     category:'Customer Data', subProcessCount:2,
    markets:{ SGH:'analysis', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J005', journey_name:'Contact Details Update', category:'Customer Data', subProcessCount:3,
    markets:{ SGH:'mvp1_live', HK:'analysis', MYH:'mvp1_live', UK:'analysis', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J006', journey_name:'Deceased Customer',      category:'Customer Data', subProcessCount:4,
    markets:{ SGH:'analysis', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J007', journey_name:'Power of Attorney',      category:'Customer Data', subProcessCount:4,
    markets:{ SGH:'mvp1_progress', HK:'analysis', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J008', journey_name:'Customer Profile Review',category:'Customer Data', subProcessCount:5,
    markets:{ SGH:'analysis', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  // Account Mgmt
  { journey_id:'J009', journey_name:'Account Closure',        category:'Account Mgmt', subProcessCount:5,
    markets:{ SGH:'mvp1_live', HK:'analysis', MYH:'analysis', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J010', journey_name:'Account Restrictions',   category:'Account Mgmt', subProcessCount:3,
    markets:{ SGH:'mvp1_progress', HK:'analysis', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J011', journey_name:'Account Dormancy',       category:'Account Mgmt', subProcessCount:2,
    markets:{ SGH:'analysis', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J012', journey_name:'Account Reactivation',   category:'Account Mgmt', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J013', journey_name:'Account Statement Req',  category:'Account Mgmt', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J014', journey_name:'Overdraft Application',  category:'Account Mgmt', subProcessCount:4,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J015', journey_name:'Credit Limit Review',    category:'Account Mgmt', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J016', journey_name:'Account Linking',        category:'Account Mgmt', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J017', journey_name:'Joint Account Mgmt',     category:'Account Mgmt', subProcessCount:4,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J018', journey_name:'Account Transfer (In)',  category:'Account Mgmt', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  // Product Mgmt
  { journey_id:'J019', journey_name:'Term Deposit Open',      category:'Product Mgmt', subProcessCount:4,
    markets:{ SGH:'mvp1_live', HK:'analysis', MYH:'analysis', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J020', journey_name:'Term Deposit Renewal',   category:'Product Mgmt', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J021', journey_name:'TD Early Break',         category:'Product Mgmt', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J022', journey_name:'TD Partial Withdrawal',  category:'Product Mgmt', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J023', journey_name:'Fixed Deposit Amendment',category:'Product Mgmt', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J024', journey_name:'Mortgage Statement',     category:'Product Mgmt', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J025', journey_name:'Insurance Endorsement',  category:'Product Mgmt', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J026', journey_name:'Savings Goal Setup',     category:'Product Mgmt', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  // Payments
  { journey_id:'J027', journey_name:'Standing Order Setup',   category:'Payments', subProcessCount:3,
    markets:{ SGH:'mvp1_live', HK:'analysis', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J028', journey_name:'Standing Order Amend',   category:'Payments', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J029', journey_name:'Direct Debit Setup',     category:'Payments', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J030', journey_name:'Direct Debit Amend',     category:'Payments', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J031', journey_name:'Beneficiary Add',        category:'Payments', subProcessCount:4,
    markets:{ SGH:'mvp1_progress', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J032', journey_name:'Beneficiary Amendment',  category:'Payments', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J033', journey_name:'Payment Dispute',        category:'Payments', subProcessCount:5,
    markets:{ SGH:'analysis', HK:'analysis', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J034', journey_name:'FX Transaction',         category:'Payments', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  // Card Services
  { journey_id:'J035', journey_name:'Card Block / Unblock',   category:'Card Services', subProcessCount:2,
    markets:{ SGH:'mvp1_live', HK:'analysis', MYH:'mvp1_progress', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J036', journey_name:'Card PIN Reset',         category:'Card Services', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J037', journey_name:'Card Replacement',       category:'Card Services', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J038', journey_name:'Card Limit Update',      category:'Card Services', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J039', journey_name:'Contactless Toggle',     category:'Card Services', subProcessCount:1,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J040', journey_name:'Digital Wallet Add',     category:'Card Services', subProcessCount:2,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  // KYC & Compliance
  { journey_id:'J041', journey_name:'KYC Refresh',            category:'KYC & Compliance', subProcessCount:6,
    markets:{ SGH:'mvp1_progress', HK:'analysis', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J042', journey_name:'AML Alert Review',       category:'KYC & Compliance', subProcessCount:5,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J043', journey_name:'PEP / Sanction Review',  category:'KYC & Compliance', subProcessCount:4,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J044', journey_name:'Document Verification',  category:'KYC & Compliance', subProcessCount:1,
    markets:{ SGH:'mvp1_live', HK:'scaling', MYH:'scaling', UK:'analysis', HASE:'analysis', MX:'not_started', FD:'not_started' } },
  { journey_id:'J045', journey_name:'Adverse Media Review',   category:'KYC & Compliance', subProcessCount:3,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  // Business / SME
  { journey_id:'J046', journey_name:'Business Address Update',category:'Business/SME', subProcessCount:5,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J047', journey_name:'Authorised Signatory Ch',category:'Business/SME', subProcessCount:5,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J048', journey_name:'Business Acct Closure',  category:'Business/SME', subProcessCount:4,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J049', journey_name:'Business Overdraft',     category:'Business/SME', subProcessCount:4,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
  { journey_id:'J050', journey_name:'Company Doc Update',     category:'Business/SME', subProcessCount:4,
    markets:{ SGH:'not_started', HK:'not_started', MYH:'not_started', UK:'not_started', HASE:'not_started', MX:'not_started', FD:'not_started' } },
]

function PhaseCell({ phase, fromDb }: { phase: Phase; fromDb?: boolean }) {
  const m = PHASE_META[phase]
  return (
    <td style={{ padding: '3px 4px', textAlign: 'center' }}>
      <div style={{
        background: m.bg,
        color: m.text,
        fontSize: 9,
        fontWeight: 700,
        borderRadius: 3,
        padding: '2px 4px',
        letterSpacing: '0.2px',
        border: `1px solid ${fromDb ? m.text + '80' : m.text + '30'}`,
        whiteSpace: 'nowrap',
        position: 'relative',
      }} title={fromDb ? '💾 From sprint commitment' : undefined}>
        {m.label}
        {fromDb && (
          <span style={{ position: 'absolute', top: -3, right: -3, width: 5, height: 5,
            borderRadius: '50%', background: '#00d4aa', border: '1px solid #07071a' }} />
        )}
      </div>
    </td>
  )
}

function marketCompletion(market: string, journeys: JourneyRow[] = JOURNEYS) {
  const total = journeys.length
  const activePhases: Phase[] = ['mvp1_progress','mvp1_live','mvp2_live','mvp3_live','scaling','scaled']
  const active = journeys.filter(j => activePhases.includes((j.markets[market] ?? 'not_started') as Phase)).length
  return { active, pct: Math.round(active / total * 100) }
}

interface Props {
  rows?: JourneyRow[]
  filterCategory?: string
  onJourneyClick?: (journeyId: string) => void
  initialPhaseFilter?: string | null
}

export default function JourneyMatrix({ rows = JOURNEYS, filterCategory, onJourneyClick, initialPhaseFilter }: Props) {
  const [dbPhases, setDbPhases] = useState<Record<string, Record<string, Phase>>>({})
  const [newCommits, setNewCommits] = useState<NewCommit[]>(() => getNewCommits())
  const [showNewOnly, setShowNewOnly] = useState(false)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  // If navigated with 'markets' filter → start in summary; 'live' → start in detail; otherwise summary
  const [matrixView, setMatrixView] = useState<'summary' | 'detail'>(initialPhaseFilter === 'live' ? 'detail' : 'summary')
  const [apiRows, setApiRows] = useState<JourneyRow[]>([])
  // 'all' | 'live' | 'build' | 'analysis'
  const [phaseFilter, setPhaseFilter] = useState<string>(initialPhaseFilter === 'live' ? 'live' : initialPhaseFilter === 'markets' ? 'all' : 'all')

  useEffect(() => {
    return subscribeNewCommits(commits => {
      setNewCommits(commits)
      if (commits.length > 0) setBannerDismissed(false)
    })
  }, [])

  useEffect(() => {
    getJourneyPhases()
      .then((phaseRows: PhaseRow[]) => {
        const map: Record<string, Record<string, Phase>> = {}
        phaseRows.forEach(r => {
          if (!map[r.journey_id]) map[r.journey_id] = {}
          map[r.journey_id][r.market] = r.phase as Phase
        })
        setDbPhases(map)
      })
      .catch(() => {/* silently degrade if API unavailable */})
  }, [])

  useEffect(() => {
    const base = (import.meta?.env?.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8080'
    fetch(`${base}/api/portfolio/matrix`)
      .then(r => r.json())
      .then((data: JourneyRow[]) => { if (Array.isArray(data) && data.length > 0) setApiRows(data) })
      .catch(() => {})
  }, [])

  const newJourneyIds = new Set(newCommits.map(c => c.journeyId))
  const newJourneyMarketKeys = new Set(newCommits.map(c => `${c.journeyId}:${c.market}`))

  function resolvePhase(journeyId: string, market: string, staticPhase: Phase): Phase {
    const fromDb = dbPhases[journeyId]?.[market]
    if (fromDb) return fromDb
    // Session: auto-upgrade not_started → analysis for newly committed journey-market
    if (staticPhase === 'not_started' && newJourneyMarketKeys.has(`${journeyId}:${market}`)) return 'analysis'
    return staticPhase
  }

  // Use live DB data when available, fall back to static JOURNEYS
  const activeRows = apiRows.length > 0 ? apiRows : rows

  // ── Exec Summary Computations ──
  const LIVE_PHASES: Phase[] = ['mvp1_live','mvp2_live','mvp3_live','scaling','scaled']
  const ACTIVE_PHASES: Phase[] = ['mvp1_progress','mvp1_live','mvp2_live','mvp3_live','scaling','scaled']

  function bestRank(j: JourneyRow): number {
    return Math.max(...MARKETS.map(m => PHASE_META[resolvePhase(j.journey_id, m, (j.markets[m] ?? 'not_started') as Phase)].rank))
  }

  const totalSlots = activeRows.length * MARKETS.length
  const funnel = activeRows.reduce(
    (acc, j) => {
      MARKETS.forEach(m => {
        const r = PHASE_META[resolvePhase(j.journey_id, m, (j.markets[m] ?? 'not_started') as Phase)].rank
        if (r === 0) acc.notTouched++
        else if (r === 1) acc.discovery++
        else if (r === 2) acc.inBuild++
        else if (r <= 5) acc.live++
        else acc.scaled++
      })
      return acc
    },
    { notTouched: 0, discovery: 0, inBuild: 0, live: 0, scaled: 0 }
  )

  const jBuckets = { live: 0, inBuild: 0, discovery: 0, notStarted: 0 }
  activeRows.forEach(j => {
    const r = bestRank(j)
    if (r >= 3) jBuckets.live++
    else if (r === 2) jBuckets.inBuild++
    else if (r === 1) jBuckets.discovery++
    else jBuckets.notStarted++
  })

  const execMarketStats = MARKETS.map(mkt => {
    const phases = activeRows.map(j => resolvePhase(j.journey_id, mkt, (j.markets[mkt] ?? 'not_started') as Phase))
    return {
      market: mkt,
      notTouched: phases.filter(p => PHASE_META[p].rank === 0).length,
      discovery:  phases.filter(p => PHASE_META[p].rank === 1).length,
      inBuild:    phases.filter(p => PHASE_META[p].rank === 2).length,
      live:       phases.filter(p => PHASE_META[p].rank >= 3 && PHASE_META[p].rank <= 5).length,
      scaled:     phases.filter(p => PHASE_META[p].rank >= 6).length,
    }
  })

  const sghLiveJs = activeRows.filter(j => ACTIVE_PHASES.includes(resolvePhase(j.journey_id, 'SGH', (j.markets['SGH'] ?? 'not_started') as Phase)))
  const replicatedCount = sghLiveJs.filter(j =>
    MARKETS.filter(m => m !== 'SGH' && ACTIVE_PHASES.includes(resolvePhase(j.journey_id, m, (j.markets[m] ?? 'not_started') as Phase))).length >= 1
  ).length
  const totalLiveInstances = activeRows.reduce(
    (s, j) => s + MARKETS.filter(m => LIVE_PHASES.includes(resolvePhase(j.journey_id, m, (j.markets[m] ?? 'not_started') as Phase))).length, 0
  )
  const amplification = jBuckets.live > 0 ? (totalLiveInstances / jBuckets.live).toFixed(1) : '0.0'
  const fullyUntouched = activeRows.filter(j => bestRank(j) === 0)
  const inSystemCount = activeRows.length - fullyUntouched.length

  const categories = Array.from(new Set(activeRows.map(j => j.category)))
  const gapByCategory: Record<string, number> = {}
  categories.forEach(cat => { gapByCategory[cat] = fullyUntouched.filter(j => j.category === cat).length })
  const categoryStats = categories.map(cat => {
    const cj = activeRows.filter(j => j.category === cat)
    const buckets = { live: 0, inBuild: 0, discovery: 0, notStarted: 0 }
    cj.forEach(j => {
      const r = bestRank(j)
      if (r >= 3) buckets.live++
      else if (r === 2) buckets.inBuild++
      else if (r === 1) buckets.discovery++
      else buckets.notStarted++
    })
    return { cat, total: cj.length, ...buckets }
  })

  let filtered = filterCategory && filterCategory !== 'All' ? activeRows.filter(j => j.category === filterCategory) : activeRows
  if (showNewOnly && newJourneyIds.size > 0) filtered = filtered.filter(j => newJourneyIds.has(j.journey_id))
  // Phase bucket filter (driven by initialPhaseFilter from ExecDashboard KPI click)
  if (phaseFilter === 'live')     filtered = filtered.filter(j => bestRank(j) >= 3)
  else if (phaseFilter === 'build')    filtered = filtered.filter(j => bestRank(j) === 2)
  else if (phaseFilter === 'analysis') filtered = filtered.filter(j => bestRank(j) === 1)

  // Aggregate legend counts
  const phaseCounts: Partial<Record<Phase, number>> = {}
  activeRows.forEach(j => MARKETS.forEach(m => {
    const p = (j.markets[m] ?? 'not_started') as Phase
    phaseCounts[p] = (phaseCounts[p] ?? 0) + 1
  }))

  return (
    <div className="section-card" style={{ padding: '10px 12px' }}>
      <style>{`
        @keyframes jm-row-glow { 0%,100%{background:rgba(0,212,170,0.04)} 50%{background:rgba(0,212,170,0.10)} }
        .jm-new-row { animation: jm-row-glow 1.8s ease-in-out 3; }
      `}</style>

      {/* ── New Commits Banner ── */}
      {!bannerDismissed && newCommits.length > 0 && (
        <div style={{ background: 'rgba(0,212,170,0.08)', border: '1px solid rgba(0,212,170,0.3)', borderRadius: 6, padding: '8px 10px', marginBottom: 8, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: '#00d4aa', marginBottom: 4 }}>
              ⚡ {newCommits.length} journey{newCommits.length > 1 ? 's' : ''} entered Analysis phase this session
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {newCommits.map(c => (
                <span key={c.committedAt + c.journeyId} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 9, background: 'rgba(0,212,170,0.1)', border: '1px solid rgba(0,212,170,0.25)', borderRadius: 4, padding: '2px 6px' }}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{c.journeyName}</span>
                  <span style={{ background: 'rgba(76,158,255,0.2)', color: '#4c9eff', borderRadius: 3, padding: '1px 4px', fontWeight: 700 }}>{c.market}</span>
                  <span style={{ color: '#00d4aa', fontWeight: 700 }}>{c.fteMonthly.toFixed(1)} FTE/mo</span>
                </span>
              ))}
            </div>
          </div>
          <button onClick={() => { setBannerDismissed(true); clearNewCommits() }}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 14, padding: '0 2px', flexShrink: 0 }}>✕</button>
        </div>
      )}

      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="section-label" style={{ margin: 0 }}>Journey × Market Portfolio Matrix</div>
          <div style={{ display: 'flex', borderRadius: 5, overflow: 'hidden', border: '1px solid var(--border)' }}>
            {(['summary','detail'] as const).map(v => (
              <button key={v} onClick={() => setMatrixView(v)} style={{
                padding: '3px 10px', fontSize: 9, fontWeight: 700, cursor: 'pointer', border: 'none',
                background: matrixView === v ? 'rgba(0,212,170,0.15)' : 'transparent',
                color: matrixView === v ? '#00d4aa' : 'var(--text-muted)',
              }}>{v === 'summary' ? 'Exec Summary' : 'Detail Matrix'}</button>
            ))}
          </div>
          {/* Phase filter chips (visible in detail view) */}
          {matrixView === 'detail' && (
            <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
              {([
                { id: 'all',      label: 'All Journeys',  color: 'var(--text-muted)' },
                { id: 'live',     label: '✓ Live',        color: '#00d4aa' },
                { id: 'build',    label: '▶ In Build',    color: '#eab308' },
                { id: 'analysis', label: 'ANLYS',         color: '#4c9eff' },
              ] as const).map(f => (
                <button key={f.id} onClick={() => setPhaseFilter(f.id)} style={{
                  padding: '2px 8px', fontSize: 9, fontWeight: 700, cursor: 'pointer', borderRadius: 4,
                  border: `1px solid ${phaseFilter === f.id ? f.color : 'var(--border)'}`,
                  background: phaseFilter === f.id ? `${f.color}18` : 'transparent',
                  color: phaseFilter === f.id ? f.color : 'var(--text-muted)',
                  transition: 'all 0.15s',
                }}>{f.label}</button>
              ))}
              {phaseFilter !== 'all' && (
                <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                  {filtered.length} / {activeRows.length} journeys
                </span>
              )}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {Object.entries(PHASE_META).filter(([p]) => p !== 'not_started').map(([phase, m]) => (
            <span key={phase} style={{ fontSize: 9, display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ background: m.bg, color: m.text, padding: '1px 5px', borderRadius: 3, border: `1px solid ${m.text}40`, fontWeight: 700, fontSize: 9 }}>{m.label}</span>
              <span style={{ color: 'var(--text-muted)' }}>{phaseCounts[phase as Phase] ?? 0}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── Exec Summary View ── */}
      {matrixView === 'summary' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>

          {/* Pipeline Funnel */}
          <div style={{ background: 'var(--bg-card2)', borderRadius: 6, padding: '10px 12px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 6 }}>
              Portfolio Pipeline — {totalSlots} journey × market slots
            </div>
            <div style={{ display: 'flex', gap: 3 }}>
              {([
                { key: 'notTouched', label: 'Not Entered', count: funnel.notTouched, color: '#454a62', bg: '#16162a' },
                { key: 'discovery',  label: 'Discovery',   count: funnel.discovery,  color: '#4c9eff', bg: '#1a1f3c' },
                { key: 'inBuild',    label: 'In Build',    count: funnel.inBuild,    color: '#eab308', bg: '#2a2010' },
                { key: 'live',       label: 'Live',        count: funnel.live,       color: '#00d4aa', bg: '#0d2420' },
                { key: 'scaled',     label: 'Scaling+',    count: funnel.scaled,     color: '#9a6fff', bg: '#1e1030' },
              ] as const).map(s => (
                <div key={s.key} style={{ flex: Math.max(s.count, 8), background: s.bg, border: `1px solid ${s.color}30`, borderRadius: 5, padding: '8px 6px', textAlign: 'center', minWidth: 52 }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.count}</div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: s.color, opacity: 0.7 }}>{Math.round(s.count / totalSlots * 100)}%</div>
                  <div style={{ fontSize: 8, color: 'var(--text-muted)', marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 8, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              {[
                { label: 'journeys with ≥1 live market', value: jBuckets.live,                         color: '#00d4aa' },
                { label: 'journeys in build or analysis', value: jBuckets.inBuild + jBuckets.discovery, color: '#eab308' },
                { label: 'journeys fully untouched',      value: jBuckets.notStarted,                   color: 'var(--text-muted)' },
              ].map(s => (
                <span key={s.label} style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                  <span style={{ fontWeight: 800, color: s.color, fontSize: 13, marginRight: 4 }}>{s.value}</span>{s.label}
                </span>
              ))}
            </div>
          </div>

          {/* Market Maturity + Build-Once KPIs */}
          <div style={{ display: 'grid', gridTemplateColumns: '2.4fr 1fr', gap: 8 }}>
            <div style={{ background: 'var(--bg-card2)', borderRadius: 6, padding: '10px 12px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 8 }}>
                Market Maturity — {activeRows.length} journeys per market
              </div>
              {execMarketStats.map(ms => {
                const pctActive = Math.round((ms.live + ms.scaled) / activeRows.length * 100)
                return (
                  <div key={ms.market} style={{ marginBottom: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-secondary)', width: 38 }}>{ms.market}</span>
                      <div style={{ flex: 1, height: 16, display: 'flex', borderRadius: 4, overflow: 'hidden', gap: 1 }}>
                        {ms.live > 0 && <div title={`${ms.live} Live`} style={{ flex: ms.live, background: 'rgba(0,212,170,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 8, fontWeight: 700, color: '#00d4aa' }}>{ms.live}</span></div>}
                        {ms.scaled > 0 && <div title={`${ms.scaled} Scaling/Scaled`} style={{ flex: ms.scaled, background: 'rgba(154,111,255,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 8, fontWeight: 700, color: '#9a6fff' }}>{ms.scaled}</span></div>}
                        {ms.inBuild > 0 && <div title={`${ms.inBuild} In Build`} style={{ flex: ms.inBuild, background: 'rgba(234,179,8,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 8, fontWeight: 700, color: '#eab308' }}>{ms.inBuild}</span></div>}
                        {ms.discovery > 0 && <div title={`${ms.discovery} In Analysis`} style={{ flex: ms.discovery, background: 'rgba(76,158,255,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 8, fontWeight: 700, color: '#4c9eff' }}>{ms.discovery}</span></div>}
                        <div style={{ flex: ms.notTouched, background: '#1e1e3a', minWidth: 2 }} />
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 800, width: 32, textAlign: 'right',
                        color: pctActive >= 20 ? '#00d4aa' : pctActive > 0 ? '#4c9eff' : 'var(--text-muted)' }}>
                        {pctActive}%
                      </span>
                    </div>
                  </div>
                )
              })}
              <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {([
                  ['rgba(0,212,170,0.55)', 'Live'],
                  ['rgba(154,111,255,0.55)', 'Scaling'],
                  ['rgba(234,179,8,0.45)', 'In Build'],
                  ['rgba(76,158,255,0.4)', 'Discovery'],
                  ['#1e1e3a', 'Not Started'],
                ] as [string, string][]).map(([c, l]) => (
                  <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 8, color: 'var(--text-muted)' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: c, display: 'inline-block' }} />{l}
                  </span>
                ))}
              </div>
            </div>

            <div style={{ background: 'var(--bg-card2)', borderRadius: 6, padding: '10px 12px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px' }}>Build-Once Leverage</div>
              {([
                { label: 'Built in SGH',      value: String(sghLiveJs.length),   sub: 'origin market',          color: '#00d4aa' },
                { label: 'Replicated ≥1 mkt', value: String(replicatedCount),    sub: 'also active elsewhere',  color: '#4c9eff' },
                { label: 'Live Instances',     value: String(totalLiveInstances), sub: 'total active slots',     color: '#22c55e' },
                { label: 'Amplification',      value: amplification + '×',        sub: 'instances / uniq jrny', color: '#9a6fff' },
              ] as const).map(k => (
                <div key={k.label} style={{ background: 'var(--bg-input)', borderRadius: 5, padding: '6px 8px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 8, color: 'var(--text-muted)', marginBottom: 1 }}>{k.label}</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: k.color, lineHeight: 1.1 }}>{k.value}</div>
                  <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>{k.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Category Progress + Discovery Gap */}
          <div style={{ display: 'grid', gridTemplateColumns: '2.4fr 1fr', gap: 8 }}>
            <div style={{ background: 'var(--bg-card2)', borderRadius: 6, padding: '10px 12px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 8 }}>
                Category Progress — by journey, best phase across all markets
              </div>
              {categoryStats.map(cs => (
                <div key={cs.cat} style={{ marginBottom: 7 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', flexShrink: 0, background: CATEGORY_COLOR[cs.cat] ?? '#4c4c6a', display: 'inline-block' }} />
                    <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-secondary)', minWidth: 112 }}>{cs.cat}</span>
                    <div style={{ flex: 1, height: 12, display: 'flex', borderRadius: 3, overflow: 'hidden' }}>
                      {cs.live > 0 && <div title={`${cs.live} Live`} style={{ flex: cs.live, background: 'rgba(0,212,170,0.55)' }} />}
                      {cs.inBuild > 0 && <div title={`${cs.inBuild} In Build`} style={{ flex: cs.inBuild, background: 'rgba(234,179,8,0.45)' }} />}
                      {cs.discovery > 0 && <div title={`${cs.discovery} In Analysis`} style={{ flex: cs.discovery, background: 'rgba(76,158,255,0.4)' }} />}
                      {cs.notStarted > 0 && <div title={`${cs.notStarted} Not Started`} style={{ flex: cs.notStarted, background: '#1e1e3a' }} />}
                    </div>
                    <span style={{ fontSize: 9, color: 'var(--text-muted)', width: 46, textAlign: 'right', flexShrink: 0 }}>
                      {cs.live}/{cs.total} <span style={{ color: '#00d4aa', fontWeight: 700 }}>live</span>
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, paddingLeft: 88, marginTop: 2 }}>
                    {[
                      { val: cs.live,       label: 'live',  color: '#00d4aa' },
                      { val: cs.inBuild,    label: 'build', color: '#eab308' },
                      { val: cs.discovery,  label: 'anlys', color: '#4c9eff' },
                      { val: cs.notStarted, label: 'none',  color: 'var(--text-muted)' },
                    ].map(s => s.val > 0 ? (
                      <span key={s.label} style={{ fontSize: 8, color: 'var(--text-muted)' }}>
                        <span style={{ color: s.color, fontWeight: 700 }}>{s.val}</span> {s.label}
                      </span>
                    ) : null)}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ background: 'var(--bg-card2)', borderRadius: 6, padding: '10px 12px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 6 }}>Discovery Gap</div>
              <div style={{
                background: jBuckets.notStarted > 20 ? 'rgba(239,68,68,0.06)' : 'rgba(249,115,22,0.06)',
                border: `1px solid ${jBuckets.notStarted > 20 ? 'rgba(239,68,68,0.25)' : 'rgba(249,115,22,0.25)'}`,
                borderRadius: 6, padding: '8px 10px', marginBottom: 8,
              }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: jBuckets.notStarted > 20 ? 'var(--red)' : 'var(--accent-orange)', lineHeight: 1 }}>{jBuckets.notStarted}</div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>journeys fully uncaptured</div>
                <div style={{ fontSize: 9, color: 'var(--text-secondary)', marginTop: 3 }}>{inSystemCount} of {activeRows.length} in system</div>
              </div>
              {categories.map(cat => {
                const count = gapByCategory[cat] ?? 0
                if (count === 0) return null
                return (
                  <div key={cat} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 9, color: 'var(--text-muted)' }}>
                      <span style={{ width: 5, height: 5, borderRadius: '50%', background: CATEGORY_COLOR[cat] ?? '#4c4c6a', display: 'inline-block', flexShrink: 0 }} />
                      {cat}
                    </span>
                    <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-secondary)' }}>{count}</span>
                  </div>
                )
              })}
            </div>
          </div>

        </div>
      )}

      {/* ── Detail Matrix View ── */}
      {matrixView === 'detail' && (<>
      {/* Category filter pills */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {categories.map(cat => (
          <span key={cat} style={{
            fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 10,
            background: `${CATEGORY_COLOR[cat] ?? '#4c4c6a'}20`,
            color: CATEGORY_COLOR[cat] ?? '#9ba4bc',
            border: `1px solid ${CATEGORY_COLOR[cat] ?? '#4c4c6a'}40`,
            cursor: 'default',
          }}>{cat}</span>
        ))}
        {newJourneyIds.size > 0 && (
          <span onClick={() => setShowNewOnly(v => !v)} style={{
            fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 10,
            background: showNewOnly ? 'rgba(0,212,170,0.2)' : 'rgba(0,212,170,0.06)',
            color: '#00d4aa',
            border: `1px solid ${showNewOnly ? 'rgba(0,212,170,0.6)' : 'rgba(0,212,170,0.3)'}`,
            cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3,
          }}>⚡ Show New ({newJourneyIds.size})</span>
        )}
      </div>

      {/* Matrix table */}
      <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: 420 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--bg-card2)' }}>
            <tr>
              <th style={{ width: 18, padding: '4px 4px', fontSize: 9, color: 'var(--text-muted)', textAlign: 'left', borderBottom: '1px solid var(--border)' }}>#</th>
              <th style={{ padding: '4px 6px', fontSize: 9, color: 'var(--text-muted)', textAlign: 'left', minWidth: 140, borderBottom: '1px solid var(--border)' }}>Journey</th>
              <th style={{ padding: '4px 4px', fontSize: 9, color: 'var(--text-muted)', textAlign: 'center', width: 24, borderBottom: '1px solid var(--border)' }}>SP</th>
              {MARKETS.map(m => (
                <th key={m} style={{ padding: '4px 4px', fontSize: 10, color: 'var(--text-secondary)', textAlign: 'center', width: 66, borderBottom: '1px solid var(--border)', fontWeight: 800 }}>{m}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row, idx) => {
              const isNew = newJourneyIds.has(row.journey_id)
              return (
              <tr
                key={row.journey_id}
                className={isNew ? 'jm-new-row' : undefined}
                style={{ borderBottom: '1px solid var(--border-light)', cursor: onJourneyClick ? 'pointer' : 'default', transition: 'background 0.12s', ...(isNew ? { borderLeft: '3px solid #00d4aa', background: 'rgba(0,212,170,0.04)' } : {}) }}
                onClick={() => onJourneyClick?.(row.journey_id)}
                onMouseEnter={e => { (e.currentTarget as HTMLTableRowElement).style.background = 'rgba(0,212,170,0.08)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLTableRowElement).style.background = isNew ? 'rgba(0,212,170,0.04)' : '' }}
              >
                <td style={{ padding: '3px 4px', fontSize: 9, color: 'var(--text-muted)', textAlign: 'center' }}>{idx + 1}</td>
                <td style={{ padding: '3px 6px', fontSize: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{
                      width: 4, height: 4, borderRadius: '50%', flexShrink: 0,
                      background: CATEGORY_COLOR[row.category] ?? '#4c4c6a',
                    }} />
                    <span style={{ color: 'var(--text-primary)', fontWeight: 600, lineHeight: 1.3 }}>{row.journey_name}</span>
                    {isNew && <span style={{ fontSize: 8, fontWeight: 800, padding: '1px 4px', borderRadius: 3, background: 'rgba(0,212,170,0.2)', color: '#00d4aa', border: '1px solid rgba(0,212,170,0.4)', letterSpacing: '0.5px' }}>NEW</span>}
                  </div>
                  <div style={{ fontSize: 9, color: 'var(--text-muted)', marginLeft: 9 }}>{row.journey_id} · {row.category}</div>
                </td>
                <td style={{ padding: '3px 4px', textAlign: 'center' }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: row.subProcessCount >= 4 ? 'var(--accent-teal)' : 'var(--text-secondary)' }}>
                    {row.subProcessCount}
                  </span>
                </td>
                {MARKETS.map(m => {
                  const staticPhase = (row.markets[m] ?? 'not_started') as Phase
                  const resolved = resolvePhase(row.journey_id, m, staticPhase)
                  return <PhaseCell key={m} phase={resolved} fromDb={resolved !== staticPhase} />
                })}
              </tr>
              )
            })}
          </tbody>
          {/* Footer: Market completion summary */}
          <tfoot style={{ position: 'sticky', bottom: 0, background: 'var(--bg-card2)', borderTop: '1px solid var(--border)' }}>
            <tr>
              <td colSpan={3} style={{ padding: '5px 6px', fontSize: 9, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
                Live / In-Flight
              </td>
              {MARKETS.map(m => {
                const { active, pct } = marketCompletion(m, activeRows)
                return (
                  <td key={m} style={{ padding: '5px 4px', textAlign: 'center' }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: pct >= 30 ? 'var(--green)' : pct >= 10 ? 'var(--accent-teal)' : 'var(--text-secondary)' }}>{active}</div>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{pct}%</div>
                  </td>
                )
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Sub-process column legend */}
      <div style={{ marginTop: 8, fontSize: 9, color: 'var(--text-muted)' }}>
        SP = Reusable Sub-Process count per journey&nbsp;·&nbsp;
        <span style={{ color: 'var(--accent-teal)' }}>Teal ≥4</span> = high reuse candidate&nbsp;·&nbsp;
        SGH is the origin build market — scale right
      </div>
      </>)}
    </div>
  )
}
