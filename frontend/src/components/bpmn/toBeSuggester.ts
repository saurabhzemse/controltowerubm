// ── Auto To-Be BPMN Suggester ─────────────────────────────────────────────────
// Takes an as-is ParsedProcess + TaxonomyReport and proposes a to-be version:
// – Replaces userTasks with catalogue-matched serviceTask stubs
// – Wires zeebe:taskDefinition types from catalogue IDs
// – Generates a downloadable .bpmn XML skeleton
// – Estimates resulting FTE saving

import type { ParsedProcess, ParsedTask } from './bpmnParser'
import type { TaxonomyReport, MatchResult } from './taxonomyMatcher'

export interface TaskSuggestion {
  originalTask:   ParsedTask
  match:          MatchResult
  action:         'automate' | 'keep_manual' | 'call_activity' | 'already_auto'
  proposedJobType:string
  estimatedSaving:string   // qualitative
  rationale:      string
}

export interface ToBeSuggestion {
  taskSuggestions:  TaskSuggestion[]
  automatedCount:   number
  manualResidual:   number
  stpLiftEstimate:  number   // % improvement in automation rate
  bpmnXml:          string   // downloadable .bpmn skeleton
  filename:         string
}

function jobTypeFromCatalogueId(id: string, name: string): string {
  // Convert catalogue ID + name to a clean zeebe job-type string
  const slug = name.toLowerCase()
    .replace(/[^a-z0-9\s-]/g,'')
    .replace(/\s+/g,'-')
    .substring(0, 40)
  return `${id.toLowerCase()}-${slug}`
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
}

// ── Build suggestions ─────────────────────────────────────────────────────────
export function buildToBeSuggestions(
  parsed:  ParsedProcess,
  report:  TaxonomyReport
): ToBeSuggestion {
  const matchMap = new Map<string, MatchResult>(
    report.matches.map(m => [m.taskId, m])
  )

  const taskSuggestions: TaskSuggestion[] = []
  let automatedCount = 0
  let manualResidual = 0

  for (const task of parsed.tasks) {
    const isWorkTask = ['userTask','serviceTask','subProcess','callActivity','task'].includes(task.type)
    if (!isWorkTask) continue

    const match = matchMap.get(task.id)
    const isAlreadyAuto = ['serviceTask','callActivity'].includes(task.type)

    if (isAlreadyAuto) {
      taskSuggestions.push({
        originalTask:    task,
        match:           match ?? { taskId: task.id, taskName: task.name, taskType: task.type,
          bestMatch: null, confidence: 0, allMatches: [], suggestion: 'skip' },
        action:          'already_auto',
        proposedJobType: task.zeebeTaskType ?? '',
        estimatedSaving: 'Minimal — already automated',
        rationale:       'Task is already a Zeebe service task. Review job type and ensure worker is deployed.',
      })
      automatedCount++
      continue
    }

    if (!match || match.suggestion === 'skip') {
      taskSuggestions.push({
        originalTask:   task,
        match:          match ?? { taskId: task.id, taskName: task.name, taskType: task.type,
          bestMatch: null, confidence: 0, allMatches: [], suggestion: 'skip' },
        action:         'keep_manual',
        proposedJobType:'',
        estimatedSaving:'None in near-term',
        rationale:      'Gateway or event — keep as is.',
      })
      manualResidual++
      continue
    }

    if (match.suggestion === 'link' && match.bestMatch) {
      const isCallActivity = match.bestMatch.type === 'subprocess'
      const jobType = jobTypeFromCatalogueId(match.bestMatch.id, match.bestMatch.name)
      taskSuggestions.push({
        originalTask:   task,
        match,
        action:         isCallActivity ? 'call_activity' : 'automate',
        proposedJobType: jobType,
        estimatedSaving: match.confidence >= 85 ? 'High (85%+ confidence match)' : 'Medium',
        rationale:       `Replace with ${isCallActivity ? 'callActivity' : 'serviceTask'} → ${match.bestMatch.id} "${match.bestMatch.name}". Add zeebe:taskDefinition type="${jobType}".`,
      })
      automatedCount++
    } else if (match.suggestion === 'review') {
      taskSuggestions.push({
        originalTask:   task,
        match,
        action:         'keep_manual',
        proposedJobType: match.bestMatch ? jobTypeFromCatalogueId(match.bestMatch.id, match.bestMatch.name) : '',
        estimatedSaving: 'Pending review',
        rationale:       match.bestMatch
          ? `Possible match to ${match.bestMatch.id} (${match.confidence}% confidence) — confirm with IT before automating.`
          : 'No strong catalogue match. Create a new SP entry, then revisit.',
      })
      manualResidual++
    } else {
      taskSuggestions.push({
        originalTask:   task,
        match,
        action:         'keep_manual',
        proposedJobType:'',
        estimatedSaving:'None yet — needs catalogue entry',
        rationale:      'No catalogue match. Register as a new sub-process candidate (see Batch Gap Analysis).',
      })
      manualResidual++
    }
  }

  const totalWork = automatedCount + manualResidual
  const stpLiftEstimate = totalWork > 0
    ? Math.round((automatedCount / totalWork) * 100) : 0

  const bpmnXml = generateToBeBpmn(parsed, taskSuggestions)

  return {
    taskSuggestions,
    automatedCount,
    manualResidual,
    stpLiftEstimate,
    bpmnXml,
    filename: `${(parsed.fileName ?? 'process').replace(/\.(bpmn|xml)$/i,'')} - TO-BE suggestion.bpmn`,
  }
}

