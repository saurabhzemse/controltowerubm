// SubProcessModal.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Double-click any shared component row in Process Data → Shared Components
// to open this modal and see the sub-process BPMN swimlane + metadata.

import { useEffect, useRef } from 'react'
import { SP_CATALOGUE } from './spCatalogueData'
import type { SpNode, SpFlow } from './spCatalogueData'

// ── SVG constants ─────────────────────────────────────────────────────────────
const SVG_W = 720
const LANE_H = 85
const LANE_OFFSET_Y = 32          // top header band
const LANES = ['caller', 'sp', 'external'] as const
type LaneKey = typeof LANES[number]

const LANE_COLORS: Record<LaneKey, { bg: string; border: string; label: string }> = {
  caller:   { bg: 'rgba(76,158,255,0.05)',   border: 'rgba(76,158,255,0.15)',   label: '#4c9eff' },
  sp:       { bg: 'rgba(154,111,255,0.05)',  border: 'rgba(154,111,255,0.15)',  label: '#9a6fff' },
  external: { bg: 'rgba(0,212,170,0.04)',    border: 'rgba(0,212,170,0.12)',    label: '#00d4aa' },
}

const NODE_COLORS: Record<string, { fill: string; stroke: string; text: string }> = {
  start:   { fill: 'rgba(34,197,94,0.20)',  stroke: '#22c55e', text: '#22c55e' },
  end:     { fill: 'rgba(239,68,68,0.20)',   stroke: '#ef4444', text: '#ef4444' },
  task:    { fill: 'rgba(15,15,35,0.95)',    stroke: '#2a2a48', text: '#c4cad6' },
  gateway: { fill: 'rgba(234,179,8,0.15)',   stroke: '#eab308', text: '#eab308' },
}

// ── Geometry helpers ──────────────────────────────────────────────────────────
const SVG_H = LANE_OFFSET_Y + LANES.length * LANE_H

function laneY(_lane: LaneKey, index: number): number {
  return LANE_OFFSET_Y + index * LANE_H
}



// ── Flow path: elbow routing that avoids lane collisions ──────────────────────
function buildPath(fromNode: SpNode, toNode: SpNode): string {
  const x1 = nodeExitX(fromNode)
  const y1 = fromNode.y
  const x2 = nodeEntryX(toNode)
  const y2 = toNode.y

  if (y1 === y2) {
    // Same lane: straight line
    return `M ${x1} ${y1} L ${x2} ${y2}`
  }
  // Different lane: route via midpoint with elbow
  const mx = (x1 + x2) / 2
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
}

function nodeExitX(n: SpNode): number {
  if (n.type === 'start') return n.x + 14
  if (n.type === 'end')   return n.x + 14
  if (n.type === 'gateway') return n.x + 16
  return n.x + 55   // right edge of task rect (half-width ≈ 55)
}

function nodeEntryX(n: SpNode): number {
  if (n.type === 'start') return n.x - 14
  if (n.type === 'end')   return n.x - 14
  if (n.type === 'gateway') return n.x - 16
  return n.x - 55
}

// ── SVG node renderers ────────────────────────────────────────────────────────
function renderNode(node: SpNode) {
  const c = NODE_COLORS[node.type]

  if (node.type === 'start') {
    return (
      <g key={node.id}>
        <circle cx={node.x} cy={node.y} r={14}
          fill={c.fill} stroke={c.stroke} strokeWidth={2} />
        <circle cx={node.x} cy={node.y} r={8} fill={c.stroke} />
      </g>
    )
  }

  if (node.type === 'end') {
    return (
      <g key={node.id}>
        <circle cx={node.x} cy={node.y} r={14}
          fill={c.fill} stroke={c.stroke} strokeWidth={3} />
        <circle cx={node.x} cy={node.y} r={6} fill={c.stroke} />
      </g>
    )
  }

  if (node.type === 'gateway') {
    const s = 15
    const pts = `${node.x},${node.y - s} ${node.x + s},${node.y} ${node.x},${node.y + s} ${node.x - s},${node.y}`
    return (
      <g key={node.id}>
        <polygon points={pts} fill={c.fill} stroke={c.stroke} strokeWidth={1.5} />
        <text x={node.x} y={node.y + 28} textAnchor="middle"
          style={{ fontSize: 8, fill: c.text, fontFamily: 'Inter,sans-serif' }}>
          {node.label}
        </text>
      </g>
    )
  }

  // task
  const W = 110, H = 40, rx = 5
  return (
    <g key={node.id}>
      <rect x={node.x - W / 2} y={node.y - H / 2} width={W} height={H}
        rx={rx} ry={rx} fill={c.fill} stroke={c.stroke} strokeWidth={1} />
      {/* Wrap text */}
      <text x={node.x} y={node.y - (node.sublabel ? 7 : 0)}
        textAnchor="middle"
        style={{ fontSize: 9, fontWeight: 700, fill: c.text, fontFamily: 'Inter,sans-serif' }}>
        {node.label.length > 16 ? node.label.substring(0, 15) + '…' : node.label}
      </text>
      {node.sublabel && (
        <text x={node.x} y={node.y + 8} textAnchor="middle"
          style={{ fontSize: 7.5, fill: '#4b5568', fontFamily: 'Inter,sans-serif' }}>
          {node.sublabel.length > 18 ? node.sublabel.substring(0, 17) + '…' : node.sublabel}
        </text>
      )}
    </g>
  )
}

