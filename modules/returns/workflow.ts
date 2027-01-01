import { z } from 'zod'
import {
  check,
  departments,
  ensure,
  identity,
  isHead,
  roster,
  reportsTo,
  isOwner,
  isTechnicalChief,
  engineeringUnits,
  observesDepartment,
  readsBoardReports,
} from '../../packages/shared/identity'
import type { State } from '../../packages/shared'

const short = z.string().trim().min(1).max(160)
const narrative = z.string().trim().min(1).max(4000)
const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
const base = { type: z.literal('departmentUpdate') }
const templateSchema = z.strictObject({
  name: short,
  title: short,
  instructions: narrative,
  days: z.int().min(0).max(365),
})
export type RequestTemplate = z.infer<typeof templateSchema>
const schema = z.discriminatedUnion('op', [
  z.strictObject({
    ...base,
    op: z.literal('delegate'),
    id: short,
    assignee: short,
    due: z.iso.date(),
    instructions: narrative,
  }),
  z.strictObject({ ...base, op: z.literal('decideEscalation'), id: short, note: narrative }),
  z.strictObject({
    ...base,
    op: z.literal('escalate'),
    id: short,
    recipient: short,
    note: narrative,
  }),
  z.strictObject({
    ...base,
    op: z.literal('followUp'),
    fromQueue: z.literal(true).optional(),
    id: short,
    note: narrative,
  }),
  z.strictObject({
    ...base,
    op: z.literal('templates'),
    templates: z
      .array(templateSchema)
      .max(20)
      .refine(
        (list) =>
          new Set(list.map((t) => t.name.toLowerCase())).size === list.length,
        'Use a different name for each template.',
      ),
  }),
  z.strictObject({
    ...base,
    op: z.literal('request'),
    department: z.enum(departments),
    title: short,
    instructions: narrative,
    period,
    due: z.iso.date(),
  }),
  z.strictObject({
    ...base,
    op: z.literal('submit'),
    id: short,
    results: narrative,
    evidence: narrative,
  }),
  z.strictObject({
    ...base,
    op: z.literal('review'),
    fromQueue: z.literal(true).optional(),
    id: short,
    accept: z.boolean(),
    note: narrative,
  }),
  z.strictObject({ ...base, op: z.literal('report'), period }),
])
type Attempt = {
  file?: import('../../packages/shared/evidence').EvidenceFile
  results: string
  evidence: string
  by: string
  date: string
  managerReview?: { by: string; date: string; timestamp?: string; accept: boolean; note: string }
  review?: { by: string; date: string; timestamp?: string; accept: boolean; note: string }
}
export interface Update {
  id: string
  department: string
  title: string
  instructions: string
  period: string
  due: string
  by: string
  date: string
  status: 'Requested' | 'Manager review' | 'Submitted' | 'Returned' | 'Verified'
  owner?: string
  assignments?: {
    assignee: string
    by: string
    due: string
    instructions: string
    date: string
    round: number
    reply?: { file?: import('../../packages/shared/evidence').EvidenceFile; results: string; evidence: string; date: string }
  }[]
  escalations?: { decision?: {by:string;date:string;note:string}; recipient: string; by: string; date: string; note: string }[]
  followUps?: { by: string; date: string; timestamp?: string; note: string }[]
  attempts: Attempt[]
}
export interface BoardReport {
  id: string
  period: string
  date: string
  by: string
  rows: {
    id: string
    department: string
    title: string
    results: string
    evidence: string
    reviewer: string
    note: string
  }[]
  outstanding: {
    department: string
    title: string
    status: Update['status']
    owner?: string
    due?: string
  }[]
}
export interface Reporting {
  templates?: RequestTemplate[]
  requests: Update[]
  reports: BoardReport[]
}
export const departmentHead = (dept: string) =>
  Object.values(roster).find((p) => p.dept === dept && isHead(p.id))!
export const delegates = (dept: string) =>
  Object.values(roster).filter(
    (p) => p.dept === dept && (isOwner(p.id) || isTechnicalChief(p.id)),
  )
