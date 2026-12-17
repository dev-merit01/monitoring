import { useState } from 'react'
import {
  BookOpen,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
} from 'lucide-react'
import { audiences } from '../../modules/matters/board'
import { Field, Panel, Button } from '../../packages/ui'
import type { Screen } from './Workspace'

export default function MinutesInbox({
  state,
  actor,
  run,
  busy,
  offline,
  requestError,
  onRecord,
}: Pick<
  Screen,
  'state' | 'actor' | 'run' | 'busy' | 'offline' | 'requestError'
> & {
  onRecord?: (index: number) => void
}) {
  const [file, setFile] = useState<File>()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [sendError, setSendError] = useState('')
  const [reading, setReading] = useState(false)
  const records = (state.minutes ?? []).slice().reverse()
  return (
    <Panel
      className="minutes-inbox"
      title={
        <>
          <BookOpen size={20} aria-hidden="true" /> Meeting minutes
        </>
      }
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
                    type: file ? 'uploadMinutes' : 'meetingMinutes',
                    ...(file && { file }),
                    ...Object.fromEntries(new FormData(form)),
                    text,
                  },
                  'Minutes sent to M&E.',
                )
              ) {
                form.reset()
                setFile(undefined)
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
            <Field
              label={
                offline
                  ? 'Upload minutes as a text file'
                  : 'Upload meeting document'
              }
              hint={
                offline
                  ? undefined
                  : 'PDF with selectable text, Word (.docx or .doc), or a text file. Maximum document size 8 MB.'
              }
            >
              <input
                type="file"
                accept={offline ? '.txt,text/plain' : '.pdf,.doc,.docx,.txt'}
                disabled={reading}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  setFile(undefined)
                  if (!file) return
                  setError('')
                  setReading(true)
                  try {
                    if (!offline && /\.(pdf|docx?)$/i.test(file.name)) {
                      if (file.size === 0 || file.size > 8 * 1024 * 1024) {
                        setError('Choose a nonempty document up to 8 MB.')
                        return
                      }
                      setFile(file)
                      setText('')
                      return
                    }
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
            {!file && (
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
            )}{' '}
            {!file && (
              <Field label="Shared PDF or Word document link">
                <input
                  name="document"
                  onChange={() => setError('')}
                  type="url"
                  placeholder="https://"
                  maxLength={1500}
                />
              </Field>
            )}
            {(error || sendError) && (
              <p role="alert">{error || requestError || sendError}</p>
            )}
            <Button type="submit" disabled={busy || reading || !!error}>
              {onRecord ? 'Send minutes and record a matter' : 'Send to M&E'}
            </Button>
          </form>
        </details>
      )}
      {records.length === 0 && <p>No minutes have been sent to M&E yet.</p>}
      <div className="minutes-grid">
        {records.map((m, i) => (
          <details className="minutes-card" key={records.length - 1 - i}>
            <summary>
              <span className="minutes-icon">
                <FileText size={21} aria-hidden="true" />
              </span>
              <span className="minutes-label">
                <strong>{m.meeting}</strong>
                <span>
                  <time dateTime={m.date}>{m.date}</time> · {m.audience} ·
                  Version {m.version}
                </span>
              </span>
              <ChevronDown
                className="minutes-chevron"
                size={17}
                aria-hidden="true"
              />
            </summary>
            <div className="minutes-body">
              <p className="muted small">
                Sent by Board Secretariat on {m.sent}
              </p>
              {onRecord && (
                <Button onClick={() => onRecord(records.length - 1 - i)}>
                  Record a matter from these minutes
                </Button>
              )}
              {m.text && (
                <p
                  className="minutes-transcript"
                  style={{ whiteSpace: 'pre-wrap' }}
                >
                  {m.text}
                </p>
              )}
              {m.attachment && (
                <a href={'/api/minutes-file/' + m.attachment.digest} download>
                  <Download size={16} aria-hidden="true" /> Download{' '}
                  {m.attachment.name}
                </a>
              )}
              {m.document && (
                <a href={m.document} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={16} aria-hidden="true" /> Open original
                  minutes
                </a>
              )}
            </div>
          </details>
        ))}
      </div>
    </Panel>
  )
}
