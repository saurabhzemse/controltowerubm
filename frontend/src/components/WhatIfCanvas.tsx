// ── What-If Canvas ─────────────────────────────────────────────────────────────
// Three-panel workspace for scenario modelling:
//   Panel 1: Current State baseline (locked read-only metrics)
//   Panel 2: Levers (7 parametric sliders + sprint constraints)
//   Panel 3: Simulated Results (real-time computed projections across 6 lenses)
//
// All simulation math is deterministic & offline — no API calls.

import { useState, useMemo } from 'react'

// ── Types ────────────────────────────────────────────────────────────────────
interface Levers {
  automationCoverage:  number   // 0–100 %
  reuseCoefficient:    number   // 0–100 %
  marketScope:         number   // 1–7 markets
  buildApproach:       number   // 0 = full custom, 100 = full canonical
  assetUtilisation:    number   // 0–100 %
  volumeGrowth:        number   // 0–50 %/yr
  podCapacity:         number   // 4–60 FTE
}

type ResultLens = 'journey' | 'market' | 'portfolio' | 'reuse' | 'it' | 'cost'

interface SavedScenario {
  id: string
  label: string
  levers: Levers
  createdAt: string
}

// ── Baseline (current state) ──────────────────────────────────────────────────
const BASELINE = {
  automationCoverage:  72,
  reuseCoefficient:    65,
  marketScope:         4,         // SGH, HK, MYH, UK live
  buildApproach:       40,        // 40% canonical, 60% still custom
  assetUtilisation:    58,
  volumeGrowth:        12,
  podCapacity:         18,
  //
  journeysLive:        18,
  totalJourneys:       50,
  fteSaved:            38.2,      // FTE per year saved
  fteCostPerHead:      72_000,
  stpRate:             71,        // %
  cycleTimeReductionPct: 44,
  annualSavingsGBP:    3_400_000,
  timeToScaleWks:      3.2,
  conformanceScore:    7.4,
  riskScore:           5.8,
}

// ── Simulation engine ─────────────────────────────────────────────────────────
function simulate(l: Levers) {
  // Automation coverage drives STP rate and FTE save
  const autoDelta       = (l.automationCoverage - BASELINE.automationCoverage) / 100
  const stpRate         = Math.min(98, BASELINE.stpRate + autoDelta * 32)
  const fteSavePerJrn   = 2.1 + autoDelta * 1.8  // FTE per journey at full automation

  // Reuse coefficient reduces build time → more journeys in scope
  const reuseDelta      = (l.reuseCoefficient - BASELINE.reuseCoefficient) / 100
  const buildTimeWks    = Math.max(0.8, BASELINE.timeToScaleWks * (1 - reuseDelta * 0.7))
  const journeysLiveEst = Math.min(50, Math.round(BASELINE.journeysLive + reuseDelta * 12 + (l.podCapacity - BASELINE.podCapacity) * 0.4))

  // Market scope
  const marketMultiplier = l.marketScope / BASELINE.marketScope
  const fteTotalSaved    = fteSavePerJrn * journeysLiveEst * (l.marketScope / 7 * 0.9 + 0.1)

  // Asset utilisation reduces manual effort on IT tasks
  const assetDelta      = (l.assetUtilisation - BASELINE.assetUtilisation) / 100
  const itEfficiency    = Math.min(95, 60 + assetDelta * 38)

  // Volume growth amplifies savings (more transactions = more FTE impact)
  const volumeMultiplier = 1 + l.volumeGrowth / 100
  const annualSavings    = Math.round(fteTotalSaved * BASELINE.fteCostPerHead * volumeMultiplier)

  // Build approach: canonical reduces delivery variance
  const canonDelta      = (l.buildApproach - BASELINE.buildApproach) / 100
  const deliveryVariance = Math.max(0.5, 2.8 - canonDelta * 2.1)
  const conformance     = Math.min(10, BASELINE.conformanceScore + canonDelta * 1.8 + reuseDelta * 0.5)

  // Pod capacity → sprint throughput
  const sprintsPerQuarter = Math.round(l.podCapacity * 0.6)
  const cycleTimeReduction = Math.min(85, BASELINE.cycleTimeReductionPct + autoDelta * 22 + reuseDelta * 10)

  // Risk score: higher deviation = higher risk; higher canonical = lower risk
  const riskScore       = Math.max(1, Math.min(10, BASELINE.riskScore - canonDelta * 2 - reuseDelta * 1 + (l.automationCoverage > 90 ? 0.5 : 0)))

  // Agile sprint impact
  const currentSprintLocked  = true
  const backlogItemsAdded    = Math.round((journeysLiveEst - BASELINE.journeysLive) * 1.4)
  const wip                  = Math.min(l.podCapacity * 0.3, 8)

  return {
    stpRate:             Math.round(stpRate),
    fteTotalSaved:       +fteTotalSaved.toFixed(1),
    journeysLiveEst,
    buildTimeWks:        +buildTimeWks.toFixed(1),
    marketMultiplier:    +marketMultiplier.toFixed(2),
    annualSavings,
    itEfficiency:        Math.round(itEfficiency),
    deliveryVariance:    +deliveryVariance.toFixed(1),
    conformance:         +conformance.toFixed(1),
    riskScore:           +riskScore.toFixed(1),
    sprintsPerQuarter,
    cycleTimeReduction:  Math.round(cycleTimeReduction),
    currentSprintLocked,
    backlogItemsAdded,
    wip:                 +wip.toFixed(0),
    // Lens breakdowns
    fteDelta:            +(fteTotalSaved - BASELINE.fteSaved).toFixed(1),
    savingsDelta:        annualSavings - BASELINE.annualSavingsGBP,
    journeyDelta:        journeysLiveEst - BASELINE.journeysLive,
  }
}

