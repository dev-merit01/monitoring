import {participates} from '../../modules/portfolio/workflow'
import {BoardProjectLinks} from './Portfolio'
import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns3,
  Gavel,
  List,
  Plus,
  RotateCw,
  Search,
  SlidersHorizontal,
  Clock3,
  UserRound,
  Flag,
} from "../../packages/ui/icons";
import {
  activePack,
  registerColumns,
  registerLabel,
  recordPack,
  type MatterPack,
} from "../../modules/matters/config";
import "./board.css";
import { minuteDrafts } from "../../modules/matters/minute-drafts";
import { EvidenceInput, EvidenceLink } from "./Evidence";
import MinutesInbox from "./MinutesInbox";
import {
  Badge,
  Button,
  Drawer,
  Empty,
  Field,
  PageTitle,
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
} from "../../modules/matters/board";
import { departmentHead } from "../../modules/returns/workflow";
import type { Screen } from "./Workspace";

const owners = Object.values(roster).filter((u) => isOwner(u.id));
const ownerName = (id: string) => roster[id].name + " · " + roster[id].dept;
const tabs = [
  { id: "Register", icon: List },
  { id: "Board", icon: Columns3 },
  { id: "Verified & completed", icon: Check },
  { id: "Decision queue", icon: Gavel },
  { id: "Carry forward", icon: RotateCw },
] as const;
type Tab = (typeof tabs)[number]["id"];
type Column = MatterPack["columns"][number] | "resolution";
type Filter = "My items" | "Overdue" | "High risk" | "Awaiting verification";
const shortDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "2-digit",
  month: "short",
  year: "numeric",
});
function dateLabel(date: string) {
  return date ? shortDate.format(new Date(date + "T00:00:00Z")) : "—";
}
function Progress({ action }: { action: BoardAction }) {
  const value = action.status === "Closed" || action.status === "Pending verification" ? 100 :
    action.progress ?? (action.status === "Open" ? 0 : undefined);
  return value === undefined ? <small>Progress not reported</small> :
    <span className="action-progress"><progress aria-label={action.title+" progress"} value={value} max={100}/>{value}%</span>;
}
function earliestDue(m: Matter) {
  return (
    m.actions
      .filter((a) => a.status !== "Closed")
      .map((a) => a.due)
      .sort()[0] ?? ""
  );
}
function columnValue(m: Matter, col: Column, pack: MatterPack) {
  switch (col) {
    case "resolution":
      return m.resolution;
    case "reference":
      return m.id;
    case "title":
      return m.title;
    case "status":
      return pack.statusLabels[m.status];
    case "owner":
      return [...new Set(m.actions.map((a) => roster[a.owner].name))].join(
        ", ",
      );
    case "due":
      return earliestDue(m);
    case "risk":
      return pack.riskLabels[m.risk];
    case "priority":
      return pack.priorityLabels[m.priority];
    case "source":
      return m.meeting;
  }
}
const verifiedCount = (m: Matter) =>
  m.actions.filter((a) => a.status === "Closed").length;
function Status({ m, pack }: { m: Matter; pack: MatterPack }) {
  return (
    <span
      className={
        "matter-status status-" +
        (m.status === "Closed"
          ? "closed"
          : m.status === "Awaiting closure"
            ? "decision"
            : "open")
      }
    >
      {pack.statusLabels[m.status]}
    </span>
  );
}
function matches(m: Matter, filter: Filter, actor: string, date: string) {
  switch (filter) {
    case "My items":
      return m.actions.some((a) => a.owner === actor && a.status !== "Closed");
    case "Overdue":
      return m.actions.some((a) => overdue(a, date));
    case "High risk":
      return m.risk === "High" && m.status !== "Closed";
    case "Awaiting verification":
      return m.actions.some((a) => a.status === "Pending verification");
  }
}

