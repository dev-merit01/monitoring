import {withChairSignatory} from "./signatory";
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { apply, project, seed, type State, Denied } from '../packages/shared'
import { roster } from '../packages/shared/identity'
import { keyOf } from '../packages/shared/work'
const note = 'Checked signed programme register.'
test('Two-action resolution needs independent proof, correction and chair decision, then can reopen', () => {
  let s = withChairSignatory(seed())
  const base = { type: 'board', id: 'MA-003', note }
  const close = { ...base, op: 'close' }
  const proof = (slot: number, version: number) => ({
    ...base,
    action: 'MA-003-' + slot,
    version,
    op: 'submit',
    evidence: 'Signed log ' + version,
  })
  const check = (slot: number, version: number, accept: boolean) => ({
    ...base,
    action: 'MA-003-' + slot,
    version,
    op: 'verify',
    accept,
  })
  assert.ok(!project(s, 'member').matters.some((m) => m.id === 'MA-001'))
  assert.throws(() => apply(s, 'hr', proof(2, 1)), Denied)
  s = apply(s, 'hr', proof(1, 1))
  assert.throws(() => apply(s, 'hr', check(1, 2, true)), Denied)
  s = apply(s, 'reviewer', check(1, 2, true))
  s = apply(s, 'finance', proof(2, 1))
  s = apply(s, 'reviewer', check(2, 2, false))
  assert.throws(() => apply(s, 'chair', close))
  s = apply(s, 'finance', proof(2, 3))
  s = apply(s, 'reviewer', check(2, 4, true))
  assert.equal(s.matters[0].status, 'Awaiting closure')
  assert.throws(() => apply(s, 'reviewer', close), Denied)
  s = apply(s, 'chair', close)
  assert.equal(s.matters[0].status,'Awaiting closure')
  const record={...base,op:'recordClosure',reference:'Board meeting 12, minute 4'}
  assert.throws(()=>apply(s,'chair',record),Denied)
  s=apply(s,'secretary',record)
  assert.equal(s.matters[0].status, 'Closed')
  s = apply(s, 'chair', {
    ...base,
    op: 'reopen',
    action: 'MA-003-1',
    version: 3,
  })
  assert.equal(s.matters[0].status, 'Open')
  assert.ok(project(s, 'hr').work.tasks.some((t) => t.id === 'board:MA-003-1'))
})
test('Board reminder replay is idempotent and an acknowledgement is bound to its recipient and single use', () => {
  let s = withChairSignatory(seed())
  const t = project(s, 'finance').work.tasks.find(
    (t) => t.id === 'board:MA-003-2',
  )!
  s = apply(s, 'manager', { type: 'work', op: 'advance', to: '2026-07-10' })
  assert.deepEqual(
    apply(s, 'worker', { type: 'dispatch' }).work.mail,
    s.work.mail,
  )
  const { key } = s.work.mail.find(
    (n) => n.assignment === keyOf(t) && n.day === 0,
  )!
  const token = 'a'.repeat(64)
  const hash = createHash('sha256').update(token).digest('hex')
  s = apply(s, 'finance', { type: 'work', op: 'prepare', key, hash })
  assert.deepEqual(project(s, 'finance').work.challenges, [])
  const ack = { type: 'work', op: 'ack', key, token }
  assert.throws(() => apply(s, 'hr', ack), Denied)
  s = apply(s, 'finance', ack)
  assert.throws(() => apply(s, 'finance', ack), Denied)
  assert.ok(project(s, 'finance').work.tasks.some((a) => keyOf(a) === keyOf(t)))
  s = apply(s, 'manager', { type: 'work', op: 'advance', to: '2026-07-21' })
  const notices = s.work.mail.filter((n) => n.assignment === keyOf(t))
  assert.deepEqual(notices.find((n) => n.day === 3)?.recipient, 'secretary')
  assert.deepEqual(notices.find((n) => n.day === 7)?.recipient, 'chair')
  assert(!s.work.mail.some((n) => n.kind === 'board' && n.recipient === 'ceo'))
})
test('Paused mailbox uses bounded retries and only the manager can redeliver failed work', () => {
  let s = apply(withChairSignatory(seed()), 'manager', {
    type: 'work',
    op: 'pause',
    enabled: true,
  })
  s = apply(s, 'chair', {
    type: 'board',
    op: 'defer',
    id: 'MA-003',
    action: 'MA-003-1',
    version: 1,
    note,
    due: '2026-07-30',
  })
  const task = project(s, 'hr').work.tasks.find(
    (t) => t.id === 'board:MA-003-1',
  )!
  const notice = (state: State) =>
    state.work.mail.find(
      (n) => n.assignment === keyOf(task) && n.subject === 'Assignment',
    )!
  const key = notice(s).key
  assert.equal(notice(s).next, '2026-07-09')
  s = apply(s, 'manager', { type: 'work', op: 'advance', to: '2026-07-09' })
  assert.equal(notice(s).next, '2026-07-13')
  s = apply(s, 'manager', { type: 'work', op: 'advance', to: '2026-07-14' })
  assert.equal(notice(s).attempts, 3)
  assert.equal(notice(s).status, 'Failed')
  assert.ok(!project(s, 'hr').work.mail.some((n) => n.key === key))
  const retry = { type: 'work', op: 'retry', key }
  assert.throws(() => apply(s, 'manager', retry), Denied)
  s = apply(s, 'manager', { type: 'work', op: 'pause', enabled: false })
  assert.throws(() => apply(s, 'hr', retry), Denied)
  s = apply(s, 'manager', retry)
  assert.equal(notice(s).status, 'Delivered')
  assert.equal(
    project(s, 'hr').work.mail.filter((n) => n.key === key).length,
    1,
  )
  assert.throws(() => apply(s, 'manager', retry), Denied)
})

