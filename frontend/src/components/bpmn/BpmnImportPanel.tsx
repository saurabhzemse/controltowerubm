// BPMN Import & Taxonomy Intelligence Panel
// Drag-drop .bpmn file → parse → match against SP/connector/asset catalogue
// Shows: process summary · taxonomy matches · duplicate detection · new candidates

import { useState, useRef, useCallback } from 'react'
import { parseBpmnXml, summariseProcess, type ParsedProcess } from './bpmnParser'
import { analyseProcess, type TaxonomyReport, type MatchResult, type CatalogueEntry } from './taxonomyMatcher'

// ── Types ─────────────────────────────────────────────────────────────────────
type FilterMode = 'all' | 'link' | 'review' | 'new'

const FILTER_META: Record<FilterMode, { label: string; color: string; bg: string; desc: string }> = {
  all:    { label: 'All Tasks',       color: '#6b7280', bg: 'rgba(107,114,128,0.1)', desc: '' },
  link:   { label: 'Link to Catalogue', color: '#00d4aa', bg: 'rgba(0,212,170,0.1)',  desc: 'High confidence — link to existing entry' },
  review: { label: 'Needs Review',    color: '#eab308', bg: 'rgba(234,179,8,0.1)',   desc: 'Plausible match — human confirmation needed' },
  new:    { label: 'New Candidate',   color: '#9a6fff', bg: 'rgba(154,111,255,0.1)', desc: 'No match — potential new catalogue entry' },
}

const TYPE_META: Record<string, { label: string; color: string }> = {
  subprocess: { label: 'Sub-Process', color: '#00d4aa' },
  connector:  { label: 'Connector',   color: '#4c9eff' },
  asset:      { label: 'Asset',       color: '#9a6fff' },
}

