// BPMN Process Diagram — SVG renderer
// Camunda Zeebe–aligned visual notation
// Swimlanes · Task types · Automation status colours · MVP badges

import type { BpmnTask, JourneyProcess, Lane } from './processData'

// ── Constants ────────────────────────────────────────────────────────────────
const SVG_W = 1560
const SVG_H = 545
const LANE_LABEL_W = 36
const TASK_W = 132
const TASK_H = 52

// Lane boundaries (top y, bottom y)
const LANE_BOUNDS: Record<Lane, [number, number]> = {
  customer: [40,  165],
  ops:      [165, 290],
  joc:      [290, 415],
  backend:  [415, SVG_H],
}

const STATUS_STYLE: Record<string, { fill: string; stroke: string; textColor: string }> = {
  manual:         { fill: 'rgba(239,68,68,0.1)',  stroke: '#ef4444', textColor: '#fca5a5' },
  'semi-automated':{ fill:'rgba(234,179,8,0.1)', stroke: '#eab308', textColor: '#fde047' },
  automated:      { fill: 'rgba(0,212,170,0.1)',  stroke: '#00d4aa', textColor: '#5eead4' },
  system:         { fill: 'rgba(76,158,255,0.08)',stroke: '#4c9eff', textColor: '#93c5fd' },
}

const MVP_COLOR: Record<number, string> = { 1: '#00d4aa', 2: '#4c9eff', 3: '#9a6fff', 0: 'transparent' }

// ── Helper: get task edge point for a given direction ─────────────────────────
function edgePoint(
  task: BpmnTask,
  direction: 'right' | 'left' | 'top' | 'bottom'
): [number, number] {
  const w = task.w ?? TASK_W
  const h = task.h ?? TASK_H
  const r = 22  // event radius
  const isEvent = task.type === 'startEvent' || task.type === 'endEvent'
  const isGateway = task.type === 'exclusiveGateway' || task.type === 'parallelGateway'
  const hw = isEvent ? r : isGateway ? 24 : w / 2
  const hh = isEvent ? r : isGateway ? 24 : h / 2
  switch (direction) {
    case 'right':  return [task.cx + hw, task.cy]
    case 'left':   return [task.cx - hw, task.cy]
    case 'bottom': return [task.cx, task.cy + hh]
    case 'top':    return [task.cx, task.cy - hh]
  }
}

// ── Build SVG path string for a flow ─────────────────────────────────────────
function flowPath(from: BpmnTask, to: BpmnTask, flowId: string): { d: string; labelX: number; labelY: number; color: string } {
  const fromLaneIdx = ['customer','ops','joc','backend'].indexOf(from.lane)
  const toLaneIdx   = ['customer','ops','joc','backend'].indexOf(to.lane)
  const diff = toLaneIdx - fromLaneIdx

  let x1: number, y1: number, x2: number, y2: number
  let d: string
  let labelX: number, labelY: number

  // ── Same lane: right → left ───────────────────────────────────────────────
  if (diff === 0) {
    ;[x1, y1] = edgePoint(from, 'right')
    ;[x2, y2] = edgePoint(to, 'left')
    d = `M ${x1} ${y1} H ${x2}`
    labelX = (x1 + x2) / 2
    labelY = y1 - 8
  }

  // ── One lane apart downward (e.g. joc → backend) ─────────────────────────
  else if (diff === 1) {
    ;[x1, y1] = edgePoint(from, 'bottom')
    ;[x2, y2] = edgePoint(to, 'top')
    const midY = (y1 + y2) / 2
    d = `M ${x1} ${y1} C ${x1} ${midY} ${x2} ${midY} ${x2} ${y2}`
    labelX = x1 + 6
    labelY = midY
  }

  // ── One lane apart upward (e.g. joc → ops) ───────────────────────────────
  else if (diff === -1) {
    ;[x1, y1] = edgePoint(from, 'top')
    ;[x2, y2] = edgePoint(to, 'bottom')
    const midY = (y1 + y2) / 2
    d = `M ${x1} ${y1} C ${x1} ${midY} ${x2} ${midY} ${x2} ${y2}`
    labelX = x1 + 6
    labelY = midY
  }

  // ── Two lanes apart (e.g. customer → joc) ────────────────────────────────
  else if (diff >= 2) {
    ;[x1, y1] = edgePoint(from, 'bottom')
    ;[x2, y2] = edgePoint(to, 'left')
    const midX = (x1 + x2) / 2
    d = `M ${x1} ${y1} V ${y2} H ${x2}`
    labelX = midX
    labelY = y2 - 8
  }

  // ── Jump upward (e.g. backend → joc, ops → backend via right side) ────────
  else {
    ;[x1, y1] = edgePoint(from, 'right')
    ;[x2, y2] = edgePoint(to, 'right')
    const bulge = Math.max(x1, x2) + 40
    d = `M ${x1} ${y1} H ${bulge} V ${y2} H ${x2}`
    labelX = bulge + 6
    labelY = (y1 + y2) / 2
  }

  // Exception path coloring
  const color = flowId === 'f06' ? '#ef4444' : flowId === 'f10' ? '#00d4aa' : '#3a3a5c'
  return { d, labelX, labelY, color }
}

