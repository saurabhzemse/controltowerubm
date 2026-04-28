interface Props {
  variationIndex?: number
}

const tableData = [
  { type: 'Type',       col0: '0+', col1: 1,  col3: 3  },
  { type: 'Regulatory', col0: '-0', col1: 2,  col3: null, status: 'Removed'  },
  { type: 'Platform',   col0: '1',  col1: 4,  col3: null, status: 'Approved' },
  { type: 'Preference', col0: '9',  col1: 3,  col3: null, status: 'Automated'},
]

const markets = [
  { code: 'SG', reuse: 84, flag: '🇸🇬' },
  { code: 'HK', reuse: 72, flag: '🇭🇰' },
  { code: 'MY', reuse: 68, flag: '🇲🇾' },
]

export default function VariationTracker({ variationIndex = 0.3 }: Props) {
  return (
    <div className="section-card">
      <div className="section-label">Variation Tracker</div>
      <div className="grid-2" style={{ gap: 10 }}>
        {/* Left: table + summary */}
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
              Global Engine Reuse: <strong style={{ color: 'var(--accent-teal)' }}>84%</strong>
            </span>
            <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
              Sub-Process Reuse: <strong style={{ color: 'var(--text-primary)' }}>≡ 7</strong>
            </span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Preference</th>
                <th style={{ textAlign: 'center' }}>0+</th>
                <th style={{ textAlign: 'center' }}>1</th>
                <th style={{ textAlign: 'center' }}>3</th>
              </tr>
            </thead>
            <tbody>
              {tableData.map(r => (
                <tr key={r.type}>
                  <td>{r.type}</td>
                  <td style={{ textAlign: 'center' }}>{r.col0}</td>
                  <td style={{ textAlign: 'center' }}>
                    <span style={{ color: 'var(--accent-teal)', fontWeight: 700 }}>{r.col1}</span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    {r.col3 !== null && r.col3 !== undefined ? r.col3 : (
                      r.status && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10 }}>
                          <span className={`dot dot-${r.status === 'Removed' ? 'red' : r.status === 'Approved' ? 'orange' : 'green'}`} />
                          <span style={{ color: 'var(--text-secondary)' }}>{r.status}</span>
                        </span>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 8, fontSize: 10, color: 'var(--text-muted)' }}>
            Variation Index ●{' '}
            <span style={{ color: 'var(--accent-yellow)' }}>10.0%</span> Actual Weeks / Base 83.40 Weeks
          </div>
        </div>

        {/* Right: variation index + markets */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Variation Index</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
              {variationIndex.toFixed(1)}<span style={{ fontSize: 14, fontWeight: 600 }}>x</span>
            </div>
            <div style={{ fontSize: 9, color: 'var(--text-secondary)', marginTop: 4 }}>Constructive</div>
          </div>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>Markets</div>
            {markets.map(m => (
              <div key={m.code} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                <span style={{ fontSize: 14 }}>{m.flag}</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)', width: 24 }}>{m.code}</span>
                <div style={{ flex: 1 }}>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${m.reuse}%`, background: 'var(--accent-teal)' }} />
                  </div>
                </div>
                <span style={{ fontSize: 10, color: 'var(--text-secondary)', width: 28, textAlign: 'right' }}>{m.reuse}%</span>
              </div>
            ))}
          </div>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 6, padding: '6px 10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-blue)' }}>JM-CM-ADDR</span>
              <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-teal)' }}>v1.3</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
              <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>🇬🇧 UK: 112</span>
              <span className="tag tag-orange" style={{ fontSize: 9 }}>Repository markets</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