export const escalationContacts = (dept: string) =>
  Object.values(roster).filter(
    (p) =>
      (p.dept === dept && p.id.startsWith('director-')) ||
      (engineeringUnits.some((d) => d === dept) && p.id === 'oversea'),
  )
export const currentEscalation = (item: Update) => {
  const last=item.escalations?.at(-1)
  return item.status !== 'Verified' && last && !last.decision ? last : undefined
}
export function returnEscalationTargets(item:Update, actor:string){
  const head=departmentHead(item.department)
  if(actor==='manager' || actor===head.id) {
    const contacts=escalationContacts(item.department)
    return contacts.length ? contacts : [roster.coo]
  }
  if(currentEscalation(item)?.recipient!==actor)return []
  const lead=reportsTo(actor)
  return lead && ['coo','ceo'].includes(lead.id)?[lead]:[]
}
export const activeAssignments = (item: Update) =>
  (item.assignments ?? []).filter((a) => a.round === item.attempts.length)
export const openForReply = (item: Update) =>
  item.status === 'Requested' || item.status === 'Returned'
export function canRespond(item: Update, actor: string) {
  if (!openForReply(item)) return false
  const tasks = activeAssignments(item)
  return tasks.length
    ? tasks.some((a) => a.assignee === actor && !a.reply)
    : departmentHead(item.department).id === actor
}
export const isME = (actor: string) =>
  actor === 'manager' || actor === 'reviewer' || actor === 'admin'
export const canUseReturns = (actor: string) =>
  isME(actor) ||
  isHead(actor) ||
  isOwner(actor) ||
  observesDepartment(actor) ||
  readsBoardReports(actor) ||
  actor === 'oversea'
