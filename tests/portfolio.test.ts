import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PGlite } from '@electric-sql/pglite'
import { apply, project, seed, Denied, type State } from '../packages/shared'
import { connect, migrate, restrict, Store, TENANT } from '../packages/db'
import {
  issueMetrics,
  portfolioAssignments,
} from '../modules/portfolio/reporting'
import { portfolioToday } from '../modules/portfolio/workflow'
import { visibleEvidence } from '../packages/shared/evidence'
const issue = {
  type: 'portfolio',
  op: 'issue',
  title: 'OB backup link interrupted',
  description: 'Repeated interruptions at three OB sites',
  source: 'Incident',
  priority: 'Urgent',
  reference: 'OB incident 20',
  owner: 'ebt-ob-owner',
  due: '2027-02-03',
}
const proposal = {
  type: 'portfolio',
  op: 'propose',
  title: 'OB link renewal',
  owner: 'ebt-ob-manager',
  sponsor: 'finance-head',
  scope: 'Replace backup links at five sites',
  output: 'Five links commissioned',
  outcome: 'Fewer broadcast interruptions',
  start: '2027-01-01',
  end: '2027-06-30',
  currency: 'USD',
  budget: 25000,
  indicator: 'On-air interruptions',
  unit: 'incidents/month',
  baseline: 8,
  target: 1,
  period: '2027 Q3',
}
test('Incident resolution, escalation, project approval, output verification and outcome measurement remain independent', () => {
  let state = apply(seed(), 'ebt-ob-manager', issue)
  const id = state.portfolio!.issues[0].id
  const act = (who: string, op: string, fields: object) => {
    state = apply(state, who, { type: 'portfolio', op, ...fields })
  }
  const incident = () => state.portfolio!.issues[0],
    initiative = () => state.portfolio!.projects[0]
  act(issue.owner, 'start', { id, note: 'Investigating' })
  act(issue.owner, 'escalate', {
    id,
    recipient: 'ebt-ob-manager',
    note: 'Recurring failure',
  })
  assert.equal(incident().status, 'In progress')
  state = apply(state, 'ebt-ob-manager', { ...proposal, sourceId: id })
  const pid = initiative().id
  assert.equal(initiative().status, 'Proposed')
  assert.equal(incident().projectId, undefined)
  assert.throws(
    () => act('ebt-ob-manager', 'approve', { id: pid, note: 'Own proposal' }),
    Denied,
  )
  act('finance-head', 'approve', { id: pid, note: 'Funding authorised' })
  act('ebt-ob-manager', 'link', { id, projectId: pid })
  act(issue.owner, 'submit', { id, note: 'Restored; field log OB-17' })
  assert.throws(
    () => act(issue.owner, 'resolve', { id, note: 'Own proof' }),
    Denied,
  )
  act('reviewer', 'resolve', { id, note: 'Transmission log verified' })
  assert.equal(initiative().status, 'Active')
  assert.equal(issueMetrics(state.portfolio!, portfolioToday()).open, 0)
  act('ebt-ob-manager', 'milestone', {
    id: pid,
    title: 'Site acceptance',
    owner: issue.owner,
    due: '2027-03-01',
  })
  const milestone = initiative().milestones[0].id
  assert(
    portfolioAssignments(state.portfolio!, issue.owner).some(
      (a) => a.id === milestone,
    ),
  )
  state=apply(state,issue.owner,{type:'portfolio',op:'submitProgress',
    id: pid,
    milestones:[milestone],expenditure:0,
    note: 'Site certificate A',
  },{name:'certificate.pdf',size:32,digest:'a'.repeat(64)})
  assert.throws(() => act('finance-head', 'complete', { id: pid, note: 'Too early' }))
  act('manager', 'verify', { id: pid, milestone, note: 'Checked acceptance' })
  act('ebt-ob-manager', 'spend', {
    id: pid,
    value: 23000,
    note: 'Invoice summary',
  })
  act('finance-head', 'complete', { id: pid, note: 'All outputs accepted' })
  act('ebt-ob-manager', 'measure', {
    id: pid,
    value: 2,
    note: 'September transmission log',
  })
  assert.equal(initiative().actuals[0].value, 2)
  act('reviewer', 'reopen', { id, note: 'Interruption recurred' })
  assert.equal(issueMetrics(state.portfolio!, portfolioToday()).reopened, 1)
  assert.equal(initiative().status, 'Completed')
  assert.equal(state.reporting, undefined)
})
test('Linking and proposing preserve scoped source records, evidence and rejected proposals', () => {
  let state = apply(seed(), 'ebt-ob-manager', issue)
  const id = state.portfolio!.issues[0].id
  state = apply(state, 'ebt-ob-manager', { ...proposal, sourceId: id })
  const pid = state.portfolio!.projects[0].id
  state.portfolio!.issues[0].history[0].file = {
    name: 'fault.pdf',
    digest: 'ABC',
    size: 32,
  }
  const approvingSponsor = project(state, 'finance-head')
  assert.equal(approvingSponsor.portfolio?.projects.length, 1)
  assert.equal(project(state, 'hr').portfolio?.issues.length, 0)
  assert.equal(project(state, 'hr').portfolio?.projects.length, 0)
  assert.equal(visibleEvidence(project(state, 'hr'), 'ABC'), undefined)
  const isolated = apply(state, 'ebt-ob-manager', {
    ...proposal,
    sponsor: 'head',
    sourceId: id,
  })
  const sponsor = project(isolated, 'head')
  assert.equal(sponsor.portfolio?.issues.length, 0)
  assert.equal(sponsor.portfolio?.projects.length, 1)
  assert.equal(visibleEvidence(sponsor, 'ABC'), undefined)
  assert.throws(
    () => apply(state, 'hr', { ...proposal, sourceId: id, owner: 'hr' }),
    Denied,
  )
  state = apply(state, 'finance-head', {
    type: 'portfolio',
    op: 'reject',
    id: pid,
    note: 'Resubmit after budget review',
  })
  assert.deepEqual(state.portfolio?.issues[0].proposals, [pid])
  assert.equal(state.portfolio?.issues[0].status, 'Open')
  const board = apply(state, 'secretary', {
    ...proposal,
    owner: 'secretary',
    sourceId: 'MA-001',
  })
  assert(board.portfolio!.boardLinks.some((l) => l.matter === 'MA-001'))
  assert.equal((project(board, 'member').portfolio?.boardLinks??[]).length, 0)
})
test('Migrate a populated legacy database and transact linked records, stale retries and scoped reporting rows', async (t) => {
  const db = await connect({ dir: 'memory://' })
  t.after(() => db.close())
  for (const path of ['0001_demo', '0002_minutes']) {
    const sql = await readFile(
      new URL(
        '../packages/db/prisma/migrations/' + path + '/migration.sql',
        import.meta.url,
      ),
      'utf8',
    )
    await db.transaction((q) => q(sql))
  }
  const store = new Store<State>(db)
  await store.seed(seed)
  const before = await store.read()
  await migrate(db)
  assert.deepEqual(await store.read(), before)
  const update = (actor: string, cmd: object, rev: number) =>
    store.change(rev, actor, 'portfolio', (s) => apply(s, actor, cmd))
  await update('ebt-ob-manager', issue, 1)
  await assert.rejects(update('ebt-ob-manager', issue, 1))
  const proposalResult = await update('ebt-ob-manager', proposal, 2)
  const pid = proposalResult.state.portfolio!.projects[0].id,
    id = proposalResult.state.portfolio!.issues[0].id
  await update(
    'finance-head',
    { type: 'portfolio', op: 'approve', id: pid, note: 'Approved' },
    3,
  )
  await update(
    'ebt-ob-manager',
    { type: 'portfolio', op: 'link', id, projectId: pid },
    4,
  )
  await migrate(db)
  await db.transaction(async (q) => {
    await restrict(q, TENANT)
    assert.deepEqual(
      await q('SELECT id,project_id FROM meridian.operational_matter'),
      [{ id, project_id: pid }],
    )
    assert.equal((await q('SELECT id FROM meridian.project')).length, 1)
  })
  await db.transaction(async (q) => {
    await restrict(q, 'another-tenant')
    assert.deepEqual(await q('SELECT * FROM meridian.project'), [])
  })
  assert.equal(await store.verify(), true)
})

