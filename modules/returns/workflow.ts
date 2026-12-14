import { z } from 'zod'
import {
  check,
  departments,
  ensure,
  identity,
  isHead,
  canSubmitReturn,
  isTechnicalChief,
  isTechnicalManager,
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
    op: z.literal('followUp'),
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
    id: short,
    accept: z.boolean(),
    note: narrative,
  }),
  z.strictObject({ ...base, op: z.literal('report'), period }),
])
type Attempt = {
  results: string
  evidence: string
  by: string
  date: string
  managerReview?: { by: string; date: string; accept: boolean; note: string }
  review?: { by: string; date: string; accept: boolean; note: string }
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
  followUps?: { by: string; date: string; note: string }[]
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
  outstanding: { department: string; title: string; status: Update['status'] }[]
}
export interface Reporting {
  templates?: RequestTemplate[]
  requests: Update[]
  reports: BoardReport[]
}
export const isME = (actor: string) =>
  actor === 'manager' || actor === 'reviewer'
export const canUseReturns = (actor: string) =>
  isME(actor) ||
  isHead(actor) ||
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
  if (isME(actor)) return { requests: data.requests, reports: data.reports }
  return {
    requests:
      isHead(actor) || observesDepartment(actor)
        ? data.requests.filter(
            (item) => item.department === identity(actor).dept,
          )
        : [],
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
    ;(item.followUps ??= []).push({ by: actor, date: state.date, note: c.note })
    return
  }
  if (c.op === 'submit') {
    check(
      item &&
        canSubmitReturn(actor) &&
        item.department === identity(actor).dept,
    )
    ensure(
      item.status === 'Requested' || item.status === 'Returned',
      'This request is no longer open for submission.',
    )
    item.attempts.push({
      results: c.results,
      evidence: c.evidence,
      by: actor,
      date: state.date,
    })
    item.status = isTechnicalChief(actor) ? 'Manager review' : 'Submitted'
  } else if (isTechnicalManager(actor)) {
    check(item && item.department === identity(actor).dept)
    const last = item.attempts.at(-1)
    ensure(
      item.status === 'Manager review' && last && !last.managerReview,
      'Select a submission awaiting manager review.',
    )
    check(identity(actor).person !== identity(last.by).person)
    last.managerReview = {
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
      by: actor,
      date: state.date,
      note: c.note,
      accept: c.accept,
    }
    item.status = c.accept ? 'Verified' : 'Returned'
  }
}
