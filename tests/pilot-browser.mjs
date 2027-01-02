/**
 * Browser acceptance of the mock pilot (never the connected production data).
 * pnpm portable && pnpm browser:pilot
 * Optional: PILOT_URL, CHROMIUM_PATH, QA_REPORT, QA_TIMEOUT_MS.
 * A supplied URL is read-only unless QA_MUTATE=1 explicitly authorizes test writes.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 1024, height: 768 },
  { name: "mobile", width: 390, height: 844 },
];
const routes = [
  ["Activities & Issues", "Activities and Issues"],
  ["My Action Queue", "My Action Queue"],
  ["Central Requests", "Central Requests"],
  ["Reporting Cycle & Checkpoints", "Reporting Cycle & Checkpoints"],
  ["Strategic Pillars & KPIs", "Strategic Pillars & KPIs"],
  ["Executive Scorecards", "Executive Scorecards"],
  ["Board & Audit Reports", "Board & Audit Reports"],
  ["Meetings & Decisions", "Meetings & Decisions"],
  ["Workbook & Audit Logs", "Workbook & Audit Logs"],
  ["Settings", "Settings"],
];
const logTabs = [
  "Ratings_Log",
  "Narrative_Log",
  "Error_Log",
  "Source_Log",
  "Published packs",
  "Workbook parity",
  "Workflow history",
];
const findings = [],
  results = [];
const timeout = Number(process.env.QA_TIMEOUT_MS || 8000);
const mutate = !process.env.PILOT_URL || process.env.QA_MUTATE === "1";
let server, browser;

function record(result, check, err) {
  const detail = err instanceof Error ? err.message : String(err);
  const message = `[${result.viewport}] ${check}: ${detail}`;
  result.findings.push(message);
  findings.push(message);
}

async function main() {
  let base = process.env.PILOT_URL;
  if (!base) {
    const html = await readFile(
      new URL("../dist/Meridian_Demo.html", import.meta.url),
    );
    server = createServer((_req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(html);
    });
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    base = `http://127.0.0.1:${server.address().port}/`;
  }
  const url = new URL(base);
  assert.ok(
    ["http:", "https:"].includes(url.protocol),
    "PILOT_URL must be a plain HTTP(S) URL, not a Markdown link",
  );
  url.searchParams.set("pilot", "1");
  url.searchParams.set("view", "ceo-performance");
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
    args: ["--no-sandbox"],
  });

  for (const vp of viewports) {
    const result = {
      viewport: vp.name,
      width: vp.width,
      height: vp.height,
      routes: [],
      checks: [],
      cls: 0,
      clsSupported: false,
      consoleErrors: [],
      pageErrors: [],
      findings: [],
      skipped: [],
    };
    results.push(result);
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.on("console", (msg) => {
      if (msg.type() === "error") result.consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => result.pageErrors.push(String(err)));
    page.on("response", (res) => {
      if (res.request().isNavigationRequest() && res.status() >= 400)
        record(result, "HTTP navigation", `${res.status()} ${res.url()}`);
    });

    // CLS is the maximum session window, not a lifetime sum; reloads each start
    // a new document. Keep the worst document value for each viewport.
    await page.addInitScript(() => {
      const supported =
        PerformanceObserver.supportedEntryTypes?.includes("layout-shift") ??
        false;
      window.__pilotCLS = { supported, max: 0 };
      if (!supported) return;
      let sum = 0,
        start = 0,
        last = 0;
      const consume = (entries) => {
        for (const entry of entries) {
          if (entry.hadRecentInput) continue;
          if (
            !sum ||
            entry.startTime - last > 1000 ||
            entry.startTime - start > 5000
          ) {
            sum = entry.value;
            start = entry.startTime;
          } else sum += entry.value;
          last = entry.startTime;
          window.__pilotCLS.max = Math.max(window.__pilotCLS.max, sum);
        }
      };
      const observer = new PerformanceObserver((list) =>
        consume(list.getEntries()),
      );
      observer.observe({ type: "layout-shift", buffered: true });
      window.__pilotCLS.flush = () => consume(observer.takeRecords());
    });

    async function snapshot() {
      const metrics = await page.evaluate(() => {
        window.__pilotCLS?.flush?.();
        const root = document.documentElement;
        return {
          cls: window.__pilotCLS?.max ?? 0,
          supported: window.__pilotCLS?.supported ?? false,
          overflow: root.scrollWidth > root.clientWidth + 1,
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
        };
      });
      result.cls = Math.max(result.cls, metrics.cls);
      result.clsSupported ||= metrics.supported;
      return metrics;
    }
    async function check(label, fn) {
      try {
        await fn();
        result.checks.push({ name: label, status: "PASS" });
      } catch (err) {
        result.checks.push({ name: label, status: "FAIL" });
        record(result, label, err);
      }
    }
    async function openNav() {
      const nav = page.getByRole("navigation", { name: "Primary" });
      if (await nav.isVisible()) return nav;
      await page
        .getByRole("button", { name: "Open navigation", exact: true })
        .click();
      await nav.waitFor({ state: "visible" });
      return nav;
    }
    function heading(title) {
      return page
        .locator("#workspace-main")
        .getByRole("heading", { name: title, exact: true });
    }
    async function go(label, title = label) {
      const nav = await openNav();
      // The shell uses both links and buttons. Require every label rather than
      // silently skipping a missing link; the queue may include a count badge.
      const control = nav.getByText(label, { exact: true });
      await control.waitFor({ state: "visible" });
      await control.click();
      await heading(title).waitFor({ state: "visible" });
      await page.waitForTimeout(180);
    }
    async function inspectRoute(label, title) {
      await go(label, title);
      const body = await page.locator("body").innerText();
      assert.doesNotMatch(body, /meridian m&e/i, "stale branding");
      const metrics = await snapshot();
      result.routes.push({ label, url: page.url(), ...metrics });
      assert.equal(
        metrics.overflow,
        false,
        `horizontal page overflow: ${metrics.scrollWidth} vs ${metrics.clientWidth}`,
      );
      if (label === "Strategic Pillars & KPIs") {
        assert.equal(
          await page
            .locator('input[type="file"], [data-testid*="dropzone"]')
            .count(),
          0,
          "unexpected departmental file control",
        );
      }
    }

    try {
      await check("initial pilot load", async () => {
        const response = await page.goto(url.href, {
          waitUntil: "domcontentloaded",
        });
        assert.ok(response?.ok(), `initial HTTP status ${response?.status()}`);
        await heading("Executive Scorecards").waitFor();
        await snapshot();
      });
      for (const [label, title] of routes)
        await check(`route: ${label}`, () => inspectRoute(label, title));
      await check(
        "moderation drawer focus trap, Escape and focus restoration",
        async () => {
          await go("Executive Scorecards");
          const opener = page
            .getByRole("button", { name: "Moderate", exact: true })
            .first();
          await opener.click();
          const drawer = page.getByRole("dialog", {
            name: "Agreed rating moderation",
          });
          await drawer.waitFor();
          for (const key of ["Tab", "Tab", "Shift+Tab", "Shift+Tab"]) {
            await page.keyboard.press(key);
            assert.ok(
              await drawer.evaluate((el) =>
                el.contains(document.activeElement),
              ),
              "keyboard focus escaped drawer",
            );
          }
          await page.keyboard.press("Escape");
          await drawer.waitFor({ state: "hidden" });
          assert.ok(
            await opener.evaluate((el) => el === document.activeElement),
            "focus not restored to opener",
          );
        },
      );
      await check("audit register tabs", async () => {
        await go("Workbook & Audit Logs");
        for (const tab of logTabs) {
          const control = page.getByRole("button", { name: tab, exact: true });
          await control.click();
          assert.equal(await control.getAttribute("aria-pressed"), "true");
          await page.getByRole("region", { name: tab, exact: true }).waitFor();
        }
      });
      if (mutate) {
        await check(
          "numeric actuals, save spinner, reload and source persistence",
          async () => {
            await go("Strategic Pillars & KPIs");
            const actual = page.getByLabel("CEO-15 actual", { exact: true });
            const previous = await actual.inputValue();
            await actual.fill("N/A");
            assert.equal(
              await actual.inputValue(),
              previous,
              "non-numeric actual accepted",
            );
            await actual.fill("-12.25");
            assert.equal(await actual.inputValue(), "-12.25");
            await actual.fill("100");
            await page.getByLabel("CEO-15 document title").fill("QA ledger");
            await page.getByLabel("CEO-15 page or section").fill("Page 4");
            const save = page.getByRole("button", {
              name: "Save Draft",
              exact: true,
            });
            await save.scrollIntoViewIfNeeded();
            const before = await save.boundingBox();
            await save.click();
            await page.waitForFunction(
              () => document.querySelector('button[aria-busy="true"]') !== null,
            );
            const during = await save.boundingBox();
            assert.ok(
              before &&
                during &&
                ["x", "y", "width", "height"].every(
                  (k) => Math.abs(before[k] - during[k]) <= 1,
                ),
              "spinner caused button geometry shift",
            );
            await page.waitForFunction(
              () => document.querySelector('button[aria-busy="true"]') === null,
            );
            await snapshot();
            await page.reload({ waitUntil: "domcontentloaded" });
            await heading("Strategic Pillars & KPIs").waitFor();
            await page.waitForFunction(
              () =>
                document.querySelector('input[aria-label="CEO-15 actual"]')
                  ?.value === "100",
            );
            assert.equal(
              await page.getByLabel("CEO-15 document title").inputValue(),
              "QA ledger",
            );
            assert.equal(
              await page.getByLabel("CEO-15 page or section").inputValue(),
              "Page 4",
            );
          },
        );
        await check("test-user switches and shared mock draft", async () => {
          await openNav();
          const user = page.getByRole("combobox", {
            name: /^(View as|Switch test user)$/,
          });
          await user.waitFor();
          const options = await user
            .locator("option")
            .evaluateAll((els) =>
              els
                .map((x) => ({ value: x.value, label: x.textContent }))
                .filter((x) => x.value),
            );
          assert.ok(
            options.length > 1,
            "test-user selector has fewer than two users",
          );
          const blessing = options.find((x) =>
            x.label.includes("Blessing Muchineuta"),
          );
          assert.ok(blessing, "Blessing Muchineuta is missing");
          for (const item of [
            ...options.filter((x) => x.value !== blessing.value),
            blessing,
          ]) {
            await openNav();
            await user.selectOption(item.value);
            await openNav();
            await user.waitFor();
            await page.waitForFunction(
              ({ name, value }) =>
                Array.from(
                  document.querySelectorAll(".shell-test-switch select"),
                ).some(
                  (el) =>
                    el.value === value && el.getBoundingClientRect().width > 0,
                ) &&
                Array.from(document.querySelectorAll(".mod-role b")).some(
                  (el) => el.textContent.trim() === name,
                ),
              { name: item.label.split(" · ")[0], value: item.value },
            );
            assert.equal(
              await user.inputValue(),
              item.value,
              `switch failed: ${item.label}`,
            );
          }
          await go("Strategic Pillars & KPIs");
          assert.equal(
            await page
              .getByLabel("CEO-15 actual", { exact: true })
              .inputValue(),
            "100",
            "draft disappeared after user switch",
          );
        });
      } else
        result.skipped.push(
          "Draft write, reload and test-user mutation tests require local mock or QA_MUTATE=1",
        );
      await check("final layout and CLS", async () => {
        const metrics = await snapshot();
        assert.equal(metrics.overflow, false, "horizontal page overflow");
        assert.ok(
          result.clsSupported,
          "layout-shift PerformanceObserver unsupported",
        );
        assert.ok(
          result.cls <= 0.1,
          `CLS ${result.cls.toFixed(4)} exceeds 0.1`,
        );
      });
      if (result.consoleErrors.length)
        record(result, "console errors", result.consoleErrors.join("\n"));
      if (result.pageErrors.length)
        record(result, "page errors", result.pageErrors.join("\n"));
    } finally {
      await context.close();
      console.log(JSON.stringify(result));
    }
  }
}

try {
  await main();
} catch (err) {
  findings.push(`[runner] ${err.message ?? err}`);
} finally {
  await browser?.close();
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (process.env.QA_REPORT)
    await writeFile(
      process.env.QA_REPORT,
      JSON.stringify({ findings, results }, null, 2) + "\n",
    );
}
if (findings.length) {
  console.error("QA FINDINGS:\n" + findings.join("\n"));
  process.exitCode = 1;
} else {
  console.log(
    mutate
      ? "ALL BROWSER ACCEPTANCE CHECKS PASSED"
      : "READ-ONLY BROWSER CHECKS PASSED; mutation tests skipped",
  );
}
