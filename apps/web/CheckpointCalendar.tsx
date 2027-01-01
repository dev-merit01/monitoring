"use client";
import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, Drawer } from "../../packages/ui";
import { identity, roster } from "../../packages/shared";
import {
  milestoneWeights,
  portfolioToday,
  type Project,
} from "../../modules/portfolio/workflow";
import { Choice } from "./PortfolioControls";
import { Submission } from "./ProjectCheckpoints";
import { EvidenceLink } from "./Evidence";
import type { Screen } from "./Workspace";
import "./checkpoint-calendar.css";

type Milestone = Project["milestones"][number];
type Entry = { p: Project; m: Milestone };
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const person = (id: string) => roster[id]?.name ?? id;
const dateLabel = (s: string, format: Intl.DateTimeFormatOptions) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
    ...format,
    timeZone: "UTC",
  });
function status(m: Milestone, today: string) {
  if (m.status === "Verified") return "Verified";
  if (m.due < today) return "Overdue";
  return m.status === "Submitted" ? "Pending review" : "Assigned";
}
function evidence({ p, m }: Entry) {
  const events = p.history.filter(
    (h) => h.milestones?.includes(m.id) || h.note.startsWith(m.id + " · "),
  );
  const submission = events
    .filter((h) => ["deliver", "Progress submitted"].includes(h.action))
    .at(-1);
  const review = events.filter((h) => h.action === "verify").at(-1);
  const verification =
    m.status === "Verified"
      ? review
        ? "Verified by " +
          person(review.by) +
          " · " +
          (review.timestamp ?? review.date)
        : "Verified · " + (m.verifiedOn ?? "verifier not recorded")
      : m.status === "Submitted"
        ? "Awaiting M&E review"
        : m.returned
          ? "Returned · " + (m.returnReason ?? "See audit log")
          : "Not yet submitted";
  return { submission, verification, latest: events.at(-1) };
}
function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="zc-facts">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Badge({
  entry,
  today,
  children,
}: {
  entry: Entry;
  today: string;
  children?: ReactNode;
}) {
  const value = status(entry.m, today);
  return (
    <span className="zc-pill" data-status={value}>
      <b aria-hidden>
        {value === "Verified" ? "✓" : value === "Overdue" ? "!" : "●"}
      </b>
      <span>{children ?? value}</span>
    </span>
  );
}
type Floating =
  { anchor: HTMLElement; entry: Entry } | { anchor: HTMLElement; date: string };
