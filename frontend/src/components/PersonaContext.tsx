// ── Persona Context ────────────────────────────────────────────────────────────
// Defines the four platform personas and provides a React context so every
// component can read the active persona and adapt its UI accordingly.
//
// Personas:
//   ops_transformation  – Programme leads / orchestrators. Full access.
//   gsc                 – GSC data providers. Simplified annotation workspace.
//   market_ops          – Market validators. Filtered matrix + sign-off queue.
//   it                  – IT / technology owners. Asset catalogue + coverage map.

import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'

export type Persona = 'ops_transformation' | 'gsc' | 'market_ops' | 'it'

export interface PersonaConfig {
  id:         Persona
  label:      string
  shortLabel: string
  icon:       string
  color:      string
  bg:         string
  desc:       string
  /** Which top-nav views are accessible to this persona */
  views:      string[]
  /** Primary landing view */
  defaultView: string
  /** If market_ops: the market they own */
  ownMarket?: string
}

export const PERSONA_CONFIG: Record<Persona, PersonaConfig> = {
  ops_transformation: {
    id: 'ops_transformation', label: 'Ops Transformation', shortLabel: 'Ops Transform',
    icon: '🎯', color: '#00d4aa', bg: 'rgba(0,212,170,0.12)',
    desc: 'Programme orchestrator — full portfolio access, sprint commits, exec reporting.',
    views: ['both', 'exec', 'governance', 'portfolio', 'analytics', 'whatif', 'persona'],
    defaultView: 'both',
  },
  gsc: {
    id: 'gsc', label: 'GSC Operations', shortLabel: 'GSC Ops',
    icon: '📋', color: '#4c9eff', bg: 'rgba(76,158,255,0.12)',
    desc: 'Data provider — capture process annotations, durations, volumes, pain points.',
    views: ['persona'],
    defaultView: 'persona',
  },
  market_ops: {
    id: 'market_ops', label: 'Market Ops', shortLabel: 'Market Ops',
    icon: '🏦', color: '#9a6fff', bg: 'rgba(154,111,255,0.12)',
    desc: 'Market validator — review market-specific deviations, approve sign-off queue.',
    views: ['persona', 'governance'],
    defaultView: 'persona',
    ownMarket: 'SGH',
  },
  it: {
    id: 'it', label: 'IT / Technology', shortLabel: 'IT',
    icon: '🔌', color: '#f97316', bg: 'rgba(249,115,22,0.12)',
    desc: 'Asset owner — manage IT catalogue, API coverage, system change impact.',
    views: ['persona', 'governance'],
    defaultView: 'persona',
  },
}

export const MARKETS = ['SGH', 'HK', 'MYH', 'UK', 'HASE', 'MX', 'FD']

// ── Context ───────────────────────────────────────────────────────────────────
interface PersonaCtx {
  persona: Persona
  config:  PersonaConfig
  setPersona: (p: Persona) => void
  /** For market_ops: which market filter is active */
  activeMarket: string
  setActiveMarket: (m: string) => void
}

const Ctx = createContext<PersonaCtx>({
  persona:    'ops_transformation',
  config:     PERSONA_CONFIG.ops_transformation,
  setPersona: () => {},
  activeMarket: 'SGH',
  setActiveMarket: () => {},
})

export function PersonaProvider({ children }: { children: ReactNode }) {
  const [persona, setPersonaState] = useState<Persona>('ops_transformation')
  const [activeMarket, setActiveMarket] = useState('SGH')

  function setPersona(p: Persona) {
    setPersonaState(p)
    const cfg = PERSONA_CONFIG[p]
    if (cfg.ownMarket) setActiveMarket(cfg.ownMarket)
  }

  return (
    <Ctx.Provider value={{ persona, config: PERSONA_CONFIG[persona], setPersona, activeMarket, setActiveMarket }}>
      {children}
    </Ctx.Provider>
  )
}

export function usePersona() {
  return useContext(Ctx)
}

// ── PersonaSelector ───────────────────────────────────────────────────────────
// Compact pill selector for the top bar
export function PersonaSelector() {
  const { persona, config, setPersona } = usePersona()
  const [open, setOpen] = useState(false)

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px',
          borderRadius: 6, fontSize: 10, fontWeight: 700, cursor: 'pointer',
          border: `1px solid ${config.color}44`,
          background: config.bg,
          color: config.color,
          whiteSpace: 'nowrap',
        }}>
        <span style={{ fontSize: 13 }}>{config.icon}</span>
        {config.shortLabel}
        <span style={{ fontSize: 8, opacity: 0.7, marginLeft: 2 }}>▾</span>
      </button>
      {open && (
        <>
          {/* Backdrop */}
          <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setOpen(false)} />
          <div style={{
            position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 100,
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 8, boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
            minWidth: 260, padding: '6px 0',
          }}>
            <div style={{ padding: '4px 12px 8px', fontSize: 9, fontWeight: 800, textTransform: 'uppercase',
              letterSpacing: '0.1em', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
              Switch Persona
            </div>
            {(Object.values(PERSONA_CONFIG) as PersonaConfig[]).map(cfg => (
              <button key={cfg.id}
                onClick={() => { setPersona(cfg.id); setOpen(false) }}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10, width: '100%',
                  padding: '8px 14px', textAlign: 'left', cursor: 'pointer',
                  background: persona === cfg.id ? cfg.bg : 'transparent',
                  border: 'none', borderBottom: '1px solid var(--border-light)',
                }}>
                <span style={{ fontSize: 18, lineHeight: 1 }}>{cfg.icon}</span>
                <div>
                  <div style={{ fontSize: 11, fontWeight: persona === cfg.id ? 700 : 400,
                    color: persona === cfg.id ? cfg.color : 'var(--text-primary)' }}>
                    {cfg.label}
                    {persona === cfg.id && <span style={{ marginLeft: 6, fontSize: 8 }}>✓ active</span>}
                  </div>
                  <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.4 }}>
                    {cfg.desc}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
