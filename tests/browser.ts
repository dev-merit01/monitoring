/**
 * Run against an isolated local demo with node --import tsx tests/browser.ts.
 * Use a disposable demo database. PHASE3=1 imports the fictional workbooks
 * and approves one change in addition to recording a synthetic note.
 * No caller credentials, browser storage or external requests are needed by
 * the separate offline rehearsal. This script does not start a web server.
 */
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { AxeBuilder } from "@axe-core/playwright";
import { TOTP } from "otpauth";
import { chromium, type Locator, type Page } from "playwright";
import { cycle } from "./cycle.ts";

const portable = process.env.REHEARSAL_PATH;
const target = portable
  ? pathToFileURL(resolve(portable))
  : new URL(process.env.BASE_URL ?? "http://localhost:3000");
const mode = portable ? "rehearsal" : "service";
const shots = process.env.SHOTS;
const password = portable ? undefined : process.env.DEMO_PASSWORD;
const totpSecret = portable ? undefined : process.env.DEMO_TOTP_SECRET;
const widths = [1440, 1024, 390] as const;
type Width = (typeof widths)[number];
const sizes: Record<Width, number> = { 1440: 960, 1024: 850, 390: 844 };
const findingLog = new Set<string>();
const sensitive = new Set(
  [password, totpSecret].filter((x): x is string => Boolean(x)),
);

if (!portable) {
  assert(
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) &&
      ["http:", "https:"].includes(target.protocol) &&
      !target.username &&
      !target.password,
    "Use a loopback BASE_URL without credentials for a disposable service.",
  );
  assert(
    password && totpSecret,
    "Set DEMO_PASSWORD and DEMO_TOTP_SECRET for service checks.",
  );
}

async function resize(page: Page, width: Width) {
  await page.setViewportSize({ width, height: sizes[width] });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

async function inspect(page: Page, label: string, width: Width) {
  const id = `${mode}-${label}-${width}`;
  const metrics = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    headings: document.querySelectorAll("h1").length,
  }));
  if (metrics.content > metrics.viewport + 1)
    findingLog.add(
      `${id} page overflows ${metrics.content}px into ${metrics.viewport}px`,
    );
  if (metrics.headings !== 1)
    findingLog.add(`${id} found ${metrics.headings} document h1 elements`);
  if (shots) {
    await page.screenshot({
      path: join(shots, id + ".png"),
      fullPage: true,
      animations: "disabled",
      mask:
        label === "login"
          ? []
          : [
              page.locator(
                'input[type="password"], input[autocomplete="one-time-code"]',
              ),
            ],
    });
  }
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  for (const item of audit.violations) {
    for (const node of item.nodes)
      findingLog.add(
        `${id} ${item.id} (${item.impact}): ${node.target.join(" ")} ${node.failureSummary ?? item.help}`,
      );
  }
  const incomplete =
    audit.incomplete.map((rule) => rule.id).join(", ") || "none";
  console.info(
    `${id} automated violations ${audit.violations.length}, manual checks ${incomplete}`,
  );
}

const switcher = (page: Page) =>
  page.getByRole("combobox", { name: "View as", exact: true });
const menuButton = (page: Page) =>
  page.getByRole("button", { name: "Open navigation", exact: true });

async function choosePersona(page: Page, id: string) {
  await switcher(page).waitFor();
  if ((await switcher(page).inputValue()) !== id) {
    await switcher(page).selectOption({ value: id });
    await page.waitForFunction(
      (id) =>
        [...document.querySelectorAll("select")].some(
          (s) =>
            s.getAttribute("aria-label") === "View as" &&
            s.value === id &&
            !s.disabled &&
            s.getClientRects().length > 0,
        ),
      id,
    );
  }
  assert.equal(await switcher(page).inputValue(), id);
}

async function activateByKeyboard(element: Locator) {
  await element.focus();
  assert(
    await element.evaluate((node) => document.activeElement === node),
    "Control cannot receive focus",
  );
  await element.press("Enter");
}

async function navigate(page: Page, title: string) {
  if (await menuButton(page).isVisible()) {
    await activateByKeyboard(menuButton(page));
  }
  const destination = page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("button", { name: new RegExp("^" + title + "( [0-9]+)?$") });
  await activateByKeyboard(destination);
  await page
    .getByRole("heading", { name: title, exact: true })
    .first()
    .waitFor();
}

const openNotes = (page: Page) => navigate(page, "Field notes");