test('Board deferral and reassignment retire old schedules and preserve the signed due date', () => {
  let s = withChairSignatory(seed())
  const base = { type: 'board', id: 'MA-003', action: 'MA-003-1', note }
  const task = (state: State, actor: string) =>
    project(state, actor).work.tasks.find((t) => t.id === 'board:MA-003-1')
  const original = keyOf(task(s, 'hr')!)
  s = apply(s, 'chair', {
    ...base,
    op: 'defer',
    version: 1,
    due: '2026-07-30',
  })
  const deferred = keyOf(task(s, 'hr')!)
  assert.equal(s.matters[0].actions[0].originalDue, '2026-07-03')
  assert.equal(task(s, 'hr')!.due, '2026-07-30')
  assert.notEqual(deferred, original)
  s = apply(s, 'chair', {
    ...base,
    op: 'reassign',
    version: 2,
    owner: 'research',
  })
  assert.equal(task(s, 'hr'), undefined)
  assert.ok(task(s, 'research'))
  assert.ok(
    s.work.mail
      .filter((n) => [original, deferred].includes(n.assignment))
      .every((n) => n.closed),
  )
  assert.throws(
    () => apply(s, 'hr', { ...base, op: 'progress', version: 3 }),
    Denied,
  )
})
// Model one person with two distinct memberships in the fixture roster.
function denySecondRole(role: string, first: string, run: () => unknown) {
  const original = roster[role].person
  try {
    roster[role].person = roster[first].person
    assert.throws(run, Denied)
  } finally {
    roster[role].person = original
  }
}

test('Proof submitters cannot verify or close through another role, and Board-only proof stays restricted', () => {
  const command = {
    type: 'board',
    id: 'MA-001',
    action: 'MA-001-1',
    note: 'Checked report',
  }
  let s = apply(withChairSignatory(seed()), 'finance', {
    ...command,
    op: 'submit',
    version: 1,
    evidence: 'Restricted record',
  })
  const verify = { ...command, op: 'verify', version: 2, accept: true }
  denySecondRole('reviewer', 'finance', () => apply(s, 'reviewer', verify))
  s = apply(s, 'reviewer', verify)
  const close = {
    type: 'board',
    id: command.id,
    note: command.note,
    op: 'close',
  }
  denySecondRole('chair', 'finance', () => apply(s, 'chair', close))
  assert.equal(
    apply(s, 'chair', close).matters.find((m) => m.id === command.id)?.closureApproval,
    true,
  )
  for (const actor of ['admin', 'member', 'external', 'hr'])
    assert.ok(!JSON.stringify(project(s, actor)).includes('Restricted record'))
})

test('Secretariat records the issue and decision separately with independently scoped action deadlines', () => {
  const command = {
    type: 'board', op: 'create', matter: 'Standby transmitter failed its test.',
    resolution: 'Repair the unit and independently check readiness.',
    origin: 'Board', meeting: 'Engineering review', minute: 'Item 10',
    date: '2026-07-07', audience: 'Board only', expectation: 'Signed test log',
    risk: 'High', priority: 'Urgent', actions: [
      {title:'Repair transmitter',owner:'ebt-tv-owner',due:'2026-07-10',means:'Repair log'},
      {title:'Test monitoring alarm',owner:'it-owner',due:'2026-07-12',means:'Alarm test log'},
    ],
  }
  const prior = seed()
  assert.throws(() => apply(prior, 'manager', command), Denied)
  assert.throws(() => apply(prior, 'secretary', {...command,matter:' '}))
  const saved = apply(prior, 'secretary', command)
  const matter = saved.matters[0]
  assert.equal(matter.matter, command.matter)
  assert.equal(matter.resolution, command.resolution)
  for (const [index,actor] of ['ebt-tv-owner','it-owner'].entries()) {
    const visible = project(saved,actor).matters.find(m=>m.id===matter.id)!
    assert.deepEqual(visible.actions.map(a=>[a.title,a.owner,a.due]),[
      [command.actions[index].title,actor,command.actions[index].due],
    ])
  }
})
