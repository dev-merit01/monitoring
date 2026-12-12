import test from 'node:test'
import assert from 'node:assert/strict'
import * as fc from 'fast-check'
import { Decimal } from 'decimal.js'
import {
  PROPOSED,
  RULE_VERSION,
  basisLabel,
  display,
  percent,
  period,
  phaseCheck,
  rate,
  ratio,
  score,
  select,
  targetCheck,
  type Direction,
  type Rating,
  type Series,
  type Weighted,
} from '../packages/rules'

const annual: Series = {
  targets: ['100', '100', '100', '100'],
  actuals: ['100', null, '100', '100'],
  annual: '400',
  alv: '40',
  direction: 'Higher',
  aggregation: 'Sum',
  period: 'FY',
}
const h1: Series = {
  ...annual,
  period: 'H1',
  aggregation: 'Latest',
  annual: '85',
  targets: ['80', '85', null, null],
  actuals: ['82', null, null, null],
  alv: '4',
}

test('The proposed rating scale includes each threshold and both directions', () => {
  const cases: [Direction, string, string, string[], number[]][] = [
    ['Higher', '100', '10', ['-1', '0', '89', '90', '100', '110', '130'], [1, 1, 2, 3, 4, 5, 6]],
    ['Lower', '100', '10', ['111', '110', '100', '90', '70', '0'], [2, 3, 4, 5, 6, 6]],
    ['Higher', '0', '2', ['-1', '0', '1', '3'], [2, 4, 4, 4]],
    ['Lower', '0', '2', ['-1', '0', '1', '3'], [4, 4, 3, 2]],
    ['Higher', '-2', '2', ['-3', '-2', '-1'], [2, 4, 4]],
    ['Lower', '-2', '2', ['-3', '-2', '-1', '1'], [4, 4, 3, 2]],
  ]
  for (const [direction, target, alv, actuals, expected] of cases)
    assert.deepEqual(
      actuals.map((a) => rate(a, target, alv, direction)),
      expected,
    )
  assert.equal(rate(null, '100', '10', 'Higher'), null)
  assert.equal(rate('0', null, '10', 'Higher'), null)
  assert.equal(rate('99.9999999', '100', '0', 'Higher'), 2)
  assert.equal(rate('.68', '.70', '.02', 'Higher'), 3)
  assert.equal(rate('.68', '.70', '.014', 'Higher'), 2)
  assert.equal(rate('0.11', '0.1', '0', 'Higher'), 5)
})

test('Settings are versioned and can be changed without mutating a prior rating', () => {
  const revised = {
    ...PROPOSED,
    version: 'rehearsal-2',
    rating5: '1.2',
    rating6: '1.4',
    defaultAlv: '.2',
    reviewGap: 3,
  }
  assert.equal(RULE_VERSION, PROPOSED.version)
  assert.equal(rate('110', '100', '10', 'Higher', revised), 4)
  assert.equal(rate('90', '100', '10', 'Lower', revised), 4)
  assert.equal(rate('110', '100', '10', 'Higher'), 5)
  assert.equal(period({ ...annual, alv: null, period: 'Q1', settings: revised }).alv, '20')
  assert.equal(select({ self: 5, system: 3 }, '10', 'integrated', revised).review, false)
  for (const bad of [
    { version: '' },
    { rating5: '1' },
    { rating6: '1.10' },
    { rating6: '2.1' },
    { defaultAlv: '-0.1' },
    { reviewGap: 0 },
  ])
    assert.throws(() => period({ ...annual, settings: { ...PROPOSED, ...bad } }), RangeError)
})

test('A partial FY cannot pass as a full result without an independent decision', () => {
  assert.equal(period({ ...annual, mode: 'historical' }).system, 2)
  const missing = period(annual)
  assert.deepEqual(
    [missing.actual, missing.complete, missing.status, missing.system],
    ['300', false, 'Incomplete', null],
  )
  assert.equal(period({ ...annual, due: [true, false, true, true] }).complete, true)
  const reconciled = period({ ...annual, reconciledFY: { actual: '402', approvalRef: 'TEST-FY' } })
  assert.deepEqual([reconciled.actual, reconciled.system], ['402', 4])
  const noAnnual = { ...annual, annual: null }
  assert.equal(period(noAnnual).target, null)
  assert.equal(period({ ...noAnnual, mode: 'historical' }).target, '400')
  assert.equal(
    period({ ...noAnnual, reconciledFY: { actual: '402', approvalRef: 'TEST-FY' } }).status,
    'No target',
  )
  assert.throws(
    () => period({ ...annual, reconciledFY: { actual: '402', approvalRef: '  ' } }),
    RangeError,
  )
  for (const invalid of [
    { ...annual, mode: 'historical' } as const,
    h1,
    { ...annual, period: 'Q1' } as const,
  ])
    assert.throws(
      () => period({ ...invalid, reconciledFY: { actual: '400', approvalRef: 'TEST' } }),
      RangeError,
    )
})

