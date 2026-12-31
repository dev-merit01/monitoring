import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { apply, project } from "../packages/shared";
import { presentationSeed } from "../modules/returns/presentation";
import { templates } from "../packages/shared/governance";
import { visibleEvidence } from "../packages/shared/evidence";

test("archive snapshots survive reload, restrict visibility and independent approval", () => {
  let s = presentationSeed();
  const id = randomUUID(),
    c = {
      type: "governance",
      op: "pack",
      id,
      period: "Q4 2026",
      template: templates[0],
      title: "Quarterly results",
    };
  s = apply(s, "manager", c);
  const original = JSON.stringify(s.governance!.packs[0].rows);
  assert.throws(() =>
    apply(s, "manager", { type: "governance", op: "approve", id }),
  );
  assert.throws(()=>apply(s, "chair", { type: "governance", op: "approve", id }));
  s = apply(s, "admin", { type: "governance", op: "approve", id });
  assert.equal(project(s, "digital").governance!.packs.length, 0);
  assert.equal(project(s, "manager").governance!.packs[0].approved, true);
  assert.equal(JSON.stringify(s.governance!.packs[0].rows), original);
});
test("resolution assignments are idempotent, evidence is scoped, and completion follows the queue", () => {
  let s = apply(presentationSeed(), "manager", {
    type: "governance",
    op: "decision",
    data: {
      date: "2027-01-14",
      due: "2027-01-31",
      forum: "Executive Management",
      meeting: "January operations",
      title: "Verify studio readiness",
      minutes: "Commission both studios and present signed evidence.",
      owner: "digital",
      link: "",
    },
  });
  const id = s.governance!.decisions[0].id,
    route = { type: "governance", op: "queue", id };
  s = apply(s, "manager", route);
  assert.deepEqual(apply(s,"manager",route),s);
  assert.equal(s.queue!.filter((i) => i.code === id).length, 1);
  const file = { name: "verified.pdf", digest: "a".repeat(64), size: 256 };
  const attach = { type: "governance", op: "decisionEvidence", id };
  assert.throws(() => apply(s, "finance", attach, file));
  s = apply(s, "digital", attach, file);
  assert.equal(
    visibleEvidence(project(s, "digital"), file.digest)?.name,
    file.name,
  );
  assert.equal(visibleEvidence(project(s, "finance"), file.digest), undefined);
  s = apply(s, "digital", {
    type: "queueDecision",
    id: "governance-" + id,
    decision: "Verify",
    notes: "Implementation verified.",
    reference: "GRV",
  });
  assert.equal(project(s, "manager").governance!.decisions[0].closed, true);
});
test("settings enforce administration and ordered thresholds", () => {
  const s = presentationSeed(),
    c = {
      type: "governance",
      op: "config",
      data: { on: 85, risk: 60, year: 2028, lead: 4 },
    };
  assert.throws(() => apply(s, "digital", c));
  assert.throws(() =>
    apply(s, "manager", { ...c, data: { ...c.data, risk: 90 } }),
  );
  assert.equal(apply(s, "manager", c).governance!.config.year, 2028);
});
