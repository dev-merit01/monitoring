import {ContractScorecard} from "./ContractScorecard";
import { ArrowDown, ClipboardList, CircleCheck, Clock3, Inbox, Plus, SlidersHorizontal } from '../../packages/ui/icons'
import { useEffect, useState, type FormEvent } from 'react'
import {
  departmentLabel,
  departments,
  identity,
  isHead,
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
import {
  activeAssignments,
  canRespond,
  delegates,
  departmentHead,
  currentEscalation, returnEscalationTargets,
  openForReply,
  isME,
  type BoardReport,
  type Update,
} from '../../modules/returns/workflow'
import type { Screen } from './Workspace'
import {EvidenceInput, EvidenceLink} from './Evidence'
import RequestTemplates from './RequestTemplates'
import './returns.css'

function nextActors(item: Update) {
  if (item.status === 'Verified') return 'Completed'
  if (item.status === 'Submitted') return 'Pending · M&E verification'
  const waiting = activeAssignments(item).filter((a) => !a.reply)
  return (
    'Pending · ' +
    (waiting.length
      ? waiting.map((a) => identity(a.assignee).name).join(', ')
      : departmentHead(item.department).name)
  )
}
function deadlineLabel(due: string, today: string) {
  if (due < today) return 'Overdue since ' + due
  if (due === today) return 'Due today'
  return 'Due ' + due
}
function revealHeading(id: string) {
  requestAnimationFrame(() => {
    const heading = document.getElementById(id)
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: 'start' })
  })
}
function Report({ report }: { report: BoardReport }) {
  return (
    <article className="return-report stack">
      <div>
        <p>ZBC · Fictional management presentation · {report.id}</p>
        <h2 id="board-report-heading" tabIndex={-1}>
          Departmental board report
        </h2>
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
      {report.outstanding.some(r=>r.due && r.due<report.date) && <section><h3>Management attention</h3>
        {report.outstanding.filter(r=>r.due && r.due<report.date).map(r=><p key={r.department+r.title}>{r.title} · {departmentLabel(r.department)} · overdue since {r.due}</p>)}</section>}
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
                {departmentLabel(row.department)} · {row.title} ({row.status}) {row.owner && <>· {identity(row.owner).name} </>}{row.due && <>· Due {row.due}{row.due < report.date && " · Overdue"}</>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}
export default function DepartmentReturns({ state, actor, busy, run, offline, returnId }: Screen) {
  const { requests, reports } = state.reporting ?? {
    requests: [],
    reports: [],
  }
  const executive = readsBoardReports(actor)
  const months = [...new Set([...requests, ...reports].map((r) => r.period))]
    .sort()
    .reverse()
  const linked = requests.find(r => r.id === returnId)
  const [period, setPeriod] = useState(
    linked?.period ?? (actor === 'manager'
      ? state.date.slice(0, 7)
      : (months[0] ?? state.date.slice(0, 7))),
  )
  const [selected, select] = useState(linked?.id ?? '')
  useEffect(() => { if (returnId) revealHeading('return-detail') }, [returnId])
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
    if (linked) return 'All statuses'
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
  const verified = scoped.filter(r => r.status === 'Verified')
  const snapshots = reports
    .filter((r) => r.period === period)
    .slice()
    .reverse()
  const report = snapshots.find((r) => r.id === reportId) ?? snapshots[0]
  const me = isME(actor)
  const reminders = requests
    .flatMap((r) => {
      if (r.status === 'Submitted' || r.status === 'Verified') return []
      const supervisor = departmentHead(r.department).id === actor || me
      const tasks = activeAssignments(r).filter(
        (a) => !a.reply && (supervisor || a.assignee === actor),
      )
      const deadlines = tasks.map((a) => ({
        name: identity(a.assignee).name,
        due: a.due,
      }))
      if (supervisor)
        deadlines.push({ name: departmentHead(r.department).name, due: r.due })
      const soon = new Date(state.date + 'T00:00:00Z')
      soon.setUTCDate(soon.getUTCDate() + 2)
      return deadlines
        .filter((a) => a.due <= soon.toISOString().slice(0, 10))
        .map((a) => ({ ...a, request: r }))
    })
    .sort((a, b) => a.due.localeCompare(b.due))
  function openRequest(request: Update, resetFilter = false) {
    setPeriod(request.period)
    if (resetFilter) filterBy('All statuses')
    select(request.id)
    revealHeading('return-detail')
  }
  async function submit(event: FormEvent<HTMLFormElement>, op: string) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    if(fields.file instanceof File && !fields.file.size)delete fields.file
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
        filterBy('All statuses')
        revealHeading('return-detail')
        chooseTemplate('')
      }
    }
  }
  return (
    <div className="stack returns-workspace">
      <header className="returns-header">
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
      <div className="reporting-toolbar">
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
            <SlidersHorizontal size={15} aria-hidden />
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
            <Plus size={16} aria-hidden />
            {creating ? 'Cancel request' : 'Request an update'}
          </Button>
        )}
      </div>
      </header>
      <details><summary>Quarterly indicator returns</summary><ContractScorecard mode="register"/></details>
      {(!executive || requests.length>0) && (
        <section className="cycle-overview" aria-label="Reporting cycle overview">
          <div className="cycle-total">
            <ClipboardList size={20} aria-hidden />
            <strong>{scoped.length}</strong><span>Requested updates</span>
          </div>
          <div className="cycle-stats">
            <div className="cycle-caption"><strong>Verification progress</strong><span>{verified.length} of {scoped.length} verified</span></div>
            <progress aria-label="Verified updates this month" value={verified.length} max={scoped.length || 1}/>
            <div className="cycle-legend">
              <span><CircleCheck size={15} aria-hidden /> {verified.length} verified</span>
              <span><Inbox size={15} aria-hidden /> {scoped.filter(r => r.status === 'Submitted').length} awaiting verification</span>
            </div>
          </div>
          <button className="queue-jump" onClick={() => revealHeading('requests-heading')}>View requests <ArrowDown size={15} aria-hidden /></button>
        </section>
      )}
      {actor === 'manager' && !creating && !editing && (
        <Panel
          className="attention-board"
          title="Work needing attention"
          subtitle={
            'Reporting month ' + period + ' · Workspace date ' + state.date
          }
        >
          <div className="attention-lanes">
            {[
              {
                label: 'Overdue departmental responses',
                items: scoped.filter(
                  (r) =>
                    ['Requested', 'Returned', 'Manager review'].includes(
                      r.status,
                    ) && r.due < state.date,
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
                          onClick={() => openRequest(r, true)}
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
      {requests.some(
        (r) =>
          r.status !== 'Verified' &&
          currentEscalation(r)?.recipient === actor,
      ) && (
        <Panel title="Escalations for your attention">
          <ul>
            {requests
              .filter(
                (r) =>
                  r.status !== 'Verified' &&
                  currentEscalation(r)?.recipient === actor,
              )
              .map((r) => (
                <li key={r.id}>
                  <button
                    className="clickable"
                    onClick={() => openRequest(r, true)}
                  >
                    {r.title}
                  </button>{' '}
                  ·{' '}
                  {
                    currentEscalation(r)
                      ?.note
                  }
                </li>
              ))}
          </ul>
        </Panel>
      )}
      {reminders.length > 0 && (
        <Panel className="deadline-feed" title={<><Clock3 size={17} aria-hidden /> Deadline reminders</>}>
          <ul>
            {reminders.map(({ name, due, request }, i) => (
              <li key={i}>
                <button
                  className="clickable"
                  onClick={() => openRequest(request, true)}
                >
                  {request.title}
                </button>{' '}
                · {name} · {deadlineLabel(due, state.date)}
              </li>
            ))}
          </ul>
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
      {(!executive || requests.length>0) && (
        <div className="cols2 request-split">
          <Panel
            className="request-inbox"
            title={<span id="requests-heading" tabIndex={-1}>Departmental requests</span>}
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
                onClick={() => openRequest(r)}
              >
                <strong>{r.title}</strong>
                <span>
                  {departmentLabel(r.department)} · Due {r.due}
                </span>
                <Badge tone={r.status === 'Verified' ? 'good' : 'info'}>
                  {r.status} · {nextActors(r)}
                </Badge>
              </button>
            ))}
          </Panel>
          {item && (
            <Panel
              key={item.id}
              className="request-dossier"
              actions={<Badge tone={item.status === 'Verified' ? 'good' : 'info'}>{item.status}</Badge>}
              title={
                <span id="return-detail" tabIndex={-1}>
                  {item.title}
                </span>
              }
              subtitle={
                item.id + ' · ' + item.department + ' · Due ' + item.due
              }
            >
              <div className="stack">
                <div className="stack">
                  <p>{item.instructions}</p>
                  <p>
                    <strong>Accountable manager</strong>{' '}
                    {departmentHead(item.department).name}
                    <br />
                    {nextActors(item)}
                  </p>
                  {(item.assignments ?? []).map((a, i) => (
                    <section className="return-attempt" key={i}>
                      <strong>{identity(a.assignee).name}</strong> ·{' '}
                      {a.reply
                        ? 'Replied ' + a.reply.date
                        : deadlineLabel(a.due, state.date)}
                      <p>{a.instructions}</p>
                      {a.reply && (
                        <>
                          <p>{a.reply.results}</p>
                          <p>Evidence · {a.reply.evidence}</p><EvidenceLink file={a.reply.file}/>
                        </>
                      )}
                    </section>
                  ))}
                  {item.escalations?.map((a, i) => (
                    <p key={i}>
                      <strong>Escalated to {identity(a.recipient).role}</strong>{' '}
                      · {a.date}
                      <br />
                      {a.note}{a.decision && <span> · Decision by {identity(a.decision.by).name}: {a.decision.note}</span>}
                    </p>
                  ))}
                  {currentEscalation(item)?.recipient===actor && <form className="stack" onSubmit={e=>submit(e,'decideEscalation')}>
                    <Field label="Escalation decision"><textarea name="note" required maxLength={4000}/></Field>
                    <Button type="submit" disabled={busy}>Record decision</Button>
                  </form>}
                  {item.status !== 'Verified' &&
                    returnEscalationTargets(item,actor).length > 0 && (
                      <details>
                        <summary>Escalate request</summary>
                        <form
                          className="stack"
                          onSubmit={(e) => submit(e, 'escalate')}
                        >
                          <Field label="Escalate to">
                            <select name="recipient">
                              {returnEscalationTargets(item,actor).map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.role} · {p.name}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <Field label="Reason for escalation">
                            <textarea name="note" required maxLength={4000} />
                          </Field>
                          <Button type="submit" disabled={busy}>
                            Send escalation
                          </Button>
                        </form>
                      </details>
                    )}
                  {departmentHead(item.department).id === actor &&
                    openForReply(item) &&
                    delegates(item.department).some(
                      (p) =>
                        !activeAssignments(item).some(
                          (a) => a.assignee === p.id,
                        ),
                    ) && (
                      <details>
                        <summary>
                          {activeAssignments(item).length
                            ? 'Assign another part'
                            : 'Delegate work'}
                        </summary>
                        <form
                          className="stack"
                          onSubmit={(e) => submit(e, 'delegate')}
                        >
                          <Field label="Assign to">
                            <select name="assignee">
                              {delegates(item.department)
                                .filter(
                                  (p) =>
                                    !activeAssignments(item).some(
                                      (a) => a.assignee === p.id,
                                    ),
                                )
                                .map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.role} · {p.name}
                                  </option>
                                ))}
                            </select>
                          </Field>
                          <Field label="Task instructions">
                            <textarea
                              name="instructions"
                              required
                              maxLength={4000}
                            />
                          </Field>
                          <Field label="Internal deadline">
                            <input
                              name="due"
                              type="date"
                              min={state.date}
                              max={
                                item.due < state.date ? state.date : item.due
                              }
                              required
                            />
                          </Field>
                          <Button type="submit" disabled={busy}>
                            Assign task
                          </Button>
                        </form>
                      </details>
                    )}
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
                          'Next step · Department manager coordinates the correction.',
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
                      {(item.assignments ?? [])
                        .filter((task) => task.round === i)
                        .map((task) => identity(task.assignee).name)
                        .join(', ') || identity(a.by).name}{' '}
                      · {a.date}
                    </small>
                    {(a.managerReview?.accept ||
                      (!a.managerReview && isHead(a.by))) && (
                      <p>
                        Sent to M&E on {a.managerReview?.date ?? a.date} ·{' '}
                        {(a.managerReview?.date ?? a.date) > item.due
                          ? 'Late'
                          : 'On time'}
                      </p>
                    )}
                    <p>{a.results}</p>
                    <p>
                      <strong>Evidence</strong> {a.evidence}<EvidenceLink file={a.file}/>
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
                {canRespond(item, actor) && (
                  <form className="stack response-sheet" onSubmit={(e) => submit(e, 'submit')}>
                    <h3>Submit departmental results</h3>
                    {!offline && <EvidenceInput/>}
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
                      {!isHead(actor)
                        ? 'Submit for manager review'
                        : 'Submit for verification'}
                    </Button>
                  </form>
                )}
                {((me && item.status === 'Submitted') ||
                  (isHead(actor) && item.status === 'Manager review')) && (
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
          className="snapshot-library"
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
                  ) {
                    selectReport('')
                    revealHeading('board-report-heading')
                  }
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
