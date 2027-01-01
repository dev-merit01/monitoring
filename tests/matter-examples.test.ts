import {withChairSignatory} from "./signatory";
import assert from 'node:assert/strict'
import test from 'node:test'
import { apply, project, seed } from '../packages/shared'
import { initialBoard } from '../modules/matters/board'

test('a new tenant has forty unique fictional resolutions with traceable decision and verification histories', () => {
  const matters = initialBoard()
  assert.equal(matters.length, 40)
  assert.equal(new Set(matters.map((m) => m.id)).size, 40)
  assert.equal(new Set(matters.map((m) => m.title)).size, 40)
  assert.deepEqual(
    new Set(matters.map((m) => m.audience)),
    new Set([
      'Board only',
      'Audit & Risk Committee',
      'Finance Committee',
      'People Committee',
    ]),
  )
  assert.ok(matters.some((m) => m.actions.length > 1))
  assert.ok(
    matters.some(
      (m) => m.history.filter((h) => h.event === 'Carried forward').length >= 3,
    ),
  )
  assert.ok(
    matters.some((m) =>
      m.actions.some((a) => a.history.at(-1)?.event === 'Returned'),
    ),
  )
  assert.ok(matters.some((m) => m.actions.some((a) => a.originalDue !== a.due)))
  for (const m of matters) {
    for (const a of m.actions) {
      assert.ok(
        a.history.every((h) => h.date >= m.date && h.date <= '2026-07-08'),
      )
      if (a.status === 'Closed') {
        const proof = a.history.find((e) => e.event === 'Proof submitted')
        const decision = a.history.at(-1)
        assert.ok(proof?.evidence)
        assert.equal(decision?.event, 'Verified')
        assert.notEqual(decision.by, proof.by)
      }
    }
    if (m.status === 'Closed') {
      assert.ok(m.actions.every((a) => a.status === 'Closed'))
      assert.equal(m.history.at(-1)?.by, 'chair')
    }
  }
})

test('sample committee records observe membership and an awaiting matter can close through the existing command', () => {
  const s = withChairSignatory(seed())
  const visible = project(s, 'member').matters
  assert.ok(visible.length > 0 && visible.length < 40)
  assert.ok(visible.every((m) => m.audience === 'Audit & Risk Committee'))
  assert.equal(project(s, 'external').matters.length, 0)
  const cmd = {
    type: 'board',
    op: 'close',
    id: 'MA-005',
    note: 'Independent proof and expectation reviewed.',
  }
  assert.throws(() => apply(s, 'member', cmd))
  assert.equal(
    apply(s, 'chair', cmd).matters.find((m) => m.id === 'MA-005')?.closureApproval,
    true,
  )
  assert.equal(
    s.matters.find((m) => m.id === 'MA-005')?.status,
    'Awaiting closure',
  )
})