export default function Board(x: Screen) {
  const { matters, date } = x.state,
    pack = activePack(x.state);
  const columns = registerColumns(pack);
  const [query, search] = useState(""),
    [tab, setTab] = useState<Tab>("Register"),
    [filters, setFilters] = useState<Filter[]>([]);
  const [sort, setSort] = useState<{ column: Column; asc: boolean }>({
    column: "reference",
    asc: false,
  });
  const [choice, choose] = useState(""),
    [actionId, setAction] = useState(""),
    [failed, setFailed] = useState(false);
  const [initialSource, setInitialSource] = useState("");
  const [comfortable, spaceRows] = useState(false);
  useEffect(() => {
    function followLink() {
      const id = new URLSearchParams(window.location.hash.slice(1)).get(
        "matter",
      );
      if (id) {
        choose(matters.some((m) => m.id === id) ? id : "");
        const action = new URLSearchParams(window.location.hash.slice(1)).get("action");
        setAction(matters.find(m => m.id === id)?.actions.find(a => a.id === action)?.id ?? "");
        setFailed(false);
      }
    }
    followLink();
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, [matters]);
  function open(id: string) {
    const url = new URL(window.location.href);
    if (id && id !== "new" && id !== "upload")
      url.hash = "matter=" + encodeURIComponent(id);
    else if (new URLSearchParams(url.hash.slice(1)).has("matter"))
      url.hash = "";
    try {
      window.history.replaceState(window.history.state, "", url);
    } catch {
      /* File URLs can restrict same-document history. */
    }
    setInitialSource("");
    choose(id);
    setAction("");
    setFailed(false);
  }
  async function save(command: Record<string, unknown>, keepOpen = false) {
    const saved = await x.run(
      { type: "board", ...command },
      "Board record saved.",
    );
    if (saved) {
      if (!keepOpen) open("");
      else setFailed(false);
    } else setFailed(true);
    return saved;
  }
  const current = matters.find((m) => m.id === choice),
    action = current?.actions.find((a) => a.id === actionId);
  const historical = current ? recordPack(x.state, current) : pack;
  const matchFilter = query.trim().toLowerCase();
  const verifiedReturns = (x.state.reporting?.requests ?? []).filter(r =>
    r.status === "Verified" && [r.id,r.title,r.department].join(" ").toLowerCase().includes(matchFilter)
  );
  const visible = matters
    .filter((m) => {
      if (tab === "Verified & completed" && !verifiedCount(m)) return false;
      if (tab === "Decision queue" && m.status !== "Awaiting closure")
        return false;
      if (tab === "Carry forward" && m.status === "Closed") return false;
      if (!filters.every((f) => matches(m, f, x.actor, date))) return false;
      return (
        !matchFilter ||
        [
          m.title,
          m.resolution,
          m.expectation,
          m.origin,
          m.meeting,
          m.minute,
          m.id,
          ...m.actions.flatMap((a) => [
            a.title,
            ownerName(a.owner),
            ...a.history.map((h) => h.note),
          ]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(matchFilter)
      );
    })
    .sort(
      (a, b) =>
        (columnValue(a, sort.column, pack) ?? "").localeCompare(
          columnValue(b, sort.column, pack) ?? "",
          undefined,
          { numeric: true },
        ) * (sort.asc ? 1 : -1),
    );
  const error = failed && (
    <div role="alert" className="error">
      Could not save. Check the record details and retry.
    </div>
  );
  function cell(m: Matter, c: Column, action: BoardAction) {
    if (c === "title")
      return (
        <>
          {!m.matter && (
            <small className="legacy-title">Earlier record title</small>
          )}
          <button className="matter-link" onClick={() => open(m.id)}>
            {m.title}
          </button>
        </>
      );
    if (c === "owner")
      return (
        <>
          <strong>{ownerName(action.owner)}</strong>
          <div>{action.title}</div>
        </>
      );
    if (c === "status")
      return (
        <>
          <Status m={m} pack={pack} />
          <div>{pack.actionLabels[action.status]}</div><Progress action={action}/>
        </>
      );
    if (c === "due")
      return (
        <span className={overdue(action, date) ? "late-due" : ""}>
          {dateLabel(action.due)}
          {overdue(action, date) && " · overdue"}
        </span>
      );
    return columnValue(m, c, pack);
  }
  return (
    <section className="matter-module">
      <PageTitle
        title={pack.name}
        subtitle="Board and committee resolutions"
        actions={<>
          {participates(x.actor) && <Button onClick={()=>x.go('issues')}>View operational matters</Button>}
          {x.actor === "secretary" && (
            <>
              <Button onClick={() => open("upload")}>
                Upload meeting minutes
              </Button>
              <Button variant="primary" onClick={() => open("new")}>
                <Plus size={16} />
                {"Record " + pack.singular.toLowerCase()}
              </Button>
            </>
          )}</>
        }
      />
      <dl className="register-summary" aria-label="Actions in your workspace">
        {[
          ["Open actions", matters.flatMap(m => m.actions).filter(a => a.status !== "Closed").length],
          ["Overdue actions", matters.flatMap(m => m.actions).filter(a => overdue(a,date)).length],
          ["Awaiting verification", matters.flatMap(m => m.actions).filter(a => a.status === "Pending verification").length],
          ["Verified actions", matters.reduce((sum,m) => sum + verifiedCount(m),0)],
        ].map(([name,total]) => <div key={name}><dt>{name}</dt><dd>{total}</dd></div>)}
      </dl>
      <div className="matter-views" role="group" aria-label="Register view">
        {tabs.map(({ id, icon: Icon }) => (
          <button key={id} aria-pressed={tab === id} onClick={() => {setTab(id); setFilters([])}}>
            <Icon size={15} aria-hidden />
            {id}
          </button>
        ))}
      </div>
      <div className="matter-tools">
        <label className="matter-search">
          <Search size={16} aria-hidden />
          <input
            type="search"
            aria-label={"Search " + pack.plural.toLowerCase()}
            placeholder={"Search " + pack.plural.toLowerCase() + "…"}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {tab !== "Verified & completed" && <div className="matter-filters" role="group" aria-label="Quick filters">
          {(
            [
              "My items",
              "Overdue",
              "High risk",
              "Awaiting verification",
            ] as const
          ).map((f, i) => {
            const selected = filters.includes(f),
              Icon = [UserRound, Clock3, Flag, Check][i];
            return (
              <button
                key={f}
                aria-pressed={selected}
                onClick={() =>
                  setFilters(
                    selected ? filters.filter((v) => v !== f) : [...filters, f],
                  )
                }
              >
                <Icon size={13} aria-hidden />
                {f === "High risk"
                  ? pack.riskLabels.High +
                    " " +
                    pack.columnLabels.risk.toLowerCase()
                  : f}
              </button>
            );
          })}
        </div>}
        {tab !== "Board" && (
          <button
            className="matter-density"
            aria-pressed={comfortable}
            title="Toggle comfortable rows"
            onClick={() => spaceRows(!comfortable)}
          >
            <SlidersHorizontal size={14} aria-hidden />
            Comfortable rows
          </button>
        )}
      </div>
      {tab === "Verified & completed" && verifiedReturns.length > 0 && (
        <section className="completed-returns"><h2>Verified departmental returns</h2>
          <div className="table-wrap matter-table"><table><thead><tr><th>Return</th><th>Owner</th><th>Verified by</th><th>Verified on</th></tr></thead>
          <tbody>{verifiedReturns.map(r => {
            const review = r.attempts.at(-1)?.review;
            return <tr key={r.id}><td>{r.title}</td><td>{ownerName(r.owner ?? departmentHead(r.department).id)}</td><td>{review && roster[review.by].name}</td><td>{dateLabel(review?.date ?? "")}</td></tr>
          })}</tbody></table></div></section>
      )}
      {visible.length === 0 && tab === "Verified & completed" && verifiedReturns.length ? null : visible.length === 0 ? (
        <Empty
          title="No matching records"
          detail={
            tab === "Decision queue"
              ? "Resolutions appear here once all their actions have been independently verified."
              : "Try a different view or search term."
          }
        >
          {(query || filters.length > 0) && (
            <Button
              onClick={() => {
                search("");
                setFilters([]);
              }}
            >
              Clear filters
            </Button>
          )}
        </Empty>
      ) : tab === "Verified & completed" ? (
        <div className="table-wrap matter-table"><table><thead><tr>
          {["Verified action","Matter","Owner","Submitted","Verified by","Verified on"].map(h=><th key={h}>{h}</th>)}
        </tr></thead><tbody>{visible.flatMap(m=>m.actions.filter(a=>a.status==="Closed").map(a=>{
          const verified=a.history.slice().reverse().find(h=>h.event==="Verified"), submitted=a.history.slice().reverse().find(h=>h.event==="Proof submitted");
          return <tr key={a.id}><td><button className="matter-link" onClick={()=>{open(m.id);setAction(a.id)}}>{a.title}</button></td>
          <td>{m.matter || m.title}</td><td>{ownerName(a.owner)}</td><td>{dateLabel(submitted?.date || "")}</td>
          <td>{verified ? roster[verified.by].name : "Unrecorded"}</td><td>{dateLabel(verified?.date || "")}</td></tr>
        }))}</tbody></table></div>
      ) : tab === "Board" ? (
        <div className="matter-columns">
          {(Object.keys(pack.statusLabels) as Matter["status"][]).map(
            (status) => {
              const group = visible.filter((m) => m.status === status);
              return (
                <section key={status}>
                  <h2>
                    {pack.statusLabels[status]} <span>{group.length}</span>
                  </h2>
                  {group.length ? (
                    group.map((m) => (
                      <button
                        key={m.id}
                        className="matter-ticket"
                        onClick={() => open(m.id)}
                      >
                        <small>
                          {m.id} · {pack.riskLabels[m.risk]} risk
                        </small>
                        <b>{m.title}</b>
                        <span>{columnValue(m, "owner", pack)}</span>
                        <span>
                          {verifiedCount(m)}/{m.actions.length} visible actions
                          verified
                        </span>
                      </button>
                    ))
                  ) : (
                    <p>No records</p>
                  )}
                </section>
              );
            },
          )}
        </div>
      ) : (
        <div
          className={
            "table-wrap matter-table" + (comfortable ? " comfortable" : "")
          }
          tabIndex={0}
          role="region"
          aria-label="Resolutions register"
        >
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th
                    key={c}
                    scope="col"
                    aria-sort={
                      sort.column === c
                        ? sort.asc
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <button
                      onClick={() =>
                        setSort({
                          column: c,
                          asc: sort.column === c ? !sort.asc : true,
                        })
                      }
                    >
                      {registerLabel(pack, c)}
                      {sort.column === c &&
                        (sort.asc ? (
                          <ArrowUp size={12} aria-hidden />
                        ) : (
                          <ArrowDown size={12} aria-hidden />
                        ))}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.flatMap((m) =>
                m.actions.map((action, index) => (
                  <tr key={action.id} onClick={() => open(m.id)}>
                    {columns.map((c) => {
                      const perAction =
                        c === "owner" || c === "due" || c === "status";
                      if (!perAction && index > 0) return null;
                      return (
                        <td
                          key={c}
                          rowSpan={perAction ? 1 : m.actions.length}
                          className={"matter-col-" + c}
                        >
                          {cell(m, c, action)}
                        </td>
                      );
                    })}
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      )}
      <footer className="matter-footer" role="status">
        {visible.length} of {matters.length} {pack.plural.toLowerCase()} ·{" "}
        {dateLabel(date)}
      </footer>
      {choice === "upload" && x.actor === "secretary" && (
        <Drawer title="Upload meeting minutes" onClose={() => open("")}>
          <MinutesInbox
            {...x}
            onRecord={(index) => {
              open("new");
              setInitialSource(String(index));
            }}
          />
        </Drawer>
      )}
      {choice === "new" && (
        <Drawer
          title={"Record " + pack.singular.toLowerCase()}
          onClose={() => open("")}
        >
          <NewMatter save={save} x={x} initialSource={initialSource} />
          {error}
        </Drawer>
      )}
      {current && (
        <Drawer title={current.title} onClose={() => open("")}>
          <BoardProjectLinks x={x} id={current.id}/>
          <div className="matter-detail">
            <div className="matter-ref">
              {current.id} <Status m={current} pack={historical} />
            </div>
            <h3>Resolution</h3>
            <p>{current.resolution}</p>
            <dl>
              <dt>From</dt>
              <dd>
                {current.origin} · {current.meeting}
              </dd>
              <dt>Meeting</dt>
              <dd>
                {dateLabel(current.date)} · {current.minute}
                {current.minutesVersion &&
                  " · Minutes v" + current.minutesVersion}
              </dd>
              <dt>Visibility</dt>
              <dd>{current.audience}</dd>
              <dt>{historical.columnLabels.risk}</dt>
              <dd>{historical.riskLabels[current.risk]}</dd>
              <dt>{historical.columnLabels.priority}</dt>
              <dd>{historical.priorityLabels[current.priority]}</dd>
              {historical.customFields.map((f) => (
                <div className="matter-dl-pair" key={f.id}>
                  <dt>{f.label}</dt>
                  <dd>{current.customValues?.[f.id] ?? "—"}</dd>
                </div>
              ))}
            </dl>
            <h3>Board expectation</h3>
            <p>{current.expectation}</p>
            <div className="matter-closure">
              <b>
                {current.status === "Closed"
                  ? "Closure recorded"
                  : current.status === "Awaiting closure"
                    ? (current.closureApproval?"Secretariat minute required":"Chair decision required")
                    : "What blocks closure"}
              </b>
              <p>
                {current.status === "Open"
                  ? verifiedCount(current) < current.actions.length
                    ? `${current.actions.length - verifiedCount(current)} of ${current.actions.length} visible actions require verified evidence.`
                    : "Other actions or decisions are outstanding."
                  : current.status === "Awaiting closure"
                    ? (current.closureApproval?"Chair approval recorded. The Secretariat can now enter the closing meeting reference.":"All required actions are verified. Record the Chair’s decision to close.")
                    : (current.closureMinute?"Recorded against "+current.closureMinute:"The Chair recorded the decision.")}
              </p>
            </div>
            {current.status==='Awaiting closure' && !current.closureApproval && x.actor==='chair' && <form className="pf-form" onSubmit={event=>{
              event.preventDefault()
              const note=new FormData(event.currentTarget).get('note')
              void save({op:'close',id:current.id,note})
            }}>
              <Field label="Closure decision"><textarea name="note" required minLength={2} maxLength={600}/></Field>
              <Button type="submit" variant="primary" disabled={x.busy}>Approve closure</Button>
            </form>}
            {current.closureApproval && x.actor==='secretary' && <form className="pf-form" onSubmit={e=>{
              e.preventDefault();const data=new FormData(e.currentTarget)
              void save({op:'recordClosure',id:current.id,reference:data.get('reference'),note:data.get('note')})
            }}>
              <Field label="Closing meeting and minute reference"><input name="reference" required/></Field>
              <Field label="Minuted closure decision"><textarea name="note" required/></Field>
              <Button type="submit" disabled={x.busy}>Record formal closure</Button>
            </form>}
            <h3>Actions and evidence</h3>
            {current.actions.map((a) => (
              <div className="matter-action" key={a.id}>
                <button
                  className="matter-link"
                  aria-expanded={actionId === a.id}
                  onClick={() => setAction(actionId === a.id ? "" : a.id)}
                >
                  {a.title}
                </button>
                <span className="matter-action-state">
                  {historical.actionLabels[a.status]}
                </span>
                <p>
                  {ownerName(a.owner)} · Due {dateLabel(a.due)}
                </p>
                <Progress action={a}/>
                <p>
                  <b>Means of verification</b> · {a.means}
                </p>
                {action?.id === a.id && (
                  <div className="matter-action-form">
                    {a.originalDue !== a.due && (
                      <p>Original deadline · {dateLabel(a.originalDue)}</p>
                    )}
                    {a.contributors && <p>Contributors · {a.contributors}</p>}
                    {a.dependency && <p>Dependency · {a.dependency}</p>}
                    <Decision
                      key={a.id + a.version}
                      x={x}
                      m={current}
                      a={a}
                      save={save}
                    />
                    {a.history.length > 0 && (
                      <History title="Action history" events={a.history} />
                    )}
                  </div>
                )}
              </div>
            ))}
            {current.indicator || current.linked ? (
              <p className="muted small">
                Linked records ·{" "}
                {[current.indicator, current.linked]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
            {(current.history.length > 0 || current.actions.some(a=>a.history.length)) && (
              <details>
                <summary>Activity timeline</summary>
                <History title="Recorded actions and decisions" events={[...current.history,...current.actions.flatMap(a=>a.history.map(h=>({...h,event:a.title+" · "+h.event})))].sort((a,b)=>(a.at ?? a.date).localeCompare(b.at ?? b.date))} />
              </details>
            )}
            {error}
          </div>
        </Drawer>
      )}
    </section>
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
          <div className="record small activity-event" key={i}>
            <strong>{e.event}</strong> · {roster[e.by].name} · {e.at ? new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Harare",dateStyle:"medium",timeStyle:"short"}).format(new Date(e.at))+" CAT" : dateLabel(e.date)}
            <p>{e.note}</p>
            {e.progress !== undefined && <small>{e.progress}% reported</small>}{e.evidence && <p>Evidence · {e.evidence}</p>}<EvidenceLink file={e.file}/>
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
  save: (
    command: Record<string, unknown>,
    keepOpen?: boolean,
  ) => Promise<boolean>;
};
function Decision({
  x: { actor, busy, state, offline },
  m,
  a,
  save,
}: FormProps & { m: Matter; a: BoardAction }) {
  const [note, setNote] = useState(""),
    [proof, setProof] = useState(""),
    [due, setDue] = useState(""),
    [owner, setOwner] = useState("");
  const [percentage, setPercentage] = useState(String(a.progress ?? 0));
  const [file,setFile] = useState<File>();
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
        <Field label="Progress (%)" hint="Record 0–99% while work is underway. Submitting proof marks the action 100% pending verification.">
          <input type="number" min={0} max={99} step={1} value={percentage} onChange={e=>setPercentage(e.target.value)}/>
        </Field>
        {!offline && <EvidenceInput onChange={setFile}/>}
        <Field label="Evidence reference">
          <input
            maxLength={600}
            value={proof}
            onChange={(e) => setProof(e.target.value)}
          />
        </Field>
        <div className="row">
          <Button disabled={disabled || !/^\d{1,2}$/.test(percentage)} onClick={() => step("progress",{progress:Number(percentage)})}>
            Save progress
          </Button>
          <Button
            variant="primary"
            disabled={disabled || (!file && proof.trim().length < 2)}
            onClick={() => step("submit", { evidence: proof.trim() || file?.name, ...(file && {file}) })}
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
function NewMatter({
  x,
  save,
  initialSource,
}: FormProps & { initialSource: string }) {
  const [count, set] = useState(1);
  const [sourceIndex, setSourceIndex] = useState(initialSource);
  const minutes = x.state.minutes ?? [];
  const source = sourceIndex === "" ? undefined : minutes[Number(sourceIndex)];
  const drafts = source ? minuteDrafts(source.text) : [];
  const [draftIndex, setDraftIndex] = useState("");
  const draft = draftIndex === "" ? undefined : drafts[Number(draftIndex)];
  const [captureNext, setCaptureNext] = useState(false);
  const pack = activePack(x.state);
  function clearDraft(form: HTMLFormElement) {
    const values = new FormData(form);
    if (
      [
        "matter",
        "resolution",
        "risk",
        "priority",
        "0-title",
        "0-owner",
        "0-due",
      ].some((key) => values.get(key)) &&
      !window.confirm(
        "Start a different matter? Unsaved wording and assignments will be cleared.",
      )
    )
      return false;
    form.reset();
    set(1);
    setDraftIndex("");
    return true;
  }
  const field = (name: string, label: string, optional = false) => (
    <Field label={label}>
      <input
        name={name}
        defaultValue={name === "meeting" ? source?.meeting : undefined}
        required={!optional}
        minLength={optional ? undefined : 2}
        maxLength={optional ? 160 : 120}
      />
    </Field>
  );
  const choice = (
    name: string,
    label: string,
    values: readonly string[],
    labels?: Record<string, string>,
  ) => (
    <Field label={label}>
      <select
        name={name}
        defaultValue={name === "audience" ? source?.audience : undefined}
        required
      >
        <option value="">Choose…</option>
        {values.map((value) => (
          <option key={value} value={value}>
            {labels?.[value] ?? value}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        const values = (keys: string[], prefix = "") =>
          Object.fromEntries(keys.map((key) => [key, data.get(prefix + key)]));
        const actions = Array.from({ length: count }, (_, i) =>
          values(
            ["title", "owner", "due", "means", "contributors", "dependency"],
            i + "-",
          ),
        );
        const saved = await save(
          {
            op: "create",
            ...(source && { minutesVersion: source.version }),
            ...values([
              "matter",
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
            ]),
            actions,
            customValues: Object.fromEntries(
              pack.customFields.flatMap((f) => {
                const raw = String(data.get("custom-" + f.id) ?? "").trim();
                return raw
                  ? [[f.id, f.kind === "number" ? Number(raw) : raw]]
                  : [];
              }),
            ),
          },
          captureNext,
        );
        if (saved && captureNext) {
          form.reset();
          setDraftIndex("");
          set(1);
          for (const key of ["origin", "meeting", "date", "audience"]) {
            const field = form.elements.namedItem(key);
            if (
              field instanceof HTMLInputElement ||
              field instanceof HTMLSelectElement
            )
              field.value = String(data.get(key) ?? "");
          }
          const field = form.elements.namedItem("matter");
          if (field instanceof HTMLTextAreaElement) field.focus();
        }
      }}
    >
      {minutes.length > 0 && (
        <Field label="Source meeting minutes">
          <select
            value={sourceIndex}
            onChange={(e) => {
              const index = e.target.value;
              if (!clearDraft(e.currentTarget.form!)) return;
              setSourceIndex(index);
              if (!index) return;
              const source = minutes[Number(index)];
              const form = e.currentTarget.form!;
              for (const key of ["meeting", "date", "audience"] as const) {
                const input = form.elements.namedItem(key) as
                  HTMLInputElement | HTMLSelectElement;
                input.value = source[key];
              }
            }}
          >
            <option value="">Enter meeting details manually</option>
            {minutes
              .map((m, i) => (
                <option key={i} value={i}>
                  {m.date} · {m.meeting} · {m.audience} · v{m.version}
                </option>
              ))
              .reverse()}
          </select>
        </Field>
      )}
      {source && (
        <details>
          <summary>Read source minutes</summary>
          {source.text && (
            <p style={{ whiteSpace: "pre-wrap" }}>{source.text}</p>
          )}
          {source.attachment && (
            <a href={"/api/minutes-file/" + source.attachment.digest} download>
              Download original {source.attachment.name}
            </a>
          )}
          {source.document && (
            <a href={source.document} target="_blank" rel="noopener noreferrer">
              Open original minutes
            </a>
          )}
        </details>
      )}
      {source &&
        (drafts.length > 0 ? (
          <Field
            label="Review a suggested matter and resolution"
            hint="Choose a draft to fill the fields below. Check the wording against the minutes before assigning actions."
          >
            <select
              value={draftIndex}
              onChange={(e) => {
                const index = e.target.value;
                const form = e.currentTarget.form!;
                if (!clearDraft(form)) return;
                for (const key of ["meeting", "date", "audience"] as const)
                  (
                    form.elements.namedItem(key) as
                      HTMLInputElement | HTMLSelectElement
                  ).value = source[key];
                setDraftIndex(index);
                if (index === "") return;
                const draft = drafts[Number(index)];
                for (const [name, value] of Object.entries({
                  matter: draft.matter,
                  resolution: draft.resolution,
                  minute: draft.reference,
                })) {
                  const input = form.elements.namedItem(name) as
                    HTMLInputElement | HTMLTextAreaElement;
                  input.value = value;
                }
              }}
            >
              <option value="">Enter manually or choose a draft</option>
              {drafts.map((d, i) => (
                <option key={i} value={i}>
                  {i + 1}. {(d.matter || d.resolution).slice(0, 100)}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <p>
            No clear resolution was identified. Read the source minutes and
            enter the matter and decision below.
          </p>
        ))}
      {draft?.instructions && (
        <p style={{ whiteSpace: "pre-wrap" }}>
          <strong>Assignments and levels mentioned in the minutes</strong>
          <br />
          {draft.instructions}
        </p>
      )}
      <Field
        label="Matter at hand"
        hint="Describe the issue raised at the meeting."
      >
        <textarea name="matter" required minLength={2} maxLength={600} />
      </Field>
      {choice("origin", "Originating body", origins)}
      {field("meeting", "Meeting")}
      {field("minute", "Minute or agenda reference")}
      <Field label="Meeting date">
        <input
          type="date"
          name="date"
          defaultValue={source?.date}
          max={x.state.date}
          required
        />
      </Field>
      {choice("audience", "Visible to", audiences)}
      <Field
        label="Resolution"
        hint="Enter the decision agreed by the Board or committee."
      >
        <textarea name="resolution" required minLength={2} maxLength={600} />
      </Field>
      <Field label="Expected outcome">
        <textarea name="expectation" required minLength={2} maxLength={600} />
      </Field>
      <p>
        Record the levels agreed by the Board or committee. If the minutes are
        silent, confirm them with the Chair before recording the matter.
      </p>
      {choice("risk", pack.columnLabels.risk, risks, pack.riskLabels)}
      {choice(
        "priority",
        pack.columnLabels.priority,
        priorities,
        pack.priorityLabels,
      )}
      <details>
        <summary>Related records (optional)</summary>
        <div className="matter-action-form">
          {field("linked", "Related record reference (optional)", true)}
        </div>
      </details>
      {pack.customFields.map((f) => (
        <Field key={f.id} label={f.label}>
          {f.kind === "choice" ? (
            <select name={"custom-" + f.id} required={f.required}>
              <option value="">Choose…</option>
              {f.options.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ) : (
            <input
              name={"custom-" + f.id}
              type={f.kind === "number" ? "number" : "text"}
              step={f.kind === "number" ? "any" : undefined}
              required={f.required}
            />
          )}
        </Field>
      ))}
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
          <details>
            <summary>Contributors and dependencies (optional)</summary>
            <div className="matter-action-form">
              {field(i + "-contributors", "Contributors (optional)", true)}
              {field(i + "-dependency", "Dependency (optional)", true)}
            </div>
          </details>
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
      <label className="matter-check">
        <input
          type="checkbox"
          checked={captureNext}
          onChange={(e) => setCaptureNext(e.target.checked)}
        />
        Continue capturing this meeting
      </label>
      <Button type="submit" variant="primary" disabled={x.busy}>
        {"Save " + pack.singular.toLowerCase()}
      </Button>
    </form>
  );
}
