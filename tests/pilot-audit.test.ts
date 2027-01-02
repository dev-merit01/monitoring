import { test } from "node:test";
import assert from "node:assert/strict";
import { blankReturn, seedPilot } from "../apps/web/pilot/data/seed";
import {
  readPilot,
  resetPilot,
  writePilot,
} from "../apps/web/pilot/data/storage";
import {
  compare,
  counts,
  evaluate,
  needsModeration,
  onTrackRate,
  propose,
  summarize,
} from "../apps/web/pilot/utils/scoring";
import { workflowSummary } from "../apps/web/pilot/utils/workflow";
import { execute } from "../apps/web/pilot/services";
import type {
  Indicator,
  Quarter,
  QuarterlyReturn,
} from "../apps/web/pilot/types";
const seed = seedPilot(),
  rules = seed.rulesets[0];
const base: Indicator = {
  ...seed.indicators[0],
  targets: [100, 100, 100, 100],
  annualTarget: 400,
  alv: 40,
};
const actual = (quarter: Quarter, value: number | null): QuarterlyReturn => ({
  ...blankReturn(base.id, quarter),
  actual: value,
});
test("rating boundaries, zero and negative targets, inverse KPI", () => {
  const cases: [number, number, "Higher" | "Lower", number][] = [
    [100, 130, "Higher", 6],
    [100, 129.99, "Higher", 5],
    [100, 110, "Higher", 5],
    [100, 100, "Higher", 4],
    [100, 90, "Higher", 3],
    [100, 89.99, "Higher", 2],
    [100, 0, "Higher", 1],
    [100, -5, "Higher", 1],
    [100, 70, "Lower", 6],
    [100, 70.01, "Lower", 5],
    [100, 90, "Lower", 5],
    [100, 100, "Lower", 4],
    [100, 110, "Lower", 3],
    [100, 110.01, "Lower", 2],
    [0, 0, "Higher", 4],
    [-5, -4, "Higher", 4],
    [-5, -6, "Higher", 2],
    [0, 4, "Lower", 3],
  ];
  for (const [target, a, d, expected] of cases)
    assert.equal(
      propose(
        { target, actual: a, allowance: 10, incomplete: false },
        d,
        rules,
      ),
      expected,
      JSON.stringify([target, a, d]),
    );
  assert.equal(
    propose(
      { target: 100, actual: null, allowance: 10, incomplete: false },
      "Higher",
      rules,
    ),
    null,
  );
  assert.equal(
    propose(
      { target: 100, actual: 100, allowance: 10, incomplete: true },
      "Higher",
      rules,
    ),
    null,
  );
});
test("latest closing observation, sum completeness, legacy Q4 exception and annual ALV", () => {
  const latest = { ...base, aggregation: "Latest" as const };
  assert.deepEqual(compare(latest, [actual(1, 99)], "H1", rules), {
    target: 100,
    actual: null,
    allowance: 40,
    incomplete: true,
    hasObservation: true,
  });
  assert.equal(
    compare(base, [actual(1, 100), actual(2, 100)], "H1", rules).target,
    200,
  );
  assert.equal(compare(base, [actual(1, 100)], "H1", rules).incomplete, true);
  assert.equal(compare(base, [actual(4, 100)], "FY", rules).incomplete, true);
  assert.equal(
    compare(base, [actual(4, 100)], "FY", seed.rulesets[1]).incomplete,
    false,
  );
  assert.equal(compare({ ...base, alv: null }, [], 3, rules).allowance, 10);
  assert.equal(
    compare({ ...base, targets: [null, null, null, null] }, [], "FY", rules)
      .target,
    null,
  );
});
test("reference RAG totals, denominator and measured-only coverage stay correct", () => {
  const rows = seed.indicators.map((i) =>
    evaluate(seed, i, i.contract === "BC" ? "H1" : 3),
  );
  assert.deepEqual(counts(rows), {
    Achieved: 17,
    "Within ALV": 1,
    "Off-track": 9,
    Incomplete: 32,
    "Not reported": 2,
    "No target": 12,
  });
  const ceo = summarize(rows.filter((r) => r.indicator.contract === "CEO")),
    bc = summarize(rows.filter((r) => r.indicator.contract === "BC"));
  assert.equal(ceo.coverage, 31);
  assert.equal(onTrackRate(counts(rows))?.toFixed(1), "66.7");
  assert.equal(onTrackRate(counts([])), null);
  assert.equal(ceo.weightedPoints.toFixed(2), "1.40");
  assert.equal(bc.measuredOnly?.toFixed(2), "3.79");
  assert.equal(bc.total, 103);
  const strategic = rows.find((r) => r.indicator.contract === "Strategic")!;
  assert.deepEqual(summarize([strategic]), summarize([]));
  assert.equal(summarize([]).coverage, 0);
  assert.equal(summarize([]).score, null);
});
test("flags are period-scoped; agreed rating resolves variance", () => {
  const i = seed.indicators.find((i) => i.id === "CEO-02")!;
  const row = evaluate(seed, i, 3);
  assert.ok(needsModeration(seed, row, 3));
  const s = {
    ...seed,
    returns: seed.returns.map((r) =>
      r.indicatorId === i.id && r.quarter === 1 ? { ...r, flagged: true } : r,
    ),
    ratings: seed.ratings.map((r) =>
      r.indicatorId === i.id ? { ...r, agreed: 3 as const } : r,
    ),
  };
  assert.equal(needsModeration(s, evaluate(s, i, 3), 3), false);
  assert.equal(needsModeration(s, evaluate(s, i, 1), 1), true);
});
test("verification progress includes missing returns in denominator", () => {
  const empty = { ...seed, returns: [] };
  const s = workflowSummary(empty, 3);
  assert.equal(
    s.total,
    seed.indicators.filter((i) => i.targets[2] !== null).length,
  );
  assert.equal(s.verified, 0);
  assert.equal(s.draft, s.total);
});
test("mock lifecycle: save -> submit -> head -> return -> resubmit -> verification and storage", async () => {
  let s = seedPilot();
  const id = "CEO-15";
  let row: QuarterlyReturn = {
    ...blankReturn(id, 3),
    actual: 100,
    comment: "Actual checked",
    source: {
      documentTitle: "Ledger",
      pageSection: "Page 4",
      period: "Q3 2026",
    },
  };
  const apply = async (
    command: Parameters<typeof execute>[1],
    actor = "tester",
  ) => {
    s = await execute(s, command, actor);
    row = s.returns.find((r) => r.indicatorId === id && r.quarter === 3)!;
  };
  await apply({ type: "returns", rows: [row], stage: "Draft" });
  await apply({ type: "returns", rows: [row], stage: "With department head" });
  await apply({ type: "head-review", row, accept: true, reason: "" }, "head");
  await assert.rejects(
    execute(
      s,
      { type: "review", row, action: "return", reason: " " },
      "reviewer",
    ),
    /reason/,
  );
  await apply(
    { type: "review", row, action: "return", reason: "Clarify page" },
    "reviewer",
  );
  assert.equal(row.status, "Returned");
  assert.equal(s.errors.at(-1)?.reason, "Clarify page");
  await apply({ type: "returns", rows: [row], stage: "With department head" });
  await apply({ type: "head-review", row, accept: true, reason: "" }, "head");
  await apply(
    {
      type: "review",
      row: { ...row, actual: 999, assessment: "Fully supported" },
      action: "approve",
    },
    "reviewer",
  );
  assert.equal(row.actual, 100);
  assert.equal(row.status, "Verified");
  await apply(
    {
      type: "moderate",
      indicatorId: id,
      period: 3,
      agreed: 4,
      rationale: "Confirmed",
    },
    "approver",
  );
  const data = new Map<string, string>(),
    storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        data.set(k, v);
      },
      removeItem: (k: string) => {
        data.delete(k);
      },
    };
  writePilot(storage, s);
  assert.deepEqual(readPilot(storage), s);
  resetPilot(storage);
  assert.equal(readPilot(storage).narratives.length, 0);
});
test("reject non-numeric, duplicate and untargeted actuals without mutation", async () => {
  const s = seedPilot(),
    r = { ...blankReturn("CEO-15", 3), actual: NaN };
  await assert.rejects(
    execute(s, { type: "returns", rows: [r], stage: "Draft" }, "tester"),
    /numeric/,
  );
  await assert.rejects(
    execute(
      s,
      {
        type: "returns",
        rows: [
          { ...r, actual: 10 },
          { ...r, actual: 11 },
        ],
        stage: "Draft",
      },
      "tester",
    ),
    /distinct/,
  );
  await assert.rejects(
    execute(
      s,
      {
        type: "returns",
        rows: [{ ...r, indicatorId: "SP-01", actual: 10 }],
        stage: "Draft",
      },
      "tester",
    ),
    /numeric/,
  );
});
test("unmeasured return closes with explicit qualification, not a fabricated zero", async () => {
  const s = seedPilot(),
    r = {
      ...blankReturn("CEO-15", 3),
      status: "Pending" as const,
      comment: "Survey not available",
    };
  const state = {
    ...s,
    returns: s.returns.map((old) =>
      old.indicatorId === r.indicatorId && old.quarter === 3 ? r : old,
    ),
  };
  await assert.rejects(
    execute(
      state,
      { type: "review", row: r, action: "qualify", reason: "" },
      "reviewer",
    ),
    /reason/,
  );
  const next = await execute(
    state,
    { type: "review", row: r, action: "qualify", reason: "Survey outstanding" },
    "reviewer",
  );
  const saved = next.returns.find(
    (v) => v.indicatorId === r.indicatorId && v.quarter === 3,
  )!;
  assert.equal(saved.actual, null);
  assert.equal(saved.status, "Qualified");
  assert.equal(next.errors.at(-1)?.reason, "Survey outstanding");
});
test("publication refuses invalid contract weighting", async () => {
  const s = seedPilot();
  const broken = {
    ...s,
    indicators: s.indicators.map((i) =>
      i.id === "CEO-01" ? { ...i, weight: i.weight + 1 } : i,
    ),
  };
  await assert.rejects(
    execute(broken, { type: "publish" }, "manager"),
    /contracted weights/,
  );
});
