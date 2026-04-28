#!/usr/bin/env node
// Seed the bpmn_process / bpmn_element / bpmn_flow tables from the hardcoded
// processData.ts definitions (Change of Address as-is + to-be).
//
// Run:  node scripts/seed-process-data.mjs
//       (requires docker containers to be up — node-api on :8080)

const API = process.env.API_BASE ?? 'http://localhost:8080'

// ── Status → automation_action mapping ───────────────────────────────────────
function toAction(status) {
  switch (status) {
    case 'automated':      return 'already_auto'
    case 'system':         return 'already_auto'
    case 'semi-automated': return 'automate'
    case 'manual':         return 'keep_manual'
    default:               return 'keep_manual'
  }
}

// ── Convert a JourneyProcess object → API SavePayload ────────────────────────
function toPayload(proc, processType) {
  const workTasks  = proc.tasks.filter(t => !['startEvent','endEvent','exclusiveGateway','parallelGateway'].includes(t.type))
  const autoTasks  = proc.tasks.filter(t => t.status === 'automated' || t.status === 'system')
  const totalFte   = proc.tasks.reduce((s, t) => s + (t.fteSaveMin ?? 0), 0)

  const elements = proc.tasks.map(t => ({
    element_id:          t.id,
    element_name:        t.label,
    element_type:        t.type,
    lane:                t.lane,
    is_automated:        t.status === 'automated' || t.status === 'system',
    zeebe_job_type:      t.connectorRef ?? null,
    called_element:      t.sublabel ?? null,
    catalogue_sp_id:     t.subProcessRef ?? null,
    match_confidence:    t.subProcessRef ? 90 : null,
    automation_action:   toAction(t.status),
    fte_saving_monthly:  t.fteSaveMin ? +(t.fteSaveMin * 20 * 100).toFixed(2) : null,  // daily×20 working days
    monthly_volume:      t.fteSaveMin ? 2000 : null,     // assumed 2k transactions/month
    minutes_per_instance: t.fteSaveMin ?? null,
  }))

  const flows = proc.flows.map(f => ({
    flow_id:      f.id,
    flow_name:    f.label ?? null,
    source_id:    f.from,
    target_id:    f.to,
    condition_expr: f.condition ?? null,
  }))

  return {
    process: {
      process_id:          proc.journeyId,
      process_name:        proc.journeyName,
      file_name:           `${proc.journeyId}_${processType}.bpmn`,
      process_type:        processType,
      journey_id:          proc.journeyId,
      loaded_by:           'seed-script',
      work_task_count:     workTasks.length,
      auto_task_count:     autoTasks.length,
      reuse_rate_pct:      +(proc.tasks.filter(t => t.subProcessRef).length / Math.max(workTasks.length,1) * 100).toFixed(1),
      auto_pct:            +(autoTasks.length / Math.max(workTasks.length,1) * 100).toFixed(1),
      potential_auto_pct:  +(proc.tasks.filter(t => t.status !== 'manual').length / Math.max(workTasks.length,1) * 100).toFixed(1),
      fte_saving_monthly:  +(totalFte * 2000 / 60).toFixed(2),  // hours/month
      fte_saving_annual:   +(totalFte * 2000 / 60 * 12).toFixed(2),
      build_cost_gbp:      null,
      all_market_fte:      +(totalFte * 2000 / 60 * 7).toFixed(2),  // 7 markets
      stp_lift_pct:        processType === 'to_be' ? 85 : 0,
    },
    elements,
    flows,
  }
}

