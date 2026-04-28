// ── Taxonomy Matcher ──────────────────────────────────────────────────────────
// Compares tasks from an uploaded BPMN file against the Zero-Ops catalogue:
//   • Sub-process catalogue (SP001–SP015)
//   • Connector catalogue   (C001–C017)
//   • Asset registry (LLM models, rule engines, etc.)
//
// Uses keyword/trigram scoring — no external dependency.
// Returns match results with confidence scores and suggested taxonomy IDs.

import type { ParsedTask, ParsedProcess } from './bpmnParser'

// ── Embedded catalogue (mirrors db/seed.sql) ──────────────────────────────────
export interface CatalogueEntry {
  id:          string
  name:        string
  description: string
  type:        'subprocess' | 'connector' | 'asset'
  scope:       'global' | 'market_specific'
  tags:        string[]   // keyword tokens for matching
  linkedTo?:   string     // connector's parent subprocess id
}

export const CATALOGUE: CatalogueEntry[] = [
  // ── Sub-processes ──────────────────────────────────────────────────────────
  { id:'SP001', type:'subprocess', scope:'global',
    name:'Document Verification',
    description:'Compare uploaded doc vs system record using AI-OCR + LLM, return probability score',
    tags:['document','verify','verification','ocr','llm','scan','id','proof','compare','ai','check'] },
  { id:'SP002', type:'subprocess', scope:'market_specific',
    name:'Address Validation',
    description:'Validate address format and geocode via postal authority API',
    tags:['address','validation','validate','postal','format','geocode','postcode','zip','paf','royalmail'] },
  { id:'SP003', type:'subprocess', scope:'market_specific',
    name:'Identity Lookup',
    description:'Retrieve identity record from national registry',
    tags:['identity','lookup','nric','hkid','mykad','national','registry','ktp','passport','id'] },
  { id:'SP004', type:'subprocess', scope:'global',
    name:'Customer 360 Fetch',
    description:'Pull full customer profile from CRM',
    tags:['customer','360','profile','crm','fetch','retrieve','data','record'] },
  { id:'SP005', type:'subprocess', scope:'global',
    name:'Notification Dispatch',
    description:'Send email/SMS/push notification via messaging gateway',
    tags:['notification','notify','send','email','sms','push','alert','confirm','message','dispatch'] },
  { id:'SP006', type:'subprocess', scope:'global',
    name:'Workflow Approval Routing',
    description:'Route task to approver based on rules engine',
    tags:['approval','approve','route','routing','workflow','authorise','authorize','sign','off','checker','maker'] },
  { id:'SP007', type:'subprocess', scope:'global',
    name:'Duplicate Check',
    description:'Check for duplicate records before create/update',
    tags:['duplicate','dedup','check','exists','already','repeat','same','unique'] },
  { id:'SP008', type:'subprocess', scope:'global',
    name:'Audit Trail Write',
    description:'Persist audit event to compliance log',
    tags:['audit','trail','log','write','record','compliance','event','persist','store','journal'] },
  { id:'SP009', type:'subprocess', scope:'global',
    name:'AML Screening',
    description:'Submit data to AML/sanctions/PEP engine and wait for result',
    tags:['aml','screening','screen','sanctions','pep','financial','crime','kyc','actimize','compliance','watchlist'] },
  { id:'SP010', type:'subprocess', scope:'market_specific',
    name:'Credit Bureau Query',
    description:'Query credit bureau for score and report',
    tags:['credit','bureau','score','report','rating','cbscore','experian','equifax','enquiry'] },
  { id:'SP011', type:'subprocess', scope:'global',
    name:'Digital Signature Capture',
    description:'Collect and verify e-signature',
    tags:['signature','sign','esignature','digital','capture','consent','ink','docusign','adobe'] },
  { id:'SP012', type:'subprocess', scope:'global',
    name:'Document Storage',
    description:'Upload and index document to DMS',
    tags:['document','storage','store','upload','dms','archive','file','index','save','attach'] },
  { id:'SP013', type:'subprocess', scope:'market_specific',
    name:'Fee Calculation',
    description:'Calculate applicable fees from product engine',
    tags:['fee','fees','calculate','calculation','charge','tariff','pricing','product','cost'] },
  { id:'SP014', type:'subprocess', scope:'market_specific',
    name:'Interest Calculation',
    description:'Calculate accrued or penalty interest',
    tags:['interest','accrued','accrual','penalty','rate','calculation','calculate','earn'] },
  { id:'SP015', type:'subprocess', scope:'global',
    name:'Case Creation',
    description:'Open case in CRM for ops tracking',
    tags:['case','create','crm','open','ticket','incident','request','track','ops'] },

  // ── Connectors ────────────────────────────────────────────────────────────
  { id:'C001', type:'connector', scope:'market_specific', linkedTo:'SP004',
    name:'T24 Customer API',
    description:'Temenos T24 core banking customer data',
    tags:['t24','temenos','core','banking','customer','sgh','uk','myx','api'] },
  { id:'C002', type:'connector', scope:'market_specific', linkedTo:'SP004',
    name:'Finacle Customer API',
    description:'Infosys Finacle customer profile API',
    tags:['finacle','infosys','core','banking','customer','hk','hase','api'] },
  { id:'C009', type:'connector', scope:'global', linkedTo:'SP001',
    name:'AI-OCR Document Compare',
    description:'Internal AI service for optical character recognition and LLM doc comparison',
    tags:['ai','ocr','llm','document','compare','ml','model','trained','neural','gpt','extract'] },
  { id:'C010', type:'connector', scope:'global', linkedTo:'SP005',
    name:'Twilio SMS/Email Gateway',
    description:'Twilio messaging platform for SMS and email notifications',
    tags:['twilio','sms','email','gateway','message','notify','send','push'] },
  { id:'C011', type:'connector', scope:'global', linkedTo:'SP011',
    name:'Adobe Sign e-Signature',
    description:'Adobe Sign digital signature capture',
    tags:['adobe','sign','esignature','signature','digital','consent'] },
  { id:'C012', type:'connector', scope:'global', linkedTo:'SP012',
    name:'OpenText DMS Connector',
    description:'OpenText document management system',
    tags:['opentext','dms','document','management','storage','archive'] },
  { id:'C013', type:'connector', scope:'global', linkedTo:'SP008',
    name:'Compliance Audit Logger',
    description:'Internal immutable audit log service',
    tags:['audit','log','compliance','immutable','trail','record','fca','mas'] },
  { id:'C014', type:'connector', scope:'global', linkedTo:'SP009',
    name:'NICE Actimize AML Engine',
    description:'NICE Actimize anti-money-laundering screening platform',
    tags:['actimize','nice','aml','sanctions','pep','watchlist','screening','crime'] },
  { id:'C017', type:'connector', scope:'global',
    name:'HRMS FTE Tracker',
    description:'Workday HRMS for FTE savings tracking',
    tags:['hrms','workday','fte','tracker','headcount','savings','workforce'] },

  // ── Assets (LLM models, rule engines, AI services) ────────────────────────
  { id:'A001', type:'asset', scope:'global',
    name:'Zero-Ops LLM Doc Comparator',
    description:'Fine-tuned LLM for comparing document fields — used by SP001',
    tags:['llm','document','compare','ai','model','gpt','trained','ocr','field','extraction','fine-tuned'] },
  { id:'A002', type:'asset', scope:'global',
    name:'Drools Rule Engine',
    description:'Red Hat Drools for business rule evaluation — approval routing, fee calc',
    tags:['drools','rule','engine','business','rules','approval','routing','decision','table'] },
  { id:'A003', type:'asset', scope:'global',
    name:'Fraud ML Scoring Model',
    description:'ML model for real-time transaction fraud scoring',
    tags:['fraud','ml','model','score','scoring','risk','transaction','ml','machine','learning','anomaly'] },
  { id:'A004', type:'asset', scope:'global',
    name:'Zeebe Decision Engine (DMN)',
    description:'Camunda DMN decision table engine for gateway routing',
    tags:['dmn','decision','table','zeebe','camunda','gateway','routing','rule','logic'] },
  { id:'A005', type:'asset', scope:'market_specific',
    name:'Address Geocoder (HERE Maps)',
    description:'HERE Maps API for address geocoding and validation',
    tags:['geocode','geocoding','here','maps','address','lat','lng','lookup','validate'] },
]

