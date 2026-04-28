import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from 'recharts'

interface Props {
  automationPct?: number
  exceptionRate?: number
}

const data = [
  { month: 'Jan', automation: 58, stp: 62, exception: 6  },
  { month: 'Feb', automation: 61, stp: 65, exception: 7  },
  { month: 'Mar', automation: 65, stp: 68, exception: 7  },
  { month: 'Apr', automation: 68, stp: 70, exception: 8  },
  { month: 'May', automation: 70, stp: 72, exception: 8  },
  { month: 'Jun', automation: 72, stp: 75, exception: 8  },
  { month: 'Jul', automation: 74, stp: 77, exception: 7  },
  { month: 'Aug', automation: 76, stp: 78, exception: 7  },
]

export default function AutomationMaturityPanel({ automationPct = 79.8, exceptionRate = 8 }: Props) {
  return (
    <div className="section-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="section-label" style={{ margin: 0 }}>Automation Maturity</div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Exception Rate</span>
          <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--accent-orange)' }}>{exceptionRate}%</span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 16, marginBottom: 8 }}>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Automation Coverage</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--accent-teal)', lineHeight: 1 }}>{automationPct.toFixed(1)}<span style={{ fontSize: 14 }}>%</span></div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase' }}>STP</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--chart-line3)', lineHeight: 1 }}>77.2<span style={{ fontSize: 14 }}>%</span></div>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={120}>
        <LineChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} domain={[50, 90]} />
          <Tooltip
            contentStyle={{ background: 'var(--bg-card2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11 }}
          />
          <Line type="monotone" dataKey="automation" stroke="var(--chart-line1)" strokeWidth={2} dot={false} name="Automation %" />
          <Line type="monotone" dataKey="stp"        stroke="var(--chart-line3)" strokeWidth={2} dot={false} name="STP %" />
          <Line type="monotone" dataKey="exception"  stroke="var(--chart-line2)" strokeWidth={1.5} dot={false} name="Exception %" strokeDasharray="4 2" />
        </LineChart>
      </ResponsiveContainer>
      <div style={{ display: 'flex', gap: 14, marginTop: 6 }}>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Avg First Build: <strong style={{ color: 'var(--text-primary)' }}>9 weeks</strong></span>
        <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Avg Replication: <strong style={{ color: 'var(--accent-teal)' }}>3.8 weeks</strong></span>
      </div>
    </div>
  )
}
