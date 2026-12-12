import { useState } from "react";
import {
  Badge,
  Button,
  Drawer,
  Empty,
  Field,
  PageTitle,
  Panel,
} from "../../packages/ui";
import { isOwner, roster } from "../../packages/shared/identity";
import {
  audiences,
  origins,
  overdue,
  priorities,
  risks,
  type Matter,
  type BoardAction,
} from "../../packages/shared/board";
import type { Screen } from "./Workspace";

const owners = Object.values(roster).filter((u) => isOwner(u.id));
const ownerName = (id: string) => roster[id].name + " · " + roster[id].dept;
const views = [
  "Register",
  "Overdue",
  "High risk",
  "Decision queue",
  "Carry forward",
];
function decision(m: Matter, a: BoardAction) {
  if (m.status === "Awaiting closure") return "Chair to decide closure";
  if (a.status === "Closed") return "Verified";
  return a.status === "Pending verification"
    ? "M&E to review proof"
    : "Owner to submit proof";
}

export default function Board(x: Screen) {
  const { matters, date } = x.state;
  const [query, search] = useState("");
  const [view, filter] = useState(views[0]);
  const [choice, choose] = useState("");
  const [failed, setFailed] = useState(false);
  function select(id: string) {
    choose(id);
    setFailed(false);
  }
  const close = () => select("");
  async function save(command: Record<string, unknown>) {
    if (await x.run({ type: "board", ...command }, "Board record saved."))
      close();
    else setFailed(true);
  }
  const active = matters.find((m) => m.actions.some((a) => a.id === choice));
  const action = active?.actions.find((a) => a.id === choice);
  const visible = matters
    .map((m) => ({
      ...m,
      actions: m.actions.filter((a) => {
        const match = [
          m.id,
          m.minute,
          m.meeting,
          m.origin,
          m.title,
          m.date,
          a.title,
          ownerName(a.owner),
          m.indicator,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase());
        if (!match) return false;
        switch (view) {
          case "Overdue":
            return overdue(a, date);
          case "High risk":
            return m.status !== "Closed" && m.risk === "High";
          case "Decision queue":
            return (
              m.status === "Awaiting closure" ||
              a.status === "Pending verification"
            );
          case "Carry forward":
            return m.status !== "Closed";
          default:
            return true;
        }
      }),
    }))
    .filter((m) => m.actions.length)
    .sort((a, b) => b.date.localeCompare(a.date));
  const failedNotice = failed && (
    <div role="alert" className="error">
      Unable to save. Review the dates, references and latest status before
      trying again.
    </div>
  );
  return (
    <div className="stack" style={{ overflowWrap: "anywhere" }}>
      <PageTitle
        title="Board business"
        subtitle={"Matters arising · " + date}
        actions={
          x.actor === "secretary" && (
            <Button variant="primary" onClick={() => select("new")}>
              Record resolution
            </Button>
          )
        }
      />
      <Panel
        title={visible.length + " of " + matters.length + " resolutions"}
        actions={
          <input
            type="search"
            aria-label="Search meeting, minute or owner"
            placeholder="Meeting, minute or owner"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        }
      >
        <div className="row">
          {views.map((v) => (
            <Button
              key={v}
              aria-pressed={v === view}
              variant={view === v ? "primary" : "secondary"}
              onClick={() => filter(v)}
            >
              {v}
            </Button>
          ))}
        </div>
      </Panel>
      {!visible.length && (
        <Empty
          title="No matching resolutions"
          detail="Try a different view or search term."
        />
      )}
      {visible.map((m) => (
        <Panel
          key={m.id}
          title={m.title}
          subtitle={[m.id, m.meeting, m.minute, m.date, m.audience].join(" · ")}
          actions={
            <>
              <Badge tone={m.risk === "High" ? "danger" : "neutral"}>
                {m.risk} risk
              </Badge>
              <Badge tone={m.status === "Closed" ? "good" : "info"}>
                {m.status}
              </Badge>
            </>
          }
        >
          {view === "Carry forward" && <p>{m.resolution}</p>}
          {m.actions.map((a) => {
            const response = a.history
              .filter(
                (h) =>
                  h.event === "Management update" ||
                  h.event === "Proof submitted",
              )
              .at(-1);
            return (
              <div className="record" key={a.id}>
                <div className="spread">
                  <div>
                    <button className="clickable" onClick={() => select(a.id)}>
                      {a.title}
                    </button>
                    <div className="small muted">
                      {ownerName(a.owner)} · Due {a.due}
                      {a.originalDue !== a.due &&
                        " · Originally " + a.originalDue}
                    </div>
                  </div>
                  <div className="row">
                    {overdue(a, date) && <Badge tone="danger">Overdue</Badge>}
                    <Badge
                      tone={
                        a.status === "Closed"
                          ? "good"
                          : a.status === "Pending verification"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {a.status}
                    </Badge>
                  </div>
                </div>
                {view === "Carry forward" && (
                  <div className="small">
                    <p>
                      <strong>{decision(m, a)}</strong> ·{" "}
                      {Math.floor(
                        (Date.parse(date) - Date.parse(m.date)) / 86400000,
                      )}{" "}
                      days since meeting · {m.priority}
                    </p>
                    {a.dependency && a.status !== "Closed" && (
                      <p>Dependency · {a.dependency}</p>
                    )}
                    <p>Management · {response?.note || "No update recorded"}</p>
                    <p>
                      Proof ·{" "}
                      {a.history.filter((h) => h.evidence).at(-1)?.evidence ||
                        "None submitted"}{" "}
                      · {a.history.at(-1)?.event || "No activity"}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </Panel>
      ))}
      {choice === "new" && (
        <Drawer title="Record resolution" onClose={close}>
          <NewMatter save={save} x={x} />
          {failedNotice}
        </Drawer>
      )}
      {active && action && (
        <Drawer title={action.title} onClose={close}>
          <div className="stack" style={{ overflowWrap: "anywhere" }}>
            <div className="row">
              <Badge>{action.status}</Badge>
              <strong>{decision(active, action)}</strong>
            </div>
            <div>
              <h3>{active.title}</h3>
              <p className="small muted">
                {[
                  active.id,
                  active.origin,
                  active.meeting,
                  active.date,
                  active.minute,
                  active.audience,
                  active.risk + " risk",
                  active.priority,
                ].join(" · ")}
              </p>
            </div>
            <div>
              <p>{active.resolution}</p>
              <p>
                <strong>Expected outcome</strong> · {active.expectation}
              </p>
              {(active.indicator || active.linked) && (
                <p>
                  {[active.indicator, active.linked]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            <div>
              <h3>{ownerName(action.owner)}</h3>
              <p>
                Due {action.due} · Original deadline {action.originalDue}
              </p>
              <p>Means of verification · {action.means}</p>
              {action.contributors && (
                <p>Contributors · {action.contributors}</p>
              )}
              {action.dependency && <p>Dependency · {action.dependency}</p>}
            </div>
            {action.history.length > 0 && (
              <History title="Action history" events={action.history} />
            )}
            {x.actor === "chair" && active.status === "Awaiting closure" && (
              <div>
                <h3>Actions for closure</h3>
                {active.actions.map((a) => (
                  <p key={a.id}>
                    {a.title} · {a.status} ·{" "}
                    {a.history.filter((h) => h.evidence).at(-1)?.evidence}
                  </p>
                ))}
              </div>
            )}
            <Decision
              key={action.version}
              x={x}
              m={active}
              a={action}
              save={save}
            />
            {failedNotice}
            {active.history.length > 0 && (
              <History title="Resolution history" events={active.history} />
            )}
          </div>
        </Drawer>
      )}
    </div>
  );
}
function History({
  title,
  events,
}: {
  title: string;
  events: Matter["history"];
}) {
  return (
    <div>
      <h3>{title}</h3>
      {events
        .slice()
        .reverse()
        .map((e, i) => (
          <div className="record small" key={i}>
            <strong>{e.event}</strong> · {roster[e.by].name} · {e.date}
            <p>{e.note}</p>
            {e.evidence && <p>Evidence · {e.evidence}</p>}
            {e.revisedDue && (
              <p>
                {e.previousDue} → {e.revisedDue}
              </p>
            )}
          </div>
        ))}
    </div>
  );
}
type FormProps = {
  x: Screen;
  save: (command: Record<string, unknown>) => Promise<void>;
};
function Decision({
  x: { actor, busy, state },
  m,
  a,
  save,
}: FormProps & { m: Matter; a: BoardAction }) {
  const [note, setNote] = useState(""),
    [proof, setProof] = useState(""),
    [due, setDue] = useState(""),
    [owner, setOwner] = useState("");
  const editable = a.status === "Open" || a.status === "In progress";
  const comment = (label: string) => (
    <Field label={label}>
      <textarea
        maxLength={600}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
    </Field>
  );
  const disabled = busy || note.trim().length < 2;
  const step = (op: string, data = {}) =>
    save({ id: m.id, action: a.id, version: a.version, op, note, ...data });
  if (actor === a.owner && editable)
    return (
      <>
        {comment("Management comment")}
        <Field label="Evidence reference">
          <input
            maxLength={600}
            value={proof}
            onChange={(e) => setProof(e.target.value)}
          />
        </Field>
        <div className="row">
          <Button disabled={disabled} onClick={() => step("progress")}>
            Save progress
          </Button>
          <Button
            variant="primary"
            disabled={disabled || proof.trim().length < 2}
            onClick={() => step("submit", { evidence: proof })}
          >
            Submit proof
          </Button>
        </div>
      </>
    );
  if (actor === "reviewer" && a.status === "Pending verification")
    return (
      <>
        {comment("Review comment")}
        <div className="row">
          <Button
            disabled={disabled}
            onClick={() => step("verify", { accept: false })}
          >
            Return action
          </Button>
          <Button
            variant="primary"
            disabled={disabled}
            onClick={() => step("verify", { accept: true })}
          >
            Verify action
          </Button>
        </div>
      </>
    );
  if (actor !== "chair") return null;
  if (editable)
    return (
      <>
        {comment("Decision reason")}
        <Field label="Revised deadline">
          <input
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </Field>
        <Button
          disabled={disabled || due <= a.due || due <= state.date}
          onClick={() => step("defer", { due })}
        >
          Approve deferral
        </Button>
        <Field label="New owner">
          <select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Select an owner</option>
            {owners
              .filter((u) => u.id !== a.owner)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {ownerName(u.id)}
                </option>
              ))}
          </select>
        </Field>
        <Button
          disabled={disabled || !owner}
          onClick={() => step("reassign", { owner })}
        >
          Reassign action
        </Button>
      </>
    );
  if (a.status === "Closed")
    return (
      <>
        {m.status === "Awaiting closure" && (
          <>
            {comment("Closure decision")}
            <Button
              variant="primary"
              disabled={disabled}
              onClick={() => save({ op: "close", id: m.id, note })}
            >
              Close resolution
            </Button>
          </>
        )}
        <Reopen
          busy={busy}
          onReopen={(reason) => step("reopen", { note: reason })}
        />
      </>
    );
  return null;
}
function Reopen({
  busy,
  onReopen,
}: {
  busy: boolean;
  onReopen: (reason: string) => void;
}) {
  const [reason, set] = useState("");
  return (
    <details>
      <summary>Reopen verified work</summary>
      <div className="stack">
        <Field label="Reason to reopen">
          <textarea
            maxLength={600}
            value={reason}
            onChange={(e) => set(e.target.value)}
          />
        </Field>
        <Button
          disabled={busy || reason.trim().length < 2}
          onClick={() => onReopen(reason)}
        >
          Reopen action
        </Button>
      </div>
    </details>
  );
}
function NewMatter({ x, save }: FormProps) {
  const [count, set] = useState(1);
  const field = (name: string, label: string, optional = false) => (
    <Field label={label}>
      <input
        name={name}
        required={!optional}
        minLength={optional ? undefined : 2}
        maxLength={optional ? 160 : 120}
      />
    </Field>
  );
  const choice = (name: string, label: string, values: readonly string[]) => (
    <Field label={label}>
      <select name={name} required>
        <option value="">Choose…</option>
        {values.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </Field>
  );
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const values = (keys: string[], prefix = "") =>
          Object.fromEntries(keys.map((key) => [key, data.get(prefix + key)]));
        const actions = Array.from({ length: count }, (_, i) =>
          values(
            ["title", "owner", "due", "means", "contributors", "dependency"],
            i + "-",
          ),
        );
        void save({
          op: "create",
          ...values([
            "title",
            "origin",
            "meeting",
            "minute",
            "date",
            "audience",
            "resolution",
            "expectation",
            "risk",
            "priority",
            "linked",
            "indicator",
          ]),
          actions,
        });
      }}
    >
      {field("title", "Resolution title")}
      {choice("origin", "Originating body", origins)}
      {field("meeting", "Meeting")}
      {field("minute", "Minute or agenda reference")}
      <Field label="Meeting date">
        <input type="date" name="date" max={x.state.date} required />
      </Field>
      {choice("audience", "Visible to", audiences)}
      <Field label="Exact resolution">
        <textarea name="resolution" required minLength={2} maxLength={600} />
      </Field>
      <Field label="Expected outcome">
        <textarea name="expectation" required minLength={2} maxLength={600} />
      </Field>
      {choice("risk", "Risk", risks)}
      {choice("priority", "Priority", priorities)}
      {field("indicator", "Indicator code from the minutes (optional)", true)}
      {field("linked", "Related project or issue (optional)", true)}
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="stack record">
          <h3>Action {i + 1}</h3>
          {field(i + "-title", "Action title")}
          <Field label="Accountable owner">
            <select name={i + "-owner"} required>
              <option value="">Choose…</option>
              {owners.map((u) => (
                <option key={u.id} value={u.id}>
                  {ownerName(u.id)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Deadline">
            <input type="date" name={i + "-due"} required />
          </Field>
          {field(i + "-means", "Means of verification")}
          {field(i + "-contributors", "Contributors (optional)", true)}
          {field(i + "-dependency", "Dependency (optional)", true)}
        </div>
      ))}
      <div className="row">
        <Button disabled={count >= 8} onClick={() => set(count + 1)}>
          Add action
        </Button>
        {count > 1 && (
          <Button onClick={() => set(count - 1)}>Remove last action</Button>
        )}
      </div>
      <Button type="submit" variant="primary" disabled={x.busy}>
        Save resolution
      </Button>
    </form>
  );
}
