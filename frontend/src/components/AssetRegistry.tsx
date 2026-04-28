interface Props {
  subProcesses?: number
  reusableConnectors?: number
  reuseRate?: number
  duplicateConnectors?: number
  replicationMultiplierWeeks?: number
}

function BarBlocks({ pct, color = 'var(--accent-teal)' }: { pct: number; color?: string }) {
  const blocks = 8
  const filled = Math.round((pct / 100) * blocks)
  return (
    <div style={{ display: 'flex', gap: 2 }}>
      {Array.from({ length: blocks }).map((_, i) => (
        <div
          key={i}
          style={{
            width: 6, height: 10, borderRadius: 1,
            background: i < filled ? color : 'var(--border)',
          }}
        />
      ))}
    </div>
  )
}

export default function AssetRegistry({
  subProcesses = 10,
  reusableConnectors = 24,
  reuseRate = 67,
  duplicateConnectors = 0,
  replicationMultiplierWeeks = 88,
}: Props) {
  const items = [
    { icon: '⊞', label: 'Sub-Processes',           value: String(subProcesses),   pct: (subProcesses / 20) * 100,  color: 'var(--accent-blue)' },
    { icon: '⟳', label: 'Reusable Connectors',     value: String(reusableConnectors), pct: (reusableConnectors / 40) * 100, color: 'var(--accent-teal)' },
    { icon: '◎', label: 'Reuse Rate',               value: `${reuseRate}%`,        pct: reuseRate,                  color: 'var(--green)' },
    { icon: '⊕', label: 'Duplicate Connectors',    value: String(duplicateConnectors), pct: duplicateConnectors,    color: 'var(--red)' },
  ]

  return (
    <div className="section-card">
      <div className="section-label">Asset Registry</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        {items.map(item => (
          <div key={item.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-secondary)' }}>
              <span style={{ fontSize: 13, color: item.color }}>{item.icon}</span>
              {item.label}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', minWidth: 28, textAlign: 'right' }}>{item.value}</span>
              <BarBlocks pct={item.pct} color={item.color} />
            </div>
          </div>
        ))}
        <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 6, marginTop: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Replication Multiplier</span>
            <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--accent-orange)', background: 'rgba(249,115,22,0.12)', padding: '2px 8px', borderRadius: 4 }}>
              ◀ {replicationMultiplierWeeks} weeks
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
