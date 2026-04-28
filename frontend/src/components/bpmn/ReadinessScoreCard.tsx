// ── Readiness Score Card ──────────────────────────────────────────────────────
import type { ReadinessScore, DimensionScore, Recommendation, RagStatus } from './processScorer'

const RAG_COLOR: Record<RagStatus, string> = {
  green: '#22c55e', amber: '#eab308', red: '#ef4444',
}
const RAG_BG: Record<RagStatus, string> = {
  green: 'rgba(34,197,94,0.08)', amber: 'rgba(234,179,8,0.08)', red: 'rgba(239,68,68,0.08)',
}
const PRI_COLOR = { high: '#ef4444', medium: '#eab308', low: '#22c55e' }

function Gauge({ score, rag }: { score: number; rag: RagStatus }) {
  const r = 36; const circ = 2 * Math.PI * r
  const fill = circ * (1 - score / 100)
  const color = RAG_COLOR[rag]
  return (
    <svg width="90" height="90" viewBox="0 0 90 90" style={{ flexShrink: 0 }}>
      <circle cx="45" cy="45" r={r} fill="none" stroke="#1e1e38" strokeWidth="8"/>
      <circle cx="45" cy="45" r={r} fill="none" stroke={color} strokeWidth="8"
        strokeDasharray={circ} strokeDashoffset={fill}
        strokeLinecap="round" transform="rotate(-90 45 45)"
        style={{ transition: 'stroke-dashoffset 0.8s ease' }}/>
      <text x="45" y="41" textAnchor="middle" fill={color} fontSize="18" fontWeight="900"
        fontFamily="Inter,sans-serif">{score}</text>
      <text x="45" y="56" textAnchor="middle" fill="#4b5568" fontSize="9"
        fontFamily="Inter,sans-serif">/ 100</text>
    </svg>
  )
}

function DimensionBar({ d }: { d: DimensionScore }) {
  const color = RAG_COLOR[d.rag]
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
        <span style={{ color: '#9ca3af', fontSize: 11, fontFamily: 'Inter,sans-serif' }}>{d.label}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color, fontSize: 11, fontWeight: 700, fontFamily: 'Inter,sans-serif' }}>{d.value}</span>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }}/>
        </div>
      </div>
      <div style={{ height: 5, background: '#1a1a30', borderRadius: 3 }}>
        <div style={{ width: `${d.score}%`, height: '100%', background: color,
          borderRadius: 3, transition: 'width 0.6s ease' }}/>
      </div>
      <div style={{ color: '#2a2a48', fontSize: 9, marginTop: 2, fontFamily: 'Inter,sans-serif' }}>
        {d.description}
      </div>
    </div>
  )
}

function RecCard({ r }: { r: Recommendation }) {
  const color = PRI_COLOR[r.priority]
  return (
    <div style={{ background: `${color}08`, border: `1px solid ${color}25`,
      borderRadius: 7, padding: '10px 12px', marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: 14 }}>{r.icon}</span>
        <span style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 700,
          fontFamily: 'Inter,sans-serif' }}>{r.title}</span>
        <span style={{ marginLeft: 'auto', fontSize: 9, fontWeight: 700,
          color, background: `${color}18`, padding: '1px 7px', borderRadius: 8,
          border: `1px solid ${color}30`, fontFamily: 'Inter,sans-serif',
          textTransform: 'uppercase' as const }}>{r.priority}</span>
      </div>
      <p style={{ margin: 0, color: '#6b7280', fontSize: 11, fontFamily: 'Inter,sans-serif', lineHeight: 1.5 }}>
        {r.detail}
      </p>
    </div>
  )
}

export default function ReadinessScoreCard({ score }: { score: ReadinessScore }) {
  return (
    <div style={{ padding: '14px 16px', fontFamily: 'Inter,sans-serif' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18,
        background: RAG_BG[score.rag], border: `1px solid ${RAG_COLOR[score.rag]}28`,
        borderRadius: 10, padding: '12px 16px' }}>
        <Gauge score={score.overall} rag={score.rag} />
        <div>
          <div style={{ color: RAG_COLOR[score.rag], fontSize: 11, fontWeight: 800,
            textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>
            {score.rag === 'green' ? 'Ready for Industrialisation'
              : score.rag === 'amber' ? 'Conditionally Ready'
              : 'Not Yet Ready — Significant Gaps'}
          </div>
          <div style={{ color: '#e2e8f0', fontSize: 20, fontWeight: 900, marginBottom: 4 }}>
            {score.overall}/100 Readiness Score
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            {[
              [`${score.alreadyAutomated}`, 'already automated', '#00d4aa'],
              [`${score.manualTasks}`, 'manual tasks', '#eab308'],
            ].map(([v, l, c]) => (
              <span key={l} style={{ fontSize: 11, color: c as string }}>
                <strong>{v}</strong> <span style={{ color: '#4b5568' }}>{l}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Dimensions */}
        <div>
          <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700,
            textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
            Dimension Breakdown
          </div>
          {score.dimensions.map(d => <DimensionBar key={d.label} d={d} />)}
        </div>
        {/* Recommendations */}
        <div>
          <div style={{ color: '#4b5568', fontSize: 10, fontWeight: 700,
            textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
            Recommendations ({score.recommendations.length})
          </div>
          {score.recommendations.map(r => <RecCard key={r.title} r={r} />)}
        </div>
      </div>
    </div>
  )
}