// ── Task icons (inline SVG paths) ─────────────────────────────────────────────
function TaskIcon({ type, cx, cy, color }: { type: BpmnTask['type']; cx: number; cy: number; color: string }) {
  const s = color
  switch (type) {
    case 'userTask':
      return (
        <g transform={`translate(${cx - 55},${cy - 23})`}>
          <circle cx={8} cy={8} r={4} fill="none" stroke={s} strokeWidth={1.5} />
          <path d={`M2,18 Q8,12 14,18`} fill="none" stroke={s} strokeWidth={1.5} />
        </g>
      )
    case 'serviceTask':
      return (
        <g transform={`translate(${cx - 55},${cy - 24})`}>
          <circle cx={8} cy={8} r={3.5} fill="none" stroke={s} strokeWidth={1.5} />
          <path d={`M8,1 V3 M8,13 V15 M1,8 H3 M13,8 H15 M3,3 L4.5,4.5 M11.5,11.5 L13,13 M13,3 L11.5,4.5 M4.5,11.5 L3,13`}
            stroke={s} strokeWidth={1.2} fill="none" />
        </g>
      )
    case 'subProcess':
      return (
        <g transform={`translate(${cx - 8},${cy + 17})`}>
          <rect x={0} y={0} width={16} height={10} rx={2} fill="none" stroke={s} strokeWidth={1.2} />
          <line x1={8} y1={2} x2={8} y2={8} stroke={s} strokeWidth={1.2} />
          <line x1={4} y1={5} x2={12} y2={5} stroke={s} strokeWidth={1.2} />
        </g>
      )
    default:
      return null
  }
}

