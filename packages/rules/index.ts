import { Decimal } from 'decimal.js'

export type Value = string | null
export type Rating = 1 | 2 | 3 | 4 | 5 | 6
export type Direction = 'Higher' | 'Lower'
export type Period = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'H1' | 'FY' | 'YTD'
export type Mode = 'historical' | 'proposed'
export interface Series {
  settings?: Settings
  targets: readonly Value[] // four slots for Q1 to Q4
  actuals: readonly Value[] // four slots for Q1 to Q4
  annual: Value
  alv: Value // annual absolute allowance in the same unit as the results
  aggregation: 'Sum' | 'Latest'
  direction: Direction
  period: Period
  through?: 1 | 2 | 3 | 4 // required for YTD
  reconciledFY?: { actual: string; approvalRef: string } // independently approved Sum in proposed FY only
  mode?: Mode // defaults to proposed
  due?: readonly boolean[] // one per quarter. Proposed mode defaults to targeted quarters.
}
export interface PeriodResult {
  actual: Value
  target: Value
  alv: string
  complete: boolean
  stale: boolean
  observedQuarter: 1 | 2 | 3 | 4 | null // Latest only
  system: Rating | null
  status: 'Achieved' | 'Within ALV' | 'Off-track' | 'Incomplete' | 'Not reported' | 'No target'
}
export interface Ratings {
  system?: Rating | null
  self?: Rating | null
  consultant?: Rating | null
  agreed?: Rating | null
}
export interface Selection {
  rating: Rating | null
  basis: 'Agreed' | 'Consultant' | 'Self' | 'System' | 'Not rated'
  review: boolean
  contribution: Value
}
export interface Weighted {
  weight: string
  rating: Rating | null
  measured: boolean
  verified: boolean // formal sign-off only
  complete?: boolean
}
export interface Summary {
  score: Value
  contribution: string
  totalWeight: string
  ratedWeight: string
  measuredWeight: string
  verifiedWeight: string
  completeWeight: string
  coverage: Value
  measuredCoverage: Value
  verifiedCoverage: Value
  measuredScore: Value
  verifiedScore: Value
  completeScore: Value
  completeCoverage: Value
}

export interface Settings {
  readonly version: string
  readonly rating5: string
  readonly rating6: string
  readonly defaultAlv: string
  readonly reviewGap: number
}

export const PROPOSED: Settings = Object.freeze({
  version: 'demo-2026.1-proposed',
  rating5: '1.10',
  rating6: '1.30',
  defaultAlv: '0.10',
  reviewGap: 2,
})
export const RULE_VERSION = PROPOSED.version

// Isolate the arithmetic context from all consumer settings. No rounding of
// comparisons or contributions. Only recurring divisions require precision.
const D = Decimal.clone({ precision: 96, rounding: Decimal.ROUND_HALF_UP })
const zero = new D('0')
function guard(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RangeError(message)
}
function number(value: string): Decimal {
  // Normalised units only. Reject percentages, scale suffixes, exponents,
  // accidental binary values, ambiguous separators, whitespace and blanks.
  guard(
    typeof value === 'string' && /^-?(?:\d{1,30}(?:\.\d{1,18})?|\.\d{1,18})$/.test(value),
    'Expected a normalised decimal string.',
  )
  return new D(value)
}
function optional(value: Value): Decimal | null {
  return value === null ? null : number(value)
}
function nonNegative(value: string): Decimal {
  const result = number(value)
  guard(result.gte(0), 'Weight and allowance must be non-negative.')
  return result
}
function text(value: Decimal | null): Value {
  return value === null ? null : value.toFixed()
}
function divide(numerator: Decimal, denominator: Decimal): Value {
  return denominator.isZero() ? null : numerator.div(denominator).toFixed()
}
export function ratio(numerator: Value, denominator: Value): Value {
  const n = optional(numerator),
    d = optional(denominator)
  return n === null || d === null ? null : divide(n, d)
}
function validateSettings(s: Settings) {
  const five = number(s.rating5),
    six = number(s.rating6),
    fallback = nonNegative(s.defaultAlv)
  guard(
    typeof s.version === 'string' &&
      !!s.version.trim() &&
      five.gt(1) &&
      six.gt(five) &&
      six.lte(2) &&
      fallback.lte(1) &&
      Number.isInteger(s.reviewGap) &&
      s.reviewGap > 0 &&
      s.reviewGap <= 5,
    'Invalid rating settings.',
  )
  return { five, six, fallback }
}
function format(value: Value, digits: number, factor: 1 | 100): string {
  if (value === null) return '—'
  // A calculated fraction can be longer than any input field.
  guard(
    typeof value === 'string' &&
      /^-?(?:\d{1,96}(?:\.\d{1,192})?|\.\d{1,192})$/.test(value) &&
      Number.isInteger(digits) &&
      digits >= 0 &&
      digits <= 18,
    'Invalid display value or precision.',
  )
  const result = new D(value).times(factor).toDecimalPlaces(digits, Decimal.ROUND_HALF_UP)
  return result.toFixed(digits)
}
export function display(value: Value, digits = 2) {
  return format(value, digits, 1)
}
export function percent(value: Value, digits = 2) {
  return format(value, digits, 100) + (value === null ? '' : '%')
}

