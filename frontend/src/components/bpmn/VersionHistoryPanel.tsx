// ── Version History Panel ─────────────────────────────────────────────────────
// Persists imported processes to localStorage with content hash for change detection.
// Shows timeline of all versions, highlights changed processes, and lets users
// compare any two versions in the diff engine.

import { useState, useEffect } from 'react'
import type { ParsedProcess } from './bpmnParser'
import type { TaxonomyReport } from './taxonomyMatcher'

const STORAGE_KEY = 'joc_bpmn_history'
const MAX_VERSIONS = 50

// ── Types ─────────────────────────────────────────────────────────────────────
export interface HistoryEntry {
  hash:         string
  processId:    string
  processName:  string
  fileName:     string
  importedAt:   string    // ISO string
  taskCount:    number
  linkedCount:  number
  workTasks:    number
  score?:       number    // readiness score if available
  rawXml:       string    // full xml for round-trip
}

// Very fast 32-bit hash (djb2) — no crypto needed
function hashXml(xml: string): string {
  let h = 5381
  for (let i = 0; i < xml.length; i++) {
    h = ((h << 5) + h) ^ xml.charCodeAt(i)
    h = h >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

// ── Storage helpers ────────────────────────────────────────────────────────────
function loadHistory(): HistoryEntry[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
  } catch { return [] }
}

function saveHistory(entries: HistoryEntry[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_VERSIONS)))
}

