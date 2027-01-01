import {withChairSignatory} from "./signatory";
import assert from "node:assert/strict";
import test from "node:test";
import {
  apply,
  project,
  seed,
  reportsTo,
  type State,
} from "../packages/shared";
import { queueItems } from "../packages/shared/action-queue";
import { presentationSeed } from "../modules/returns/presentation";
import { applyDepartmentUpdate } from "../apps/api/department-returns";

const inbox = (s: State, actor: string) =>
  queueItems(project(s, actor), actor).filter(
    (i) => i.owner === actor && i.status !== "Completed",
  );
const receives = (s: State, actor: string, id: string) =>
  inbox(s, actor).some((i) => i.id === id);

test("Chiefs report to their own manager and director portfolios stay separate", () => {
  for (const unit of ["ebt-radio", "ebt-tv", "ebt-ob", "it"]) {
    assert.equal(reportsTo(unit + "-chief")?.id, unit + "-manager");
  }
  assert.equal(reportsTo("radio-services-head")?.id, "director-radio-services");
  assert.equal(reportsTo("ebt-radio-manager")?.id, "oversea");
  assert.equal(reportsTo("director-radio-services")?.id, "coo");
  assert.equal(reportsTo("coo")?.id, "ceo");
});

for (const [name, change] of [
  ["API", applyDepartmentUpdate],
  ["offline", apply],
] as const) {
  test(
    name +
      " routes an engineering assignment to its chief, manager and M&E reviewer",
    async () => {
      let s = presentationSeed();
      const id = "RET-3";
      assert(receives(s, "ebt-ob-chief", "assignment/" + id));
      assert(!receives(s, "ebt-tv-chief", "assignment/" + id));
      s = await change(s, "ebt-ob-chief", {
        type: "departmentUpdate",
        op: "submit",
        id,
        results: "Both vehicles tested.",
        evidence: "GRV-03",
      });
      assert(!receives(s, "ebt-ob-chief", "assignment/" + id));
      assert(receives(s, "ebt-ob-manager", "return/" + id));
      s = await change(s, "ebt-ob-manager", {
        type: "departmentUpdate",
        op: "review",
        id,
        accept: true,
        note: "Both logs signed.",
      });
      assert(!receives(s, "ebt-ob-manager", "return/" + id));
      assert(receives(s, "reviewer", "return/" + id));
    },
  );
  test(
    name +
      " routes a departmental escalation through its director to COO and clears it on decision",
    async () => {
      let s = await change(seed(), "manager", {
        type: "departmentUpdate",
        op: "request",
        department: "Radio Services",
        period: "2026-07",
        due: "2026-07-10",
        title: "Regional coverage",
        instructions: "Check coverage.",
      });
      const id = "RET-1";
      const submit = (actor: string, op: string, fields: object) =>
        change(s, actor, { type: "departmentUpdate", op, id, ...fields });
      await assert.rejects(async () =>
        submit("radio-services-head", "escalate", {
          recipient: "director-finance",
          note: "Wrong department.",
        }),
      );
      s = await submit("radio-services-head", "escalate", {
        recipient: "director-radio-services",
        note: "Operating decision needed.",
      });
      assert(receives(s, "director-radio-services", "escalation/" + id));
      assert(!receives(s, "director-finance", "escalation/" + id));
      assert(project(s, "coo").reporting?.requests.some(request => request.id === id));
      assert(!receives(s, "coo", "escalation/" + id));
      s = await submit("director-radio-services", "escalate", {
        recipient: "coo",
        note: "Cross-department resources required.",
      });
      assert(!receives(s, "director-radio-services", "escalation/" + id));
      assert(receives(s, "coo", "escalation/" + id));
      await assert.rejects(async () =>
        submit("director-radio-services", "decideEscalation", {
          note: "Stale decision.",
        }),
      );
      s = await submit("coo", "decideEscalation", {
        note: "Resource transfer approved.",
      });
      assert(!receives(s, "coo", "escalation/" + id));
      assert.equal(
        s.reporting!.requests[0].escalations!.at(-1)?.decision?.by,
        "coo",
      );
      assert.equal(s.reporting!.requests[0].status, "Requested");
    },
  );
}
test("only the Board Chair receives the closure decision before Secretariat records the closing minute", () => {
  let s = withChairSignatory(presentationSeed());
  const card = inbox(s, "chair").find(
    (i) => i.target?.label === "Decide closure",
  )!;
  assert(card);
  const id = card.target!.id;
  assert(!receives(s, "coo", card.id));
  assert.throws(() =>
    apply(s, "coo", {
      type: "board",
      op: "close",
      id,
      note: "Approve closure.",
    }),
  );
  s = apply(s, "chair", {
    type: "board",
    op: "close",
    id,
    note: "Approved after evidence review.",
  });
  assert(!receives(s, "chair", card.id));
  assert(receives(s, "secretary", card.id));
  s = apply(s, "secretary", {
    type: "board",
    op: "recordClosure",
    id,
    reference: "Minute 14",
    note: "Resolution closed.",
  });
  assert(!receives(s, "secretary", card.id));
});
test("a named executive can decide an arising matter escalation without closing the incident", () => {
  let s = presentationSeed();
  const issue = s.portfolio!.issues.find((i) => i.status === "In progress")!;
  const id = issue.id,
    card = "escalation/" + id;
  s = apply(s, issue.owner, {
    type: "portfolio",
    op: "escalate",
    id,
    recipient: "coo",
    note: "Additional transport required.",
  });
  assert(receives(s, "coo", card));
  assert(!receives(s, "chair", card));
  assert.throws(() =>
    apply(s, "chair", {
      type: "portfolio",
      op: "decideEscalation",
      id,
      note: "Wrong recipient.",
    }),
  );
  s = apply(s, "coo", {
    type: "portfolio",
    op: "decideEscalation",
    id,
    note: "Vehicle authorised.",
  });
  assert(!receives(s, "coo", card));
  assert.equal(
    s.portfolio!.issues.find((i) => i.id === id)?.status,
    "In progress",
  );
});
