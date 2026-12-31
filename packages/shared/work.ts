import { z } from 'zod'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import type { State } from './index'
import { check, ensure, roster } from './identity'
import { boardTasks } from '../../modules/matters/board'

export interface Assignment {
  id: string
  owner: string
  title: string
  version: number
  due: string
  kind: 'board'
}
export interface Notice {
  key: string
  assignment: string
  recipient: string
  kind: Assignment['kind']
  due: string
  day: number | null
  subject: 'Assignment' | 'Reminder' | 'Due today' | 'Escalation' | 'Overdue'
  scheduled: string
  attempts: number
  next: string
  delivered: string | null
  status:
    | 'Queued'
    | 'Failed'
    | 'Delivered'
    | 'Acknowledged'
    | 'Responded'
    | 'Cancelled'
  closed: string | null
}
type Challenge = { key: string; hash: string; expires: number; valid: boolean }
export type Automation = {
  holidays: string[]
  paused: boolean
  tasks: Assignment[]
  mail: Notice[]
  challenges: Challenge[]
}
export function initialWork(): Automation {
  return { holidays: [], paused: false, tasks: [], mail: [], challenges: [] }
}

// ISO calendar labels for Africa/Harare. UTC arithmetic avoids the browser's
// time zone. These labels never determine security or session expiration.
export function dayAfter(date: string, n = 1) {
  const value = new Date(date + 'T00:00:00Z')
  value.setUTCDate(value.getUTCDate() + n)
  return value.toISOString().slice(0, 10)
}
export function shift(
  date: string,
  count: number,
  holidays: readonly string[],
) {
  let remaining = Math.abs(count)
  while (remaining) {
    date = dayAfter(date, Math.sign(count))
    const day = new Date(date + 'T00:00:00Z').getUTCDay()
    if (day !== 0 && day !== 6 && !holidays.includes(date)) remaining--
  }
  return date
}
// The legacy mailbox also contained return assignments. Carry only Board
// notices and their acknowledgement challenges into the active schema.
export function persistedWork(work: Automation): Automation {
  const mail = work.mail.filter((n) => n.kind === 'board')
  const keys = new Set(mail.map((n) => n.key))
  return {
    holidays: work.holidays,
    paused: work.paused,
    tasks: [],
    mail,
    challenges: work.challenges.filter((c) => keys.has(c.key)),
  }
}
function known(owner: string) {
  return (
    Object.hasOwn(roster, owner) && owner !== 'admin' && owner !== 'external'
  )
}
function assignments(s: State): Assignment[] {
  return boardTasks(s).map((t) => ({ ...t, kind: 'board' }))
}
export function workScope(s: State, actor: string): Automation {
  const w = s.work
  const monitor = actor === 'manager' || actor === 'auditor'
  return {
    holidays: w.holidays,
    paused: monitor && w.paused,
    tasks: assignments(s)
      .filter((t) => t.owner === actor && known(t.owner))
      .sort((a, b) => a.due.localeCompare(b.due)),
    mail: w.mail.filter(
      (n) => monitor || (n.recipient === actor && n.delivered !== null),
    ),
    challenges: [],
  }
}
function digest(input: string) {
  return bytesToHex(sha256(utf8ToBytes(input)))
}
function sameDigest(a: string, b: string) {
  let diff = 0
  for (let i = 0; i < 64; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
export function keyOf(t: Assignment) {
  return digest(JSON.stringify([t.kind, t.id, t.version, t.owner, t.due]))
}
function route(t: Assignment, offset: number | null) {
  if (offset === null || offset <= 1 || t.owner === 'chair') return t.owner
  // Independent Board matters stay with the Board. Even an overdue chair
  // decision must never go to the CEO just because a timer fired.
  return offset < 7 ? 'secretary' : 'chair'
}
function event(t: Assignment, day: number | null, date: string): Notice {
  const recipient = route(t, day),
    assignment = keyOf(t)
  return {
    key: digest(JSON.stringify([assignment, day, recipient])),
    assignment,
    recipient,
    kind: t.kind,
    due: t.due,
    day,
    scheduled: date,
    next: date,
    subject:
      day === null
        ? 'Assignment'
        : day < 0
          ? 'Reminder'
          : day === 0
            ? 'Due today'
            : 'Escalation',
    status: 'Queued',
    attempts: 0,
    delivered: null,
    closed: null,
  }
}
const offsets = [-5, -2, 0, 1, 3, 5, 7] as const
// The mailbox and the event log are a single atomic record. There is no
// network provider, no address field and no possibility of an external send.
export function dispatch(s: State): void {
  const w = s.work
  const live = new Map(
    assignments(s)
      .filter((t) => known(t.owner))
      .map((t) => [keyOf(t), t]),
  )
  const existing = new Set(w.mail.map((n) => n.key))
  for (const task of live.values()) {
    const today = offsets.find(
      (day) => shift(task.due, day, w.holidays) === s.date,
    )
    for (const day of today === undefined ? [null] : [null, today]) {
      const notice = event(task, day, s.date)
      if (!existing.has(notice.key) && known(notice.recipient)) {
        w.mail.unshift(notice)
        existing.add(notice.key)
      }
    }
  }
  for (const n of w.mail) {
    if (n.closed) continue
    const task = live.get(n.assignment)
    if (
      !task ||
      !known(n.recipient) ||
      route(task, n.day) !== n.recipient ||
      event(task, n.day, s.date).key !== n.key
    ) {
      n.closed = s.date
      if (!n.delivered) n.status = 'Cancelled'
      for (const c of w.challenges) if (c.key === n.key) c.valid = false
      continue
    }
    if (n.status !== 'Queued' || n.next > s.date) continue
    n.attempts++
    if (w.paused) {
      if (n.attempts >= 3) n.status = 'Failed'
      else n.next = shift(s.date, 2 ** (n.attempts - 1), w.holidays)
      continue
    }
    n.delivered = s.date
    n.status = 'Delivered'
  }
}
const base = { type: z.literal('work') }
const hex = z.string().regex(/^[a-f0-9]{64}$/)
const command = z.union([
  z.strictObject({ ...base, op: z.literal('replay') }),
  z.strictObject({ ...base, op: z.literal('pause'), enabled: z.boolean() }),
  z.strictObject({ ...base, op: z.literal('advance'), to: z.iso.date() }),
  z.strictObject({ ...base, op: z.literal('prepare'), key: hex, hash: hex }),
  z.strictObject({ ...base, op: z.literal('ack'), key: hex, token: hex }),
  z.strictObject({
    ...base,
    op: z.enum(['revoke', 'retry', 'respond']),
    key: hex,
  }),
])
export function workCommand(s: State, actor: string, raw: unknown): void {
  const parsed = command.safeParse(raw)
  ensure(parsed.success, 'Check the work request and date.')
  const cmd = parsed.data,
    w = s.work
  if (!('key' in cmd)) {
    check(actor === 'manager')
    if (cmd.op === 'advance') {
      ensure(
        cmd.to > s.date && cmd.to <= '2026-12-31',
        'Choose a later date within 2026.',
      )
      while (s.date < cmd.to) {
        s.date = dayAfter(s.date)
        dispatch(s)
      }
    } else if (cmd.op === 'pause') w.paused = cmd.enabled
    // Shared apply() calls dispatch after every command, including replay.
    return
  }
  const n = w.mail.find((n) => n.key === cmd.key)
  check(
    n &&
      !n.closed &&
      assignments(s).some(
        (t) =>
          known(t.owner) &&
          keyOf(t) === n.assignment &&
          route(t, n.day) === n.recipient,
      ),
  )
  if (cmd.op === 'retry') {
    check(actor === 'manager' && n.status === 'Failed' && !w.paused)
    n.status = 'Queued'
    n.next = s.date
    return
  }
  check(actor === n.recipient && n.delivered && n.status === 'Delivered')
  // A reply is session-bound. Only the browser holds the random plaintext
  // challenge until confirmation. Server state stores its digest and UTC expiry.
  const current = w.challenges.find((c) => c.key === cmd.key && c.valid)
  if (cmd.op === 'prepare') {
    check(!w.challenges.some((c) => c.hash === cmd.hash))
    ensure(
      w.challenges.filter((c) => c.key === cmd.key).length < 20,
      'Reply limit reached for this notice.',
    )
    if (current) current.valid = false
    w.challenges.push({
      key: cmd.key,
      hash: cmd.hash,
      expires: Date.now() + 300000,
      valid: true,
    })
  } else if (cmd.op === 'respond') {
    if (current) current.valid = false
    n.status = 'Responded'
  } else {
    check(current)
    if (cmd.op === 'ack') {
      check(
        current.expires > Date.now() &&
          sameDigest(current.hash, digest(cmd.token)),
        'Reply expired or invalid. Prepare another acknowledgement.',
      )
      n.status = 'Acknowledged'
    }
    current.valid = false
  }
}
