import { z } from 'zod'
import { audiences } from './board'
import { check, ensure } from '../../packages/shared/identity'
import type { State } from '../../packages/shared'

const schema = z.strictObject({
  type: z.literal('meetingMinutes'),
  meeting: z.string().trim().min(2).max(120),
  date: z.iso.date(),
  audience: z.enum(audiences),
  text: z.string().trim().max(120000),
  document: z.union([z.literal(''), z.url({ protocol: /^https$/ }).max(1500)]),
})
export type Minutes = Omit<z.infer<typeof schema>, 'type'> & {
  attachment?: {digest:string; name:string}
  version: number
  sent: string
  by: string
}
export const readsMinutes = (actor: string) =>
  ['secretary', 'manager', 'reviewer'].includes(actor)
export function sendMinutes(state: State, actor: string, raw: unknown, attachment?:Minutes['attachment']) {
  check(actor === 'secretary')
  const parsed = schema.safeParse(raw)
  ensure(
    parsed.success,
    'Enter a meeting, date and audience. Use an HTTPS link for a shared document.',
  )
  const { type, ...record } = parsed.data
  ensure(
    record.date <= state.date,
    'Select a meeting that has already taken place.',
  )
  ensure(
    record.text.length >= 2 || record.document,
    'Enter the minutes or supply a shared document link.',
  )
  const minutes = (state.minutes ??= [])
  const previous = minutes
    .slice()
    .reverse()
    .find(
      (m) =>
        m.meeting.toLowerCase() === record.meeting.toLowerCase() &&
        m.date === record.date &&
        m.audience === record.audience,
    )
  ensure(
    !previous ||
      previous.text !== record.text ||
      previous.document !== record.document || previous.attachment?.digest !== attachment?.digest,
    'These minutes have already been sent.',
  )
  minutes.push({
    ...record,
    ...(attachment && {attachment}),
    by: actor,
    sent: state.date,
    version: (previous?.version ?? 0) + 1,
  })
}
