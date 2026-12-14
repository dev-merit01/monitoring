import { z } from 'zod'
import { boardScope, type Matter } from './board'
import { check, ensure, roster } from '../../packages/shared/identity'
import type { State } from '../../packages/shared'
import { activePack } from './config'

const audienceRoles = new Set([
  'secretary',
  'chair',
  'manager',
  'reviewer',
  'auditor',
  'executive',
  'ceo',
  'member',
])
export const canReadMeetingPacks = (actor: string) => audienceRoles.has(actor)
const meetingKey = (m: Matter) =>
  JSON.stringify([m.audience, m.meeting, m.date])

export type MeetingGroup = {
  key: string
  name: string
  date: string
  audience: string
  items: Matter[]
}
export function groupMeetings(matters: readonly Matter[]): MeetingGroup[] {
  const groups = new Map<string, MeetingGroup>()
  for (const matter of matters) {
    const key = meetingKey(matter)
    let group = groups.get(key)
    if (!group) {
      group = {
        key,
        name: matter.meeting,
        date: matter.date,
        audience: matter.audience,
        items: [],
      }
      groups.set(key, group)
    }
    group.items.push(matter)
  }
  return [...groups.values()].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.name.localeCompare(b.name) ||
      a.audience.localeCompare(b.audience),
  )
}
export interface MeetingPack {
  version: number
  key: string
  date: string
  captured: string
  by: string
  name: string
  audience: string
  register: string
  headers: string[]
  rows: string[][]
  ids: string[]
}
const download = z.strictObject({
  type: z.literal('meetingPack'),
  meeting: z.string().min(1).max(500),
  version: z.int().positive(),
  format: z.enum(['pdf', 'xlsx']),
})
const capture = z.strictObject({
  type: z.literal('meetingPack'),
  meeting: z.string().min(1).max(500),
})
export function captureMeetingPack(s: State, actor: string, raw: unknown) {
  const access = download.safeParse(raw)
  if (access.success) {
    const { meeting: key, version, format } = access.data
    check(
      meetingPackScope(s, actor).some(
        (p) => p.key === key && p.version === version,
      ),
      'The selected meeting snapshot is unavailable.',
    )
    ;(s.meetingDownloads ??= []).push({
      key,
      version,
      format,
      actor,
      date: s.date,
    })
    return
  }
  check(actor === 'secretary')
  const parsed = capture.safeParse(raw)
  ensure(parsed.success, 'Select a meeting to capture.')
  const group = groupMeetings(boardScope(s, actor)).find(
    (m) => m.key === parsed.data.meeting,
  )
  ensure(group, 'The meeting is unavailable.')
  ensure(group.date <= s.date, 'The meeting is in the future.')
  const glossary = activePack(s)
  const headers = [
    glossary.columnLabels.reference,
    'Matter at hand',
    'Minute',
    'Resolution text',
    'Board expectation',
    glossary.columnLabels.status,
    glossary.columnLabels.risk,
    'Priority',
    'Action',
    'Action status',
    glossary.columnLabels.owner,
    'Original due',
    glossary.columnLabels.due,
    'Means of verification',
    'Latest action update',
    'Evidence reference',
    'Verified by',
    'Verification date',
    'Decision / latest minute',
  ]
  const rows = group.items.flatMap((m) =>
    m.actions.map((a) => {
      const verified =
        a.status === 'Closed'
          ? a.history.filter((h) => h.event === 'Verified').at(-1)
          : undefined
      const latestProof = a.history.filter((h) => h.evidence).at(-1)
      const latestDecision = m.history.at(-1)
      return [
        m.id,
        m.matter ?? ('Earlier record title · ' + m.title),
        m.minute,
        m.resolution,
        m.expectation,
        glossary.statusLabels[m.status],
        glossary.riskLabels[m.risk],
        glossary.priorityLabels[m.priority],
        a.title,
        glossary.actionLabels[a.status],
        roster[a.owner]?.name ?? a.owner,
        a.originalDue,
        a.due,
        a.means,
        a.history.at(-1)?.note ?? '',
        latestProof?.evidence ?? '',
        verified ? (roster[verified.by]?.name ?? verified.by) : '',
        verified?.date ?? '',
        latestDecision
          ? [
              latestDecision.event,
              latestDecision.date,
              latestDecision.note,
            ].join(' · ')
          : '',
      ]
    }),
  )
  const packs = (s.meetingPacks ??= [])
  const previous = packs.filter((p) => p.key === group.key).at(-1)
  ensure(
    !previous ||
      previous.captured !== s.date ||
      previous.register !== glossary.name ||
      JSON.stringify(previous.headers) !== JSON.stringify(headers) ||
      JSON.stringify(previous.rows) !== JSON.stringify(rows),
    'The latest snapshot already contains this meeting record.',
  )
  ensure(
    packs.length < 500,
    'The demonstration snapshot limit has been reached.',
  )
  packs.push({
    version: (previous?.version ?? 0) + 1,
    key: group.key,
    date: group.date,
    captured: s.date,
    by: roster[actor].name,
    name: group.name,
    audience: group.audience,
    register: glossary.name,
    headers,
    rows,
    ids: group.items.map((m) => m.id),
  })
}

export function meetingPackScope(s: State, actor: string): MeetingPack[] {
  if (!canReadMeetingPacks(actor)) return []
  const permitted = new Map(boardScope(s, actor).map((m) => [m.id, m.audience]))
  return (s.meetingPacks ?? []).filter((p) =>
    p.ids.every((id) => permitted.get(id) === p.audience),
  )
}
