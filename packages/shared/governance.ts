import { periodSchema } from "./reporting-period";
import { z } from "zod";
import type { EvidenceFile } from "./evidence";
import type { State } from "./index";
import { check, ensure, roster, isHead, namedStaffEmail } from "./identity";
import { initialQueue } from "./action-queue";
import {
  metrics,
  score,
  type Period,
  rating,
  thresholds,
  executiveScorecard,
  bounds,
} from "./performance";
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
  user_id: z.string().nullable().optional(),
  scope_departments: z.array(z.string().min(1)).max(40).optional(),
});
const decisionSchema = z.object({
  date: z.iso.date(),
  forum: z.enum(forums),
  meeting: text,
  title: text,
  minutes: z.string().trim().min(1).max(6000),
  owner: text,
  readers: z.array(text).max(100).optional(),
  owners: z.array(text).max(40).optional(),
  signoff: z.enum(["chair", "secretary"]).optional(),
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
  allowed_actions?: string[];
  closed: boolean;
  queued?: boolean;
  evidence?: EvidenceFile[];
};
export type Pack = {
  id: string;
  title: string;
  template: (typeof templates)[number];
  period: Period;
  by: string;
  at: string;
  approved: boolean;
  version?: number;
  evidence_actors?: string[];
  approved_by?: string;
  approved_at?: string;
  allowed_actions?: string[];
  rows: string[][];
};
export type Audit = {
  timestamp?: string;
  actor_id?: string;
  entity_id?: string;
  transaction_id?: string;
  actor_role_at_time?: string;
  entity_type?: string;
  changed_values?: unknown;
  evidence_ref?: string;
  at: string;
  by: string;
  action: string;
  code: string;
  note: string;
};
type Governance = {
  login_accounts?: string[];
  allowed_actions?: string[];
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
  const rows = new Map<string, Staff>(
    Object.values(roster).map((p) => [
      p.id,
      {
        id: p.id,
        user_id: p.id,
        name: p.name,
        email: namedStaffEmail(p.id) ?? "",
        title: p.role,
        dept: p.dept,
        role: defaultRole(p.id),
        active: true,
      },
    ]),
  );
  for (const p of g.staff) {
    const placeholder = !p.email || p.email.endsWith("@zbc-uat.example");
    const email = namedStaffEmail(p.id);
    rows.set(p.id, { ...p, ...(placeholder && email ? { name: roster[p.id].name, email } : {}), user_id: loginId(p) });
  }
  return [...rows.values()]
    .map((p) => ({
      ...p,
      user_id: g.login_accounts?.includes(p.id) ? p.id : null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
function loginId(p: Staff) {
  return Object.hasOwn(roster, p.id) ? p.id : null;
}
export function actorRole(g: Governance, actor: string) {
  return g.staff.find((s) => loginId(s) === actor)?.role ?? defaultRole(actor);
}
export function accountActive(g: Governance, actor: string) {
  return (
    Object.hasOwn(roster, actor) &&
    !g.staff.some((s) => loginId(s) === actor && !s.active)
  );
}
export function policy(
  g: Governance,
  role: Staff["role"],
  right: (typeof rights)[number],
) {
  if (role === "Executive Viewer" && right !== "View") return false;
  if (
    role === "Project Owner" &&
    ["Verify Checkpoints", "Approve Board Packs", "Manage Settings"].includes(
      right,
    )
  )
    return false;
  return (
    g.rules[role + "|" + right] ??
    (role === roles[0] ||
      right === "View" ||
      (role === roles[2] && right === "Create/Edit") ||
      (role === roles[3] && right === "Verify Checkpoints"))
  );
}
export function allowed(
  g: Governance,
  actor: string,
  right: (typeof rights)[number],
) {
  return accountActive(g, actor) && policy(g, actorRole(g, actor), right);
}
export function canPerformAction(
  g: Governance,
  actor: string,
  action: string,
  resource?: {
    by?: string;
    owner?: string;
    department?: string;
    approved?: boolean;
    evidence_actors?: string[];
  },
) {
  if (!allowed(g, actor, "View")) return false;
  const role = actorRole(g, actor);
  if (action === "generatePack")
    return role === "M&E Admin" && allowed(g, actor, "Create/Edit");
  if (action === "readPack")
    return (
      !!resource &&
      (role === "Executive Viewer"
        ? !!resource.approved
        : resource.by === actor || role === "M&E Admin" || actor === "auditor")
    );
  if (action === "read") return true;
  if (role === "Executive Viewer") return false;
  if (action === "approvePack")
    return (
      !!resource &&
      !resource.approved &&
      allowed(g, actor, "Approve Board Packs") &&
      !!resource.evidence_actors &&
      [resource.by, ...resource.evidence_actors].every(
        (id) => !id || roster[id]?.person !== roster[actor]?.person,
      )
    );
  if (action === "verify" || action === "measure") {
    const staff = g.staff.find((p) => p.id === actor);
    const department =
      resource?.department ??
      roster[resource?.owner ?? ""]?.dept ??
      "Corporate";
    const scoped =
      role === "M&E Admin" ||
      (staff?.scope_departments
        ? staff.scope_departments.includes(department)
        : roster[actor]?.dept === "Corporate" ||
          roster[actor]?.dept === department);
    if (action === "measure")
      return (
        allowed(g, actor, "Manage Settings") ||
        (resource?.owner === actor && allowed(g, actor, "Create/Edit")) ||
        (scoped && allowed(g, actor, "Verify Checkpoints"))
      );
    return (
      !!resource?.owner &&
      roster[resource.owner]?.person !== roster[actor]?.person &&
      scoped &&
      allowed(g, actor, "Verify Checkpoints")
    );
  }
  if (action === "settings") return allowed(g, actor, "Manage Settings");
  if (action === "submit")
    return resource?.owner === actor && allowed(g, actor, "Create/Edit");
  return action === "edit" && allowed(g, actor, "Create/Edit");
}
const oversight = (actor: string) =>
  ["manager", "admin", "ceo", "chair", "auditor"].includes(actor);
export function govScope(state: State, actor: string): Governance {
  const g = state.governance ?? emptyGov(),
    view = allowed(g, actor, "View");
  let boardIds: Set<string> | undefined;
  return {
    ...g,
    allowed_actions: [
      "read",
      ...(canPerformAction(g, actor, "generatePack") ? ["generatePack"] : []),
      ...(view && actorRole(g, actor) !== "Executive Viewer"
        ? ["directory", "audit"]
        : []),
      ...(allowed(g, actor, "Manage Settings") ? ["settings"] : []),
    ],
    staff:
      (view && actorRole(g, actor) !== "Executive Viewer") ||
      allowed(g, actor, "Manage Settings")
        ? g.staff
        : g.staff.filter((p) => p.id === actor),
    packs: view
      ? g.packs
          .filter((p) => canPerformAction(g, actor, "readPack", p))
          .map((p) => ({
            ...p,
            allowed_actions: [
              "download",
              ...(canPerformAction(g, actor, "approvePack", p)
                ? ["approve"]
                : []),
            ],
          }))
      : [],
    decisions: view
      ? g.decisions
          .filter(
            (d) =>
              d.owner === actor ||
              d.owners?.includes(actor) ||
              d.by === actor ||
              (d.readers
                ? d.readers.includes(actor)
                : canReadMeetingPacks(actor)),
          )
          .map((d) => {
            const complete = mandatesComplete(state, d),
              closed = d.closed || (!d.signoff && complete);
            const edit =
              !closed &&
              canPerformAction(g, actor, "edit") &&
              [
                d.owner,
                d.by,
                d.signoff,
                ...(d.owners ?? []),
                "manager",
                "admin",
              ].includes(actor);
            return {
              ...d,
              ...(actorRole(g, actor) === "Executive Viewer"
                ? { minutes: "Restricted minutes", evidence: [] }
                : {}),
              closed,
              allowed_actions: [
                "read",
                ...(edit && !d.queued ? ["queue"] : []),
                ...(edit && complete && (!d.signoff || d.signoff === actor)
                  ? ["close"]
                  : []),
                ...(edit && [d.owner, ...(d.owners ?? [])].includes(actor)
                  ? ["decisionEvidence"]
                  : []),
              ],
            };
          })
      : [],
    audit:
      view && actorRole(g, actor) !== "Executive Viewer"
        ? g.audit
            .filter((e) => {
              if (
                e.entity_type === "board" &&
                !(boardIds ??= new Set(
                  boardScope(state, actor).map((m) => m.id),
                )).has(e.code)
              )
                return false;
              if (
                e.entity_type === "meetingMinutes" &&
                !["secretary", "manager", "reviewer"].includes(actor)
              )
                return false;
              return e.by === actor || oversight(actor);
            })
            .map((e) =>
              e.by === actor || ["manager", "auditor"].includes(actor)
                ? e
                : { ...e, changed_values: undefined },
            )
        : [],
  };
}
export function mandatesComplete(s: State, d: Decision) {
  return [...new Set([d.owner, ...(d.owners ?? [])])].every((owner) =>
    s.queue?.some(
      (q) => q.id === mandateId(d, owner) && q.status === "Completed",
    ),
  );
}
const mandateId = (d: Decision, owner: string) =>
  "governance-" + d.id + (owner === d.owner ? "" : "/" + owner);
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
          : value >= thresholds(s, period).on
            ? "On Track"
            : value >= thresholds(s, period).risk
              ? "At Risk"
              : "Off Track",
        rows.filter((k) => k.verified).length + " verified KPIs",
      ];
    };
    const composite = (title: string, chair: boolean) => {
      const { overall } = executiveScorecard(kpis, chair);
      return [
        title,
        overall === null ? "Awaiting data" : overall.toFixed(1) + "%",
        rating(overall, thresholds(s, period)),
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
      composite("Verified project attainment · CEO weights", false),
      composite("Verified project attainment · Board Chair weights", true),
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
    period: periodSchema,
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
      c.data.user_id = loginId(c.data);
      const prior = g.staff.find((p) => p.id === c.data.id);
      g.staff = [
        ...g.staff.filter((p) => p.id !== c.data.id),
        { ...prior, ...c.data },
      ];
      code = c.data.id;
    }
  } else if (c.op === "pack") {
    check(canPerformAction(g, actor, "generatePack"));
    ensure(c.template !== templates[2], "Capture executive contract assessments in Executive Scorecards.");
    ensure(!g.packs.some((p) => p.id === c.id), "Pack already exists.");
    const kpis = metrics(s, c.period);
    const scope = portfolioScope(s, actor);
    const evidenceActors = new Set(
      (s.measurements ?? [])
        .filter((m) => m.period === c.period && m.approved_by)
        .map((m) => m.by),
    );
    for (const project of scope.projects) {
      const included =
        kpis.some((k) => k.projectId === project.id) ||
        (project.start <= bounds(c.period)[1] &&
          project.end >= bounds(c.period)[0]);
      if (included) {
        for (const m of project.milestones)
          if (m.status === "Verified") evidenceActors.add(m.owner);
        for (const event of project.history)
          if (event.file || event.files?.length) evidenceActors.add(event.by);
      }
    }
    for (const issue of scope.issues)
      if (
        issue.opened <= bounds(c.period)[1] &&
        (!issue.resolved || issue.resolved >= bounds(c.period)[0])
      )
        for (const event of issue.history)
          if (event.file) evidenceActors.add(event.by);
    g.packs.unshift({
      ...c,
      by: actor,
      at,
      approved: false,
      version:
        1 +
        Math.max(
          0,
          ...g.packs
            .filter((p) => p.period === c.period && p.template === c.template)
            .map((p) => p.version ?? 1),
        ),
      evidence_actors: [...evidenceActors],
      rows: [
        ...templates.flatMap((t) => [[t === templates[2] ? "Verified project performance" : t], ...packRows(s, actor, t, c.period)]),
        ["Indicator", "Actual", "Unit", "Target", "Attainment", "RAG"],
        ...kpis.map((k) => [
          k.name,
          String(k.actual ?? "Awaiting data"),
          k.unit,
          String(k.target),
          String(score([k]) ?? "Awaiting data"),
          rating(score([k]), thresholds(s, c.period)),
        ]),
      ],
    });
    code = c.id;
  } else if (c.op === "approve") {
    const p = g.packs.find((p) => p.id === c.id);
    check(p && canPerformAction(g, actor, "approvePack", p));
    p.approved = true;
    p.approved_by = actor;
    p.approved_at = at;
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
    check(
      [c.data.owner, ...(c.data.owners ?? [])].every((id) =>
        Object.hasOwn(roster, id),
      ),
    );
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
      String(
        1 +
          Math.max(
            0,
            ...g.decisions
              .filter((d) =>
                d.id.startsWith("BRD-" + c.data.date.slice(0, 4) + "-"),
              )
              .map((d) => Number(d.id.split("-").at(-1)) || 0),
          ),
      ).padStart(2, "0");
    g.decisions.push({ ...c.data, id: code, by: actor, closed: false });
  } else {
    const d = g.decisions.find((d) => d.id === c.id);
    check(
      d &&
        allowed(g, actor, "Create/Edit") &&
        (actor === d.by ||
          actor === d.owner ||
          d.owners?.includes(actor) ||
          d.signoff === actor ||
          actor === "manager" ||
          actor === "admin"),
    );
    code = d.id;
    if (c.op === "decisionEvidence") {
      check(
        (actor === d.owner || d.owners?.includes(actor)) && file && !d.closed,
      );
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
    const queue = (s.queue ??= initialQueue());
    if (c.op === "queue") {
      const owners = [...new Set([d.owner, ...(d.owners ?? [])])].filter(
        (owner) => !queue.some((q) => q.id === mandateId(d, owner)),
      );
      if (!owners.length) return;
      ensure(!d.closed, "Resolution is closed.");
      d.queued = true;
      for (const owner of owners)
        queue.push({
          id: mandateId(d, owner),
          code: d.id,
          category: "Board decision",
          owner,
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
      ensure(mandatesComplete(s, d), "All mandates must be verified first.");
      check(!d.signoff || d.signoff === actor);
      d.closed = true;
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
