/** Local, synthetic data only. No external requests or uploaded files. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyse, bytes, verify } from '../packages/imports'
import { apply, project, roster, seed, type State } from '../packages/shared'

const pair = analyse()
const hashes = [pair.ceoHash, pair.integratedHash]
const stage = { type: 'stage', hashes }
const commit = { type: 'commit', hashes }
const request = {
  type: 'target',
  id: 'OP1.6',
  quarter: 2,
  value: '11',
  version: 1,
  reason: 'Verify the planned number of programmes.',
}
const decision = {
  type: 'targetDecision',
  id: 'OP1.6',
  version: 1,
  ref: 'DEMO-17',
  approve: true,
}

function unchangedOnDenial(initial: State, actor: string, command: unknown) {
  const before = structuredClone(initial)
  assert.throws(() => apply(initial, actor, command))
  assert.deepEqual(initial, before)
}

test('Only exact fixture bytes pass. Mutating the caller’s results cannot alter the baseline.', () => {
  const ceo = bytes('ceo'),
    integrated = bytes('integrated')
  assert(verify('ceo', ceo))
  assert(verify('integrated', integrated))
  assert(!verify('ceo', integrated))
  assert(!verify('integrated', integrated.slice(1)))
  ceo[20] ^= 1
  assert(!verify('ceo', ceo))
  assert.throws(() => analyse({ ceo, integrated }))
  const copy = analyse()
  copy.rows[0].raw = 'unexpected value'
  assert.deepEqual(analyse(), pair)
})

test('Import is staged with exact paired identities, confirmed by M&E and cannot manufacture a working result.', () => {
  const first = seed()
  unchangedOnDenial(first, 'manager', commit)
  for (const attempt of [
    { ...stage, hashes: ['x'.repeat(64), hashes[1]] },
    { ...stage, hashes: [...hashes].reverse() },
    { ...stage, hashes: [hashes[0], hashes[0]] },
    { ...stage, rows: [{ amount: '1' }] },
    { ...stage, approved: true },
  ])
    unchangedOnDenial(first, 'manager', attempt)
  for (const actor of Object.keys(roster).filter((id) => id !== 'manager')) {
    unchangedOnDenial(first, actor, stage)
  }
  const staged = apply(first, 'manager', stage)
  assert.equal(staged.importBatch?.stage, 'Staged')
  assert.deepEqual(staged.findings, [])
  assert.deepEqual(apply(staged, 'manager', stage), staged)
  unchangedOnDenial(staged, 'manager', {
    ...commit,
    hashes: [hashes[0], 'x'.repeat(64)],
  })
  unchangedOnDenial(staged, 'manager', { ...commit, findings: [] })
  unchangedOnDenial(staged, 'auditor', commit)
  const imported = apply(staged, 'manager', commit)
  assert.equal(imported.importBatch?.stage, 'Committed')
  assert.deepEqual(imported.findings, pair.rows)
  assert.deepEqual(imported.measures, first.measures)
  assert.deepEqual(imported.lines, first.lines)
  assert.deepEqual(apply(imported, 'manager', commit), imported)
  assert.deepEqual(apply(imported, 'manager', stage), imported)
})

test('Active records, receipts and target requests have different authorised audiences.', () => {
  const imported = apply(apply(seed(), 'manager', stage), 'manager', commit)
  const state = apply(imported, 'reviewer', request)
  for (const actor of Object.keys(roster)) {
    const projected = project(state, actor)
    const receipt = ['manager', 'auditor'].includes(actor)
    assert.equal(projected.importBatch !== null, receipt, actor)
    assert.equal(
      projected.findings.length,
      receipt ? pair.rows.length : 0,
      actor,
    )
    assert.equal(
      projected.changes.length,
      ['reviewer', 'manager', 'auditor'].includes(actor) ? 1 : 0,
      actor,
    )
    if (roster[actor].dept !== 'Corporate') {
      assert(
        projected.measures.every((m) => m.dept === roster[actor].dept),
        actor,
      )
      assert.deepEqual(projected.lines, [], actor)
    }
    if (actor === 'ceo' || actor === 'chair') {
      assert(projected.lines.length > 0)
      assert(
        projected.lines.every(
          (l) => l.contract === (actor === 'ceo' ? 'CEO' : 'BC'),
        ),
      )
      assert(
        projected.measures.every((m) =>
          projected.lines.some((l) => l.id === m.id),
        ),
      )
    }
    if (actor === 'admin') {
      assert.deepEqual(projected.measures, [])
      assert.deepEqual(projected.lines, [])
    }
  }
  const view = project(state, 'manager')
  view.findings.length = 0
  view.changes.length = 0
  view.measures.length = 0
  assert(
    state.measures.length > 0 &&
      state.changes.length === 1 &&
      state.findings.length === pair.rows.length,
  )
})

test('Target review rejects direct edits, role overlap, missing authority and stale requests.', () => {
  const first = seed()
  const locate = (s: State) => s.measures.find((m) => m.id === request.id)!
  for (const actor of Object.keys(roster).filter((id) => id !== 'reviewer')) {
    unchangedOnDenial(first, actor, request)
  }
  for (const attempt of [
    { ...request, quarter: 1 },
    { ...request, by: 'manager' },
    { ...request, approver: 'manager' },
    { ...request, reason: ' ' },
    { ...request, value: '1.25' },
    { ...request, value: '-1' },
    { ...request, id: 'OC2.2', value: '80' },
    { ...request, id: 'other' },
    { ...request, version: 99 },
  ])
    unchangedOnDenial(first, 'reviewer', attempt)
  unchangedOnDenial(first, 'manager', decision)
  const pending = apply(first, 'reviewer', request)
  assert.equal(locate(pending).targets[1], locate(first).targets[1])
  unchangedOnDenial(pending, 'reviewer', request)
  for (const actor of Object.keys(roster).filter((id) => id !== 'manager')) {
    unchangedOnDenial(pending, actor, decision)
  }
  for (const attempt of [
    { ...decision, ref: ' ' },
    { ...decision, approve: 'true' },
    { ...decision, version: 2 },
    { ...decision, quarter: 4 },
    { ...decision, value: '20' },
    { ...decision, approver: 'other' },
  ])
    unchangedOnDenial(pending, 'manager', attempt)
  // Simulate an effective role reassignment to the same underlying person.
  const samePerson = structuredClone(pending)
  samePerson.changes[0].by = 'manager'
  unchangedOnDenial(samePerson, 'manager', decision)
  const denied = apply(pending, 'manager', { ...decision, approve: false })
  assert.deepEqual(locate(denied), locate(first))
  unchangedOnDenial(denied, 'manager', decision)
  const approved = apply(pending, 'manager', decision)
  assert.equal(locate(approved).version, 2)
  assert.deepEqual(locate(approved).targets, ['10', '11', '10', '10'])
  assert.equal(approved.changes[0].approver, 'manager')
  assert.equal(approved.changes[0].by, 'reviewer')
  assert.equal(approved.changes[0].ref, decision.ref)
  assert.deepEqual(
    approved.lines.map((l) => l.signed),
    first.lines.map((l) => l.signed),
  )
  unchangedOnDenial(approved, 'reviewer', request)
  unchangedOnDenial(approved, 'manager', decision)
})