// ── SVG flow renderers ────────────────────────────────────────────────────────
function renderFlow(flow: SpFlow, nodes: SpNode[], idx: number) {
  const from = nodes.find(n => n.id === flow.from)
  const to   = nodes.find(n => n.id === flow.to)
  if (!from || !to) return null

  const path = buildPath(from, to)
  const strokeColor = flow.exception ? '#4b5568' : '#2a3060'
  const strokeDash  = flow.exception ? '5,3' : undefined

  // Mid-point of path for label
  const lx = (nodeExitX(from) + nodeEntryX(to)) / 2
  const ly = (from.y + to.y) / 2 - 6

  return (
    <g key={`flow-${idx}`}>
      <defs>
        <marker id={`arrow-${idx}`} markerWidth="6" markerHeight="6"
          refX="5" refY="3" orient="auto">
          <path d="M0,0 L0,6 L6,3 z" fill={strokeColor} />
        </marker>
      </defs>
      <path d={path} fill="none" stroke={strokeColor} strokeWidth={1.5}
        strokeDasharray={strokeDash}
        markerEnd={`url(#arrow-${idx})`} />
      {flow.label && (
        <text x={lx} y={ly} textAnchor="middle"
          style={{ fontSize: 8, fill: '#4b5568', fontFamily: 'Inter,sans-serif' }}>
          {flow.label}
        </text>
      )}
    </g>
  )
}

// ── Swimlane SVG ──────────────────────────────────────────────────────────────
function SwimlaneDiagram({ nodes, flows, laneLabels }:
  { nodes: SpNode[]; flows: SpFlow[]; laneLabels: Record<LaneKey, string> }) {

  return (
    <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} width="100%" height={SVG_H}
      style={{ display: 'block', overflow: 'visible' }}>

      {/* Lane backgrounds */}
      {LANES.map((lane, i) => {
        const y = laneY(lane, i)
        const c = LANE_COLORS[lane]
        return (
          <g key={lane}>
            <rect x={0} y={y} width={SVG_W} height={LANE_H}
              fill={c.bg} stroke={c.border} strokeWidth={0.5} />
            {/* Lane label */}
            <text x={8} y={y + LANE_H / 2 + 4} textAnchor="start"
              style={{ fontSize: 8.5, fontWeight: 700, fill: c.label,
                fontFamily: 'Inter,sans-serif',
                writingMode: 'horizontal-tb' }}>
              {laneLabels[lane]}
            </text>
            {/* Separator line at top */}
            <line x1={0} y1={y} x2={SVG_W} y2={y}
              stroke={c.border} strokeWidth={0.5} />
          </g>
        )
      })}

      {/* Column header */}
      <rect x={0} y={0} width={SVG_W} height={LANE_OFFSET_Y}
        fill="#06060f" />
      <text x={SVG_W / 2} y={20} textAnchor="middle"
        style={{ fontSize: 10, fontWeight: 700, fill: '#4b5568', fontFamily: 'Inter,sans-serif' }}>
        Internal Process Flow
      </text>

      {/* Flows (behind nodes) */}
      {flows.map((fl, i) => renderFlow(fl, nodes, i))}

      {/* Nodes */}
      {nodes.map(n => renderNode(n))}
    </svg>
  )
}

// ── Main modal component ──────────────────────────────────────────────────────
interface Props {
  spId:    string
  /** From shared-components API — live usage stats */
  usage?: {
    process_count:  number
    element_count:  number
    process_names:  string[]
    actions:        string[]
    avg_confidence?: number | string
  }
  onClose: () => void
}

