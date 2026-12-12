/** XLSX replay for two exact, synthetic workbooks. No workbook formula is evaluated. */
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { Decimal } from 'decimal.js'
import { unzipSync, strFromU8 } from 'fflate'
import { XMLParser } from 'fast-xml-parser'
import { z } from 'zod'
import { basisLabel, period, score, select, phaseCheck, targetCheck, PROPOSED } from '../rules'
import type { Period, PeriodResult, Rating, Series, Summary, Value, Weighted } from '../rules'
import { fixtures } from './fixtures'

type Name = keyof typeof fixtures
type InputFiles = Record<Name, Uint8Array>
export type ReconciliationRow = {
  source: Name
  sheet: string
  cell: string
  label: string
  raw: string
  amount: string
  disposition: 'Conflict' | 'Review' | 'Retain' | 'Calculated' | 'Missing'
  formula: string | null
  reason: string
}

export function verify(name: Name, input: Uint8Array): boolean {
  if (!Object.hasOwn(fixtures, name) || !(input instanceof Uint8Array)) return false
  const ref = fixtures[name]
  return input.byteLength === ref.length && bytesToHex(sha256(input)) === ref.hash
}

export function bytes(name: Name): Uint8Array {
  if (!Object.hasOwn(fixtures, name)) throw Error('Unknown reference workbook')
  return Uint8Array.from(atob(fixtures[name].base64), (char) => char.charCodeAt(0))
}

const requireArray = <T extends z.ZodType>(schema: T) =>
  z.union([z.array(schema), schema.transform((x) => [x])])
const sheetsSchema = z.object({
  workbook: z.object({
    sheets: z.object({
      sheet: z.array(
        z.object({
          '@_name': z.string(),
          '@_r:id': z.string(),
        }),
      ),
    }),
  }),
})
const relationsSchema = z.object({
  Relationships: z.object({
    Relationship: z.array(
      z.object({
        '@_Id': z.string(),
        '@_Target': z.string(),
        '@_TargetMode': z.never().optional(),
      }),
    ),
  }),
})
const dictionarySchema = z.object({ sst: z.object({ si: z.array(z.object({ t: z.string() })) }) })
const cellSchema = z.object({
  '@_r': z.string().regex(/^[A-Z]{1,3}[1-9]\d*$/),
  '@_t': z.enum(['b', 'str', 's', 'n']).optional(),
  v: z.string().optional(),
  f: z.string().optional(),
})
const pageSchema = z.object({
  worksheet: z.object({
    sheetData: z.object({
      row: z.array(
        z.object({
          c: requireArray(cellSchema).optional(),
        }),
      ),
    }),
  }),
})
type Cell = { raw: string; formula: string | null }
class Sheet {
  readonly cells = new Map<string, Cell>()
  constructor(readonly title: string) {}
  raw(address: string) {
    return this.cells.get(address)?.raw ?? ''
  }
  required(address: string) {
    const val = this.raw(address)
    if (!val) throw Error('Expected value at ' + this.title + '!' + address)
    return val
  }
  value(address: string): Value {
    return this.raw(address) || null
  }
  rating(address: string): Rating | null {
    const val = this.value(address)
    if (val === null) return null
    if (!/^[1-6]$/.test(val)) throw Error('Invalid rating at ' + this.title + '!' + address)
    return Number(val) as Rating
  }
  records(column: string, start: number, end: number) {
    const result: number[] = []
    for (let n = start; n <= end; n++) if (this.raw(column + n)) result.push(n)
    return result
  }
}
function parse(name: Name) {
  // Decode only the embedded bytes, never a mutable upload buffer.
  const original = bytes(name)
  if (!verify(name, original)) throw Error('Reference file integrity check failed')
  const archive = unzipSync(original)
  const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: false, trimValues: false })
  function parseXml(path: string): unknown {
    if (!Object.hasOwn(archive, path)) throw Error('Missing workbook component')
    return parser.parse(strFromU8(archive[path]))
  }
  const sheets = sheetsSchema.parse(parseXml('xl/workbook.xml')).workbook.sheets.sheet
  const paths = new Map(
    relationsSchema
      .parse(parseXml('xl/_rels/workbook.xml.rels'))
      .Relationships.Relationship.map((link) => [link['@_Id'], link['@_Target']]),
  )
  const strings = dictionarySchema.parse(parseXml('xl/sharedStrings.xml')).sst.si
  const pages = new Map<string, Sheet>()
  for (const tab of sheets) {
    const path = paths.get(tab['@_r:id'])
    if (!path || !/^worksheets\/sheet\d+\.xml$/.test(path)) throw Error('Invalid worksheet reference')
    const page = new Sheet(tab['@_name'])
    if (pages.has(page.title)) throw Error('Repeated worksheet')
    const rows = pageSchema.parse(parseXml('xl/' + path)).worksheet.sheetData.row
    for (const r of rows) {
      for (const c of r.c ?? []) {
        const address = c['@_r']
        if (page.cells.has(address)) throw Error('Repeated cell address')
        const raw = c['@_t'] === 's' ? strings[Number(c.v)]?.t : (c.v ?? '')
        if (raw === undefined) throw Error('Invalid shared string')
        page.cells.set(address, { raw, formula: c.f ?? null })
      }
    }
    pages.set(page.title, page)
  }
  return {
    pages,
    sheet(title: string) {
      const page = pages.get(title)
      if (!page) throw Error('Missing worksheet ' + title)
      return page
    },
  }
}

