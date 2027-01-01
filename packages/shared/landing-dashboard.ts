import type { State } from "./index";
import { queueItems } from "./action-queue";
import { identity, isHead, roster } from "./identity";
import { actorRole, allowed, emptyGov } from "./governance";
import { executiveScorecard, metrics, score, type Period } from "./performance";
import {
  canWork,
  canCreateProject,
  emptyPortfolio,
  portfolioToday,
  projectHealth,
} from "../../modules/portfolio/workflow";

type Mode = "executive" | "oversight" | "unit" | "personal";
export type DashboardItem = {
  title: string;
  source: string;
  status: string;
  due: string;
  page: string;
  record: string;
};
export type DashboardEvent = {
  who: string;
  action: string;
  title: string;
  at: string;
  status: string;
};
export type DashboardMetric = {
  label: string;
  value: string;
  detail: string;
  segment?: number;
  review?: boolean;
  trend?: boolean;
};
export type LandingData = ReturnType<typeof landingData>;
export function shiftDay(date: string, days: number) {
  const time = new Date(date + "T12:00:00Z");
  time.setUTCDate(time.getUTCDate() + days);
  return time.toISOString().slice(0, 10);
}
export function weekStart(date: string) {
  return shiftDay(date, -((new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7));
}
const pct = (n: number | null) => (n === null ? "—" : Math.round(n) + "%");
function periodOf(day: string): Period {
  return ("Q" +
    Math.ceil(Number(day.slice(5, 7)) / 3) +
    " " +
    day.slice(0, 4)) as Period;
}
export function landingData(
  raw: State,
  view: State,
  actor: string,
  today = portfolioToday(),
) {
  const gov = raw.governance ?? emptyGov(),
    user = identity(actor),
    role = actorRole(gov, actor);
  const executive =
    role === "Executive Viewer" ||
    ["ceo", "coo", "chair", "member", "executive"].includes(actor);
  const team =
    isHead(actor) ||
    actor.endsWith("-manager") ||
    actor.startsWith("director-") ||
    actor === "oversea";
  const mode: Mode = executive
    ? "executive"
    : role === "M&E Admin" ||
        (!team && allowed(gov, actor, "Verify Checkpoints"))
      ? "oversight"
      : team
        ? "unit"
        : "personal";
  const staff = gov.staff.find((s) => s.id === actor);
  const units = staff?.scope_departments ?? [user.dept];
  const scopedOwner = (id: string) =>
    mode === "personal"
      ? id === actor
      : mode !== "unit" ||
        id === actor ||
        (actor !== "radio-zimbabwe-manager" &&
          units.includes(roster[id]?.dept ?? ""));
  const data = (executive ? raw.portfolio : view.portfolio) ?? emptyPortfolio();
  const projects = data.projects.filter(
    (p) =>
      scopedOwner(p.owner) || p.milestones.some((m) => scopedOwner(m.owner)),
  );
  const issues = data.issues.filter(
    (i) => scopedOwner(i.owner) || i.escalatedTo === actor,
  );
  const active = projects.filter((p) => p.status === "Active");
  const open = issues.filter((i) => i.status !== "Resolved");
  const high = open.filter((i) => ["High", "Urgent"].includes(i.priority));
  const escalated = open.filter((i) => i.escalatedTo);
  const entries = active.flatMap((p) =>
    p.milestones.filter((m) => scopedOwner(m.owner)).map((m) => ({ p, m })),
  );
  const pending = entries.filter(({ m }) => m.status !== "Verified");
  const reviews = pending.filter(
    ({ m }) =>
      m.status === "Submitted" &&
      (mode === "unit" || m.allowed_actions?.includes("verify")),
  );
  const decisions = view.governance?.decisions.filter((d) => !d.closed) ?? [];
  const period = periodOf(today),
    quarterStart =
      today.slice(0, 4) +
      "-" +
      String(1 + 3 * (Number(period[1]) - 1)).padStart(2, "0") +
      "-01";
  const previous = periodOf(shiftDay(quarterStart, -1));
  const ids = new Set(projects.map((p) => p.id));
  const periodRows = (period: Period) =>
    metrics(raw, period).filter((k) => mode !== "unit" || ids.has(k.projectId));
  const card = executiveScorecard(periodRows(period), actor === "chair");
  const current = executive ? card.overall : score(periodRows(period));
  const prior = executive
    ? executiveScorecard(periodRows(previous), actor === "chair").overall
    : score(periodRows(previous));
  const delta =
    current === null || prior === null ? null : Math.round(current - prior);
  const kpis: DashboardMetric[] = [];
  function metric(
    label: string,
    value: number | string,
    detail: string,
    extra: Partial<DashboardMetric> = {},
  ) {
    kpis.push({ label, value: String(value), detail, ...extra });
  }
  const start = weekStart(today),
    end = shiftDay(start, 6);
  if (executive || mode === "unit") {
    metric(
      executive ? "Overall Strategic Progress" : "Unit Pillar Progress",
      pct(current),
      delta === null
        ? "No comparable prior quarter"
        : (delta > 0 ? "+" : "") + delta + " pp vs last quarter",
      { trend: true },
    );
    const healthy = active.filter(
      (p) => projectHealth(p, today).toLowerCase() === "on track",
    ).length;
    metric(
      executive ? "Enterprise Active Projects" : "Unit Active Projects",
      active.length,
      healthy +
        " on track · " +
        (active.length - healthy) +
        " at risk or delayed",
      { segment: active.length ? (healthy / active.length) * 100 : 0 },
    );
    if (executive) {
      metric(
        "Escalated Arising Matters",
        escalated.length,
        escalated.filter((i) => high.includes(i)).length + " high priority",
      );
      metric(
        "Pending Board Decisions",
        decisions.filter(
          (d) => d.forum === "ZBC Main Board" || d.signoff === "chair",
        ).length,
        "Open board decisions",
      );
    } else {
      metric(
        "Unit Open Arising Matters",
        open.length,
        high.length +
          " high priority · " +
          (open.length - high.length) +
          " routine",
      );
      metric(
        "Pending Verifications",
        reviews.length,
        "Submitted unit checkpoints",
        { review: true },
      );
    }
  } else if (mode === "oversight") {
    const requests = (view.reporting?.requests ?? []).filter(
      (r) => r.due >= quarterStart && r.due <= today,
    );
    const onTime = requests.filter((r) =>
      r.attempts.some((a) => a.date <= r.due),
    ).length;
    metric(
      "Pending M&E Verifications",
      reviews.length,
      "Submitted milestone evidence",
      { review: true },
    );
    metric(
      "Reporting Compliance Rate",
      pct(requests.length ? (100 * onTime) / requests.length : null),
      onTime + " of " + requests.length + " due reports submitted on time",
    );
    metric(
      "Overdue Milestones",
      pending.filter(({ m }) => m.due < today).length,
      "Across visible units",
    );
    metric("Open Arising Matters", open.length, high.length + " high priority");
  } else {
    metric("My Active Milestones", pending.length, "Assigned to you");
    metric(
      "Due This Week",
      pending.filter(({ m }) => m.due >= start && m.due <= end).length,
      "Monday through Sunday",
    );
    metric(
      "Returned / Needs Revision",
      pending.filter(({ m }) => m.returned && m.status === "Assigned").length,
      "Evidence to resubmit",
    );
    metric("My Open Matters", open.length, "Assigned or escalated to you");
  }
  const queue: DashboardItem[] = [];
  const checkpoints: DashboardItem[] = [];
  for (const { p, m } of pending) {
    const item = {
      title: m.title,
      source: p.title + " · " + (roster[m.owner]?.dept ?? p.sites ?? ""),
      status: m.status === "Submitted" ? "Verification Due" : "Action Required",
      page: "projects",
      record: p.id + "/" + m.id,
      due: m.due,
    };
    if (!executive) checkpoints.push(item);
    if (
      (mode === "oversight" && m.allowed_actions?.includes("verify")) ||
      (mode === "unit" &&
        (m.status === "Submitted" || m.returned || m.owner === actor)) ||
      (mode === "personal" && m.status === "Assigned")
    )
      queue.push(item);
  }
  for (const i of open) {
    if (
      executive
        ? i.escalatedTo !== actor
        : mode === "oversight" ||
          (mode === "unit" && i.owner !== actor && i.escalatedTo !== actor)
    )
      continue;
    queue.push({
      title: i.title,
      source: "Arising matter · " + i.id,
      status: i.escalatedTo ? "Escalated" : "Action Required",
      due: i.due,
      page: view.portfolio?.issues.some((v) => v.id === i.id)
        ? "issues"
        : "summary",
      record: i.id,
    });
  }
  if (executive) {
    for (const d of decisions.filter((d) => (d.signoff ?? d.owner) === actor))
      queue.push({
        title: d.title,
        source: d.forum,
        status: "Action Required",
        due: d.due,
        page: "meetings",
        record: d.id,
      });
    for (const p of projects.filter(
      (p) => p.sponsor === actor && p.status === "Proposed",
    ))
      queue.push({
        title: p.title,
        source: "Project proposal · " + p.id,
        status: "Action Required",
        due: p.start,
        page: view.portfolio?.projects.some((v) => v.id === p.id)
          ? "projects"
          : "summary",
        record: p.id,
      });
  }
  if (mode === "personal" || mode === "unit" || executive) {
    for (const task of queueItems(view, actor)) {
      if (task.owner !== actor || task.status === "Completed") continue;
      if (executive && task.category !== "Board decision") continue;
      const target = task.target;
      if (!target || !["returns", "board"].includes(target.page)) continue;
      if (queue.some((q) => q.page === target.page && q.record === target.id))
        continue;
      queue.push({
        title: task.title,
        source: task.category + " · " + task.code,
        status:
          task.category === "Escalation" ? "Escalated" : "Action Required",
        due: task.due,
        page: target.page,
        record: target.id,
      });
    }
  }
  const feed: DashboardEvent[] = [];
  function event(by: string, action: string, title: string, at: string) {
    const status = /return|revise/i.test(action)
      ? "Returned"
      : /verif/i.test(action)
        ? "Verified by M&E"
        : /approv|sign.off/i.test(action)
          ? "Approved"
          : /submit|deliver/i.test(action)
            ? "Submitted"
            : "Recorded";
    feed.push({ who: roster[by]?.name ?? by, action, title, at, status });
  }
  if (executive) {
    for (const d of view.governance?.decisions ?? [])
      event(d.by, "Recorded decision", d.title, d.date);
    for (const p of view.governance?.packs ?? [])
      if (p.approved && p.approved_at)
        event(
          p.approved_by ?? p.by,
          "Approved board pack",
          p.title,
          p.approved_at,
        );
  } else {
    for (const p of projects)
      for (const h of p.history) {
        if (
          mode === "personal" &&
          (!/verif|revis|return/i.test(h.action) ||
            !p.milestones.some(
              (m) =>
                m.owner === actor &&
                (h.milestones?.includes(m.id) ||
                  h.note.startsWith(m.id + " ·")),
            ))
        )
          continue;
        if (
          mode === "unit" &&
          !scopedOwner(p.owner) &&
          !p.milestones.some(
            (m) =>
              scopedOwner(m.owner) &&
              (h.milestones?.includes(m.id) || h.note.startsWith(m.id + " ·")),
          )
        )
          continue;
        event(h.by, h.action, p.title, h.timestamp ?? h.date);
      }
    if (mode !== "personal")
      for (const i of issues)
        for (const h of i.history)
          event(h.by, h.action, i.title, h.timestamp ?? h.date);
    for (const r of view.reporting?.requests ?? []) {
      if (mode === "unit" && !units.includes(r.department)) continue;
      for (const a of r.attempts) {
        if (mode === "personal" && a.by !== actor) continue;
        if (mode !== "personal")
          event(a.by, "Submitted report", r.title, a.date);
        if (a.review)
          event(
            a.review.by,
            a.review.accept ? "Verified report" : "Returned report",
            r.title,
            a.review.timestamp ?? a.review.date,
          );
      }
    }
  }
  const governanceIds = new Set(
    [
      ...(view.governance?.decisions ?? []),
      ...(view.governance?.packs ?? []),
    ].map((r) => r.id),
  );
  if (executive || mode === "oversight") {
    for (const e of (executive ? gov : view.governance)?.audit ?? []) {
      if (executive && !governanceIds.has(e.code)) continue;
      if (
        !executive &&
        ["portfolio", "departmentUpdate"].includes(e.entity_type ?? "")
      )
        continue;
      event(e.by, e.action, e.code, e.timestamp ?? e.at);
    }
  }
  feed.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  queue.sort((a, b) => a.due.localeCompare(b.due));
  checkpoints.sort((a, b) => a.due.localeCompare(b.due));
  const edit =
    allowed(gov, actor, "Create/Edit") ||
    (actor === "reviewer" && allowed(gov, actor, "Verify Checkpoints"));
  return {
    mode,
    today,
    period,
    firstName: (staff?.name || user.name).split(" ")[0],
    title: staff?.title || user.role,
    kpis,
    queue,
    checkpoints,
    feed,
    canLog: !executive && edit && canWork(actor),
    canCreate: !executive && edit && canCreateProject(actor),
    pillars: executive
      ? card.rows.map((r) => ({ title: r.title, value: r.value }))
      : [],
  };
}