// ── Utility / design helpers ──────────────────────────────────────────────────
function fmt(n: number) {
  if (Math.abs(n) >= 1_000_000) return `£${(n / 1_000_000).toFixed(1)}m`
  if (Math.abs(n) >= 1_000)     return `£${(n / 1_000).toFixed(0)}k`
  return `£${n}`
}

function Delta({ val, unit = '' }: { val: number; unit?: string }) {
  const pos   = val >= 0
  const color = pos ? '#22c55e' : '#ef4444'
  const arrow = pos ? '↑' : '↓'
  return (
    <span style={{ fontSize: 9, fontWeight: 700, color }}>
      {arrow} {Math.abs(val).toFixed(Math.abs(val) < 10 ? 1 : 0)}{unit}
    </span>
  )
}

function MetricPill({ label, value, delta, deltaUnit = '', color = '#00d4aa' }: {
  label: string; value: string; delta?: number; deltaUnit?: string; color?: string
}) {
  return (
    <div style={{ background: 'var(--bg-card2)', border: '1px solid var(--border)',
      borderRadius: 7, padding: '9px 13px', flex: 1 }}>
      <div style={{ fontSize: 8, color: 'var(--text-muted)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        {label}
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color, lineHeight: 1, marginBottom: 3 }}>{value}</div>
      {delta !== undefined && <Delta val={delta} unit={deltaUnit} />}
    </div>
  )
}

interface SliderProps {
  label:   string
  desc?:   string
  min:     number
  max:     number
  step?:   number
  value:   number
  unit?:   string
  onChange: (v: number) => void
  color?:  string
  baseline?: number
  formatFn?: (v: number) => string
}