// ── Render a single task ─────────────────────────────────────────────────────
function TaskNode({ task, onClick, selected }: { task: BpmnTask; onClick: (t: BpmnTask) => void; selected: boolean }) {
  const st = STATUS_STYLE[task.status]
  const w = task.w ?? TASK_W
  const h = task.h ?? TASK_H
  const mvpColor = MVP_COLOR[task.mvp]

  if (task.type === 'startEvent') {
    return (
      <g onClick={() => onClick(task)} style={{ cursor: 'pointer' }}>
        <circle cx={task.cx} cy={task.cy} r={22} fill="rgba(34,197,94,0.15)" stroke="#22c55e" strokeWidth={2} />
        <circle cx={task.cx} cy={task.cy} r={14} fill="rgba(34,197,94,0.25)" />
        <text x={task.cx} y={task.cy + 36} textAnchor="middle" fill="#6b7280" fontSize={9} fontFamily="Inter,sans-serif">
          {task.label.split(' ').slice(0, 3).join(' ')}
        </text>
        <text x={task.cx} y={task.cy + 46} textAnchor="middle" fill="#4b5563" fontSize={9} fontFamily="Inter,sans-serif">
          {task.sublabel}
        </text>
      </g>
    )
  }

  if (task.type === 'endEvent') {
    return (
      <g onClick={() => onClick(task)} style={{ cursor: 'pointer' }}>
        <circle cx={task.cx} cy={task.cy} r={22} fill="rgba(239,68,68,0.1)" stroke="#ef4444" strokeWidth={3} />
        <circle cx={task.cx} cy={task.cy} r={15} fill="rgba(239,68,68,0.2)" />
        <text x={task.cx} y={task.cy + 36} textAnchor="middle" fill="#9ca3af" fontSize={9} fontFamily="Inter,sans-serif">
          {task.label.split(' · ')[0]}
        </text>
        <text x={task.cx} y={task.cy + 46} textAnchor="middle" fill="#9ca3af" fontSize={9} fontFamily="Inter,sans-serif">
          {task.label.split(' · ')[1] ?? ''}
        </text>
      </g>
    )
  }

  if (task.type === 'exclusiveGateway' || task.type === 'parallelGateway') {
    const size = 22
    return (
      <g onClick={() => onClick(task)} style={{ cursor: 'pointer' }}>
        <polygon
          points={`${task.cx},${task.cy - size} ${task.cx + size},${task.cy} ${task.cx},${task.cy + size} ${task.cx - size},${task.cy}`}
          fill="#1a1a30" stroke="#3a3a5c" strokeWidth={1.5}
        />
        {task.type === 'exclusiveGateway' ? (
          <text x={task.cx} y={task.cy + 5} textAnchor="middle" fill="#6b7280" fontSize={14} fontWeight="bold" fontFamily="Inter,sans-serif">×</text>
        ) : (
          <text x={task.cx} y={task.cy + 5} textAnchor="middle" fill="#6b7280" fontSize={14} fontWeight="bold" fontFamily="Inter,sans-serif">+</text>
        )}
        <text x={task.cx} y={task.cy + size + 14} textAnchor="middle" fill="#6b7280" fontSize={9} fontFamily="Inter,sans-serif">
          {task.label}
        </text>
      </g>
    )
  }

  // Box tasks
  const isSubProcess = task.type === 'subProcess'
  const boxX = task.cx - w / 2
  const boxY = task.cy - h / 2

  const lines = task.label.split(' ').reduce<string[]>((acc, word) => {
    const last = acc[acc.length - 1]
    if (!last || (last + ' ' + word).length > 18) {
      acc.push(word)
    } else {
      acc[acc.length - 1] = last + ' ' + word
    }
    return acc
  }, [])

  return (
    <g onClick={() => onClick(task)} style={{ cursor: 'pointer' }}>
      {/* Outer glow when selected */}
      {selected && (
        <rect x={boxX - 3} y={boxY - 3} width={w + 6} height={h + 6} rx={7}
          fill="none" stroke="#f97316" strokeWidth={2} opacity={0.7} />
      )}
      {/* Main box */}
      <rect x={boxX} y={boxY} width={w} height={h} rx={5}
        fill={st.fill} stroke={st.stroke} strokeWidth={isSubProcess ? 2 : 1.5}
        strokeDasharray={isSubProcess ? '0' : undefined}
      />
      {/* SubProcess inner border */}
      {isSubProcess && (
        <rect x={boxX + 3} y={boxY + 3} width={w - 6} height={h - 6} rx={3}
          fill="none" stroke={st.stroke} strokeWidth={0.8} opacity={0.5} />
      )}
      {/* MVP badge — colour strip on top edge */}
      {task.mvp > 0 && (
        <rect x={boxX} y={boxY} width={w} height={4} rx={5} fill={mvpColor} opacity={0.85} />
      )}
      {/* Icon */}
      <TaskIcon type={task.type} cx={task.cx} cy={task.cy} color={st.textColor} />
      {/* Label text */}
      {lines.map((line, i) => (
        <text
          key={i}
          x={task.cx}
          y={task.cy - (lines.length - 1) * 7 + i * 13 + (task.subProcessRef ? -5 : 0)}
          textAnchor="middle"
          fill={st.textColor}
          fontSize={10}
          fontWeight={600}
          fontFamily="Inter,sans-serif"
        >
          {line}
        </text>
      ))}
      {/* Sub-label (system/connector) */}
      {task.sublabel && (
        <text x={task.cx} y={boxY + h - 6} textAnchor="middle" fill="#4b5568" fontSize={8.5} fontFamily="Inter,sans-serif">
          {task.sublabel}
        </text>
      )}
      {/* MVP badge text on right corner */}
      {task.mvp > 0 && (
        <text x={boxX + w - 4} y={boxY + 13} textAnchor="end" fill={mvpColor} fontSize={8} fontWeight={800} fontFamily="Inter,sans-serif">
          MVP{task.mvp}
        </text>
      )}
      {/* FTE save badge */}
      {task.fteSaveMin && (
        <g>
          <rect x={boxX + 3} y={boxY + h - 14} width={38} height={12} rx={3} fill="rgba(0,212,170,0.15)" />
          <text x={boxX + 22} y={boxY + h - 5} textAnchor="middle" fill="#00d4aa" fontSize={8} fontWeight={700} fontFamily="Inter,sans-serif">
            -{task.fteSaveMin}m/case
          </text>
        </g>
      )}
    </g>
  )
}

