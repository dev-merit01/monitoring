/* Run after pnpm portable. Optional CHROMIUM_PATH points to an installed executable. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const html = await readFile(
  new URL("../dist/Meridian_Demo.html", import.meta.url),
);
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/?pilot=1&view=ceo-performance`;
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
    args: ["--no-sandbox"],
  });
  const routes = [
    "Activities & Issues",
    "My Action Queue",
    "Central Requests",
    "Reporting Cycle & Checkpoints",
    "Strategic Pillars & KPIs",
    "Executive Scorecards",
    "Board & Audit Reports",
    "Meetings & Decisions",
    "Workbook & Audit Logs",
    "Settings",
  ];
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [390, 844],
  ]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const p = await context.newPage(),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await p.goto(url);
    await p
      .getByRole("heading", { name: "Executive Scorecards", exact: true })
      .waitFor();
    async function openNav() {
      const open = p.getByRole("button", { name: "Open navigation" });
      if (await open.isVisible()) await open.click();
    }
    async function go(label) {
      await openNav();
      const nav = p.getByRole("navigation", { name: "Primary" });
      await nav.getByText(label, { exact: true }).click();
      await p.waitForTimeout(150);
      assert.equal(
        await p
          .locator("body")
          .innerText()
          .then((s) => s.includes("Meridian M&E")),
        false,
      );
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        label + " horizontal overflow",
      );
    }
    for (const label of routes) await go(label);
    await go("Strategic Pillars & KPIs");
    assert.equal(await p.locator('input[type="file"]').count(), 0);
    const actual = p.getByLabel("CEO-15 actual", { exact: true });
    await actual.fill("N/A");
    assert.equal(await actual.inputValue(), "");
    await actual.fill("-12.25");
    assert.equal(await actual.inputValue(), "-12.25");
    await actual.fill("100");
    await p.getByLabel("CEO-15 document title").fill("QA ledger");
    await p.getByLabel("CEO-15 page or section").fill("Page 4");
    const save = p.getByRole("button", { name: "Save Draft", exact: true });
    const before = await save.boundingBox();
    await save.click();
    await p.waitForTimeout(100);
    assert.equal(await save.getAttribute("aria-busy"), "true");
    const during = await save.boundingBox();
    assert.ok(
      Math.abs(before.width - during.width) < 1 &&
        Math.abs(before.height - during.height) < 1,
      "spinner shifted button",
    );
    await p.waitForTimeout(650);
    await p.reload();
    await p.getByLabel("CEO-15 actual", { exact: true }).waitFor();
    assert.equal(
      await p.getByLabel("CEO-15 actual", { exact: true }).inputValue(),
      "100",
    );
    await go("Executive Scorecards");
    await p
      .getByRole("button", { name: "Moderate", exact: true })
      .first()
      .click();
    const d = p.getByRole("dialog");
    await d.waitFor();
    await p.keyboard.press("Tab");
    assert.ok(await d.evaluate((el) => el.contains(document.activeElement)));
    await p.keyboard.press("Escape");
    await d.waitFor({ state: "hidden" });
    await go("Workbook & Audit Logs");
    for (const tab of [
      "Ratings_Log",
      "Narrative_Log",
      "Error_Log",
      "Source_Log",
      "Published packs",
      "Workbook parity",
      "Workflow history",
    ]) {
      await p.getByRole("button", { name: tab, exact: true }).click();
      await p.getByRole("region", { name: tab, exact: true }).waitFor();
    }
    await openNav();
    const user = p.getByLabel(/View as|Switch test user/).first();
    if (await user.isVisible()) {
      const options = await user
        .locator("option")
        .evaluateAll((els) =>
          els.map((x) => ({ value: x.value, label: x.textContent })),
        );
      for (const item of options) {
        if (!item.value) continue;
        await user.selectOption(item.value);
        await p.waitForTimeout(200);
        await openNav();
      }
      const blessing = options.find((x) =>
        x.label.includes("Blessing Muchineuta"),
      );
      if (blessing) {
        await user.selectOption(blessing.value);
        await p.waitForTimeout(200);
      }
    }
    assert.deepEqual(errors, [], JSON.stringify(errors));
    console.log(
      `PASS ${width}x${height} route, draft, reload, dialog, tabs, user switch, overflow checks`,
    );
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
}
