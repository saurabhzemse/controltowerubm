// ── FTE What-If Simulator ─────────────────────────────────────────────────────
// Given a parsed process and user-supplied inputs (time per task, monthly volume,
// automation %, market weights), calculates baseline vs simulated FTE savings.

import type { ParsedTask, ParsedProcess } from './bpmnParser'

// ── Constants ─────────────────────────────────────────────────────────────────
// Standard bank assumption: 7.5 productive hours/day, 21 working days/month
export const PRODUCTIVE_MINS_PER_MONTH = 7.5 * 60 * 21  // 9,450 min

export const MARKET_WEIGHTS: Record<string, number> = {
  SGH: 1.0,
  UK:  0.9,
  HK:  0.85,
  MYH: 0.7,
  HASE:0.6,
  MX:  0.5,
  FD:  0.4,
}

// ── Interfaces ────────────────────────────────────────────────────────────────
export interface TaskConfig {
  taskId:             string
  minutesPerInstance: number   // manual handling time per transaction
  monthlyVolume:      number   // transactions per month (this market)
  automationPct:      number   // 0–100: what % will be straight-through in to-be
  included:           boolean  // toggle on/off
}

export interface TaskSimResult {
  taskId:          string
  taskName:        string
  type:            string
  baselineFte:     number
  simulatedFte:    number
  fteSaving:       number
  savingPct:       number
  annualisedSaving:number
  isAlreadyAuto:   boolean
}

export interface MarketSimResult {
  market:          string
  weight:          number
  baselineFte:     number
  simulatedFte:    number
  fteSaving:       number
}

export interface FteSimResult {
  totalBaselineFte:      number
  totalSimulatedFte:     number
  totalFteSaving:        number
  totalSavingPct:        number
  annualisedFteSaving:   number
  perTask:               TaskSimResult[]
  perMarket:             MarketSimResult[]
  topSaverTaskId:        string
  breakEvenMonths:       number  // assuming 3 FTE months of build cost
}

// ── Pure calculation ──────────────────────────────────────────────────────────
export function simulateFte(
  parsed: ParsedProcess,
  configs: Record<string, TaskConfig>    // keyed by taskId
): FteSimResult {

  const taskMap = new Map<string, ParsedTask>(parsed.tasks.map(t => [t.id, t]))
  const perTask: TaskSimResult[] = []
  let baselineTotal = 0
  let simTotal = 0

  for (const [taskId, cfg] of Object.entries(configs)) {
    if (!cfg.included) continue
    const task = taskMap.get(taskId)
    if (!task) continue

    const isAlreadyAuto = ['serviceTask','callActivity'].includes(task.type)
    // Already automated tasks cost near-zero manual FTE — model as 5% for monitoring
    const effectiveMinutes = isAlreadyAuto ? cfg.minutesPerInstance * 0.05 : cfg.minutesPerInstance
    const autoFraction     = cfg.automationPct / 100

    const baselineFte  = (effectiveMinutes * cfg.monthlyVolume) / PRODUCTIVE_MINS_PER_MONTH
    // Manual residual = (1 - autoFraction) * full manual time + autoFraction * 5% monitoring
    const residualMins = effectiveMinutes * (1 - autoFraction) + effectiveMinutes * autoFraction * 0.05
    const simulatedFte = (residualMins * cfg.monthlyVolume) / PRODUCTIVE_MINS_PER_MONTH

    const fteSaving    = Math.max(0, baselineFte - simulatedFte)
    const savingPct    = baselineFte > 0 ? Math.round((fteSaving / baselineFte) * 100) : 0

    baselineTotal += baselineFte
    simTotal      += simulatedFte

    perTask.push({
      taskId,
      taskName:         task.name || taskId,
      type:             task.type,
      baselineFte:      +baselineFte.toFixed(2),
      simulatedFte:     +simulatedFte.toFixed(2),
      fteSaving:        +fteSaving.toFixed(2),
      savingPct,
      annualisedSaving: +(fteSaving * 12).toFixed(2),
      isAlreadyAuto,
    })
  }

  const totalFteSaving  = Math.max(0, baselineTotal - simTotal)
  const totalSavingPct  = baselineTotal > 0
    ? Math.round((totalFteSaving / baselineTotal) * 100) : 0

  const topSaver = perTask.sort((a, b) => b.fteSaving - a.fteSaving)[0]

  // Market extrapolation using weights
  const perMarket: MarketSimResult[] = Object.entries(MARKET_WEIGHTS).map(([market, weight]) => ({
    market,
    weight,
    baselineFte:  +(baselineTotal * weight).toFixed(2),
    simulatedFte: +(simTotal      * weight).toFixed(2),
    fteSaving:    +(totalFteSaving * weight).toFixed(2),
  }))

  // Break-even: assume 3 FTE-months effort to wire up automations
  const BUILD_COST_FTE_MONTHS = 3
  const breakEvenMonths = totalFteSaving > 0
    ? Math.ceil(BUILD_COST_FTE_MONTHS / totalFteSaving) : 99

  return {
    totalBaselineFte:    +baselineTotal.toFixed(2),
    totalSimulatedFte:   +simTotal.toFixed(2),
    totalFteSaving:      +totalFteSaving.toFixed(2),
    totalSavingPct,
    annualisedFteSaving: +(totalFteSaving * 12).toFixed(2),
    perTask,
    perMarket,
    topSaverTaskId:  topSaver?.taskId ?? '',
    breakEvenMonths,
  }
}

// ── Default config builder (pre-populate sensible defaults) ───────────────────
export function buildDefaultConfigs(parsed: ParsedProcess): Record<string, TaskConfig> {
  const configs: Record<string, TaskConfig> = {}
  for (const task of parsed.tasks) {
    const isWork = ['userTask','serviceTask','subProcess','callActivity','task'].includes(task.type)
    if (!isWork) continue
    const isAuto = ['serviceTask','callActivity'].includes(task.type)
    configs[task.id] = {
      taskId:             task.id,
      minutesPerInstance: isAuto ? 0.5 : 15,   // default: 15 min manual, 0.5 min auto
      monthlyVolume:      1000,
      automationPct:      isAuto ? 95 : 0,
      included:           true,
    }
  }
  return configs
}
