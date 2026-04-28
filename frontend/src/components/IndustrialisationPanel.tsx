import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'

interface Props {
  globalisationPct?: number
  subProcessReusePct?: number
}

export default function IndustrialisationPanel({ globalisationPct = 84, subProcessReusePct = 71 }: Props) {
  const donutData = [
    { name: 'Global Roster', value: globalisationPct },
    { name: 'Remaining',     value: 100 - globalisationPct },
  ]

  const items = [
    { label: 'Fork Count',            status: 'on' },
    { label: 'Connector Duplication', status: 'on' },
  ]

  return (
    <div className="section-card">
      <div className="section-label">Industrialisation</div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        {/* Left metrics */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Globalisation</div>
            <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--accent-teal)', lineHeight: 1 }}>{globalisationPct}<span style={{ fontSize: 16 }}>%</span></div>
          </div>
          <div>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Sub-Process Reuse</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>{subProcessReusePct}<span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>%</span></div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 4 }}>
            {items.map(i => (
              <div key={i.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10 }}>
                <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span className={`dot dot-${i.status === 'on' ? 'green' : 'red'}`} />
                  {i.label}
                </span>
                <span className={i.status === 'on' ? 'on-target' : 'off-target'}>On-Target</span>
              </div>
            ))}
          </div>
        </div>

        {/* Donut */}
        <div className="donut-wrap" style={{ width: 100, height: 100 }}>
          <ResponsiveContainer width={100} height={100}>
            <PieChart>
              <Pie
                data={donutData}
                cx="50%" cy="50%"
                innerRadius={30} outerRadius={44}
                startAngle={90} endAngle={-270}
                dataKey="value"
                strokeWidth={0}
              >
                <Cell fill="var(--accent-teal)" />
                <Cell fill="var(--border)" />
              </Pie>
              <Tooltip
                contentStyle={{ background: 'var(--bg-card2)', border: '1px solid var(--border)', fontSize: 11, borderRadius: 5 }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="donut-label">
            <div className="donut-pct">{globalisationPct}%</div>
            <div className="donut-sub">Global</div>
          </div>
        </div>
      </div>
    </div>
  )
}
