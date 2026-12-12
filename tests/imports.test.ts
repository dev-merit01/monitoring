import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { analyse, bytes, verify } from '../packages/imports'

const names = ['ceo', 'integrated'] as const
test('Only each approved workbook matches its own family, contents and exact size', () => {
  const report = analyse()
  for (const name of names) {
    const expected = readFileSync(new URL('../fixtures/' + name + '.xlsx', import.meta.url))
    const original = bytes(name)
    assert.ok(expected.equals(original))
    assert.equal(
      createHash('sha256').update(expected).digest('hex'),
      report[name === 'ceo' ? 'ceoHash' : 'integratedHash'],
    )
    assert.ok(verify(name, original))
    assert.equal(verify(name === 'ceo' ? 'integrated' : 'ceo', original), false)
    assert.equal(verify(name, original.slice(1)), false)
    original[original.length - 1] ^= 1
    assert.equal(verify(name, original), false)
    assert.ok(expected.equals(bytes(name)))
    const input = { ceo: bytes('ceo'), integrated: bytes('integrated'), [name]: original }
    assert.throws(() => analyse(input), /original fictional/)
  }
  assert.throws(
    () => analyse({ ceo: bytes('integrated'), integrated: bytes('ceo') }),
    /original fictional/,
  )
  assert.throws(
    () => analyse({ ceo: new Uint8Array(0), integrated: new Uint8Array(0) }),
    /original fictional/,
  )
})

test('All cached formulas in two independent workbooks match historical replay', () => {
  const report = analyse({ ceo: bytes('ceo'), integrated: bytes('integrated') })
  assert.deepEqual(report.mismatches, [])
  assert.equal(report.formulas, 60 + 885)
  assert.equal(report.sheets, 24)
  assert.equal(report.checks, 1205)
  assert.equal(report.rows.length, 12)
  assert.deepEqual(Object.keys(report.summaries), [
    'CEO|Q1',
    'CEO|Q2',
    'CEO|Q3',
    'CEO|Q4',
    'BC|H1',
    'BC|FY',
  ])
  assert.equal(report.summaries['CEO|Q4'].score, null)
  assert.equal(report.summaries['BC|FY'].score, null)
  assert.equal(report.trackerTotals.Q3, null)
  assert.equal(report.trackerTotals.Q4, null)
})

test('Keep contradictory claims and working scores distinct, including original formula and source', () => {
  const { rows, totals } = analyse()
  const source = (sheet: string, cell: string) => {
    const row = rows.find((r) => r.sheet === sheet && r.cell === cell)
    assert.ok(row)
    return row
  }
  const statement = source('Summary Dashboard', 'F10')
  assert.equal(statement.amount, '3.20')
  assert.equal(statement.disposition, 'Conflict')
  assert.equal(source('Summary Dashboard', 'A34').amount, '3.30')
  const lines = source('CEO Q2 2026', 'D65')
  assert.equal(lines.amount, '2.44')
  assert.match(lines.formula ?? '', /SUM\(M9:M15\)/)
  assert.equal(lines.source, 'ceo')
  assert.equal(source('CEO Q2 2026', 'L9').raw, '')
  assert.equal(source('Quarterly_Return', 'G5').amount, '12')
  assert.equal(source('Quarterly_Return', 'G6').amount, '—')
  assert.equal(source('Ratings_Log', 'J15').disposition, 'Review')
  assert.equal(source('September_Ministry', 'G15').amount, '-5')
  assert.equal(totals.integratedQ2, '5')
  assert.equal(totals.ratedCoverageQ2, '0.57')
})

test('Chair H1 normalisation uses mapped weight, measured and formal verification stay distinct', () => {
  const result = analyse().summaries['BC|H1']
  assert.equal(result.totalWeight, '103')
  assert.equal(result.ratedWeight, '20')
  assert.equal(result.measuredWeight, '12')
  assert.equal(result.contribution, '0.84')
  assert.equal(result.score, '4.2')
  assert.equal(result.measuredScore, '5')
  assert.equal(result.verifiedWeight, '0')
  assert.equal(result.verifiedScore, null)
  assert.equal(analyse().summaries['CEO|Q2'].verifiedWeight, '0')
})

test('Repeated staging and edited return objects cannot change the reference', () => {
  const copy = analyse()
  copy.summaries['CEO|Q2'].score = '6'
  copy.rows[0].amount = '0'
  copy.mismatches.push('changed')
  const fresh = analyse()
  assert.equal(fresh.summaries['CEO|Q2'].score, '5')
  assert.equal(fresh.rows[0].amount, '3.20')
  assert.deepEqual(fresh.mismatches, [])
  assert.deepEqual(analyse({ ceo: bytes('ceo'), integrated: bytes('integrated') }), fresh)
})