export function reportingScope(state: State, actor: string): Reporting {
  const data = state.reporting ?? { requests: [], reports: [] }
  if (actor === 'oversea')
    return {
      requests: data.requests.filter((r) =>
        engineeringUnits.some((d) => d === r.department),
      ),
      reports: [],
    }
  if (actor === 'manager') return data
  if (isME(actor) || readsBoardReports(actor)) return { requests: data.requests, reports: data.reports }
  return {
    requests:
      isHead(actor) || observesDepartment(actor)
        ? data.requests.filter(
            (item) => item.department === identity(actor).dept,
          )
        : data.requests.filter((r) =>
            r.assignments?.some((a) => a.assignee === actor) || currentEscalation(r)?.recipient === actor,
          ),
    reports: readsBoardReports(actor) ? data.reports : [],
  }
}
export function parseUpdate(raw: unknown) {
  const parsed = schema.safeParse(raw)
  ensure(
    parsed.success,
    'Complete the required fields with valid dates and text.',
  )
  return parsed.data
}
export function departmentUpdate(state: State, actor: string, raw: unknown) {
  const c = parseUpdate(raw)
  const data = (state.reporting ??= { requests: [], reports: [] })
  if (c.op === 'templates') {
    check(actor === 'manager')
    data.templates = c.templates
    return
  }
  if (c.op === 'request') {
    check(actor === 'manager')
    ensure(
      c.due >= state.date,
      'Choose a deadline on or after the workspace date.',
    )
    const { department, title, instructions, period, due } = c
    data.requests.push({
      id: 'RET-' + (data.requests.length + 1),
      department,
      title,
      instructions,
      period,
      due,
      by: actor,
      date: state.date,
      owner: departmentHead(department).id,
      status: 'Requested',
      attempts: [],
    })
    return
  }
  if (c.op === 'report') {
    check(isME(actor))
    const items = data.requests.filter((item) => item.period === c.period)
    const rows: BoardReport['rows'] = []
    const outstanding: BoardReport['outstanding'] = []
    for (const item of items) {
      const last = item.attempts.at(-1)
      if (item.status === 'Verified' && last?.review?.accept) {
        rows.push({
          id: item.id,
          department: item.department,
          title: item.title,
          results: last.results,
          evidence: last.evidence,
          reviewer: last.review.by,
          note: last.review.note,
        })
      } else
        outstanding.push({
          department: item.department,
          title: item.title,
          status: item.status,
          owner: item.owner ?? departmentHead(item.department).id,
          due: item.due,
        })
    }
    ensure(rows.length, 'Verify at least one result for this period first.')
    data.reports.push({
      id: 'BR-' + (data.reports.length + 1),
      period: c.period,
      by: actor,
      date: state.date,
      rows,
      outstanding,
    })
    return
  }
  const item = data.requests.find((item) => item.id === c.id)
  if (c.op === 'followUp') {
    check(actor === 'manager' && item)
    ensure(item.status !== 'Verified', 'This update has already been verified.')
    ;(item.followUps ??= []).push({ ...(c.fromQueue && { timestamp: new Date().toISOString() }), by: actor, date: state.date, note: c.note })
    return
  }
  check(item)
  if(c.op==='decideEscalation'){
    const escalation=currentEscalation(item);check(escalation && escalation.recipient===actor);escalation.decision={by:actor,date:state.date,note:c.note};return
  }
  if (c.op === 'escalate') {
    check(
      returnEscalationTargets(item,actor).some((p) => p.id === c.recipient),
    )
    ensure(item.status !== 'Verified', 'This request is complete.')
    ;(item.escalations ??= []).push({
      recipient: c.recipient,
      by: actor,
      date: state.date,
      note: c.note,
    })
    return
  }
  if (c.op === 'delegate') {
    check(
      actor === departmentHead(item.department).id &&
        delegates(item.department).some((p) => p.id === c.assignee),
    )
    ensure(openForReply(item), 'This request is no longer open for delegation.')
    ensure(
      c.due >= state.date &&
        c.due <= (item.due < state.date ? state.date : item.due),
      'Choose an internal deadline within the remaining response period.',
    )
    ensure(
      !activeAssignments(item).some((a) => a.assignee === c.assignee),
      'This person already has a task for this response.',
    )
    ;(item.assignments ??= []).push({
      assignee: c.assignee,
      by: actor,
      date: state.date,
      due: c.due,
      instructions: c.instructions,
      round: item.attempts.length,
    })
    return
  }
  if (c.op === 'submit') {
    check(canRespond(item, actor))
    const tasks = activeAssignments(item)
    const task = tasks.find((a) => a.assignee === actor)
    let { results, evidence } = c
    if (task) {
      task.reply = { results, evidence, date: state.date }
      if (tasks.some((a) => !a.reply)) return
      if (tasks.length > 1) {
        results = tasks
          .map((a) => identity(a.assignee).name + ' · ' + a.reply!.results)
          .join('\n')
        evidence = tasks
          .map((a) => identity(a.assignee).name + ' · ' + a.reply!.evidence)
          .join('\n')
      }
    }
    item.attempts.push({ results, evidence, by: actor, date: state.date })
    item.status = task ? 'Manager review' : 'Submitted'
  } else if (isHead(actor)) {
    check(
      item.department === identity(actor).dept &&
        item.status === 'Manager review',
    )
    const last = item.attempts.at(-1)
    ensure(
      item.status === 'Manager review' && last && !last.managerReview,
      'Select a submission awaiting manager review.',
    )
    check(identity(actor).person !== identity(last.by).person)
    last.managerReview = {
      ...(c.fromQueue && { timestamp: new Date().toISOString() }),
      by: actor,
      date: state.date,
      accept: c.accept,
      note: c.note,
    }
    item.status = c.accept ? 'Submitted' : 'Returned'
  } else {
    check(isME(actor) && item)
    const last = item.attempts.at(-1)
    ensure(
      item.status === 'Submitted' && last && !last.review,
      'Select a submission waiting for verification.',
    )
    check(identity(actor).person !== identity(last.by).person)
    last.review = {
      ...(c.fromQueue && { timestamp: new Date().toISOString() }),
      by: actor,
      date: state.date,
      note: c.note,
      accept: c.accept,
    }
    item.status = c.accept ? 'Verified' : 'Returned'
  }
}
