// ── Batch Gap Analysis Panel ──────────────────────────────────────────────────
import { useState, useCallback } from 'react'
import { parseBpmnXml, type ParsedProcess } from './bpmnParser'
import { analyseProcess, type TaxonomyReport } from './taxonomyMatcher'
import { analyseGaps, type GapAnalysisResult, type NewCandidateCluster } from './gapAnalyser'

interface Loaded { parsed: ParsedProcess; report: TaxonomyReport }

const POTENTIAL_COLOR: Record<string, string> = {
  high: '#ef4444', medium: '#eab308', low: '#22c55e',
}

function ClusterCard({ cluster }: { cluster: NewCandidateCluster }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ background: 'rgba(154,111,255,0.06)', border: '1px solid rgba(154,111,255,0.18)',
      borderRadius: 7, marginBottom: 8 }}>
      <div onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px',
          cursor: 'pointer' }}>
        <div style={{ flex: 1 }}>
          <div style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 700,
            fontFamily: 'Inter,sans-serif' }}>
            {cluster.representativeName}
          </div>
          <div style={{ color: '#4b5568', fontSize: 10, marginTop: 2,
            fontFamily: 'Inter,sans-serif' }}>
            {cluster.occurrenceCount} task{cluster.occurrenceCount > 1 ? 's' : ''} across {cluster.processIds.length} process{cluster.processIds.length > 1 ? 'es' : ''}
          </div>
        </div>
        <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#9a6fff',
          background: 'rgba(154,111,255,0.12)', padding: '2px 8px', borderRadius: 4,
          border: '1px solid rgba(154,111,255,0.25)' }}>
          {cluster.suggestedId}
        </span>
        <span style={{ color: '#4b5568', fontSize: 12 }}>{open ? '▲' : '▼'}</span>
      </div>
      {open && (
        <div style={{ padding: '0 12px 10px', borderTop: '1px solid rgba(154,111,255,0.12)' }}>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
            {cluster.tokens.map(t => (
              <span key={t} style={{ fontSize: 9, color: '#9a6fff',
                background: 'rgba(154,111,255,0.08)', padding: '1px 6px', borderRadius: 4 }}>
                {t}
              </span>
            ))}
          </div>
          <div style={{ marginTop: 8 }}>
            <div style={{ color: '#4b5568', fontSize: 9, marginBottom: 4 }}>Task names found:</div>
            {cluster.taskNames.map((n, i) => (
              <div key={i} style={{ color: '#6b7280', fontSize: 10, marginBottom: 2 }}>• {n}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function BatchGapPanel() {
  const [loaded, setLoaded]     = useState<Loaded[]>([])
  const [result, setResult]     = useState<GapAnalysisResult | null>(null)
  const [loading, setLoading]   = useState(false)
  const [activeTab, setActiveTab] = useState<'clusters'|'reuse'|'heatmap'>('clusters')

  function loadFiles(files: FileList) {
    setLoading(true)
    const readers = Array.from(files).map(file =>
      new Promise<Loaded | null>(resolve => {
        const reader = new FileReader()
        reader.onload = e => {
          const r = parseBpmnXml(e.target?.result as string, file.name)
          if ('error' in r) { resolve(null); return }
          resolve({ parsed: r, report: analyseProcess(r) })
        }
        reader.readAsText(file)
      })
    )
    Promise.all(readers).then(results => {
      const valid = results.filter(Boolean) as Loaded[]
      const combined = [...loaded, ...valid]
      setLoaded(combined)
      setResult(analyseGaps(combined.map(l => l.report)))
      setLoading(false)
    })
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    if (e.dataTransfer.files.length > 0) loadFiles(e.dataTransfer.files)
  }, [loaded])

  const R = result

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      fontFamily: 'Inter,sans-serif' }}>

      {/* Upload zone */}
      <div style={{ padding: '12px 14px', borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
        <div onDragOver={e => e.preventDefault()} onDrop={onDrop}
          onClick={() => {
            const inp = document.createElement('input')
            inp.type = 'file'; inp.accept = '.bpmn,.xml'; inp.multiple = true
            inp.onchange = () => { if (inp.files?.length) loadFiles(inp.files) }
            inp.click()
          }}
          style={{ border: '2px dashed #2a2a48', borderRadius: 8, padding: '12px 16px',
            display: 'flex', alignItems: 'center', gap: 16, cursor: 'pointer' }}>
          <span style={{ fontSize: 22 }}>📂</span>
          <div>
            <div style={{ color: '#9ca3af', fontSize: 12, fontWeight: 700 }}>
              Drop multiple .bpmn files here to batch-analyse
            </div>
            <div style={{ color: '#2a2a48', fontSize: 10, marginTop: 2 }}>
              The engine aggregates all processes and surfaces cross-process reuse gaps
            </div>
          </div>
          {loaded.length > 0 && (
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap',
              maxWidth: 280 }}>
              {loaded.map(l => (
                <span key={l.parsed.id} style={{ fontSize: 9, padding: '2px 7px', borderRadius: 12,
                  background: 'rgba(0,212,170,0.1)', color: '#00d4aa',
                  border: '1px solid rgba(0,212,170,0.2)' }}>
                  {l.parsed.name || l.parsed.fileName}
                </span>
              ))}
            </div>
          )}
        </div>
        {loaded.length > 0 && (
          <button onClick={() => { setLoaded([]); setResult(null) }}
            style={{ marginTop: 6, fontSize: 9, padding: '2px 8px',
              background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
              color: '#fca5a5', borderRadius: 4, cursor: 'pointer' }}>
            ✕ Clear all
          </button>
        )}
      </div>

      {loading && (
        <div style={{ padding: 20, textAlign: 'center', color: '#4c9eff', fontSize: 12 }}>
          Analysing {loaded.length} processes…
        </div>
      )}

      {!R && !loading && (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexDirection: 'column', gap: 8, color: '#2a2a48' }}>
          <div style={{ fontSize: 24 }}>📊</div>
          <div style={{ fontSize: 12 }}>Upload 2 or more .bpmn files to start cross-process gap analysis</div>
        </div>
      )}

      {R && !loading && (
        <>
          {/* KPI bar */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)',
            borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
            {[
              { label: 'Processes', value: R.totalProcesses, color: '#4c9eff' },
              { label: 'Work Tasks', value: R.totalWorkTasks, color: '#6b7280' },
              { label: 'Reuse Rate', value: `${R.overallReuseRate}%`, color: '#00d4aa' },
              { label: 'New Candidates', value: R.totalNew, color: '#9a6fff' },
              { label: 'Clusters Found', value: R.newCandidateClusters.length, color: '#f97316' },
            ].map(({ label, value, color }) => (
              <div key={label} style={{ padding: '8px 10px', textAlign: 'center',
                borderRight: '1px solid #1e1e38' }}>
                <div style={{ color, fontSize: 18, fontWeight: 900 }}>{value}</div>
                <div style={{ color: '#4b5568', fontSize: 9 }}>{label}</div>
              </div>
            ))}
          </div>

          {/* Sub-tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid #1e1e38', flexShrink: 0 }}>
            {([
              { id: 'clusters' as const, label: `New SP Candidates (${R.newCandidateClusters.length})` },
              { id: 'reuse'    as const, label: `Reuse Opportunities (${R.reuseOpportunities.length})` },
              { id: 'heatmap'  as const, label: 'Process Reuse Scores' },
            ]).map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                style={{ padding: '7px 14px', background: 'transparent', border: 'none',
                  borderBottom: activeTab === tab.id ? '2px solid #9a6fff' : '2px solid transparent',
                  color: activeTab === tab.id ? '#9a6fff' : '#4b5568', cursor: 'pointer',
                  fontSize: 11, fontWeight: activeTab === tab.id ? 700 : 400 }}>
                {tab.label}
              </button>
            ))}
          </div>

          {/* Content */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px' }}>
            {activeTab === 'clusters' && (
              R.newCandidateClusters.length === 0
                ? <div style={{ color: '#2a2a48', textAlign: 'center', padding: 30 }}>
                    No unmatched task clusters found — excellent reuse coverage!
                  </div>
                : R.newCandidateClusters.map(c => <ClusterCard key={c.representativeName} cluster={c} />)
            )}

            {activeTab === 'reuse' && (
              R.reuseOpportunities.length === 0
                ? <div style={{ color: '#2a2a48', textAlign: 'center', padding: 30 }}>
                    No cross-process reuse opportunities detected.
                  </div>
                : R.reuseOpportunities.map(op => (
                  <div key={op.catalogueId} style={{ background: '#10101e',
                    border: `1px solid ${POTENTIAL_COLOR[op.reusePotential]}28`,
                    borderRadius: 7, padding: '10px 12px', marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span style={{ fontFamily: 'monospace', fontSize: 11,
                        color: '#00d4aa', background: 'rgba(0,212,170,0.1)',
                        padding: '1px 7px', borderRadius: 4 }}>{op.catalogueId}</span>
                      <span style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 700 }}>
                        {op.catalogueName}
                      </span>
                      <span style={{ marginLeft: 'auto', fontSize: 9, fontWeight: 700,
                        color: POTENTIAL_COLOR[op.reusePotential],
                        background: `${POTENTIAL_COLOR[op.reusePotential]}15`,
                        padding: '1px 7px', borderRadius: 8, textTransform: 'uppercase' as const }}>
                        {op.reusePotential} potential
                      </span>
                    </div>
                    <div style={{ color: '#4b5568', fontSize: 10 }}>
                      Used in {op.usageCount} process{op.usageCount > 1 ? 'es' : ''},
                      could also apply to {op.notUsedIn.length} other{op.notUsedIn.length > 1 ? 's' : ''}
                    </div>
                  </div>
                ))
            )}

            {activeTab === 'heatmap' && (
              <div>
                <div style={{ color: '#4b5568', fontSize: 10, marginBottom: 12 }}>
                  Higher reuse rate = more tasks linked to existing catalogue entries
                </div>
                {R.processReuseScores.map(p => {
                  const color = p.reuseRate >= 70 ? '#22c55e'
                    : p.reuseRate >= 40 ? '#eab308' : '#ef4444'
                  return (
                    <div key={p.processId} style={{ marginBottom: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span style={{ color: '#9ca3af', fontSize: 11 }}>{p.processName}</span>
                        <span style={{ color, fontSize: 11, fontWeight: 700 }}>{p.reuseRate}%</span>
                      </div>
                      <div style={{ height: 6, background: '#1a1a30', borderRadius: 3 }}>
                        <div style={{ width: `${p.reuseRate}%`, height: '100%',
                          background: color, borderRadius: 3 }}/>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
