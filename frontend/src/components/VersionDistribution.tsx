const tableData = [
  { market: 'SG', base: 'UK', replicated: 'UK', variance: 'UV' },
  { market: 'HK', base: '10', replicated: '10', variance: '5.0' },
  { market: 'MY', base: '—',  replicated: 'YT', variance: '-7' },
]

const journeys = ['J001', 'J002', 'J003', 'J004']

interface Props { selectedJourney?: string }

export default function VersionDistribution({ selectedJourney = 'J001' }: Props) {
  return (
    <div className="section-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="section-label" style={{ margin: 0 }}>Version Distribution</div>
        <select defaultValue={selectedJourney} style={{ fontSize: 10, padding: '3px 6px' }}>
          {journeys.map(j => <option key={j}>{j}</option>)}
        </select>
      </div>
      <table>
        <thead>
          <tr>
            <th>Market</th>
            <th style={{ textAlign: 'center' }}>Base</th>
            <th style={{ textAlign: 'center' }}>Replicated</th>
            <th style={{ textAlign: 'center' }}>Variance</th>
          </tr>
        </thead>
        <tbody>
          {tableData.map(r => (
            <tr key={r.market}>
              <td style={{ fontWeight: 600 }}>{r.market}</td>
              <td style={{ textAlign: 'center', color: 'var(--text-primary)', fontWeight: 600 }}>{r.base}</td>
              <td style={{ textAlign: 'center', color: 'var(--accent-teal)', fontWeight: 600 }}>{r.replicated}</td>
              <td style={{ textAlign: 'center' }}>
                <span style={{ color: r.variance.startsWith('-') ? 'var(--red)' : 'var(--green)', fontWeight: 700, fontSize: 11 }}>
                  {r.variance}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
