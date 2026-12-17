import { useMemo, useState } from 'react'
import { Badge, Button, Empty, Field, Panel } from '../../packages/ui'
import {
  canReadMeetingPacks,
  groupMeetings,
  type MeetingPack,
} from '../../modules/matters/meetings'
import { Archive, CalendarDays, ListChecks } from 'lucide-react'
import './meetings.css'
import MinutesInbox from './MinutesInbox'
import { readsMinutes } from '../../modules/matters/minutes'
import type { Screen } from './Workspace'

export default function Meetings({ state, actor, busy, run, offline }: Screen) {
  const groups = useMemo(() => groupMeetings(state.matters), [state.matters])
  const [key, select] = useState(''),
    [version, setVersion] = useState(0),
    [exporting, setExporting] = useState(false),
    [error, setError] = useState('')
  const active = groups.find((g) => g.key === key) ?? groups[0]
  if (!canReadMeetingPacks(actor))
    return <Empty title="Meeting records are restricted" />
  const packs = (state.meetingPacks ?? [])
    .filter((p) => p.key === active?.key)
    .sort((a, b) => b.version - a.version)
  const chosen = packs.find((p) => p.version === version) ?? packs[0]
  const audiences = [...new Set(groups.map((g) => g.audience))].sort()
  const capture = async () => {
    setError('')
    if (
      await run(
        { type: 'meetingPack', meeting: active.key },
        'Meeting snapshot captured.',
      )
    )
      setVersion(0)
  }
  async function download(pack: MeetingPack, format: 'pdf' | 'xlsx') {
    setExporting(true)
    setError('')
    try {
      if (
        !(await run(
          {
            type: 'meetingPack',
            meeting: pack.key,
            version: pack.version,
            format,
          },
          'Download authorised.',
        ))
      )
        return
      const { meetingPdf, meetingExcel } =
        await import('../../modules/matters/meeting-exports')
      const bytes =
        format === 'pdf' ? await meetingPdf(pack) : meetingExcel(pack)
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], {
          type:
            format === 'pdf'
              ? 'application/pdf'
              : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      )
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download =
        'Meeting-' +
        pack.date +
        '-' +
        (pack.ids[0] ?? 'record') +
        '-v' +
        pack.version +
        '.' +
        format
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setError('The file could not be generated. Try downloading again.')
    } finally {
      setExporting(false)
    }
  }
  return (
    <div className="stack meetings-workspace">
      <header className="meetings-hero">
        <div>
          <CalendarDays size={26} aria-hidden="true" />
          <h1>Meetings</h1>
          <p>
            Review resolutions by meeting and capture the record for the Board.
          </p>
        </div>
        {active && (
          <Field label="Meeting" className="meeting-picker">
            <select
              value={active.key}
              onChange={(e) => {
                select(e.target.value)
                setVersion(0)
                setError('')
              }}
            >
              {audiences.map((a) => (
                <optgroup key={a} label={a}>
                  {groups
                    .filter((g) => g.audience === a)
                    .map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.date} · {g.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>
        )}
      </header>
      {readsMinutes(actor) && (
        <MinutesInbox
          offline={offline}
          state={state}
          actor={actor}
          run={run}
          busy={busy}
        />
      )}
      {!active ? (
        <Empty
          title="No meetings in your scope"
          detail="A recorded resolution appears under its meeting."
        />
      ) : (
        <>
          <Panel
            className="meeting-record"
            title={
              <>
                <ListChecks size={21} aria-hidden="true" /> {active.name}
              </>
            }
            subtitle={active.date + ' · ' + active.audience}
            actions={
              actor === 'secretary' ? (
                <Button
                  disabled={busy || exporting}
                  onClick={() => void capture()}
                >
                  Capture snapshot
                </Button>
              ) : null
            }
          >
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Current meeting record"
            >
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Matter at hand</th>
                    <th>Resolution</th>
                    <th>Minute</th>
                    <th>Verified actions</th>
                  </tr>
                </thead>
                <tbody>
                  {active.items.map((m) => {
                    const closed = m.actions.filter(
                      (a) => a.status === 'Closed',
                    ).length
                    return (
                      <tr key={m.id}>
                        <td>
                          <span className="record-ref">{m.id}</span>
                        </td>
                        <td>
                          {m.matter ?? 'Earlier record title · ' + m.title}
                        </td>
                        <td>{m.resolution}</td>
                        <td>{m.minute}</td>
                        <td>
                          <span className="meeting-progress">
                            {closed} of {m.actions.length}
                            {m.actions.length > 0 && (
                              <progress
                                value={closed}
                                max={m.actions.length}
                                aria-label={`Verified actions for ${m.id}`}
                              />
                            )}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel
            className="meeting-archive"
            title={
              <>
                <Archive size={20} aria-hidden="true" /> Meeting snapshots
              </>
            }
            subtitle="Each version preserves the register values visible on its capture date."
          >
            {!chosen ? (
              <Empty
                title="No snapshot captured"
                detail="The Board Secretariat can capture the meeting record."
              />
            ) : (
              <div className="stack">
                <Field label="Snapshot version">
                  <select
                    value={chosen.version}
                    onChange={(e) => setVersion(Number(e.target.value))}
                  >
                    {packs.map((p) => (
                      <option value={p.version} key={p.version}>
                        Version {p.version} · {p.captured}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="spread">
                  <div>
                    <Badge>Captured</Badge> {chosen.by} · {chosen.ids.length}{' '}
                    resolutions · {chosen.rows.length} actions
                  </div>
                  <div className="row">
                    <Button
                      disabled={busy || exporting}
                      onClick={() => void download(chosen, 'pdf')}
                    >
                      Download PDF
                    </Button>
                    <Button
                      disabled={busy || exporting}
                      onClick={() => void download(chosen, 'xlsx')}
                    >
                      Download Excel
                    </Button>
                  </div>
                </div>
                <details>
                  <summary>View captured actions</summary>
                  <div
                    className="table-wrap"
                    tabIndex={0}
                    role="region"
                    aria-label="Snapshot action rows"
                  >
                    <table>
                      <thead>
                        <tr>
                          {[0, 8, 9, 10, 12].map((i) => (
                            <th key={i}>{chosen.headers[i]}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {chosen.rows.map((r, n) => (
                          <tr key={n}>
                            {[0, 8, 9, 10, 12].map((i) => (
                              <td key={i}>{r[i]}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>
            )}
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  )
}