async function checkFocusTrap(page: Page, closeName = "Close") {
  const modal = page.getByRole("dialog");
  const close = modal.getByRole("button", { name: closeName, exact: true });
  await close.focus();
  for (const key of ["Shift+Tab", "Tab"]) {
    await page.keyboard.press(key);
    assert(
      await modal.evaluate(
        (dialog) =>
          dialog.contains(document.activeElement) &&
          document.activeElement?.closest('[aria-hidden="true"]') === null,
      ),
      key + " moved focus outside the active dialog or into hidden content",
    );
  }
  assert(
    await close.evaluate((node) => document.activeElement === node),
    "Focus did not cycle to the first dialog control",
  );
}

async function reconciliation(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const modal = page.getByRole("dialog");
  await choosePersona(page, "manager");
  await navigate(page, "Excel reconciliation");
  await page.getByText("24 sheets", { exact: false }).first().waitFor();
  const files = ["ceo.xlsx", "integrated.xlsx"].map((name) =>
    resolve("fixtures", name),
  );
  const stage = button("Stage workbooks");
  await stage.waitFor();
  await activateByKeyboard(
    page.getByText("Check local copies instead", { exact: true }),
  );
  const picker = page.getByLabel("Check workbook copies", { exact: true });
  await picker.setInputFiles(files.slice(0, 1));
  await page.getByText(/The pair could not be verified/).waitFor();
  assert(await stage.isDisabled(), "An incomplete pair should block staging");
  await picker.setInputFiles(files);
  await page.getByText("Exact match", { exact: true }).waitFor();
  await activateByKeyboard(stage);
  await button("Review import").waitFor();
  await page
    .getByRole("combobox", { name: "Filter by finding" })
    .selectOption("Conflict");
  const conflicts = page
    .getByRole("table", { name: "Workbook reconciliation" })
    .locator("tbody tr");
  const count = await conflicts.count();
  assert(count >= 2, "Expected conflicting source records");
  for (const width of widths) {
    await resize(page, width);
    await inspect(page, "reconcile", width);
  }
  await activateByKeyboard(button("Review import"));
  await checkFocusTrap(page);
  await inspect(page, "review-import", 390);
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  await button("Review import").waitFor();
  await resize(page, 1440);
  await activateByKeyboard(button("Review import"));
  await activateByKeyboard(button("Confirm import"));
  await page.getByRole("heading", { name: "Import receipt" }).waitFor();
  const pending = page.waitForEvent("download");
  await activateByKeyboard(button("Download receipt"));
  const download = await pending;
  assert.equal(
    download.suggestedFilename(),
    "Meridian-demo-reconciliation.json",
  );
  const receipt = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(receipt.batch.stage, "Committed");
  assert.equal(receipt.sheets, 24);
  assert.equal(
    receipt.rows.filter(
      (row: { disposition: string }) => row.disposition === "Conflict",
    ).length,
    count,
  );
  for (const name of ["ceo.xlsx", "integrated.xlsx"]) {
    const digest = createHash("sha256")
      .update(await readFile(join("fixtures", name)))
      .digest("hex");
    assert.equal(receipt.sources[name], digest);
  }
  assert.equal(await stage.count(), 0);
  await choosePersona(page, "auditor");
  await navigate(page, "Excel reconciliation");
  await page.getByRole("heading", { name: "Import receipt" }).waitFor();
  assert.equal(await button("Review import").count(), 0);
  assert.equal(await stage.count(), 0);

  const openTraining = async (id: string) => {
    await choosePersona(page, id);
    await navigate(page, "Indicator register");
    await activateByKeyboard(
      page.getByRole("button", { name: /Training programmes/i }).first(),
    );
    await modal.waitFor();
  };
  await openTraining("reviewer");
  await checkFocusTrap(page);
  await modal.getByLabel("New Q3 target", { exact: true }).fill("11");
  await modal
    .getByLabel("Reason", { exact: true })
    .fill("Proposed extra session for the fictional Q3 intake.");
  await inspect(page, "request-target", 1440);
  await activateByKeyboard(button("Request change"));
  await modal.getByText("Pending", { exact: true }).first().waitFor();
  assert.equal(await button("Approve change").count(), 0);
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  await openTraining("manager");
  await modal.getByText("Pending", { exact: true }).first().waitFor();
  const decision = "TEST-2026-Q3-01";
  await modal.getByLabel("Decision reference", { exact: true }).fill(decision);
  await resize(page, 390);
  await inspect(page, "approve-target", 390);
  await activateByKeyboard(button("Approve change"));
  await modal.getByText("Approved", { exact: true }).first().waitFor();
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  for (const width of widths) {
    await resize(page, width);
    await inspect(page, "register", width);
  }
  await resize(page, 1440);
  console.info(
    "Historical receipt matched both workbooks. Independent Q3 target approval succeeded.",
  );
}

