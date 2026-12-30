import { z } from "zod";
import type { EvidenceFile } from "./evidence";
import type { State } from "./index";
import { check, ensure, roster, isHead } from "./identity";
import { initialQueue } from "./action-queue";
import { metrics, score, periods } from "./performance";
import type { Notice } from "./work";
import {
  portfolioScope,
  portfolioToday,
} from "../../modules/portfolio/workflow";

import { boardScope, boardTasks } from "../../modules/matters/board";
import { canReadMeetingPacks } from "../../modules/matters/meetings";

export const templates = [
  "Executive M&E Summary Pack",
  "Arising Matters & Risk Register",
  "Scorecard & Compliance Report",
] as const;
export const roles = [
  "M&E Admin",
  "Executive Viewer",
  "Project Owner",
  "Verifier",
] as const;
export const rights = [
  "View",
  "Create/Edit",
  "Verify Checkpoints",
  "Approve Board Packs",
  "Manage Settings",
] as const;
export const forums = [
  "ZBC Main Board",
  "Technical & Engineering Committee",
  "Finance & Audit Committee",
  "Executive Management",
] as const;
export const departments = [
  "Executive",
  "M&E Unit",
  "Engineering",
  "News & Current Affairs",
  "Digital Platforms",
  "Commercial",
  "Finance",
];
const text = z.string().trim().min(1).max(250);
const staffSchema = z.object({
  id: text,
  name: text,
  email: z.email().max(254),
  title: text,
  dept: text,
  role: z.enum(roles),
  active: z.boolean(),
});
const decisionSchema = z.object({
  date: z.iso.date(),
  forum: z.enum(forums),
  meeting: text,
  title: text,
  minutes: z.string().trim().min(1).max(6000),
  owner: text,
  due: z.iso.date(),
  link: z.string().max(100),
});
const configSchema = z.object({
  on: z.int().min(1).max(100),
  risk: z.int().min(0).max(99),
  year: z.int().min(2000).max(2100),
  lead: z.int().min(0).max(90),
});
type Staff = z.infer<typeof staffSchema>;
export type Decision = z.infer<typeof decisionSchema> & {
  id: string;
  by: string;
  closed: boolean;
  queued?: boolean;
  evidence?: EvidenceFile[];
};
export type Pack = {
  id: string;
  title: string;
  template: (typeof templates)[number];
  period: (typeof periods)[number];
  by: string;
  at: string;
  approved: boolean;
  rows: string[][];
};
export type Audit = {
  at: string;
  by: string;
  action: string;
  code: string;
  note: string;
};
type Governance = {
  staff: Staff[];
  rules: Record<string, boolean>;
  config: z.infer<typeof configSchema>;
  decisions: Decision[];
  packs: Pack[];
  audit: Audit[];
};
export const emptyGov = (): Governance => ({
  staff: [],
  rules: {},
  config: { on: 80, risk: 60, year: 2027, lead: 3 },
  decisions: [],
  packs: [],
  audit: [],
});
export type { Governance };
const defaultRole = (id: string): Staff["role"] =>
  ["manager", "admin"].includes(id)
    ? roles[0]
    : ["reviewer", "auditor"].includes(id)
      ? roles[3]
      : ["ceo", "chair", "executive", "member"].includes(id)
        ? roles[1]
        : roles[2];
export function directory(g: Governance): Staff[] {
  const rows = new Map(
    Object.values(roster).map((p) => [
      p.id,
      {
        id: p.id,
        name: p.name,
        email: "",
        title: p.role,
        dept: p.dept,
        role: defaultRole(p.id),
        active: true,
      },
    ]),
  );
  for (const p of g.staff) rows.set(p.id, p);
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}
export function policy(
  g: Governance,
  role: Staff["role"],
  right: (typeof rights)[number],
) {
  return (
    g.rules[role + "|" + right] ??
    (role === roles[0] ||
      right === "View" ||
      (role === roles[2] && right === "Create/Edit") ||
      (role === roles[3] && right === "Verify Checkpoints") ||
      (role === roles[1] && right === "Approve Board Packs"))
  );
}
export function allowed(
  g: Governance,
  actor: string,
  right: (typeof rights)[number],
) {
  if (actor === "admin") return true;
  const p = g.staff.find((s) => s.id === actor);
  return p?.active !== false && policy(g, p?.role ?? defaultRole(actor), right);
}
const oversight = (actor: string) =>
  ["manager", "admin", "ceo", "chair", "auditor"].includes(actor);
