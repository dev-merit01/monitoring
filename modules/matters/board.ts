import { z } from 'zod'
import { additionalExamples } from './examples'
import { activePack, configFor, parseCustomValues } from './config'
import {
  check,
  ensure,
  identity,
  isHead,
  isOwner,
} from '../../packages/shared/identity'
import type { State } from '../../packages/shared'

export const origins = [
  'Board',
  'Committee',
  'Ministry',
  'EXCO',
  'Audit',
  'Other',
] as const
export const audiences = [
  'Board only',
  'Audit & Risk Committee',
  'Finance Committee',
  'People Committee',
] as const
export const risks = ['Low', 'Medium', 'High'] as const
export const priorities = ['Routine', 'Important', 'Urgent'] as const
type History = {
  at?: string
  file?: import('../../packages/shared/evidence').EvidenceFile
  progress?: number
  date: string
  by: string
  event: string
  note: string
  evidence?: string
  previousDue?: string
  revisedDue?: string
}
export type BoardAction = {
  progress?: number
  id: string
  title: string
  owner: string
  originalDue: string
  due: string
  means: string
  contributors: string
  dependency: string
  status: 'Open' | 'In progress' | 'Pending verification' | 'Closed'
  version: number
  schedule: number
  history: History[]
}
export type Matter = {
  matter?: string
  closureApproval?: boolean
  closureMinute?: string
  minutesVersion?: number
  configVersion?: number
  customValues?: Record<string, string | number>
  id: string
  title: string
  origin: (typeof origins)[number]
  audience: (typeof audiences)[number]
  meeting: string
  minute: string
  date: string
  resolution: string
  expectation: string
  risk: (typeof risks)[number]
  priority: (typeof priorities)[number]
  indicator: string
  linked: string
  status: 'Open' | 'Awaiting closure' | 'Closed'
  actions: BoardAction[]
  history: History[]
}
const all = [
  'reviewer',
  'manager',
  'chair',
  'secretary',
  'auditor',
  'executive',
  'ceo',
]
export function canBoard(actor: string) {
  return (
    all.includes(actor) || actor === 'member' || isOwner(actor) || isHead(actor)
  )
}
export function boardScope(s: State, actor: string): Matter[] {
  if (!canBoard(actor)) return []
  if (all.includes(actor)) return structuredClone(s.matters)
  if (actor === 'member')
    return structuredClone(
      s.matters.filter((m) => m.audience === 'Audit & Risk Committee'),
    )
  // Assigned departments see their own actions and the originating instruction.
  // Previous owners' comments and evidence do not follow a cross-department transfer.
  const dept = identity(actor).dept
  return s.matters.flatMap((m) => {
    const actions = m.actions
      .filter((a) => identity(a.owner).dept === dept)
      .map((a) => {
        const start = a.history.map((e) => e.event).lastIndexOf('Reassigned')
        return { ...a, history: a.history.slice(Math.max(start, 0)) }
      })
    return actions.length
      ? [structuredClone({ ...m, actions, history: [], linked: '' })]
      : []
  })
}
export const overdue = (a: BoardAction, date: string) =>
  a.status !== 'Closed' && a.due < date