test('Shared training programme observations can be rolled up once, independently of contract ratings', () => {
  const training: Series = {
    ...annual,
    targets: ['10', '10', '10', '10'],
    actuals: ['8', '12', null, null],
    annual: '40',
    alv: '4',
  }
  const p1 = period({ ...training, period: 'Q1' }),
    p2 = period({ ...training, period: 'Q2' }),
    half = period({ ...training, period: 'H1' })
  assert.deepEqual([p1.system, p2.system, half.system], [2, 5, 4])
  assert.deepEqual([half.actual, half.target, half.alv], ['20', '20', '2'])
  assert.deepEqual(half, period({ ...training, period: 'YTD', through: 2 }))
  assert.equal(period({ ...training, period: 'YTD', through: 3 }).status, 'Incomplete')
  assert.equal(period({ ...training, period: 'Q3' }).status, 'Not reported')
  assert.equal(period({ ...training, period: 'Q2', alv: '0' }).alv, '0')
  assert.equal(period({ ...training, period: 'Q2', alv: null }).alv, '1')
  assert.equal(
    period({ ...training, period: 'Q2', alv: null, annual: null, mode: 'historical' }).alv,
    '0',
  )
  assert.deepEqual(select({ system: half.system, self: 5 }, '12'), {
    rating: 5,
    basis: 'Self',
    contribution: '0.6',
    review: false,
  })
})

test('Latest preserves the source quarter, rejects stale closing observations and applies the unscaled allowance', () => {
  const stale = period(h1)
  assert.deepEqual(
    [stale.actual, stale.observedQuarter, stale.stale, stale.alv, stale.system, stale.status],
    ['82', 1, true, '4', null, 'Incomplete'],
  )
  assert.equal(period({ ...h1, period: 'Q2' }).actual, null)
  const closing = period({ ...h1, actuals: ['82', '0', '79', '88'] })
  assert.deepEqual(
    [closing.actual, closing.observedQuarter, closing.stale, closing.system],
    ['0', 2, false, 1],
  )
  const noTarget = { ...h1, targets: ['80', null, null, null] }
  assert.equal(period(noTarget).status, 'No target')
  assert.equal(period({ ...noTarget, mode: 'historical' }).target, '80')
  assert.equal(period({ ...h1, period: 'FY', annual: null, mode: 'historical' }).target, '85')
  assert.equal(period({ ...h1, period: 'FY', annual: null }).target, null)
})

test('Human sources take precedence without creating unsupported agreement', () => {
  const choices = { self: 5, system: 3 } as const
  const noAgreement = select(choices, '12', 'tracker')
  assert.equal(noAgreement.rating, null)
  assert.equal(noAgreement.contribution, null)
  assert.equal(select(choices, '12', 'integrated').review, true)
  assert.equal(select({ system: 5, self: 3 }, '12').review, true)
  assert.equal(select({ system: 5, self: 4 }, '12').review, false)
  assert.equal(select({ ...choices, consultant: 2 }, '12').basis, 'Consultant')
  assert.equal(select({ ...choices, consultant: 2, agreed: 1 }, '12').rating, 1)
  assert.equal(select({ ...choices, agreed: 3 }, '12', 'tracker').contribution, '0.36')
  assert.equal(basisLabel(select({ system: 4 }, '12').basis), 'System (provisional)')
  assert.equal(select({}, '88').basis, 'Not rated')
})

test('Overweight contract keeps all signed points, with distinct rated, measured, complete and verified coverage', () => {
  const lines: Weighted[] = [
    { weight: '12', rating: 5, measured: true, verified: false, complete: true },
    { weight: '8', rating: 3, measured: false, verified: false },
    { weight: '83', rating: null, measured: false, verified: false },
  ]
  const result = score(lines)
  assert.deepEqual(
    [
      result.totalWeight,
      result.ratedWeight,
      result.measuredWeight,
      result.completeWeight,
      result.verifiedWeight,
    ],
    ['103', '20', '12', '12', '0'],
  )
  assert.deepEqual(
    [
      result.score,
      result.contribution,
      result.measuredScore,
      result.completeScore,
      result.verifiedScore,
    ],
    ['4.2', '0.84', '5', '5', null],
  )
  assert.deepEqual(
    [display(result.coverage, 6), display(result.measuredCoverage, 6), result.verifiedCoverage],
    ['0.194175', '0.116505', '0'],
  )
  const unscored = score([{ weight: '2', rating: null, measured: true, verified: true }])
  assert.deepEqual(
    [unscored.score, unscored.measuredWeight, unscored.verifiedCoverage, unscored.verifiedScore],
    [null, '2', '1', null],
  )
  assert.equal(score([]).coverage, null)
  assert.equal(score([{ weight: '0', rating: 5, measured: true, verified: true }]).score, null)
})

