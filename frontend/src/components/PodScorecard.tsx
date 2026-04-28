interface Pod {
  name: string
  reuse?: string
  automation?: string
  compliance?: string
  score1?: string
  score2?: string
  composite?: string
}

function scoreColor(s: string) {
  const num = parseFloat(s)
  if (num >= 9) return 'hi'
  if (num >= 7) return 'mid'
  return 'lo'
}

interface Props {
  variant?: 'detail' | 'score'
  pods?: Pod[]
}

const defaultDetailPods: Pod[] = [
  { name: 'Addr-Pod', reuse: '9/10', automation: '2/10', compliance: '10/10' },
  { name: 'Name-Pod', reuse: '8/10', automation: '8/10', compliance: '8/10' },
]

const defaultScorePods: Pod[] = [
  { name: 'Addr-Pod', score1: '6/10', score2: '6/10', composite: '8.5' },
  { name: 'Name-Pod', score1: '6/10', score2: '8/10', composite: '7.5' },
]

export default function PodScorecard({ variant = 'detail', pods }: Props) {
  const isDetail = variant === 'detail'
  const rows = pods ?? (isDetail ? defaultDetailPods : defaultScorePods)

  return (
    <div className="section-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="section-label" style={{ margin: 0 }}>Pod Scorecard</div>
        {!isDetail && <span style={{ fontSize: 10, color: 'var(--accent-orange)' }}>Cohespe</span>}
      </div>
      <table>
        <thead>
          <tr>
            <th>Pod</th>
            {isDetail ? (
              <>
                <th style={{ textAlign: 'center' }}>Reuse</th>
                <th style={{ textAlign: 'center' }}>Automation</th>
                <th style={{ textAlign: 'center' }}>Compliance</th>
              </>
            ) : (
              <>
                <th style={{ textAlign: 'center' }}>Score</th>
                <th style={{ textAlign: 'center' }}>Score</th>
                <th style={{ textAlign: 'center' }}>12%</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(pod => (
            <tr key={pod.name}>
              <td style={{ fontWeight: 600 }}>{pod.name}</td>
              {isDetail ? (
                <>
                  <td style={{ textAlign: 'center' }}>
                    <span className={`score-chip ${scoreColor(pod.reuse?.split('/')[0] || '0')}`}>{pod.reuse}</span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span className={`score-chip ${scoreColor(pod.automation?.split('/')[0] || '0')}`}>{pod.automation}</span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span className={`score-chip ${scoreColor(pod.compliance?.split('/')[0] || '0')}`}>{pod.compliance}</span>
                  </td>
                </>
              ) : (
                <>
                  <td style={{ textAlign: 'center' }}>
                    <span className={`score-chip ${scoreColor(pod.score1?.split('/')[0] || '0')}`}>{pod.score1}</span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span className={`score-chip ${scoreColor(pod.score2?.split('/')[0] || '0')}`}>{pod.score2}</span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span style={{ fontWeight: 800, fontSize: 13, color: pod.composite && parseFloat(pod.composite) >= 8 ? 'var(--green)' : 'var(--accent-yellow)' }}>
                      {pod.composite}
                    </span>
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