// ── Sample BPMN for demo / testing ────────────────────────────────────────────
const SAMPLE_BPMN = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:zeebe="http://camunda.org/schema/zeebe/1.0"
                  id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_KYC_Update" name="KYC Document Update" isExecutable="true">
    <bpmn:laneSet id="LaneSet_1">
      <bpmn:lane id="Lane_Customer" name="Customer">
        <bpmn:flowNodeRef>Start_1</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>T_UploadDoc</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>End_1</bpmn:flowNodeRef>
      </bpmn:lane>
      <bpmn:lane id="Lane_JOC" name="JOC Platform">
        <bpmn:flowNodeRef>T_VerifyDoc</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>T_AMLCheck</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>T_NotifyCustomer</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>T_AuditLog</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>GW_DocValid</bpmn:flowNodeRef>
      </bpmn:lane>
      <bpmn:lane id="Lane_Ops" name="Ops Team">
        <bpmn:flowNodeRef>T_ManualReview</bpmn:flowNodeRef>
      </bpmn:lane>
      <bpmn:lane id="Lane_Backend" name="Backend Systems">
        <bpmn:flowNodeRef>T_UpdateCoreBank</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>T_DuplicateCheck</bpmn:flowNodeRef>
      </bpmn:lane>
    </bpmn:laneSet>
    <bpmn:startEvent id="Start_1" name="Customer Submits KYC Update"/>
    <bpmn:userTask id="T_UploadDoc" name="Upload Identity Document">
      <bpmn:extensionElements><zeebe:formDefinition formKey="kyc-upload-form"/></bpmn:extensionElements>
      <bpmn:incoming>F_StartToUpload</bpmn:incoming>
      <bpmn:outgoing>F_UploadToVerify</bpmn:outgoing>
    </bpmn:userTask>
    <bpmn:serviceTask id="T_VerifyDoc" name="Document Verification via AI-OCR">
      <bpmn:documentation>Uses AI-OCR + LLM to compare uploaded document against existing record</bpmn:documentation>
      <bpmn:extensionElements><zeebe:taskDefinition type="document-verification-service"/></bpmn:extensionElements>
      <bpmn:incoming>F_UploadToVerify</bpmn:incoming>
      <bpmn:outgoing>F_VerifyToGW</bpmn:outgoing>
    </bpmn:serviceTask>
    <bpmn:exclusiveGateway id="GW_DocValid" name="Document Valid?">
      <bpmn:incoming>F_VerifyToGW</bpmn:incoming>
      <bpmn:outgoing>F_GWToAML</bpmn:outgoing>
      <bpmn:outgoing>F_GWToReview</bpmn:outgoing>
    </bpmn:exclusiveGateway>
    <bpmn:userTask id="T_ManualReview" name="Manual Review Exception">
      <bpmn:extensionElements><zeebe:assignmentDefinition candidateGroups="ops-team"/></bpmn:extensionElements>
      <bpmn:incoming>F_GWToReview</bpmn:incoming>
    </bpmn:userTask>
    <bpmn:serviceTask id="T_DuplicateCheck" name="Duplicate Record Check">
      <bpmn:extensionElements><zeebe:taskDefinition type="duplicate-check-worker"/></bpmn:extensionElements>
      <bpmn:incoming>F_GWToAML</bpmn:incoming>
      <bpmn:outgoing>F_DupToAML</bpmn:outgoing>
    </bpmn:serviceTask>
    <bpmn:serviceTask id="T_AMLCheck" name="AML Screening and Sanctions Check">
      <bpmn:documentation>Submit customer data to Actimize AML engine</bpmn:documentation>
      <bpmn:extensionElements><zeebe:taskDefinition type="aml-screening-worker"/></bpmn:extensionElements>
      <bpmn:incoming>F_DupToAML</bpmn:incoming>
      <bpmn:outgoing>F_AMLToUpdate</bpmn:outgoing>
    </bpmn:serviceTask>
    <bpmn:serviceTask id="T_UpdateCoreBank" name="Update T24 Customer Record">
      <bpmn:extensionElements><zeebe:taskDefinition type="t24-customer-update"/></bpmn:extensionElements>
      <bpmn:incoming>F_AMLToUpdate</bpmn:incoming>
      <bpmn:outgoing>F_UpdateToNotify</bpmn:outgoing>
    </bpmn:serviceTask>
    <bpmn:serviceTask id="T_NotifyCustomer" name="Send Confirmation Notification">
      <bpmn:extensionElements><zeebe:taskDefinition type="twilio-notification-dispatch"/></bpmn:extensionElements>
      <bpmn:incoming>F_UpdateToNotify</bpmn:incoming>
      <bpmn:outgoing>F_NotifyToAudit</bpmn:outgoing>
    </bpmn:serviceTask>
    <bpmn:serviceTask id="T_AuditLog" name="Write Audit Trail Record">
      <bpmn:extensionElements><zeebe:taskDefinition type="audit-trail-writer"/></bpmn:extensionElements>
      <bpmn:incoming>F_NotifyToAudit</bpmn:incoming>
      <bpmn:outgoing>F_AuditToEnd</bpmn:outgoing>
    </bpmn:serviceTask>
    <bpmn:endEvent id="End_1" name="KYC Update Complete">
      <bpmn:incoming>F_AuditToEnd</bpmn:incoming>
    </bpmn:endEvent>
    <bpmn:sequenceFlow id="F_StartToUpload"  sourceRef="Start_1"         targetRef="T_UploadDoc"/>
    <bpmn:sequenceFlow id="F_UploadToVerify" sourceRef="T_UploadDoc"     targetRef="T_VerifyDoc"/>
    <bpmn:sequenceFlow id="F_VerifyToGW"     sourceRef="T_VerifyDoc"     targetRef="GW_DocValid"/>
    <bpmn:sequenceFlow id="F_GWToAML"        sourceRef="GW_DocValid"     targetRef="T_DuplicateCheck" name="valid"/>
    <bpmn:sequenceFlow id="F_GWToReview"     sourceRef="GW_DocValid"     targetRef="T_ManualReview"   name="exception"/>
    <bpmn:sequenceFlow id="F_DupToAML"       sourceRef="T_DuplicateCheck" targetRef="T_AMLCheck"/>
    <bpmn:sequenceFlow id="F_AMLToUpdate"    sourceRef="T_AMLCheck"      targetRef="T_UpdateCoreBank"/>
    <bpmn:sequenceFlow id="F_UpdateToNotify" sourceRef="T_UpdateCoreBank" targetRef="T_NotifyCustomer"/>
    <bpmn:sequenceFlow id="F_NotifyToAudit"  sourceRef="T_NotifyCustomer" targetRef="T_AuditLog"/>
    <bpmn:sequenceFlow id="F_AuditToEnd"     sourceRef="T_AuditLog"       targetRef="End_1"/>
  </bpmn:process>
