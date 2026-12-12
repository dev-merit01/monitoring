import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { apply, project, seed, type State, Denied } from "../packages/shared";
import { card } from "../packages/shared/scores";
import { keyOf } from "../packages/shared/work";

const id = "OP1.6",
  note = "Checked signed programme register.";
const submission = {
  type: "submit",
  id,
  quarter: 2,
  actual: "12",
  forecast: null,
  claim: "Twelve sessions",
  source: "Training register p.6",
  observation: "11",
  unit: "Number",
  window: "Q2",
  scope: "Distinct programmes delivered",
  basis: "Quarter",
  reason: "",
  action: "",
};
const review = { id, quarter: 2, revision: 1, note };
const endorse = { ...review, type: "endorse", approve: true };
const verify = {
  ...review,
  type: "verify",
  assessment: "Verified",
  formal: "Yes",
};
const resolve = { ...review, type: "resolve", choice: "Evidence" };
const ceo = (s: State) => card(s, "CEO", "Q2").rows.find((r) => r.id === id)!;
const endorsed = () => apply(apply(seed(), "hr", submission), "head", endorse);
const resolved = () =>
  apply(apply(endorsed(), "reviewer", verify), "manager", resolve);
const accepted = () => apply(resolved(), "reviewer", verify);

test("Scope, unit, calendar and review roles are enforced before changing a result", () => {
  const initial = seed();
  for (const change of [
    { scope: "Attendance" },
    { unit: "People" },
    { window: "Q3" },
    { basis: "Cumulative" },
    { actual: "11.2" },
    { quarter: 3, window: "Q3" },
  ]) {
    assert.throws(() => apply(initial, "hr", { ...submission, ...change }));
  }
  assert.throws(() => apply(initial, "finance", submission), Denied);
  const submitted = apply(initial, "hr", submission);
  assert.deepEqual(project(submitted, "finance").returns, []);
  assert.throws(() => apply(submitted, "hr", endorse), Denied);
  assert.throws(() => apply(submitted, "reviewer", verify), Denied);
  assert.equal(initial.returns.length, 0);
});
test("A conflict keeps the prior value, uses its case deadline and gives the verifier a fresh assignment", () => {
  const s = endorsed();
  const task = (state: State, actor: string) =>
    project(state, actor).work.tasks.find((t) => t.id.includes(id))!;
  const previous = keyOf(task(s, "reviewer"));
  const conflict = apply(s, "reviewer", verify);
  assert.equal(conflict.returns[0].status, "Conflict");
  assert.equal(ceo(conflict).result.actual, "12");
  assert.equal(task(conflict, "manager").due, "2026-07-13");
  const next = apply(conflict, "manager", resolve);
  const current = keyOf(task(next, "reviewer"));
  assert.notEqual(current, previous);
  assert.ok(next.work.mail.some((n) => n.assignment === previous && n.closed));
  assert.ok(
    next.work.mail.some(
      (n) => n.assignment === current && !n.closed && n.status === "Delivered",
    ),
  );
  assert.equal(next.returns[0].reported, "12");
  assert.equal(next.returns[0].actual, "11");
  assert.equal(ceo(next).result.actual, "12");
});
test("Formal sign-off feeds both contracts, H1 stays unverified and target amendments reopen review", () => {
  const pending = apply(resolved(), "reviewer", {
    ...verify,
    formal: "Pending",
  });
  assert.equal(ceo(pending).verified, false);
  let s = apply(pending, "reviewer", verify);
  assert.equal(ceo(s).result.actual, "11");
  assert.equal(ceo(s).verified, true);
  const chair = card(s, "BC", "H1").rows.find((r) => r.id === id)!;
  assert.equal(chair.result.actual, "19");
  assert.equal(chair.verified, false);
  const rate = {
    type: "rate",
    period: "Q2",
    key: ceo(s).key,
    reason: note,
    rating: 4,
  };
  assert.throws(() => apply(s, "moderator", rate), Denied);
  for (const actor of ["ceo", "consultant", "moderator"])
    s = apply(s, actor, rate);
  assert.equal(ceo(s).review, "Moderation recorded");
  s = apply(s, "reviewer", {
    type: "target",
    id,
    version: 1,
    quarter: 2,
    value: "13",
    reason: "Correct the milestone.",
  });
  s = apply(s, "manager", {
    type: "targetDecision",
    id,
    version: 1,
    approve: true,
    ref: "Approved amendment 3",
  });
  assert.equal(s.returns[0].status, "Returned");
  assert.equal(ceo(s).verified, false);
  assert.equal(ceo(s).eligible, false);
  assert.ok(ceo(s).history.every((m) => m.superseded));
});
test("A disputed correction retains the signed result until a replacement is accepted", () => {
  let s = apply(accepted(), "hr", {
    ...submission,
    actual: "13",
    observation: "14",
  });
  s = apply(s, "head", { ...endorse, revision: 2 });
  assert.throws(() => apply(s, "reviewer", verify), Denied);
  s = apply(s, "reviewer", { ...verify, revision: 2 });
  assert.equal(ceo(s).result.actual, "11");
  assert.equal(ceo(s).verified, true);
  s = apply(s, "manager", { ...resolve, revision: 2 });
  s = apply(s, "reviewer", { ...verify, revision: 2 });
  assert.equal(ceo(s).result.actual, "14");
  assert.equal(s.returns[1].actual, "11");
});
test("Two-action resolution needs independent proof, correction and chair decision, then can reopen", () => {
  let s = seed();
  const base = { type: "board", id: "MA-003", note };
  const close = { ...base, op: "close" };
  const proof = (slot: number, version: number) => ({
    ...base,
    action: "MA-003-" + slot,
    version,
    op: "submit",
    evidence: "Signed log " + version,
  });
  const check = (slot: number, version: number, accept: boolean) => ({
    ...base,
    action: "MA-003-" + slot,
    version,
    op: "verify",
    accept,
  });
  assert.ok(!project(s, "member").matters.some((m) => m.id === "MA-001"));
  assert.throws(() => apply(s, "hr", proof(2, 1)), Denied);
  s = apply(s, "hr", proof(1, 1));
  assert.throws(() => apply(s, "hr", check(1, 2, true)), Denied);
  s = apply(s, "reviewer", check(1, 2, true));
  s = apply(s, "finance", proof(2, 1));
  s = apply(s, "reviewer", check(2, 2, false));
  assert.throws(() => apply(s, "chair", close));
  s = apply(s, "finance", proof(2, 3));
  s = apply(s, "reviewer", check(2, 4, true));
  assert.equal(s.matters[0].status, "Awaiting closure");
  assert.throws(() => apply(s, "reviewer", close), Denied);
  s = apply(s, "chair", close);
  assert.equal(s.matters[0].status, "Closed");
  s = apply(s, "chair", {
    ...base,
    op: "reopen",
    action: "MA-003-1",
    version: 3,
  });
  assert.equal(s.matters[0].status, "Open");
  assert.ok(project(s, "hr").work.tasks.some((t) => t.id === "board:MA-003-1"));
});
test("Holiday-aware Q3 notices replay once, acknowledge once and do not close tasks or escalate Board items to CEO", () => {
  let s = apply(seed(), "manager", {
    type: "work",
    op: "holiday",
    enabled: true,
  });
  s = apply(s, "manager", { type: "work", op: "open" });
  const t = project(s, "hr").work.tasks.find(
    (t) => t.quarter === 3 && t.id.includes(id),
  )!;
  assert.equal(t.due, "2026-10-15");
  s = apply(s, "manager", { type: "work", op: "advance", to: "2026-10-08" });
  assert.deepEqual(
    apply(s, "worker", { type: "dispatch" }).work.mail,
    s.work.mail,
  );
  const { key } = s.work.mail.find(
    (n) => n.assignment === keyOf(t) && n.day === -5,
  )!;
  const token = "a".repeat(64),
    hash = createHash("sha256").update(token).digest("hex");
  s = apply(s, "hr", { type: "work", op: "prepare", key, hash });
  assert.deepEqual(project(s, "hr").work.challenges, []);
  const ack = { type: "work", op: "ack", key, token };
  assert.throws(() => apply(s, "finance", ack), Denied);
  s = apply(s, "hr", ack);
  assert.throws(() => apply(s, "hr", ack), Denied);
  assert.ok(project(s, "hr").work.tasks.some((x) => keyOf(x) === keyOf(t)));
  s = apply(s, "manager", { type: "work", op: "advance", to: "2026-10-26" });
  assert.ok(
    !s.work.mail.some((n) => n.kind === "board" && n.recipient === "ceo"),
  );
  assert.deepEqual(
    s.work.mail
      .filter((n) => n.assignment === keyOf(t))
      .map((n) => [n.day, n.recipient])
      .reverse(),
    [
      [null, "hr"],
      [-5, "hr"],
      [-2, "hr"],
      [0, "hr"],
      [1, "hr"],
      [3, "head"],
      [5, "manager"],
      [7, "ceo"],
    ],
  );
});