// ── Change of Address — As-Is tasks ──────────────────────────────────────────
const asIsTasks = [
  { id:'as_start', type:'startEvent',       label:'Customer submits CoA request',      sublabel:'Branch · Phone · Post', lane:'customer', cx:70,   cy:80,  mvp:0, status:'manual', fteSaveMin:0 },
  { id:'as_T1',    type:'userTask',         label:'Create Manual Case in CRM',          sublabel:'Siebel CRM',            lane:'ops',      cx:220,  cy:205, mvp:0, status:'manual', fteSaveMin:5 },
  { id:'as_T2',    type:'userTask',         label:'Request & Receive Proof of Address', sublabel:'Branch drop-off or mail',lane:'ops',      cx:400,  cy:205, mvp:0, status:'manual', fteSaveMin:8,  wasBefore:'Customer physically brings documents to branch or posts them. Ops waits for arrival.' },
  { id:'as_T3',    type:'userTask',         label:'Manually Verify Identity Document',  sublabel:'Eye-check + CRM lookup', lane:'ops',      cx:580,  cy:205, mvp:0, status:'manual', fteSaveMin:8 },
  { id:'as_GW1',   type:'exclusiveGateway', label:'Documents Valid?',                  lane:'ops',      cx:730,  cy:205, mvp:0, status:'manual' },
  { id:'as_T4',    type:'userTask',         label:'Reject & Notify Customer',           sublabel:'Letter or phone call',   lane:'ops',      cx:730,  cy:325, mvp:0, status:'manual', fteSaveMin:0 },
  { id:'as_T5',    type:'userTask',         label:'Manually Check Address Postcode',    sublabel:'SingPost website lookup', lane:'ops',     cx:880,  cy:205, mvp:0, status:'manual', fteSaveMin:3 },
  { id:'as_GW2',   type:'exclusiveGateway', label:'AML / Fraud Check OK?',             lane:'ops',      cx:1010, cy:205, mvp:0, status:'manual' },
  { id:'as_T6',    type:'userTask',         label:'Escalate to Compliance Team',        sublabel:'Email + SharePoint',     lane:'ops',      cx:1010, cy:325, mvp:0, status:'manual', fteSaveMin:0 },
  { id:'as_T7',    type:'userTask',         label:'Manually Update Address in T24',     sublabel:'T24 browser — 23 fields',lane:'backend',  cx:960,  cy:450, mvp:0, status:'manual', fteSaveMin:12 },
  { id:'as_T8',    type:'userTask',         label:'Print & Post Confirmation Letter',   sublabel:'Batch overnight',        lane:'ops',      cx:1240, cy:205, mvp:0, status:'manual', fteSaveMin:4 },
  { id:'as_T9',    type:'userTask',         label:'Update Audit Spreadsheet',           sublabel:'SharePoint + Excel',     lane:'ops',      cx:1390, cy:205, mvp:0, status:'manual', fteSaveMin:5 },
  { id:'as_end',   type:'endEvent',         label:'Case Closed',                        sublabel:'Avg 47–65 min',           lane:'customer', cx:1490, cy:80,  mvp:0, status:'manual' },
]

const asIsFlows = [
  { id:'af01', from:'as_start', to:'as_T1' },
  { id:'af02', from:'as_T1',   to:'as_T2' },
  { id:'af03', from:'as_T2',   to:'as_T3' },
  { id:'af04', from:'as_T3',   to:'as_GW1' },
  { id:'af05', from:'as_GW1',  to:'as_T4', label:'invalid', condition:'exception' },
  { id:'af06', from:'as_GW1',  to:'as_T5', label:'valid' },
  { id:'af07', from:'as_T4',   to:'as_end', label:'rejected' },
  { id:'af08', from:'as_T5',   to:'as_GW2' },
  { id:'af09', from:'as_GW2',  to:'as_T6', label:'flagged', condition:'exception' },
  { id:'af10', from:'as_GW2',  to:'as_T7', label:'clear' },
  { id:'af11', from:'as_T7',   to:'as_T8' },
  { id:'af12', from:'as_T8',   to:'as_T9' },
  { id:'af13', from:'as_T9',   to:'as_end' },
]

