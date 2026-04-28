/**
 * sprintCommitStore.ts
 * Frontend API client for the Sprint Commitment domain.
 * Custodian: JOCA-2 FORGE
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8080';

// ── Types ────────────────────────────────────────────────────────────────────

export interface CommitItem {
    task_id: string;
    task_title: string;
    task_type: 'automate' | 'call_activity' | 'script' | 'check' | string;
    priority: 'P1' | 'P2' | 'P3';
    mvp_phase: 1 | 2;
    sprint_start_idx: number;
    sprint_end_idx: number;
    fte_saving_monthly: number;
    build_cost_gbp?: number;
    zeebe_job_type?: string;
    sp_ref?: string;
}

export interface CommitPayload {
    process_uuid?: string | null;
    journey_id: string;
    journey_name?: string;
    process_name?: string;
    market?: string;
    pod?: string;
    items: CommitItem[];
}

export interface CommitmentRow {
    journey_id: string;
    journey_name: string;
    process_name: string;
    market: string;
    pod: string;
    sprint_start: number;
    sprint_end: number;
    item_count: number;
    fte_saving_total: number;
    mvp_phase: number;
    statuses: string;    // comma-separated, e.g. "planned,in_progress"
    first_committed: string;
}

export interface PhaseRow {
    journey_id: string;
    market: string;
    phase: 'mvp1_live' | 'mvp1_progress' | 'analysis' | 'not_started' | string;
    fte_monthly: number;
    pod: string;
}

export interface SpUsageRow {
    sp_id: string;
    process_count: number;
    element_count: number;
    journey_ids: string[];
    process_names: string[];
    avg_confidence: number;
    in_to_be: boolean;
}

export interface CommitResult {
    ok: boolean;
    committed: number;
    uuids: string[];
}

// ── API calls ────────────────────────────────────────────────────────────────

/**
 * POST /api/sprint/commit
 * Persists a sprint plan for a journey+market combination.
 */
export async function commitSprintPlan(payload: CommitPayload): Promise<CommitResult> {
    const resp = await fetch(`${API_BASE}/api/sprint/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: resp.statusText }));
        throw new Error(`commitSprintPlan: ${err.error ?? resp.statusText}`);
    }
    return resp.json();
}

/**
 * GET /api/sprint/commitments
 * Returns all committed journey–market lanes aggregated for SprintRoadmap.
 */
export async function listCommitments(): Promise<CommitmentRow[]> {
    const resp = await fetch(`${API_BASE}/api/sprint/commitments`);
    if (!resp.ok) throw new Error('listCommitments: fetch failed');
    return resp.json();
}

/**
 * GET /api/sprint/phases
 * Returns derived journey × market phase rows for JourneyMatrix.
 */
export async function getJourneyPhases(): Promise<PhaseRow[]> {
    const resp = await fetch(`${API_BASE}/api/sprint/phases`);
    if (!resp.ok) throw new Error('getJourneyPhases: fetch failed');
    return resp.json();
}

/**
 * PATCH /api/sprint/commitment/:uuid/status
 * Advances a single commitment line item to a new status.
 */
export async function updateCommitmentStatus(
    uuid: string,
    status: 'planned' | 'in_progress' | 'live' | 'deferred'
): Promise<{ ok: boolean }> {
    const resp = await fetch(`${API_BASE}/api/sprint/commitment/${uuid}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
    });
    if (!resp.ok) throw new Error('updateCommitmentStatus: fetch failed');
    return resp.json();
}

/**
 * GET /api/reuse/sub-processes
 * Returns live SP reuse counts from bpmn_element for ReusableAssets overlay.
 */
export async function getSubProcessUsage(): Promise<SpUsageRow[]> {
    const resp = await fetch(`${API_BASE}/api/reuse/sub-processes`);
    if (!resp.ok) throw new Error('getSubProcessUsage: fetch failed');
    return resp.json();
}