const CATEGORY_COLOR: Record<string, string> = {
  Compliance:  '#ef4444',
  'Data Quality': '#4c9eff',
  Data:        '#4c9eff',
  Communication: '#f97316',
  Governance:  '#9a6fff',
  Document:    '#00d4aa',
  Ops:         '#eab308',
}

const ACTION_COLOR: Record<string, string> = {
  already_auto: '#00d4aa', automate: '#4c9eff', call_activity: '#9a6fff', keep_manual: '#6b7280',
}
const ACTION_LABEL: Record<string, string> = {
  already_auto: 'Already Automated', automate: '→ Automate', call_activity: '→ Call Activity', keep_manual: 'Keep Manual',
}

export default function SubProcessModal({ spId, usage, onClose }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const sp = SP_CATALOGUE[spId]

  // Close on overlay click
  function handleOverlay(e: React.MouseEvent) {
    if (e.target === overlayRef.current) onClose()
  }
  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!sp) {
    return (
      <div ref={overlayRef} onClick={handleOverlay}
        style={overlay}>
        <div style={panel}>
          <div style={{ color: '#9ca3af', padding: 30, textAlign: 'center' }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🔍</div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>{spId}</div>
            <div style={{ fontSize: 11, marginTop: 6, color: '#4b5568' }}>
              No visual definition for this sub-process yet.
            </div>
          </div>
          <button onClick={onClose} style={closeBtn}>✕</button>
        </div>
      </div>
    )
  }

  const catColor = CATEGORY_COLOR[sp.category] ?? '#4b5568'
  const conf = usage?.avg_confidence !== undefined ? Number(usage.avg_confidence).toFixed(0) : null

  return (
    <div ref={overlayRef} onClick={handleOverlay} style={overlay}>
      <div style={panel}>

        {/* ── Header ── */}
        <div style={{ padding: '16px 18px 12px', borderBottom: '1px solid #1a1a30',
          display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: catColor,
                background: `${catColor}18`, padding: '2px 8px', borderRadius: 4,
                border: `1px solid ${catColor}30` }}>
                {sp.category}
              </span>
              <code style={{ fontSize: 11, fontWeight: 900, color: '#e2e8f0',
                background: 'rgba(255,255,255,0.05)', padding: '2px 8px', borderRadius: 4 }}>
                {sp.id}
              </code>
            </div>
            <div style={{ color: '#e2e8f0', fontSize: 16, fontWeight: 800, lineHeight: 1.2 }}>
              {sp.name}
            </div>
            <div style={{ color: '#6b7280', fontSize: 11, marginTop: 6, lineHeight: 1.6 }}>
              {sp.description}
            </div>
          </div>

          {/* Live usage stats */}
          {usage && (
            <div style={{ display: 'flex', gap: 7, flexShrink: 0, alignItems: 'flex-start' }}>
              {[
                { label: 'Used by', value: `${usage.process_count} processes`, color: '#4c9eff' },
                { label: 'Elements', value: usage.element_count,              color: '#9a6fff' },
                ...(conf ? [{ label: 'Avg confidence', value: `${conf}%`,     color: '#22c55e' }] : []),
              ].map(s => (
                <div key={s.label}
                  style={{ background: '#0c0c1e', border: `1px solid ${s.color}20`,
                    borderRadius: 6, padding: '6px 10px', textAlign: 'center', minWidth: 60 }}>
                  <div style={{ color: s.color, fontSize: 15, fontWeight: 900, lineHeight: 1 }}>
                    {s.value}
                  </div>
                  <div style={{ color: '#2a2a48', fontSize: 8, marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>
          )}

          <button onClick={onClose} style={closeBtn} aria-label="Close">✕</button>
        </div>

        {/* ── Swimlane diagram ── */}
        <div style={{ padding: '12px 18px 0', borderBottom: '1px solid #1a1a30' }}>
          <SwimlaneDiagram
            nodes={sp.nodes}
            flows={sp.flows}
            laneLabels={sp.lanes}
          />
        </div>

        {/* ── Metadata strip ── */}
        <div style={{ padding: '12px 18px', display: 'flex', gap: 18, flexWrap: 'wrap',
          borderBottom: '1px solid #1a1a30' }}>
          <MetaBlock label="Technology" value={sp.technology} />
          <MetaBlock label="Connector"  value={sp.connector ?? 'None — internal only'} />
          <MetaBlock label="SLA"        value={sp.sla} color="#22c55e" />
        </div>

        {/* ── I/O + usage ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 0,
          borderBottom: '1px solid #1a1a30' }}>
          <IOBlock title="Inputs" items={sp.inputs} color="#4c9eff" />
          <IOBlock title="Outputs" items={sp.outputs} color="#22c55e"
            style={{ borderLeft: '1px solid #1a1a30', borderRight: '1px solid #1a1a30' }} />
          <div style={{ padding: '10px 14px' }}>
            <div style={{ color: '#4b5568', fontSize: 9, fontWeight: 700,
              textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
              Referenced In
            </div>
            {usage ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {/* Actions used */}
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 5 }}>
                  {usage.actions.filter(Boolean).map(a => (
                    <span key={a} style={{ fontSize: 8.5, color: ACTION_COLOR[a] ?? '#6b7280',
                      background: `${ACTION_COLOR[a] ?? '#6b7280'}15`,
                      padding: '2px 6px', borderRadius: 3, fontWeight: 600 }}>
                      {ACTION_LABEL[a] ?? a}
                    </span>
                  ))}
                </div>
                {/* Process list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 100, overflowY: 'auto' }}>
                  {(usage.process_names ?? []).map(n => (
                    <div key={n} style={{ fontSize: 9, color: '#6b7280', lineHeight: 1.4,
                      padding: '1px 0', borderBottom: '1px solid #0e0e18' }}>
                      {n}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ color: '#2a2a48', fontSize: 10 }}>No live usage data</div>
            )}
          </div>
        </div>

        {/* ── Legend ── */}
        <div style={{ padding: '8px 18px', display: 'flex', gap: 14, alignItems: 'center',
          flexWrap: 'wrap' }}>
          <span style={{ color: '#2a2a48', fontSize: 9 }}>Legend:</span>
          {[
            { symbol: '●', color: '#22c55e', label: 'Start' },
            { symbol: '■', color: '#9ca3af', label: 'Task' },
            { symbol: '◆', color: '#eab308', label: 'Gateway' },
            { symbol: '●', color: '#ef4444', label: 'End' },
            { symbol: '---', color: '#4b5568', label: 'Exception path' },
          ].map(l => (
            <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ color: l.color, fontSize: 10 }}>{l.symbol}</span>
              <span style={{ color: '#4b5568', fontSize: 9 }}>{l.label}</span>
            </div>
          ))}
          <span style={{ marginLeft: 'auto', color: '#2a2a48', fontSize: 9 }}>
            Double-click another SP to navigate · Esc to close
          </span>
        </div>
      </div>
    </div>
  )
}

// ── Small helpers ─────────────────────────────────────────────────────────────
function MetaBlock({ label, value, color = '#9ca3af' }:
  { label: string; value: string; color?: string }) {
  return (
    <div style={{ minWidth: 160 }}>
      <div style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700,
        textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>
        {label}
      </div>
      <div style={{ color, fontSize: 10, lineHeight: 1.5 }}>{value}</div>
    </div>
  )
}

function IOBlock({ title, items, color, style: extraStyle }:
  { title: string; items: string[]; color: string; style?: React.CSSProperties }) {
  return (
    <div style={{ padding: '10px 14px', ...extraStyle }}>
      <div style={{ color: '#2a2a48', fontSize: 9, fontWeight: 700,
        textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
        {title}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {items.map(i => (
          <div key={i} style={{ display: 'flex', gap: 5, alignItems: 'flex-start' }}>
            <span style={{ color, fontSize: 8, marginTop: 2, flexShrink: 0 }}>▸</span>
            <code style={{ color: '#9ca3af', fontSize: 9, lineHeight: 1.5, wordBreak: 'break-word' }}>
              {i}
            </code>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Styles ────────────────────────────────────────────────────────────────────
const overlay: React.CSSProperties = {
  position: 'fixed', inset: 0,
  background: 'rgba(0,0,0,0.72)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  zIndex: 9999,
  backdropFilter: 'blur(2px)',
}

const panel: React.CSSProperties = {
  background: '#09091a',
  border: '1px solid #1e1e38',
  borderRadius: 12,
  width: 'min(820px, 96vw)',
  maxHeight: '90vh',
  overflowY: 'auto',
  boxShadow: '0 24px 80px rgba(0,0,0,0.7)',
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
}

const closeBtn: React.CSSProperties = {
  background: 'transparent', border: '1px solid #1e1e38', borderRadius: 5,
  color: '#4b5568', cursor: 'pointer', padding: '4px 9px', fontSize: 13,
  flexShrink: 0, lineHeight: 1,
}
