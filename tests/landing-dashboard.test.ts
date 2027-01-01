import assert from "node:assert/strict";
import test from "node:test";
import { project, seed } from "../packages/shared";
import { seedActivities } from "../modules/portfolio/demo";
import { shiftDay, weekStart } from "../packages/shared/landing-dashboard";

test("enterprise aggregates preserve restricted records and personal dashboards isolate milestones", () => {
  const s = seedActivities(seed());
  const first = s.portfolio!.projects[0];
  first.milestones[0].owner = "ebt-radio-owner";
  first.milestones[0].status = "Assigned";
  first.milestones[1].status = "Submitted";
  first.milestones[1].owner = "ebt-tv-chief";
  const ceo = project(s, "ceo");
  assert.equal(ceo.portfolio, undefined);
  assert.equal(ceo.landing!.mode, "executive");
  assert.equal(
    ceo.landing!.kpis[1].value,
    String(s.portfolio!.projects.filter((p) => p.status === "Active").length),
  );
  assert.equal(ceo.landing!.canCreate, false);
  const staff = project(s, "ebt-radio-owner").landing!;
  assert.equal(staff.mode, "personal");
  assert(
    staff.checkpoints.some(
      (m) => m.record === first.id + "/" + first.milestones[0].id,
    ),
  );
  assert(
    !staff.checkpoints.some(
      (m) => m.record === first.id + "/" + first.milestones[1].id,
    ),
  );
  assert.equal(staff.canCreate, false);
  const station = project(s, "radio-zimbabwe-manager").landing!;
  assert.equal(station.mode, "unit");
  assert.equal(station.canCreate, true);
  assert(!station.checkpoints.some((m) => m.record.startsWith(first.id + "/")));
  const me = project(s, "manager").landing!;
  assert(
    me.queue.some(
      (m) =>
        m.record === first.id + "/" + first.milestones[1].id &&
        m.status === "Verification Due",
    ),
  );
  assert.equal(weekStart("2027-01-01"), "2026-12-28");
  assert.equal(shiftDay("2026-12-28", 6), "2027-01-03");
});
