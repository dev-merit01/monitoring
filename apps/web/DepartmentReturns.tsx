import { useState, type FormEvent } from 'react'
import {
  departmentLabel,
  departments,
  identity,
  canSubmitReturn,
  isTechnicalChief,
  isTechnicalManager,
  readsBoardReports,
} from '../../packages/shared'
import {
  Badge,
  Button,
  Empty,
  Field,
  PageTitle,
  Panel,
} from '../../packages/ui'
import { isME, type BoardReport } from '../../modules/returns/workflow'
import type { Screen } from './Workspace'
import RequestTemplates from './RequestTemplates'
import './returns.css'

function Report({ report }: { report: BoardReport }) {
  return (
    <article className="return-report stack">
      <div>
        <p>ZBC · Fictional management presentation · {report.id}</p>
        <h2>Departmental board report</h2>
        <p>
          Reporting month {report.period} · Prepared by{' '}
          {identity(report.by).name} on {report.date}
        </p>
      </div>
      <dl className="briefing-counts">
        <div>
          <dt>Requested updates</dt>
          <dd>{report.rows.length + report.outstanding.length}</dd>
        </div>
        <div>
          <dt>Verified</dt>
          <dd>{report.rows.length}</dd>
        </div>
        <div>
          <dt>Outstanding</dt>
          <dd>{report.outstanding.length}</dd>
        </div>
      </dl>
      {report.rows.map((row) => (
        <section key={row.id}>
          <h3>
            {departmentLabel(row.department)} · {row.title}
          </h3>
          <p>{row.results}</p>
          <p>
            <strong>Evidence</strong> {row.evidence}
          </p>
          <p>
            <strong>Verified by {identity(row.reviewer).name}</strong> ·{' '}
            {row.note}
          </p>
        </section>
      ))}
      {report.outstanding.length > 0 && (
        <section>
          <h3>Outstanding updates</h3>
          <ul>
            {report.outstanding.map((row, i) => (
              <li key={i}>
                {departmentLabel(row.department)} · {row.title} ({row.status})
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}
export default function DepartmentReturns({ state, actor, busy, run }: Screen) {
  const { requests, reports } = state.reporting ?? { requests: [], reports: [] }
  const executive = readsBoardReports(actor)
  const months = [...new Set([...requests, ...reports].map((r) => r.period))]
    .sort()
    .reverse()
  const [period, setPeriod] = useState(
    actor === 'manager'
      ? state.date.slice(0, 7)
      : (months[0] ?? state.date.slice(0, 7)),
  )
  const [selected, select] = useState('')
  const [reportId, selectReport] = useState('')
  const [creating, create] = useState(false)
  const templates = state.reporting?.templates ?? []
  const [editing, edit] = useState(false)
  const [templateName, chooseTemplate] = useState('')
  const template = templates.find((t) => t.name === templateName)
  const deadline = new Date(state.date + 'T00:00:00Z')
  if (template) deadline.setUTCDate(deadline.getUTCDate() + template.days)
  const filters = [
    'All statuses',
    'Manager review',
    'Requested',
    'Submitted',
    'Returned',
    'Verified',
  ]
  const preferenceKey = 'meridian.returns.status.' + actor
  const [filter, filterBy] = useState(() => {
    try {
      const saved = localStorage.getItem(preferenceKey)
      if (saved && filters.includes(saved)) return saved
    } catch {}
    return 'All statuses'
  })
  const scoped = requests
    .filter((r) => r.period === period)
    .slice()
    .reverse()
  const visible = scoped.filter(
    (r) => filter === 'All statuses' || r.status === filter,
  )
  const item = visible.find((r) => r.id === selected) ?? visible[0]
  const snapshots = reports
    .filter((r) => r.period === period)
    .slice()
    .reverse()
  const report = snapshots.find((r) => r.id === reportId) ?? snapshots[0]
  const me = isME(actor)
  async function submit(event: FormEvent<HTMLFormElement>, op: string) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    const button = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null
    const extra =
      op === 'request'
        ? { period }
        : op === 'review'
          ? { id: item.id, accept: button?.value === 'verify' }
          : { id: item.id }
    if (await run({ type: 'departmentUpdate', op, ...fields, ...extra })) {
      form.reset()
      if (op === 'request') {
        create(false)
        select('')
        chooseTemplate('')
      }
    }
  }
  return (
    <div className="stack returns-workspace">
      <PageTitle
        title={
          actor === 'manager'
            ? 'M&E Manager workspace'
            : executive
              ? 'Executive briefing'
              : 'Returns & Verification'
        }
        subtitle={
          me
            ? 'Departmental updates and verified board reports'
            : executive
              ? 'Departmental results and outstanding updates at the selected reporting date'
              : departmentLabel(identity(actor).dept) + ' departmental updates'
        }
      />
      <div className="spread">
        <Field label="Reporting month">
          <input
            list="request-months"
            required
            type="month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
        </Field>
        <datalist id="request-months">
          {months.map((month) => (
            <option key={month} value={month} />
          ))}
        </datalist>
        {actor === 'manager' && (
          <Button
            onClick={() => {
              edit(!editing)
              create(false)
            }}
          >
            {editing ? 'Close templates' : 'Manage templates'}
          </Button>
        )}
        {actor === 'manager' && (
          <Button
            variant="primary"
            disabled={!period || busy}
            onClick={() => {
              create(!creating)
              edit(false)
              chooseTemplate('')
            }}
          >
            {creating ? 'Cancel request' : 'Request an update'}
          </Button>
        )}
      </div>
      {actor === 'manager' && !creating && !editing && (
        <Panel
          title="Work needing attention"
          subtitle={
            'Reporting month ' + period + ' · Workspace date ' + state.date
          }
        >
          <div className="cols2">
            {[
              {
                label: 'Overdue departmental responses',
                items: scoped.filter(
                  (r) =>
                    ['Requested', 'Returned'].includes(r.status) &&
                    r.due < state.date,
                ),
              },
              {
                label: 'Evidence awaiting M&E verification',
                items: scoped.filter((r) => r.status === 'Submitted'),
              },
              {
                label: 'Returned for correction',
                items: scoped.filter((r) => r.status === 'Returned'),
              },
              {
                label: 'Awaiting unit manager review',
                items: scoped.filter((r) => r.status === 'Manager review'),
              },
            ].map((group) => (
              <section key={group.label}>
                <h3>
                  {group.label} ({group.items.length})
                </h3>
                {group.items.length ? (
                  <ul>
                    {group.items.map((r) => (
                      <li key={r.id}>
                        <button
                          className="clickable"
                          onClick={() => {
                            filterBy('All statuses')
                            select(r.id)
                            requestAnimationFrame(() =>
                              document.getElementById('return-detail')?.focus(),
                            )
                          }}
                        >
                          {departmentLabel(r.department)} · {r.title}
                        </button>{' '}
                        · Due {r.due}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted small">None this month</p>
                )}
              </section>
            ))}
          </div>
        </Panel>
      )}
      {editing && (
        <RequestTemplates
          key={JSON.stringify(templates)}
          templates={templates}
          busy={busy}
          run={run}
        />
      )}
      {creating && (
        <Panel title="New departmental request">
          {templates.length > 0 && (
            <Field label="Start from template">
              <select
                value={templateName}
                onChange={(e) => chooseTemplate(e.target.value)}
              >
                <option value="">Blank request</option>
                {templates.map((t) => (
                  <option key={t.name}>{t.name}</option>
                ))}
              </select>
            </Field>
          )}
          <form
            key={templateName}
            className="stack"
            onSubmit={(e) => submit(e, 'request')}
          >
            <div className="cols2">
              <Field label="Department">
                <select name="department">
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {departmentLabel(d)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Due date">
                <input
                  name="due"
                  defaultValue={
                    template ? deadline.toISOString().slice(0, 10) : undefined
                  }
                  type="date"
                  min={state.date}
                  required
                />
              </Field>
            </div>
            <Field label="Update requested">
              <input
                name="title"
                defaultValue={template?.title}
                maxLength={160}
                required
              />
            </Field>
            <Field label="Results and evidence needed">
              <textarea
                name="instructions"
                defaultValue={template?.instructions}
                maxLength={4000}
                required
              />
            </Field>
            <div>
              <Button
                type="submit"
                variant="primary"
                disabled={busy || !period}
              >
                Send request
              </Button>
            </div>
          </form>
        </Panel>
      )}
      {!executive && (
        <div className="cols2">
          <Panel
            title="Departmental requests"
            subtitle={
              scoped.length
                ? scoped.length +
                  ' total · ' +
                  scoped.filter((r) => r.status === 'Submitted').length +
                  ' awaiting verification'
                : undefined
            }
          >
            <Field label="Filter requests by status">
              <select
                value={filter}
                onChange={(e) => {
                  filterBy(e.target.value)
                  try {
                    localStorage.setItem(preferenceKey, e.target.value)
                  } catch {}
                }}
              >
                {filters.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            {scoped.length > 0 && !visible.length && (
              <Empty title="No requests with this status" />
            )}
            {!scoped.length && <Empty title="No requests for this month" />}
            {visible.map((r) => (
              <button
                className="return-item"
                key={r.id}
                aria-pressed={item?.id === r.id}
                onClick={() => select(r.id)}
              >
                <strong>{r.title}</strong>
                <span>
                  {departmentLabel(r.department)} · Due {r.due}
                </span>
                <Badge tone={r.status === 'Verified' ? 'good' : 'info'}>
                  {r.status}
                </Badge>
              </button>
            ))}
          </Panel>
          {item && (
            <Panel
              key={item.id}
              title={item.title}
              subtitle={
                item.id + ' · ' + item.department + ' · Due ' + item.due
              }
            >
              <div className="stack">
                <div className="stack">
                  <p id="return-detail" tabIndex={-1}>
                    {item.instructions}
                  </p>
                  {item.followUps?.map((note, i) => (
                    <p key={i}>
                      <strong>M&E follow-up · {note.date}</strong>
                      <br />
                      {note.note}
                    </p>
                  ))}
                  {actor === 'manager' && item.status !== 'Verified' && (
                    <details>
                      <summary>Follow up with department</summary>
                      <form
                        className="stack"
                        onSubmit={(e) => submit(e, 'followUp')}
                      >
                        <Field label="Follow-up message">
                          <textarea name="note" required maxLength={4000} />
                        </Field>
                        <Button type="submit" disabled={busy}>
                          Save follow-up
                        </Button>
                      </form>
                    </details>
                  )}
                  <p className="muted small">
                    {
                      {
                        'Manager review':
                          'Next step · Unit manager reviews the submission.',
                        Requested:
                          'Next step · Assigned department representative submits results and evidence.',
                        Returned:
                          'Next step · Submitting officer addresses the review findings and resubmits.',
                        Submitted:
                          'Next step · M&E reviews the results and supporting evidence.',
                        Verified: 'Ready for the monthly board report.',
                      }[item.status]
                    }
                  </p>
                </div>
                {item.attempts.map((a, i) => (
                  <section className="return-attempt" key={i}>
                    <h3>Submission {i + 1}</h3>
                    <small>
                      {identity(a.by).name} · {a.date}
                    </small>
                    <p>{a.results}</p>
                    <p>
                      <strong>Evidence</strong> {a.evidence}
                    </p>
                    {a.managerReview && (
                      <p>
                        <strong>
                          {a.managerReview.accept
                            ? 'Forwarded to M&E'
                            : 'Returned'}{' '}
                          by {identity(a.managerReview.by).name}
                        </strong>{' '}
                        · {a.managerReview.date}
                        <br />
                        {a.managerReview.note}
                      </p>
                    )}
                    {a.review && (
                      <p>
                        <strong>
                          {a.review.accept ? 'Verified' : 'Returned'} by{' '}
                          {identity(a.review.by).name}
                        </strong>{' '}
                        · {a.review.date}
                        <br />
                        {a.review.note}
                      </p>
                    )}
                  </section>
                ))}
                {canSubmitReturn(actor) &&
                  (item.status === 'Requested' ||
                    item.status === 'Returned') && (
                    <form
                      className="stack"
                      onSubmit={(e) => submit(e, 'submit')}
                    >
                      <Field label="Departmental results">
                        <textarea
                          name="results"
                          defaultValue={item.attempts.at(-1)?.results}
                          maxLength={4000}
                          required
                        />
                      </Field>
                      <Field
                        label="Supporting evidence"
                        hint="Enter evidence details, a document reference or a link to the supporting record."
                      >
                        <textarea
                          name="evidence"
                          defaultValue={item.attempts.at(-1)?.evidence}
                          maxLength={4000}
                          required
                        />
                      </Field>
                      <Button type="submit" variant="primary" disabled={busy}>
                        {isTechnicalChief(actor)
                          ? 'Submit for manager review'
                          : 'Submit for verification'}
                      </Button>
                    </form>
                  )}
                {((me && item.status === 'Submitted') ||
                  (isTechnicalManager(actor) &&
                    item.status === 'Manager review')) && (
                  <form className="stack" onSubmit={(e) => submit(e, 'review')}>
                    <Field
                      label={me ? 'Verification findings' : 'Manager findings'}
                    >
                      <textarea name="note" required maxLength={4000} />
                    </Field>
                    <div className="row">
                      <Button
                        type="submit"
                        value="verify"
                        variant="primary"
                        disabled={busy}
                      >
                        {me ? 'Verify results' : 'Forward to M&E'}
                      </Button>
                      <Button type="submit" value="return" disabled={busy}>
                        Return for correction
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </Panel>
          )}
        </div>
      )}
      {(me || executive) && (
        <Panel
          title="Board reports"
          actions={
            me && (
              <Button
                disabled={busy || !scoped.some((r) => r.status === 'Verified')}
                onClick={async () => {
                  if (
                    await run(
                      { type: 'departmentUpdate', op: 'report', period },
                      'Board report generated.',
                    )
                  )
                    selectReport('')
                }}
              >
                Generate board report
              </Button>
            )
          }
        >
          {report ? (
            <div className="stack">
              <div className="row">
                <Field label="Report snapshot">
                  <select
                    value={report.id}
                    onChange={(e) => selectReport(e.target.value)}
                  >
                    {snapshots.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.id} · {r.date}
                      </option>
                    ))}
                  </select>
                </Field>
                <Button onClick={() => window.print()}>Print / save PDF</Button>
              </div>
              <Report report={report} />
            </div>
          ) : (
            <p>
              {executive
                ? 'No board report has been generated for this month.'
                : 'Verify a departmental submission to include its results in a report for this month.'}
            </p>
          )}
        </Panel>
      )}
    </div>
  )
}
