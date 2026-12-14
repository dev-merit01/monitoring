import { useState } from 'react'
import { audiences } from '../../modules/matters/board'
import { Field, Panel, Button } from '../../packages/ui'
import type { Screen } from './Workspace'

export default function MinutesInbox({
  state,
  actor,
  run,
  busy,
  onRecord,
}: Pick<Screen, 'state' | 'actor' | 'run' | 'busy'> & {
  onRecord?: (index: number) => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [sendError, setSendError] = useState('')
  const [reading, setReading] = useState(false)
  const records = (state.minutes ?? []).slice().reverse()
  return (
    <Panel
      title="Meeting minutes"
      subtitle="Official minutes sent by the Board Secretariat to M&E."
    >
      {actor === 'secretary' && (
        <details open={onRecord ? true : undefined}>
          <summary>
            {onRecord ? 'Add meeting minutes' : 'Send meeting minutes'}
          </summary>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              setSendError('')
              const form = e.currentTarget
              if (
                await run(
                  {
                    type: 'meetingMinutes',
                    ...Object.fromEntries(new FormData(form)),
                    text,
                  },
                  'Minutes sent to M&E.',
                )
              ) {
                form.reset()
                setText('')
                setError('')
                onRecord?.(state.minutes?.length ?? 0)
              } else if (onRecord) {
                setSendError(
                  'Minutes could not be sent. Check the meeting date, text or document link. Previously sent minutes are listed below.',
                )
              }
            }}
          >
            <Field label="Meeting name">
              <input name="meeting" required minLength={2} maxLength={120} />
            </Field>
            <Field label="Date of meeting">
              <input name="date" type="date" required max={state.date} />
            </Field>
            <Field label="Board or committee">
              <select name="audience">
                {audiences.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
            <Field label="Upload minutes as a text file">
              <input
                type="file"
                accept=".txt,text/plain"
                disabled={reading}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setError('')
                  setReading(true)
                  try {
                    if (
                      file.size > 80000 ||
                      !file.name.toLowerCase().endsWith('.txt')
                    )
                      throw Error()
                    const content = await file.text()
                    if (
                      content.length > 20000 ||
                      !content.trim() ||
                      content.includes('\u0000')
                    )
                      throw Error()
                    setText(content)
                  } catch {
                    setError(
                      'Choose a plain text file of up to 20,000 characters, or use a shared document link.',
                    )
                  } finally {
                    setReading(false)
                  }
                }}
              />
            </Field>
            <Field label="Minutes text">
              <textarea
                value={text}
                maxLength={20000}
                onChange={(e) => {
                  setText(e.target.value)
                  setError('')
                }}
              />
            </Field>
            <Field label="Shared PDF or Word document link">
              <input
                name="document"
                onChange={() => setError('')}
                type="url"
                placeholder="https://"
                maxLength={1500}
              />
            </Field>
            {(error || sendError) && <p role="alert">{error || sendError}</p>}
            <Button type="submit" disabled={busy || reading || !!error}>
              {onRecord ? 'Send minutes and record a matter' : 'Send to M&E'}
            </Button>
          </form>
        </details>
      )}
      {records.length === 0 && <p>No minutes have been sent to M&E yet.</p>}
      {records.map((m, i) => (
        <details key={i}>
          <summary>
            {m.date} · {m.meeting} · Version {m.version}
          </summary>
          <p>
            {m.audience} · Sent by Board Secretariat on {m.sent}
          </p>
          {onRecord && (
            <Button onClick={() => onRecord(records.length - 1 - i)}>
              Record a matter from these minutes
            </Button>
          )}
          {m.text && <p style={{ whiteSpace: 'pre-wrap' }}>{m.text}</p>}
          {m.document && (
            <a href={m.document} target="_blank" rel="noopener noreferrer">
              Open original minutes
            </a>
          )}
        </details>
      ))}
    </Panel>
  )
}
