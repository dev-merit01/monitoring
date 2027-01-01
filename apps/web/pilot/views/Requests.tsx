import { useState } from "react";
import {
  DataTable,
  Drawer,
  Field,
  MetricCard,
  Panel,
  PilotButton,
  PilotPage,
  StatusBadge,
  usePilot,
} from "../components";
import type {
  InformationRequest,
  RequestTemplate,
  SourceReference,
} from "../types";
import { requestOverdue, workingDate } from "../utils/workflow";
export function Requests() {
  const { state, run } = usePilot();
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    [selected, setSelected] = useState(""),
    [create, setCreate] = useState<InformationRequest | null>(null),
    [template, setTemplate] = useState<RequestTemplate | null>(null),
    [action, setAction] = useState<"respond" | "accept" | "return" | null>(
      null,
    ),
    [note, setNote] = useState(""),
    [source, setSource] = useState<SourceReference>({
      documentTitle: "",
      pageSection: "",
      period: "Q3 2026",
    });
  const outstanding = state.requests.filter((r) => r.status !== "Verified"),
    submitted = state.requests.filter((r) => r.receivedAt),
    overdue = state.requests.filter((r) => requestOverdue(r, state.cycle.asOf));
  const rows = state.requests.filter(
    (r) =>
      (filter === "All" ||
        (filter === "Overdue" && requestOverdue(r, state.cycle.asOf)) ||
        r.status === filter) &&
      [r.title, r.department, r.id, r.assignee, r.indicatorId]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const r = rows.find((r) => r.id === selected) ?? rows[0];
  const openCreate = () =>
    setCreate({
      id: "REQ-" + String(state.requests.length + 1).padStart(3, "0"),
      title: "",
      department: "",
      assignee: "",
      deadline: workingDate(state.cycle.asOf, 5, state.cycle.holidays),
      instructions: "",
      indicatorId: "",
      templateId: "",
      quarter: state.cycle.quarter,
      status: "Awaiting response",
      response: "",
      source: {
        documentTitle: "",
        pageSection: "",
        period: "Q" + state.cycle.quarter + " 2026",
      },
      receivedAt: null,
    });
  function modify<K extends keyof InformationRequest>(
    k: K,
    v: InformationRequest[K],
  ) {
    setCreate((old) => old && { ...old, [k]: v });
  }
  function openAction(a: NonNullable<typeof action>) {
    setAction(a);
    setNote("");
    setSource({
      documentTitle: "",
      pageSection: "",
      period: "Q" + (r?.quarter ?? state.cycle.quarter) + " 2026",
    });
  }
  async function requestAction(
    a: "remind" | "escalate" | "respond" | "accept" | "return",
  ) {
    if (!r) return;
    if (
      await run(
        "request-" + a,
        {
          type: "request-action",
          id: r.id,
          action: a,
          note: ["remind", "escalate"].includes(a) ? "" : note,
          source,
        },
        "Request updated · " + a,
      )
    ) {
      setAction(null);
      setNote("");
    }
  }
  return (
    <PilotPage
      title="Central Requests"
      subtitle="Information requests, templates, deadlines and source references"
      actions={
        <>
          <PilotButton
            action="templates"
            onClick={() =>
              setTemplate({
                id: "T-" + crypto.randomUUID(),
                name: "",
                instructions: "",
                days: 5,
              })
            }
          >
            Create template
          </PilotButton>
          <PilotButton action="create-request" primary onClick={openCreate}>
            New information request
          </PilotButton>
        </>
      }
    >
      <div className="pilot-grid">
        <MetricCard
          label="Active requests"
          value={outstanding.length}
          detail="Awaiting response or verification"
        />
        <MetricCard
          label="On-time responses"
          value={
            submitted.length
              ? Math.round(
                  (100 *
                    submitted.filter((r) => r.receivedAt! <= r.deadline)
                      .length) /
                    submitted.length,
                ) + "%"
              : "—"
          }
          detail="Of received responses"
        />
        <MetricCard
          label="Pending review"
          value={state.requests.filter((r) => r.status === "Submitted").length}
          detail="Evidence ready to assess"
        />
        <MetricCard
          label="Overdue"
          value={overdue.length}
          detail={"As of " + state.cycle.asOf}
        />
      </div>
      <div className="pilot-queue">
        <Panel title="Information requests log">
          <div className="pilot-controls">
            <Field label="Search requests">
              <input value={query} onChange={(e) => setQuery(e.target.value)} />
            </Field>
            <Field label="Status">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {[
                  "All",
                  "Awaiting response",
                  "Submitted",
                  "Verified",
                  "Returned",
                  "Escalated",
                  "Overdue",
                ].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="pilot-queue-list">
            {rows.map((r) => (
              <button
                key={r.id}
                aria-pressed={
                  r.id === selected || (r.id === rows[0]?.id && !selected)
                }
                onClick={() => setSelected(r.id)}
              >
                <b>
                  {r.id} · {r.title}
                </b>
                <small>
                  {r.department} · {r.assignee} · Due {r.deadline}
                </small>
                <div>
                  <StatusBadge status={r.status} />
                  {requestOverdue(r, state.cycle.asOf) && (
                    <StatusBadge status="Overdue" />
                  )}
                </div>
              </button>
            ))}
            {!rows.length && <p>No matching information requests.</p>}
          </div>
        </Panel>
        <Panel title="Request details & evidence">
          {r ? (
            <div className="pilot-form">
              <div>
                <StatusBadge status={r.status} />
                <h3>{r.title}</h3>
              </div>
              <p>{r.instructions}</p>
              <dl className="pilot-facts">
                <div>
                  <dt>Assigned to</dt>
                  <dd>
                    {r.assignee} · {r.department}
                  </dd>
                </div>
                <div>
                  <dt>Deadline</dt>
                  <dd>{r.deadline}</dd>
                </div>
                <div>
                  <dt>Linked KPI</dt>
                  <dd>{r.indicatorId || "General request"}</dd>
                </div>
                <div>
                  <dt>Template</dt>
                  <dd>
                    {state.templates.find((t) => t.id === r.templateId)?.name ||
                      "Custom"}
                  </dd>
                </div>
              </dl>
              {r.response && (
                <>
                  <h4>Department response</h4>
                  <p>{r.response}</p>
                  <p>
                    {r.source.documentTitle} · {r.source.pageSection} ·{" "}
                    {r.source.period}
                  </p>
                </>
              )}
              <div className="pilot-actions">
                {["Awaiting response", "Returned", "Escalated"].includes(
                  r.status,
                ) && (
                  <>
                    <PilotButton
                      action="request-remind"
                      onClick={() => void requestAction("remind")}
                    >
                      Send reminder
                    </PilotButton>
                    <PilotButton
                      action="request-escalate"
                      onClick={() => void requestAction("escalate")}
                    >
                      Escalate
                    </PilotButton>
                    <PilotButton
                      primary
                      action="respond"
                      onClick={() => openAction("respond")}
                    >
                      Record response
                    </PilotButton>
                  </>
                )}
                {r.status === "Submitted" && (
                  <>
                    <PilotButton
                      action="accept"
                      primary
                      onClick={() => openAction("accept")}
                    >
                      Accept & link to KPI
                    </PilotButton>
                    <PilotButton
                      action="return"
                      onClick={() => openAction("return")}
                    >
                      Return with query
                    </PilotButton>
                  </>
                )}
              </div>
              <h4>Timeline</h4>
              {state.workflow
                .filter((e) => e.entity === r.id)
                .map((e) => (
                  <div className="pilot-event" key={e.id}>
                    <b>{e.action}</b>
                    <small>
                      {e.actor} · {e.at.slice(0, 16).replace("T", " ")}
                    </small>
                    <p>{e.detail}</p>
                  </div>
                ))}
            </div>
          ) : (
            <p>Select a request to view its details.</p>
          )}
        </Panel>
      </div>
      <Panel title="Reusable request templates">
        <div className="pilot-grid">
          {state.templates.map((t) => (
            <article className="pilot-template" key={t.id}>
              <h3>{t.name}</h3>
              <p>{t.instructions}</p>
              <p className="pilot-muted">{t.days} working days</p>
              <PilotButton
                action={"edit-" + t.id}
                onClick={() => setTemplate({ ...t })}
              >
                Edit template
              </PilotButton>
            </article>
          ))}
        </div>
      </Panel>
      {create && (
        <Drawer
          title="Create information request"
          onClose={() => setCreate(null)}
        >
          <form
            className="pilot-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await run(
                  "create-request",
                  { type: "request-create", request: create },
                  "Information request created.",
                )
              ) {
                setSelected(create.id);
                setFilter("All");
                setCreate(null);
              }
            }}
          >
            <Field label="Request template">
              <select
                value={create.templateId}
                onChange={(e) => {
                  const t = state.templates.find(
                    (t) => t.id === e.target.value,
                  );
                  setCreate({
                    ...create,
                    templateId: e.target.value,
                    instructions: t?.instructions ?? create.instructions,
                    deadline: t
                      ? workingDate(
                          state.cycle.asOf,
                          t.days,
                          state.cycle.holidays,
                        )
                      : create.deadline,
                  });
                }}
              >
                <option value="">Custom request</option>
                {state.templates.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Request title">
              <input
                required
                value={create.title}
                onChange={(e) => modify("title", e.target.value)}
              />
            </Field>
            <Field label="Department">
              <select
                required
                value={create.department}
                onChange={(e) => modify("department", e.target.value)}
              >
                <option value="">Select department</option>
                {[...new Set(state.indicators.map((i) => i.department))].map(
                  (d) => (
                    <option key={d}>{d}</option>
                  ),
                )}
              </select>
            </Field>
            <Field label="Assigned to">
              <input
                required
                value={create.assignee}
                onChange={(e) => modify("assignee", e.target.value)}
              />
            </Field>
            <Field label="Deadline">
              <input
                required
                type="date"
                min={state.cycle.asOf}
                value={create.deadline}
                onChange={(e) => modify("deadline", e.target.value)}
              />
            </Field>
            <Field label="Linked KPI">
              <select
                value={create.indicatorId}
                onChange={(e) => modify("indicatorId", e.target.value)}
              >
                <option value="">General request</option>
                {state.indicators.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.id} · {i.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Instructions">
              <textarea
                required
                value={create.instructions}
                onChange={(e) => modify("instructions", e.target.value)}
              />
            </Field>
            <PilotButton action="create-request" primary type="submit">
              Send request
            </PilotButton>
          </form>
        </Drawer>
      )}
      {template && (
        <Drawer title="Request template" onClose={() => setTemplate(null)}>
          <form
            className="pilot-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await run(
                  "template",
                  { type: "template", template },
                  "Template saved.",
                )
              )
                setTemplate(null);
            }}
          >
            <Field label="Template name">
              <input
                required
                value={template.name}
                onChange={(e) =>
                  setTemplate({ ...template, name: e.target.value })
                }
              />
            </Field>
            <Field label="Instructions">
              <textarea
                required
                value={template.instructions}
                onChange={(e) =>
                  setTemplate({ ...template, instructions: e.target.value })
                }
              />
            </Field>
            <Field label="Working days">
              <input
                required
                type="number"
                min="1"
                max="90"
                value={template.days}
                onChange={(e) =>
                  setTemplate({ ...template, days: Number(e.target.value) })
                }
              />
            </Field>
            <PilotButton action="template" primary type="submit">
              Save template
            </PilotButton>
          </form>
        </Drawer>
      )}
      {action && r && (
        <Drawer
          title={
            action === "respond"
              ? "Record departmental response"
              : action === "accept"
                ? "Verify information request"
                : "Return request with query"
          }
          onClose={() => setAction(null)}
        >
          <form
            className="pilot-form"
            onSubmit={(e) => {
              e.preventDefault();
              void requestAction(action);
            }}
          >
            <Field
              label={
                action === "respond" ? "Response summary" : "Review rationale"
              }
            >
              <textarea
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            {action === "respond" &&
              (["documentTitle", "pageSection", "period"] as const).map(
                (k, i) => (
                  <Field
                    key={k}
                    label={
                      ["Document title", "Page / section", "Reporting period"][
                        i
                      ]
                    }
                  >
                    <input
                      required
                      value={source[k]}
                      onChange={(e) =>
                        setSource({ ...source, [k]: e.target.value })
                      }
                    />
                  </Field>
                ),
              )}
            <PilotButton action={"request-" + action} primary type="submit">
              Confirm
            </PilotButton>
          </form>
        </Drawer>
      )}
    </PilotPage>
  );
}
