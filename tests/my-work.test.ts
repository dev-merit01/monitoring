import assert from 'node:assert/strict'
import { test } from 'node:test'
import { presentationSeed } from '../modules/returns/presentation'
import { returnAssignments } from '../modules/returns/my-work'
import { apply, project } from '../packages/shared'

test('My work follows active return assignments, escalations and review handoffs', () => {
  let state = presentationSeed()
  const tasks = (actor: string) => returnAssignments(project(state, actor).reporting!.requests, actor, state.date)
  const work = (actor: string) => tasks(actor).find(t => t.id === 'RET-3')?.task
  const act = (actor: string, op: string, fields: object) => {
    state = apply(state, actor, {type:'departmentUpdate', op, id:'RET-3', ...fields})
  }
  assert.equal(tasks('manager').find(t => t.id === 'RET-1')?.task, 'Follow up on overdue response')
  assert.equal(tasks('procurement-head').find(t => t.id === 'RET-1')?.task, 'Submit results')
  assert.equal(work('ebt-ob-chief'), 'Correct response')
  assert.equal(work('ebt-ob-manager'), undefined)
  assert.equal(work('oversea'), undefined)
  act('manager','escalate',{recipient:'oversea',note:'Review the inspection.'})
  assert.equal(work('oversea'), 'Review escalation')
  act('ebt-ob-chief','submit',{results:'Inspections signed.',evidence:'OB inspection record.'})
  assert.equal(work('ebt-ob-chief'), undefined)
  assert.equal(work('ebt-ob-manager'), 'Review submission')
  act('ebt-ob-manager','review',{accept:true,note:'Both records checked.'})
  assert.equal(work('reviewer'), 'Verify submission')
  assert.equal(work('manager'), 'Verify submission')
  act('reviewer','review',{accept:true,note:'Independent checks complete.'})
  for (const actor of ['reviewer','manager','oversea','ebt-ob-manager','ebt-ob-chief']) assert.equal(work(actor), undefined)
})
