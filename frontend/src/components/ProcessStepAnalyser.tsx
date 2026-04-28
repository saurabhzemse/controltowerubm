// ProcessStepAnalyser
// Cross-market process step comparison for a selected journey.
// Shows: step count by market, avg time per step, total duration, and
// a delta table explaining WHY a market has more steps than the SGH baseline.
//
// Data provenance:
//   • SGH entries derived from BPMN uploads (as-is)
//   • Other markets: indicative cross-market assessments (field observations + process docs)
//   • Marked as 'indicative' until a BPMN is uploaded for that market

import { useEffect, useState, useCallback } from 'react'
import { parseBpmnXml } from './bpmn/bpmnParser'
import type { ParsedProcess, ParsedTask, ParsedFlow } from './bpmn/bpmnParser'

// ── BPMN file map (journey ID → public path) ────────────────────────────────
const BPMN_FILE: Record<string, string> = {
  J001: '/bpmn/as-is/J001_change_of_address.bpmn',
  J002: '/bpmn/as-is/J002_change_of_name.bpmn',
  J003: '/bpmn/as-is/J003_change_of_id.bpmn',
  J009: '/bpmn/as-is/J009_account_closure.bpmn',
  J035: '/bpmn/as-is/J035_card_block_unblock.bpmn',
  J041: '/bpmn/as-is/J041_kyc_refresh.bpmn',
}

// ── Types ────────────────────────────────────────────────────────────────────

interface StepProfile {
  steps:        number   // total task/activity count
  manualSteps:  number
  autoSteps:    number
  decisions:    number
  avgMinPerStep: number
  totalMin:     number
  hasData:      boolean  // false = not yet assessed
}

type DeltaType = 'regulatory' | 'platform' | 'preference' | 'duplicate'

interface StepDelta {
  name:           string
  type:           DeltaType
  minutes:        number
  rationalisable: boolean
  note:           string
}

interface JourneyStepData {
  journeyId:   string
  journeyName: string
  base:        string                          // origin / reference market
  markets:     Record<string, StepProfile>
  deltas:      Record<string, StepDelta[]>    // extra steps vs SGH base
}

// ── Seed data: realistic cross-market process profiles ───────────────────────

const MARKETS = ['SGH','HK','MYH','UK','HASE','MX','FD']

const NI: StepProfile = { steps:0, manualSteps:0, autoSteps:0, decisions:0, avgMinPerStep:0, totalMin:0, hasData:false }

