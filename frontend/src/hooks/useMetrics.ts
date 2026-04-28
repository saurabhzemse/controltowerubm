import { useEffect, useRef, useState } from 'react'

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
const TOKEN_KEY = 'joc_auth_token'

export interface ExecHero {
  fteImpactLatestMonthTotalRealised: number
  replicationVelocityWeeks: number
  automationCoverageGlobalPercent: number
  journeysLiveCount: number
  marketsLiveCount: number
}

export interface ExecMetrics {
  hero: ExecHero
  panels: {
    deliveryCadence: { weightedSTP: number }
    industrialisation: Record<string, unknown>
    operationalImpact: { benefitDeferral: number }
    automationMaturity: { automationGlobalPercent: number }
  }
}

export interface CentralMetrics {
  variationTracker: { variationIndex: number }
  versionDistribution: unknown[]
  replicationDiagnostics: Record<string, unknown>
  podScorecard: Record<string, unknown>
  automationBreakdown: Record<string, unknown>
}

const MIN_POLL_MS = 30_000
const MAX_POLL_MS = 300_000

function useFetch<T>(path: string, token?: string) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const backoffRef = useRef(MIN_POLL_MS)

  useEffect(() => {
    let cancelled = false

    const schedule = () => {
      timerRef.current = setTimeout(doFetch, backoffRef.current)
    }

    const doFetch = () => {
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`
      fetch(`${API}${path}`, { headers })
        .then(r => r.json())
        .then(d => {
          if (cancelled) return
          setData(d)
          setLoading(false)
          setError(null)
          backoffRef.current = MIN_POLL_MS
          schedule()
        })
        .catch(e => {
          if (cancelled) return
          setError(String(e))
          setLoading(false)
          backoffRef.current = Math.min(backoffRef.current * 2, MAX_POLL_MS)
          schedule()
        })
    }

    doFetch()
    return () => {
      cancelled = true
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [path, token])

  return { data, loading, error }
}

export function useExecMetrics(token?: string) {
  return useFetch<ExecMetrics>('/api/metrics/exec', token)
}

export function useCentralMetrics(token?: string) {
  return useFetch<CentralMetrics>('/api/metrics/central', token)
}

// ── Portfolio types ──────────────────────────────────────────────────────
export interface MarketPhase {
  phase: string
  pod?: string
  mvp1_target?: string
  mvp1_actual?: string
  realised_fte: number
  target_fte: number
}

export interface JourneyMatrixRow {
  journey_id: string
  journey_name: string
  category: string
  target_fte_save: number
  markets: Record<string, MarketPhase>
}

export interface PortfolioMatrix {
  journeys: JourneyMatrixRow[]
  market_summary: Record<string, { active: number; live: number; realised_fte: number; target_fte: number }>
}

export interface PortfolioFteSummary {
  globalRealised: number
  globalTarget: number
  hardcodedTarget: number
  journeysLive: number
  journeysInflight: number
  marketsActive: number
}

export function usePortfolioMatrix(token?: string) {
  return useFetch<PortfolioMatrix>('/api/portfolio/matrix', token)
}

export function usePortfolioFteSummary(token?: string) {
  return useFetch<PortfolioFteSummary>('/api/portfolio/fte-summary', token)
}

export interface PortfolioStats {
  totalJourneys: number
  marketsActive: number
  journeysInFlight: number
  journeysLive: number
  subProcessCount: number
  connectorsBuilt: number
  fteTarget: number
  totalRealisedFte: number
}

export function usePortfolioStats(market?: string) {
  const path = market ? `/api/portfolio/stats?market=${encodeURIComponent(market)}` : '/api/portfolio/stats'
  return useFetch<PortfolioStats>(path)
}

export function useAuth() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY))

  async function login(email: string) {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    const data = await res.json()
    if (data.token) {
      localStorage.setItem(TOKEN_KEY, data.token)
      setToken(data.token)
      return data
    }
    throw new Error(data.error || 'Login failed')
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
  }

  return { token, login, logout }
}
