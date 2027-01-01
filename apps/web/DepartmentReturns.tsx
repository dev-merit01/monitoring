import { ContractScorecard } from "./ContractScorecard";
import { Clock3, Plus, SlidersHorizontal } from "../../packages/ui/icons";
import { useEffect, useState, type FormEvent } from "react";
import {
  departmentLabel,
  departments,
  identity,
  isHead,
  readsBoardReports,
} from "../../packages/shared";
import {
  Badge,
  Button,
  Empty,
  Field,
  AuditEntry,
  Drawer,
  Facts,
  DialogActions,
  PageTitle,
  Panel,
} from "../../packages/ui";
import {
  activeAssignments,
  canRespond,
  delegates,
  departmentHead,
  currentEscalation,
  returnEscalationTargets,
  openForReply,
  isME,
  type BoardReport,
  type Update,
} from "../../modules/returns/workflow";
import type { Screen } from "./Workspace";
import { EvidenceLink } from "./Evidence";
import RequestTemplates from "./RequestTemplates";
import "./returns.css";

function ReturnUpload() {
  const [name, setName] = useState("");
  return (
    <label className="rv-drop">
      <strong>{name || "Drop a file here or choose a file"}</strong>
      <small>PDF, Word (.docx), Excel (.xlsx), JPEG or PNG · Up to 8 MB</small>
      <input
        type="file"
        aria-label="Attach evidence file"
        name="file"
        accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png"
        onChange={(e) => {
          const field = e.currentTarget,
            file = field.files?.[0];
          setName(file?.name ?? "");
          field.setCustomValidity(
            file &&
              (file.size > 8 * 1024 * 1024 ||
                !/\.(pdf|docx|xlsx|jpe?g|png)$/i.test(file.name))
              ? "Choose a supported file of up to 8 MB."
              : "",
          );
          if (!field.validity.valid) field.reportValidity();
        }}
      />
    </label>
  );
}

function ReturnHistory({ item }: { item: Update }) {
  const events = [{ by: item.by, date: item.date, action: "Requested" }];
  for (const task of item.assignments ?? []) {
    events.push({
      ...task,
      action: "Delegated to " + identity(task.assignee).name,
    });
    if (task.reply)
      events.push({
        by: task.assignee,
        date: task.reply.date,
        action: "Replied",
      });
  }
  for (const a of item.attempts) {
    events.push({ ...a, action: "Submitted" });
    if (a.managerReview)
      events.push({
        ...a.managerReview,
        action: a.managerReview.accept ? "Forwarded to M&E" : "Returned",
      });
    if (a.review)
      events.push({
        ...a.review,
        action: a.review.accept ? "Verified" : "Returned",
      });
  }
  for (const a of item.escalations ?? []) {
    events.push({ ...a, action: "Escalated" });
    if (a.decision)
      events.push({ ...a.decision, action: "Escalation acknowledged" });
  }
  for (const a of item.followUps ?? [])
    events.push({ ...a, action: "Followed up" });
  return (
    <section>
      <h3>Audit history</h3>
      <ol>
        {events
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((e, i) => (
            <AuditEntry
              key={i}
              actor={identity(e.by).name}
              time={e.date}
              action={e.action}
            />
          ))}
      </ol>
    </section>
  );
}