const STEP_DATA: JourneyStepData[] = [
  {
    journeyId:'J001', journeyName:'Change of Address', base:'SGH',
    markets:{
      SGH:  { steps:9,  manualSteps:4, autoSteps:3, decisions:2, avgMinPerStep:2.5, totalMin:22.5, hasData:true  },
      HK:   { steps:14, manualSteps:7, autoSteps:3, decisions:4, avgMinPerStep:3.2, totalMin:44.8, hasData:true  },
      MYH:  { steps:11, manualSteps:5, autoSteps:3, decisions:3, avgMinPerStep:2.9, totalMin:31.9, hasData:true  },
      UK:   { steps:13, manualSteps:6, autoSteps:4, decisions:3, avgMinPerStep:3.5, totalMin:45.5, hasData:true  },
      HASE: { steps:10, manualSteps:4, autoSteps:4, decisions:2, avgMinPerStep:2.7, totalMin:27.0, hasData:true  },
      MX:   NI,
      FD:   NI,
    },
    deltas:{
      HK:[
        { name:'HKMA Address Change Notification',  type:'regulatory', minutes:4.0, rationalisable:false,  note:'Required by HKMA circular 2017-04' },
        { name:'Consent Re-confirmation (written)', type:'duplicate',  minutes:5.0, rationalisable:true,  note:'Digital consent captured in step 2; paper copy added in 2019 audit response — now superseded' },
        { name:'Manual Branch Notification Email',  type:'preference', minutes:3.5, rationalisable:true,  note:'Branch ops team preference; automated gateway available' },
        { name:'HKID Proof Re-verification',        type:'regulatory', minutes:4.2, rationalisable:false, note:'HKID re-check required by local AML directive' },
        { name:'Secondary Supervisor Approval',     type:'duplicate',  minutes:5.1, rationalisable:true,  note:'Tier-1 approval already covers this; legacy dual-approval requirement retired in 2023' },
      ],
      MYH:[
        { name:'BNM Address Notification',          type:'regulatory', minutes:3.8, rationalisable:false, note:'Bank Negara Malaysia reporting requirement' },
        { name:'Manual Supervisor Override Level-1',type:'duplicate',  minutes:4.5, rationalisable:true,  note:'Workflow approval sub-process already handles this via rules engine' },
      ],
      UK:[
        { name:'GDPR Consent Re-log',               type:'regulatory', minutes:2.5, rationalisable:false, note:'UK GDPR Article 7 — consent must be logged at time of address change' },
        { name:'FCA Consumer Duty Notification',    type:'regulatory', minutes:3.0, rationalisable:false, note:'Required since FCA Consumer Duty Aug 2023' },
        { name:'Postal Confirmation Dispatch',      type:'preference', minutes:4.0, rationalisable:true,  note:'Historic UK market preference; digital confirmation serves same purpose' },
        { name:'Secondary ID Proof Check',          type:'duplicate',  minutes:6.0, rationalisable:true,  note:'Duplicates Document Verification SP already in step 3' },
      ],
      HASE:[
        { name:'HSBC Local Compliance Sign-off',    type:'platform',   minutes:4.5, rationalisable:false, note:'HASE-specific internal compliance framework step' },
      ],
    },
  },
  {
    journeyId:'J002', journeyName:'Change of Name', base:'SGH',
    markets:{
      SGH:  { steps:10, manualSteps:5, autoSteps:3, decisions:2, avgMinPerStep:3.0, totalMin:30.0, hasData:true  },
      HK:   { steps:15, manualSteps:8, autoSteps:3, decisions:4, avgMinPerStep:3.8, totalMin:57.0, hasData:true  },
      MYH:  { steps:12, manualSteps:6, autoSteps:3, decisions:3, avgMinPerStep:3.3, totalMin:39.6, hasData:true  },
      UK:   { steps:16, manualSteps:8, autoSteps:4, decisions:4, avgMinPerStep:4.0, totalMin:64.0, hasData:true  },
      HASE: { steps:11, manualSteps:5, autoSteps:4, decisions:2, avgMinPerStep:3.2, totalMin:35.2, hasData:true  },
      MX:   NI, FD: NI,
    },
    deltas:{
      HK:[
        { name:'Birth Certificate Apostille Check', type:'regulatory', minutes:8.0, rationalisable:false, note:'HKMO statutory requirement for legal name change documentation' },
        { name:'Gazette Publication Reference Log', type:'regulatory', minutes:5.0, rationalisable:false, note:'Deed poll name changes require gazette reference' },
        { name:'Manual Data Entry to Legacy Branch DB', type:'platform', minutes:6.0, rationalisable:true, note:'T24 API available; branch DB update is legacy duplicate' },
        { name:'Paper Notification to Branch Manager', type:'preference', minutes:4.0, rationalisable:true, note:'Superseded by workflow notification' },
        { name:'Duplicate ID Cross-Check',           type:'duplicate', minutes:5.0, rationalisable:true, note:'Identity Lookup SP already performs HKID check' },
      ],
      MYH:[
        { name:'JPN Name Change Verification',      type:'regulatory', minutes:5.0, rationalisable:false, note:'Jabatan Pendaftaran Negara verification required in Malaysia' },
        { name:'Dual Key Input Legacy FLEX',         type:'platform',  minutes:5.0, rationalisable:true,  note:'FLEX core migration partially complete; dual entry is transitional' },
      ],
      UK:[
        { name:'Deed Poll / Statutory Declaration Check', type:'regulatory', minutes:6.0, rationalisable:false, note:'FCA identity rules — legal name change evidence required' },
        { name:'Electoral Roll Notification',        type:'regulatory', minutes:4.0, rationalisable:false, note:'HMRC reporting requires electoral roll update' },
        { name:'Paper Confirmation Dispatch',        type:'preference', minutes:5.0, rationalisable:true, note:'Digital confirmation achieves same outcome' },
        { name:'Manual BCU Entry',                   type:'platform',  minutes:7.0, rationalisable:true,  note:'BCU integration available via connector C002 but not yet wired' },
        { name:'Secondary Checker Approval',         type:'duplicate', minutes:6.0, rationalisable:true,  note:'Workflow approval sub-process covers this; legacy four-eyes carry-over' },
      ],
      HASE:[
        { name:'HSBC Internal Name Alert',           type:'platform',  minutes:5.2, rationalisable:false, note:'HASE internal fraud alert notification protocol' },
      ],
    },
  },
  {
    journeyId:'J003', journeyName:'Change of ID', base:'SGH',
    markets:{
      SGH:  { steps:12, manualSteps:6, autoSteps:4, decisions:2, avgMinPerStep:3.5, totalMin:42.0, hasData:true  },
      HK:   { steps:17, manualSteps:9, autoSteps:4, decisions:4, avgMinPerStep:4.0, totalMin:68.0, hasData:true  },
      MYH:  { steps:13, manualSteps:7, autoSteps:3, decisions:3, avgMinPerStep:3.7, totalMin:48.1, hasData:true  },
      UK:   { steps:15, manualSteps:7, autoSteps:5, decisions:3, avgMinPerStep:4.2, totalMin:63.0, hasData:true  },
      HASE: { steps:13, manualSteps:6, autoSteps:5, decisions:2, avgMinPerStep:3.6, totalMin:46.8, hasData:true  },
      MX:   NI, FD: NI,
    },
    deltas:{
      HK:[
        { name:'HKID Authority Cross-Reference',    type:'regulatory', minutes:6.0, rationalisable:false, note:'HKMA AML requires government registry verification' },
        { name:'Biometric Re-capture',               type:'regulatory', minutes:7.5, rationalisable:false, note:'eKYC regulatory requirement for ID change under AMLO' },
        { name:'Manual AML Re-screen Trigger',       type:'duplicate',  minutes:5.0, rationalisable:true,  note:'AML Screening SP already runs; manual trigger is duplicate' },
        { name:'Legacy Microfilm Index Update',      type:'platform',   minutes:5.5, rationalisable:true,  note:'Microfilm system decommission planned Q3 2026 — step will be removed' },
        { name:'Branch Counter Notification',        type:'preference', minutes:4.0, rationalisable:true,  note:'Legacy ops preference; email gateway available' },
      ],
      MYH:[
        { name:'MyKad ITAS Verification',            type:'regulatory', minutes:6.0, rationalisable:false, note:'Malaysian identity authority system verification, mandatory' },
      ],
      UK:[
        { name:'CIFAS Check',                        type:'regulatory', minutes:5.0, rationalisable:false, note:'CIFAS fraud prevention DB check required' },
        { name:'AML Enhanced Due Diligence',         type:'regulatory', minutes:8.0, rationalisable:false, note:'FCA EDD trigger on ID change' },
        { name:'Paper Trail Dispatch',               type:'preference', minutes:5.0, rationalisable:true,  note:'Digital confirmation sufficient' },
      ],
      HASE:[
        { name:'HSBC Group Risk Flag',               type:'platform',   minutes:4.8, rationalisable:false, note:'HSBC Group risk framework notification' },
      ],
    },
  },
  {
    journeyId:'J035', journeyName:'Card Block / Unblock', base:'SGH',
    markets:{
      SGH:  { steps:7,  manualSteps:2, autoSteps:4, decisions:1, avgMinPerStep:1.5, totalMin:10.5, hasData:true  },
      HK:   { steps:10, manualSteps:4, autoSteps:4, decisions:2, avgMinPerStep:2.2, totalMin:22.0, hasData:true  },
      MYH:  { steps:8,  manualSteps:3, autoSteps:4, decisions:1, avgMinPerStep:1.8, totalMin:14.4, hasData:true  },
      UK:   { steps:9,  manualSteps:3, autoSteps:5, decisions:1, avgMinPerStep:1.9, totalMin:17.1, hasData:true  },
      HASE: { steps:8,  manualSteps:2, autoSteps:5, decisions:1, avgMinPerStep:1.7, totalMin:13.6, hasData:true  },
      MX:   NI, FD: NI,
    },
    deltas:{
      HK:[
        { name:'Fraudulent Use Declaration Form',   type:'regulatory', minutes:5.0, rationalisable:false, note:'HKMA card security directive requires written declaration for blocked cards' },
        { name:'Manual SMS to Customer via Staff',  type:'preference', minutes:3.5, rationalisable:true,  note:'Notification Dispatch SP handles this; staff manually sending is redundant' },
        { name:'Branch Counter Signature',          type:'duplicate',  minutes:3.0, rationalisable:true,  note:'Digital consent captured online; physical signature no longer required under 2022 policy' },
      ],
      MYH:[
        { name:'BNM Card Block Notification',       type:'regulatory', minutes:3.8, rationalisable:false, note:'Bank Negara Malaysia payment system reporting obligation' },
      ],
      UK:[
        { name:'Chargeback Eligibility Assessment', type:'regulatory', minutes:4.0, rationalisable:false, note:'FCA consumer protection — chargeback eligibility must be assessed at block time' },
        { name:'Written Block Confirmation',         type:'preference', minutes:2.5, rationalisable:true, note:'Paper confirmation; email serves same purpose under UK policy' },
      ],
      HASE:[
        { name:'HSBC Alert Centre Update',           type:'platform',  minutes:3.1, rationalisable:false, note:'HSBC internal fraud alert system notification' },
      ],
    },
  },
  {
    journeyId:'J041', journeyName:'KYC Refresh', base:'SGH',
    markets:{
      SGH:  { steps:14, manualSteps:7, autoSteps:5, decisions:2, avgMinPerStep:4.0, totalMin:56.0, hasData:true  },
      HK:   { steps:21, manualSteps:12,autoSteps:5, decisions:4, avgMinPerStep:5.0, totalMin:105., hasData:true  },
      MYH:  { steps:16, manualSteps:9, autoSteps:4, decisions:3, avgMinPerStep:4.4, totalMin:70.4, hasData:true  },
      UK:   { steps:19, manualSteps:10,autoSteps:6, decisions:3, avgMinPerStep:4.8, totalMin:91.2, hasData:true  },
      HASE: { steps:17, manualSteps:9, autoSteps:6, decisions:2, avgMinPerStep:4.5, totalMin:76.5, hasData:true  },
      MX:   NI, FD: NI,
    },
    deltas:{
      HK:[
        { name:'HKMA Annual KYC Declaration Form',   type:'regulatory', minutes:8.0,  rationalisable:false, note:'AMLO-mandated annual declaration; paper form required' },
        { name:'PEP Enhanced DD Screen',             type:'regulatory', minutes:10.0, rationalisable:false, note:'Enhanced DD for Politically Exposed Persons under AMLO' },
        { name:'Beneficial Ownership Re-confirm',    type:'regulatory', minutes:7.0,  rationalisable:false, note:'FATF beneficial ownership refresh requirement' },
        { name:'Manual AML Actimize Re-run',         type:'duplicate',  minutes:6.0,  rationalisable:true,  note:'AML Screening SP already runs Actimize; manual trigger in parallel is redundant' },
        { name:'Paper File Creation for 7yr Retention', type:'duplicate', minutes:5.0, rationalisable:true, note:'DMS Service already handles compliant retention; paper copy adds no value' },
        { name:'Branch Supervisor Counter Sign',     type:'preference', minutes:5.5,  rationalisable:true,  note:'Workflow approval handles this; counter-sign is a holdover from 2015' },
        { name:'Legacy SWIFT Compliance System Update', type:'platform', minutes:7.5, rationalisable:true, note:'SWIFT system migration to Group KYC Hub in progress; currently dual-written' },
      ],
      MYH:[
        { name:'BNM KYC Refresh Notification',       type:'regulatory', minutes:5.0,  rationalisable:false, note:'Bank Negara reporting requirement for periodic KYC' },
        { name:'CCRIS Check',                        type:'regulatory', minutes:4.0,  rationalisable:false, note:'Credit Bureau Malaysia check required in MYH KYC refresh' },
      ],
      UK:[
        { name:'HMRC CRS/FATCA Re-confirm',          type:'regulatory', minutes:7.0,  rationalisable:false, note:'UK HMRC CRS annual re-confirmation at KYC refresh' },
        { name:'FCA Consumer Duty Risk Assessment',  type:'regulatory', minutes:6.0,  rationalisable:false, note:'Aug 2023 FCA Consumer Duty mandated at KYC review' },
        { name:'Sanctions Re-screen (OFSI)',         type:'regulatory', minutes:5.0,  rationalisable:false, note:'OFSI UK sanctions list re-check required at KYC refresh' },
        { name:'Manual CHAPS Payment Check',         type:'platform',   minutes:5.0,  rationalisable:true,  note:'Payment behaviour check uses old CHAPS feed; API available but not wired' },
        { name:'Physical Document Re-certification', type:'preference', minutes:8.0,  rationalisable:true,  note:'Digital certified copies accepted under updated UK policy since 2022' },
      ],
      HASE:[
        { name:'HSBC Group CDD Standards Check',     type:'platform',   minutes:7.0,  rationalisable:false, note:'HSBC Group Customer Due Diligence framework — mandatory step' },
        { name:'HSBC PEP Internal Classification',   type:'regulatory', minutes:6.5,  rationalisable:false, note:'Internal PEP list cross-check per HSBC Group AML policy' },
        { name:'Dual Control Review',                type:'duplicate',  minutes:5.0,  rationalisable:true,  note:'Workflow approval sub-process covers dual control; legacy carry-over' },
      ],
    },
  },
  {
    journeyId:'J009', journeyName:'Account Closure', base:'SGH',
    markets:{
      SGH:  { steps:11, manualSteps:5, autoSteps:4, decisions:2, avgMinPerStep:3.2, totalMin:35.2, hasData:true  },
      HK:   { steps:15, manualSteps:8, autoSteps:4, decisions:3, avgMinPerStep:3.9, totalMin:58.5, hasData:true  },
      MYH:  { steps:13, manualSteps:6, autoSteps:4, decisions:3, avgMinPerStep:3.5, totalMin:45.5, hasData:true  },
      UK:   { steps:14, manualSteps:7, autoSteps:5, decisions:2, avgMinPerStep:3.8, totalMin:53.2, hasData:true  },
      HASE: { steps:12, manualSteps:5, autoSteps:5, decisions:2, avgMinPerStep:3.4, totalMin:40.8, hasData:true  },
      MX:   NI, FD: NI,
    },
    deltas:{
      HK:[
        { name:'HKMA Dormant Account Notification', type:'regulatory', minutes:5.0, rationalisable:false, note:'HKMA requires notification for accounts open >10yr' },
        { name:'Cheque Book Surrender Verification', type:'regulatory', minutes:4.5, rationalisable:false, note:'HK cheque clearing board requirement' },
        { name:'Manual Stop Payment Screen',         type:'duplicate',  minutes:5.5, rationalisable:true,  note:'Stop payment automated via T24 API; manual screen is duplicate' },
        { name:'Paper Closure Confirmation',         type:'preference', minutes:3.5, rationalisable:true,  note:'Digital letter achieves FCA equivalent; paper dispatch preference only' },
      ],
      MYH:[
        { name:'BNM Closure Reporting',              type:'regulatory', minutes:4.5, rationalisable:false, note:'BNM quarterly closure data submission' },
        { name:'PTPTN Deduction Check',              type:'regulatory', minutes:4.0, rationalisable:false, note:'Malaysian student loan check on account closure' },
      ],
      UK:[
        { name:'CASS Account Switching Eligibility', type:'regulatory', minutes:5.0, rationalisable:false, note:'Current Account Switch Service check mandatory for current accounts' },
        { name:'ISA Transfer Obligation Check',      type:'regulatory', minutes:4.5, rationalisable:false, note:'HMRC ISA transfer rules must be checked before closure' },
        { name:'Cheque Clearing Confirmation',       type:'platform',   minutes:5.5, rationalisable:true,  note:'Faster Payments API call available but not integrated in UK workflow yet' },
      ],
      HASE:[
        { name:'HSBC Group Exit Checklist',          type:'platform',   minutes:7.5, rationalisable:false, note:'HSBC Group account exit protocol — required for Group-wide reporting' },
      ],
    },
  },
]

