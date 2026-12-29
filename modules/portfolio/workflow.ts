import type { EvidenceFile } from '../../packages/shared/evidence'
import { z } from 'zod'
import type { State } from '../../packages/shared'
import {
  check,
  ensure,
  identity,
  isHead,
  isOwner,
  isTechnicalChief,
} from '../../packages/shared/identity'
import { boardScope } from '../matters/board'

export const sourceChoices = ['Operational / Field Report', 'Executive / Board Meeting', 'Departmental Meeting', 'External / Regulatory'] as const
export const sources = [
  ...sourceChoices,
  'Incident',
  'Field visit',
  'Audit',
  'Complaint',
  'Meeting',
  'Operations',
] as const
export const priorities = ['Low', 'Normal', 'High', 'Urgent'] as const
export function milestonesVerified(p:Project) {
  return p.milestones.length > 0 && p.milestones.every(m=>m.status==='Verified')
}
export const portfolioToday = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Harare',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
type Event = {
  timestamp?: string
  by: string
  date: string
  action: string
  note: string
  file?: EvidenceFile
}
type RecordBase = { id: string; title: string; owner: string; contact?:string; history: Event[] }
export interface Issue extends RecordBase {
  province?:string; directorate?:string; category?:string; site?:string; cause?:string; plan?:string
  source: (typeof sources)[number]
  priority: (typeof priorities)[number]
  severityConfirmation?: "Proposed" | "Confirmed"
  reference: string
  description: string
  reporter: string
  opened: string
  dueTime?: string
  due: string
  status: 'Open' | 'In progress' | 'Awaiting verification' | 'Resolved'
  resolved?: string
  escalatedTo?: string
  projectId?: string
  proposals: string[]
  reopens: number
}
export interface Project extends RecordBase {
  pillar?:string; province?:string; sites?:string; progress?:number; health?:string
  sponsor: string
  author: string
  scope: string
  output: string
  outcome: string
  start: string
  end: string
  currency: string
  budget: number
  spend: number
  indicator: string
  unit: string
  baseline: number
  target: number
  period: string
  status: 'Proposed' | 'Active' | 'Rejected' | 'Completed'
  actuals: { value: number; evidence: string; date: string; by: string }[]
  milestones: {
    id: string
    title: string
    owner: string
    due: string
    weight?: number
    returned?: boolean
    phase?:string
    status: 'Assigned' | 'Submitted' | 'Verified'
    evidence?: string
  }[]
}
export interface Portfolio {
  activitiesSeeded?:boolean
  issues: Issue[]
  projects: Project[]
  boardLinks: { matter: string; project: string }[]
}
export const emptyPortfolio = (): Portfolio => ({
  issues: [],
  projects: [],
  boardLinks: [],
})
export const oversight = (a: string) =>
  ['manager', 'reviewer', 'ceo', 'coo', 'auditor'].includes(a)
export const participates = (a: string) =>
  oversight(a) ||
  isHead(a) ||
  isOwner(a) ||
  isTechnicalChief(a) ||
  ['secretary', 'chair'].includes(a) ||
  a.startsWith('director-')
export const canWork = (actor: string) =>
  actor !== 'auditor' && participates(actor)
export const supervises = (a: string, owner: string) =>
  ['manager', 'reviewer'].includes(a) ||
  (isHead(a) && identity(a).dept === identity(owner).dept)
export const confirmsSeverity = (actor: string, owner: string) =>
  actor === 'manager' || (isHead(actor) && identity(actor).dept === identity(owner).dept)
export function milestoneWeights(project: Project) {
  const specified = project.milestones.reduce((sum, m) => sum + (m.weight ?? 0), 0)
  const unweighted = project.milestones.filter(m => m.weight === undefined).length
  return project.milestones.map(m => m.weight ?? (100 - specified) / unweighted)
}
export const canAssign = (a: string, owner: string) =>
  canWork(owner) && (a === owner || supervises(a, owner))
export const canSponsor = (a: string) =>
  isHead(a) ||
  ['ceo', 'coo', 'manager'].includes(a) ||
  a.startsWith('director-')
const sameDept = (a: string, b: string) =>
  identity(a).dept !== 'Corporate' && identity(a).dept === identity(b).dept
const visibleIssue = (i: Issue, a: string) =>
  oversight(a) ||
  [i.reporter, i.owner, i.escalatedTo].includes(a) ||
  (isHead(a) && sameDept(a, i.owner))
