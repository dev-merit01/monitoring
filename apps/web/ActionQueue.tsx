"use client";
import {FloatingMenu} from './FloatingMenu'
import {canUseReturns} from '../../modules/returns/workflow'
import {openMatter} from "./module-links";
import { useEffect, useRef, useState } from "react";
import { FileCard } from "./Evidence";
import { Badge, Drawer, AuditEntry, DialogActions } from "../../packages/ui";
import {
  Bell,
  CalendarDays,
  FileCheck2,
  ClipboardList,
} from "../../packages/ui/icons";
import { identity } from "../../packages/shared";
import {
  decisions,
  decisionHistory,
  queueItems,
  type ActionItem,
  type Decision,
} from "../../packages/shared/action-queue";
import { validProgressFiles } from "../../packages/shared/evidence";
import { portfolioToday } from "../../modules/portfolio/workflow";
import { Choice } from "./PortfolioControls";
import type { Screen } from "./Workspace";
import "./action-queue.css";

const tabs = [
  "All Items",
  "Verification Sign-offs",
  "Requests & Reminders",
  "Pending Approval",
  "Overdue",
  "Returned to Me",
] as const;
const views = ["All Management & M&E", "Management", "M&E"];
const sorts = ["Priority", "Due date", "Newest", "Station"];
const rank = {
  Overdue: 0,
  "Pending Verification": 1,
  "Pending Approval": 2,
  Returned: 3,
  Upcoming: 4,
  Completed: 5,
};
function daysLeft(i: ActionItem, date: string) {
  return Math.round(
    (Date.parse(i.due) -
      Date.parse((i.record && !i.record.reporting || i.target?.page==="issues" || i.target?.page==="projects") ? portfolioToday() : date)) /
      86400000,
  );
}
function dueText(i: ActionItem, date: string) {
  const days = daysLeft(i, date);
  if (days < 0) return "Overdue · " + i.due;
  const due = days === 0 ? "Due Today" : "Due in " + days + " days";
  return i.status === "Upcoming" ? due : i.status + " · " + due;
}
function matches(i: ActionItem, tab: string, date: string) {
  if (tab === "All Items") return true;
  if (tab === "Verification Sign-offs") return i.category==="M&E Verification" || i.status==="Pending Verification";
  if (tab === "Requests & Reminders") return !!i.record?.reporting || i.target?.page==="returns" || i.category==="Assignment" || i.category==="Escalation" || i.id==="demo-spares";
  if (tab === "Overdue") return i.status !== "Completed" && daysLeft(i, date) < 0;
  if (tab === "Returned to Me") return i.status === "Returned";
  if (tab === "Awaiting Review")
    return ["Pending Approval", "Pending Verification"].includes(i.status);
  if (tab === "Due This Week")
    return (
      i.status === "Upcoming" &&
      daysLeft(i, date) >= 0 &&
      daysLeft(i, date) <= 7
    );
  return tab === "M&E Verification" ? i.category === tab : i.status === tab;
}
export default function ActionQueue(x: Screen & { search: string }) {
  const [tab, setTab] = useState("All Items"),
    [view, setView] = useState(views[0]),
    [station, setStation] = useState(""),
    [sort, setSort] = useState(sorts[0]);
  const [dialog, setDialog] = useState<{
    item: ActionItem;
    mode: "detail" | "decision";
  } | null>(null);
  const [decision, choose] = useState<Decision>("Verify"),
    [notes, note] = useState(""),
    [reference, ref] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [hidden, hide] = useState(""),
    [error, fail] = useState(""),
    [menu, more] = useState(false),
    [archive, showArchive] = useState(false);
  const [term, search] = useState("");
  const menuRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const id = setTimeout(() => search(x.search.trim().toLowerCase()), 180);
    return () => clearTimeout(id);
  }, [x.search]);
  const history = archive ? decisionHistory(x.state, x.actor) : [];
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) more(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);
  const all = queueItems(x.state, x.actor);
  const scope = all.filter(
    (i) =>
      i.id !== hidden &&
      i.owner === x.actor &&
      i.status !== "Completed" &&
      (view === views[0] ||
        (view === "M&E") === (i.category === "M&E Verification")),
  );
  const count = (filter: string) =>
    scope.filter((i) => matches(i, filter, x.state.date)).length;
  const filtered = scope.filter(
    (i) =>
      matches(i, tab, x.state.date) &&
      i.station.toLowerCase().includes(station.trim().toLowerCase()) &&
      [i.title, i.code, i.context, i.station, i.category, i.status]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  filtered.sort((a, b) =>
    sort === "Station"
      ? a.station.localeCompare(b.station)
      : sort === "Newest"
        ? b.created.localeCompare(a.created)
        : sort === "Due date"
          ? a.due.localeCompare(b.due)
          : Number(daysLeft(a, x.state.date) >= 0) -
              Number(daysLeft(b, x.state.date) >= 0) ||
            rank[a.status] - rank[b.status] ||
            a.due.localeCompare(b.due),
  );
  function open(item: ActionItem, mode: "decision" | "detail") {
    if (item.target) {
      const {page,id,action}=item.target
      if(page==='board') openMatter(id,x.go,action)
      else x.go(page,id)
      return
    }
    setFiles([]);
    setDialog({ item, mode });
    choose(decisions(item)[0]);
    note("");
    ref("");
    fail("");
  }
  function reset() {
    setTab(tabs[0]);
    setStation("");
    setView(views[0]);
    search("");
    window.dispatchEvent(new Event("queue-clear-search"));
  }
  async function save(item: ActionItem) {
    const record = item.record;
    const note =
      decision === "Resolve"
        ? notes.trim() + " · Evidence: " + reference.trim()
        : notes.trim() || "Approved in My Action Queue.";
    let command: unknown = {
      type: "queueDecision",
      id: item.id,
      decision,
      notes,
      reference,
    };
    if (record?.reporting) {
      command =
        decision === "Resolve"
          ? {
              type: "departmentUpdate",
              fromQueue: true,
              op: "followUp",
              id: record.id,
              note,
            }
          : {
              type: "departmentUpdate",
              fromQueue: true,
              op: "review",
              id: record.id,
              accept: decision === "Verify",
              note,
            };
    } else if (record) {
      if (decision === "Resubmit") {
        if (!validProgressFiles(files)) {
          fail("Attach JPG, PNG, PDF or DOCX evidence, up to 8 MB total.");
          return;
        }
        command = record.weighted
          ? {
              type: "portfolio",
              op: "submitProgress",
              id: record.id,
              milestones: [record.milestone],
              expenditure: 0,
              note,
              file: files[0],
              files,
            }
          : {
              type: "portfolio",
              op: "deliver",
              id: record.id,
              milestone: record.milestone,
              note,
              file: files[0],
            };
      } else {
        const op =
          decision === "Resolve"
            ? "resolve"
            : decision === "Approve"
              ? "approve"
              : decision === "Return"
                ? "revise"
                : "verify";
        command = {
          type: "portfolio",
          id: record.id,
          ...(record.milestone && { milestone: record.milestone }),
          op,
          note,
        };
      }
    }
    hide(item.id);
    fail("");
    try {
      if (await x.run(command, "Queue updated.")) setDialog(null);
      else
        fail("The decision was not saved. Your notes are available to retry.");
    } catch {
      fail("The decision was not saved. Please try again.");
    } finally {
      hide("");
    }
  }
  const kpis = [
    {
      title: "Overdue / Urgent",
      filter: "Overdue",
      help: "Requires immediate action",
      Icon: Bell,
    },
    {
      title: "Awaiting Review",
      filter: "Awaiting Review",
      help: "Verifications & approvals",
      Icon: FileCheck2,
    },
    {
      title: "Due This Week",
      filter: "Due This Week",
      help: "Upcoming deliverables",
      Icon: CalendarDays,
    },
  ];
  const current = dialog?.item;
  return (
    <section className="aq">
      <header className="aq-heading">
        <div>
          <h1>My Action Queue</h1>
          <p>
            Your unified inbox for assigned tasks, approvals, escalations, and
            M&E verifications
          </p>
        </div>
        <div className="aq-tools">
          <Choice
            label="Workspace view"
            value={view}
            options={views.map((v) => ({ value: v, label: "View: " + v }))}
            change={setView}
          />
          <details
            ref={menuRef}
            open={menu}
            onToggle={(e) => more(e.currentTarget.open)}
            onKeyDown={(e) => {
              if (e.key === "Escape") more(false);
            }}
          >
            <summary aria-label="Queue options">•••</summary>
            {menu && <FloatingMenu className="aq-menu" preferredWidth={192} alignEnd>
              <button
                onClick={() => {
                  showArchive(true);
                  more(false);
                }}
              >
                Decision history
              </button>
              <button onClick={() => x.go("my-work")}>All assigned work</button>
              <button
                onClick={() => {
                  reset();
                  more(false);
                }}
              >
                Reset filters
              </button>
            </FloatingMenu>}
          </details>
        </div>
      </header>
      <div className="aq-kpis">
        {kpis.map(({ title, filter, help, Icon }) => (
          <button
            key={title}
            aria-pressed={tab === filter}
            onClick={() => setTab(tab === filter ? tabs[0] : filter)}
          >
            <span>{title}</span>
            <Icon size={17} />
            <strong>{count(filter)}</strong>
            <small>{help}</small>
          </button>
        ))}
      </div>
      <div
        className="aq-tabs"
        role="group"
        aria-label="Filter actions"
        onKeyDown={(event) => {
          const buttons = Array.from(
            event.currentTarget.querySelectorAll("button"),
          );
          const index = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const next =
            event.key === "ArrowRight"
              ? index + 1
              : event.key === "ArrowLeft"
                ? index - 1
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? buttons.length - 1
                    : null;
          if (next !== null) {
            event.preventDefault();
            const button = buttons[(next + buttons.length) % buttons.length];
            button.focus();
            button.click();
          }
        }}
      >
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t} <b>{count(t)}</b>
          </button>
        ))}
      </div>
      {tab==='Requests & Reminders' && canUseReturns(x.actor) && <button onClick={()=>x.go('returns')}>Open returns &amp; verification</button>}
      <div className="aq-filters">
        <input
          aria-label="Filter by station"
          list="aq-stations"
          placeholder="Filter by Station..."
          value={station}
          onChange={(e) => setStation(e.target.value)}
        />
        <datalist id="aq-stations">
          {[...new Set(scope.map((i) => i.station))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </datalist>
        <Choice
          label="Sort actions"
          value={sort}
          change={setSort}
          options={sorts.map((s) => ({
            value: s,
            label: "Sort by " + s.toLowerCase(),
          }))}
        />
      </div>
      <div className="aq-list">
        {filtered.map((item) => {
          const inspection =
            item.category === "Proposal Approval"
              ? "View Details"
              : item.category === "Arising Matter"
                ? "View"
                : "Inspect";
          return (
            <article key={item.id}>
              <div>
                <span className="aq-meta">
                  {item.code} · {item.category}
                </span>
                <h2>{item.title}</h2>
                <p>
                  {item.context} · {item.station}
                  {item.files.length > 0 &&
                    " · " +
                      item.files.length +
                      " attachments" +
                      (item.id === "demo-compliance" ? " (GRV & Logs)" : "")}
                </p>
                <span
                  className={
                    "aq-status " +
                    (daysLeft(item, x.state.date) < 0
                      ? "late"
                      : item.status === "Upcoming"
                        ? "soon"
                        : "review")
                  }
                >
                  {dueText(item, x.state.date)}
                </span>
              </div>
              <div className="aq-actions">
                <button onClick={() => open(item, "detail")}>
                  {inspection}
                </button>
                <button
                  className="aq-primary"
                  onClick={()=>open(item,"decision")}
                >
                  {item.target?.label ?? decisions(item).join(" / ")}
                </button>
              </div>
            </article>
          );
        })}
        {!filtered.length && (
          <section className="aq-empty">
            <ClipboardList size={24} />
            <h2>No matching actions</h2>
            <p>Try another station or workspace view.</p>
            <button onClick={reset}>Reset filters</button>
          </section>
        )}
      </div>
      {archive && (
        <Drawer title="Decision history" onClose={() => showArchive(false)}>
          <ol className="hub-timeline">{history.map((e,i)=><AuditEntry key={i} actor={identity(e.actor).name} action={e.action} time={e.at}><strong>{e.title}</strong><p>{e.note} {e.reference}</p></AuditEntry>)}</ol>
          {!history.length && <p>No decisions recorded yet.</p>}
        </Drawer>
      )}
      {dialog && current && (
        <Drawer
          title={current.title}
          kicker={current.code + " · " + current.category} status={<Badge tone={current.status==='Overdue'?'danger':'info'}>{current.status}</Badge>}
          className={
            "aq-drawer " + (dialog.mode === "decision" ? "aq-dialog" : "")
          }
          onClose={() => {
            if (!hidden) setDialog(null);
          }}
        >
          {dialog.mode === "detail" ? (
            <>
              <dl className="aq-data">
                {Object.entries({
                  Status: current.status,
                  Station: current.station,
                  Owner: identity(current.owner).name,
                  Due: current.due,
                  Context: current.context,
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <h3>Attachments</h3>
              {current.files.length ? (
                <div>{current.files.map((f,i)=><FileCard key={i} name={f.name} href={f.digest?'/api/evidence/'+f.digest:undefined}/>)}</div>
              ) : (
                <p>No attachments.</p>
              )}
              <h3>Audit trail</h3>
              {current.history.length ? (
                <ol className="hub-timeline">{[...current.history].sort((a,b)=>a.at.localeCompare(b.at)).map((e,i)=><AuditEntry key={i} actor={identity(e.actor).name} action={e.action} time={e.at}><p>{e.note} {e.reference}</p></AuditEntry>)}</ol>
              ) : (
                <p>No decisions recorded yet.</p>
              )}
              {!current.record && !current.target && (
                <small>Reference scenario · demo workspace</small>
              )}
            </>
          ) : (
            <form
              className="aq-form" id="queue-decision"
              onSubmit={(e) => {
                e.preventDefault();
                void save(current);
              }}
            >
              <fieldset disabled={!!hidden}>
                <legend>Decision</legend>
                {decisions(current).map((d) => (
                  <label key={d}>
                    <input
                      type="radio"
                      name="decision"
                      checked={decision === d}
                      onChange={() => choose(d)}
                    />
                    {d}
                  </label>
                ))}
              </fieldset>
              <DialogActions><label className="hub-review-note">
                {decision === "Return"
                  ? "Return reason"
                  : decision === "Resolve"
                    ? "Resolution notes"
                    : decision === "Resubmit"
                      ? "Updated evidence notes"
                      : "Comment (optional)"}
                <textarea form="queue-decision"
                  rows={3}
                  maxLength={
                    current.record && !current.record.reporting
                      ? decision === "Resolve"
                        ? 475
                        : 1000
                      : 2000
                  }
                  required={["Return", "Resolve", "Resubmit"].includes(
                    decision,
                  )}
                  value={notes}
                  onChange={(e) => note(e.target.value)}
                />
              </label></DialogActions>
              {decision === "Resolve" && (
                <label>
                  Evidence / reference
                  <input
                    required
                    maxLength={500}
                    value={reference}
                    onChange={(e) => ref(e.target.value)}
                  />
                </label>
              )}
              {decision === "Resubmit" && current.record && (
                <label>
                  Updated evidence
                  <input
                    type="file"
                    required
                    multiple={current.record.weighted}
                    accept=".pdf,.docx,.jpg,.jpeg,.png"
                    onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                  />
                </label>
              )}
              {error && <p role="alert">{error}</p>}
              <DialogActions><button
                form="queue-decision" type="submit" className={decision==="Return"?"btn btn-secondary":"btn btn-primary"}
                disabled={
                  !!hidden ||
                  x.busy ||
                  (["Return", "Resolve", "Resubmit"].includes(decision) &&
                    !notes.trim()) ||
                  (decision === "Resolve" && !reference.trim())
                }
              >
                {hidden ? "Saving…" : "Confirm " + decision.toLowerCase()}
              </button></DialogActions>
            </form>
          )}
        </Drawer>
      )}
    </section>
  );
}
