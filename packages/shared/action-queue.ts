import { returnAssignments } from "../../modules/returns/my-work";
import { supervises } from "../../modules/portfolio/workflow";
import { z } from "zod";
import { check, ensure, identity } from "./identity";
import type { State } from "./index";

export type Decision = "Resolve" | "Approve" | "Verify" | "Return" | "Resubmit";
export type QueueEvent = {
  actor: string;
  at: string;
  action: string;
  note: string;
  reference?: string;
};
export type ActionItem = {
  id: string;
  code: string;
  category: "Arising Matter" | "M&E Verification" | "Proposal Approval";
  title: string;
  context: string;
  station: string;
  owner: string;
  submitter: string;
  due: string;
  created: string;
  status:
    | "Overdue"
    | "Pending Verification"
    | "Pending Approval"
    | "Upcoming"
    | "Returned"
    | "Completed";
  files: { name: string; digest?: string }[];
  history: QueueEvent[];
  record?: {
    id: string;
    milestone?: string;
    reporting?: boolean;
    weighted?: boolean;
  };
};

export function initialQueue(): ActionItem[] {
  const base = {
    owner: "manager",
    created: "2026-07-06",
    files: [],
    history: [],
  };
  return [
    {
      ...base,
      history: [],
      id: "demo-spares",
      code: "RET-1",
      category: "Arising Matter",
      title: "Studio spares delivery — Follow up on overdue response",
      context: "Assigned by Engineering",
      station: "Montrose Studios, Bulawayo",
      submitter: "ebt-tv-manager",
      due: "2026-07-07",
      status: "Overdue",
    },
    {
      ...base,
      history: [],
      id: "demo-compliance",
      code: "RBM-4",
      category: "M&E Verification",
      title: "Verify Evidence: Compliance integration (33.3% weight)",
      context:
        "Submitted by Tsitsi Matanda · Automated Radio & TV Licence Verification Portal",
      station: "Pockets Hill, Harare",
      submitter: "finance-head",
      due: "2026-07-08",
      status: "Pending Verification",
      files: [
        { name: "Goods received voucher (GRV)" },
        { name: "Integration logs" },
      ],
    },
    {
      ...base,
      history: [],
      id: "demo-studio",
      code: "PRJ-0001",
      category: "Proposal Approval",
      title: "Executive Authorization: Studio B ($344 CapEx)",
      context: "Submitted by Takudzwa Chiwese",
      station: "Pockets Hill, Harare",
      submitter: "digital",
      due: "2026-07-10",
      status: "Pending Approval",
    },
    {
      ...base,
      history: [],
      id: "demo-pack",
      code: "RBM-1",
      category: "M&E Verification",
      title: "Verify Q4 Studio Digitization Evidence Pack",
      context:
        "Submitted by Farai Ncube · Pockets Hill Digitization & HD Upgrade",
      station: "Pockets Hill, Harare",
      submitter: "ebt-tv-manager",
      due: "2026-07-13",
      status: "Upcoming",
      files: [
        { name: "Studio acceptance checklist" },
        { name: "Equipment handover" },
        { name: "Broadcast test log" },
      ],
    },
  ];
}
const input = z.object({
  type: z.literal("queueDecision"),
  id: z.string(),
  decision: z.enum(["Approve", "Verify", "Return", "Resolve", "Resubmit"]),
  notes: z.string().trim().max(2000),
  reference: z.string().trim().max(500),
});
export function queueDecision(state: State, actor: string, raw: unknown) {
  const c = input.parse(raw);
  const items = (state.queue ??= initialQueue());
  const item = items.find((a) => a.id === c.id);
  check(item && item.owner === actor);
  ensure(
    item.status !== "Completed",
    "This action has already been completed.",
  );
  const allowed = decisions(item);
  ensure(allowed.includes(c.decision), "This decision is unavailable.");
  ensure(
    !["Resolve", "Return", "Resubmit"].includes(c.decision) ||
      c.notes.length > 0,
    "Enter the required notes.",
  );
  ensure(
    c.decision !== "Resolve" || c.reference.length > 0,
    "Enter an evidence reference.",
  );
  item.history.push({
    actor,
    at: new Date().toISOString(),
    action: c.decision,
    note: c.notes,
    reference: c.reference,
  });
  if (c.decision === "Return") {
    item.status = "Returned";
    item.owner = item.submitter;
  } else if (c.decision === "Resubmit") {
    item.status = "Pending Verification";
    item.owner = "manager";
  } else item.status = "Completed";
}
export function decisions(item: ActionItem): Decision[] {
  if (item.status === "Completed") return [];
  if (item.status === "Returned") return ["Resubmit"];
  if (item.category === "Proposal Approval") return ["Approve"];
  if (item.category === "Arising Matter") return ["Resolve"];
  return ["Verify", "Return"];
}
export function visibleQueue(state: State, actor: string) {
  return (state.queue ?? initialQueue()).filter(
    (i) => i.owner === actor || i.history.some((e) => e.actor === actor),
  );
}
export function queueItems(state: State, actor: string): ActionItem[] {
  const items = [...visibleQueue(state, actor)];
  const requests = state.reporting?.requests ?? [];
  const assignments = returnAssignments(requests, actor, state.date);
  for (const r of requests) {
    const task = assignments.find((a) => a.id === r.id)?.task;
    const follow = task === "Follow up on overdue response";
    const demo = items.findIndex(
      (i) =>
        i.id === "demo-spares" &&
        r.id === i.code &&
        r.title === "Studio spares delivery",
    );
    if (demo >= 0) items.splice(demo, 1);
    if (!follow && task !== "Review submission" && task !== "Verify submission")
      continue;
    const last = r.attempts.at(-1);
    const history = (r.followUps ?? []).map((e) => ({
      actor: e.by,
      at: e.timestamp || e.date,
      action: "Follow-up recorded",
      note: e.note,
    }));
    const closed = follow && !!r.followUps?.some((f) => f.timestamp);
    items.push({
      id: "return/" + r.id,
      code: r.id,
      category: follow ? "Arising Matter" : "M&E Verification",
      title: r.title + " — " + task,
      context: follow
        ? r.id === "RET-1" && r.title === "Studio spares delivery"
          ? "Assigned by Engineering"
          : r.department
        : "Submitted by " + identity(last!.by).name,
      station:
        r.id === "RET-1" && r.title === "Studio spares delivery"
          ? "Montrose Studios, Bulawayo"
          : r.department,
      owner: actor,
      submitter: last?.by ?? r.by,
      due: r.due,
      created: r.date,
      status: closed
        ? "Completed"
        : follow
          ? "Overdue"
          : "Pending Verification",
      files: r.attempts.flatMap((a) => (a.file ? [a.file] : [])),
      record: { id: r.id, reporting: true },
      history,
    });
  }
  for (const issue of state.portfolio?.issues ?? []) {
    if (
      issue.status !== "Awaiting verification" ||
      !supervises(actor, issue.owner) ||
      identity(issue.owner).person === identity(actor).person
    )
      continue;
    items.push({
      id: "issue/" + issue.id,
      code: issue.id,
      category: "Arising Matter",
      title: issue.title,
      context: "Submitted by " + identity(issue.owner).name,
      station: issue.site || issue.province || "National",
      owner: actor,
      submitter: issue.owner,
      due: issue.due,
      created: issue.opened,
      status: "Pending Verification",
      record: { id: issue.id },
      files: issue.history.flatMap((h) => (h.file ? [h.file] : [])),
      history: issue.history.map((h) => ({
        actor: h.by,
        at: h.timestamp || h.date,
        action: h.action,
        note: h.note,
      })),
    });
  }
  for (const p of state.portfolio?.projects ?? []) {
    const base = {
      code: p.id,
      station: p.sites || p.province || "National",
      owner: actor,
      created: p.history[0]?.date || p.start,
      history: p.history.map((h) => ({
        actor: h.by,
        at: h.timestamp || h.date,
        action: h.action,
        note: h.note,
      })),
      files: [],
    };
    if (p.sponsor === actor) {
      const demo = items.findIndex(
        (i) =>
          i.id === "demo-studio" && p.title.trim().toLowerCase() === "studio b",
      );
      if (demo >= 0) items.splice(demo, 1);
    }
    if (p.status === "Proposed" && p.sponsor === actor) {
      items.push({
        ...base,
        id: "project/" + p.id,
        category: "Proposal Approval",
        title:
          "Executive Authorization: " + p.title + " ($" + p.budget + " CapEx)",
        context: "Submitted by " + identity(p.author).name,
        submitter: p.author,
        status: "Pending Approval",
        due: p.start,
        record: { id: p.id },
      });
    }
    for (const m of p.milestones) {
      const returned =
        m.status === "Assigned" && m.returned && m.owner === actor;
      if (
        p.status !== "Active" ||
        (!returned &&
          (m.status !== "Submitted" ||
            actor !== "manager" ||
            m.owner === actor))
      )
        continue;
      items.push({
        ...base,
        id: "milestone/" + p.id + "/" + m.id,
        category: "M&E Verification",
        title: m.title,
        context: "Submitted by " + identity(m.owner).name + " · " + p.title,
        submitter: m.owner,
        due: m.due,
        status: returned ? "Returned" : "Pending Verification",
        record: { id: p.id, milestone: m.id, weighted: p.weighted },
        files: p.history
          .filter((h) => h.milestones?.includes(m.id))
          .flatMap((h) => h.files ?? (h.file ? [h.file] : [])),
      });
    }
  }
  return items;
}