// ── Auto-layout BPMN Viewer ──────────────────────────────────────────────────
// Fetches .bpmn XML, parses it, auto-lays out tasks into swimlanes, renders SVG

const TASK_TYPES = new Set([
  'userTask','serviceTask','manualTask','businessRuleTask','sendTask',
  'receiveTask','scriptTask','subProcess','callActivity',
])

const BPMN_STATUS_FILL: Record<string, { fill: string; stroke: string; text: string }> = {
  userTask:         { fill:'rgba(239,68,68,0.10)', stroke:'#ef4444', text:'#fca5a5' },
  manualTask:       { fill:'rgba(239,68,68,0.10)', stroke:'#ef4444', text:'#fca5a5' },
  serviceTask:      { fill:'rgba(0,212,170,0.10)', stroke:'#00d4aa', text:'#5eead4' },
  subProcess:       { fill:'rgba(76,158,255,0.08)',stroke:'#4c9eff', text:'#93c5fd' },
  callActivity:     { fill:'rgba(76,158,255,0.08)',stroke:'#4c9eff', text:'#93c5fd' },
  exclusiveGateway: { fill:'transparent',           stroke:'#3a3a5c', text:'#6b7280' },
  parallelGateway:  { fill:'transparent',           stroke:'#3a3a5c', text:'#6b7280' },
  startEvent:       { fill:'rgba(34,197,94,0.15)', stroke:'#22c55e', text:'#86efac' },
  endEvent:         { fill:'rgba(239,68,68,0.10)', stroke:'#ef4444', text:'#fca5a5' },
  default:          { fill:'rgba(100,116,139,0.08)',stroke:'#475569',text:'#94a3b8' },
}

