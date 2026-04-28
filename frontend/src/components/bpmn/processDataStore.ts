// ── Process Master Data Store ─────────────────────────────────────────────────
// Frontend API client for the JOCA-3 NEXUS process repository.
// Persists and queries process, element and flow data via the Node API.

import type { ParsedProcess, ParsedTask } from './bpmnParser'
import type { TaxonomyReport } from './taxonomyMatcher'

const API = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080'

// ── Shared types (mirror DB shape) ───────────────────────────────────────────
export interface ProcessRecord {
  process_uuid:       string
  process_id:         string
  process_name:       string | null
  file_name:          string
  process_type:       'as_is' | 'to_be'
  version:            number
  parent_uuid:        string | null
  journey_id:         string | null
  loaded_by:          string
  loaded_at:          string
  work_task_count:    number | null
  auto_task_count:    number | null
  reuse_rate_pct:     number | null
  auto_pct:           number | null
  potential_auto_pct: number | null
  fte_saving_monthly: number | null
  fte_saving_annual:  number | null
  build_cost_gbp:     number | null
  all_market_fte:     number | null
  stp_lift_pct:       number | null
  market_code:        string | null
  classification:     string | null
  // joined aggregates from list query
  element_count?:     number
  flow_count?:        number
}

export interface ElementRecord {
  element_uuid:        string
  process_uuid:        string
  element_id:          string
  element_name:        string | null
  element_type:        string
  lane:                string | null
  is_automated:        boolean
  zeebe_job_type:      string | null
  called_element:      string | null
  catalogue_sp_id:     string | null
  match_confidence:    number | null
  automation_action:   string | null
  fte_saving_monthly:  number | null
  monthly_volume:      number | null
  minutes_per_instance: number | null
  // P4: colleague screen overlay
  screen_ref:          string | null
  screen_system:       string | null
  created_at:          string
}

export interface FlowRecord {
  flow_uuid:      string
  process_uuid:   string
  flow_id:        string
  flow_name:      string | null
  source_id:      string
  target_id:      string
  condition_expr: string | null
}

export interface SharedComponent {
  catalogue_sp_id: string
  process_count:   number
  element_count:   number
  process_names:   string[]
  actions:         string[]
  avg_confidence:  number | null
}

export interface ProcessDetail {
  process:  ProcessRecord
  elements: ElementRecord[]
  flows:    FlowRecord[]
}

// ── Save payload builder ──────────────────────────────────────────────────────
export interface SavePayload {
  process:  Omit<ProcessRecord, 'process_uuid' | 'loaded_at' | 'element_count' | 'flow_count'>
  elements: Omit<ElementRecord, 'element_uuid' | 'process_uuid' | 'created_at'>[]
  flows:    Omit<FlowRecord,   'flow_uuid'    | 'process_uuid'>[]
}

/**
 * Build the full save payload from parsed BPMN + ARIA analysis outputs.
 * Called by JOCA-3 NEXUS when the user accepts the nexus_load step.
 */
