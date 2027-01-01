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
    // Transaction IDs and event instants belong to each independent execution.
    const compare=(s:typeof service)=>({...s,governance:{...s.governance,audit:s.governance?.audit.map(({transaction_id,at,timestamp,...event})=>event)}});
    assert.deepEqual(compare(service), compare(rehearsal))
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

test('ZBC technical chiefs submit through unit managers, directors see their portfolios and executives read generated reports', async () => {
  const { applyDepartmentUpdate } =
    await import('../apps/api/department-returns')
  const { roster } = await import('../packages/shared/identity')
  for (const update of [apply, applyDepartmentUpdate]) {
    let state = seed()
    for (const [i, dept] of [
      'EBT Radio',
      'EBT TV',
      'EBT OB',
      'IT',
      'Digital',
      'Finance',
      'Radio Services',
      'News and Current Affairs',
      'Transport',
      'Procurement',
    ].entries()) {
      const period = '2026-07'
      const command = {
        type: 'departmentUpdate',
        op: 'request',
        department: dept,
        period,
        title: dept + ' update',
        instructions: 'Provide the signed record.',
        due: '2026-07-20',
      }
      state = await update(state, 'manager', command)
      const id = 'RET-' + (i + 1)
      const deptId = dept.toLowerCase().replaceAll(' ', '-')
      const manager = i < 4 ? deptId + '-manager' : deptId + '-head'
      const observer = i < 4 ? deptId + '-chief' : 'director-' + deptId
      const submission = {
        type: 'departmentUpdate',
        op: 'submit',
        id,
        results: 'Completed',
        evidence: 'Signed log',
      }
      if (i >= 4 && roster[observer]) {
        assert.deepEqual(
          project(state, observer).reporting!.requests.map((r) => r.department),
          [dept],
        )
        await assert.rejects(
          async () => update(state, observer, submission),
          Denied,
        )
      }
      await assert.rejects(
        async () => update(state, 'head', submission),
        Denied,
      )
      const decision = {
        type: 'departmentUpdate',
        op: 'review',
        id,
        accept: true,
        note: 'Checked',
      }
      if (i < 4) {
        await assert.rejects(
          async () => update(state, observer, submission),
          Denied,
        )
        state = await update(state, manager, {
          type: 'departmentUpdate',
          op: 'delegate',
          id,
          assignee: observer,
          due: '2026-07-19',
          instructions: 'Check the log.',
        })
        state = await update(state, observer, submission)
        await assert.rejects(async () => update(state, 'reviewer', decision))
        await assert.rejects(
          async () =>
            update(
              state,
              manager === 'it-manager' ? 'ebt-radio-manager' : 'it-manager',
              decision,
            ),
          Denied,
        )
        state = await update(state, manager, { ...decision, accept: false })
        state = await update(state, manager, {
          type: 'departmentUpdate',
          op: 'delegate',
          id,
          assignee: observer,
          due: '2026-07-19',
          instructions: 'Check the log.',
        })
        state = await update(state, observer, submission)
        state = await update(state, manager, decision)
      } else state = await update(state, manager, submission)
      state = await update(state, 'reviewer', {
        type: 'departmentUpdate',
        op: 'review',
        id,
        accept: true,
        note: 'Checked',
      })
    }
    state = await update(state, 'manager', {
      type: 'departmentUpdate',
      op: 'report',
      period: '2026-07',
    })
    for (const executive of ['coo', 'ceo', 'chair', 'member', 'executive']) {
      const reporting = project(state, executive).reporting!
      assert.equal(reporting.requests.length, state.reporting!.requests.length)
      assert.equal(reporting.reports[0].rows.length, 10)
    }
    assert.deepEqual(
      project(state, 'oversea').reporting!.requests.map((r) => r.department),
      ['EBT Radio', 'EBT TV', 'EBT OB'],
    )
  }
})

test('Split assignments require every reply, manager review, and independent verification', async () => {
  const { applyDepartmentUpdate } =
    await import('../apps/api/department-returns')
  for (const handler of [apply, applyDepartmentUpdate]) {
    let state = seed()
    const act = async (actor: string, op: string, fields: object) => {
      state = await handler(structuredClone(state), actor, {
        type: 'departmentUpdate',
        op,
        ...fields,
      })
    }
    const id = 'RET-1'
    const decision = { id, accept: true, note: 'Matched signed records' }
    const task = {
      id,
      assignee: 'ebt-radio-chief',
      instructions: 'Check transmitter',
      due: '2026-07-09',
    }
    const response = { id, results: 'Online', evidence: 'Log A' }
    await act('manager', 'request', {
      department: 'EBT Radio',
      period: '2026-07',
      due: '2026-07-12',
      title: 'Readiness',
      instructions: 'Check both sites',
    })
    await assert.rejects(
      act('ebt-radio-manager', 'delegate', { ...task, assignee: 'it-chief' }),
    )
    await assert.rejects(
      act('ebt-radio-manager', 'delegate', { ...task, due: '2026-07-13' }),
    )
    await act('ebt-radio-manager', 'delegate', task)
    await act('ebt-radio-manager', 'delegate', {
      ...task,
      assignee: 'ebt-radio-owner',
      instructions: 'Check second site',
    })
    await act('manager', 'escalate', {
      id,
      recipient: 'oversea',
      note: 'Check before broadcast',
    })
    assert.equal(
      project(state, 'oversea').reporting!.requests[0].escalations![0]
        .recipient,
      'oversea',
    )
    assert.equal(project(state, 'it-owner').reporting!.requests.length, 0)
    await act('ebt-radio-owner', 'submit', response)
    await assert.rejects(act('ebt-radio-owner', 'submit', response))
    await assert.rejects(act('ebt-radio-manager', 'review', decision))
    await act('ebt-radio-chief', 'submit', { ...response, evidence: 'Log B' })
    await assert.rejects(act('manager', 'review', decision))
    await act('ebt-radio-manager', 'review', decision)
    await assert.rejects(act('manager', 'report', { period: '2026-07' }))
    await act('manager', 'review', decision)
    await act('manager', 'report', { period: '2026-07' })
    const row = state.reporting!.reports[0].rows[0]
    assert.match(row.evidence, /Log A/)
    assert.match(row.evidence, /Log B/)
  }
})