function deadlineLabel(due: string, today: string) {
  if (due < today) return "Overdue since " + due;
  if (due === today) return "Due today";
  return "Due " + due;
}
function revealHeading(id: string) {
  requestAnimationFrame(() => {
    const heading = document.getElementById(id);
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  });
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
          Reporting month {report.period} · Prepared by{" "}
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
      {report.outstanding.some((r) => r.due && r.due < report.date) && (
        <section>
          <h3>Management attention</h3>
          {report.outstanding
            .filter((r) => r.due && r.due < report.date)
            .map((r) => (
              <p key={r.department + r.title}>
                {r.title} · {departmentLabel(r.department)} · overdue since{" "}
                {r.due}
              </p>
            ))}
        </section>
      )}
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
            <strong>Verified by {identity(row.reviewer).name}</strong> ·{" "}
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
                {departmentLabel(row.department)} · {row.title} ({row.status}){" "}
                {row.owner && <>· {identity(row.owner).name} </>}
                {row.due && (
                  <>
                    · Due {row.due}
                    {row.due < report.date && " · Overdue"}
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
export default function DepartmentReturns({
  state,
  actor,
  busy,
  run,
  offline,
  returnId,
}: Screen) {
  const { requests, reports } = state.reporting ?? {
    requests: [],
    reports: [],
  };
  const executive = readsBoardReports(actor);
  const months = [...new Set([...requests, ...reports].map((r) => r.period))]
    .sort()
    .reverse();
  const linked = requests.find((r) => r.id === returnId);
  const [period, setPeriod] = useState(
    linked?.period ??
      (actor === "manager"
        ? state.date.slice(0, 7)
        : (months[0] ?? state.date.slice(0, 7))),
  );
  const [selected, select] = useState(linked?.id ?? "");
  useEffect(() => {
    if (linked) {
      setPeriod(linked.period);
      select(linked.id);
      filterBy("All statuses");
    }
  }, [returnId, linked?.period]);
  const [reportId, selectReport] = useState("");
  const [creating, create] = useState(false);
  const templates = state.reporting?.templates ?? [];
  const [editing, edit] = useState(false);
  const [templateName, chooseTemplate] = useState("");
  const template = templates.find((t) => t.name === templateName);
  const deadline = new Date(state.date + "T00:00:00Z");
  if (template) deadline.setUTCDate(deadline.getUTCDate() + template.days);
  const filters = [
    "All statuses",
    "Manager review",
    "Requested",
    "Submitted",
    "Returned",
    "Verified",
  ];
  const preferenceKey = "meridian.returns.status." + actor;
  const [filter, filterBy] = useState(() => {
    if (linked) return "All statuses";
    try {
      const saved = localStorage.getItem(preferenceKey);
      if (saved && filters.includes(saved)) return saved;
    } catch {}
    return "All statuses";
  });
  const scoped = requests
    .filter((r) => r.period === period)
    .slice()
    .reverse();
  const visible = scoped.filter(
    (r) => filter === "All statuses" || r.status === filter,
  );
  const item = scoped.find((r) => r.id === selected);
  const verified = scoped.filter((r) => r.status === "Verified");
  const snapshots = reports
    .filter((r) => r.period === period)
    .slice()
    .reverse();
  const report = snapshots.find((r) => r.id === reportId) ?? snapshots[0];
  const me = isME(actor);
  const scope = executive
    ? "Enterprise Scope"
    : me
      ? "M&E Oversight"
      : isHead(actor) ||
          actor.endsWith("-manager") ||
          actor.startsWith("director-") ||
          actor === "oversea"
        ? "Unit Scope"
        : "Assigned Scope";
  const awaiting = scoped.filter((r) => r.status === "Submitted").length;
  const percent = scoped.length
    ? Math.round((verified.length * 100) / scoped.length)
    : 0;
  const displayStatus = (status: string) =>
    status === "Submitted" ? "Awaiting Verification" : status;
  const [customMonth, setCustomMonth] = useState(false);
  const [operation, setOperation] = useState("");
  const canDelegate =
    item &&
    departmentHead(item.department).id === actor &&
    openForReply(item) &&
    delegates(item.department).some(
      (p) => !activeAssignments(item).some((a) => a.assignee === p.id),
    );
  const canEscalate =
    item &&
    !executive &&
    item.status !== "Verified" &&
    returnEscalationTargets(item, actor).length > 0;
  const reminders = requests
    .flatMap((r) => {
      if (r.status === "Submitted" || r.status === "Verified") return [];
      const supervisor = departmentHead(r.department).id === actor || me;
      const tasks = activeAssignments(r).filter(
        (a) => !a.reply && (supervisor || a.assignee === actor),
      );
      const deadlines = tasks.map((a) => ({
        name: identity(a.assignee).name,
        due: a.due,
      }));
      if (supervisor)
        deadlines.push({ name: departmentHead(r.department).name, due: r.due });
      const soon = new Date(state.date + "T00:00:00Z");
      soon.setUTCDate(soon.getUTCDate() + 2);
      return deadlines
        .filter((a) => a.due <= soon.toISOString().slice(0, 10))
        .map((a) => ({ ...a, request: r }));
    })
    .sort((a, b) => a.due.localeCompare(b.due));
  function openRequest(request: Update, resetFilter = false) {
    setPeriod(request.period);
    if (resetFilter) filterBy("All statuses");
    setOperation("");
    select(request.id);
    revealHeading("return-detail");
  }
  async function submit(event: FormEvent<HTMLFormElement>, op: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    if (fields.file instanceof File && !fields.file.size) delete fields.file;
    const button = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const extra =
      op === "request"
        ? { period }
        : op === "review"
          ? { id: item?.id, accept: button?.value === "verify" }
          : { id: item?.id };
    if (await run({ type: "departmentUpdate", op, ...fields, ...extra })) {
      form.reset();
      setOperation("");
      if (op === "request") {
        create(false);
        select("");
        filterBy("All statuses");
        revealHeading("return-detail");
        chooseTemplate("");
      }
    }
  }
  return (
    <div className="stack returns-workspace">
      <header className="returns-header">
        <PageTitle
          title="Returns & Verification"
          subtitle={
            <>
              {me || executive
                ? "Enterprise"
                : identity(actor).dept
                  ? departmentLabel(identity(actor).dept)
                  : "Assigned"}{" "}
              departmental updates <Badge>{scope}</Badge>
            </>
          }
        />
        <div className="reporting-toolbar">
          <Field label="Reporting Month">
            <select
              value={customMonth ? "custom" : period}
              onChange={(e) => {
                setCustomMonth(e.target.value === "custom");
                if (e.target.value !== "custom") setPeriod(e.target.value);
                select("");
              }}
            >
              {[...new Set([...months, period])]
                .filter(Boolean)
                .sort()
                .reverse()
                .map((m) => (
                  <option key={m} value={m}>
                    {new Date(m + "-01T12:00:00Z").toLocaleDateString("en-GB", {
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                  </option>
                ))}
              <option value="custom">Choose another month…</option>
            </select>
          </Field>
          {customMonth && (
            <input
              aria-label="Choose reporting month"
              type="month"
              value={period}
              onChange={(e) => {
                if (e.target.value) {
                  setPeriod(e.target.value);
                  setCustomMonth(false);
                }
              }}
            />
          )}
          {actor === "manager" && (
            <Button
              onClick={() => {
                edit(!editing);
                create(false);
              }}
            >
              <SlidersHorizontal size={15} aria-hidden />
              {editing ? "Close templates" : "Manage templates"}
            </Button>
          )}
          {actor === "manager" && (
            <Button
              variant="primary"
              disabled={!period || busy}
              onClick={() => {
                create(!creating);
                edit(false);
                chooseTemplate("");
              }}
            >
              <Plus size={16} aria-hidden />
              {creating ? "Cancel request" : "Request an update"}
            </Button>
          )}
        </div>
      </header>
      <section className="rv-kpis" aria-label="Reporting cycle overview">
        {[
          [
            "Requested Updates",
            scoped.length,
            scoped.length - verified.length + " pending",
          ],
          ["Awaiting Verification", awaiting, "Awaiting M&E review"],
          ["Verified Returns", verified.length, "Verified by M&E"],
          [
            "Verification Progress",
            percent + "%",
            verified.length + " of " + scoped.length + " verified",
          ],
        ].map(([label, value, detail], i) => (
          <article key={label}>
            <h2>{label}</h2>
            <strong>{value}</strong>
            <small data-dot={i}>{detail}</small>
            {i === 3 && (
              <progress
                aria-label="Verification progress"
                value={percent}
                max={100}
              />
            )}
          </article>
        ))}
      </section>
      {editing && (
        <Drawer title="Manage templates" onClose={() => edit(false)}>
          <RequestTemplates
            key={JSON.stringify(templates)}
            templates={templates}
            busy={busy}
            run={run}
          />
        </Drawer>
      )}
      {creating && (
        <Drawer title="New departmental request" onClose={() => create(false)}>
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
            onSubmit={(e) => submit(e, "request")}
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
        </Drawer>
      )}
      <div>
        <Panel
          className="rv-register"
          title="Departmental Requests"
          subtitle={
            scoped.length + " total · " + awaiting + " awaiting verification"
          }
          actions={
            <Field label="Filter by status">
              <select
                value={filter}
                onChange={(e) => {
                  filterBy(e.target.value);
                  try {
                    localStorage.setItem(preferenceKey, e.target.value);
                  } catch {}
                }}
              >
                {filters.map((s) => (
                  <option key={s} value={s}>
                    {displayStatus(s)}
                  </option>
                ))}
              </select>
            </Field>
          }
        >
          {scoped.length > 0 && !visible.length && (
            <Empty title="No requests with this status" />
          )}
          {!scoped.length && <Empty title="No requests for this month" />}
          {visible.length > 0 && (
            <div className="rv-table">
              <table>
                <thead>
                  <tr>
                    {[
                      "Request & deliverable",
                      "Unit & manager",
                      "Due date",
                      "Status",
                      "Action",
                    ].map((label) => (
                      <th key={label}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id} onClick={() => openRequest(r)}>
                      <td>
                        <strong>
                          {r.id} • {r.title}
                        </strong>
                        <small>{r.instructions}</small>
                      </td>
                      <td>
                        {departmentLabel(r.department)}
                        <small>{departmentHead(r.department).name}</small>
                      </td>
                      <td>
                        <time>{r.due}</time>
                      </td>
                      <td>
                        <Badge
                          tone={
                            r.status === "Verified"
                              ? "good"
                              : r.status === "Returned"
                                ? "warning"
                                : "info"
                          }
                        >
                          {displayStatus(r.status)}
                        </Badge>
                      </td>
                      <td>
                        <Button
                          variant={
                            canRespond(r, actor) ||
                            (me && r.status === "Submitted")
                              ? "primary"
                              : "secondary"
                          }
                        >
                          {executive
                            ? "View Details"
                            : canRespond(r, actor)
                              ? "Submit Results"
                              : me && r.status === "Submitted"
                                ? "Verify Return"
                                : me
                                  ? "Inspect"
                                  : "View Submission"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        {item && (
          <Drawer
            key={item.id}
            onClose={() => select("")}
            title={
              <span id="return-detail" tabIndex={-1}>
                {item.title}
              </span>
            }
            kicker={item.id + " • " + departmentLabel(item.department)}
            status={
              <Badge tone={item.status === "Verified" ? "good" : "info"}>
                {displayStatus(item.status)}
              </Badge>
            }
          >
            <Facts
              rows={[
                ["Accountable manager", departmentHead(item.department).name],
                ["Due date", item.due],
                ["Deliverable scope", item.instructions],
                [
                  "Next step",
                  {
                    "Manager review": "Unit manager reviews the submission.",
                    Requested:
                      "Assigned department representative submits results and evidence.",
                    Returned: "Department coordinates the correction.",
                    Submitted: "M&E reviews results and evidence.",
                    Verified: "Ready for the monthly board report.",
                  }[item.status],
                ],
              ]}
            />
            <div className="stack">
              <div className="stack">
                {(item.assignments ?? []).map((a, i) => (
                  <section className="return-attempt" key={i}>
                    <strong>{identity(a.assignee).name}</strong> ·{" "}
                    {a.reply
                      ? "Replied " + a.reply.date
                      : deadlineLabel(a.due, state.date)}
                    <p>{a.instructions}</p>
                    {a.reply && (
                      <>
                        <p>{a.reply.results}</p>
                        <p>Evidence · {a.reply.evidence}</p>
                        <EvidenceLink file={a.reply.file} />
                      </>
                    )}
                  </section>
                ))}
                {item.escalations?.map((a, i) => (
                  <p key={i}>
                    <strong>Escalated to {identity(a.recipient).role}</strong> ·{" "}
                    {a.date}
                    <br />
                    {a.note}
                    {a.decision && (
                      <span>
                        {" "}
                        · Decision by {identity(a.decision.by).name}:{" "}
                        {a.decision.note}
                      </span>
                    )}
                  </p>
                ))}
                {currentEscalation(item)?.recipient === actor && (
                  <form
                    id="rv-decision"
                    className="stack"
                    onSubmit={(e) => submit(e, "decideEscalation")}
                  >
                    <Field label="Escalation decision">
                      <textarea name="note" required maxLength={4000} />
                    </Field>
                    <DialogActions>
                      <Button form="rv-decision" type="submit" disabled={busy}>
                        Acknowledge Escalation
                      </Button>
                    </DialogActions>
                  </form>
                )}
                {canEscalate && (
                  <>
                    <DialogActions>
                      <Button
                        onClick={() =>
                          setOperation(
                            operation === "escalate" ? "" : "escalate",
                          )
                        }
                      >
                        Escalate Request
                      </Button>
                    </DialogActions>
                    {operation === "escalate" && (
                      <form
                        className="stack"
                        onSubmit={(e) => submit(e, "escalate")}
                      >
                        <Field label="Escalate to">
                          <select name="recipient">
                            {returnEscalationTargets(item, actor).map((p) => (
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
                    )}
                  </>
                )}
                {canDelegate && (
                  <>
                    <DialogActions>
                      <Button
                        onClick={() =>
                          setOperation(
                            operation === "delegate" ? "" : "delegate",
                          )
                        }
                      >
                        Delegate Work
                      </Button>
                    </DialogActions>
                    {operation === "delegate" && (
                      <form
                        className="stack"
                        onSubmit={(e) => submit(e, "delegate")}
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
                            max={item.due < state.date ? state.date : item.due}
                            required
                          />
                        </Field>
                        <Button type="submit" disabled={busy}>
                          Assign task
                        </Button>
                      </form>
                    )}
                  </>
                )}
                {item.followUps?.map((note, i) => (
                  <p key={i}>
                    <strong>M&E follow-up · {note.date}</strong>
                    <br />
                    {note.note}
                  </p>
                ))}
                {actor === "manager" && item.status !== "Verified" && (
                  <details>
                    <summary>Follow up with department</summary>
                    <form
                      className="stack"
                      onSubmit={(e) => submit(e, "followUp")}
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
              </div>
              {item.attempts.map((a, i) => (
                <section className="return-attempt" key={i}>
                  <h3>Submission {i + 1}</h3>
                  <small>
                    {(item.assignments ?? [])
                      .filter((task) => task.round === i)
                      .map((task) => identity(task.assignee).name)
                      .join(", ") || identity(a.by).name}{" "}
                    · {a.date}
                  </small>
                  {(a.managerReview?.accept ||
                    (!a.managerReview && isHead(a.by))) && (
                    <p>
                      Sent to M&E on {a.managerReview?.date ?? a.date} ·{" "}
                      {(a.managerReview?.date ?? a.date) > item.due
                        ? "Late"
                        : "On time"}
                    </p>
                  )}
                  <p>{a.results}</p>
                  <p>
                    <strong>Evidence</strong>{" "}
                    {/^https?:\/\//i.test(a.evidence) ? (
                      <a href={a.evidence} target="_blank" rel="noreferrer">
                        Preview supporting evidence
                      </a>
                    ) : (
                      a.evidence
                    )}
                    <EvidenceLink file={a.file} />
                  </p>
                  {a.managerReview && (
                    <p>
                      <strong>
                        {a.managerReview.accept
                          ? "Forwarded to M&E"
                          : "Returned"}{" "}
                        by {identity(a.managerReview.by).name}
                      </strong>{" "}
                      · {a.managerReview.date}
                      <br />
                      {a.managerReview.note}
                    </p>
                  )}
                  {a.review && (
                    <p>
                      <strong>
                        {a.review.accept ? "Verified" : "Returned"} by{" "}
                        {identity(a.review.by).name}
                      </strong>{" "}
                      · {a.review.date}
                      <br />
                      {a.review.note}
                    </p>
                  )}
                </section>
              ))}
              <ReturnHistory item={item} />
              {!operation && canRespond(item, actor) && (
                <form
                  id="rv-submit"
                  className="stack response-sheet"
                  onSubmit={(e) => submit(e, "submit")}
                >
                  <h3>Submit departmental results</h3>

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
                  {!offline && <ReturnUpload />}
                  <DialogActions>
                    <Button
                      form="rv-submit"
                      type="submit"
                      variant="primary"
                      disabled={busy}
                    >
                      Submit Departmental Results
                    </Button>
                  </DialogActions>
                </form>
              )}
              {((me && item.status === "Submitted") ||
                (isHead(actor) && item.status === "Manager review")) && (
                <DialogActions>
                  <form
                    className="stack rv-review"
                    onSubmit={(e) => submit(e, "review")}
                  >
                    <Field label={me ? "Reviewer note" : "Manager findings"}>
                      <textarea name="note" required maxLength={4000} />
                    </Field>
                    <div className="row">
                      <Button
                        type="submit"
                        value="verify"
                        variant="primary"
                        disabled={busy}
                      >
                        {me ? "Verify & Approve" : "Forward to M&E"}
                      </Button>
                      <Button type="submit" value="return" disabled={busy}>
                        Request Revision
                      </Button>
                    </div>
                  </form>
                </DialogActions>
              )}
            </div>
          </Drawer>
        )}
      </div>
      <details>
        <summary>Quarterly indicator returns</summary>
        <ContractScorecard mode="register" />
      </details>
      {actor === "manager" && !creating && !editing && (
        <Panel
          className="attention-board"
          title="Work needing attention"
          subtitle={
            "Reporting month " + period + " · Workspace date " + state.date
          }
        >
          <div className="attention-lanes">
            {[
              {
                label: "Overdue departmental responses",
                items: scoped.filter(
                  (r) =>
                    ["Requested", "Returned", "Manager review"].includes(
                      r.status,
                    ) && r.due < state.date,
                ),
              },
              {
                label: "Evidence awaiting M&E verification",
                items: scoped.filter((r) => r.status === "Submitted"),
              },
              {
                label: "Returned for correction",
                items: scoped.filter((r) => r.status === "Returned"),
              },
              {
                label: "Awaiting unit manager review",
                items: scoped.filter((r) => r.status === "Manager review"),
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
                        </button>{" "}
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
          r.status !== "Verified" && currentEscalation(r)?.recipient === actor,
      ) && (
        <Panel title="Escalations for your attention">
          <ul>
            {requests
              .filter(
                (r) =>
                  r.status !== "Verified" &&
                  currentEscalation(r)?.recipient === actor,
              )
              .map((r) => (
                <li key={r.id}>
                  <button
                    className="clickable"
                    onClick={() => openRequest(r, true)}
                  >
                    {r.title}
                  </button>{" "}
                  · {currentEscalation(r)?.note}
                </li>
              ))}
          </ul>
        </Panel>
      )}
      {reminders.length > 0 && (
        <Panel
          className="deadline-feed"
          title={
            <>
              <Clock3 size={17} aria-hidden /> Deadline reminders
            </>
          }
        >
          <ul>
            {reminders.map(({ name, due, request }, i) => (
              <li key={i}>
                <button
                  className="clickable"
                  onClick={() => openRequest(request, true)}
                >
                  {request.title}
                </button>{" "}
                · {name} · {deadlineLabel(due, state.date)}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {(me || executive) && (
        <Panel
          className="snapshot-library"
          title="Board reports"
          actions={
            me && (
              <Button
                disabled={busy || !scoped.some((r) => r.status === "Verified")}
                onClick={async () => {
                  if (
                    await run(
                      { type: "departmentUpdate", op: "report", period },
                      "Board report generated.",
                    )
                  ) {
                    selectReport("");
                    revealHeading("board-report-heading");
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
                ? "No board report has been generated for this month."
                : "Verify a departmental submission to include its results in a report for this month."}
            </p>
          )}
        </Panel>
      )}
    </div>
  );
}