function band(
  a: Decimal | null,
  t: Decimal | null,
  l: Decimal,
  d: Direction,
  s: Settings,
): Rating | null {
  const { five, six } = validateSettings(s)
  guard(d === 'Higher' || d === 'Lower', 'Unknown performance direction.')
  if (a === null || t === null) return null
  if (d === 'Higher') {
    if (t.lte(0)) return a.gte(t) ? 4 : 2
    if (a.lte(0)) return 1
    if (a.gte(t.times(six))) return 6
    if (a.gte(t.times(five))) return 5
    if (a.gte(t)) return 4
    return t.minus(a).lte(l) ? 3 : 2
  }
  // A lower-is-better zero is favourable. Ratios never determine the
  // result for zero or negative targets.
  if (a.gt(t)) return a.minus(t).lte(l) ? 3 : 2
  if (t.lte(0)) return 4
  if (a.lte(t.times(new D('2').minus(six)))) return 6
  if (a.lte(t.times(new D('2').minus(five)))) return 5
  return 4
}
export function rate(
  actual: Value,
  target: Value,
  alv: string,
  direction: Direction,
  settings: Settings = PROPOSED,
): Rating | null {
  return band(optional(actual), optional(target), nonNegative(alv), direction, settings)
}
type Q = 1 | 2 | 3 | 4
const quarters: Record<Exclude<Period, 'YTD'>, Q> = { Q1: 1, Q2: 2, Q3: 3, Q4: 4, H1: 2, FY: 4 }
function vector(values: readonly Value[]): (Decimal | null)[] {
  guard(Array.isArray(values) && values.length === 4, 'Specify Q1 through Q4, using null for a blank.')
  return Array.from(values, optional)
}
function last(values: (Decimal | null)[]): number {
  for (let i = values.length - 1; i >= 0; i--) if (values[i] !== null) return i
  return -1
}
function sum(values: (Decimal | null)[]): Decimal | null {
  let result: Decimal | null = null
  for (const value of values) if (value !== null) result = (result ?? zero).plus(value)
  return result
}
export function period(input: Series): PeriodResult {
  const {
    annual,
    period: p,
    mode = 'proposed',
    aggregation,
    settings = PROPOSED,
    due,
    reconciledFY,
  } = input
  const { fallback } = validateSettings(settings)
  guard(mode === 'historical' || mode === 'proposed', 'Choose the historical or proposed rules.')
  guard(aggregation === 'Sum' || aggregation === 'Latest', 'Unknown aggregation method.')
  const end = p === 'YTD' ? input.through : quarters[p]
  guard(end && [1, 2, 3, 4].includes(end), 'Choose a reporting quarter.')
  const single = p !== 'H1' && p !== 'FY' && p !== 'YTD'
  const start = single ? end - 1 : 0
  const flow = aggregation === 'Sum'
  const history = mode === 'historical'
  const fullTarget = optional(annual)
  const targets = vector(input.targets).slice(start, end)
  const values = vector(input.actuals).slice(start, end)
  guard(
    due === undefined ||
      (Array.isArray(due) && due.length === 4 && Array.from(due).every((v) => typeof v === 'boolean')),
    'Invalid reporting schedule.',
  )
  const required = targets.map((t, i) => (!history && due !== undefined ? due[start + i] : t !== null))
  const lastObservation = last(values)
  const annualAllowance =
    input.alv === null ? (fullTarget?.abs().times(fallback) ?? zero) : nonNegative(input.alv)
  const allowance = flow ? annualAllowance.times(values.length).div(4) : annualAllowance
  const milestone = flow
    ? sum(targets)
    : history
      ? (targets[last(targets)] ?? null)
      : targets[targets.length - 1]
  const missingDueTarget =
    !history && flow && required.some((needed, i) => needed && targets[i] === null)
  const target =
    p === 'FY' ? (fullTarget ?? (history ? milestone : null)) : missingDueTarget ? null : milestone
  let actual = flow ? sum(values) : (values[lastObservation] ?? null)
  let complete = flow
    ? required.every((needed, i) => !needed || values[i] !== null)
    : values[values.length - 1] !== null
  if (history && p === 'FY') complete = values[3] !== null
  if (!history && flow && !required.some(Boolean)) complete = false
  if (reconciledFY !== undefined) {
    guard(
      flow &&
        p === 'FY' &&
        !history &&
        typeof reconciledFY?.approvalRef === 'string' &&
        !!reconciledFY.approvalRef.trim(),
      'Only an approved full-year flow reconciliation can replace period flows.',
    )
    actual = number(reconciledFY.actual)
    complete = true
  }
  complete = complete && actual !== null && target !== null
  const system = complete ? band(actual, target, allowance, input.direction, settings) : null
  const status =
    target === null
      ? 'No target'
      : actual === null
        ? 'Not reported'
        : system === null
          ? 'Incomplete'
          : system >= 4
            ? 'Achieved'
            : system === 3
              ? 'Within ALV'
              : 'Off-track'
  return {
    actual: text(actual),
    target: text(target),
    alv: allowance.toFixed(),
    complete,
    system,
    status,
    stale: !flow && lastObservation >= 0 && lastObservation !== values.length - 1,
    observedQuarter: flow || lastObservation < 0 ? null : ((start + lastObservation + 1) as Q),
  }
}
function validRating(r: Rating | null) {
  guard(
    r === null || (Number.isInteger(r) && r >= 1 && r <= 6),
    'A rating must be an integer from 1 to 6 or blank.',
  )
}
export function select(
  ratings: Ratings,
  weight: string,
  method: 'integrated' | 'tracker' = 'integrated',
  settings: Settings = PROPOSED,
): Selection {
  validateSettings(settings)
  guard(method === 'integrated' || method === 'tracker', 'Unknown source method.')
  const { system = null, self = null, consultant = null, agreed = null } = ratings
  for (const r of [agreed, consultant, self, system]) validRating(r)
  const w = nonNegative(weight)
  const rating = method === 'tracker' ? agreed : (agreed ?? consultant ?? self ?? system)
  const basis =
    rating === null
      ? 'Not rated'
      : agreed !== null
        ? 'Agreed'
        : consultant !== null
          ? 'Consultant'
          : self !== null
            ? 'Self'
            : 'System'
  const review = self !== null && system !== null && Math.abs(self - system) >= settings.reviewGap
  return {
    rating,
    basis,
    review,
    contribution: rating === null ? null : w.times(rating).div(100).toFixed(),
  }
}
export function basisLabel(basis: Selection['basis']) {
  return basis === 'System' ? 'System (provisional)' : basis
}

