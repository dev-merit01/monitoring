import test from "node:test";
import assert from "node:assert/strict";
import {
  periodResult,
  propose,
  evaluate,
  summarize,
} from "../modules/contracts/engine.mjs";
import { localContracts } from "../modules/contracts/local.mjs";
import { contractRequest } from "../modules/contracts/commands.mjs";

const rules = { above: "1.1", exceptional: "1.3" };
test("decimal boundaries, ALV, zero, negative and absent values", () => {
  for (const [direction, values] of [
    [
      "Higher",
      [
        [130, 6],
        [110, 5],
        [100, 4],
        [90, 3],
        [89.99, 2],
        [0, 1],
      ],
    ],
    [
      "Lower",
      [
        [70, 6],
        [90, 5],
        [100, 4],
        [110, 3],
        [110.01, 2],
      ],
    ],
  ]) {
    for (const [actual, rating] of values)
      assert.equal(
        propose(
          { actual, target: 100, alv: 10, eligible: true },
          direction,
          rules,
        ),
        rating,
      );
  }
  assert.equal(
    propose(
      { actual: "0.33", target: "0.3", alv: 0, eligible: true },
      "Higher",
      rules,
    ),
    5,
  );
  assert.equal(
    propose(
      { actual: -8, target: -10, alv: 3, eligible: true },
      "Lower",
      rules,
    ),
    3,
  );
  assert.equal(
    propose({ actual: -1, target: 0, alv: 3, eligible: true }, "Higher", rules),
    2,
  );
  assert.equal(propose({ eligible: false }, "Lower", rules), null);
});
test("period completeness and independent ratings", () => {
  const plan = {
    mode: "Sum",
    direction: "Higher",
    annual: 100,
    quarters: [25, 25, 25, 25],
    alv: 0,
  };
  const actuals = [
    { quarter: 1, actual: 25 },
    { quarter: 2, actual: 0 },
    { quarter: 4, actual: 50 },
  ];
  assert.deepEqual(periodResult(plan, actuals, "FY").missing, [3]);
  assert.equal(
    periodResult({ ...plan, mode: "Latest" }, actuals.slice(0, 1), "H1")
      .eligible,
    false,
  );
  const row = evaluate(
    { weight: 10 },
    plan,
    [],
    { agreed: 3, self: 4 },
    "Q1",
    rules,
  );
  assert.equal(row.basis, "Agreed");
  assert.equal(summarize([row]).measuredOnly, null);
  assert.equal(summarize([]).score, null);
});
test("server commands enforce versioning, independent verification and immutable snapshots", async () => {
  const db = localContracts(":memory:");
  const insert = (sql, ...args) =>
    db
      .prepare(sql)
      .bind(...args)
      .run();
  insert(
    "INSERT INTO indicator VALUES(?,?,?,?,?,?,?)",
    "T",
    "Test",
    "Count",
    "Finance",
    "Quarterly",
    "Higher",
    "Sum",
  );
  insert(
    "INSERT INTO indicator_plan VALUES(?,?,?,?,?,?)",
    "T",
    2026,
    "40",
    "4",
    "[10,10,10,10]",
    "sample",
  );
  insert(
    "INSERT INTO contract_row VALUES(?,?,?,?,?,?,?,?,?)",
    "CEO_2026",
    "1",
    "T",
    "A1",
    "Test",
    100,
    "40",
    "40",
    "sample",
  );
  const url = new URL("https://example.test/api/contracts?period=Q1");
  const user = (id) => ({
    id,
    role: id,
    dept: "Finance",
    active: true,
    can: () => true,
  });
  const get = () => contractRequest(db, user("manager"), url);
  const command = async (id, op, fields = {}) =>
    contractRequest(db, user(id), url, {
      op,
      ref: "1",
      requestId: crypto.randomUUID(),
      generation: (await get()).generation,
      ...fields,
    });
  const g = (await get()).generation;
  const write = {
    op: "submit",
    ref: "1",
    requestId: crypto.randomUUID(),
    generation: g,
    actual: 10,
    evidence: "Departmental return",
  };
  await contractRequest(db, user("manager"), url, write);
  await contractRequest(db, user("manager"), url, write);
  await assert.rejects(
    command("manager", "submit", { generation: g }),
    /Refresh/,
  );
  await assert.rejects(
    command("manager", "verify", { status: "Verified", note: "review" }),
    /Unavailable/,
  );
  await command("reviewer", "verify", { status: "Verified", note: "checked" });
  const snap = crypto.randomUUID();
  await command("admin", "snapshot", { requestId: snap });
  await assert.rejects(
    command("admin", "approve", { id: snap }),
    /Independent/,
  );
  await assert.rejects(
    command("manager", "approve", { id: snap }),
    /submitter/,
  );
  await command("chair", "approve", { id: snap });
  const pack = () =>
    contractRequest(
      db,
      user("chair"),
      new URL("https://example.test/api/contracts/snapshot/" + snap),
    );
  const before = await pack();
  await command("manager", "rate", {
    tier: "Agreed",
    value: 1,
    note: "Decision",
  });
  assert.deepEqual(await pack(), before);
  assert.equal((await get()).summary.score, 1);
  assert.equal((await get()).rows[0].flags[0].difference, -3);
  assert.equal((await pack()).approved, true);
  db.close();
});

test("daily Harare reminders honour working days and remain unique on retry", async () => {
  const { harareDay, deadlines, dailyReminders } =
    await import("../modules/contracts/calendar.mjs");
  assert.equal(harareDay(new Date("2026-09-30T22:01:00Z")), "2026-10-01");
  assert.deepEqual(deadlines(2026, 3, ["2026-10-01"]), {
    submission: "2026-10-15",
    verification: "2026-10-22",
  });
  const db = localContracts(":memory:");
  db.prepare("INSERT INTO contract_cycle VALUES(2026,3)").run();
  db.prepare(
    "INSERT INTO indicator VALUES('T','Test','Count','Finance','Quarterly','Higher','Sum')",
  ).run();
  db.prepare(
    "INSERT INTO indicator_plan VALUES('T',2026,'4',NULL,'[1,1,1,1]','fixture')",
  ).run();
  const roster = { finance: { id: "finance", dept: "Finance" } };
  for (let i = 0; i < 2; i++)
    await dailyReminders(
      db,
      roster,
      { staff: [] },
      [],
      new Date("2026-10-22T10:00:00Z"),
    );
  assert.equal(
    db.prepare("SELECT count(*) n FROM contract_reminder").first().n,
    1,
  );
  db.close();
});