async function run() {
  if (shots) await mkdir(shots, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      reducedMotion: "reduce",
      timezoneId: "Africa/Harare",
      locale: "en-GB",
    });
    // Service-level access and security tests run separately. Limit navigation
    // and requests in this smoke test to the chosen loopback app or local file.
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (
        ["data:", "blob:", "about:"].includes(url.protocol) ||
        (portable
          ? url.protocol === "file:" && url.pathname === target.pathname
          : url.origin === target.origin)
      ) {
        return route.continue();
      }
      findingLog.add("Unexpected browser request to " + url.origin);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.on("pageerror", (e) => findingLog.add("Page exception: " + e.message));
    await page.goto(target.href, { waitUntil: "domcontentloaded" });
    if (!portable && password && totpSecret) {
      const passwordBox = page.getByLabel("Password", { exact: true });
      await passwordBox.waitFor();
      for (const width of widths) {
        await resize(page, width);
        await inspect(page, "login", width);
      }
      await resize(page, 1440);
      await passwordBox.fill(password);
      const code = TOTP.generate({ secret: totpSecret });
      sensitive.add(code);
      await page.getByLabel("One-time code", { exact: true }).fill(code);
      await activateByKeyboard(
        page.getByRole("button", { name: "Sign in", exact: true }),
      );
      await switcher(page).waitFor();
      assert.equal(
        await switcher(page).inputValue(),
        "manager",
        "Expected M&E Manager on service sign-in",
      );
    }
    await choosePersona(page, "manager");
    await resize(page, 1440);
    await inspect(page, "manager", 1440);
    await choosePersona(page, "hr");
    await openNotes(page);
    const observation = "Rehearsal check " + randomUUID().slice(0, 8);
    await page.getByLabel("Observation", { exact: true }).fill(observation);
    await activateByKeyboard(
      page.getByRole("button", { name: "Save note", exact: true }),
    );
    const visibleNote = page.getByText(observation, { exact: true });
    await visibleNote.first().waitFor();
    await choosePersona(page, "finance");
    await openNotes(page);
    assert.equal(
      await visibleNote.count(),
      0,
      "Finance can see an HR-only observation",
    );
    await choosePersona(page, "manager");
    await openNotes(page);
    await visibleNote.first().waitFor();
    assert.equal(
      await visibleNote.count(),
      1,
      "A single submission must produce one note",
    );
    for (const width of widths) {
      await resize(page, width);
      await inspect(page, "notes", width);
    }
    const menu = menuButton(page);
    await activateByKeyboard(menu);
    const nav = page.getByRole("navigation", { name: "Primary" });
    await nav.waitFor();
    await checkFocusTrap(page, "Close navigation");
    await inspect(page, "mobile-nav", 390);
    await page.keyboard.press("Escape");
    await nav.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("aria-label") ===
        "Open navigation",
    );
    await resize(page, 1440);
    const canPersist =
      !portable ||
      (await page.evaluate(() => {
        try {
          const key = "meridian-qa-storage-check";
          localStorage.setItem(key, "1");
          localStorage.removeItem(key);
          return true;
        } catch {
          return false;
        }
      }));
    if (canPersist) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await choosePersona(page, "manager");
      await openNotes(page);
      await visibleNote.first().waitFor();
      console.info("Field note persisted after refresh.");
    } else {
      console.info(
        "Offline storage unavailable. Refresh persistence remains untested.",
      );
    }
    if (process.env.PHASE3 === "1" || process.env.PHASE5 === "1")
      await reconciliation(page);
    if (process.env.PHASE4 === "1" || process.env.PHASE5 === "1")
      await cycle(page, {
        resize,
        inspect,
        choosePersona,
        navigate,
        activateByKeyboard,
        checkFocusTrap,
      });
    if (!portable) {
      await activateByKeyboard(
        page.getByRole("button", { name: "Sign out", exact: true }),
      );
      await page
        .getByRole("button", { name: "Sign in", exact: true })
        .waitFor();
      assert.equal(await visibleNote.count(), 0);
    }
    assert.equal(findingLog.size, 0, [...findingLog].join("\n"));
    console.info(
      `${mode} phase ${process.env.PHASE5 === "1" ? 5 : process.env.PHASE4 === "1" ? 4 : process.env.PHASE3 === "1" ? 3 : 2} smoke passed. Manual accessibility review still required.`,
    );
  } finally {
    await browser.close();
  }
}

run().catch((error: unknown) => {
  let message = error instanceof Error ? error.message : String(error);
  for (const value of sensitive)
    message = message.replaceAll(value, "[redacted]");
  console.error(message);
  process.exitCode = 1;
});
