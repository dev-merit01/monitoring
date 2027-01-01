import {withChairSignatory} from "./signatory";
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, seed, project } from '../packages/shared'
import { groupMeetings } from '../modules/matters/meetings'
import { meetingPdf, meetingExcel } from '../modules/matters/meeting-exports'
import { unzipSync, strFromU8 } from 'fflate'
import { PDFDocument } from 'pdf-lib'

test('Secretariat captures current meeting values, with separate versions and audience-checked downloads', async () => {
  const s = withChairSignatory(seed()),
    meeting = groupMeetings(s.matters).find((g) =>
      g.items.some((m) => m.id === 'MA-001'),
    )!
  const capture = { type: 'meetingPack', meeting: meeting.key }
  assert.throws(() => apply(s, 'manager', capture))
  let saved = apply(s, 'secretary', capture)
  let pack = saved.meetingPacks![0]
  const first = structuredClone(pack)
  assert.equal(pack.rows[0][0], 'MA-001')
  assert.throws(() => apply(saved, 'secretary', capture))
  assert.deepEqual(project(saved, 'member').meetingPacks, [])
  assert.deepEqual(project(saved, 'finance').meetingPacks, [])
  assert.deepEqual(project(saved, 'chair').meetingPacks, [pack])
  const download = { ...capture, version: 1, format: 'xlsx' }
  assert.throws(() => apply(saved, 'member', download))
  assert.throws(() => apply(saved, 'chair', { ...download, version: 2 }))
  saved = apply(saved, 'chair', download)
  assert.equal(saved.meetingDownloads?.[0].format, 'xlsx')
  assert.equal(project(saved, 'chair').meetingDownloads, undefined)
  const action = meeting.items[0].actions[0]
  saved = apply(saved, action.owner, {
    type: 'board',
    op: 'progress',
    id: meeting.items[0].id,
    action: action.id,
    version: action.version,
    note: 'Current finance update in the register',
  })
  saved = apply(saved, 'secretary', capture)
  assert.deepEqual(saved.meetingPacks![0], first)
  assert.equal(saved.meetingPacks![1].version, 2)
  assert.equal(
    saved.meetingPacks![1].rows[0][14],
    'Current finance update in the register',
  )
  const xlsx = meetingExcel(pack)
  assert.deepEqual(xlsx, meetingExcel(first))
  const sheet = strFromU8(unzipSync(xlsx)['xl/worksheets/sheet1.xml'])
  assert.match(sheet, /MA-001/)
  assert.doesNotMatch(sheet, /Current finance update/)
  pack = structuredClone(pack)
  pack.rows[0][1] = '=1+1 & <not markup>'
  const escaped = strFromU8(
    unzipSync(meetingExcel(pack))['xl/worksheets/sheet1.xml'],
  )
  assert.match(escaped, /=1\+1 &amp; &lt;not markup&gt;/)
  assert.doesNotMatch(escaped, /<f>/)
  const pdf = await meetingPdf(first)
  assert.deepEqual(pdf, await meetingPdf(first))
  assert.ok((await PDFDocument.load(pdf)).getPageCount() > 0)
})

test('Secretariat can send and revise minutes before resolutions are recorded', () => {
  const state = seed()
  const command = {
    type: 'meetingMinutes',
    meeting: 'Engineering review',
    date: state.date,
    audience: 'Board only',
    text: 'Minute 4. Repair transmitter.',
    document: '',
  }
  assert.throws(() => apply(state, 'manager', command))
  assert.throws(() =>
    apply(state, 'secretary', {
      ...command,
      text: '',
      document: 'javascript:void(0)',
    }),
  )
  const first = apply(state, 'secretary', command)
  assert.throws(() => apply(first, 'secretary', command))
  const revised = apply(first, 'secretary', {
    ...command,
    text: 'Minute 4. Repair both transmitters.',
  })
  assert.deepEqual(
    project(revised, 'manager').minutes?.map((m) => m.version),
    [1, 2],
  )
  assert.equal(project(revised, 'ebt-radio-manager').minutes, undefined)
  assert.equal(revised.matters.length, state.matters.length)
})