// ── Matching engine ───────────────────────────────────────────────────────────
export interface MatchResult {
  taskId:           string
  taskName:         string
  taskType:         string
  zeebeTaskType?:   string
  bestMatch:        CatalogueEntry | null
  confidence:       number          // 0–100
  allMatches:       Array<{ entry: CatalogueEntry; score: number }>
  suggestion:       'link'          // confident match — link to existing
              | 'review'            // plausible match — human review
              | 'new'               // no match — candidate for new catalogue entry
              | 'skip'              // event/gateway — not a work task
}

export interface TaxonomyReport {
  processId:     string
  processName:   string
  fileName:      string
  analysedAt:    string
  totalTasks:    number
  workTasks:     number
  matches:       MatchResult[]
  summary: {
    linked:      number   // high confidence → link to catalogue
    review:      number   // medium confidence → needs human review
    newCandidates: number // no match → potential new entry
    skipped:     number   // events/gateways
  }
  potentialDuplicateSPs: string[]  // SP IDs seen more than once across all matched tasks
}

const NON_WORK_TYPES = new Set(['startEvent','endEvent','intermediateCatchEvent',
  'intermediateThrowEvent','exclusiveGateway','parallelGateway','inclusiveGateway',
  'eventBasedGateway','boundaryEvent'])

