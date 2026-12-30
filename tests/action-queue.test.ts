import assert from "node:assert/strict";
import test from "node:test";
import { apply, project, seed } from "../packages/shared";
import { queueItems } from "../packages/shared/action-queue";

test("queue decisions retain prior revisions and transfer a returned item to its submitter", () => {
  const original = seed();
  const cmd = {
    type: "queueDecision",
    id: "demo-compliance",
    decision: "Return",
    notes: "Attach signed GRV",
    reference: "",
  };
  assert.equal(queueItems(project(original, "manager"), "manager").length, 4);
  assert.throws(() => apply(original, "ceo", cmd));
  assert.throws(() => apply(original, "manager", { ...cmd, notes: "  " }));
  const returned = apply(original, "manager", cmd);
  const inbox = project(returned, "finance-head").queue!;
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].status, "Returned");
  assert.equal(inbox[0].history[0].actor, "manager");
  assert.equal(project(original, "manager").queue![1].history.length, 0);
  assert.throws(() => apply(returned, "manager", cmd));
  const again = apply(returned, "finance-head", {
    ...cmd,
    decision: "Resubmit",
    notes: "Signed GRV filed",
  });
  const done = apply(again, "manager", {
    ...cmd,
    decision: "Verify",
    notes: "",
  });
  assert.deepEqual(
    done.queue![1].history.map((e) => e.action),
    ["Return", "Resubmit", "Verify"],
  );
  assert.throws(() => apply(done, "manager", { ...cmd, decision: "Verify" }));
  assert.equal(project(done, "auditor").queue!.length, 0);
});
test("resolution needs both fields and approval accepts an optional comment", () => {
  const cmd = {
    type: "queueDecision",
    decision: "Resolve",
    id: "demo-spares",
    notes: "Delivered",
    reference: "",
  };
  assert.throws(() => apply(seed(), "manager", cmd));
  const state = apply(seed(), "manager", { ...cmd, reference: "GRV-07" });
  const approved = apply(state, "manager", {
    ...cmd,
    id: "demo-studio",
    decision: "Approve",
    notes: "",
  });
  assert.equal(approved.queue![0].history[0].reference, "GRV-07");
  assert.equal(approved.queue![2].status, "Completed");
});