function subset() {
  return { weight: zero, rated: zero, points: zero }
}
function add(item: ReturnType<typeof subset>, w: Decimal, rating: Rating | null) {
  item.weight = item.weight.plus(w)
  if (rating !== null) {
    item.rated = item.rated.plus(w)
    item.points = item.points.plus(w.times(rating))
  }
}
export function score(lines: readonly Weighted[]): Summary {
  const all = subset(),
    measured = subset(),
    verified = subset(),
    complete = subset()
  for (const line of lines) {
    validRating(line.rating)
    const weight = nonNegative(line.weight)
    add(all, weight, line.rating)
    if (line.measured === true) {
      add(measured, weight, line.rating)
      if (line.verified === true) add(verified, weight, line.rating)
      if (line.complete === true) add(complete, weight, line.rating)
    }
  }
  return {
    score: divide(all.points, all.rated),
    contribution: all.points.div(100).toFixed(),
    totalWeight: all.weight.toFixed(),
    ratedWeight: all.rated.toFixed(),
    measuredWeight: measured.weight.toFixed(),
    verifiedWeight: verified.weight.toFixed(),
    completeWeight: complete.weight.toFixed(),
    coverage: divide(all.rated, all.weight),
    measuredCoverage: divide(measured.weight, all.weight),
    verifiedCoverage: divide(verified.weight, all.weight),
    completeCoverage: divide(complete.weight, all.weight),
    measuredScore: divide(measured.points, measured.rated),
    verifiedScore: divide(verified.points, verified.rated),
    completeScore: divide(complete.points, complete.rated),
  }
}

export function phaseCheck(
  annual: Value,
  targets: readonly Value[],
  aggregation: Series['aggregation'],
): string {
  const year = optional(annual),
    t = vector(targets)
  if (year === null) return 'Annual target missing'
  if (last(t) < 0) return 'Phasing required'
  if (aggregation === 'Latest') {
    const end = t[3]
    if (end === null) return 'Q4 target missing'
    return end.minus(year).abs().gt('0.0001') ? 'Q4 target differs from annual' : 'OK'
  }
  guard(aggregation === 'Sum', 'Unknown aggregation method.')
  const tolerance = D.max(year.abs(), 1).times('0.001')
  return sum(t)!.minus(year).abs().gt(tolerance) ? 'Q targets do not add to annual' : 'OK'
}
export function targetCheck(
  signed: Value,
  registered: Value,
  signedUnit?: string,
  registerUnit?: string,
): string {
  const contract = optional(signed),
    indicator = optional(registered)
  if (contract === null) return 'No numeric target'
  if (indicator === null) return 'Register target missing'
  if (signedUnit !== registerUnit) return 'Unit mismatch'
  const tolerance = D.max(contract.abs(), 1).times('0.0001')
  return contract.minus(indicator).abs().gt(tolerance) ? 'Differs' : 'Match'
}
