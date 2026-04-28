// ── User Analytics & Behaviour Tracking ──────────────────────────────────────
// Generates a persistent anonymous sessionId (localStorage), fires heartbeat
// every 30 s to mark the user as "online", and exposes a track() function
// for recording any meaningful interaction.
//
// All requests are fire-and-forget — errors are silently swallowed so tracking
// never disrupts the main UI experience.

import { useEffect, useRef, useCallback } from 'react'

const API_BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:8080'
const HEARTBEAT_INTERVAL_MS = 30_000  // 30 s
const SESSION_KEY = 'joc_session_id'

// ── Session ID management ─────────────────────────────────────────────────────
function getOrCreateSessionId(): string {
  let id = localStorage.getItem(SESSION_KEY)
  if (!id) {
    id = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
    localStorage.setItem(SESSION_KEY, id)
  }
  return id
}

// ── Core fire-and-forget helpers ──────────────────────────────────────────────
async function postHeartbeat(sessionId: string) {
  try {
    await fetch(`${API_BASE}/api/analytics/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        userAgent: navigator.userAgent,
        referrer: document.referrer || null,
      }),
    })
  } catch { /* silent */ }
}

async function postEvent(
  sessionId: string,
  eventType: string,
  eventTarget?: string,
  properties?: Record<string, unknown>
) {
  try {
    await fetch(`${API_BASE}/api/analytics/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, eventType, eventTarget, properties }),
    })
  } catch { /* silent */ }
}

// ── Hook ──────────────────────────────────────────────────────────────────────
// useAnalytics — full session management (heartbeat + session_start).
// Call ONCE at the root App component only.
export function useAnalytics() {
  const sessionId = useRef(getOrCreateSessionId())
  const heartbeatTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    const sid = sessionId.current
    // Immediately register/refresh session + fire session_start event
    postHeartbeat(sid)
    postEvent(sid, 'session_start', 'app', {
      url: window.location.pathname,
      referrer: document.referrer,
    })

    // Recurring heartbeat every 30 s
    heartbeatTimer.current = setInterval(() => postHeartbeat(sid), HEARTBEAT_INTERVAL_MS)

    // Fire session_end on tab close
    const handleUnload = () => postEvent(sid, 'session_end')
    window.addEventListener('beforeunload', handleUnload)

    return () => {
      if (heartbeatTimer.current) clearInterval(heartbeatTimer.current)
      window.removeEventListener('beforeunload', handleUnload)
    }
  }, [])

  const track = useCallback(
    (eventType: string, eventTarget?: string, properties?: Record<string, unknown>) => {
      postEvent(sessionId.current, eventType, eventTarget, properties)
    },
    []
  )

  return { track, sessionId: sessionId.current }
}

// useTrack — lightweight version for child components.
// Does NOT set up heartbeat or session_start — avoids duplicate timers.
// Use this in any component below App.tsx.
export function useTrack() {
  const sessionId = useRef(getOrCreateSessionId())

  const track = useCallback(
    (eventType: string, eventTarget?: string, properties?: Record<string, unknown>) => {
      postEvent(sessionId.current, eventType, eventTarget, properties)
    },
    []
  )

  return { track }
}

// ── Summary data fetcher (used by AnalyticsDashboard) ────────────────────────
export interface AnalyticsSummary {
  totalSessions:  number
  todaySessions:  number
  onlineNow:      number
  topTargets:     { event_target: string; count: number }[]
  topEventTypes:  { event_type:   string; count: number }[]
  hourlyActivity: { hour: string;         sessions: number }[]
  recentEvents:   { event_type: string; event_target: string | null; seconds_ago: number }[]
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  const resp = await fetch(`${API_BASE}/api/analytics/summary`)
  if (!resp.ok) throw new Error('analytics summary unavailable')
  return resp.json()
}

export async function fetchOnlineCount(): Promise<number> {
  const resp = await fetch(`${API_BASE}/api/analytics/online`)
  if (!resp.ok) return 0
  const data = await resp.json()
  return data.online ?? 0
}

// ── Human-readable labels for tracked targets ─────────────────────────────────
export const TARGET_LABELS: Record<string, string> = {
  'view/both':          'Exec + Governance',
  'view/exec':          'Exec Dashboard',
  'view/governance':    'Governance Dashboard',
  'view/portfolio':     'Portfolio & Roadmap',
  'view/analytics':     'Analytics Admin',
  'tab/matrix':         'Journey Matrix',
  'tab/reuse':          'Reuse Intelligence',
  'tab/roadmap':        'Sprint Roadmap',
  'tab/import':         'BPMN Import',
  'feature/bpmn_import':       'BPMN File Imported',
  'feature/bpmn_sample':       'BPMN Sample Loaded',
  'feature/journey_modal':     'Journey BPMN Opened',
  'feature/journey_compare':   'As-Is/To-Be Compare',
  'app': 'App Load',
}
