import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, project, seed, Denied } from '../packages/shared'

test('Departmental request, correction, verification and frozen report respect role and period boundaries', () => {
  let state = seed()
  const act = (actor: string, op: string, data: object) => {
    state = apply(state, actor, { type: 'departmentUpdate', op, ...data })
  }
  const request = {
    title: 'On-air availability',
    period: '2026-07',
    department: 'Studio',
    instructions: 'Supply uptime and the transmission log.',
    due: '2026-07-20',
  }
  const submission = { id: 'RET-1', results: '99.7% uptime', evidence: 'TX-07' }
  const review = {
    id: 'RET-1',
    accept: true,
    note: 'Reconciled with transmission log.',
  }
  assert.throws(() => act('reviewer', 'request', request), Denied)
  act('manager', 'request', request)
  assert.equal(project(state, 'head').reporting!.requests.length, 0)
  assert.equal(project(state, 'studio-head').reporting!.requests.length, 1)
  assert.throws(() => act('head', 'submit', submission), Denied)
  assert.throws(() =>
    act('studio-head', 'submit', { ...submission, evidence: ' ' }),
  )
  act('studio-head', 'submit', submission)
  assert.throws(() => act('studio-head', 'review', review), Denied)
  act('reviewer', 'review', {
    ...review,
    accept: false,
    note: 'Supply signed log.',
  })
  assert.throws(() => act('manager', 'report', { period: request.period }))
  act('studio-head', 'submit', { ...submission, evidence: 'Signed TX-07' })
  act('manager', 'review', review)
  act('manager', 'request', {
    ...request,
    title: 'Training completion',
    department: 'HR',
  })
  act('manager', 'request', { ...request, period: '2026-08' })
  act('manager', 'report', { period: request.period })
  const report = state.reporting!.reports[0]
  assert.equal(report.rows[0].evidence, 'Signed TX-07')
  assert.equal(report.rows.length, 1)
  assert.equal(report.outstanding.length, 1)
  assert.equal(project(state, 'head').reporting!.reports.length, 0)
  act('head', 'submit', { ...submission, id: 'RET-2' })
  assert.equal(state.reporting!.reports[0].outstanding[0].status, 'Requested')
  assert.equal(state.reporting!.requests[0].attempts.length, 2)
})

test('Python service and offline edition agree across the complete reporting lifecycle', async () => {
  const { applyDepartmentUpdate } =
    await import('../apps/api/department-returns')
  let service = seed()
  let rehearsal = seed()
  const run = async (actor: string, op: string, fields: object) => {
    const command = { type: 'departmentUpdate', op, ...fields }
    service = await applyDepartmentUpdate(
      structuredClone(service),
      actor,
      command,
    )
    rehearsal = apply(rehearsal, actor, command)
    assert.deepEqual(service, rehearsal)
  }
  const period = '2026-07'
  const request = {
    title: 'Coverage',
    department: 'Studio',
    period,
    due: '2026-07-21',
    instructions: 'Supply the log.',
  }
  const response = { id: 'RET-1', results: '98%', evidence: 'Control log' }
  await run('manager', 'request', request)
  await assert.rejects(run('head', 'submit', response), Denied)
  await run('studio-head', 'submit', response)
  await assert.rejects(
    run('head', 'review', { id: 'RET-1', accept: true, note: 'Matched' }),
    Denied,
  )
  await run('reviewer', 'review', {
    id: 'RET-1',
    accept: false,
    note: 'Provide signed copy',
  })
  await assert.rejects(
    run('manager', 'report', { period }),
    /Verify at least one/,
  )
  await run('studio-head', 'submit', {
    ...response,
    evidence: 'Signed control log',
  })
  await run('reviewer', 'review', {
    id: 'RET-1',
    accept: true,
    note: 'Matched',
  })
  await run('manager', 'request', { ...request, department: 'HR' })
  await run('manager', 'report', { period })
})

test('Only the manager can change shared templates and existing requests keep issued terms', async () => {
  const { applyDepartmentUpdate } =
    await import('../apps/api/department-returns')
  const template = {
    name: 'Engineering',
    title: 'Coverage',
    instructions: 'Supply transmission logs',
    days: 7,
  }
  const command = {
    type: 'departmentUpdate',
    op: 'templates',
    templates: [template],
  }
  for (const update of [apply, applyDepartmentUpdate]) {
    const state = await update(seed(), 'manager', command)
    assert.deepEqual(project(state, 'manager').reporting!.templates, [template])
    assert.equal(project(state, 'head').reporting!.templates, undefined)
    await assert.rejects(
      async () => update(seed(), 'reviewer', command),
      Denied,
    )
    await assert.rejects(async () =>
      update(seed(), 'manager', {
        ...command,
        templates: [template, template],
      }),
    )
    const prior = await update(state, 'manager', {
      type: 'departmentUpdate',
      op: 'request',
      department: 'Studio',
      period: '2026-07',
      due: '2026-07-15',
      title: template.title,
      instructions: template.instructions,
    })
    const changed = await update(prior, 'manager', {
      ...command,
      templates: [],
    })
    assert.equal(
      changed.reporting!.requests[0].instructions,
      template.instructions,
    )
  }
})
