import assert from 'node:assert/strict'
import test from 'node:test'
import { seed } from '../packages/shared'
import { seedActivities } from '../modules/portfolio/demo'
import { portfolioCommand } from '../modules/portfolio/workflow'
import { pastSla } from '../modules/portfolio/reporting'

test('owner records expenditure and physical progress in one audited update', () => {
  const state = seedActivities(seed())
  const p = state.portfolio!.projects[0]
  const change = {
    type: 'portfolio',
    id: p.id,
    op: 'health',
    health: 'On Track',
    progress: 80,
    expenditure: 30000,
    note: 'Installation certified.',
  }
  const before = structuredClone(p)
  assert.throws(() => portfolioCommand(state, 'manager', change))
  assert.deepEqual(p, before)
  assert.throws(() =>
    portfolioCommand(state, p.owner, { ...change, health: 'Completed' }),
  )
  assert.deepEqual(p, before)
  portfolioCommand(state, p.owner, change)
  assert.equal(p.spend, before.spend + 30000)
  assert.equal(p.progress, 80)
  assert.equal(p.history.length, before.history.length + 1)
  assert.match(p.history.at(-1)!.note, /USD 30000/)
  assert.ok(p.history.at(-1)!.timestamp)
})

test('Harare SLA time is inclusive and date-only legacy records keep their full day', () => {
  const issue = seedActivities(seed()).portfolio!.issues[0]
  const specified = { ...issue, due: '2027-01-05', dueTime: '12:00' }
  const deadline = Date.parse('2027-01-05T10:00:00Z')
  assert.equal(pastSla(specified, specified.due, deadline - 1), false)
  assert.equal(pastSla(specified, specified.due, deadline), true)
  assert.equal(
    pastSla({ ...specified, dueTime: undefined }, specified.due, deadline),
    false,
  )
})