export function registerToHistory(
  parsed:  ParsedProcess,
  report:  TaxonomyReport,
  score?:  number
): HistoryEntry {
  const hash = hashXml(parsed.rawXml)
  const entry: HistoryEntry = {
    hash,
    processId:   parsed.id,
    processName: parsed.name ?? parsed.id,
    fileName:    parsed.fileName,
    importedAt:  new Date().toISOString(),
    taskCount:   parsed.tasks.length,
    linkedCount: report.summary.linked,
    workTasks:   report.workTasks,
    score,
    rawXml:      parsed.rawXml,
  }

  const existing = loadHistory()
  // Don't duplicate identical hashes
  if (!existing.find(e => e.hash === hash)) {
    saveHistory([entry, ...existing])
  }
  return entry
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function VersionHistoryPanel({
  onRestore,
}: {
  onRestore?: (xml: string, fileName: string) => void
}) {
  const [history, setHistory]   = useState<HistoryEntry[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [filter, setFilter]     = useState('')

  useEffect(() => {
    setHistory(loadHistory())
  }, [])

  function clearHistory() {
    if (!confirm('Clear all version history? This cannot be undone.')) return
    localStorage.removeItem(STORAGE_KEY)
    setHistory([])
    setSelected(new Set())
  }

  function toggleSelect(hash: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(hash)) next.delete(hash)
      else if (next.size < 2) next.add(hash)
      return next
    })
  }

  function deleteEntry(hash: string) {
    const updated = history.filter(e => e.hash !== hash)
    saveHistory(updated); setHistory(updated)
  }

  const filtered = history.filter(e =>
    !filter || e.processName.toLowerCase().includes(filter.toLowerCase()) ||
    e.fileName.toLowerCase().includes(filter.toLowerCase())
  )

  // Group by processId to show evolution
  const grouped = new Map<string, HistoryEntry[]>()
  for (const e of filtered) {
    const list = grouped.get(e.processId) ?? []
    list.push(e)
    grouped.set(e.processId, list)
  }

  if (history.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', height: '100%', gap: 10, color: '#2a2a48',
        fontFamily: 'Inter,sans-serif' }}>
        <div style={{ fontSize: 28 }}>🕐</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#4b5568' }}>No version history yet</div>
        <div style={{ fontSize: 11, maxWidth: 320, textAlign: 'center', lineHeight: 1.6 }}>
          Each time you import a .bpmn file in the Analyse tab, it is automatically saved here
          with a content hash. Re-import a modified version of the same process to see what changed.
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      fontFamily: 'Inter,sans-serif' }}>

      {/* Toolbar */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0,
        display: 'flex', gap: 10, alignItems: 'center' }}>
        <input value={filter} onChange={e => setFilter(e.target.value)}
          placeholder="Filter by process name…"
          style={{ flex: 1, padding: '4px 10px', background: '#1a1a30', border: '1px solid #252545',
            color: '#e2e8f0', borderRadius: 5, fontSize: 11, fontFamily: 'Inter,sans-serif' }}/>
        <span style={{ color: '#4b5568', fontSize: 10 }}>{history.length} version{history.length !== 1 ? 's' : ''}</span>
        {selected.size === 2 && onRestore && (
          <button style={{ padding: '4px 12px', background: 'rgba(76,158,255,0.1)',
            border: '1px solid rgba(76,158,255,0.3)', color: '#4c9eff',
            borderRadius: 5, cursor: 'pointer', fontSize: 10, fontWeight: 700 }}>
            ↔ Compare selected
          </button>
        )}
        <button onClick={clearHistory}
          style={{ padding: '4px 10px', background: 'rgba(239,68,68,0.08)',
            border: '1px solid rgba(239,68,68,0.2)', color: '#fca5a5',
            borderRadius: 5, cursor: 'pointer', fontSize: 10 }}>
          Clear all
        </button>
      </div>

      {selected.size > 0 && (
        <div style={{ padding: '6px 14px', background: 'rgba(76,158,255,0.06)',
          borderBottom: '1px solid rgba(76,158,255,0.15)', fontSize: 10,
          color: '#4c9eff', flexShrink: 0 }}>
          {selected.size === 1 ? 'Select one more version to compare' : '2 versions selected — click "Compare selected"'}
        </div>
      )}

      {/* History list */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {[...grouped.entries()].map(([processId, versions]) => (
          <div key={processId} style={{ marginBottom: 0, borderBottom: '2px solid #0e0e1e' }}>
            {/* Process header */}
            <div style={{ padding: '8px 14px', background: '#0c0c1a',
              borderBottom: '1px solid #1e1e38', position: 'sticky', top: 0, zIndex: 1,
              display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 700 }}>
                {versions[0].processName}
              </span>
              <span style={{ color: '#2a2a48', fontSize: 9, fontFamily: 'monospace' }}>
                {processId}
              </span>
              <span style={{ marginLeft: 'auto', fontSize: 9, color: '#4b5568' }}>
                {versions.length} version{versions.length > 1 ? 's' : ''}
              </span>
            </div>

            {versions.map((entry, i) => {
              const prev     = versions[i + 1]
              const taskDelta = prev ? entry.taskCount - prev.taskCount : 0
              const isSelected = selected.has(entry.hash)
              const date = new Date(entry.importedAt)

              return (
                <div key={entry.hash} onClick={() => toggleSelect(entry.hash)}
                  style={{ padding: '9px 14px 9px 28px', borderBottom: '1px solid #0e0e1e',
                    display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
                    background: isSelected ? 'rgba(76,158,255,0.07)' : 'transparent',
                    borderLeft: isSelected ? '3px solid #4c9eff' : '3px solid transparent' }}>
                  {/* Timeline dot */}
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%',
                      background: i === 0 ? '#00d4aa' : '#2a2a48',
                      border: `2px solid ${i === 0 ? '#00d4aa' : '#1e1e38'}` }}/>
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                      <span style={{ color: '#9ca3af', fontSize: 11,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {entry.fileName}
                      </span>
                      {i === 0 && (
                        <span style={{ fontSize: 8, padding: '1px 5px', borderRadius: 4,
                          background: 'rgba(0,212,170,0.1)', color: '#00d4aa',
                          fontWeight: 700 }}>LATEST</span>
                      )}
                      {taskDelta !== 0 && (
                        <span style={{ fontSize: 9, color: taskDelta > 0 ? '#ef4444' : '#22c55e',
                          fontWeight: 700 }}>
                          {taskDelta > 0 ? '+' : ''}{taskDelta} tasks
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 12 }}>
                      <span style={{ color: '#2a2a48', fontSize: 9 }}>
                        {date.toLocaleDateString()} {date.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' })}
                      </span>
                      <span style={{ color: '#2a2a48', fontSize: 9 }}>
                        {entry.taskCount} elements
                      </span>
                      {entry.workTasks > 0 && (
                        <span style={{ color: '#2a2a48', fontSize: 9 }}>
                          {Math.round((entry.linkedCount / entry.workTasks) * 100)}% reuse
                        </span>
                      )}
                      {entry.score !== undefined && (
                        <span style={{ color: entry.score >= 70 ? '#22c55e'
                          : entry.score >= 40 ? '#eab308' : '#ef4444', fontSize: 9, fontWeight: 700 }}>
                          Score: {entry.score}
                        </span>
                      )}
                    </div>
                  </div>

                  <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#1e1e38' }}>
                    #{entry.hash}
                  </span>

                  <div style={{ display: 'flex', gap: 5 }}>
                    {onRestore && (
                      <button onClick={e => { e.stopPropagation(); onRestore(entry.rawXml, entry.fileName) }}
                        style={{ padding: '2px 8px', fontSize: 9, background: 'rgba(0,212,170,0.08)',
                          border: '1px solid rgba(0,212,170,0.2)', color: '#00d4aa',
                          borderRadius: 4, cursor: 'pointer' }}>
                        Restore
                      </button>
                    )}
                    <button onClick={e => { e.stopPropagation(); deleteEntry(entry.hash) }}
                      style={{ padding: '2px 6px', fontSize: 9, background: 'rgba(239,68,68,0.06)',
                        border: '1px solid rgba(239,68,68,0.15)', color: '#fca5a5',
                        borderRadius: 4, cursor: 'pointer' }}>
                      ✕
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
