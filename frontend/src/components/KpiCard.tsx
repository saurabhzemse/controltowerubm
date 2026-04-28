interface KpiCardProps {
  label: string
  value: string
  delta?: string
  deltaPos?: boolean
  sub?: string
  onClick?: () => void
}

export default function KpiCard({ label, value, delta, deltaPos, sub, onClick }: KpiCardProps) {
  return (
    <div
      className="kpi-card"
      onClick={onClick}
      title={onClick ? `View ${label} details` : undefined}
      style={onClick ? { cursor: 'pointer' } : undefined}
    >
      <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {label}
        {onClick && (
          <span style={{ fontSize: 9, color: 'var(--accent-teal)', opacity: 0.7, fontWeight: 700 }}>↗</span>
        )}
      </div>
      <div
        className="kpi-value"
        dangerouslySetInnerHTML={{ __html: value }}
      />
      {delta && (
        <div className={`kpi-delta ${deltaPos ? 'pos' : 'neg'}`}>
          <span>{deltaPos ? '▲' : '▼'}</span>
          {delta}
        </div>
      )}
      {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{sub}</div>}
    </div>
  )
}