function Lever({ label, desc, min, max, step = 1, value, unit = '%', onChange, color = '#00d4aa', baseline, formatFn }: SliderProps) {
  const pct = (value - min) / (max - min) * 100
  const basePct = baseline !== undefined ? (baseline - min) / (max - min) * 100 : undefined

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 }}>
        <div>
          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</span>
          {desc && <span style={{ fontSize: 8, color: 'var(--text-muted)', marginLeft: 5 }}>{desc}</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color }}>{formatFn ? formatFn(value) : `${value}${unit}`}</span>
          {baseline !== undefined && value !== baseline && (
            <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>
              (was {formatFn ? formatFn(baseline) : `${baseline}${unit}`})
            </span>
          )}
        </div>
      </div>
      <div style={{ position: 'relative', height: 8, marginBottom: 2 }}>
        {/* Track */}
        <div style={{ position: 'absolute', inset: '3px 0', borderRadius: 4,
          background: 'var(--bg-input)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${pct}%`, borderRadius: 4,
            background: `linear-gradient(to right, ${color}88, ${color})`, transition: 'width 0.1s' }} />
        </div>
        {/* Baseline marker */}
        {basePct !== undefined && (
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${basePct}%`,
            width: 2, background: 'rgba(255,255,255,0.35)', borderRadius: 2,
            transform: 'translateX(-50%)', pointerEvents: 'none' }} />
        )}
        <input type="range" min={min} max={max} step={step} value={value}
          onChange={e => onChange(Number(e.target.value))}
          style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 7, color: 'var(--text-muted)' }}>
        <span>{formatFn ? formatFn(min) : `${min}${unit}`}</span>
        <span>{formatFn ? formatFn(max) : `${max}${unit}`}</span>
      </div>
    </div>
  )
}

// ── Scenario store ─────────────────────────────────────────────────────────────
let scenarioCounter = 1

// ── Main Component ─────────────────────────────────────────────────────────────
export default function WhatIfCanvas() {
  const [levers, setLevers] = useState<Levers>({
    automationCoverage:  BASELINE.automationCoverage,
    reuseCoefficient:    BASELINE.reuseCoefficient,
    marketScope:         BASELINE.marketScope,
    buildApproach:       BASELINE.buildApproach,
    assetUtilisation:    BASELINE.assetUtilisation,
    volumeGrowth:        BASELINE.volumeGrowth,
    podCapacity:         BASELINE.podCapacity,
  })

  const [activeLens,   setActiveLens]   = useState<ResultLens>('journey')
  const [saved,        setSaved]        = useState<SavedScenario[]>([])
  const [compareIdx,   setCompareIdx]   = useState<number | null>(null)
  const [committed,    setCommitted]    = useState(false)
  const [sprintGuard,  setSprintGuard]  = useState(true)

  const sim = useMemo(() => simulate(levers), [levers])
  const compareSim = useMemo(() =>
    compareIdx !== null ? simulate(saved[compareIdx].levers) : null,
    [compareIdx, saved]
  )

  function setLever<K extends keyof Levers>(key: K, val: number) {
    setLevers(prev => ({ ...prev, [key]: val }))
    setCommitted(false)
  }

  function resetLevers() {
    setLevers({
      automationCoverage:  BASELINE.automationCoverage,
      reuseCoefficient:    BASELINE.reuseCoefficient,
      marketScope:         BASELINE.marketScope,
      buildApproach:       BASELINE.buildApproach,
      assetUtilisation:    BASELINE.assetUtilisation,
      volumeGrowth:        BASELINE.volumeGrowth,
      podCapacity:         BASELINE.podCapacity,
    })
  }

  function saveScenario() {
    const label = `Scenario ${scenarioCounter++}`
    setSaved(prev => [...prev, { id: String(Date.now()), label, levers: { ...levers }, createdAt: new Date().toLocaleTimeString() }])
  }

  function commitToSprint() {
    setCommitted(true)
  }

  const MARKETS_LIST = ['SGH', 'HK', 'MYH', 'UK', 'HASE', 'MX', 'FD']
  const isDirty = Object.entries(levers).some(([k, v]) => v !== BASELINE[k as keyof typeof BASELINE])

  return (
    <div style={{ display: 'flex', height: '100%', gap: 0, overflow: 'hidden', background: 'var(--bg-base)' }}>

      {/* ── Panel 1: Current State ──────────────────────────────────────────── */}
      <div style={{ width: 280, flexShrink: 0, borderRight: '1px solid var(--border)',
        overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '14px 16px 12px', borderBottom: '1px solid var(--border)',
          background: 'rgba(0,212,170,0.04)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#00d4aa' }} />
            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-primary)' }}>Current State</span>
            <span style={{ fontSize: 8, padding: '1px 5px', borderRadius: 3, marginLeft: 'auto',
              background: 'rgba(0,212,170,0.12)', color: '#00d4aa', fontWeight: 700 }}>Baseline</span>
          </div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>Locked — as of March 2026</div>
        </div>

        <div style={{ flex: 1, padding: '14px 16px', overflowY: 'auto' }}>

          {/* Hero metrics */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
            {[
              { label: 'Annual FTE Savings',    value: `${BASELINE.fteSaved} FTE`, sub: `£${(BASELINE.annualSavingsGBP / 1_000_000).toFixed(1)}m/yr`, color: '#00d4aa' },
              { label: 'Automation Coverage',   value: `${BASELINE.automationCoverage}%`,  sub: `${BASELINE.stpRate}% STP rate`,           color: '#4c9eff' },
              { label: 'Journeys Live',         value: `${BASELINE.journeysLive}/50`,      sub: `${BASELINE.marketScope} markets active`,  color: '#9a6fff' },
              { label: 'Cycle Time Reduction',  value: `${BASELINE.cycleTimeReductionPct}%`, sub: `${BASELINE.timeToScaleWks}wk replication`, color: '#eab308' },
              { label: 'Reuse Rate',            value: `${BASELINE.reuseCoefficient}%`,    sub: 'of steps from shared SPs',                color: '#f97316' },
              { label: 'Conformance Score',     value: `${BASELINE.conformanceScore}/10`,  sub: 'process governance',                      color: '#22c55e' },
            ].map(m => (
              <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '7px 10px', borderRadius: 5, background: 'var(--bg-card2)',
                border: '1px solid var(--border)' }}>
                <div>
                  <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{m.label}</div>
                  <div style={{ fontSize: 8, color: 'var(--text-muted)', marginTop: 1 }}>{m.sub}</div>
                </div>
                <div style={{ fontSize: 14, fontWeight: 800, color: m.color }}>{m.value}</div>
              </div>
            ))}
          </div>

          {/* Market breakdown */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 7,
              textTransform: 'uppercase', letterSpacing: '0.08em' }}>Market Activity</div>
            {MARKETS_LIST.map((m, i) => {
              const live = i < 4
              const pct  = [87, 62, 44, 26, 8, 2, 0][i]
              return (
                <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                  <span style={{ width: 30, fontSize: 9, color: live ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                    {m}
                  </span>
                  <div style={{ flex: 1, height: 4, borderRadius: 2, background: 'var(--bg-input)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, borderRadius: 2,
                      background: pct > 60 ? '#00d4aa' : pct > 30 ? '#4c9eff' : pct > 0 ? '#9a6fff' : 'transparent',
                      transition: 'width 0.3s' }} />
                  </div>
                  <span style={{ width: 26, fontSize: 8, textAlign: 'right',
                    color: live ? 'var(--text-muted)' : '#454a62' }}>
                    {pct}%
                  </span>
                </div>
              )
            })}
          </div>

          {/* Scenario history */}
          {saved.length > 0 && (
            <div>
              <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 7,
                textTransform: 'uppercase', letterSpacing: '0.08em' }}>Saved Scenarios</div>
              {saved.map((s, idx) => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5,
                  padding: '5px 8px', borderRadius: 5, background: compareIdx === idx ? 'rgba(154,111,255,0.1)' : 'var(--bg-card2)',
                  border: `1px solid ${compareIdx === idx ? 'rgba(154,111,255,0.4)' : 'var(--border)'}` }}>
                  <div style={{ flex: 1  }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-primary)' }}>{s.label}</div>
                    <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>{s.createdAt}</div>
                  </div>
                  <button onClick={() => setCompareIdx(compareIdx === idx ? null : idx)}
                    style={{ fontSize: 8, padding: '2px 7px', borderRadius: 4, cursor: 'pointer', fontWeight: 700,
                      border: '1px solid', borderColor: compareIdx === idx ? '#9a6fff' : 'var(--border)',
                      background: compareIdx === idx ? 'rgba(154,111,255,0.12)' : 'var(--bg-input)',
                      color: compareIdx === idx ? '#9a6fff' : 'var(--text-muted)' }}>
                    {compareIdx === idx ? '✓ Compare' : 'Compare'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Panel 2: Levers ──────────────────────────────────────────────────── */}
      <div style={{ width: 300, flexShrink: 0, borderRight: '1px solid var(--border)',
        overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '14px 16px 12px', borderBottom: '1px solid var(--border)',
          background: 'rgba(76,158,255,0.04)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#4c9eff' }} />
            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-primary)' }}>Levers</span>
            {isDirty && (
              <span style={{ fontSize: 8, padding: '1px 5px', borderRadius: 3, marginLeft: 'auto',
                background: 'rgba(76,158,255,0.12)', color: '#4c9eff', fontWeight: 700 }}>Modified</span>
            )}
          </div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>
            Adjust parameters to model future scenarios
          </div>
        </div>

        <div style={{ flex: 1, padding: '14px 16px', overflowY: 'auto' }}>

          {/* Automation & Quality group */}
          <div style={{ fontSize: 8, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em',
            color: 'var(--text-muted)', marginBottom: 10, paddingBottom: 4,
            borderBottom: '1px solid var(--border-light)' }}>
            Automation &amp; Quality
          </div>
          <Lever label="Automation Coverage" desc="% of steps automated"
            min={0} max={100} value={levers.automationCoverage} baseline={BASELINE.automationCoverage}
            onChange={v => setLever('automationCoverage', v)} color="#4c9eff" />
          <Lever label="Reuse Coefficient" desc="% steps from shared SPs"
            min={0} max={100} value={levers.reuseCoefficient} baseline={BASELINE.reuseCoefficient}
            onChange={v => setLever('reuseCoefficient', v)} color="#00d4aa" />
          <Lever label="Build Approach" desc="0=custom → 100=canonical"
            min={0} max={100} value={levers.buildApproach} baseline={BASELINE.buildApproach}
            formatFn={v => v < 20 ? 'Custom' : v < 50 ? 'Hybrid' : v < 80 ? 'Near-Canon' : 'Canonical'}
            onChange={v => setLever('buildApproach', v)} color="#9a6fff" unit="" />

          {/* Scale & Reach group */}
          <div style={{ fontSize: 8, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em',
            color: 'var(--text-muted)', margin: '12px 0 10px', paddingBottom: 4,
            borderBottom: '1px solid var(--border-light)' }}>
            Scale &amp; Reach
          </div>
          <Lever label="Market Scope" desc="markets in scope"
            min={1} max={7} value={levers.marketScope} baseline={BASELINE.marketScope}
            formatFn={v => `${v} / 7 mkts`}
            onChange={v => setLever('marketScope', v)} color="#f97316" unit="" />
          <Lever label="Volume Growth" desc="transaction growth %/yr"
            min={0} max={50} value={levers.volumeGrowth} baseline={BASELINE.volumeGrowth}
            onChange={v => setLever('volumeGrowth', v)} color="#eab308" />

          {/* Delivery Capacity group */}
          <div style={{ fontSize: 8, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em',
            color: 'var(--text-muted)', margin: '12px 0 10px', paddingBottom: 4,
            borderBottom: '1px solid var(--border-light)' }}>
            Delivery Capacity
          </div>
          <Lever label="IT Asset Utilisation" desc="% of available APIs used"
            min={0} max={100} value={levers.assetUtilisation} baseline={BASELINE.assetUtilisation}
            onChange={v => setLever('assetUtilisation', v)} color="#22c55e" />
          <Lever label="Pod Capacity" desc="FTE on delivery pod"
            min={4} max={60} value={levers.podCapacity} baseline={BASELINE.podCapacity}
            formatFn={v => `${v} FTE`}
            onChange={v => setLever('podCapacity', v)} color="#9a6fff" unit="" />

          {/* Sprint constraints */}
          <div style={{ marginTop: 16, padding: '10px 12px', borderRadius: 7,
            background: 'var(--bg-card2)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
              ⚙ Sprint Constraints
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginBottom: 6 }}>
              <input type="checkbox" checked={sprintGuard} onChange={e => setSprintGuard(e.target.checked)}
                style={{ width: 13, height: 13, cursor: 'pointer' }} />
              <span style={{ fontSize: 9, color: 'var(--text-secondary)' }}>Lock current sprint (no mid-sprint commits)</span>
            </label>
            <div style={{ fontSize: 8, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              WIP limit: <strong style={{ color: '#4c9eff' }}>{sim.wip}</strong> items in-flight ·
              Backlog impact: <strong style={{ color: sim.backlogItemsAdded > 0 ? '#22c55e' : '#eab308' }}>
                {sim.backlogItemsAdded > 0 ? `+${sim.backlogItemsAdded}` : sim.backlogItemsAdded} items
              </strong>
            </div>
          </div>

          {/* Action bar */}
          <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
            <button onClick={resetLevers}
              style={{ flex: 1, padding: '7px', borderRadius: 5, fontSize: 9, fontWeight: 700, cursor: 'pointer',
                border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text-muted)' }}>
              ↺ Reset
            </button>
            <button onClick={saveScenario}
              style={{ flex: 1, padding: '7px', borderRadius: 5, fontSize: 9, fontWeight: 700, cursor: 'pointer',
                border: '1px solid #4c9eff44', background: 'rgba(76,158,255,0.08)', color: '#4c9eff' }}>
              💾 Save
            </button>
          </div>
        </div>
      </div>

      {/* ── Panel 3: Simulated Results ───────────────────────────────────────── */}
      <div style={{ flex: 1, minWidth: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '14px 20px 12px', borderBottom: '1px solid var(--border)',
          background: 'rgba(154,111,255,0.04)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#9a6fff' }} />
            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-primary)' }}>Simulated Results</span>
            {compareIdx !== null && (
              <span style={{ fontSize: 8, padding: '1px 5px', borderRadius: 3, marginLeft: 4,
                background: 'rgba(154,111,255,0.15)', color: '#9a6fff', fontWeight: 700 }}>
                Comparing · {saved[compareIdx].label}
              </span>
            )}
            {committed && (
              <span style={{ fontSize: 8, padding: '1px 5px', borderRadius: 3, marginLeft: 4,
                background: 'rgba(34,197,94,0.15)', color: '#22c55e', fontWeight: 700 }}>
                ✓ Committed to sprint
              </span>
            )}
          </div>
          {/* Lens tabs */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {([
              { id: 'journey',   label: '🗺 Journey',    color: '#00d4aa' },
              { id: 'market',    label: '🌍 Market',     color: '#4c9eff' },
              { id: 'portfolio', label: '📊 Portfolio',  color: '#9a6fff' },
              { id: 'reuse',     label: '♻ Reuse',      color: '#f97316' },
              { id: 'it',        label: '🔌 IT Assets',  color: '#eab308' },
              { id: 'cost',      label: '💰 Cost',       color: '#22c55e' },
            ] as { id: ResultLens; label: string; color: string }[]).map(lens => (
              <button key={lens.id} onClick={() => setActiveLens(lens.id)}
                style={{ padding: '4px 10px', borderRadius: 12, fontSize: 9, fontWeight: activeLens === lens.id ? 700 : 400,
                  cursor: 'pointer', border: '1px solid',
                  borderColor: activeLens === lens.id ? lens.color : 'var(--border)',
                  background: activeLens === lens.id ? `${lens.color}18` : 'var(--bg-input)',
                  color: activeLens === lens.id ? lens.color : 'var(--text-muted)' }}>
                {lens.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lens body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>

          {/* Journey lens */}
          {activeLens === 'journey' && (
            <div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <MetricPill label="FTE Saved" value={`${sim.fteTotalSaved} FTE`} delta={sim.fteDelta} deltaUnit=" FTE" color="#00d4aa" />
                <MetricPill label="STP Rate" value={`${sim.stpRate}%`} delta={sim.stpRate - BASELINE.stpRate} deltaUnit="%" color="#4c9eff" />
                <MetricPill label="Journeys Live" value={`${sim.journeysLiveEst}`} delta={sim.journeyDelta} color="#9a6fff" />
                <MetricPill label="Cycle Time ↓" value={`${sim.cycleTimeReduction}%`} delta={sim.cycleTimeReduction - BASELINE.cycleTimeReductionPct} deltaUnit="%" color="#eab308" />
              </div>

              {/* Journey health bars */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>
                  Journey Metrics vs Baseline
                </div>
                {[
                  { label: 'Automation Rate',        sim: levers.automationCoverage, base: BASELINE.automationCoverage, color: '#4c9eff', unit: '%', max: 100 },
                  { label: 'STP Rate',               sim: sim.stpRate,               base: BASELINE.stpRate,            color: '#00d4aa', unit: '%', max: 100 },
                  { label: 'Cycle Time Reduction',   sim: sim.cycleTimeReduction,    base: BASELINE.cycleTimeReductionPct, color: '#eab308', unit: '%', max: 100 },
                  { label: 'Conformance Score',      sim: sim.conformance * 10,      base: BASELINE.conformanceScore * 10, color: '#22c55e', unit: '/10', max: 100 },
                  { label: 'Replication Speed',      sim: Math.max(0, (5 - sim.buildTimeWks) / 5 * 100), base: Math.max(0, (5 - BASELINE.timeToScaleWks) / 5 * 100), color: '#9a6fff', unit: 'spd', max: 100 },
                ].map(row => (
                  <div key={row.label} style={{ marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                      <span style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{row.label}</span>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>Base: {row.base.toFixed(0)}{row.unit}</span>
                        <span style={{ fontSize: 9, fontWeight: 700, color: row.sim > row.base ? '#22c55e' : row.sim < row.base ? '#ef4444' : 'var(--text-muted)' }}>
                          → {row.sim.toFixed(0)}{row.unit}
                        </span>
                      </div>
                    </div>
                    <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-input)', position: 'relative', overflow: 'visible' }}>
                      {/* Baseline bar */}
                      <div style={{ position: 'absolute', top: 0, left: 0, height: '100%',
                        width: `${row.base}%`, borderRadius: 3,
                        background: 'rgba(255,255,255,0.12)', pointerEvents: 'none' }} />
                      {/* Sim bar */}
                      <div style={{ position: 'absolute', top: 0, left: 0, height: '100%',
                        width: `${Math.min(100, row.sim)}%`, borderRadius: 3,
                        background: row.color, opacity: 0.85, transition: 'width 0.3s' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Market lens */}
          {activeLens === 'market' && (
            <div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <MetricPill label="Markets in Scope" value={`${levers.marketScope}/7`} delta={levers.marketScope - BASELINE.marketScope} color="#4c9eff" />
                <MetricPill label="Build Time / Market" value={`${sim.buildTimeWks}wk`} delta={sim.buildTimeWks - BASELINE.timeToScaleWks} deltaUnit="wk" color="#9a6fff" />
                <MetricPill label="Market Multiplier" value={`${sim.marketMultiplier}×`} color="#f97316" />
              </div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>
                Projected rollout per market
              </div>
              {MARKETS_LIST.map((m, i) => {
                const active  = i < levers.marketScope
                const jCount  = active ? Math.max(1, Math.round((sim.journeysLiveEst / levers.marketScope) * (1 - i * 0.06))) : 0
                const pct     = active ? jCount / 50 * 100 : 0
                return (
                  <div key={m} style={{ marginBottom: 10, opacity: active ? 1 : 0.3 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                      <span style={{ fontSize: 9, fontWeight: 700, color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                        {m} {!active && '(out of scope)'}
                      </span>
                      <span style={{ fontSize: 9, color: '#4c9eff' }}>
                        {active ? `${jCount} journeys` : '—'}
                      </span>
                    </div>
                    <div style={{ height: 8, borderRadius: 4, background: 'var(--bg-input)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 4, width: `${pct}%`,
                        background: i === 0 ? '#00d4aa' : i <= 2 ? '#4c9eff' : '#9a6fff',
                        transition: 'width 0.4s' }} />
                    </div>
                    <div style={{ fontSize: 7, color: 'var(--text-muted)', marginTop: 2 }}>
                      {active ? `~${sim.buildTimeWks + i * 0.4}wk replication from origin` : 'Not in scope'}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Portfolio lens */}
          {activeLens === 'portfolio' && (
            <div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <MetricPill label="Journeys Live" value={`${sim.journeysLiveEst}/50`} delta={sim.journeyDelta} color="#9a6fff" />
                <MetricPill label="Delivery Variance" value={`${sim.deliveryVariance}wk`} delta={sim.deliveryVariance - 2.8} deltaUnit="wk" color="#4c9eff" />
                <MetricPill label="Sprint Throughput" value={`${sim.sprintsPerQuarter} SPs/q`} color="#eab308" />
              </div>

              {/* Journey phase simulation */}
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>
                Projected Portfolio Distribution
              </div>
              {[
                { label: 'Scaled / Live',  count: Math.round(sim.journeysLiveEst * 0.18), color: '#22c55e' },
                { label: 'MVP2+ Live',     count: Math.round(sim.journeysLiveEst * 0.26), color: '#00d4aa' },
                { label: 'MVP1 Live',      count: Math.round(sim.journeysLiveEst * 0.35), color: '#4c9eff' },
                { label: 'In Progress',    count: Math.round(sim.journeysLiveEst * 0.21), color: '#eab308' },
                { label: 'Not Started',    count: 50 - sim.journeysLiveEst,                color: '#454a62' },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ width: 90, fontSize: 9, color: 'var(--text-muted)' }}>{row.label}</span>
                  <div style={{ flex: 1, height: 14, borderRadius: 4, background: 'var(--bg-input)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', borderRadius: 4, width: `${row.count / 50 * 100}%`,
                      background: row.color, transition: 'width 0.4s' }} />
                  </div>
                  <span style={{ width: 24, fontSize: 10, fontWeight: 700, color: row.color }}>{row.count}</span>
                </div>
              ))}

              {compareIdx !== null && compareSim && (
                <div style={{ marginTop: 16, padding: '10px 12px', borderRadius: 7,
                  background: 'rgba(154,111,255,0.06)', border: '1px solid rgba(154,111,255,0.3)' }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: '#9a6fff', marginBottom: 6 }}>
                    vs {saved[compareIdx!].label}
                  </div>
                  <div style={{ display: 'flex', gap: 14, fontSize: 9 }}>
                    <span>Journeys: <strong style={{ color: sim.journeysLiveEst >= compareSim.journeysLiveEst ? '#22c55e' : '#ef4444' }}>
                      {sim.journeysLiveEst} vs {compareSim.journeysLiveEst}
                    </strong></span>
                    <span>FTE: <strong style={{ color: sim.fteTotalSaved >= compareSim.fteTotalSaved ? '#22c55e' : '#ef4444' }}>
                      {sim.fteTotalSaved} vs {compareSim.fteTotalSaved}
                    </strong></span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reuse lens */}
          {activeLens === 'reuse' && (
            <div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <MetricPill label="Reuse Rate" value={`${levers.reuseCoefficient}%`} delta={levers.reuseCoefficient - BASELINE.reuseCoefficient} deltaUnit="%" color="#f97316" />
                <MetricPill label="Build Time" value={`${sim.buildTimeWks}wk`} delta={sim.buildTimeWks - BASELINE.timeToScaleWks} deltaUnit="wk" color="#9a6fff" />
                <MetricPill label="Conformance" value={`${sim.conformance}/10`} delta={sim.conformance - BASELINE.conformanceScore} color="#22c55e" />
              </div>

              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>
                Sub-Process Reuse Economics
              </div>

              {[
                { sp: 'SP001 · KYC Verification',     usedBy: 12, mkt: 7, saving: 4200 * (levers.reuseCoefficient / 65) },
                { sp: 'SP004 · Address Validation',   usedBy: 9,  mkt: 6, saving: 3100 * (levers.reuseCoefficient / 65) },
                { sp: 'SP007 · Document Archival',    usedBy: 18, mkt: 7, saving: 5800 * (levers.reuseCoefficient / 65) },
                { sp: 'SP012 · Notification Dispatch',usedBy: 22, mkt: 7, saving: 6200 * (levers.reuseCoefficient / 65) },
                { sp: 'SP019 · Compliance Check',     usedBy: 8,  mkt: 5, saving: 2900 * (levers.reuseCoefficient / 65) },
              ].map(row => (
                <div key={row.sp} style={{ padding: '8px 12px', borderRadius: 6, background: 'var(--bg-card2)',
                  border: '1px solid var(--border)', marginBottom: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: '#f97316' }}>{row.sp}</div>
                      <div style={{ fontSize: 8, color: 'var(--text-muted)', marginTop: 2 }}>
                        {row.usedBy} journeys · {row.mkt}/7 markets
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#22c55e' }}>
                        £{Math.round(row.saving).toLocaleString()}
                      </div>
                      <div style={{ fontSize: 7, color: 'var(--text-muted)' }}>FTE saving / yr</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* IT Assets lens */}
          {activeLens === 'it' && (
            <div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <MetricPill label="IT Efficiency" value={`${sim.itEfficiency}%`} delta={sim.itEfficiency - 60} deltaUnit="%" color="#eab308" />
                <MetricPill label="Asset Util." value={`${levers.assetUtilisation}%`} delta={levers.assetUtilisation - BASELINE.assetUtilisation} deltaUnit="%" color="#f97316" />
              </div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>
                API Coverage at Target Utilisation
              </div>
              {[
                { id: 'CBS-CORE',  journeys: 28, covered: Math.round(28 * levers.assetUtilisation / 100 * 1.1), color: '#f97316' },
                { id: 'WF-ZEEBE',  journeys: 22, covered: Math.round(22 * levers.assetUtilisation / 100 * 1.0), color: '#4c9eff' },
                { id: 'MSG-TWILIO',journeys: 18, covered: Math.round(18 * levers.assetUtilisation / 100 * 1.0), color: '#9a6fff' },
                { id: 'DOC-MGMT',  journeys: 16, covered: Math.round(16 * levers.assetUtilisation / 100 * 0.9), color: '#eab308' },
                { id: 'CRM-SF',    journeys: 12, covered: Math.round(12 * levers.assetUtilisation / 100 * 1.0), color: '#22c55e' },
              ].map(row => (
                <div key={row.id} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ width: 80, fontSize: 8, fontFamily: 'monospace', color: row.color, fontWeight: 700 }}>
                    {row.id}
                  </span>
                  <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--bg-input)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', borderRadius: 3, width: `${Math.min(row.covered, row.journeys) / row.journeys * 100}%`,
                      background: row.color, transition: 'width 0.3s' }} />
                  </div>
                  <span style={{ width: 40, fontSize: 9, color: 'var(--text-muted)' }}>
                    {Math.min(row.covered, row.journeys)}/{row.journeys}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Cost lens */}
          {activeLens === 'cost' && (
            <div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <MetricPill label="Annual Savings" value={fmt(sim.annualSavings)} delta={sim.savingsDelta} color="#22c55e" />
                <MetricPill label="FTE Equiv." value={`${sim.fteTotalSaved} FTE`} delta={sim.fteDelta} deltaUnit=" FTE" color="#00d4aa" />
                <MetricPill label="Risk Score" value={`${sim.riskScore}/10`} delta={sim.riskScore - BASELINE.riskScore} deltaUnit="/10" color={sim.riskScore < 5 ? '#22c55e' : '#eab308'} />
              </div>

              {/* Savings waterfall */}
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>
                Cost Impact Breakdown
              </div>
              {[
                { label: 'Automation FTE Savings',   value: sim.fteTotalSaved * BASELINE.fteCostPerHead,             color: '#22c55e' },
                { label: '+ Volume Growth Amplifier', value: sim.fteTotalSaved * BASELINE.fteCostPerHead * (levers.volumeGrowth / 100), color: '#00d4aa' },
                { label: '+ Reuse Build Cost Saving',value: levers.reuseCoefficient * 8_000,                         color: '#f97316' },
                { label: '− IT Delivery Cost',       value: -(levers.podCapacity * 310 * 12),                        color: '#ef4444' },
                { label: '− Risk Provision',         value: -(sim.riskScore * 15_000),                               color: '#eab308' },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '8px 12px', borderRadius: 5, background: 'var(--bg-card2)',
                  border: '1px solid var(--border)', marginBottom: 5 }}>
                  <span style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{row.label}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: row.color }}>
                    {row.value >= 0 ? '+' : ''}{fmt(row.value)}
                  </span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '10px 12px', borderRadius: 5, marginTop: 4,
                background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)' }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)' }}>Net Annual Impact</span>
                <span style={{ fontSize: 16, fontWeight: 800, color: '#22c55e' }}>
                  {fmt(sim.annualSavings)}
                </span>
              </div>
            </div>
          )}

          {/* Sprint commit section */}
          <div style={{ marginTop: 24, padding: '14px 16px', borderRadius: 8,
            background: committed ? 'rgba(34,197,94,0.06)' : 'rgba(154,111,255,0.06)',
            border: `1px solid ${committed ? 'rgba(34,197,94,0.3)' : 'rgba(154,111,255,0.25)'}` }}>
            {committed ? (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#22c55e', marginBottom: 6 }}>
                  ✅ Scenario committed to sprint backlog
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                  {sim.backlogItemsAdded > 0
                    ? `${sim.backlogItemsAdded} new backlog items added · WIP capped at ${sim.wip}`
                    : 'No delta items — current sprint unchanged'
                  }
                </div>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                  Commit scenario to sprint?
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.5 }}>
                  This will add <strong style={{ color: '#9a6fff' }}>{sim.backlogItemsAdded}</strong> items to the backlog
                  {sprintGuard ? ' · Current sprint is locked.' : ' · Sprint guard disabled.'}
                  {' '}WIP limit: <strong style={{ color: '#4c9eff' }}>{sim.wip}</strong> items.
                </div>
                <button onClick={commitToSprint}
                  disabled={sprintGuard}
                  style={{ padding: '8px 20px', borderRadius: 5, fontSize: 10, fontWeight: 700,
                    cursor: sprintGuard ? 'not-allowed' : 'pointer', border: 'none',
                    background: sprintGuard ? 'var(--bg-input)' : '#9a6fff',
                    color: sprintGuard ? 'var(--text-muted)' : '#fff',
                    opacity: sprintGuard ? 0.6 : 1 }}>
                  {sprintGuard ? '🔒 Sprint Locked — Unlock to Commit' : '🚀 Commit to Next Sprint'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