function bpmnStyle(type: string) {
  return BPMN_STATUS_FILL[type] ?? BPMN_STATUS_FILL.default
}

/** Topological sort by sequence flows to determine render order */
function topoSort(tasks: ParsedTask[], flows: ParsedFlow[]): ParsedTask[] {
  const taskMap = new Map(tasks.map(t => [t.id, t]))
  const adj = new Map<string, string[]>()
  const inDeg = new Map<string, number>()
  tasks.forEach(t => { adj.set(t.id, []); inDeg.set(t.id, 0) })
  flows.forEach(f => {
    if (taskMap.has(f.sourceRef) && taskMap.has(f.targetRef)) {
      adj.get(f.sourceRef)!.push(f.targetRef)
      inDeg.set(f.targetRef, (inDeg.get(f.targetRef) ?? 0) + 1)
    }
  })
  const queue = tasks.filter(t => (inDeg.get(t.id) ?? 0) === 0).map(t => t.id)
  const sorted: string[] = []
  while (queue.length) {
    const id = queue.shift()!
    sorted.push(id)
    for (const next of adj.get(id) ?? []) {
      const d = (inDeg.get(next) ?? 1) - 1
      inDeg.set(next, d)
      if (d === 0) queue.push(next)
    }
  }
  // Append any remaining (cycles)
  tasks.forEach(t => { if (!sorted.includes(t.id)) sorted.push(t.id) })
  return sorted.map(id => taskMap.get(id)!).filter(Boolean)
}

interface LayoutNode {
  task: ParsedTask
  lane: string
  col: number
  row: number
  cx: number
  cy: number
}

function autoLayout(parsed: ParsedProcess) {
  const TW = 150, TH = 56, HGAP = 30, VGAP = 0
  const LANE_H = 120, HEADER_H = 30, LANE_LABEL_W = 100

  // Build lane map: task ID → lane name
  const laneOfTask = new Map<string, string>()
  parsed.lanes.forEach(ln => ln.flowNodeRefs.forEach(ref => laneOfTask.set(ref, ln.name)))

  // Determine unique lanes in order
  const laneOrder: string[] = []
  parsed.lanes.forEach(ln => { if (!laneOrder.includes(ln.name)) laneOrder.push(ln.name) })
  // Fallback if no lanes defined
  if (laneOrder.length === 0) laneOrder.push('Process')

  // Topo-sort tasks
  const sorted = topoSort(parsed.tasks, parsed.flows)

  // Assign columns per lane
  const laneCol = new Map<string, number>()
  laneOrder.forEach(ln => laneCol.set(ln, 0))

  const nodes: LayoutNode[] = []
  const taskPos = new Map<string, LayoutNode>()

  for (const task of sorted) {
    const lane = laneOfTask.get(task.id) ?? laneOrder[0]
    const row = laneOrder.indexOf(lane)
    const col = laneCol.get(lane) ?? 0
    laneCol.set(lane, col + 1)

    const cx = LANE_LABEL_W + col * (TW + HGAP) + TW / 2 + 20
    const cy = HEADER_H + row * (LANE_H + VGAP) + LANE_H / 2

    const node: LayoutNode = { task, lane, col, row, cx, cy }
    nodes.push(node)
    taskPos.set(task.id, node)
  }

  const maxCol = Math.max(...Array.from(laneCol.values()), 1)
  const svgW = LANE_LABEL_W + maxCol * (TW + HGAP) + 60
  const svgH = HEADER_H + laneOrder.length * (LANE_H + VGAP) + 10

  return { nodes, laneOrder, svgW, svgH, taskPos, TW, TH, LANE_H, HEADER_H, LANE_LABEL_W, VGAP }
}

