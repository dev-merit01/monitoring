import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { apply, project, roster, seed, type State } from "../packages/shared";
import { RULE_VERSION } from "../packages/rules";
import { renderDraft } from "../packages/shared/pdf";

const freeze = (s: State) => apply(s, "manager", { type: "freeze" });
const rows = (draft: State["drafts"][number]) =>
  draft.sections.flatMap((section) => section.rows);

function acceptTraining(s: State, revision: number, actual: string) {
  const id = "OP1.6";
  const review = {
    id,
    quarter: 2,
    revision,
    note: "Checked against dated programme register.",
  };
  const submitted = apply(s, "hr", {
    type: "submit",
    id,
    quarter: 2,
    actual,
    forecast: null,
    claim: actual + " programmes delivered",
    source: "Programme folio T-09 revision " + revision,
    observation: actual,
    unit: "Number",
    window: "Q2",
    scope: "Distinct programmes delivered",
    basis: "Quarter",
    reason: "",
    action: "",
  });
  const endorsed = apply(submitted, "head", {
    ...review,
    type: "endorse",
    approve: true,
  });
  return apply(endorsed, "reviewer", {
    ...review,
    type: "verify",
    assessment: "Verified",
    formal: "Yes",
  });
}

test("Only M&E manager can freeze, only manager and auditor see the internal draft", () => {
  const s = freeze(seed());
  assert.equal(s.drafts.length, 1);
  const draft = s.drafts[0];
  assert.equal(draft.version, 1);
  assert.equal(draft.date, s.date);
  assert.equal(draft.rule, RULE_VERSION);
  assert.ok(Number.isFinite(Date.parse(draft.created)));
  for (const actor of Object.keys(roster)) {
    const view = project(s, actor);
    if (actor === "manager" || actor === "auditor") {
      assert.deepEqual(view.drafts, s.drafts);
      view.drafts[0].sections.length = 0;
      assert.ok(draft.sections.length > 0);
    } else assert.deepEqual(view.drafts, [], actor);
    if (actor !== "manager")
      assert.throws(() => apply(s, actor, { type: "freeze" }), actor);
  }
  assert.throws(() =>
    apply(s, "manager", { type: "freeze", version: 1, sections: [] }),
  );
  assert.throws(() => apply(s, "manager", { type: "publish" }));
});

test("A corrected return changes the new pack and leaves original source, sections and PDF bytes intact", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 6, 8, 9) });
  const first = freeze(acceptTraining(seed(), 1, "11"));
  const original = structuredClone(first.drafts[0]);
  const bytes = await renderDraft(original);
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() > 1);
  assert.match(pdf.getTitle() ?? "", /Draft v1/);
  assert.match(pdf.getSubject() ?? "", /Demonstration only/);
  t.mock.timers.tick(65000);
  const revised = acceptTraining(first, 2, "13");
  assert.deepEqual(revised.drafts, [original]);
  const next = freeze(revised);
  assert.deepEqual(
    next.drafts.map((d) => d.version),
    [2, 1],
  );
  assert.deepEqual(next.drafts[1], original);
  const before = rows(original);
  const after = rows(next.drafts[0]);
  assert.match(before.join("\n"), /Programme folio T-09 revision 1/);
  assert.doesNotMatch(before.join("\n"), /Programme folio T-09 revision 2/);
  const changes = after.filter((row) => !before.includes(row));
  assert.match(changes.join("\n"), /Programme folio T-09 revision 2/);
  const changed = changes.join("\n");
  assert.match(changed, /Training programmes.*Actual \/ milestone 13 \/ 10/);
  assert.match(changed, /Training programmes.*Actual \/ milestone 21 \/ 20/);
  assert.match(changed, /Training programmes.*Actual \/ target 21 \/ 20/);
  assert.match(after.join("\n"), /103 mapped points against 100/);
  const stored: State = JSON.parse(JSON.stringify(next));
  assert.deepEqual(await renderDraft(stored.drafts[1]), bytes);
  assert.notDeepEqual(await renderDraft(stored.drafts[0]), bytes);
});

test("Draft access log records the authenticated actor and exact version and stays internal", () => {
  const s = freeze(freeze(seed()));
  const command = { type: "draftAccess", version: 1 };
  assert.throws(() => apply(s, "chair", command));
  assert.throws(() => apply(s, "manager", { ...command, version: 3 }));
  assert.throws(() => apply(s, "auditor", { ...command, actor: "manager" }));
  const logged = apply(s, "auditor", command);
  assert.deepEqual(logged.drafts, s.drafts);
  assert.equal(logged.draftLog.length, 1);
  assert.equal(logged.draftLog[0].actor, "auditor");
  assert.equal(logged.draftLog[0].version, 1);
  assert.deepEqual(project(logged, "manager").draftLog, logged.draftLog);
  assert.deepEqual(project(logged, "hr").draftLog, []);
});

test("The annual survey is not a missing quarterly return and uses percentage units", () => {
  const annex = freeze(seed()).drafts[0].sections.find((section) =>
    section.title.startsWith("Strategic Plan"),
  );
  assert.match(
    annex?.rows.find((row) => row.startsWith("OC2.2 ")) ?? "",
    /80\.00%.*Not due/,
  );
});
