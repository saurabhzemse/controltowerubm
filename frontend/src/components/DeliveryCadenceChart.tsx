import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from 'recharts'

const data = [
  { month: 'Jan', running: 3,  planned: 4  },
  { month: 'Feb', running: 5,  planned: 5  },
  { month: 'Mar', running: 6,  planned: 7  },
  { month: 'Apr', running: 4,  planned: 5  },
  { month: 'May', running: 8,  planned: 7  },
  { month: 'Jun', running: 7,  planned: 8  },
  { month: 'Jul', running: 9,  planned: 9  },
  { month: 'Aug', running: 10, planned: 10 },
]

export default function DeliveryCadenceChart() {
  return (
    <div className="section-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="section-label" style={{ margin: 0 }}>Delivery Cadence</div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text-secondary)' }}>
            <span style={{ width: 10, height: 3, background: 'var(--chart-line1)', display: 'inline-block', borderRadius: 2 }} />
            Running
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text-secondary)' }}>
            <span style={{ width: 10, height: 3, background: 'var(--chart-bar2)', display: 'inline-block', borderRadius: 2 }} />
            Planned
          </span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={140}>
        <ComposedChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ background: 'var(--bg-card2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11 }}
            labelStyle={{ color: 'var(--text-secondary)' }}
          />
          <Bar dataKey="planned" fill="var(--chart-bar2)" opacity={0.7} radius={[2, 2, 0, 0]} />
          <Bar dataKey="running" fill="var(--chart-bar1)" opacity={0.8} radius={[2, 2, 0, 0]} />
          <Line type="monotone" dataKey="running" stroke="var(--chart-line1)" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
      <div style={{ display: 'flex', gap: 16, marginTop: 6 }}>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Avg First Build: <strong style={{ color: 'var(--text-primary)' }}>8 weeks</strong></span>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Avg Replication: <strong style={{ color: 'var(--accent-teal)' }}>3.2 weeks</strong></span>
      </div>
    </div>
  )
}