// ── Tokeniser ─────────────────────────────────────────────────────────────────
function tokenise(text: string): string[] {
  return text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 3)
}

// ── Jaccard-like overlap score (0–100) ────────────────────────────────────────
function scoreMatch(taskTokens: string[], catalogueEntry: CatalogueEntry): number {
  const entryTokens = new Set([
    ...catalogueEntry.tags,
    ...tokenise(catalogueEntry.name),
    ...tokenise(catalogueEntry.description),
  ])
  let hits = 0

  for (const tok of taskTokens) {
    if (entryTokens.has(tok)) {
      hits++
      // Exact name token match is worth extra
      if (tokenise(catalogueEntry.name).includes(tok)) hits += 0.5
    }
  }

  // Bonus: zeebe task type contains catalogue id (e.g. "sp001-doc-verify")
  // handled in matchTask

  if (taskTokens.length === 0) return 0
  const overlap = hits / Math.max(taskTokens.length, entryTokens.size / 3)
  return Math.min(100, Math.round(overlap * 100))
}

// ── Match a single task against the catalogue ─────────────────────────────────
export function matchTask(task: ParsedTask): MatchResult {
  if (NON_WORK_TYPES.has(task.type)) {
    return { taskId: task.id, taskName: task.name, taskType: task.type,
      bestMatch: null, confidence: 0, allMatches: [], suggestion: 'skip' }
  }

  const nameTokens = tokenise(task.name)
  const docTokens  = task.documentation ? tokenise(task.documentation) : []
  const zeebeTokens = task.zeebeTaskType ? tokenise(task.zeebeTaskType) : []
  const allTokens   = [...new Set([...nameTokens, ...docTokens, ...zeebeTokens])]

  // Score every catalogue entry
  const scored = CATALOGUE.map(entry => {
    let score = scoreMatch(allTokens, entry)

    // Bonus: Zeebe task type explicitly contains the SP/Connector ID
    if (task.zeebeTaskType) {
      const zType = task.zeebeTaskType.toLowerCase()
      if (zType.includes(entry.id.toLowerCase())) score = Math.max(score, 90)
    }

    // Bonus: called element processId matches catalogue id pattern
    if (task.zeebeCalledElement) {
      const ce = task.zeebeCalledElement.toLowerCase()
      if (ce.includes(entry.id.toLowerCase())) score = Math.max(score, 92)
    }

    return { entry, score }
  }).filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)

  const best = scored[0] ?? null
  const confidence = best?.score ?? 0

  const suggestion: MatchResult['suggestion'] =
    confidence >= 70 ? 'link'
    : confidence >= 35 ? 'review'
    : 'new'

  return {
    taskId:        task.id,
    taskName:      task.name,
    taskType:      task.type,
    zeebeTaskType: task.zeebeTaskType,
    bestMatch:     best?.entry ?? null,
    confidence,
    allMatches:    scored.slice(0, 5),
    suggestion,
  }
}

// ── Analyse a full parsed process ─────────────────────────────────────────────
export function analyseProcess(parsed: ParsedProcess): TaxonomyReport {
  const matches = parsed.tasks.map(matchTask)

  const linked    = matches.filter(m => m.suggestion === 'link').length
  const review    = matches.filter(m => m.suggestion === 'review').length
  const newC      = matches.filter(m => m.suggestion === 'new').length
  const skipped   = matches.filter(m => m.suggestion === 'skip').length
  const workTasks = matches.filter(m => m.suggestion !== 'skip').length

  // Detect SP IDs matched by more than one task (potential duplicates in BPMN)
  const spCount: Record<string, number> = {}
  matches.forEach(m => {
    if (m.bestMatch && m.suggestion === 'link') {
      spCount[m.bestMatch.id] = (spCount[m.bestMatch.id] ?? 0) + 1
    }
  })
  const potentialDuplicateSPs = Object.entries(spCount)
    .filter(([, c]) => c > 1)
    .map(([id]) => id)

  return {
    processId:   parsed.id,
    processName: parsed.name ?? parsed.fileName,
    fileName:    parsed.fileName,
    analysedAt:  new Date().toISOString(),
    totalTasks:  parsed.tasks.length,
    workTasks,
    matches,
    summary: { linked, review, newCandidates: newC, skipped },
    potentialDuplicateSPs,
  }
}