// ── BPMN XML generator ────────────────────────────────────────────────────────
function generateToBeBpmn(parsed: ParsedProcess, suggestions: TaskSuggestion[]): string {
  const suggMap = new Map<string, TaskSuggestion>(suggestions.map(s => [s.originalTask.id, s]))

  const taskLines = parsed.tasks.map(task => {
    const sug = suggMap.get(task.id)

    if (!sug || sug.action === 'already_auto' || sug.action === 'keep_manual') {
      // Keep as-is
      const tag = task.type === 'startEvent' ? 'bpmn:startEvent'
        : task.type === 'endEvent'   ? 'bpmn:endEvent'
        : task.type === 'userTask'   ? 'bpmn:userTask'
        : task.type === 'serviceTask'? 'bpmn:serviceTask'
        : task.type === 'callActivity'? 'bpmn:callActivity'
        : task.type.includes('Gateway') ? `bpmn:${task.type}` : 'bpmn:task'
      const zeebeExt = task.zeebeTaskType
        ? `\n      <bpmn:extensionElements><zeebe:taskDefinition type="${escapeXml(task.zeebeTaskType)}"/></bpmn:extensionElements>`
        : ''
      return `    <${tag} id="${task.id}" name="${escapeXml(task.name || '')}">${zeebeExt}\n    </${tag}>`
    }

    if (sug.action === 'automate') {
      return `    <bpmn:serviceTask id="${task.id}" name="${escapeXml(task.name || '')}">
      <!-- TO-BE: was userTask → automated via ${sug.match.bestMatch?.id ?? ''} -->
      <bpmn:extensionElements>
        <zeebe:taskDefinition type="${escapeXml(sug.proposedJobType)}"/>
      </bpmn:extensionElements>
    </bpmn:serviceTask>`
    }

    if (sug.action === 'call_activity') {
      return `    <bpmn:callActivity id="${task.id}" name="${escapeXml(task.name || '')}">
      <!-- TO-BE: was userTask → callActivity to ${sug.match.bestMatch?.id ?? ''} -->
      <bpmn:extensionElements>
        <zeebe:calledElement processId="${sug.match.bestMatch?.id?.toLowerCase() ?? 'sp-process'}"/>
      </bpmn:extensionElements>
    </bpmn:callActivity>`
    }

    return `    <bpmn:userTask id="${task.id}" name="${escapeXml(task.name || '')}"/>`
  }).join('\n')

  const flowLines = parsed.flows.map(f =>
    `    <bpmn:sequenceFlow id="${f.id}" sourceRef="${f.sourceRef}" targetRef="${f.targetRef}"${f.name ? ` name="${escapeXml(f.name)}"` : ''}/>`
  ).join('\n')

  const laneLines = parsed.lanes.length > 0 ? `
    <bpmn:laneSet id="LaneSet_toobe">
${parsed.lanes.map(lane => `      <bpmn:lane id="${lane.id}" name="${escapeXml(lane.name)}">
${lane.flowNodeRefs.map(ref => `        <bpmn:flowNodeRef>${ref}</bpmn:flowNodeRef>`).join('\n')}
      </bpmn:lane>`).join('\n')}
    </bpmn:laneSet>` : ''

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- TO-BE Suggestion generated by JOC Zero-Ops Control Tower -->
<!-- Source: ${escapeXml(parsed.fileName ?? 'unknown')} | Generated: ${new Date().toISOString()} -->
<bpmn:definitions
  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:zeebe="http://camunda.org/schema/zeebe/1.0"
  id="Definitions_toobe"
  targetNamespace="http://bpmn.io/schema/bpmn">

  <bpmn:process id="${parsed.id}_toobe" name="${escapeXml((parsed.name ?? 'Process') + ' - TO-BE')}" isExecutable="true">
${laneLines}
${taskLines}
${flowLines}
  </bpmn:process>

</bpmn:definitions>
`
}