function BpmnFlowViewer({ journeyId }: { journeyId: string }) {
  const [parsed, setParsed]   = useState<ParsedProcess | null>(null)
  const [error, setError]     = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [hoveredTask, setHoveredTask] = useState<string | null>(null)

  const fetchBpmn = useCallback(async () => {
    setLoading(true)
    setError(null)
    setParsed(null)
    const path = BPMN_FILE[journeyId]
    if (!path) { setError('No BPMN file mapped for this journey'); setLoading(false); return }
    try {
      const resp = await fetch(path)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const xml = await resp.text()
      const result = parseBpmnXml(xml, path.split('/').pop() ?? 'unknown.bpmn')
      if ('error' in result) { setError(result.error); setLoading(false); return }
      setParsed(result)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load BPMN')
    }
    setLoading(false)
  }, [journeyId])

  useEffect(() => { fetchBpmn() }, [fetchBpmn])

  if (loading) return <div style={{ padding:16, fontSize:11, color:'var(--text-muted)' }}>Loading BPMN…</div>
  if (error)   return <div style={{ padding:16, fontSize:11, color:'#f43f5e' }}>⚠ {error}</div>
  if (!parsed) return null

  const { nodes, laneOrder, svgW, svgH, taskPos, TW, TH, LANE_H, HEADER_H, LANE_LABEL_W, VGAP } = autoLayout(parsed)
  const hovered = hoveredTask ? parsed.tasks.find(t => t.id === hoveredTask) : null

  return (
    <div style={{ position:'relative' }}>
      <div style={{ overflowX:'auto', overflowY:'hidden', background:'#090912', borderRadius:6, border:'1px solid #252545' }}>
        <svg width={svgW} height={svgH} style={{ display:'block', minWidth:svgW }}>
          <defs>
            <marker id="bpmn-arrow" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
              <path d="M0,0 L0,6 L8,3 z" fill="#3a3a5c" />
            </marker>
          </defs>

          {/* Background */}
          <rect x={0} y={0} width={svgW} height={svgH} fill="#090912" rx={6} />

          {/* Lane backgrounds + labels */}
          {laneOrder.map((lane, idx) => {
            const y = HEADER_H + idx * (LANE_H + VGAP)
            return (
              <g key={lane}>
                <rect x={LANE_LABEL_W} y={y} width={svgW - LANE_LABEL_W} height={LANE_H}
                  fill={idx % 2 === 0 ? '#0a0a18' : '#0c0c1e'} stroke="#1c1c36" strokeWidth={1} />
                <text x={LANE_LABEL_W - 8} y={y + LANE_H / 2} textAnchor="end" dominantBaseline="middle"
                  fill="#454a62" fontSize={10} fontWeight={600} fontFamily="Inter,sans-serif">
                  {lane}
                </text>
              </g>
            )
          })}

          {/* Sequence flows */}
          {parsed.flows.map(f => {
            const from = taskPos.get(f.sourceRef)
            const to = taskPos.get(f.targetRef)
            if (!from || !to) return null
            const x1 = from.cx + TW / 2
            const y1 = from.cy
            const x2 = to.cx - TW / 2
            const y2 = to.cy

            let d: string
            if (from.row === to.row) {
              // Same lane — straight horizontal
              d = `M ${x1} ${y1} L ${x2} ${y2}`
            } else {
              // Cross-lane — curved
              const midX = (x1 + x2) / 2
              d = `M ${x1} ${y1} C ${midX} ${y1} ${midX} ${y2} ${x2} ${y2}`
            }
            return (
              <g key={f.id}>
                <path d={d} fill="none" stroke="#3a3a5c" strokeWidth={1.2} markerEnd="url(#bpmn-arrow)" />
                {f.name && (
                  <text x={(x1+x2)/2} y={Math.min(y1,y2)-6} textAnchor="middle" fill="#454a62" fontSize={8} fontFamily="Inter,sans-serif">
                    {f.name.length > 20 ? f.name.slice(0,18) + '…' : f.name}
                  </text>
                )}
              </g>
            )
          })}

          {/* Task nodes */}
          {nodes.map(n => {
            const st = bpmnStyle(n.task.type)
            const isEvent = n.task.type === 'startEvent' || n.task.type === 'endEvent'
            const isGateway = n.task.type === 'exclusiveGateway' || n.task.type === 'parallelGateway'
                           || n.task.type === 'inclusiveGateway' || n.task.type === 'eventBasedGateway'
            const isHovered = hoveredTask === n.task.id

            if (isEvent) {
              const r = 18
              return (
                <g key={n.task.id}
                  onMouseEnter={() => setHoveredTask(n.task.id)}
                  onMouseLeave={() => setHoveredTask(null)}
                  style={{ cursor:'pointer' }}
                >
                  <circle cx={n.cx} cy={n.cy} r={r} fill={st.fill} stroke={st.stroke}
                    strokeWidth={n.task.type === 'endEvent' ? 3 : 2} />
                  <text x={n.cx} y={n.cy + r + 12} textAnchor="middle" fill="#6b7280" fontSize={8} fontFamily="Inter,sans-serif">
                    {(n.task.name || n.task.id).slice(0, 30)}
                  </text>
                </g>
              )
            }

            if (isGateway) {
              const sz = 18
              return (
                <g key={n.task.id}
                  onMouseEnter={() => setHoveredTask(n.task.id)}
                  onMouseLeave={() => setHoveredTask(null)}
                  style={{ cursor:'pointer' }}
                >
                  <polygon
                    points={`${n.cx},${n.cy-sz} ${n.cx+sz},${n.cy} ${n.cx},${n.cy+sz} ${n.cx-sz},${n.cy}`}
                    fill="#1a1a30" stroke="#3a3a5c" strokeWidth={1.5} />
                  <text x={n.cx} y={n.cy+5} textAnchor="middle" fill="#6b7280" fontSize={13} fontWeight="bold" fontFamily="Inter,sans-serif">
                    {n.task.type === 'exclusiveGateway' ? '×' : n.task.type === 'parallelGateway' ? '+' : '○'}
                  </text>
                  <text x={n.cx} y={n.cy + sz + 12} textAnchor="middle" fill="#6b7280" fontSize={8} fontFamily="Inter,sans-serif">
                    {(n.task.name || '').slice(0, 25)}
                  </text>
                </g>
              )
            }

            // Regular tasks
            const bx = n.cx - TW / 2, by = n.cy - TH / 2
            const isTask = TASK_TYPES.has(n.task.type)
            const label = n.task.name || n.task.id
            // Word-wrap label into lines
            const words = label.split(' ')
            const lines: string[] = []
            let cur = ''
            for (const w of words) {
              if ((cur + ' ' + w).trim().length > 22) { lines.push(cur); cur = w }
              else cur = (cur + ' ' + w).trim()
            }
            if (cur) lines.push(cur)

            return (
              <g key={n.task.id}
                onMouseEnter={() => setHoveredTask(n.task.id)}
                onMouseLeave={() => setHoveredTask(null)}
                style={{ cursor:'pointer' }}
              >
                {isHovered && (
                  <rect x={bx-2} y={by-2} width={TW+4} height={TH+4} rx={7}
                    fill="none" stroke="#f97316" strokeWidth={2} opacity={0.7} />
                )}
                <rect x={bx} y={by} width={TW} height={TH} rx={5}
                  fill={st.fill} stroke={st.stroke}
                  strokeWidth={n.task.type === 'subProcess' || n.task.type === 'callActivity' ? 2 : 1.3} />
                {(n.task.type === 'subProcess' || n.task.type === 'callActivity') && (
                  <rect x={bx+3} y={by+3} width={TW-6} height={TH-6} rx={3}
                    fill="none" stroke={st.stroke} strokeWidth={0.6} opacity={0.5} />
                )}
                {/* Task type icon */}
                {isTask && (
                  <text x={bx+8} y={by+12} fill={st.text} fontSize={8} fontWeight={700} fontFamily="Inter,sans-serif"
                    style={{ textTransform:'uppercase' as const, letterSpacing:'0.05em' }}>
                    {n.task.type === 'userTask' ? '👤' : n.task.type === 'serviceTask' ? '⚙' : n.task.type === 'subProcess' ? '⊞' : '●'}
                  </text>
                )}
                {lines.slice(0, 3).map((line, i) => (
                  <text key={i} x={n.cx} y={n.cy - (Math.min(lines.length,3) - 1) * 6 + i * 12}
                    textAnchor="middle" fill={st.text} fontSize={9.5} fontWeight={500} fontFamily="Inter,sans-serif">
                    {line}
                  </text>
                ))}
              </g>
            )
          })}
        </svg>
      </div>

      {/* Hover tooltip */}
      {hovered && hovered.documentation && (
        <div style={{
          position:'absolute', bottom:'100%', left:16, marginBottom:8,
          maxWidth:400, padding:'8px 12px', borderRadius:6,
          background:'var(--bg-card)', border:'1px solid var(--border)',
          boxShadow:'0 4px 16px rgba(0,0,0,0.4)', zIndex:10,
        }}>
          <div style={{ fontSize:10, fontWeight:700, color:'var(--text-primary)', marginBottom:4 }}>{hovered.name}</div>
          <div style={{ fontSize:10, color:'var(--text-secondary)', lineHeight:1.5 }}>{hovered.documentation}</div>
        </div>
      )}

      {/* Legend */}
      <div style={{ display:'flex', gap:12, marginTop:8, flexWrap:'wrap' }}>
        {[
          ['#ef4444','User / Manual Task'],
          ['#00d4aa','Service Task (Auto)'],
          ['#4c9eff','Sub-Process / Call'],
          ['#22c55e','Start Event'],
        ].map(([c, l]) => (
          <div key={l} style={{ display:'flex', alignItems:'center', gap:4, fontSize:9, color:'var(--text-muted)' }}>
            <span style={{ width:8, height:8, borderRadius:2, background:c, display:'inline-block' }} /> {l}
          </div>
        ))}
        <span style={{ fontSize:9, color:'var(--text-muted)', marginLeft:'auto' }}>
          Hover tasks for documentation · Source: SGH as-is BPMN upload
        </span>
      </div>
    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const TYPE_META: Record<DeltaType, { label: string; color: string; bg: string }> = {
  regulatory: { label:'Regulatory',  color:'#60a5fa', bg:'rgba(96,165,250,0.12)' },
  platform:   { label:'Platform',    color:'#a78bfa', bg:'rgba(167,139,250,0.12)' },
  preference: { label:'Preference',  color:'#f97316', bg:'rgba(249,115,22,0.12)' },
  duplicate:  { label:'Duplicate',   color:'#f43f5e', bg:'rgba(244,63,94,0.12)'  },
}

const MARKET_META: Record<string, { flag: string; label: string }> = {
  SGH:  { flag:'🇸🇬', label:'Singapore' },
  HK:   { flag:'🇭🇰', label:'Hong Kong' },
  MYH:  { flag:'🇲🇾', label:'Malaysia' },
  UK:   { flag:'🇬🇧', label:'UK' },
  HASE: { flag:'🏦',   label:'HASE' },
  MX:   { flag:'🇲🇽', label:'Mexico' },
  FD:   { flag:'🌐',   label:'FD' },
}

function pct(val: number, max: number) { return Math.max(2, Math.round((val / max) * 100)) }

// ── Component ─────────────────────────────────────────────────────────────────

export default function ProcessStepAnalyser() {
  const [selectedId, setSelectedId] = useState('J001')
  const [focusMkt,   setFocusMkt]   = useState<string | null>('HK')
  const [showBpmn,   setShowBpmn]   = useState(false)

  const journey  = STEP_DATA.find(j => j.journeyId === selectedId) ?? STEP_DATA[0]
  const assessed = MARKETS.filter(m => journey.markets[m]?.hasData)
  const maxSteps = Math.max(...assessed.map(m => journey.markets[m].steps))
  const maxMin   = Math.max(...assessed.map(m => journey.markets[m].totalMin))

  const baseSteps = journey.markets['SGH'].steps

  const focusDeltas = focusMkt && journey.deltas[focusMkt] ? journey.deltas[focusMkt] : []
  const rationalisableCount = focusDeltas.filter(d => d.rationalisable).length
  const rationalisableMin   = focusDeltas.filter(d => d.rationalisable).reduce((s, d) => s + d.minutes, 0)
  const focusProfile        = focusMkt ? journey.markets[focusMkt] : null

  const hasBpmn = !!BPMN_FILE[selectedId]

  return (
    <div className="section-card" style={{ marginTop: 12 }}>
      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12, flexWrap:'wrap', gap:8 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div className="section-label" style={{ margin:0 }}>Process Step Analyser</div>
          <span style={{ fontSize:10, color:'var(--text-muted)', background:'var(--bg-card)', border:'1px solid var(--border)', padding:'2px 7px', borderRadius:3 }}>
            cross-market
          </span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
          <select
            value={selectedId}
            onChange={e => { setSelectedId(e.target.value); setFocusMkt('HK'); setShowBpmn(false) }}
            style={{ fontSize:11, padding:'4px 8px', background:'var(--bg-card)', color:'var(--text-primary)', border:'1px solid var(--border)', borderRadius:4 }}
          >
            {STEP_DATA.map(j => <option key={j.journeyId} value={j.journeyId}>{j.journeyId} — {j.journeyName}</option>)}
          </select>
          {hasBpmn && (
            <button
              onClick={() => setShowBpmn(v => !v)}
              style={{
                fontSize:10, padding:'4px 10px', borderRadius:4, cursor:'pointer',
                border: `1px solid ${showBpmn ? 'var(--accent-teal)' : 'var(--border)'}`,
                background: showBpmn ? 'rgba(0,212,170,0.10)' : 'var(--bg-card)',
                color: showBpmn ? 'var(--accent-teal)' : 'var(--text-secondary)',
                fontWeight: showBpmn ? 700 : 500,
              }}
            >
              {showBpmn ? '▾ Hide BPMN' : '▸ View As-Is BPMN'}
            </button>
          )}
          <span style={{ fontSize:10, color:'var(--text-muted)' }}>
            SGH as-is baseline: <strong style={{ color:'var(--accent-teal)' }}>{baseSteps} steps</strong>
          </span>
        </div>
      </div>

      {/* ── As-Is BPMN flow diagram ────────────────────────────────────── */}
      {showBpmn && hasBpmn && (
        <div style={{ marginBottom:14 }}>
          <div style={{ fontSize:10, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:8 }}>
            As-Is Process Flow — {journey.journeyName} (SGH Baseline)
          </div>
          <BpmnFlowViewer journeyId={selectedId} />
        </div>
      )}

      {/* Step count + duration bars */}
      <div className="grid-2" style={{ gap:12 }}>

        {/* Step count bars */}
        <div>
          <div style={{ fontSize:10, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:8 }}>
            Process Steps (tasks + decisions)
          </div>
          {MARKETS.map(m => {
            const p = journey.markets[m]
            if (!p.hasData) return (
              <div key={m} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
                <span style={{ width:38, fontSize:10, color:'var(--text-muted)', textAlign:'right' }}>{MARKET_META[m].flag} {m}</span>
                <span style={{ fontSize:9, color:'var(--text-muted)', fontStyle:'italic' }}>not yet assessed</span>
              </div>
            )
            const extra = p.steps - baseSteps
            const isBase = m === 'SGH'
            const isFocus = m === focusMkt
            return (
              <div key={m}
                style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6, cursor: isBase ? 'default' : 'pointer', padding:'2px 4px', borderRadius:4, background: isFocus ? 'rgba(0,212,170,0.06)' : 'transparent', border: isFocus ? '1px solid rgba(0,212,170,0.25)' : '1px solid transparent' }}
                onClick={() => !isBase && setFocusMkt(m === focusMkt ? null : m)}
                title={isBase ? 'SGH is the baseline' : `Click to analyse ${m} delta`}
              >
                <span style={{ width:38, fontSize:10, color: isFocus ? 'var(--accent-teal)' : 'var(--text-secondary)', textAlign:'right', fontWeight: isFocus ? 700 : 400 }}>
                  {MARKET_META[m].flag} {m}
                </span>
                <div style={{ flex:1, height:14, background:'var(--bg-card)', borderRadius:3, overflow:'hidden', position:'relative' }}>
                  {/* base bar (SGH portion) */}
                  <div style={{ position:'absolute', left:0, top:0, height:'100%', width:`${pct(Math.min(p.steps, baseSteps), maxSteps)}%`, background:'var(--accent-teal)', opacity: isBase ? 1 : 0.35, borderRadius:2 }} />
                  {/* extra steps */}
                  {extra > 0 && (
                    <div style={{ position:'absolute', left:`${pct(baseSteps, maxSteps)}%`, top:0, height:'100%', width:`${pct(extra, maxSteps)}%`, background: isBase ? 'var(--accent-teal)' : 'var(--accent-orange)', borderRadius:2 }} />
                  )}
                </div>
                <span style={{ width:22, fontSize:11, fontWeight:700, color: isBase ? 'var(--accent-teal)' : extra > 3 ? 'var(--accent-orange)' : 'var(--text-primary)', textAlign:'right' }}>{p.steps}</span>
                {!isBase && extra > 0 && (
                  <span style={{ fontSize:9, color:'var(--accent-orange)', width:22 }}>+{extra}</span>
                )}
                {!isBase && extra <= 0 && <span style={{ width:22 }} />}
              </div>
            )
          })}
        </div>

        {/* Duration bars */}
        <div>
          <div style={{ fontSize:10, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:8 }}>
            Total Process Duration (minutes)
          </div>
          {MARKETS.map(m => {
            const p = journey.markets[m]
            if (!p.hasData) return (
              <div key={m} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
                <span style={{ width:38, fontSize:10, color:'var(--text-muted)', textAlign:'right' }}>{MARKET_META[m].flag} {m}</span>
                <span style={{ fontSize:9, color:'var(--text-muted)', fontStyle:'italic' }}>—</span>
              </div>
            )
            const isBase = m === 'SGH'
            const isFocus = m === focusMkt
            const baseMin = journey.markets['SGH'].totalMin
            const extraMin = p.totalMin - baseMin
            return (
              <div key={m} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
                <span style={{ width:38, fontSize:10, color: isFocus ? 'var(--accent-teal)' : 'var(--text-secondary)', textAlign:'right', fontWeight: isFocus ? 700 : 400 }}>
                  {MARKET_META[m].flag} {m}
                </span>
                <div style={{ flex:1, height:14, background:'var(--bg-card)', borderRadius:3, overflow:'hidden', position:'relative' }}>
                  <div style={{ position:'absolute', left:0, top:0, height:'100%', width:`${pct(Math.min(p.totalMin, baseMin), maxMin)}%`, background:'var(--accent-blue)', opacity: isBase ? 1 : 0.35, borderRadius:2 }} />
                  {extraMin > 0 && (
                    <div style={{ position:'absolute', left:`${pct(baseMin, maxMin)}%`, top:0, height:'100%', width:`${pct(extraMin, maxMin)}%`, background:isBase ? 'var(--accent-blue)' : 'var(--accent-orange)', borderRadius:2 }} />
                  )}
                </div>
                <span style={{ width:30, fontSize:11, fontWeight:700, color: isBase ? 'var(--accent-blue)' : extraMin > 15 ? 'var(--accent-orange)' : 'var(--text-primary)', textAlign:'right' }}>{p.totalMin.toFixed(0)}m</span>
              </div>
            )
          })}
          {/* Step type legend */}
          <div style={{ display:'flex', gap:10, marginTop:10, flexWrap:'wrap' }}>
            <div style={{ display:'flex', alignItems:'center', gap:4, fontSize:9, color:'var(--text-muted)' }}>
              <span style={{ width:8, height:8, borderRadius:2, background:'var(--accent-teal)', display:'inline-block' }} /> Base (SGH)
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:4, fontSize:9, color:'var(--text-muted)' }}>
              <span style={{ width:8, height:8, borderRadius:2, background:'var(--accent-orange)', display:'inline-block' }} /> Additional vs SGH
            </div>
          </div>
        </div>
      </div>

      {/* Step composition row */}
      <div style={{ marginTop:10, display:'flex', gap:8, overflowX:'auto', paddingBottom:2 }}>
        {assessed.map(m => {
          const p = journey.markets[m]
          const isFocus = m === focusMkt
          const isBase = m === 'SGH'
          return (
            <div key={m}
              style={{ flex:'0 0 auto', minWidth:80, padding:'6px 8px', borderRadius:6, background: isFocus ? 'rgba(0,212,170,0.08)' : 'var(--bg-card)', border: isFocus ? '1px solid rgba(0,212,170,0.35)' : '1px solid var(--border)', cursor: isBase ? 'default' : 'pointer', textAlign:'center' }}
              onClick={() => !isBase && setFocusMkt(m === focusMkt ? null : m)}
            >
              <div style={{ fontSize:9, color: isFocus ? 'var(--accent-teal)' : 'var(--text-muted)', marginBottom:4, fontWeight: isFocus ? 700 : 400 }}>{MARKET_META[m].flag} {m}</div>
              <div style={{ display:'flex', height:24, borderRadius:3, overflow:'hidden', gap:1 }}>
                <div style={{ flex: p.manualSteps,  background:'var(--accent-orange)', opacity:0.85 }} title={`Manual: ${p.manualSteps}`} />
                <div style={{ flex: p.autoSteps,    background:'var(--accent-teal)',   opacity:0.85 }} title={`Auto: ${p.autoSteps}`} />
                <div style={{ flex: p.decisions,    background:'var(--accent-blue)',   opacity:0.85 }} title={`Decisions: ${p.decisions}`} />
              </div>
              <div style={{ fontSize:9, color:'var(--text-secondary)', marginTop:4 }}>{p.steps} steps · {p.avgMinPerStep.toFixed(1)}m avg</div>
            </div>
          )
        })}
      </div>
      <div style={{ display:'flex', gap:10, marginTop:4, flexWrap:'wrap' }}>
        {[['var(--accent-orange)','Manual'],['var(--accent-teal)','Automated'],['var(--accent-blue)','Decision']].map(([c, l]) => (
          <div key={l} style={{ display:'flex', alignItems:'center', gap:4, fontSize:9, color:'var(--text-muted)' }}>
            <span style={{ width:8, height:8, borderRadius:2, background:c, display:'inline-block' }} /> {l}
          </div>
        ))}
      </div>

      {/* Delta analysis panel */}
      <div style={{ marginTop:14, borderTop:'1px solid var(--border)', paddingTop:12 }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10, flexWrap:'wrap', gap:8 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <span style={{ fontSize:11, fontWeight:700, color:'var(--text-primary)' }}>Delta Analysis</span>
            {focusMkt ? (
              <span style={{ fontSize:10, color:'var(--text-secondary)' }}>
                {MARKET_META[focusMkt]?.flag} {focusMkt} vs {MARKET_META['SGH'].flag} SGH baseline
              </span>
            ) : (
              <span style={{ fontSize:10, color:'var(--text-muted)' }}>← click a market bar to inspect its extra steps</span>
            )}
          </div>
          {focusMkt && focusProfile && rationalisableCount > 0 && (
            <div style={{ display:'flex', gap:6, alignItems:'center' }}>
              <span style={{ fontSize:10, padding:'3px 8px', borderRadius:4, background:'rgba(244,63,94,0.12)', color:'#f43f5e', fontWeight:700 }}>
                {rationalisableCount} removable step{rationalisableCount > 1 ? 's' : ''}
              </span>
              <span style={{ fontSize:10, padding:'3px 8px', borderRadius:4, background:'rgba(249,115,22,0.12)', color:'var(--accent-orange)', fontWeight:700 }}>
                ~{rationalisableMin.toFixed(0)} min/transaction recoverable
              </span>
            </div>
          )}
        </div>

        {focusMkt && focusDeltas.length === 0 && (
          <div style={{ fontSize:11, color:'var(--text-muted)', fontStyle:'italic', padding:'10px 0' }}>
            {focusProfile?.hasData ? `${focusMkt} runs the same process as SGH with no extra steps.` : `${focusMkt} has not yet been assessed — upload a BPMN to enable delta analysis.`}
          </div>
        )}

        {focusMkt && focusDeltas.length > 0 && (
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign:'left', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'4px 8px 4px 0', borderBottom:'1px solid var(--border)' }}>Extra Step</th>
                  <th style={{ textAlign:'center', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'4px 8px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>Type</th>
                  <th style={{ textAlign:'center', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'4px 8px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>Min / tx</th>
                  <th style={{ textAlign:'center', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'4px 8px', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' }}>Action</th>
                  <th style={{ textAlign:'left', fontSize:9, color:'var(--text-muted)', fontWeight:600, padding:'4px 0 4px 8px', borderBottom:'1px solid var(--border)' }}>Rationale</th>
                </tr>
              </thead>
              <tbody>
                {focusDeltas.map((d, i) => {
                  const meta = TYPE_META[d.type]
                  return (
                    <tr key={i} style={{ borderBottom:'1px solid var(--border-light)' }}>
                      <td style={{ fontSize:11, padding:'6px 8px 6px 0', color:'var(--text-primary)', fontWeight:500 }}>{d.name}</td>
                      <td style={{ padding:'6px 8px', textAlign:'center' }}>
                        <span style={{ fontSize:9, padding:'2px 7px', borderRadius:4, background:meta.bg, color:meta.color, fontWeight:700, whiteSpace:'nowrap' }}>
                          {meta.label}
                        </span>
                      </td>
                      <td style={{ textAlign:'center', padding:'6px 8px', fontSize:11, fontWeight:700, color:'var(--text-secondary)' }}>{d.minutes.toFixed(1)}</td>
                      <td style={{ textAlign:'center', padding:'6px 8px' }}>
                        {d.rationalisable ? (
                          <span style={{ fontSize:9, padding:'2px 7px', borderRadius:4, background:'rgba(244,63,94,0.12)', color:'#f43f5e', fontWeight:700, whiteSpace:'nowrap' }}>
                            ✕ Remove
                          </span>
                        ) : (
                          <span style={{ fontSize:9, padding:'2px 7px', borderRadius:4, background:'rgba(100,116,139,0.12)', color:'var(--text-muted)', fontWeight:600, whiteSpace:'nowrap' }}>
                            ✓ Keep
                          </span>
                        )}
                      </td>
                      <td style={{ fontSize:10, padding:'6px 0 6px 8px', color:'var(--text-muted)', lineHeight:1.4 }}>{d.note}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* Summary strip */}
            <div style={{ marginTop:10, display:'flex', gap:16, flexWrap:'wrap' }}>
              {Object.entries(TYPE_META).map(([type, meta]) => {
                const n = focusDeltas.filter(d => d.type === type).length
                if (n === 0) return null
                return (
                  <div key={type} style={{ display:'flex', alignItems:'center', gap:5, fontSize:10 }}>
                    <span style={{ width:8, height:8, borderRadius:2, background:meta.color, display:'inline-block' }} />
                    <span style={{ color:'var(--text-secondary)' }}>{meta.label}:</span>
                    <span style={{ fontWeight:700, color:meta.color }}>{n}</span>
                  </div>
                )
              })}
              <div style={{ marginLeft:'auto', fontSize:10, color:'var(--text-muted)' }}>
                Source: cross-market process assessment · SGH BPMN as-is (verified) · indicative data for other markets
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