test('The pre-migration archive restores the legacy records into a clean database', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'zbc-portfolio-upgrade-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, 'live'),
    backupDir = join(root, 'backup')
  const db = await connect({ dir })
  await db.transaction((q) =>
    readFile(
      new URL(
        '../packages/db/prisma/migrations/0001_demo/migration.sql',
        import.meta.url,
      ),
      'utf8',
    ).then((sql) => q(sql)),
  )
  await new Store<State>(db).seed(seed)
  await db.close()
  const upgraded = await connect({ dir, backupDir })
  try {
    await migrate(upgraded)
    assert(await new Store(upgraded).verify())
  } finally {
    await upgraded.close()
  }
  const archive = await readFile(
    join(backupDir, 'before-work-management.tar.gz'),
  )
  const restored = await PGlite.create({
    loadDataDir: new Blob([new Uint8Array(archive)]),
  })
  try {
    const { rows } = await restored.query<{ data: State }>(
      'SELECT data FROM meridian.version WHERE revision=1',
    )
    assert.deepEqual(rows[0].data.matters, seed().matters)
  } finally {
    await restored.close()
  }
})

test('staff propose severity and only the responsible head or M&E manager can confirm it', () => {
  let state=apply(seed(),issue.owner,issue)
  const record=state.portfolio!.issues[0]
  assert.equal(record.severityConfirmation,'Proposed')
  const change={type:'portfolio',op:'severity',id:record.id,priority:'Normal',note:'Reviewed impact.'}
  for(const actor of [issue.owner,'reviewer','studio-head']){
    assert.throws(()=>apply(state,actor,change),Denied)
  }
  for(const actor of ['ebt-ob-manager','manager']){
    const reviewed=apply(state,actor,change).portfolio!.issues[0]
    assert.equal(reviewed.priority,'Normal')
    assert.equal(reviewed.severityConfirmation,'Confirmed')
    assert.equal(apply(seed(),actor,issue).portfolio!.issues[0].severityConfirmation,'Confirmed')
  }
})