const allPeriods: Period[] = ['Q1', 'Q2', 'Q3', 'Q4', 'H1', 'FY', 'YTD']
const quarters = allPeriods.slice(0, 4)
const columns = [
  ['I', 'O', 'U', 'AA'],
  ['J', 'P', 'V', 'AB'],
  ['K', 'Q', 'W', 'AC'],
  ['L', 'R', 'X', 'AD'],
  ['M', 'S', 'Y', 'AE'],
  ['N', 'T', 'Z', 'AF'],
  ['AG', 'AH', 'AI', 'AJ'],
]
const comparisonPrecision = (v: string) => new Decimal(v).toFixed(6, Decimal.ROUND_HALF_UP)
type GroupLine = Weighted & { section: string }
type Computed = string | number | boolean | null
type Workbook = ReturnType<typeof parse>

function replay(ceo: Workbook, integrated: Workbook) {
  let checks = 0,
    formulas = 0
  const mismatches: string[] = []
  const checked = new Set<string>()
  // Preserve blank cells. A missing measurement is never a measured zero.
  function check(page: Sheet, cell: string, expected: Computed, decimal = false) {
    const computed = typeof expected === 'boolean' ? (expected ? '1' : '0') : String(expected ?? '')
    const saved = page.raw(cell)
    const address = page.title + '!' + cell
    if (checked.has(address)) throw Error('Repeated comparison ' + address)
    checked.add(address)
    checks++
    if (page.cells.get(cell)?.formula) formulas++
    const equal =
      decimal && saved && computed
        ? comparisonPrecision(saved) === comparisonPrecision(computed)
        : saved === computed
    if (!equal)
      mismatches.push(
        address + ' saved ' + (saved || 'blank') + ' / calculated ' + (computed || 'blank'),
      )
  }
  function amount(page: Sheet, address: string, val: Computed) {
    check(page, address, val, true)
  }
  function ratio(a: Value, t: Value) {
    return a !== null && t !== null && !new Decimal(t).isZero() ? new Decimal(a).div(t).toFixed() : null
  }
  const trackerTotals: Record<string, Value> = {}
  for (const q of quarters) {
    const page = ceo.sheet('CEO ' + q + ' 2026')
    const lines: Weighted[] = []
    for (const n of page.records('A', 9, 57)) {
      const weight = page.required('D' + n)
      const picked = select(
        { self: page.rating('J' + n), consultant: page.rating('K' + n), agreed: page.rating('L' + n) },
        weight,
        'tracker',
      )
      amount(page, 'M' + n, picked.contribution)
      check(page, 'N' + n, picked.rating === null ? 'Pending' : 'Rated')
      lines.push({
        weight,
        rating: picked.rating,
        measured: page.value('I' + n) !== null,
        verified: false,
      })
    }
    const summary = score(lines)
    const aggregate = summary.score === null ? null : summary.contribution
    trackerTotals[q] = aggregate
    amount(page, 'D65', aggregate)
  }

  const settings = integrated.sheet('Settings'),
    register = integrated.sheet('Indicator_Register')
  const returns = integrated.sheet('Quarterly_Return'),
    calc = integrated.sheet('Calc')
  const links = integrated.sheet('Contract_Map'),
    log = integrated.sheet('Ratings_Log')
  const dashboard = integrated.sheet('Dashboard')
  const results = new Map<string, PeriodResult>()
  const registerRows = new Map<string, number>()
  const yearToDate: PeriodResult[] = []
  const getPeriod = (id: string, p: string) => {
    const r = results.get(id + '|' + p)
    if (!r) throw Error('Missing period result for ' + id + ' ' + p)
    return r
  }
  const through = Number(settings.required('B4'))
  if (through !== 2) throw Error('Fixed reference expects Q2')
  for (const n of register.records('A', 5, 77)) {
    const id = register.required('A' + n)
    registerRows.set(id, n)
    check(returns, 'A' + n, id)
    check(calc, 'A' + n, id)
    const aggregation = z.enum(['Latest', 'Sum']).parse(register.required('F' + n))
    const direction = z.enum(['Higher', 'Lower']).parse(register.required('G' + n))
    const targets = ['M', 'N', 'O', 'P'].map((c) => register.value(c + n))
    const actuals = ['F', 'G', 'H', 'I'].map((c) => returns.value(c + n))
    const annual = register.required('K' + n),
      alv = register.value('L' + n)
    const matches = phaseCheck(annual, targets, aggregation) === 'OK'
    check(register, 'Y' + n, matches ? 'OK' : 'Check')
    const policy = {
      ...PROPOSED,
      rating5: settings.required('B5'),
      rating6: settings.required('B6'),
      defaultAlv: settings.required('B7'),
    }
    const input: Omit<Series, 'period'> = {
      settings: policy,
      targets,
      actuals,
      annual,
      alv,
      aggregation,
      direction,
      through,
      mode: 'historical',
    }
    for (const [j, p] of allPeriods.entries()) {
      const result = period({ ...input, period: p })
      results.set(id + '|' + p, result)
      const [target, actual, allowance, system] = columns[j]
      amount(calc, target + n, result.target)
      amount(calc, actual + n, result.actual)
      amount(calc, allowance + n, result.alv)
      check(calc, system + n, result.system)
      if (p === 'FY') amount(calc, 'H' + n, result.alv)
      if (j >= 4) check(calc, ['AR', 'AS', 'AT'][j - 4] + n, result.complete)
      if (p === 'YTD') {
        yearToDate.push(result)
        amount(calc, 'AK' + n, ratio(result.actual, result.target))
        amount(calc, 'AL' + n, ratio(result.actual, annual))
        check(calc, 'AM' + n, result.status)
        check(returns, 'K' + n, result.status)
      }
    }
  }
  const mapped = new Map<string, { id: string; weight: string; section: string }>()
  for (const n of links.records('A', 5, 76)) {
    const id = links.required('I' + n)
    const benchmark = register.required('K' + registerRows.get(id))
    amount(links, 'J' + n, benchmark)
    check(links, 'K' + n, targetCheck(links.required('H' + n), benchmark))
    mapped.set(links.required('A' + n) + '|' + links.required('B' + n), {
      id,
      weight: links.required('F' + n),
      section: links.required('C' + n),
    })
  }

  const groups = new Map<string, GroupLine[]>()
  const selected = new Map<string, ReturnType<typeof select>>()
  for (const n of log.records('A', 5, 238)) {
    const contract = log.required('B' + n),
      p = log.required('C' + n),
      ref = log.required('D' + n)
    const key = contract + '|' + ref
    const line = mapped.get(key)
    if (!line) throw Error('Unmapped contract line ' + key)
    const { id, weight, section } = line
    check(log, 'A' + n, key + '|' + p)
    check(log, 'F' + n, id)
    check(log, 'G' + n, section)
    check(log, 'H' + n, weight)
    const computed = getPeriod(id, p)
    const measured = computed.actual !== null
    const choice = select(
      {
        system: computed.system,
        self: log.rating('J' + n),
        consultant: log.rating('K' + n),
        agreed: log.rating('L' + n),
      },
      weight,
    )
    selected.set(key + '|' + p, choice)
    const rated = choice.rating === null ? '0' : weight
    check(log, 'I' + n, computed.system)
    check(log, 'M' + n, choice.rating)
    check(log, 'N' + n, basisLabel(choice.basis))
    amount(log, 'O' + n, choice.contribution)
    check(log, 'P' + n, rated)
    check(log, 'Q' + n, choice.review ? 'Review' : null)
    check(log, 'R' + n, measured ? 'Yes' : 'No')
    amount(log, 'S' + n, measured ? choice.contribution : null)
    check(log, 'T' + n, measured ? rated : '0')
    const group = contract + '|' + p
    const lines = groups.get(group) ?? []
    lines.push({
      weight,
      section,
      rating: choice.rating,
      measured,
      complete: computed.complete,
      verified: p === 'Q2' && returns.raw('M' + registerRows.get(id)) === 'Y',
    })
    groups.set(group, lines)
  }
  const summaries: Record<string, Summary> = {}
  for (const [key, lines] of groups) summaries[key] = score(lines)
  for (const [contract, p, start] of [
    ['CEO', 'Q2', 80],
    ['BC', 'H1', 86],
  ] as const) {
    const card = integrated.sheet(contract + '_Scorecard')
    const all = groups.get(contract + '|' + p) ?? []
    check(card, 'B4', p)
    for (const n of card.records('A', 17, 74)) {
      const key = contract + '|' + card.required('A' + n)
      const choice = selected.get(key + '|' + p)
      const entry = mapped.get(key)
      if (!choice || !entry) throw Error('Missing selection ' + key)
      const { id, weight } = entry
      check(card, 'C' + n, id)
      check(card, 'E' + n, weight)
      const obs = getPeriod(id, p)
      amount(card, 'G' + n, obs.target)
      amount(card, 'H' + n, obs.actual)
      check(card, 'I' + n, obs.system)
      check(card, 'M' + n, choice.rating)
      amount(card, 'N' + n, choice.contribution)
      check(card, 'O' + n, basisLabel(choice.basis))
      check(card, 'P' + n, choice.review ? 'Review' : null)
      check(card, 'S' + n, p === 'Q2' ? returns.value('U' + registerRows.get(id)) : 'No H1 assessment')
    }
    for (let n = 7; n <= 12; n++) {
      const section = card.required('A' + n)
      const s = score(section === 'Total' ? all : all.filter((x) => x.section === section))
      check(card, 'C' + n, s.totalWeight)
      check(card, 'D' + n, s.ratedWeight)
      amount(card, 'E' + n, s.coverage)
      amount(card, 'F' + n, s.contribution)
      amount(card, 'G' + n, s.score)
      const row = n - 7 + start
      check(links, 'A' + row, contract)
      check(links, 'B' + row, section)
      check(links, 'D' + row, s.totalWeight)
      check(links, 'E' + row, s.totalWeight === links.raw('C' + row) ? 'OK' : 'Differs')
    }
  }

  const matrix = integrated.sheet('SP_Matrix')
  for (const n of matrix.records('A', 7, 44)) {
    const id = matrix.required('A' + n),
      y = getPeriod(id, 'YTD'),
      key = registerRows.get(id)
    amount(matrix, 'P' + n, y.target)
    amount(matrix, 'Q' + n, y.actual)
    amount(matrix, 'R' + n, ratio(y.actual, y.target))
    amount(matrix, 'S' + n, ratio(y.actual, register.value('K' + key)))
    check(matrix, 'T' + n, y.status)
    check(matrix, 'Z' + n, returns.value('U' + key))
  }
  for (const col of 'BCDEFG') {
    check(dashboard, col + 11, yearToDate.filter((r) => r.status === dashboard.raw(col + 5)).length)
  }
  const complete = yearToDate.filter((r) => r.complete)
  const onTrack = complete.filter((r) => r.status === 'Achieved' || r.status === 'Within ALV')
  check(dashboard, 'H11', yearToDate.length)
  amount(dashboard, 'I11', ratio(String(onTrack.length), String(complete.length)))
  check(dashboard, 'P6', registerRows.size)
  const exec = summaries['CEO|Q2'],
    chair = summaries['BC|H1']
  amount(dashboard, 'E20', exec.score)
  amount(dashboard, 'E21', exec.coverage)
  amount(dashboard, 'L20', chair.score)
  amount(dashboard, 'L21', chair.coverage)
  amount(dashboard, 'L22', chair.measuredScore)
  const training = integrated.sheet('Q3_Training_Detail')
  check(training, 'D24', training.records('B', 6, 7).length)
  check(training, 'F24', training.records('C', 6, 7).length)
  const ministry = integrated.sheet('September_Ministry')
  const difference = new Decimal(ministry.required('C15')).minus(ministry.required('E15')).toFixed()
  amount(ministry, 'G15', difference)

  const pages = [...ceo.pages.values(), ...integrated.pages.values()]
  for (const page of pages) {
    for (const [address, cell] of page.cells) {
      if (cell.formula && !checked.has(page.title + '!' + address))
        mismatches.push('No comparison for ' + page.title + '!' + address)
    }
  }
  const rows: ReconciliationRow[] = []
  function evidence(
    source: Name,
    title: string,
    address: string,
    label: string,
    disposition: ReconciliationRow['disposition'],
    reason: string,
    normalised?: Value,
  ) {
    const sheet = (source === 'ceo' ? ceo : integrated).sheet(title)
    const raw = sheet.raw(address)
    const amount = normalised === undefined ? raw : normalised
    rows.push({
      source,
      sheet: title,
      cell: address,
      label,
      raw,
      amount: amount || '—',
      disposition,
      formula: sheet.cells.get(address)?.formula ?? null,
      reason,
    })
  }
  const summary = ceo.sheet('Summary Dashboard')
  const highlight = summary.required('A34').match(/(\d+\.\d+)\s*\/\s*6/)?.[1]
  if (!highlight) throw Error('Missing Q2 narrative statement')
  evidence(
    'ceo',
    'Summary Dashboard',
    'F10',
    'Q2 dashboard score',
    'Conflict',
    'Stored figure differs from the agreed contributions.',
    new Decimal(summary.required('F10')).toFixed(2),
  )
  evidence(
    'ceo',
    'Summary Dashboard',
    'A34',
    'Q2 highlights score',
    'Conflict',
    'Historical narrative preserved separately.',
    highlight,
  )
  evidence(
    'ceo',
    'CEO Q2 2026',
    'D65',
    'Q2 agreed contributions',
    'Calculated',
    'Sum of agreed contributions on the tracker. Unrated lines remain blank.',
    trackerTotals.Q2,
  )
  evidence(
    'integrated',
    'Dashboard',
    'E20',
    'Q2 CEO working score',
    'Calculated',
    'Normalised by ' + exec.ratedWeight + ' rated points out of ' + exec.totalWeight + '.',
    exec.score,
  )
  evidence(
    'integrated',
    'Dashboard',
    'L20',
    'H1 Chair working score',
    'Calculated',
    'Normalised by ' + chair.ratedWeight + ' rated points out of ' + chair.totalWeight + '.',
    chair.score,
  )
  evidence(
    'ceo',
    'CEO Q2 2026',
    'L9',
    'Training agreement',
    'Missing',
    'Self rating 5 is present. The tracker requires an agreed rating.',
  )
  evidence(
    'integrated',
    'Quarterly_Return',
    'G5',
    'Q2 training programmes',
    'Retain',
    'Keep the original HR count pending reconciliation.',
  )
  evidence(
    'integrated',
    'Quarterly_Return',
    'G6',
    'Audience reach',
    'Missing',
    'No survey measurement. Preserve the blank.',
  )
  evidence(
    'integrated',
    'Contract_Map',
    'H7',
    'Signed licensing target',
    'Conflict',
    'The indicator register holds ' +
      register.raw('K7') +
      ' USD. Neither benchmark overrides the other.',
  )
  evidence(
    'integrated',
    'Ratings_Log',
    'J15',
    'Digital self-rating',
    'Review',
    'The system rating is ' + log.raw('I15') + '. The difference requires moderation.',
  )
  evidence(
    'integrated',
    'Contract_Map',
    'D91',
    'Chair weight points',
    'Review',
    'Keep each signed weight and expose the difference from ' + links.raw('C91') + ' stated points.',
  )
  evidence(
    'integrated',
    'September_Ministry',
    'G15',
    'Q2 impressions difference',
    'Conflict',
    '85 in the supplement less 90 in the return. Preserve both.',
    difference,
  )
  return {
    ceoHash: fixtures.ceo.hash,
    integratedHash: fixtures.integrated.hash,
    sheets: pages.length,
    rows,
    checks,
    formulas,
    mismatches,
    summaries,
    trackerTotals,
    totals: {
      trackerQ2: trackerTotals.Q2,
      integratedQ2: exec.score,
      chairH1: chair.score,
      ratedCoverageQ2: exec.coverage,
      ratedCoverageH1: chair.coverage,
    },
  }
}
export type Reconciliation = ReturnType<typeof replay>
let historical: Reconciliation | undefined
export function analyse(input?: InputFiles): Reconciliation {
  if (
    input !== undefined &&
    (!input || !verify('ceo', input.ceo) || !verify('integrated', input.integrated))
  ) {
    throw Error('Use the two original fictional workbooks for this demonstration.')
  }
  historical ??= replay(parse('ceo'), parse('integrated'))
  return structuredClone(historical)
}