const visibleProject = (p: Project, a: string) =>
  oversight(a) ||
  [p.author, p.owner, p.sponsor].includes(a) ||
  p.milestones.some((m) => m.owner === a) ||
  (isHead(a) && sameDept(a, p.owner))
export function portfolioScope(s: State, a: string): Portfolio {
  const data = s.portfolio ?? emptyPortfolio()
  const projects = data.projects.filter((p) => visibleProject(p, a))
  const ids = new Set(projects.map((p) => p.id))
  const issues = data.issues
    .filter((i) => visibleIssue(i, a))
    .map((i) => ({
      ...i,
      projectId: i.projectId && ids.has(i.projectId) ? i.projectId : undefined,
      proposals: i.proposals.filter((id) => ids.has(id)),
    }))
  const board = new Set(boardScope(s, a).map((m) => m.id))
  return {
    issues,
    projects,
    boardLinks: data.boardLinks.filter(
      (l) => ids.has(l.project) && board.has(l.matter),
    ),
  }
}
const str = z.string().trim().min(1).max(1000),
  title = z.string().trim().min(1).max(150),
  date = z.iso.date(),
  num = z.number().finite()
const money = num.min(0).max(1e12)
const base = { type: z.literal('portfolio') },
  key = { ...base, id: title }
const schema = z.discriminatedUnion('op', [
  z.strictObject({
    ...base,
    op: z.literal('issue'),
    title,
    province:title.optional(), contact:z.string().trim().max(150).optional(), directorate:title.optional(), category:title.optional(), site:title.optional(), cause:z.string().trim().max(1000).optional(), plan:str.optional(),
    description: str,
    source: z.enum(sources),
    reference: z.string().trim().max(150),
    priority: z.enum(priorities),
    owner: title,
    dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    due: date,
  }),
  z.strictObject({
    ...key,
    op: z.enum(['start', 'submit', 'resolve', 'return', 'reopen']),
    note: str,
  }),
  z.strictObject({
    ...key,
    op: z.literal('escalate'),
    recipient: title,
    note: str,
  }),
  z.strictObject({
    ...base,
    op: z.literal('propose'),
    title,
    owner: title,
    sponsor: title,
    scope: str,
    output: str,
    outcome: str,
    start: date,
    end: date,
    currency: z.enum(['USD', 'ZWG']),
    contact:z.string().trim().max(150).optional(), budget: money, pillar:title.optional(), province:title.optional(), sites:z.string().trim().max(1000).optional(),
    indicator: title,
    unit: title,
    baseline: num,
    target: num,
    period: title,
    sourceId: title.optional(),
  }),
  z.strictObject({
    ...key,
    op: z.enum(['approve', 'reject', 'complete']),
    note: str,
  }),
  z.strictObject({ ...key, op: z.literal('link'), projectId: title }),
  z.strictObject({
    ...key,
    op: z.literal('milestone'),
    weight: z.number().positive().max(100).optional(),
    title,
    owner: title,
    due: date,
  }),
  z.strictObject({
    ...key,
    op: z.enum(['deliver', 'verify', 'revise']),
    milestone: title,
    note: str,
  }),
  z.strictObject({...key,op:z.literal('health'),expenditure:money.optional(),health:z.enum(['On Track','Delayed','Critical','Completed']),progress:z.number().int().min(0).max(100),note:str}),
  z.strictObject({...key,op:z.literal('incidentPlan'),cause:str,plan:str,note:str}),
  z.strictObject({...key,op:z.literal('severity'),priority:z.enum(priorities),note:str}),
  z.strictObject({ ...key, op: z.literal('spend'), value: money, note: str }),
  z.strictObject({ ...key, op: z.literal('measure'), value: num, note: str }),
])
export function portfolioCommand(s: State, a: string, raw: unknown) {
  const parsed = schema.safeParse(raw)
  ensure(parsed.success, 'Check the required fields, amounts and dates.')
  const c = parsed.data
  check(canWork(a))
  const d = (s.portfolio ??= emptyPortfolio())
  const today = portfolioToday()
  const stamp = (action: string, note: string): Event => ({
    by: a,
    date: today,
    timestamp:new Date().toISOString(),
    action,
    note,
  })
  const findMatter = (id: string) => {
    const issue = d.issues.find((i) => i.id === id && visibleIssue(i, a))
    const board = boardScope(s, a).find((m) => m.id === id)
    check(issue || board)
    check(
      issue
        ? a === issue.owner || supervises(a, issue.owner)
        : ['secretary', 'manager'].includes(a),
    )
    return issue
  }
  if (c.op === 'issue') {
    check(canAssign(a, c.owner))
    ensure(
      !['Meeting', 'Executive / Board Meeting', 'Departmental Meeting'].includes(c.source) || !!c.reference,
      'Enter the meeting reference.',
    )
    d.issues.push({
      id: 'MA-' + String(d.issues.length + 1).padStart(4, '0'),
      title: c.title,
      province:c.province,contact:c.contact,directorate:c.directorate,category:c.category,site:c.site,cause:c.cause,plan:c.plan,
      description: c.description,
      source: c.source,
      reference: c.reference,
      priority: c.priority,
      severityConfirmation: confirmsSeverity(a,c.owner) ? "Confirmed" : "Proposed",
      owner: c.owner,
      reporter: a,
      opened: today,
      dueTime:c.dueTime, due: c.due,
      status: 'Open',
      proposals: [],
      reopens: 0,
      history: [stamp('Reported', '')],
    })
    return
  }
  if (c.op === 'propose') {
    check(canAssign(a, c.owner) && canSponsor(c.sponsor))
    check(
      identity(c.sponsor).person !== identity(a).person,
      'Select an independent sponsor.',
    )
    ensure(c.end >= c.start, 'End date must follow the start date.')
    const source = c.sourceId ? findMatter(c.sourceId) : undefined
    const id = 'PRJ-' + String(d.projects.length + 1).padStart(4, '0')
    const { type, op, sourceId, ...fields } = c
    d.projects.push({
      ...fields,
      id,
      author: a,
      status: 'Proposed',
      spend: 0,
      actuals: [],
      milestones: [],
      history: [stamp('Proposed', '')],
    })
    if (source) {
      source.proposals.push(id)
      source.history.push(stamp('Project proposed', ''))
    } else if (sourceId) d.boardLinks.push({ matter: sourceId, project: id })
    return
  }
  if (c.op === 'link') {
    const p = d.projects.find(
      (p) => p.id === c.projectId && visibleProject(p, a),
    )
    check(p)
    ensure(p.status === 'Active', 'Choose an approved active project.')
    const issue = findMatter(c.id)
    if (issue) {
      issue.projectId = p.id
      issue.history.push(stamp('Project link updated', ''))
    } else if (
      !d.boardLinks.some((l) => l.matter === c.id && l.project === p.id)
    )
      d.boardLinks.push({ matter: c.id, project: p.id })
    return
  }
  if (
    ['start', 'submit', 'resolve', 'return', 'reopen', 'escalate','severity','incidentPlan'].includes(
      c.op,
    )
  ) {
    const i = d.issues.find((i) => i.id === c.id && visibleIssue(i, a))
    check(i)
    const owner = a === i.owner,
      review =
        supervises(a, i.owner) &&
        identity(a).person !== identity(i.owner).person
    switch (c.op) {
      case 'incidentPlan':
        check(owner || review);ensure(i.status!=='Resolved','Reopen before updating mitigation.');i.cause=c.cause;i.plan=c.plan;break
      case 'severity':
        check(confirmsSeverity(a,i.owner));ensure(i.status!=='Resolved','Reopen before changing severity.');i.priority=c.priority;i.severityConfirmation='Confirmed';break
      case 'start':
        check(owner)
        ensure(i.status === 'Open', 'Matter must be open.')
        i.status = 'In progress'
        break
      case 'submit':
        check(owner)
        ensure(
          ['Open', 'In progress'].includes(i.status),
          'Matter must be outstanding.',
        )
        i.status = 'Awaiting verification'
        break
      case 'resolve':
      case 'return':
        check(review)
        ensure(
          i.status === 'Awaiting verification',
          'Submit resolution evidence first.',
        )
        i.status = c.op === 'resolve' ? 'Resolved' : 'In progress'
        if (c.op === 'resolve') {
          i.resolved = today
          delete i.escalatedTo
        }
        break
      case 'reopen':
        check(review)
        ensure(i.status === 'Resolved', 'Matter must be resolved.')
        i.status = 'In progress'
        delete i.resolved
        i.reopens++
        break
      case 'escalate':
        check(owner || i.reporter === a || supervises(a, i.owner))
        ensure(i.status !== 'Resolved', 'Matter is resolved.')
        check((supervises(c.recipient, i.owner) || ['ceo','chair'].includes(c.recipient)) && c.recipient !== a)
        i.escalatedTo = c.recipient
        break
      default:
        throw Error('Unknown matter operation.')
    }
    i.history.push(stamp(c.op, c.op==='escalate' ? identity(c.recipient).name+' · '+c.note : c.op==='severity' ? c.priority+' · '+c.note : c.note))
    return
  }
  const p = d.projects.find((p) => p.id === c.id && visibleProject(p, a))
  check(p)
  switch (c.op) {
    case 'health':
      check(a === p.owner || supervises(a,p.owner))
      ensure(p.status === 'Active','Project must be active.')
      if (c.health === 'Completed') {
        check(a === p.sponsor)
        ensure(milestonesVerified(p) && c.progress === 100,'Verify all milestones and record 100% completion before acceptance.')
      }
      if (c.expenditure) {
        check(a===p.owner)
        ensure(p.spend+c.expenditure<=1e12,'Expenditure exceeds the supported total.')
        p.spend=Math.round((p.spend+c.expenditure)*100)/100
      }
      if(c.health==='Completed')p.status='Completed'
      p.health=c.health
      p.progress=c.progress
      break
    case 'approve':
    case 'reject':
      check(a === p.sponsor)
      ensure(p.status === 'Proposed', 'Proposal already decided.')
      p.status = c.op === 'approve' ? 'Active' : 'Rejected'
      break
    case 'complete':
      check(a === p.sponsor)
      ensure(
        p.status === 'Active' &&
          milestonesVerified(p),
        'Verify all milestones before acceptance.',
      )
      p.status = 'Completed'
      break
    case 'milestone':
      check(a === p.owner)
      ensure(
        p.status === 'Active' && c.due >= p.start && c.due <= p.end,
        'Choose a due date inside the approved project period.',
      )
      check(
        canWork(c.owner) &&
          (c.owner === a || sameDept(a, c.owner) || a === 'manager'),
      )
      const allocated=p.milestones.reduce((sum,m)=>sum+(m.weight??0),0)
      ensure(allocated+(c.weight??0)<=100 && (allocated+(c.weight??0)<100 || (c.weight!==undefined && p.milestones.every(m=>m.weight!==undefined))), 'Leave a positive share for each deliverable. Total weights cannot exceed 100%.')
      p.milestones.push({
        weight: c.weight,
        id: p.id + '-M' + (p.milestones.length + 1),
        title: c.title,
        owner: c.owner,
        due: c.due,
        status: 'Assigned',
      })
      break
    case 'deliver':
    case 'verify':
    case 'revise': {
      const m = p.milestones.find((m) => m.id === c.milestone)
      check(m)
      ensure(p.status === 'Active', 'Project must be active.')
      if (c.op === 'deliver') {
        check(a === m.owner)
        ensure(m.status === 'Assigned', 'Milestone already submitted.')
        m.evidence = c.note
        m.status = 'Submitted'
        m.returned = false
      } else {
        check(
          (a === p.sponsor || a === 'reviewer' || a === 'manager') &&
            identity(a).person !== identity(m.owner).person,
        )
        ensure(m.status === 'Submitted', 'Submit evidence first.')
        m.status = c.op === 'verify' ? 'Verified' : 'Assigned'
        m.returned = c.op === 'revise'
      }
      break
    }
    case 'spend':
      check(a === p.owner)
      ensure(p.status === 'Active', 'Project must be active.')
      p.spend = c.value
      break
    case 'measure':
      check(a === p.owner || a === 'reviewer')
      ensure(
        p.status === 'Active' || p.status === 'Completed',
        'Approve the project first.',
      )
      p.actuals.push({ value: c.value, date: today, evidence: c.note, by: a })
      break
    default:
      throw Error('Unknown project operation.')
  }
  p.history.push(
    stamp(
      c.op,
      c.op==='health' ? c.health+' · '+c.progress+'% · '+(c.expenditure?p.currency+' '+c.expenditure+' expenditure · ':'')+c.note : 'milestone' in c
        ? c.milestone + ' · ' + c.note
        : 'value' in c
          ? c.value + ' · ' + c.note
          : 'note' in c
            ? c.note
            : c.title,
    ),
  )
}