export function govScope(state: State, actor: string): Governance {
  const g = state.governance ?? emptyGov(),
    view = allowed(g, actor, "View");
  return {
    ...g,
    staff:
      view || allowed(g, actor, "Manage Settings")
        ? g.staff
        : g.staff.filter((p) => p.id === actor),
    packs: view
      ? g.packs.filter((p) => p.by === actor || oversight(actor))
      : [],
    decisions: view
      ? g.decisions
          .filter(
            (d) =>
              d.owner === actor || d.by === actor || canReadMeetingPacks(actor),
          )
          .map((d) => ({
            ...d,
            closed:
              d.closed ||
              !!state.queue?.some(
                (q) =>
                  q.id === "governance-" + d.id && q.status === "Completed",
              ),
          }))
      : [],
    audit: view
      ? g.audit.filter((e) => e.by === actor || oversight(actor))
      : [],
  };
}
export function packRows(
  s: State,
  actor: string,
  template: Pack["template"],
  period: Pack["period"],
): string[][] {
  const data = portfolioScope(s, actor),
    kpis = metrics(s, period),
    g = s.governance ?? emptyGov();
  const [q, y] = period.split(" "),
    month = q === "FY" ? 1 : (Number(q[1]) - 1) * 3 + 1;
  const start = y + "-" + String(month).padStart(2, "0") + "-01",
    end = new Date(Date.UTC(Number(y), month - 1 + (q === "FY" ? 12 : 3), 0))
      .toISOString()
      .slice(0, 10);
  if (template === templates[1])
    return data.issues
      .filter((i) => i.opened <= end && (!i.resolved || i.resolved >= start))
      .map((i) => [
        i.id,
        i.title,
        i.status,
        i.priority,
        i.plan || "No mitigation recorded",
      ]);
  if (template === templates[2]) {
    const result = (name: string, rows: typeof kpis) => {
      const value = score(rows);
      return [
        name,
        value === null ? "Awaiting data" : value.toFixed(1) + "%",
        value === null
          ? "Awaiting data"
          : value >= g.config.on
            ? "On Track"
            : value >= g.config.risk
              ? "At Risk"
              : "Off Track",
        rows.filter((k) => k.verified).length + " verified KPIs",
      ];
    };
    const composite = (title: string, weights: number[]) => {
      const scores = weights.map((weight, i) => {
        const value = score(kpis.filter((k) => k.pillar === i));
        return value === null ? null : (value * weight) / 100;
      });
      const v = scores.some((n) => n === null)
        ? null
        : scores.reduce<number>((sum, n) => sum + (n ?? 0), 0);
      return [
        title,
        v === null ? "Awaiting data" : v.toFixed(1) + "%",
        v === null
          ? "Awaiting data"
          : v >= g.config.on
            ? "On Track"
            : v >= g.config.risk
              ? "At Risk"
              : "Off Track",
      ];
    };
    const departments = new Map<string, { done: number; total: number }>();
    for (const p of data.projects)
      for (const m of p.milestones) {
        if (m.due < start || m.due > end) continue;
        const dept = roster[m.owner]?.dept ?? "Unassigned",
          work = departments.get(dept) ?? { done: 0, total: 0 };
        work.total += m.weight ?? 1;
        if (m.status === "Verified") work.done += m.weight ?? 1;
        departments.set(dept, work);
      }
    return [
      composite("CEO · corporate attainment", [35, 25, 25, 15]),
      composite("Board Chair · oversight", [15, 15, 20, 50]),
      ...Array.from(departments, ([d, w]) => [
        d,
        w.total ? ((100 * w.done) / w.total).toFixed(1) + "%" : "Awaiting data",
        "Verified checkpoint weight",
      ]),
      ...Array.from(new Set(kpis.map((k) => k.pillar)), (i) =>
        result(
          "Pillar " + (i + 1),
          kpis.filter((k) => k.pillar === i),
        ),
      ),
    ];
  }
  return [
    ...data.projects
      .filter((p) => p.start <= end && p.end >= start)
      .map((p) => [
        p.id,
        p.title,
        p.health || p.status,
        (p.progress ?? 0) + "%",
      ]),
    ...kpis.map((k) => [
      k.id,
      k.name,
      k.actual === null ? "Awaiting data" : String(k.actual) + " " + k.unit,
      "Target " + k.target,
    ]),
  ];
}
const schema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("pack"),
    title: text,
    template: z.enum(templates),
    period: z.enum(periods),
    id: z.uuid(),
  }),
  z.object({ op: z.literal("routeBoard"), id: text }),
  z.object({ op: z.literal("decisionEvidence"), id: text }),
  z.object({ op: z.enum(["approve", "close", "queue"]), id: text }),
  z.object({ op: z.literal("decision"), data: decisionSchema }),
  z.object({ op: z.literal("staff"), data: staffSchema }),
  z.object({
    op: z.literal("rule"),
    role: z.enum(roles),
    right: z.enum(rights),
    enabled: z.boolean(),
  }),
  z.object({ op: z.literal("config"), data: configSchema }),
]);
export function governanceCommand(
  s: State,
  actor: string,
  raw: unknown,
  file?: EvidenceFile,
) {
  const parsed = schema.safeParse(raw);
  ensure(
    parsed.success,
    "Check the required governance fields, dates and values.",
  );
  const c = parsed.data,
    g = (s.governance ??= emptyGov()),
    at = new Date().toISOString();
  check(
    allowed(g, actor, "View") ||
      (["staff", "rule", "config"].includes(c.op) &&
        allowed(g, actor, "Manage Settings")),
  );
  let code = "Governance";
  if (c.op === "staff" || c.op === "rule" || c.op === "config") {
    check(allowed(g, actor, "Manage Settings"));
    if (c.op === "config") {
      ensure(c.data.risk < c.data.on, "At Risk must start below On Track.");
      g.config = c.data;
    }
    if (c.op === "rule") g.rules[c.role + "|" + c.right] = c.enabled;
    if (c.op === "staff") {
      ensure(
        c.data.id !== "admin",
        "The platform administrator is managed separately.",
      );
      ensure(
        Object.hasOwn(roster, c.data.id) ||
          /^staff-[a-f0-9-]{36}$/.test(c.data.id),
        "Invalid directory ID.",
      );
      ensure(
        !directory(g).some(
          (p) =>
            p.id !== c.data.id &&
            p.email.toLowerCase() === c.data.email.toLowerCase(),
        ),
        "Email already in use.",
      );
      g.staff = [...g.staff.filter((p) => p.id !== c.data.id), c.data];
      code = c.data.id;
    }
  } else if (c.op === "pack") {
    check(allowed(g, actor, "Create/Edit"));
    ensure(!g.packs.some((p) => p.id === c.id), "Pack already exists.");
    g.packs.unshift({
      ...c,
      by: actor,
      at,
      approved: false,
      rows: packRows(s, actor, c.template, c.period),
    });
    code = c.id;
  } else if (c.op === "approve") {
    const p = g.packs.find((p) => p.id === c.id);
    check(
      p &&
        oversight(actor) &&
        allowed(g, actor, "Approve Board Packs") &&
        p.by !== actor,
    );
    p.approved = true;
    code = p.id;
  } else if (c.op === "routeBoard") {
    check(canReadMeetingPacks(actor) && allowed(g, actor, "Create/Edit"));
    const m = boardScope(s, actor).find((m) => m.id === c.id);
    check(m && m.status !== "Closed");
    const active = m.actions.filter((a) => a.status !== "Closed");
    ensure(active.length > 0, "No open action mandates.");
    const tasks = boardTasks(s),
      items = (s.queue ??= initialQueue());
    for (const a of active) {
      const id = "governance-board-" + a.id;
      if (
        tasks.some((t) => t.id === "board:" + a.id && t.owner === a.owner) ||
        items.some((q) => q.id === id)
      )
        continue;
      items.push({
        id,
        code: m.id,
        category: "Board decision",
        target: {
          page: "board",
          id: m.id,
          action: a.id,
          label: "Open board action",
        },
        title: a.title,
        context: m.resolution,
        station: m.meeting,
        owner: a.owner,
        submitter: actor,
        due: a.due,
        created: at.slice(0, 10),
        status: "Upcoming",
        files: [],
        history: [],
      });
    }
    code = m.id;
  } else if (c.op === "decision") {
    check(canReadMeetingPacks(actor) && allowed(g, actor, "Create/Edit"));
    ensure(c.data.due >= c.data.date, "Due date must follow the meeting date.");
    check(Object.hasOwn(roster, c.data.owner));
    const data = portfolioScope(s, actor);
    ensure(
      !c.data.link ||
        [...data.projects, ...data.issues].some((r) => r.id === c.data.link),
      "Linked record is unavailable.",
    );
    code =
      "BRD-" +
      c.data.date.slice(0, 4) +
      "-" +
      String(g.decisions.length + 1).padStart(2, "0");
    g.decisions.push({ ...c.data, id: code, by: actor, closed: false });
  } else {
    const d = g.decisions.find((d) => d.id === c.id);
    check(
      d &&
        allowed(g, actor, "Create/Edit") &&
        (actor === d.by ||
          actor === d.owner ||
          actor === "manager" ||
          actor === "admin"),
    );
    code = d.id;
    if (c.op === "decisionEvidence") {
      check(actor === d.owner && file && !d.closed);
      (d.evidence ??= []).push(file);
      g.audit.unshift({
        by: actor,
        at,
        code: d.id,
        action: "Evidence uploaded",
        note: file.name,
      });
      return;
    }
    const queue = (s.queue ??= initialQueue()),
      id = "governance-" + d.id,
      item = queue.find((i) => i.id === id);
    if (c.op === "queue") {
      ensure(!item && !d.closed, "Mandate already assigned or closed.");
      d.queued = true;
      queue.push({
        id,
        code: d.id,
        category: "Board decision",
        owner: d.owner,
        submitter: actor,
        created: at.slice(0, 10),
        due: d.due,
        title: d.title,
        context: d.meeting,
        station: d.forum,
        status: "Upcoming",
        files: [],
        history: [],
      });
    } else {
      d.closed = true;
      if (item && item.status !== "Completed") {
        item.status = "Completed";
        item.history.push({ actor, at, action: "Implemented", note: d.title });
      }
    }
  }
  g.audit.unshift({
    by: actor,
    at,
    code,
    action: c.op,
    note:
      c.op === "decision"
        ? c.data.title
        : c.op === "pack"
          ? c.title
          : c.op === "rule"
            ? c.role + " · " + c.right
            : "",
  });
}

export function checkpointNotices(s: State, actor: string): Notice[] {
  const today = portfolioToday(),
    lead = s.governance?.config.lead ?? 3;
  const notices: Notice[] = [];
  for (const p of s.portfolio?.projects ?? [])
    for (const m of p.milestones) {
      if (p.status !== "Active" || m.owner !== actor || m.status !== "Assigned")
        continue;
      const remaining = (Date.parse(m.due) - Date.parse(today)) / 86400000;
      if (remaining < 0 || remaining > lead) continue;
      notices.push({
        key: "checkpoint-" + m.id + "-" + m.due,
        assignment: p.id + " · " + m.title,
        recipient: actor,
        kind: "board",
        due: m.due,
        day: -remaining,
        scheduled: today,
        attempts: 0,
        next: today,
        delivered: today,
        status: "Delivered",
        closed: null,
        subject: remaining === 0 ? "Due today" : "Reminder",
      });
    }
  return notices;
}
