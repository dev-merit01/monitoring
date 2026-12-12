import assert from "node:assert/strict";
import type { Page, Locator } from "playwright";

type Width = 1440 | 1024 | 390;
export interface BrowserChecks {
  resize: (page: Page, width: Width) => Promise<void>;
  inspect: (page: Page, label: string, width: Width) => Promise<void>;
  choosePersona: (page: Page, id: string) => Promise<void>;
  navigate: (page: Page, title: string) => Promise<void>;
  activateByKeyboard: (element: Locator) => Promise<void>;
  checkFocusTrap: (page: Page, closeName?: string) => Promise<void>;
}

// Exercise user-facing controls and check the response to each write in service
// mode. The browser copy must independently reach each visible checkpoint.
export async function cycle(page: Page, checks: BrowserChecks) {
  const {
    resize,
    inspect,
    choosePersona,
    navigate,
    activateByKeyboard,
    checkFocusTrap,
  } = checks;
  const modal = page.getByRole("dialog");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (label: string) => page.getByLabel(label, { exact: true });
  const press = (name: string) => activateByKeyboard(button(name));
  const visible = (text: string | RegExp) =>
    page
      .getByText(text, { exact: typeof text === "string" })
      .first()
      .waitFor();
  async function close() {
    if (await modal.isVisible()) {
      await page.keyboard.press("Escape");
      await modal.waitFor({ state: "hidden" });
    }
  }
  async function visit(actor: string, title: string) {
    await close();
    await resize(page, 1440);
    await choosePersona(page, actor);
    await navigate(page, title);
  }
  async function sweep(label: string, widths: Width[] = [1440, 1024, 390]) {
    for (const width of widths) {
      await resize(page, width);
      await inspect(page, label, width);
    }
    await resize(page, 1440);
  }
  async function write(name: string, control = button(name)) {
    await control.waitFor();
    assert(await control.isEnabled(), name + " was disabled");
    const response = page.url().startsWith("file:")
      ? null
      : page.waitForResponse(
          (r) =>
            new URL(r.url()).pathname === "/api/command" &&
            r.request().method() === "POST",
        );
    await activateByKeyboard(control);
    if (response)
      assert.equal(
        (await response).status(),
        200,
        name + " failed on the service",
      );
    await page.waitForFunction(
      () =>
        !document.querySelector<HTMLSelectElement>(
          'select[aria-label="View as"]',
        )?.disabled,
    );
    const error = page.getByRole("alert").filter({ hasText: /\S/ }).first();
    if (await error.isVisible())
      assert.fail(name + " showed " + (await error.innerText()));
  }
  async function detail(actor: string, title: string, item: string) {
    await visit(actor, title);
    await press(item);
    await modal.waitFor();
  }

  const training = "Training programmes",
    returns = "Department returns";
  async function submitResult(action: string, state: string) {
    await write(action);
    await modal.waitFor({ state: "hidden" });
    await visible(state);
  }
  await visit("manager", "Reporting cycle");
  await sweep("cycle");
  if (process.env.PHASE5 === "1") {
    await visit("manager", "Draft reports");
    await write("Freeze draft");
    await visible("Version 1");
  }
  await visit("hr", returns);
  await sweep("returns");
  await press(training);
  await checkFocusTrap(page);
  await sweep("submission", [390]);
  await submitResult("Submit return", "Submitted");
  await detail("head", returns, training);
  await submitResult("Endorse return", "Endorsed");
  await detail("reviewer", returns, training);
  await submitResult("Review evidence", "Conflict");
  await detail("manager", returns, training);
  const conflictText = await modal.innerText();
  assert.match(conflictText, /\b11\b/);
  assert.match(conflictText, /\b12\b/);
  await field("Resolution reason").fill(
    "The signed register supports eleven completed training programmes.",
  );
  await sweep("resolve", [1440, 390]);
  await submitResult("Resolve conflict", "Endorsed");
  await detail("reviewer", returns, training);
  await submitResult("Verify result", "Accepted");
  console.info(
    "HR, head, evidence review, conflict resolution and verification completed.",
  );

  const contracts = "Performance contracts";
  for (const [actor, value, action, result] of [
    ["ceo", "4", "Record self-rating", "Awaiting consultant rating"],
    ["consultant", "3", "Record consultant rating", "Awaiting agreed rating"],
    ["moderator", "4", "Record agreed rating", "Moderation recorded"],
  ] as const) {
    await detail(actor, contracts, training);
    await field("Rating").selectOption(value);
    await field("Reason").fill(
      "Checked the accepted training register against the quarterly milestone.",
    );
    if (actor === "moderator") await sweep("moderation", [1024]);
    await write(action);
    await visible(result);
  }
  await visit("manager", contracts);
  await sweep("contracts");
  await field("Contract").selectOption("BC");
  await visible(/103 mapped points/);
  await sweep("board-score", [1440]);
  await press(training);
  await modal.getByText("19 / 20", { exact: true }).first().waitFor();
  await visit("manager", "Strategic Plan");
  await sweep("plan");
  await page.getByRole("combobox", { name: "Department" }).selectOption("HR");
  await page
    .getByRole("combobox", { name: "Results period" })
    .selectOption("YTD");
  await page.getByRole("button", { name: /Training programmes/ }).click();
  await modal.getByText("19", { exact: true }).first().waitFor();
  await modal.getByText("20", { exact: true }).first().waitFor();
  await close();
  console.info(
    "All three rating decisions and the Strategic Plan were visible.",
  );

  const work = "My work";
  await visit("manager", work);
  await sweep("work");
  await field("Simulate holiday on 5 October").press("Space");
  await visible("Q3 deadlines updated.");
  assert(await field("Simulate holiday on 5 October").isChecked());
  await write("Open Q3");
  await visible("Q3 opened. Assignments are ready.");
  await field("Advance to").fill("2026-10-08");
  await write("Advance clock");
  await press("Test mailbox");
  await visible("Reminder");
  await sweep("mailbox", [1440, 390]);
  await write("Replay dispatch");
  await visit("hr", work);
  await press("Test mailbox");
  await write(
    "Prepare acknowledgement",
    button("Prepare acknowledgement").first(),
  );
  await write("Confirm acknowledgement");
  await visible("Receipt acknowledged. The task remains open.");
  console.info(
    "Q3 opened, reminder dispatch replayed and acknowledgement recorded.",
  );

  const board = "Board business",
    hrAction = "Reconcile the training register",
    financeAction = "Confirm programme payments";
  async function proof(owner: "hr" | "finance", reference: string) {
    await detail(owner, board, owner === "hr" ? hrAction : financeAction);
    await field("Management comment").fill(
      "The reconciliation is complete. The record has been submitted for independent review.",
    );
    await field("Evidence reference").fill(reference);
    await submitResult("Submit proof", "Pending verification");
  }
  async function review(item: string, accept: boolean) {
    await detail("reviewer", board, item);
    await field("Review comment").fill(
      accept
        ? "Checked each entry in the supporting register."
        : "Please add the missing reconciliation schedule.",
    );
    await submitResult(
      accept ? "Verify action" : "Return action",
      accept ? "Closed" : "In progress",
    );
  }
  await proof("hr", "QA-TRAIN-11");
  await proof("finance", "QA-PAY-1");
  await review(hrAction, true);
  await review(financeAction, false);
  await visit("chair", board);
  await press("Carry forward");
  await button(financeAction).waitFor();
  await sweep("board");
  await press(financeAction);
  await modal.waitFor();
  assert.equal(
    await button("Close resolution").count(),
    0,
    "The chair can close an incomplete resolution",
  );
  await proof("finance", "QA-PAY-2");
  await review(financeAction, true);
  await visit("chair", board);
  await visible("Awaiting closure");
  await press(hrAction);
  await field("Closure decision").fill(
    "Both actions were verified. Closure approved at the follow-up meeting.",
  );
  await sweep("closure", [390]);
  await write("Close resolution");
  await modal.waitFor({ state: "hidden" });
  await press("Carry forward");
  assert.equal(
    await button(hrAction).count(),
    0,
    "Closed resolution remains on the carry-forward list",
  );
  await visit("manager", "Reporting cycle");
  await sweep("cycle-complete", [1440]);
  if (process.env.PHASE5 === "1") {
    await visit("manager", "Draft reports");
    await write("Freeze draft");
    await visible("Changes since version 1");
    await sweep("drafts");
    const download = page.waitForEvent("download");
    await press("Download draft PDF");
    const file = await download;
    assert.equal(file.suggestedFilename(), "Meridian-demo-draft-v2.pdf");
    assert.equal(await file.failure(), null);
    if (process.env.SHOTS) await file.saveAs(process.env.SHOTS + "/draft.pdf");
    await field("Report version").selectOption("1");
    await visible("Version 1");
  }
  console.info(
    "Board resolution carried forward, independently verified and closed by the Chair.",
  );
}