function Bubble({
  value,
  close,
  children,
}: {
  value: Floating;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(close);
  callback.current = close;
  useLayoutEffect(() => {
    const node = ref.current!;
    node.showPopover();
    const place = () => {
      const r = value.anchor.getBoundingClientRect(),
        b = node.getBoundingClientRect();
      node.style.left =
        Math.max(6, Math.min(innerWidth - b.width - 6, r.left)) + "px";
      node.style.top =
        Math.max(
          6,
          Math.min(
            innerHeight - b.height - 6,
            r.bottom + b.height + 6 < innerHeight
              ? r.bottom + 4
              : r.top - b.height - 4,
          ),
        ) + "px";
    };
    place();
    if ("date" in value)
      node.querySelector("button")?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      if (
        !node.contains(e.target as Node) &&
        !value.anchor.contains(e.target as Node)
      )
        callback.current();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if ("date" in value) value.anchor.focus();
        callback.current();
      }
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", esc, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      node.hidePopover();
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", esc, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [value]);
  return (
    <div
      ref={ref}
      role={"entry" in value ? "tooltip" : "dialog"}
      aria-label={
        "entry" in value ? undefined : "Checkpoints for " + value.date
      }
      popover="manual"
      className="zc-bubble"
    >
      {children}
    </div>
  );
}
export default function Calendar({
  x,
  project,
}: {
  x: Screen;
  project?: Project;
}) {
  const today = portfolioToday(),
    projects = x.state.portfolio?.projects;
  const scoped = useMemo(() => x.returnId === 'dashboard' && !project
    ? new Set(x.state.landing?.checkpoints.map(c => c.record)) : undefined,
    [x.returnId, x.state.landing, project]);
  const entries = useMemo(
    () =>
      (project ? [project] : (projects ?? []))
        .flatMap((p) => p.milestones.filter(m => !scoped || scoped.has(p.id+'/'+m.id)).map((m) => ({ m, p })))
        .sort(
          (a, b) =>
            a.m.due.localeCompare(b.m.due) || a.p.id.localeCompare(b.p.id),
        ),
    [projects, project, scoped],
  );
  const [month, setMonth] = useState(() =>
    (
      entries.find((e) => e.m.due >= today)?.m.due ??
      entries.at(-1)?.m.due ??
      today
    ).slice(0, 7),
  );
  const [view, setView] = useState("Month Grid"),
    [query, search] = useState(""),
    [pid, setProject] = useState(""),
    [filter, setFilter] = useState("All Statuses");
  const [float, pop] = useState<Floating | null>(null),
    [pick, select] = useState<{ id: string; mid: string } | null>(null),
    [editing, edit] = useState(false);
  const [year, num] = month.split("-").map(Number),
    first = new Date(Date.UTC(year, num - 1, 1)),
    offset = (first.getUTCDay() + 6) % 7,
    n = new Date(Date.UTC(year, num, 0)).getUTCDate();
  const found = entries.filter(
    ({ p, m }) =>
      (!pid || p.id === pid) &&
      (filter === "All Statuses" || status(m, today) === filter) &&
      [p.title, p.id, m.title, m.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const monthly = found.filter((e) => e.m.due.startsWith(month + "-"));
  const grouped = new Map<string, Entry[]>();
  for (const e of monthly) {
    const group = grouped.get(e.m.due) ?? [];
    group.push(e);
    grouped.set(e.m.due, group);
  }
  const selected = entries.find(
    (e) => e.p.id === pick?.id && e.m.id === pick.mid,
  );
  const id = useId();
  useEffect(() => {
    pop(null);
  }, [month, query, pid, filter, view]);
  const inspect = (e: Entry) => {
    pop(null);
    edit(false);
    select({ id: e.p.id, mid: e.m.id });
  };
  const close = () => {
    edit(false);
    select(null);
  };
  const adjust = (delta: number) =>
    setMonth(
      new Date(Date.UTC(year, num - 1 + delta, 1)).toISOString().slice(0, 7),
    );
  const WeekSection = project ? Fragment : "div";
  const nav = (
    <div className="zc-nav">
      <button aria-label="Previous month" onClick={() => adjust(-1)}>
        ‹
      </button>
      <strong aria-live="polite">
        {dateLabel(month + "-01", { month: "long", year: "numeric" })}
      </strong>
      <button aria-label="Next month" onClick={() => adjust(1)}>
        ›
      </button>
      <button onClick={() => setMonth(today.slice(0, 7))}>Today</button>
    </div>
  );
  function pill(e: Entry, inMenu = false) {
    const label = (project ? "" : e.p.id + " ") + e.m.title;
    return (
      <button
        key={e.p.id + "/" + e.m.id}
        className="zc-item"
        aria-label={label + ", " + status(e.m, today)}
        aria-haspopup="dialog"
        onPointerEnter={(ev) => {
          if (!inMenu && ev.pointerType === "mouse")
            pop({ entry: e, anchor: ev.currentTarget });
        }}
        onPointerLeave={() => {
          if (!inMenu) pop(null);
        }}
        onFocus={(ev) => {
          if (!inMenu) pop({ entry: e, anchor: ev.currentTarget });
        }}
        onBlur={() => {
          if (!inMenu) pop(null);
        }}
        onClick={() => inspect(e)}
      >
        <Badge entry={e} today={today}>
          {label}
        </Badge>
      </button>
    );
  }
  const list = (rows: Entry[]) => (
    <div className="zc-list">
      {rows.map(({ m, p }, i) => (
        <div key={p.id + "/" + m.id}>
          {(!i || rows[i - 1].m.due !== m.due) && (
            <h3>
              {dateLabel(m.due, {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </h3>
          )}
          <button onClick={() => inspect({ m, p })}>
            <time>{m.due}</time>
            <span>
              <strong>{m.title}</strong>
              <small>
                {p.id} · {p.title}
              </small>
            </span>
            <span>{person(m.owner)}</span>
            <Badge entry={{ m, p }} today={today} />
          </button>
        </div>
      ))}
      {!rows.length && <p>No checkpoints match this schedule.</p>}
    </div>
  );
  return (
    <section className={project ? "zc zc-project" : "zc zc-master"}>
      {!project && (
        <header className="zc-head">
          <div>
            <h1>Checkpoint Calendar</h1>
            <p>Scheduled project deliverables across all ZBC initiatives</p>
          </div>
          <div className="zc-switch" aria-label="Calendar view" role="group">
            {["Month Grid", "Schedule List"].map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </header>
      )}
      <div className="zc-tools">
        {!project && (
          <>
            <input
              type="search"
              aria-label="Search checkpoints or project codes"
              placeholder="Search checkpoints or project codes..."
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <Choice
              id={id + "project"}
              label="Project"
              value={pid}
              change={setProject}
              options={[
                { value: "", label: "All Projects" },
                ...(projects ?? []).map((p) => ({
                  value: p.id,
                  label: p.id + " · " + p.title,
                })),
              ]}
            />
            <Choice
              label="Status"
              value={filter}
              change={setFilter}
              options={[
                "All Statuses",
                "Verified",
                "Assigned",
                "Overdue",
                "Pending review",
              ]}
            />
          </>
        )}
        {nav}
      </div>
      {view === "Month Grid" ? (
        <>
          <div
            key={project ? "project-grid" : month}
            className="zc-scroll"
            role="region"
            aria-label="Monthly checkpoints"
            tabIndex={0}
          >
            <div className="zc-grid">
              <WeekSection>
                {days.map((d) => (
                  <strong className="zc-weekday" key={d}>
                    {d}
                  </strong>
                ))}
              </WeekSection>
              <WeekSection>
                {Array.from(
                  { length: Math.ceil((offset + n) / 7) * 7 },
                  (_, i) => {
                    const day = i - offset + 1,
                      date = month + "-" + String(day).padStart(2, "0"),
                      due = grouped.get(date) ?? [];
                    if (day < 1 || day > n)
                      return <div className="zc-day zc-out" key={i} />;
                    return (
                      <div
                        key={i}
                        className="zc-day"
                        data-window={
                          project && date >= project.start && date <= project.end
                        }
                      >
                        <div className="zc-date">
                          <time
                            dateTime={date}
                            aria-current={date === today ? "date" : undefined}
                          >
                            {day}
                          </time>
                          {project?.start === date && <small>Start</small>}
                          {project?.end === date && <small>End</small>}
                        </div>
                        {due.slice(0, 2).map((e) => pill(e))}
                        {due.length > 2 && (
                          <button
                            className="zc-more"
                            aria-haspopup="dialog"
                            onClick={(e) =>
                              pop({ anchor: e.currentTarget, date })
                            }
                          >
                            +{due.length - 2} more
                          </button>
                        )}
                      </div>
                    );
                  },
                )}
              </WeekSection>
            </div>
          </div>
          {!monthly.length && (
            <p className="zc-empty">
              No checkpoints scheduled for this month with the current filters.
            </p>
          )}
          {project && list(found)}
        </>
      ) : (
        list(monthly)
      )}
      {float && (
        <Bubble value={float} close={() => pop(null)}>
          {"date" in float ? (
            <>
              <strong>
                {dateLabel(float.date, {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </strong>
              {grouped.get(float.date)?.map((e) => pill(e, true))}
              <button
                className="zc-dismiss"
                onClick={() => {
                  float.anchor.focus();
                  pop(null);
                }}
              >
                Close
              </button>
            </>
          ) : (
            <>
              <strong>{float.entry.m.title}</strong>
              <Facts
                rows={[
                  ["Project start", float.entry.p.start],
                  ["Expected completion", float.entry.m.due],
                  ["Assigned officer", person(float.entry.m.owner)],
                  [
                    "Last update",
                    evidence(float.entry).latest?.note ??
                      "No progress submitted yet",
                  ],
                  ["M&E verification", evidence(float.entry).verification],
                ]}
              />
            </>
          )}
        </Bubble>
      )}
      {selected && (
        <QuickDetail
          x={x}
          entry={selected}
          today={today}
          editing={editing}
          edit={() => edit(true)}
          close={close}
        />
      )}
    </section>
  );
}
function QuickDetail({
  x,
  entry,
  today,
  editing,
  edit,
  close,
}: {
  x: Screen;
  entry: Entry;
  today: string;
  editing: boolean;
  edit: () => void;
  close: () => void;
}) {
  const { m, p } = entry,
    { submission, verification } = evidence(entry);
  const verify =
    p.status === "Active" &&
    m.status === "Submitted" &&
    x.actor === "manager" &&
    identity(m.owner).person !== identity(x.actor).person;
  const update =
    p.status === "Active" && m.status === "Assigned" && m.owner === x.actor;
  return (
    <Drawer
      className="zc-detail"
      title={editing ? "Update Progress" : "Checkpoint: " + m.title}
      kicker={
        <span>
          {p.id} · {p.pillar ?? "General"}
        </span>
      }
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Close</Button>
          {verify && (
            <Button
              variant="primary"
              disabled={x.busy}
              onClick={async () => {
                if (
                  await x.run(
                    {
                      type: "portfolio",
                      op: "verify",
                      id: p.id,
                      milestone: m.id,
                      note: "Evidence verified from Checkpoint Calendar.",
                    },
                    "Checkpoint verified.",
                  )
                )
                  close();
              }}
            >
              Verify Checkpoint
            </Button>
          )}
          {update && !editing && (
            <Button variant="primary" onClick={edit}>
              Update Progress
            </Button>
          )}
        </>
      }
    >
      {editing ? (
        <Submission x={x} project={p} initialMilestone={m.id} close={close} />
      ) : (
        <>
          <Badge entry={entry} today={today} />
          <Facts
            rows={[
              ["Project name", p.title],
              ["Strategic pillar", p.pillar ?? "General"],
              ["Expected deliverable", m.title],
              ["Project window", p.start + " → " + p.end],
              ["Checkpoint due", m.due],
              ["Assigned officer", person(m.owner)],
              [
                "Weight",
                Number(
                  milestoneWeights(p)[p.milestones.indexOf(m)].toFixed(2),
                ) + "%",
              ],
              [
                "Project CapEx utilized",
                p.currency +
                  " " +
                  p.spend.toLocaleString() +
                  " / " +
                  p.budget.toLocaleString(),
              ],
              [
                "Submitter update",
                submission
                  ? person(submission.by) +
                    " · " +
                    (submission.timestamp ?? submission.date) +
                    " · " +
                    submission.note
                  : (m.evidence ?? "No progress submitted yet"),
              ],
              ["M&E verification status", verification],
            ]}
          />
          {(
            submission?.files ?? (submission?.file ? [submission.file] : [])
          ).map((f) => (
            <EvidenceLink key={f.digest} file={f} />
          ))}
        </>
      )}
      {x.requestError && <p role="alert">{x.requestError}</p>}
    </Drawer>
  );
}
