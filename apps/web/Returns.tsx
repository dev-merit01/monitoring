import { useState } from "react";
import { Decimal } from "decimal.js";
import {
  Badge,
  Button,
  Drawer,
  Field,
  PageTitle,
  Panel,
} from "../../packages/ui";
import {
  definition,
  due,
  latest,
  type ReturnRecord,
  type FormDataEntry,
} from "../../packages/shared/returns";
import { identity, isHead, isOwner } from "../../packages/shared/identity";
import type { Indicator } from "../../packages/shared";
import { amount } from "./Registry";
import type { Screen } from "./Workspace";

type Quarter = 2 | 3;
function draft(m: Indicator, q: Quarter, r?: ReturnRecord): FormDataEntry {
  const training = m.id === "OP1.6" && q === 2 && !r;
  return {
    type: "submit",
    id: m.id,
    quarter: q,
    actual: r ? r.actual : m.actuals[q - 1],
    forecast: r?.forecast ?? null,
    claim: r?.claim ?? (q === 2 ? m.claim : ""),
    source:
      r?.source ?? (training ? "Signed training register · table 1" : m.source),
    observation: r ? r.observation : training ? "11" : null,
    unit: m.unit,
    window: q === 2 ? "Q2" : "Q3",
    scope: definition(m),
    basis: "Quarter",
    reason: r?.reason ?? "",
    action: r?.action ?? "",
  };
}
export default function Returns(x: Screen) {
  const [q, setQ] = useState<Quarter>(2),
    [id, pick] = useState(""),
    [filter, setFilter] = useState("");
  const [drafts, save] = useState<Record<string, FormDataEntry>>({});
  const rows = x.state.measures
    .filter(due)
    .map((m) => ({ m, r: latest(x.state, m.id, q) }));
  const visible = rows.filter(({ m, r }) =>
    [m.name, m.id, m.dept, r?.status ?? "Due"]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  const selected = rows.find(({ m }) => m.id === id);
  const key = [x.actor, id, q, selected?.m.version, selected?.r?.revision].join(
    "/",
  );
  return (
    <div className="stack">
      <PageTitle
        title="Department returns"
        subtitle={"Q" + q + " 2026 · Quarterly indicators only"}
        actions={
          <select
            aria-label="Return period"
            value={q}
            onChange={(e) => setQ(Number(e.target.value) as Quarter)}
          >
            <option value="2">Q2</option>
            {x.state.work.open && <option value="3">Q3</option>}
          </select>
        }
      />
      <Panel
        title="Reporting progress"
        subtitle="Only formal verification updates the shared result."
      >
        <div className="grid3">
          {[
            "Due",
            "Submitted",
            "Endorsed",
            "Conflict",
            "Returned",
            "Accepted",
          ].map((status) => (
            <div key={status}>
              <span className="muted small">{status}</span>
              <h2>
                {rows.filter(({ r }) => (r?.status ?? "Due") === status).length}
              </h2>
            </div>
          ))}
        </div>
      </Panel>
      <Panel
        title={"Quarterly returns · " + visible.length}
        subtitle="Select an indicator to review its evidence and history."
        actions={
          <input
            type="search"
            aria-label="Filter returns"
            placeholder="Indicator, team or status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        }
      >
        <div
          className="table-wrap"
          role="region"
          tabIndex={0}
          aria-label="Quarterly returns"
        >
          <table>
            <thead>
              <tr>
                {[
                  "Indicator",
                  "Target",
                  "Reported",
                  "Source value",
                  "Status",
                  "Formal sign-off",
                ].map((h) => (
                  <th scope="col" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(({ m, r }) => (
                <tr key={m.id}>
                  <td>
                    <button className="clickable" onClick={() => pick(m.id)}>
                      {m.name}
                    </button>
                    <div className="muted small">
                      {m.id} · {m.dept} · {m.unit}
                    </div>
                  </td>
                  <td>{amount(m.targets[q - 1], m.unit)}</td>
                  <td>{amount(r?.reported ?? null, m.unit)}</td>
                  <td>{amount(r?.observation ?? null, m.unit)}</td>
                  <td>
                    <Badge tone={r?.status === "Conflict" ? "warning" : "info"}>
                      {r?.status ?? "Due"}
                    </Badge>
                  </td>
                  <td>{r?.formal ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <p className="pad">No quarterly returns match this view.</p>
        )}
      </Panel>
      {selected && (
        <Details
          key={key}
          {...x}
          {...selected}
          entry={drafts[key] ?? draft(selected.m, q, selected.r)}
          update={(v) => save({ ...drafts, [key]: v })}
          close={() => pick("")}
        />
      )}
    </div>
  );
}

function Details({
  m,
  r,
  entry,
  update,
  close,
  actor,
  state,
  busy,
  run,
}: Screen & {
  m: Indicator;
  r?: ReturnRecord;
  entry: FormDataEntry;
  update: (v: FormDataEntry) => void;
  close: () => void;
}) {
  const { quarter: q } = entry,
    unit = m.unit;
  const submit =
    isOwner(actor) &&
    (!r || r.status === "Returned" || r.status === "Accepted");
  const endorse = isHead(actor) && r?.status === "Submitted";
  const resolve = actor === "manager" && r?.status === "Conflict";
  const review = actor === "reviewer" && r?.status === "Endorsed";
  const conflict =
    r &&
    !r.choice &&
    r.reported !== null &&
    r.observation !== null &&
    !new Decimal(r.reported).eq(r.observation);
  const match =
    r &&
    r.actual !== null &&
    r.observation !== null &&
    new Decimal(r.actual).eq(r.observation);
  const rehearsal =
    m.id === "OP1.6" &&
    q === 2 &&
    r?.revision === 1 &&
    r.reported === "12" &&
    r.observation === "11";
  const [note, setNote] = useState(
    resolve || !rehearsal
      ? ""
      : endorse
        ? "Checked the department return and supporting reference."
        : conflict
          ? "The source and reported figures differ."
          : match
            ? "The selected result matches the supporting register."
            : "",
  );
  const [choice, choose] = useState("Evidence"),
    [formal, sign] = useState(rehearsal && match ? "Yes" : "Pending"),
    [assessment, assess] = useState(
      rehearsal && match
        ? "Verified"
        : r?.actual === null
          ? "Not reported"
          : "Unverified",
    );
  const revision = { id: m.id, quarter: q, revision: r?.revision, note };
  async function send(command: unknown) {
    if (
      await run(
        command,
        m.id + " · Q" + q + " · Decision saved on " + state.date,
      )
    )
      close();
  }
  return (
    <Drawer title={m.name} onClose={close}>
      <div className="row">
        <Badge>{m.dept}</Badge>
        <Badge tone="info">
          Q{q} · {m.id}
        </Badge>
        <Badge>{r?.status ?? "Due"}</Badge>
      </div>
      <p>
        {definition(m)} · {unit}
      </p>
      <p>
        Target {amount(m.targets[q - 1], unit)} · Current register{" "}
        {amount(m.actuals[q - 1], unit)}
      </p>
      {r && (
        <Panel
          title={"Revision " + r.revision + " · " + r.date}
          subtitle={
            identity(r.author).name + " · Target version " + r.targetVersion
          }
        >
          <div className="pad">
            <strong>{r.claim}</strong>
            <p>
              Reported {amount(r.reported, unit)} · Source value{" "}
              {amount(r.observation, unit)}
            </p>
            <p>
              {r.source} · {r.window} · {r.scope}
            </p>
            {r.choice && (
              <p>
                Selected {r.choice} · {amount(r.actual, unit)}
              </p>
            )}
            <p>
              Forecast {amount(r.forecast, unit)} · {r.assessment} · Formal
              sign-off {r.formal}
            </p>
            {r.reason && <p>{r.reason}</p>}
            {r.action && <p>{r.action}</p>}
            {r.status === "Conflict" && (
              <p className="note">
                M&amp;E manager to reconcile by {r.due}. The register remains
                unchanged until verification.
              </p>
            )}
          </div>
        </Panel>
      )}
      {submit && (
        <div className="stack">
          <h2>{r ? "Revise return" : "Report progress"}</h2>
          <div className="small muted">
            Demo draft retained while this page stays open. Check prefilled
            figures before submitting.{" "}
            {unit === "%" && "Enter fractions from 0 to 1."}
          </div>
          {(
            [
              ["actual", "Quarter actual"],
              ["forecast", "Full-year forecast"],
              ["observation", "Source value"],
            ] as const
          ).map(([k, label]) => (
            <Field key={k} label={label}>
              <input
                inputMode="decimal"
                value={entry[k] ?? ""}
                onChange={(e) =>
                  update({ ...entry, [k]: e.target.value || null })
                }
              />
            </Field>
          ))}
          {(
            [
              ["claim", "Performance claim"],
              ["source", "Source document and page or table"],
              ["reason", "Variance or missing result explanation"],
              ["action", "Corrective action"],
            ] as const
          ).map(([k, label]) => (
            <Field key={k} label={label}>
              <textarea
                maxLength={450}
                value={entry[k]}
                onChange={(e) => update({ ...entry, [k]: e.target.value })}
              />
            </Field>
          ))}
          <Button
            variant="primary"
            disabled={
              busy ||
              entry.claim.trim().length < 2 ||
              entry.source.trim().length < 2 ||
              (!entry.actual && entry.reason.trim().length < 2)
            }
            onClick={() => void send(entry)}
          >
            Submit return
          </Button>
        </div>
      )}
      {(endorse || review || resolve) && (
        <div className="stack">
          {resolve && (
            <Field label="Use value from">
              <select value={choice} onChange={(e) => choose(e.target.value)}>
                <option>Evidence</option>
                <option>Claim</option>
              </select>
            </Field>
          )}
          {review && conflict && (
            <p className="note">
              Review will open a conflict for the M&amp;E manager.
            </p>
          )}
          {review && !conflict && (
            <>
              <Field label="Evidence assessment">
                <select
                  value={assessment}
                  onChange={(e) => {
                    assess(e.target.value);
                    sign("Pending");
                  }}
                >
                  {[
                    "Verified",
                    "Partly supported",
                    "Contradicted",
                    "Unverified",
                    "Not reported",
                  ].map((a) => (
                    <option key={a} disabled={a === "Verified" && !match}>
                      {a}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Formal sign-off">
                <select value={formal} onChange={(e) => sign(e.target.value)}>
                  <option>Pending</option>
                  <option disabled={assessment !== "Verified"}>Yes</option>
                  <option>No</option>
                </select>
              </Field>
            </>
          )}
          <Field label={resolve ? "Resolution reason" : "Decision note"}>
            <textarea
              maxLength={450}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <div className="row">
            <Button
              variant="primary"
              disabled={busy || note.trim().length < 2}
              onClick={() =>
                void send({
                  ...revision,
                  ...(endorse
                    ? { type: "endorse", approve: true }
                    : resolve
                      ? { type: "resolve", choice }
                      : { type: "verify", assessment, formal }),
                })
              }
            >
              {endorse
                ? "Endorse return"
                : resolve
                  ? "Resolve conflict"
                  : conflict
                    ? "Review evidence"
                    : formal === "Yes"
                      ? "Verify result"
                      : formal === "No"
                        ? "Return for revision"
                        : "Save assessment"}
            </Button>
            {endorse && (
              <Button
                disabled={
                  busy ||
                  note.trim().length < 2 ||
                  note ===
                    "Checked the department return and supporting reference."
                }
                onClick={() =>
                  void send({ ...revision, type: "endorse", approve: false })
                }
              >
                Return for revision
              </Button>
            )}
          </div>
        </div>
      )}
      {r && (
        <Panel title="Decision history">
          {state.returns
            .filter((v) => v.id === m.id && v.quarter === q)
            .map((v) => (
              <div key={v.revision} className="pad">
                <strong>
                  Revision {v.revision} · {amount(v.reported, unit)} reported ·{" "}
                  {amount(v.observation, unit)} in source
                </strong>
                <p>{v.source}</p>
                {v.invalidated && (
                  <p className="note">
                    Sign-off retired on {v.invalidated} following a target
                    change.
                  </p>
                )}
                {v.history.map((h, i) => (
                  <p key={i}>
                    {h.date} · {identity(h.actor).name} · {h.decision}
                    <br />
                    {h.note}
                  </p>
                ))}
              </div>
            ))}
        </Panel>
      )}
    </Drawer>
  );
}
