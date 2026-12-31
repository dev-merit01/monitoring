import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  activeState,
  apply,
  project,
  seed,
  Denied,
  type State,
} from '../packages/shared'
import { portable } from '../apps/web/transport'

function previousState() {
  const state = seed()
  const boardMail = state.work.mail[0]
  const legacy = {
    ...state,
    schemaVersion: undefined,
    notes: [{ text: 'Private retired note' }],
    measures: [{ id: 'retired' }],
    drafts: [{ body: 'retired report' }],
    work: {
      ...state.work,
      open: true,
      preview: ['retired'],
      mail: [
        ...state.work.mail,
        { ...boardMail, key: 'retired', kind: 'returns' },
      ],
      challenges: [{ key: 'retired', hash: 'h', expires: 1, valid: true }],
    },
  }
  return legacy as unknown as State
}
test('Older revisions project and migrate only the active areas, and keep their Board history', () => {
  const legacy = previousState()
  assert.equal(
    project(legacy, 'manager').work.mail.some((m) => m.key === 'retired'),
    false,
  )
  for (const actor of [
    'admin',
    'chair',
    'manager',
    'auditor',
    'hr',
    'external',
  ]) {
    const json = JSON.stringify(project(legacy, actor))
    assert(!json.includes('retired'))
    assert(!json.includes('Private retired note'))
  }
  const next = apply(legacy, 'worker', { type: 'dispatch' })
  assert.deepEqual(next.matters, legacy.matters)
  assert.deepEqual(next, activeState(next))
  assert.equal(next.work.challenges.length, 0)
  assert.equal(Object.hasOwn(next, 'notes'), false)
  assert.equal(Object.hasOwn(legacy, 'notes'), true)
  assert.throws(
    () => activeState({ ...next, schemaVersion: 2 } as unknown as State),
    /Unsupported/,
  )
})
test('Inactive and internal commands fail closed, even when issued by the presenter manager', () => {
  for (const type of [
    'freeze',
    'note',
    'stage',
    'targetDecision',
    'rate',
    'submit',
    'dispatch',
    'switch',
    'seed',
    'toString',
    '__proto__',
  ]) {
    assert.throws(() => apply(seed(), 'manager', { type }), Denied)
  }
  assert.throws(() => apply(seed(), 'manager', { type: 'work', op: 'open' }))
})
test('Rehearsal migrates the original browser key and keeps the new workspace across reloads', async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const store = new Map<string, string>()
  const oldKey = 'meridian.draft-2026.v3.4',
    newKey = 'meridian.matters.v1'
  const prior = { state: previousState(), actor: 'secretary', revision: 17 }
  store.set(oldKey, JSON.stringify(prior))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const view = await portable().send('state')
  assert.equal(view!.actor, prior.actor)
  assert.equal(view!.revision, 17)
  assert.deepEqual(view!.state.matters, project(prior.state,prior.actor).matters)
  assert(!store.get(newKey)!.includes('Private retired note'))
  assert.equal(store.get(oldKey), JSON.stringify(prior))
  await portable().send('switch', { actor: 'chair' })
  assert.equal((await portable().send('state'))!.actor, 'chair')
  store.set(newKey, 'invalid json')
  const damaged = portable()
  assert(damaged.ephemeral!())
  await damaged.send('switch', { actor: 'manager' })
  assert.equal(store.get(newKey), 'invalid json')
})