export function buildSavePayload(
  parsed:      ParsedProcess,
  report:      TaxonomyReport,
  snap: {
    workTasks: number; alreadyAuto: number; reuseRate: number; autoPct: number;
    potentialAutoPct: number; fte: { totalFteSaving: number; annualisedFteSaving: number };
    buildCostGBP: number; allMarketFte: number; suggestions: { stpLiftEstimate: number; taskSuggestions: Array<{
      action: string; originalTask: ParsedTask; proposedJobType?: string | null;
      match: { bestMatch?: { id: string } | null; confidence?: number }
    }> }; configs: Record<string, { monthlyVolume?: number; minutesPerInstance?: number }>
  },
  processType: 'as_is' | 'to_be' = 'as_is',
  parentUuid:  string | null = null,
  marketCode:  string | null = null,
): SavePayload {

  // Build element rows — one per parsed BPMN task
  const elements: SavePayload['elements'] = parsed.tasks.map(task => {
    const suggestion = snap.suggestions.taskSuggestions.find(s => s.originalTask.id === task.id)
    const match      = report.matches.find(m => m.taskId === task.id)
    const fteRow     = snap.fte as unknown as { perTask?: Array<{ taskId: string; fteSaving: number }> }
    const fteSaving  = (fteRow.perTask ?? []).find((t) => t.taskId === task.id)?.fteSaving ?? null
    const cfg        = snap.configs[task.id]

    return {
      element_id:          task.id,
      element_name:        task.name || null,
      element_type:        task.type,
      lane:                task.lane ?? null,
      is_automated:        task.type === 'serviceTask' || task.type === 'callActivity',
      zeebe_job_type:      task.zeebeTaskType ?? null,
      called_element:      task.zeebeCalledElement ?? null,
      catalogue_sp_id:     match?.bestMatch?.id ?? null,
      match_confidence:    match?.confidence ?? null,
      automation_action:    suggestion?.action ?? null,
      fte_saving_monthly:   fteSaving,
      monthly_volume:       cfg?.monthlyVolume ?? null,
      minutes_per_instance: cfg?.minutesPerInstance ?? null,
      // P4: screen overlay — not set at parse time; can be added later
      screen_ref:           null,
      screen_system:        null,
    }
  })

  // Build flow rows
  const flows: SavePayload['flows'] = parsed.flows.map(f => ({
    flow_id:        f.id,
    flow_name:      f.name ?? null,
    source_id:      f.sourceRef,
    target_id:      f.targetRef,
    condition_expr: f.conditionExpression ?? null,
  }))

  const processPayload: SavePayload['process'] = {
    process_id:         parsed.id,
    process_name:       parsed.name ?? null,
    file_name:          parsed.fileName,
    process_type:       processType,
    version:            1,   // server auto-increments, this is a hint
    parent_uuid:        parentUuid,
    journey_id:         null,   // can be set later from journey catalogue
    loaded_by:          'JOCA-3 NEXUS',
    work_task_count:    snap.workTasks,
    auto_task_count:    snap.alreadyAuto,
    reuse_rate_pct:     snap.reuseRate,
    auto_pct:           snap.autoPct,
    potential_auto_pct: snap.potentialAutoPct,
    fte_saving_monthly: snap.fte.totalFteSaving,
    fte_saving_annual:  snap.fte.annualisedFteSaving,
    build_cost_gbp:     snap.buildCostGBP,
    all_market_fte:     snap.allMarketFte,
    stp_lift_pct:       snap.suggestions.stpLiftEstimate,
    market_code:        marketCode,
    classification:     null,
  }

  return { process: processPayload, elements, flows }
}

// ── API calls ─────────────────────────────────────────────────────────────────
export async function saveProcessToDb(payload: SavePayload): Promise<{ process_uuid: string; version: number; element_count: number }> {
  const r = await fetch(`${API}/api/process-data/process`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(payload),
  })
  if (!r.ok) throw new Error(`API ${r.status}: ${await r.text()}`)
  return r.json()
}

export async function listProcesses(): Promise<ProcessRecord[]> {
  const r = await fetch(`${API}/api/process-data/processes`)
  if (!r.ok) throw new Error(`API ${r.status}`)
  return r.json()
}

export async function getProcessDetail(uuid: string): Promise<ProcessDetail> {
  const r = await fetch(`${API}/api/process-data/processes/${uuid}`)
  if (!r.ok) throw new Error(`API ${r.status}`)
  return r.json()
}

export async function getSharedComponents(): Promise<SharedComponent[]> {
  const r = await fetch(`${API}/api/process-data/shared-components`)
  if (!r.ok) throw new Error(`API ${r.status}`)
  return r.json()
}

export async function deleteProcess(uuid: string): Promise<void> {
  const r = await fetch(`${API}/api/process-data/process/${uuid}`, { method: 'DELETE' })
  if (!r.ok) throw new Error(`API ${r.status}`)
}
