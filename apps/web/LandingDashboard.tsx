"use client";
import { useState } from "react";
import { Drawer } from "../../packages/ui";
import {
  Briefcase,
  CalendarDays,
  ChartNoAxesColumn,
  CircleCheck,
  ClipboardList,
  Clock3,
  FileCheck2,
  Flag,
  FolderKanban,
  Gavel,
  Target,
} from "../../packages/ui/icons";
import {
  shiftDay,
  weekStart,
  type DashboardItem,
  type DashboardEvent,
} from "../../packages/shared/landing-dashboard";
import type { Screen } from "./Workspace";
import { download } from "./GovernanceKit";
import { openMatter } from "./module-links";
import "./landing-dashboard.css";

const scope = {
  executive: "Enterprise Scope",
  oversight: "M&E Oversight",
  unit: "Unit Scope",
  personal: "Personal Scope",
};
const feedLabel = {
  executive: "Governance & Executive Decision Log",
  oversight: "Live Verification & M&E Audit Feed",
  unit: "Unit Activity & M&E Audit Feed",
  personal: "Recent M&E Review Feedback",
};
const icons = {
  executive: [Target, FolderKanban, Flag, Gavel],
  oversight: [FileCheck2, ChartNoAxesColumn, Clock3, Flag],
  unit: [Target, Briefcase, Flag, FileCheck2],
  personal: [ClipboardList, CalendarDays, FileCheck2, Flag],
};
function relative(day: string, today: string) {
  const days = Math.round(
    (Date.parse(day.slice(0, 10)) - Date.parse(today)) / 86400000,
  );
  if (!Number.isFinite(days)) return "Date unavailable";
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
    days,
    "day",
  );
}
function eventTime(at: string, today: string) {
  if (at.length <= 10) return relative(at, today);
  const minutes = Math.round((Date.parse(at) - Date.now()) / 60000);
  if (Math.abs(minutes) < 60)
    return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
      minutes,
      "minute",
    );
  if (Math.abs(minutes) < 1440)
    return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
      Math.round(minutes / 60),
      "hour",
    );
  return relative(at, today);
}
function events(rows: DashboardEvent[], today: string) {
  if (!rows.length)
    return <p className="ld-empty">No activity recorded for this scope yet.</p>;
  return (
    <ol className="ld-feed">
      {rows.map((e, i) => (
        <li key={e.at + e.title + i}>
          <span className="ld-event-icon">
            {/Verified|Approved/.test(e.status) ? (
              <CircleCheck size={15} />
            ) : (
              <ClipboardList size={15} />
            )}
          </span>
          <div>
            <strong>{e.who}</strong> <span>{e.action}</span>
            <small>{e.title}</small>
          </div>
          <span
            className="ld-tag"
            data-tone={
              e.status === "Returned"
                ? "amber"
                : e.status === "Submitted"
                  ? "blue"
                  : e.status === "Recorded"
                    ? "neutral"
                    : "green"
            }
          >
            {e.status}
          </span>
          <time dateTime={e.at} title={e.at}>
            {eventTime(e.at, today)}
          </time>
        </li>
      ))}
    </ol>
  );
}
export function LandingSkeleton() {
  return (
    <div className="ld ld-loading" role="status" aria-label="Loading dashboard">
      <div className="ld-placeholder ld-welcome-placeholder" />
      <div className="ld-kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ld-card ld-placeholder" />
        ))}
      </div>
      <div className="ld-split">
        <div className="ld-card ld-placeholder" />
        <div className="ld-card ld-placeholder" />
      </div>
      <div className="ld-card ld-placeholder" />
    </div>
  );
}
export function LandingDashboard({
  x,
  full = false,
}: {
  x: Screen;
  full?: boolean;
}) {
  const d = x.state.landing;
  const [selected, setSelected] = useState(""),
    [audit, setAudit] = useState(false),
    [detail, setDetail] = useState<DashboardItem>();
  if (!d) return <LandingSkeleton />;
  const { mode, queue, today } = d;
  const reviewsOnly = full && x.returnId === "reviews";
  const rows = reviewsOnly
    ? queue.filter((q) => q.status === "Verification Due")
    : queue;
  const activeDay =
    selected || d.checkpoints.find((c) => c.due >= today)?.due || today;
  const monday = weekStart(activeDay);
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  const calendar = d.checkpoints.filter((c) => c.due === activeDay);
  function open(item: DashboardItem) {
    if (item.page === "summary") setDetail(item);
    else if (item.page === "board") openMatter(item.record, x.go);
    else x.go(item.page, item.record);
  }
  function exportSummary() {
    if (!d) return;
    const rows = [
      ["ZBC M&E Hub", d.period],
      ["Metric", "Value", "Context"],
      ...d.kpis.map((k) => [k.label, k.value, k.detail]),
      [],
      ["Strategic pillar", "Completion"],
      ...d.pillars.map((p) => [
        p.title,
        p.value === null ? "Awaiting data" : Math.round(p.value) + "%",
      ]),
    ];
    download(
      "\uFEFF" +
        rows
          .map((row) =>
            row.map((cell) => '"' + cell.replaceAll('"', '""') + '"').join(","),
          )
          .join("\r\n"),
      "text/csv;charset=utf-8",
      "ZBC-Executive-Summary-" + d.today + ".csv",
    );
  }
  function actionTable(all: boolean) {
    return (
      <section className="ld-card ld-queue">
        <header>
          <h2>
            {reviewsOnly ? "Pending Verifications" : "My Action Queue"}{" "}
            <span className="ld-count">{rows.length}</span>
          </h2>
          {!all && (
            <button
              className="ld-link"
              onClick={() => x.go("action-queue", "dashboard")}
            >
              View all →
            </button>
          )}
          {all && (
            <button className="ld-link" onClick={() => x.go("action-queue")}>
              Queue tools →
            </button>
          )}
        </header>
        {!rows.length ? (
          <div className="ld-caught">
            <CircleCheck size={22} />
            All caught up — no pending actions
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Action item</th>
                <th>Status</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {(all ? rows : rows.slice(0, 5)).map((item) => (
                <tr key={item.page + item.record} onClick={() => open(item)}>
                  <td>
                    <button
                      className="ld-row-title"
                      onClick={(e) => {
                        e.stopPropagation();
                        open(item);
                      }}
                    >
                      {item.title}
                    </button>
                    <small>{item.source}</small>
                  </td>
                  <td>
                    <span
                      className="ld-tag"
                      data-tone={
                        item.status === "Escalated"
                          ? "red"
                          : item.status === "Verification Due"
                            ? "blue"
                            : "amber"
                      }
                    >
                      {item.status}
                    </span>
                  </td>
                  <td>
                    <span className="ld-due">
                      <Clock3 size={12} />
                      <time dateTime={item.due} title={item.due}>
                        {relative(item.due, today)}
                      </time>
                      <b aria-hidden="true">›</b>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    );
  }
  const drawer = detail && (
    <Drawer title={detail.title} onClose={() => setDetail(undefined)}>
      <p>{detail.source}</p>
      <p>{detail.status}</p>
      <p>Due {detail.due}</p>
    </Drawer>
  );
  if (full)
    return (
      <div className="ld">
        {actionTable(true)}
        {drawer}
      </div>
    );
  return (
    <div className="ld">
      <section className="ld-intro">
        <div>
          <h1>Welcome back, {d.firstName}</h1>
          <div className="ld-sub">
            {d.title} • {d.period} Overview{" "}
            <span className="ld-scope">{scope[mode]}</span>
          </div>
        </div>
        <div className="ld-actions">
          {mode === "executive" ? (
            <button onClick={exportSummary}>Export Executive Summary</button>
          ) : (
            <>
              {d.canLog && (
                <button onClick={() => x.go("issues", "new")}>
                  + Log Arising Matter
                </button>
              )}
              {d.canCreate && (
                <button
                  className="ld-primary"
                  onClick={() => x.go("projects", "new")}
                >
                  + Create New Project
                </button>
              )}
            </>
          )}
        </div>
      </section>
      <section className="ld-kpis" aria-label="Key performance indicators">
        {d.kpis.map((k, i) => {
          const Icon = icons[mode][i];
          return (
            <article className="ld-card ld-kpi" key={k.label}>
              <header>
                <h2>{k.label}</h2>
                <Icon size={17} />
              </header>
              <strong>{k.value}</strong>
              {k.segment !== undefined && (
                <div className="ld-track ld-segment" aria-hidden="true">
                  <i style={{ width: k.segment + "%" }} />
                </div>
              )}
              <div className="ld-foot">
                <span className={k.trend ? "ld-trend" : ""}>{k.detail}</span>
                {k.review && (
                  <button
                    className="ld-link"
                    onClick={() => x.go("action-queue", "reviews")}
                  >
                    Review →
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>
      <div className="ld-split">
        {actionTable(false)}
        <section className="ld-card">
          <header>
            <h2>
              {mode === "executive"
                ? "Strategic Pillar Health"
                : "Upcoming Checkpoints"}
            </h2>
            <button
              className="ld-link"
              onClick={() =>
                mode === "executive"
                  ? x.go("ceo-performance")
                  : x.go("checkpoint-calendar", "dashboard")
              }
            >
              {mode === "executive" ? "Scorecards →" : "Full calendar →"}
            </button>
          </header>
          {mode === "executive" ? (
            <div className="ld-pillars">
              {d.pillars.map((p) => (
                <div key={p.title}>
                  <div>
                    <span>{p.title}</span>
                    <b>
                      {p.value === null
                        ? "Awaiting data"
                        : Math.round(p.value) + "%"}
                    </b>
                  </div>
                  <div className="ld-track">
                    <i style={{ width: Math.min(100, p.value ?? 0) + "%" }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="ld-week" aria-label="Checkpoint week">
                {days.map((day, i) => (
                  <button
                    key={day}
                    aria-label={day}
                    aria-pressed={day === activeDay}
                    onClick={() => setSelected(day)}
                  >
                    <span>
                      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}
                    </span>
                    <b>{Number(day.slice(8))}</b>
                    <i data-set={d.checkpoints.some((c) => c.due === day)} />
                  </button>
                ))}
              </div>
              <div className="ld-checks">
                {calendar.length ? (
                  calendar.map((c) => (
                    <button key={c.record} onClick={() => open(c)}>
                      <span>
                        {new Date(c.due + "T12:00:00Z").toLocaleDateString(
                          "en-GB",
                          { month: "short", day: "numeric", timeZone: "UTC" },
                        )}
                      </span>
                      <div>
                        <strong>{c.title}</strong>
                        <small>{c.source}</small>
                      </div>
                    </button>
                  ))
                ) : (
                  <p className="ld-empty">
                    No checkpoints scheduled for this day.
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </div>
      <section className="ld-card">
        <header>
          <div>
            <h2>
              <i className="ld-live" />
              Recent Activity &amp; M&amp;E Audit Feed
            </h2>
            <small>{feedLabel[mode]}</small>
          </div>
          <button className="ld-link" onClick={() => setAudit(true)}>
            Audit log →
          </button>
        </header>
        {events(d.feed.slice(0, 5), today)}
      </section>
      {drawer}
      {audit && (
        <Drawer title={feedLabel[mode]} onClose={() => setAudit(false)}>
          <div className="ld ld-audit">{events(d.feed, today)}</div>
        </Drawer>
      )}
    </div>
  );
}