test("Paused mailbox uses bounded retries and only the manager can redeliver failed work", () => {
  let s = apply(seed(), "manager", {
    type: "work",
    op: "pause",
    enabled: true,
  });
  s = apply(s, "manager", { type: "work", op: "open" });
  const notice = (state: State) =>
    state.work.mail.find(
      (n) =>
        n.quarter === 3 && n.recipient === "hr" && n.subject === "Assignment",
    )!;
  const key = notice(s).key;
  assert.equal(notice(s).next, "2026-07-09");
  s = apply(s, "manager", { type: "work", op: "advance", to: "2026-07-09" });
  assert.equal(notice(s).next, "2026-07-13");
  s = apply(s, "manager", { type: "work", op: "advance", to: "2026-07-14" });
  assert.equal(notice(s).attempts, 3);
  assert.equal(notice(s).status, "Failed");
  assert.ok(!project(s, "hr").work.mail.some((n) => n.key === key));
  const retry = { type: "work", op: "retry", key };
  assert.throws(() => apply(s, "manager", retry), Denied);
  s = apply(s, "manager", { type: "work", op: "pause", enabled: false });
  assert.throws(() => apply(s, "hr", retry), Denied);
  s = apply(s, "manager", retry);
  assert.equal(notice(s).status, "Delivered");
  assert.equal(
    project(s, "hr").work.mail.filter((n) => n.key === key).length,
    1,
  );
  assert.throws(() => apply(s, "manager", retry), Denied);
});

test("Board deferral and reassignment retire old schedules and preserve the signed due date", () => {
  let s = seed();
  const base = { type: "board", id: "MA-003", action: "MA-003-1", note };
  const task = (state: State, actor: string) =>
    project(state, actor).work.tasks.find((t) => t.id === "board:MA-003-1");
  const original = keyOf(task(s, "hr")!);
  s = apply(s, "chair", {
    ...base,
    op: "defer",
    version: 1,
    due: "2026-07-30",
  });
  const deferred = keyOf(task(s, "hr")!);
  assert.equal(s.matters[0].actions[0].originalDue, "2026-07-03");
  assert.equal(task(s, "hr")!.due, "2026-07-30");
  assert.notEqual(deferred, original);
  s = apply(s, "chair", {
    ...base,
    op: "reassign",
    version: 2,
    owner: "research",
  });
  assert.equal(task(s, "hr"), undefined);
  assert.ok(task(s, "research"));
  assert.ok(
    s.work.mail
      .filter((n) => [original, deferred].includes(n.assignment))
      .every((n) => n.closed),
  );
  assert.throws(
    () => apply(s, "hr", { ...base, op: "progress", version: 3 }),
    Denied,
  );
});