test('Reconciliation distinguishes missing targets, units and threshold edges', () => {
  assert.equal(targetCheck('0', null), 'Register target missing')
  assert.equal(targetCheck(null, '0'), 'No numeric target')
  assert.equal(targetCheck('1', '1', 'Number', '%'), 'Unit mismatch')
  assert.equal(targetCheck('10000', '10001'), 'Match')
  assert.equal(targetCheck('10000', '10001.000001'), 'Differs')
  assert.equal(phaseCheck('40', ['10', '10', '10', '10.04'], 'Sum'), 'OK')
  assert.equal(phaseCheck('40', ['10', '10', '10', '10.04001'], 'Sum'), 'Q targets do not add to annual')
  assert.equal(phaseCheck('1', [null, null, '1', null], 'Latest'), 'Q4 target missing')
  assert.equal(phaseCheck('1', [null, null, '1', '0.9999'], 'Latest'), 'OK')
  assert.equal(phaseCheck('1', [null, null, '1', '0.99989'], 'Latest'), 'Q4 target differs from annual')
  assert.equal(phaseCheck(null, [null, null, null, null], 'Sum'), 'Annual target missing')
  assert.equal(phaseCheck('40', [null, null, null, null], 'Sum'), 'Phasing required')
})

test('Display is half up, including negative ties, and never renders a zero-denominator ratio', () => {
  assert.equal(display('0.025'), '0.03')
  assert.equal(display('-0.035'), '-0.04')
  assert.equal(percent(ratio('12', '103')), '11.65%')
  assert.equal(percent(ratio('4', '0')), '—')
  assert.equal(display(null), '—')
  assert.equal(ratio(null, '4'), null)
  assert.equal(ratio('0', '3'), '0')
})

test('Guard against ambiguous formats, invalid schedules and invalid rating sources', () => {
  for (const bad of [
    '',
    ' ',
    '5%',
    '1,000',
    '0x10',
    '1e10',
    '-Infinity',
    'NaN',
    '1.0000000000000000001',
    100 as unknown as string,
  ])
    assert.throws(() => rate(bad, '100', '1', 'Higher'), RangeError)
  for (const bad of [0, 7, 1.2, Infinity])
    assert.throws(() => select({ agreed: 4, self: bad as Rating }, '15'), RangeError)
  assert.throws(() => select({}, '-1'), RangeError)
  assert.throws(() => rate('1', '1', '-1', 'Higher'), RangeError)
  assert.throws(() => period({ ...annual, period: 'YTD' }), RangeError)
  assert.throws(() => period({ ...annual, actuals: ['100'] }), RangeError)
  assert.throws(() => period({ ...annual, due: [true, false] }), RangeError)
})

const options = { numRuns: 500, seed: 81267 }
test('Property • direction is monotone, including the mirrored positive-target bands', () => {
  const amount = fc.integer({ min: -1_000_000, max: 1_000_000 })
  const positive = fc.integer({ min: 1, max: 1_000_000 })
  fc.assert(
    fc.property(amount, amount, positive, positive, (a, b, t, l) => {
      const small = String(Math.min(a, b)),
        large = String(Math.max(a, b))
      const hi = (v: string) => rate(v, String(t), String(l), 'Higher')!
      const lo = (v: string) => rate(v, String(t), String(l), 'Lower')!
      assert.ok(hi(small) <= hi(large))
      assert.ok(lo(small) >= lo(large))
      const positiveActual = String(Math.abs(a) + 1)
      assert.equal(hi(positiveActual), lo(new Decimal(t).times(2).minus(positiveActual).toFixed()))
    }),
    options,
  )
})

test('Property • weight rescaling and permutation preserve normalised scores and coverage', () => {
  const line = fc.record({
    weight: fc.integer({ min: 1, max: 1000 }).map(String),
    rating: fc.constantFrom<Rating | null>(null, 1, 2, 3, 4, 5, 6),
    measured: fc.boolean(),
    verified: fc.boolean(),
  })
  fc.assert(
    fc.property(
      fc.array(line, { minLength: 1, maxLength: 16 }),
      fc.integer({ min: 1, max: 100 }),
      (rows, scale) => {
        const scaled = rows.map((r) => ({ ...r, weight: new Decimal(r.weight).times(scale).toFixed() }))
        const result = score(rows)
        assert.deepEqual(score(rows.slice().reverse()), result)
        assert.equal(score(scaled).score, result.score)
        assert.equal(score(scaled).coverage, result.coverage)
        const rawPoints = rows.reduce((sum, r) => sum + BigInt(r.weight) * BigInt(r.rating ?? 0), 0n)
        assert.equal(new Decimal(result.contribution).times(100).toFixed(), rawPoints.toString())
        if (result.score !== null)
          assert.ok(new Decimal(result.score).gte(1) && new Decimal(result.score).lte(6))
      },
    ),
    options,
  )
})