// ── Main diagram component ────────────────────────────────────────────────────
interface Props {
  process: JourneyProcess
  onTaskClick: (task: BpmnTask) => void
  selectedTaskId?: string
  activeMvp?: number
}

export default function BpmnDiagram({ process, onTaskClick, selectedTaskId, activeMvp }: Props) {
  const taskMap: Record<string, BpmnTask> = {}
  process.tasks.forEach(t => { taskMap[t.id] = t })

  const visibleTasks = activeMvp
    ? process.tasks.filter(t => t.mvp === 0 || t.mvp <= activeMvp)
    : process.tasks

  const visibleIds = new Set(visibleTasks.map(t => t.id))
  const visibleFlows = process.flows.filter(f => visibleIds.has(f.from) && visibleIds.has(f.to))

  return (
    <div style={{ overflowX: 'auto', overflowY: 'hidden', background: '#090912', borderRadius: 6, border: '1px solid #252545' }}>
      <svg
        width={SVG_W}
        height={SVG_H}
        style={{ display: 'block', minWidth: SVG_W }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Arrowhead marker */}
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#3a3a5c" />
          </marker>
          <marker id="arrow-red" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#ef4444" />
          </marker>
          <marker id="arrow-green" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#00d4aa" />
          </marker>
        </defs>

        {/* ── Pool background ── */}
        <rect x={0} y={0} width={SVG_W} height={SVG_H} fill="#090912" rx={6} />

        {/* ── Pool header ── */}
        <rect x={0} y={0} width={LANE_LABEL_W} height={SVG_H} fill="#0c0c1a" />
        <text
          x={LANE_LABEL_W / 2} y={SVG_H / 2}
          textAnchor="middle" dominantBaseline="middle"
          fill="#454a62" fontSize={11} fontWeight={700}
          fontFamily="Inter,sans-serif"
          transform={`rotate(-90, ${LANE_LABEL_W / 2}, ${SVG_H / 2})`}
        >
          {process.journeyName.toUpperCase()}
        </text>

        {/* ── Swimlanes ── */}
        {(['customer','ops','joc','backend'] as Lane[]).map((lane, idx) => {
          const [y0, y1] = LANE_BOUNDS[lane]
          const labels: Record<Lane,string> = {
            customer: 'Customer / Channel',
            ops:      'Ops Team',
            joc:      'JOC Platform — Zeebe',
            backend:  'Backend & APIs',
          }
          return (
            <g key={lane}>
              <rect
                x={LANE_LABEL_W} y={y0}
                width={SVG_W - LANE_LABEL_W} height={y1 - y0}
                fill={idx % 2 === 0 ? '#0a0a18' : '#0c0c1e'}
                stroke="#1c1c36" strokeWidth={1}
              />
              <text
                x={LANE_LABEL_W + 8} y={(y0 + y1) / 2}
                dominantBaseline="middle"
                fill="#2a2a48" fontSize={10} fontWeight={700}
                fontFamily="Inter,sans-serif"
              >
                {labels[lane]}
              </text>
              {/* Lane guide line */}
              <line x1={LANE_LABEL_W} y1={y1} x2={SVG_W} y2={y1} stroke="#1c1c36" strokeWidth={1} />
            </g>
          )
        })}

        {/* ── Sequence flows ── */}
        {visibleFlows.map(flow => {
          const fromTask = taskMap[flow.from]
          const toTask   = taskMap[flow.to]
          if (!fromTask || !toTask) return null
          const { d, labelX, labelY, color } = flowPath(fromTask, toTask, flow.id)
          const markerId = color === '#ef4444' ? 'url(#arrow-red)' : color === '#00d4aa' ? 'url(#arrow-green)' : 'url(#arrow)'
          return (
            <g key={flow.id}>
              <path
                d={d} fill="none"
                stroke={color} strokeWidth={1.5}
                markerEnd={markerId}
                strokeDasharray={flow.condition === 'exception' ? '4 2' : undefined}
              />
              {flow.label && (
                <text x={labelX} y={labelY} fill="#454a62" fontSize={8.5} fontFamily="Inter,sans-serif" textAnchor="middle">
                  {flow.label}
                </text>
              )}
            </g>
          )
        })}

        {/* ── Tasks ── */}
        {visibleTasks.map(task => (
          <TaskNode
            key={task.id}
            task={task}
            onClick={onTaskClick}
            selected={task.id === selectedTaskId}
          />
        ))}
      </svg>
    </div>
  )
}