</bpmn:definitions>`

const MARKETS = ['SGH', 'HK', 'MYH', 'UK', 'HASE', 'MX', 'FD'] as const

// ── Main panel component ──────────────────────────────────────────────────────
export default function BpmnImportPanel({
  onAnalysis,
  selectedMarket = 'SGH',
  onMarketChange,
}: {
  onAnalysis?: (parsed: ParsedProcess, report: TaxonomyReport) => void
  selectedMarket?: string
  onMarketChange?: (m: string) => void
} = {}) {
  const [dragging,     setDragging]   = useState(false)
  const [parsed,       setParsed]     = useState<ParsedProcess | null>(null)
  const [report,       setReport]     = useState<TaxonomyReport | null>(null)
  const [error,        setError]      = useState<string | null>(null)
  const [filter,       setFilter]     = useState<FilterMode>('all')
  const [selected,     setSelected]   = useState<MatchResult | null>(null)
  const [loading,      setLoading]    = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // ── File processing ─────────────────────────────────────────────────────────
  function processFile(file: File) {
    if (!file.name.endsWith('.bpmn') && !file.name.endsWith('.xml')) {
      setError('Please upload a .bpmn or .xml file from Camunda Modeler.')
      return
    }
    setLoading(true); setError(null); setParsed(null); setReport(null); setSelected(null)
    const reader = new FileReader()
    reader.onload = e => {
      const xml = e.target?.result as string
      const result = parseBpmnXml(xml, file.name)
      if ('error' in result) {
        setError(result.error); setLoading(false); return
      }
      const analysis = analyseProcess(result)
      setParsed(result)
      setReport(analysis)
      onAnalysis?.(result, analysis)
      setLoading(false)
    }
    reader.onerror = () => { setError('Could not read file.'); setLoading(false) }
    reader.readAsText(file)
  }

  function loadSample() {
    setLoading(true); setError(null); setSelected(null)
    setTimeout(() => {
      const result = parseBpmnXml(SAMPLE_BPMN, 'KYC_Document_Update.bpmn')
      if ('error' in result) { setError(result.error); setLoading(false); return }
      const analysis2 = analyseProcess(result)
      setParsed(result)
      setReport(analysis2)
      onAnalysis?.(result, analysis2)
      setLoading(false)
    }, 300)
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) processFile(file)
  }, [])

  const filteredMatches = report?.matches.filter(m =>
    filter === 'all' ? m.suggestion !== 'skip' : m.suggestion === filter
  ) ?? []

  // ── Empty state ─────────────────────────────────────────────────────────────
  if (!parsed || !report) {
    return (
      <div style={{ padding:'24px 20px', display:'flex', flexDirection:'column', gap:16 }}>
        {/* Header */}
        <div>
          <div style={{ color:'#9a6fff', fontSize:11, fontWeight:800, textTransform:'uppercase',
            letterSpacing:'0.1em', fontFamily:'Inter,sans-serif', marginBottom:4 }}>
            BPMN Import & Taxonomy Intelligence
          </div>
          <p style={{ margin:0, color:'#4b5568', fontSize:12, fontFamily:'Inter,sans-serif', lineHeight:1.6 }}>
            Upload a <strong style={{ color:'#e2e8f0' }}>.bpmn</strong> file exported from Camunda Modeler.
            The application will parse the process, match each task against the Zero-Ops sub-process / connector / asset catalogue,
            and flag reuse opportunities and duplicate entries — so your taxonomy stays clean.
          </p>
        </div>

        {/* Market selector */}
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <label style={{ color:'#9ca3af', fontSize:11, fontWeight:700, fontFamily:'Inter,sans-serif',
            whiteSpace:'nowrap' }}>Market</label>
          <select
            value={selectedMarket}
            onChange={e => onMarketChange?.(e.target.value)}
            style={{ flex:1, padding:'6px 10px', background:'#0d0d22',
              border:'1px solid #2a2a48', borderRadius:6, color:'#e2e8f0',
              fontSize:12, fontFamily:'Inter,sans-serif', cursor:'pointer' }}
          >
            {MARKETS.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        {/* Drop zone */}
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${dragging ? '#9a6fff' : '#2a2a48'}`,
            borderRadius: 10, padding: '36px 24px',
            textAlign: 'center', cursor: 'pointer',
            background: dragging ? 'rgba(154,111,255,0.06)' : 'rgba(255,255,255,0.01)',
            transition: 'all 0.2s',
          }}
        >
          <div style={{ fontSize: 28, marginBottom: 10 }}>📂</div>
          <div style={{ color:'#6b7280', fontSize:13, fontFamily:'Inter,sans-serif', marginBottom:4 }}>
            {dragging ? 'Drop your .bpmn file here' : 'Drag & drop a .bpmn file, or click to browse'}
          </div>
          <div style={{ color:'#2a2a48', fontSize:10, fontFamily:'Inter,sans-serif' }}>
            Camunda Modeler · Zeebe-compatible BPMN 2.0
          </div>
          <input
            ref={fileInputRef} type="file" accept=".bpmn,.xml"
            style={{ display:'none' }}
            onChange={e => { const f = e.target.files?.[0]; if (f) processFile(f) }}
          />
        </div>

        {error && (
          <div style={{ background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.25)',
            borderRadius:6, padding:'10px 14px', color:'#fca5a5', fontSize:12, fontFamily:'Inter,sans-serif' }}>
            {error}
          </div>
        )}

        {/* Try sample */}
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ flex:1, height:1, background:'#1e1e38' }} />
          <span style={{ color:'#2a2a48', fontSize:10, fontFamily:'Inter,sans-serif' }}>or</span>
          <div style={{ flex:1, height:1, background:'#1e1e38' }} />
        </div>
        <button onClick={loadSample}
          style={{ padding:'10px 20px', borderRadius:7, cursor:'pointer', fontFamily:'Inter,sans-serif',
            background:'rgba(154,111,255,0.08)', border:'1px solid rgba(154,111,255,0.3)',
            color:'#9a6fff', fontSize:12, fontWeight:700 }}>
          {loading ? 'Analysing…' : '▶  Try sample: KYC Document Update process'}
        </button>

        {/* How it works */}
        <div style={{ background:'rgba(255,255,255,0.01)', border:'1px solid #1a1a30',
          borderRadius:8, padding:'14px 16px' }}>
          <div style={{ color:'#4b5568', fontSize:10, fontWeight:700, textTransform:'uppercase',
            letterSpacing:'0.08em', fontFamily:'Inter,sans-serif', marginBottom:10 }}>
            How it works
          </div>
          {[
            ['📥', 'Upload', 'Import any .bpmn file from Camunda Modeler — Zeebe extension elements (task type, called element, form key) are read automatically'],
            ['🔍', 'Parse', 'BPMN 2.0 XML is parsed in-browser using native DOMParser — extracts tasks, lanes, flows, gateway logic'],
            ['🧠', 'Match', 'Each task\'s name, documentation and zeebe:taskDefinition type are matched via keyword scoring against the SP/connector/asset catalogue'],
            ['🏷️',  'Classify', 'Results grouped into: Link (≥70 confidence) · Review (35–69) · New candidate (<35)'],
            ['♻️', 'Deduplication', 'If 2+ tasks in your BPMN match the same SP, they\'re flagged as potential duplicates — use the catalogue entry instead'],
          ].map(([icon, title, desc]) => (
            <div key={title as string} style={{ display:'flex', gap:12, marginBottom:8, alignItems:'flex-start' }}>
              <span style={{ fontSize:14, flexShrink:0, marginTop:1 }}>{icon}</span>
              <div>
                <span style={{ color:'#9ca3af', fontSize:11, fontWeight:700, fontFamily:'Inter,sans-serif' }}>{title as string} — </span>
                <span style={{ color:'#4b5568', fontSize:11, fontFamily:'Inter,sans-serif' }}>{desc as string}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // ── Results view ─────────────────────────────────────────────────────────────
  const stats = summariseProcess(parsed)
  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden' }}>

      {/* ── Top bar ─────────────────────────────────────────────────────────── */}
      <div style={{ padding:'10px 14px 9px', borderBottom:'1px solid #1e1e38',
        background:'#09091a', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:6 }}>
          <span style={{ fontFamily:'monospace', fontSize:10, color:'#9a6fff',
            background:'rgba(154,111,255,0.1)', border:'1px solid rgba(154,111,255,0.3)',
            padding:'2px 8px', borderRadius:4 }}>{parsed.fileName}</span>
          <span style={{ color:'#e2e8f0', fontSize:13, fontWeight:700, fontFamily:'Inter,sans-serif' }}>
            {report.processName}
          </span>
          {/* Market selector inline in results bar */}
          <select
            value={selectedMarket}
            onChange={e => onMarketChange?.(e.target.value)}
            style={{ padding:'2px 8px', background:'rgba(0,212,170,0.08)',
              border:'1px solid rgba(0,212,170,0.3)', borderRadius:4, color:'#00d4aa',
              fontSize:10, fontFamily:'Inter,sans-serif', cursor:'pointer',
              fontWeight:700, letterSpacing:'0.05em' }}
          >
            {MARKETS.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <button onClick={() => { setParsed(null); setReport(null); setSelected(null) }}
            style={{ marginLeft:'auto', background:'rgba(255,255,255,0.04)', border:'1px solid #2a2a48',
              borderRadius:5, color:'#6b7280', cursor:'pointer', padding:'3px 10px',
              fontSize:10, fontFamily:'Inter,sans-serif' }}>
            ✕ clear
          </button>
        </div>

        {/* Process summary chips */}
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          {[
            ['Elements', stats.totalElements, '#6b7280'],
            ['User Tasks', stats.userTasks, '#eab308'],
            ['Service Tasks', stats.serviceTasks, '#4c9eff'],
            ['Sub-Processes', stats.subProcesses, '#00d4aa'],
            ['Gateways', stats.gateways, '#9a6fff'],
            ['Lanes', stats.lanes, '#6b7280'],
          ].map(([label, val, color]) => (
            <div key={label as string} style={{ display:'flex', alignItems:'center', gap:4,
              background:`${color as string}0f`, border:`1px solid ${color as string}30`,
              borderRadius:12, padding:'2px 8px' }}>
              <span style={{ color: color as string, fontSize:11, fontWeight:800, fontFamily:'Inter,sans-serif' }}>{val as number}</span>
              <span style={{ color:'#4b5568', fontSize:9, fontFamily:'Inter,sans-serif' }}>{label as string}</span>
            </div>
          ))}
          {parsed.isExecutable && (
            <div style={{ display:'flex', alignItems:'center', gap:4, background:'rgba(0,212,170,0.07)',
              border:'1px solid rgba(0,212,170,0.2)', borderRadius:12, padding:'2px 8px' }}>
              <span style={{ color:'#00d4aa', fontSize:9, fontFamily:'Inter,sans-serif' }}>⚡ Zeebe-executable</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Taxonomy summary strip ────────────────────────────────────────── */}
      <div style={{ display:'flex', gap:0, borderBottom:'1px solid #1e1e38', flexShrink:0 }}>
        {(['all','link','review','new'] as FilterMode[]).map(mode => {
          const m = FILTER_META[mode]
          const count = mode === 'all' ? report.workTasks
            : report.summary[mode === 'link' ? 'linked' : mode === 'review' ? 'review' : 'newCandidates']
          const active = filter === mode
          return (
            <button key={mode} onClick={() => { setFilter(mode); setSelected(null) }}
              style={{ flex:1, padding:'9px 6px', cursor:'pointer', transition:'all 0.15s',
                background: active ? m.bg : 'transparent',
                border:'none', borderBottom: active ? `2px solid ${m.color}` : '2px solid transparent',
                display:'flex', flexDirection:'column', alignItems:'center', gap:2 }}>
              <span style={{ color: active ? m.color : '#4b5568', fontSize:14, fontWeight:800, fontFamily:'Inter,sans-serif' }}>
                {count}
              </span>
              <span style={{ color: active ? m.color : '#2a2a48', fontSize:9, fontWeight:600,
                fontFamily:'Inter,sans-serif', textAlign:'center', lineHeight:1.2 }}>{m.label}</span>
            </button>
          )
        })}
      </div>

      {/* ── Duplicate warning ─────────────────────────────────────────────── */}
      {report.potentialDuplicateSPs.length > 0 && (
        <div style={{ background:'rgba(234,179,8,0.06)', borderBottom:'1px solid rgba(234,179,8,0.2)',
          padding:'7px 14px', display:'flex', alignItems:'center', gap:10, flexShrink:0 }}>
          <span style={{ fontSize:12 }}>⚠️</span>
          <span style={{ color:'#fde047', fontSize:11, fontFamily:'Inter,sans-serif' }}>
            <strong>Duplicate detection:</strong> {report.potentialDuplicateSPs.join(', ')} matched by multiple tasks in this BPMN —
            consider consolidating to the single catalogue entry.
          </span>
        </div>
      )}

      {/* ── Match list ────────────────────────────────────────────────────── */}
      <div style={{ flex:1, display:'flex', overflow:'hidden' }}>
        <div style={{ flex:'1 1 0', overflowY:'auto' }}>
          {filteredMatches.length === 0 ? (
            <div style={{ padding:30, textAlign:'center', color:'#2a2a48', fontSize:12, fontFamily:'Inter,sans-serif' }}>
              No tasks in this category
            </div>
          ) : (
            filteredMatches.map(match => (
              <MatchCard key={match.taskId} match={match}
                selected={selected?.taskId === match.taskId}
                onClick={() => setSelected(selected?.taskId === match.taskId ? null : match)}
              />
            ))
          )}
        </div>

        {/* ── Detail panel ─────────────────────────────────────────────────── */}
        {selected && (
          <div style={{ width:300, borderLeft:'1px solid #1e1e38', overflowY:'auto', flexShrink:0 }}>
            <MatchDetail match={selected} onClose={() => setSelected(null)} />
          </div>
        )}
      </div>
    </div>
  )
}

// ── Match card ────────────────────────────────────────────────────────────────
function MatchCard({ match, selected, onClick }: {
  match: MatchResult; selected: boolean; onClick: () => void
}) {
  const sm = FILTER_META[match.suggestion === 'skip' ? 'all' : match.suggestion]
  const taskTypeBadge: Record<string, string> = {
    userTask: '👤', serviceTask: '⚙️', subProcess: '📦', callActivity: '🔗', task: '▪️',
  }
  const icon = taskTypeBadge[match.taskType] ?? '▪️'

  return (
    <div onClick={onClick}
      style={{ padding:'10px 14px', borderBottom:'1px solid #12121e', cursor:'pointer',
        background: selected ? 'rgba(154,111,255,0.06)' : 'transparent',
        borderLeft: selected ? '3px solid #9a6fff' : '3px solid transparent',
        transition:'all 0.1s',
      }}
      onMouseEnter={e => { if (!selected) (e.currentTarget as HTMLDivElement).style.background = 'rgba(255,255,255,0.02)' }}
      onMouseLeave={e => { if (!selected) (e.currentTarget as HTMLDivElement).style.background = 'transparent' }}
    >
      <div style={{ display:'flex', alignItems:'flex-start', gap:10 }}>
        <span style={{ fontSize:13, flexShrink:0, marginTop:1 }}>{icon}</span>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:3 }}>
            <span style={{ color:'#e2e8f0', fontSize:12, fontWeight:600, fontFamily:'Inter,sans-serif',
              overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
              {match.taskName || '(unnamed)'}
            </span>
            {match.suggestion !== 'skip' && (
              <span style={{ flexShrink:0, padding:'1px 6px', borderRadius:8, fontSize:9, fontWeight:700,
                background:sm.bg, color:sm.color, border:`1px solid ${sm.color}40`, fontFamily:'Inter,sans-serif' }}>
                {match.suggestion === 'link' ? '✓ Link' : match.suggestion === 'review' ? '? Review' : '+ New'}
              </span>
            )}
          </div>

          {match.bestMatch ? (
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              <span style={{ fontFamily:'monospace', fontSize:10, color: TYPE_META[match.bestMatch.type].color,
                background:`${TYPE_META[match.bestMatch.type].color}14`,
                padding:'1px 6px', borderRadius:3, border:`1px solid ${TYPE_META[match.bestMatch.type].color}30` }}>
                {match.bestMatch.id}
              </span>
              <span style={{ color:'#6b7280', fontSize:10, fontFamily:'Inter,sans-serif',
                overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                {match.bestMatch.name}
              </span>
              <ConfidenceBar value={match.confidence} />
            </div>
          ) : (
            <span style={{ color:'#2a2a48', fontSize:10, fontFamily:'Inter,sans-serif', fontStyle:'italic' }}>
              No catalogue match — candidate for new entry
            </span>
          )}

          {match.zeebeTaskType && (
            <div style={{ marginTop:3, fontFamily:'monospace', fontSize:9, color:'#2a2a48' }}>
              zeebe: {match.zeebeTaskType}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Match detail panel ────────────────────────────────────────────────────────
function MatchDetail({ match, onClose }: { match: MatchResult; onClose: () => void }) {
  const sm = FILTER_META[match.suggestion === 'skip' ? 'all' : match.suggestion]
  return (
    <div style={{ padding:14 }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12 }}>
        <span style={{ color:'#4b5568', fontSize:10, fontFamily:'monospace' }}>{match.taskId}</span>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'#4b5568', cursor:'pointer', fontSize:11 }}>✕</button>
      </div>

      <h4 style={{ margin:'0 0 4px', color:'#e2e8f0', fontSize:13, fontFamily:'Inter,sans-serif', lineHeight:1.3 }}>
        {match.taskName || '(unnamed task)'}
      </h4>
      <div style={{ display:'flex', gap:6, marginBottom:12, flexWrap:'wrap' }}>
        <span style={{ padding:'1px 7px', borderRadius:8, fontSize:9, fontWeight:700, fontFamily:'Inter,sans-serif',
          background:sm.bg, color:sm.color, border:`1px solid ${sm.color}40` }}>
          {match.suggestion === 'link' ? '✓ Link to catalogue' : match.suggestion === 'review' ? '? Needs review' : '+ New candidate'}
        </span>
        <span style={{ padding:'1px 7px', borderRadius:8, fontSize:9, fontFamily:'Inter,sans-serif',
          background:'rgba(255,255,255,0.03)', color:'#6b7280', border:'1px solid #1e1e38' }}>
          {match.taskType}
        </span>
      </div>

      {match.zeebeTaskType && (
        <div style={{ background:'rgba(76,158,255,0.06)', border:'1px solid rgba(76,158,255,0.15)',
          borderRadius:5, padding:'6px 10px', marginBottom:12 }}>
          <div style={{ fontSize:9, color:'#4c9eff', fontWeight:700, textTransform:'uppercase',
            letterSpacing:'0.06em', fontFamily:'Inter,sans-serif', marginBottom:2 }}>Zeebe Task Type</div>
          <code style={{ color:'#93c5fd', fontSize:11 }}>{match.zeebeTaskType}</code>
        </div>
      )}

      {/* Best match */}
      {match.bestMatch && (
        <div style={{ marginBottom:14 }}>
          <div style={{ fontSize:10, color: TYPE_META[match.bestMatch.type].color, fontWeight:700,
            textTransform:'uppercase', letterSpacing:'0.06em', fontFamily:'Inter,sans-serif', marginBottom:6 }}>
            Best Catalogue Match
          </div>
          <CatalogueCard entry={match.bestMatch} confidence={match.confidence} />
        </div>
      )}

      {/* All matches */}
      {match.allMatches.length > 1 && (
        <div>
          <div style={{ fontSize:10, color:'#4b5568', fontWeight:700, textTransform:'uppercase',
            letterSpacing:'0.06em', fontFamily:'Inter,sans-serif', marginBottom:6 }}>
            Other Candidates
          </div>
          {match.allMatches.slice(1, 4).map(({ entry, score }) => (
            <div key={entry.id} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
              <span style={{ fontFamily:'monospace', fontSize:9, color: TYPE_META[entry.type].color,
                background:`${TYPE_META[entry.type].color}12`, padding:'1px 6px', borderRadius:3 }}>{entry.id}</span>
              <span style={{ color:'#4b5568', fontSize:10, fontFamily:'Inter,sans-serif', flex:1, overflow:'hidden',
                textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{entry.name}</span>
              <ConfidenceBar value={score} small />
            </div>
          ))}
        </div>
      )}

      {/* New candidate action */}
      {match.suggestion === 'new' && (
        <div style={{ background:'rgba(154,111,255,0.06)', border:'1px solid rgba(154,111,255,0.2)',
          borderRadius:6, padding:'10px 12px', marginTop:12 }}>
          <div style={{ fontSize:10, color:'#9a6fff', fontWeight:700, fontFamily:'Inter,sans-serif', marginBottom:4 }}>
            + Register as new catalogue entry
          </div>
          <div style={{ color:'#6b7280', fontSize:10, fontFamily:'Inter,sans-serif', lineHeight:1.5, marginBottom:8 }}>
            No existing sub-process matches this task. Consider adding it to the catalogue
            so future processes can reuse it.
          </div>
          <div style={{ fontFamily:'monospace', fontSize:10, color:'#4b5568' }}>
            Suggested ID: SP0{16 + Math.abs(match.taskId.charCodeAt(0) % 10).toString().padStart(2,'0')}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Catalogue entry card ──────────────────────────────────────────────────────
function CatalogueCard({ entry, confidence }: { entry: CatalogueEntry; confidence: number }) {
  const tm = TYPE_META[entry.type]
  return (
    <div style={{ background:`${tm.color}08`, border:`1px solid ${tm.color}25`, borderRadius:7, padding:'10px 12px' }}>
      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:5 }}>
        <span style={{ fontFamily:'monospace', fontSize:11, fontWeight:800, color:tm.color,
          background:`${tm.color}18`, padding:'2px 8px', borderRadius:4 }}>{entry.id}</span>
        <span style={{ color:'#e2e8f0', fontSize:12, fontWeight:700, fontFamily:'Inter,sans-serif' }}>{entry.name}</span>
        <ConfidenceBar value={confidence} />
      </div>
      <p style={{ margin:'0 0 6px', color:'#6b7280', fontSize:11, fontFamily:'Inter,sans-serif', lineHeight:1.4 }}>
        {entry.description}
      </p>
      <div style={{ display:'flex', gap:6 }}>
        <span style={{ fontSize:9, color:tm.color, background:`${tm.color}12`,
          padding:'1px 7px', borderRadius:8, fontFamily:'Inter,sans-serif', fontWeight:700 }}>
          {tm.label}
        </span>
        <span style={{ fontSize:9, color: entry.scope === 'global' ? '#00d4aa' : '#eab308',
          background: entry.scope === 'global' ? 'rgba(0,212,170,0.1)' : 'rgba(234,179,8,0.1)',
          padding:'1px 7px', borderRadius:8, fontFamily:'Inter,sans-serif', fontWeight:700 }}>
          {entry.scope === 'global' ? '🌐 Global' : '📍 Market-specific'}
        </span>
        {entry.linkedTo && (
          <span style={{ fontSize:9, color:'#4b5568', fontFamily:'Inter,sans-serif' }}>
            → {entry.linkedTo}
          </span>
        )}
      </div>
    </div>
  )
}

// ── Confidence bar ────────────────────────────────────────────────────────────
function ConfidenceBar({ value, small = false }: { value: number; small?: boolean }) {
  const color = value >= 70 ? '#00d4aa' : value >= 35 ? '#eab308' : '#ef4444'
  if (small) {
    return (
      <span style={{ fontSize:9, fontWeight:800, color, fontFamily:'Inter,sans-serif',
        background:`${color}15`, padding:'1px 5px', borderRadius:4 }}>{value}%</span>
    )
  }
  return (
    <div style={{ display:'flex', alignItems:'center', gap:5, marginLeft:'auto' }}>
      <div style={{ width:44, height:4, background:'#1e1e38', borderRadius:2, overflow:'hidden' }}>
        <div style={{ width:`${value}%`, height:'100%', background:color, borderRadius:2 }} />
      </div>
      <span style={{ fontSize:9, color, fontWeight:700, fontFamily:'Inter,sans-serif' }}>{value}%</span>
    </div>
  )
}