// ── Change of Address — To-Be tasks ─────────────────────────────────────────
const toBeTasks = [
  { id:'start',  type:'startEvent',       label:'Customer Submits CoA Request',           sublabel:'Mobile · Branch · Contact Centre', lane:'customer', cx:70,   cy:80,  mvp:0, status:'system' },
  { id:'T1',     type:'userTask',         label:'Upload Proof of Address',                sublabel:'Utility bill · Bank letter · Gov ID', lane:'customer', cx:230, cy:80,  mvp:1, status:'manual',     fteSaveMin:0 },
  { id:'T2',     type:'serviceTask',      label:'Auto-Create Zeebe Process Instance',     sublabel:'Zeebe REST / MQTT trigger',          lane:'joc',      cx:400, cy:325, mvp:1, status:'automated',  fteSaveMin:5,  connectorRef:'Zeebe Gateway' },
  { id:'T3',     type:'subProcess',       label:'Document Verification SP001',            sublabel:'AI-OCR + LLM Comparison Model',      lane:'joc',      cx:570, cy:325, mvp:1, status:'automated',  fteSaveMin:8,  subProcessRef:'SP001', connectorRef:'C009' },
  { id:'T4',     type:'serviceTask',      label:'Address Format Validation',              sublabel:'SP002 · SingPost API',               lane:'backend',  cx:570, cy:450, mvp:1, status:'automated',  fteSaveMin:3,  subProcessRef:'SP002', connectorRef:'C003' },
  { id:'GW1',    type:'exclusiveGateway', label:'Confidence ≥ 85%?',                      lane:'joc',      cx:750, cy:325, mvp:0, status:'system' },
  { id:'T5',     type:'userTask',         label:'Manual Review (Exception)',              sublabel:'<15% of cases in MVP2',              lane:'ops',      cx:900, cy:205, mvp:2, status:'semi-automated', fteSaveMin:10.2 },
  { id:'T6',     type:'serviceTask',      label:'AML Screening',                          sublabel:'SP009 · NICE Actimize',              lane:'backend',  cx:900, cy:450, mvp:2, status:'automated',  fteSaveMin:5,  subProcessRef:'SP009', connectorRef:'C014' },
  { id:'GW2',    type:'exclusiveGateway', label:'AML Clear?',                             lane:'joc',      cx:1050,cy:325, mvp:0, status:'system' },
  { id:'T7',     type:'serviceTask',      label:'Update Core Banking (T24 REST API)',     sublabel:'SP003 · T24 Address API',            lane:'backend',  cx:1200,cy:450, mvp:1, status:'automated',  fteSaveMin:12, subProcessRef:'SP003', connectorRef:'C001' },
  { id:'T8',     type:'serviceTask',      label:'Trigger Digital Confirmation',           sublabel:'SP005 · Push + Email',               lane:'backend',  cx:1370,cy:450, mvp:1, status:'automated',  fteSaveMin:4,  subProcessRef:'SP005', connectorRef:'C007' },
  { id:'T9',     type:'serviceTask',      label:'Write Audit Trail Record',               sublabel:'SP008 · Event Store',                lane:'backend',  cx:1200,cy:325, mvp:3, status:'automated',  fteSaveMin:5,  subProcessRef:'SP008', connectorRef:'C011' },
  { id:'end',    type:'endEvent',         label:'Case Closed — STP',                      sublabel:'Avg < 2 min',                        lane:'customer', cx:1490,cy:80,  mvp:0, status:'system' },
]

const toBeFlows = [
  { id:'f01', from:'start', to:'T1' },
  { id:'f02', from:'T1',    to:'T2' },
  { id:'f03', from:'T2',    to:'T3' },
  { id:'f04', from:'T3',    to:'T4' },
  { id:'f05', from:'T4',    to:'GW1' },
  { id:'f06', from:'GW1',   to:'T5', label:'score < 85%', condition:'exception' },
  { id:'f07', from:'GW1',   to:'T6', label:'score ≥ 85%' },
  { id:'f08', from:'T5',    to:'T6' },
  { id:'f09', from:'T6',    to:'GW2' },
  { id:'f10', from:'GW2',   to:'T7', label:'clear' },
  { id:'f11', from:'T7',    to:'T8' },
  { id:'f12', from:'T8',    to:'T9' },
  { id:'f13', from:'T9',    to:'end' },
]

const asIsProcess = {
  journeyId: 'J001', journeyName: 'Change of Address',
  tasks: asIsTasks, flows: asIsFlows, mvpSummary: [],
}
const toBeProcess = {
  journeyId: 'J001', journeyName: 'Change of Address',
  tasks: toBeTasks, flows: toBeFlows, mvpSummary: [],
}

// ── Seed ─────────────────────────────────────────────────────────────────────
async function seed(proc, processType, parentUuid = null) {
  const payload = toPayload(proc, processType)
  if (parentUuid) payload.process.parent_uuid = parentUuid

  const res = await fetch(`${API}/api/process-data/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`HTTP ${res.status}: ${txt}`)
  }
  return await res.json()
}

async function main() {
  console.log(`\nSeeding Change of Address process data → ${API}\n`)

  // Check API is up
  try {
    const ping = await fetch(`${API}/api/process-data/processes`)
    if (!ping.ok) throw new Error('API not reachable')
  } catch {
    console.error('❌  Cannot reach API at', API, '— are the containers running?')
    process.exit(1)
  }

  // 1. As-Is
  process.stdout.write('  [1/2] Inserting J001 As-Is … ')
  const asIsResult = await seed(asIsProcess, 'as_is')
  console.log(`✅  uuid=${asIsResult.process_uuid}  v${asIsResult.version}  (${asIsResult.element_count} elements)`)

  // 2. To-Be — link to as-is as parent
  process.stdout.write('  [2/2] Inserting J001 To-Be … ')
  const toBeResult = await seed(toBeProcess, 'to_be', asIsResult.process_uuid)
  console.log(`✅  uuid=${toBeResult.process_uuid}  v${toBeResult.version}  (${toBeResult.element_count} elements)`)

  console.log('\n✓ Seed complete.\n')
}

main().catch(e => { console.error('\n❌', e.message); process.exit(1) })