export function boardTasks(s: State) {
  const tasks: {
    id: string
    owner: string
    due: string
    title: string
    version: number
  }[] = []
  for (const m of s.matters) {
    if (m.status === 'Closed') continue
    if (m.status === 'Awaiting closure') {
      tasks.push({
        id: 'board:' + m.id,
        owner: m.closureApproval?'secretary':'chair',
        due: m.history.at(-1)!.date,
        title: (m.closureApproval?'Record closing minute · ':'Decide closure · ') + m.id,
        version: m.history.length,
      })
      continue
    }
    for (const a of m.actions) {
      if (a.status === 'Closed') continue
      const proof = a.status === 'Pending verification'
      tasks.push({
        id: 'board:' + a.id,
        owner: proof ? 'reviewer' : a.owner,
        due: a.due,
        title: (proof ? 'Verify · ' : '') + a.title,
        version: a.schedule,
      })
    }
  }
  return tasks
}
const short = z.string().trim().min(2).max(120)
const detail = z.string().trim().min(2).max(600)
const optional = z.string().trim().max(160).default('')
const day = z.iso.date()
const assignment = z.strictObject({
  title: short,
  owner: short,
  due: day,
  means: short,
  contributors: optional,
  dependency: optional,
})
const base = { type: z.literal('board') }
const key = { ...base, id: short }
const step = {
  ...key,
  action: short,
  version: z.number().int().positive(),
  note: detail,
}
const schema = z.discriminatedUnion('op', [
  z.strictObject({
    ...base,
    op: z.literal('create'),
    minutesVersion: z.int().positive().optional(),
    matter: detail.optional(),
    title: short.optional(),
    origin: z.enum(origins),
    date: day,
    meeting: short,
    minute: short,
    audience: z.enum(audiences),
    resolution: detail,
    expectation: detail,
    risk: z.enum(risks),
    priority: z.enum(priorities),
    indicator: optional,
    linked: optional,
    customValues: z
      .record(z.string(), z.union([z.string().max(450), z.number().finite()]))
      .optional(),
    actions: z.array(assignment).min(1).max(8),
  }),
  z.strictObject({ ...key, op: z.literal('recordClosure'), reference:short,note:detail }),
  z.strictObject({ ...key, op: z.literal('close'), note: detail }),
  z.strictObject({ ...step, op: z.literal('progress'), progress: z.int().min(0).max(99).optional() }),
  z.strictObject({ ...step, op: z.literal('submit'), evidence: detail }),
  z.strictObject({ ...step, op: z.literal('verify'), accept: z.boolean() }),
  z.strictObject({ ...step, op: z.literal('defer'), due: day }),
  z.strictObject({ ...step, op: z.literal('reassign'), owner: short }),
  z.strictObject({ ...step, op: z.literal('reopen') }),
])
type Assigned = z.input<typeof assignment>
function makeAction(id: string, slot: number, a: Assigned): BoardAction {
  const v = assignment.parse(a)
  check(isOwner(v.owner), 'Choose a departmental data owner.')
  return {
    ...v,
    id: id + '-' + slot,
    originalDue: v.due,
    status: 'Open',
    version: 1,
    schedule: 1,
    history: [],
  }
}
export function boardCommand(s: State, actor: string, raw: unknown) {
  const parsed = schema.safeParse(raw)
  ensure(
    parsed.success,
    'Complete the Board record with valid dates, details and references.',
  )
  const c = parsed.data
  const stamp = (event: string, note: string): History => ({
    event,
    note,
    by: actor,
    date: s.date,
    at: new Date().toISOString(),
  })
  if (c.op === 'create') {
    check(actor === 'secretary')
    const title = c.matter ?? c.title
    ensure(title, 'Enter the matter at hand.')
    if (c.minutesVersion !== undefined)
      ensure(
        s.minutes?.some(
          (v) =>
            v.version === c.minutesVersion &&
            v.meeting === c.meeting &&
            v.date === c.date &&
            v.audience === c.audience,
        ),
        'The selected minutes must match the meeting, date and audience.',
      )
    ensure(c.date <= s.date, 'The meeting must have taken place.')
    ensure(!c.indicator, 'Indicator linking is unavailable for new records.')
    ensure(
      !s.matters.some(
        (m) =>
          m.minute.toLowerCase() === c.minute.toLowerCase() &&
          m.date === c.date &&
          m.meeting.toLowerCase() === c.meeting.toLowerCase(),
      ),
      'This minute has already been recorded.',
    )
    const pack = activePack(s)
    const values = parseCustomValues(pack, c.customValues ?? {})
    const prefix = pack.prefix + '-' + c.date.slice(0, 4) + '-'
    const sequence =
      Math.max(
        0,
        ...s.matters
          .filter((m) => m.id.startsWith(prefix))
          .map((m) => Number(m.id.slice(prefix.length)) || 0),
      ) + 1
    const id = prefix + String(sequence).padStart(3, '0')
    const { type, op, actions, ...record } = c
    const assignments = actions.map((a, i) => {
      ensure(a.due >= c.date, 'Deadlines cannot precede the meeting.')
      return makeAction(id, i + 1, a)
    })
    s.matters.unshift({
      ...record,
      title,
      id,
      customValues: values,
      configVersion: configFor(s).active,
      actions: assignments,
      status: 'Open',
      history: [stamp('Recorded', c.minute)],
    })
    return
  }
  const m = s.matters.find((x) => x.id === c.id)
  check(m && canBoard(actor))
  if(c.op==='recordClosure'){
    check(actor==='secretary')
    ensure(m.status==='Awaiting closure'&&m.closureApproval,'The Chair must approve closure first.')
    m.closureMinute=c.reference
    m.status='Closed'
    delete m.closureApproval
    m.history.push(stamp('Closure recorded by Secretariat',c.reference+' · '+c.note))
    return
  }
  if (c.op === 'close') {
    ensure(!m.closureApproval,'Closure already approved.')
    check(actor === 'chair')
    ensure(
      m.status === 'Awaiting closure' &&
        m.actions.length > 0 &&
        m.actions.every(
          (a) =>
            a.status === 'Closed' && a.history.at(-1)?.event === 'Verified',
        ),
      'Verify all actions before recording closure.',
    )
    // A change of role cannot turn the submitter of the final proof into
    // the authority approving their own action.
    check(
      m.actions.every(
        (a) => identity(a.owner).person !== identity(actor).person,
      ),
    )
    m.history.push(stamp('Chair approved closure', c.note))
    m.closureApproval=true
    return
  }
  const a = m.actions.find((a) => a.id === c.action)
  check(a)
  const claimant = c.op === 'submit' || c.op === 'progress'
  check(
    claimant
      ? actor === a.owner
      : c.op === 'verify'
        ? actor === 'reviewer'
        : actor === 'chair',
  )
  ensure(a.version === c.version, 'This action has changed. Review it again.')
  const pending = a.status === 'Pending verification'
  const editable =
    (a.status === 'Open' || a.status === 'In progress') && m.status === 'Open'
  switch (c.op) {
    case 'progress':
      ensure(editable, 'Only outstanding work can receive updates.')
      if (c.progress !== undefined) a.progress = c.progress
      a.history.push({ ...stamp('Management update', c.note), ...(c.progress !== undefined && {progress: c.progress}) })
      a.status = 'In progress'
      break
    case 'submit':
      ensure(
        editable,
        'Only outstanding work can be submitted for verification.',
      )
      a.history.push({
        ...stamp('Proof submitted', c.note),
        evidence: c.evidence,
      })
      a.status = 'Pending verification'
      a.schedule++
      break
    case 'verify': {
      const proof = a.history.at(-1)
      ensure(
        m.status === 'Open' &&
          pending &&
          proof?.event === 'Proof submitted' &&
          proof.evidence,
        'Proof must be submitted before verification.',
      )
      check(
        identity(proof.by).person !== identity(actor).person &&
          identity(a.owner).person !== identity(actor).person,
      )
      a.history.push(stamp(c.accept ? 'Verified' : 'Returned', c.note))
      a.status = c.accept ? 'Closed' : 'In progress'
      a.schedule++
      if (m.actions.every((x) => x.status === 'Closed')) {
        m.status = 'Awaiting closure'
        m.history.push(
          stamp(
            'Verification complete',
            'All submitted actions verified. Chair decision required.',
          ),
        )
      }
      break
    }
    case 'defer':
      ensure(
        editable && c.due > a.due && c.due > s.date,
        'Set a future deadline later than the current one.',
      )
      a.history.push({
        ...stamp('Deferral approved', c.note),
        previousDue: a.due,
        revisedDue: c.due,
      })
      a.due = c.due
      a.schedule++
      break
    case 'reassign':
      ensure(editable, 'Only outstanding work can be reassigned.')
      check(isOwner(c.owner))
      ensure(
        identity(c.owner).person !== identity(a.owner).person,
        'Choose a different person.',
      )
      a.history.push(
        stamp(
          'Reassigned',
          identity(a.owner).name +
            ' to ' +
            identity(c.owner).name +
            '. ' +
            c.note,
        ),
      )
      a.owner = c.owner
      a.status = 'Open'
      a.schedule++
      break
    case 'reopen':
      ensure(a.status === 'Closed', 'Only a verified action can be reopened.')
      a.history.push(stamp('Reopened', c.note))
      a.status = 'In progress'
      a.schedule++
      m.status = 'Open'
      delete m.closureApproval
      delete m.closureMinute
      m.history.push(stamp('Action reopened', a.id + '. ' + c.note))
      break
  }
  a.version++
}
export function initialBoard(): Matter[] {
  const history = (date: string, note: string): History[] => [
    { by: 'secretary', date, event: 'Recorded', note },
  ]
  return [
    {
      id: 'MA-003',
      title: 'Close the training evidence gap',
      origin: 'Board',
      audience: 'Audit & Risk Committee',
      meeting: 'Quarterly Board review',
      minute: 'BR 18/06',
      date: '2026-06-18',
      resolution:
        'Reconcile the training register with approved payments and confirm which programmes took place.',
      expectation:
        'Confirm the programme count independently of attendance and cost.',
      risk: 'High',
      priority: 'Urgent',
      indicator: 'OP1.6',
      linked: 'Training count discrepancy',
      status: 'Open',
      history: history('2026-06-18', 'BR 18/06'),
      actions: [
        makeAction('MA-003', 1, {
          title: 'Reconcile the training register',
          owner: 'hr',
          due: '2026-07-03',
          means: 'Dated roster with duplicate sessions marked',
          contributors: 'Training coordinators',
          dependency: 'Signed attendance sheets',
        }),
        makeAction('MA-003', 2, {
          title: 'Confirm programme payments',
          owner: 'finance',
          due: '2026-07-10',
          means: 'Ledger extract matched to the programme list',
          dependency: 'Approved payment schedule',
        }),
      ],
    },
    {
      id: 'MA-002',
      title: 'Set the audience survey timetable',
      origin: 'Committee',
      audience: 'Audit & Risk Committee',
      meeting: 'Research oversight',
      date: '2026-06-15',
      minute: 'RO 11/06',
      risk: 'Medium',
      priority: 'Important',
      resolution:
        'Document the fieldwork window and sample selection for the audience survey.',
      expectation:
        'An approved measurement plan and an independent report date.',
      indicator: 'OC2.2',
      linked: 'Audience research plan',
      status: 'Open',
      history: history('2026-06-15', 'RO 11/06'),
      actions: [
        makeAction('MA-002', 1, {
          title: 'Approve the fieldwork schedule',
          owner: 'research',
          due: '2026-07-27',
          means: 'Signed survey plan',
        }),
      ],
    },
    {
      id: 'MA-001',
      title: 'Reconcile licensing benchmarks',
      origin: 'Audit',
      audience: 'Board only',
      meeting: 'Audit follow-up',
      date: '2026-06-05',
      minute: 'AF 04/06',
      risk: 'High',
      priority: 'Important',
      resolution:
        'Document the authority for the licensing income target before the next return.',
      expectation: 'A dated target comparison with approval references.',
      indicator: 'OP1.1',
      linked: 'Licensing target discrepancy',
      status: 'Open',
      history: history('2026-06-05', 'AF 04/06'),
      actions: [
        makeAction('MA-001', 1, {
          title: 'Compare signed and registered targets',
          owner: 'finance',
          due: '2026-07-15',
          means: 'Signed schedule and benchmark note',
        }),
      ],
    },
    ...additionalExamples(),
  ]
}
