import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connect, migrate, restrict, Store } from '../packages/db/index'

// Exercise the foundation with a record shape independent of the legacy modules.
test('Rerunning the migration preserves records, audit history and tenant boundaries', async (t) => {
  const db = await connect({ dir: 'memory://' })
  t.after(() => db.close())
  await migrate(db)
  const a = new Store<{ title: string }>(db, 'fictional-board')
  const b = new Store<{ title: string }>(db, 'fictional-committee')
  await a.seed(() => ({ title: 'Review the transmitter maintenance schedule' }))
  await b.seed(() => ({ title: 'Review the audit minutes' }))
  const first = await a.read()
  await a.change(first.revision, 'demo-secretary', 'amend', () => ({
    title: 'Approve revised schedule',
  }))
  await migrate(db)
  assert.equal(await a.seed(() => ({ title: 'Should never overwrite' })), false)
  assert.equal((await a.read()).revision, 2)
  assert.equal((await b.read()).revision, 1)
  for (const operation of [
    "UPDATE meridian.version SET event='{}'",
    'DELETE FROM meridian.version',
  ]) {
    await assert.rejects(
      db.transaction(async (q) => {
        await restrict(q, 'fictional-board')
        await q(operation)
      }),
      /permission denied/i,
    )
  }
  assert.equal(await a.verify(), true)
  assert.equal(await b.verify(), true)
})
