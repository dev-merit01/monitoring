import test from "node:test";
import assert from "node:assert/strict";
import { connect, migrate, Store } from "../packages/db";
import { apply, project, seed, type State } from "../packages/shared";
import {
  metrics,
  score,
  attainment,
  thresholds,
  freezePeriods,
} from "../packages/shared/performance";
import { seedPilot } from "../packages/shared/pilot";
import { templates } from "../packages/shared/governance";
import { refreshReminders } from "../packages/shared/checkpoint-reminders";

test("concurrent checkpoint review credits a bound KPI once and archives an independently approved snapshot", async (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2027-01-29T12:00:00Z"),
  });
  const db = await connect({ dir: "memory://" });
  try {
    await migrate(db);
    const store = new Store<State>(db);
    await store.seed(() => seedPilot(seed()));
    await store.initializeSearch();
    async function run(
      actor: string,
      command: Record<string, unknown>,
      file?: { name: string; size: number; digest: string },
    ) {
      const old = await store.read();
      return store.change(old.revision, actor, String(command.type), (s) =>
        apply(s, actor, command, file),
      );
    }
    const id = "RBM-1",
      milestone = id + "-M3",
      digest = "b".repeat(64);
    const submit = await run(
      "ebt-tv-manager",
      {
        type: "portfolio",
        op: "submitProgress",
        id,
        milestones: [milestone],
        note: "Signed studio acceptance",
        expenditure: 0,
      },
      { name: "acceptance.pdf", size: 100, digest },
    );
    assert.ok(
      submit.state.checkpointReminders?.some(
        (r) => r.checkpoint === milestone && !r.closed,
      ),
    );
    const verify = {
      type: "portfolio",
      op: "verify",
      id,
      milestone,
      note: "Checked signed evidence",
    };
    const attempts = await Promise.allSettled(
      ["reviewer", "manager"].map((actor) =>
        store.change(submit.revision, actor, "portfolio", (s) =>
          apply(s, actor, verify),
        ),
      ),
    );
    assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
    const { state } = await store.read();
    assert.equal(
      metrics(state, "Q1 2027").find((k) => k.id === "PILOT-HD")?.actual,
      75,
    );
    assert.equal(
      metrics(state, "Q1 2027").find((k) => k.id === "KPI-3")?.actual,
      null,
    );
    assert.equal(
      score(metrics(state, "Q1 2027").filter((k) => k.pillar === 0)),
      75,
    );
    assert.ok(
      state.checkpointReminders?.find((r) => r.checkpoint === milestone)
        ?.closed,
    );
    const audit = state.governance!.audit.filter(
      (e) => e.action === "Checkpoint Verified",
    );
    assert.equal(audit.length, 1);
    assert.equal(audit[0].evidence_ref, digest);
    assert.ok(audit[0].transaction_id);
    const pack = crypto.randomUUID();
    await run("manager", {
      type: "governance",
      op: "pack",
      id: pack,
      period: "Q1 2027",
      template: templates[0],
      title: "Q1 Board pack",
    });
    assert.equal(
      project((await store.read()).state, "ceo").governance!.packs.length,
      0,
    );
    await assert.rejects(
      run("manager", { type: "governance", op: "approve", id: pack }),
    );
    await run("admin", { type: "governance", op: "approve", id: pack });
    const archive = project((await store.read()).state, "ceo").governance!
      .packs[0];
    assert.equal(archive.approved_by, "admin");
    assert.equal(archive.version, 1);
    assert.ok(
      archive.rows.some((row) =>
        row.includes("Pockets Hill verified physical completion"),
      ),
    );
    assert.equal((await store.search("reviewer", "RBM-1"))[0]?.code, id);
    assert.equal((await store.search("ceo", "RBM-1")).length, 0);
  } finally {
    await db.close();
  }
});

test("duplicate pushes, partial mandate verification and required secretariat sign-off", () => {
  let s = seedPilot(seed());
  const id = "BRD-2027-04",
    queue = { type: "governance", op: "queue", id };
  s = apply(s, "manager", queue);
  assert.deepEqual(apply(s, "manager", queue), s);
  const items = s.queue!.filter((t) => t.code === id);
  assert.equal(items.length, 2);
  for (const item of items) {
    s = apply(s, item.owner, {
      type: "queueDecision",
      id: item.id,
      decision: "Verify",
      notes: "Mandate completed",
      reference: "Minute 4",
    });
    assert.equal(s.governance!.decisions[0].closed, false);
  }
  assert.throws(() =>
    apply(s, "manager", { type: "governance", op: "close", id }),
  );
  s = apply(s, "secretary", { type: "governance", op: "close", id });
  assert.equal(s.governance!.decisions[0].closed, true);
});

test("numeric outputs, approved lower-is-better measurements, period freezes and non-destructive reseeding", (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2027-01-29T12:00:00Z"),
  });
  let s = seedPilot(seed());
  const p = s.portfolio!.projects.find((p) => p.id === "RBM-3")!;
  Object.assign(p.milestones[1], {
    status: "Verified",
    verifiedOn: "2027-01-12",
    outputs: { "PILOT-DTT": 2 },
  });
  assert.equal(
    metrics(s, "Q1 2027").find((k) => k.id === "PILOT-DTT")?.actual,
    2,
  );
  const id = crypto.randomUUID(),
    cmd = {
      type: "measurement",
      op: "submit",
      id,
      kpi: "PILOT-OUTAGE",
      period: "Q1 2027",
      value: 6,
      evidence_ref: "Technical log 12",
    };
  s = apply(s, "manager", cmd);
  assert.throws(() =>
    apply(s, "manager", { type: "measurement", op: "approve", id }),
  );
  s = apply(s, "reviewer", { type: "measurement", op: "approve", id });
  assert.equal(
    attainment(metrics(s, "Q1 2027").find((k) => k.id === "PILOT-OUTAGE")!),
    200,
  );
  freezePeriods(s, "2027-04-01");
  s.governance!.config.on = 90;
  assert.equal(thresholds(s, "Q1 2027").on, 80);
  s.portfolio!.projects[0].title = "Stakeholder revision";
  assert.deepEqual(seedPilot(structuredClone(s)), s);
  refreshReminders(s, "2027-01-30");
  const once = structuredClone(s.checkpointReminders);
  refreshReminders(s, "2027-01-30");
  assert.deepEqual(s.checkpointReminders, once);
});
