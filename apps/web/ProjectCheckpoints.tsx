import {validProgressFiles} from '../../packages/shared/evidence'
import { useState, type FormEvent } from "react";
import { Button, Field } from "../../packages/ui";
import {
  checkpointState,
  milestoneWeights,
  portfolioToday,
  type Project,
} from "../../modules/portfolio/workflow";
import type { Screen } from "./Workspace";

type Row = {
  key: string;
  id?: string;
  title: string;
  due: string;
  weight: string;
  slice: string;
};
const newRow = (): Row => ({
  key: crypto.randomUUID(),
  title: "",
  due: "",
  weight: "",
  slice: "",
});
export function useObjectives(project?: Project) {
  const [rows, setRows] = useState<Row[]>(() =>
    project?.milestones.length
      ? project.milestones.map((m, i) => ({
          key: m.id,
          id: m.id,
          title: m.title,
          due: m.due,
          weight: String(Number(milestoneWeights(project)[i].toFixed(2))),
          slice: String(m.budgetSlice ?? ""),
        }))
      : [newRow()],
  );
  const total =
    rows.reduce((sum, r) => sum + Math.round(Number(r.weight) * 100), 0) / 100;
  const objectives = rows.map((r) => ({
    id: r.id,
    title: r.title.trim(),
    due: r.due,
    weight: Number(r.weight),
    budgetSlice: r.slice === "" ? undefined : Number(r.slice),
  }));
  return { rows, setRows, total, objectives };
}
export function Objectives({
  plan,
  start,
  end,
}: {
  plan: ReturnType<typeof useObjectives>;
  start: string;
  end: string;
}) {
  const { rows, setRows, total } = plan;
  function update(key: string, patch: Partial<Row>) {
    setRows((prior) =>
      prior.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );
  }
  function balance() {
    const share = Math.floor(10000 / rows.length);
    setRows(
      rows.map((r, i) => ({
        ...r,
        weight: String((share + (i < 10000 % rows.length ? 1 : 0)) / 100),
      })),
    );
  }
  return (
    <section className="pf-objectives">
      <h3>Weighted deliverables &amp; checkpoints</h3>
      {rows.map((r, i) => (
        <fieldset key={r.key}>
          <legend>Objective {i + 1}</legend>
          <Field label="Deliverable title">
            <input
              required
              maxLength={150}
              value={r.title}
              readOnly={!!r.id}
              onChange={(e) => update(r.key, { title: e.target.value })}
            />
          </Field>
          <Field label="Checkpoint due">
            <input
              type="date"
              required
              min={start}
              max={end}
              value={r.due}
              readOnly={!!r.id}
              onChange={(e) => update(r.key, { due: e.target.value })}
            />
          </Field>
          <Field label="Weight (%)">
            <input
              required
              type="number"
              min=".01"
              max="100"
              step=".01"
              value={r.weight}
              onChange={(e) => update(r.key, { weight: e.target.value })}
            />
          </Field>
          <Field label="Budget slice (optional)">
            <input
              type="number"
              min="0"
              step=".01"
              value={r.slice}
              onChange={(e) => update(r.key, { slice: e.target.value })}
            />
          </Field>
          {!r.id && rows.length > 1 && (
            <Button
              type="button"
              onClick={() => setRows(rows.filter((v) => v.key !== r.key))}
            >
              Remove objective {i + 1}
            </Button>
          )}
        </fieldset>
      ))}
      <div className="pf-plan-tools">
        <Button
          type="button"
          disabled={rows.length >= 100}
          onClick={() => setRows([...rows, newRow()])}
        >
          Add objective
        </Button>
        <Button type="button" onClick={balance}>
          Auto-Balance 100%
        </Button>
        <strong aria-live="polite">Total Weight: {total}%</strong>
      </div>
    </section>
  );
}
export function ScopeForm({
  x,
  p,
  close,
}: {
  x: Screen;
  p: Project;
  close: () => void;
}) {
  const plan = useObjectives(p);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (
      await x.run(
        {
          type: "portfolio",
          op: "scopeChange",
          id: p.id,
          objectives: plan.objectives,
          budget: Number(f.get("budget")),
          note: f.get("note"),
        },
        "Project scope updated.",
      )
    )
      close();
  }
  return (
    <form className="pf-form" onSubmit={save}>
      <Field label={"Approved CapEx (" + p.currency + ")"}>
        <input
          type="number"
          required
          min={p.spend}
          step=".01"
          name="budget"
          defaultValue={p.budget}
        />
      </Field>
      <Objectives plan={plan} start={p.start} end={p.end} />
      <Field label="Reason for scope change">
        <textarea name="note" required rows={2} maxLength={1000} />
      </Field>
      {x.requestError && <p role="alert">{x.requestError}</p>}
      <Button
        type="submit"
        variant="primary"
        disabled={x.busy || plan.total !== 100}
      >
        Save scope change
      </Button>
    </form>
  );
}
export function Submission({
  x,
  project: p,
  close,
}: {
  x: Screen;
  project: Project;
  close: () => void;
}) {
  const [files, setFiles] = useState<File[]>([]),
    [error, setError] = useState(""),
    [delta, setDelta] = useState(""),
    [checked, setChecked] = useState<string[]>([]);
  const available = p.milestones.filter(
    (m) => m.owner === x.actor && m.status === "Assigned",
  );
  function pick(selection:FileList|null){
    const next=[...files,...Array.from(selection??[])];
    if(!validProgressFiles(next)){setError('Choose up to 12 JPG, PNG, PDF or DOCX files, 8 MB total.');return}
    setFiles(next);setError('');
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!files.length || !checked.length) return;
    if (
      await x.run(
        {
          type: "portfolio",
          op: "submitProgress",
          id: p.id,
          milestones: checked,
          expenditure: Number(delta),
          note: new FormData(e.currentTarget).get("note"),
          file:files[0], files,
        },
        "Evidence submitted for M&E verification.",
      )
    )
      close();
  }
  if (!available.length)
    return <p>You have no checkpoints awaiting submission on this project.</p>;
  if (x.offline)
    return <p>Sign in to the hosted workspace to upload evidence.</p>;
  return (
    <form className="pf-form" onSubmit={submit}>
      <fieldset className="pf-checklist">
        <legend>Milestones completed</legend>
        {available.map((m) => (
          <label key={m.id}>
            <input
              type="checkbox"
              checked={checked.includes(m.id)}
              onChange={(e) =>
                setChecked(
                  e.target.checked
                    ? [...checked, m.id]
                    : checked.filter((id) => id !== m.id),
                )
              }
            />
            <span>
              <b>{m.title}</b>
              <small>
                {Number(
                  milestoneWeights(p)[p.milestones.indexOf(m)].toFixed(2),
                )}
                % · Due {m.due}
              </small>
              {m.returned && (
                <small role="status">
                  Returned · {m.returnReason || "See the audit log."}
                </small>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <Field
        label={"Additional expenditure (" + p.currency + ")"}
        hint="Enter only new spend, including zero for a resubmission."
      >
        <input
          type="number"
          min="0"
          step=".01"
          value={delta}
          placeholder="0.00"
          onChange={(e) => setDelta(e.target.value)}
        />
      </Field>
      <p aria-live="polite">
        Remaining CapEx · {p.currency}{" "}
        {(p.budget - p.spend - Number(delta)).toLocaleString()}
      </p>
      <label
        className="pf-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files);
        }}
      >
        Evidence file (required)
        <small>
          Drop files here or browse · JPG, PNG, PDF or DOCX · 8 MB total
        </small>
        <input
          type="file" multiple
          accept=".jpg,.jpeg,.png,.pdf,.docx"
          onChange={(e) => {pick(e.target.files);e.target.value=""}}
        />
      </label>
      <div className="pf-file-chips">{files.map((f,i)=><span key={i}>{f.name} · {Math.ceil(f.size/1024)} KB <Button type="button" aria-label={'Remove '+f.name} onClick={()=>setFiles(files.filter((_,idx)=>i!==idx))}>×</Button></span>)}</div>
      <Field
        label="Implementation Notes"
        hint="Describe the work completed, the affected station and what the attached evidence demonstrates."
      >
        <textarea required rows={4} name="note" maxLength={1000} />
      </Field>
      {error && <p role="alert">{error}</p>}
      <Button
        type="submit"
        variant="primary"
        disabled={x.busy || !files.length || !checked.length}
      >
        Submit for verification
      </Button>
    </form>
  );
}

export function Calendar({ project: p }: { project: Project }) {
  const today = portfolioToday(),
    sorted = [...p.milestones].sort((a, b) => a.due.localeCompare(b.due));
  const [month, setMonth] = useState(() =>
    (
      sorted.find((m) => m.due >= today)?.due ||
      sorted.at(-1)?.due ||
      today
    ).slice(0, 7),
  );
  const [year, num] = month.split("-").map(Number),
    first = new Date(Date.UTC(year, num - 1, 1));
  const days = new Date(Date.UTC(year, num, 0)).getUTCDate();
  const shift = (n: number) =>
    setMonth(
      new Date(Date.UTC(year, num - 1 + n, 1)).toISOString().slice(0, 7),
    );
  return (
    <section>
      <div className="pf-plan-tools">
        <Button onClick={() => shift(-1)} aria-label="Previous month">
          ‹
        </Button>
        <h3 aria-live="polite">
          {first.toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </h3>
        <Button onClick={() => shift(1)} aria-label="Next month">
          ›
        </Button>
      </div>
      <div className="pf-month">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <b key={d}>{d}</b>
        ))}
        {Array.from({ length: (first.getUTCDay() + 6) % 7 }, (_, i) => (
          <span key={"pad" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = month + "-" + String(i + 1).padStart(2, "0");
          return (
            <div key={date}>
              <time dateTime={date}>{i + 1}</time>
              {sorted
                .filter((m) => m.due === date)
                .map((m) => (
                  <i
                    key={m.id}
                    data-state={checkpointState(m, today)}
                    title={m.title + " · " + checkpointState(m, today)}
                  />
                ))}
            </div>
          );
        })}
      </div>
      <ol className="pf-calendar">
        {sorted.map((m) => (
          <li key={m.id}>
            <time>{m.due}</time>
            <strong>{m.title}</strong>
            <span className="pf-state" data-state={checkpointState(m, today)}>
              {checkpointState(m, today)}
            </span>
          </li>
        ))}
      </ol>
      {!sorted.length && <p>No checkpoints scheduled.</p>}
    </section>
  );
}
