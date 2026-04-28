import {
  ComposedChart, Bar, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'

interface Props {
  benefitDeferral?: number
}

const data = [
  { month: 'Feb', baseline: 38, realised: 22 },
  { month: 'Mar', baseline: 42, realised: 28 },
  { month: 'Apr', baseline: 40, realised: 30 },
  { month: 'May', baseline: 45, realised: 35 },
  { month: 'Jun', baseline: 44, realised: 38 },
  { month: 'Jul', baseline: 48, realised: 42 },
  { month: 'Aug', baseline: 50, realised: 46 },
  { month: 'Sep', baseline: 52, realised: 50 },
]

export default function OperationalImpactPanel({ benefitDeferral = 695.5 }: Props) {
  return (
    <div className="section-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="section-label" style={{ margin: 0 }}>Operational Impact</div>
        <div style={{ display: 'flex', gap: 10 }}>
          <span style={{ fontSize: 10, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--chart-bar1)', display: 'inline-block' }} />Baseline
          </span>
          <span style={{ fontSize: 10, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--chart-bar2)', display: 'inline-block' }} />Realised
          </span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={130}>
        <ComposedChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ background: 'var(--bg-card2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11 }}
          />
          <Bar dataKey="baseline" fill="var(--chart-bar1)" opacity={0.7} radius={[2, 2, 0, 0]} />
          <Bar dataKey="realised"  fill="var(--chart-bar2)" opacity={0.8} radius={[2, 2, 0, 0]} />
          <Line type="monotone" dataKey="realised" stroke="var(--chart-line1)" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
      <div style={{ display: 'flex', gap: 16, marginTop: 8, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Benefit Deferral</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent-teal)' }}>{(benefitDeferral / 100).toFixed(1)}<span style={{ fontSize: 11 }}> FTE-wks</span></div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Deferral</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>5.2 <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>weeks</span></div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Replication Multiplier</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--green)' }}>3.8<span style={{ fontSize: 11 }}>x</span>
            <span style={{ fontSize: 10, color: 'var(--green)', marginLeft: 6 }}>+6.5%</span>
          </div>
        </div>
      </div>
    </div>
  )
}