export function decisionHistory(state: State, actor: string) {
  const entries: (QueueEvent & { title: string })[] = [];
  for (const item of visibleQueue(state, actor)) {
    for (const e of item.history)
      if (e.actor === actor) entries.push({ ...e, title: item.title });
  }
  for (const r of state.reporting?.requests ?? []) {
    for (const f of r.followUps ?? [])
      if (f.by === actor)
        entries.push({
          title: r.title,
          action: "Follow-up recorded",
          actor,
          at: f.timestamp || f.date,
          note: f.note,
        });
    for (const attempt of r.attempts)
      for (const review of [attempt.review, attempt.managerReview]) {
        if (review?.by === actor)
          entries.push({
            title: r.title,
            action: review.accept ? "Verify" : "Return",
            actor,
            at: review.timestamp || review.date,
            note: review.note,
          });
      }
  }
  for (const rec of [
    ...(state.portfolio?.projects ?? []),
    ...(state.portfolio?.issues ?? []),
  ]) {
    for (const e of rec.history)
      if (
        e.by === actor &&
        [
          "verify",
          "approve",
          "revise",
          "resolve",
          "submitProgress",
          "deliver",
        ].includes(e.action)
      )
        entries.push({
          title: rec.title,
          action: e.action,
          actor,
          at: e.timestamp || e.date,
          note: e.note,
        });
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}
