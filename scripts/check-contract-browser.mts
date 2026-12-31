import { execFileSync } from "node:child_process";
import { createService } from "../apps/api/service.ts";
import { TOTP, Secret } from "otpauth";
import { randomUUID } from "node:crypto";
import { copyFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import express from "express";
import http from "node:http";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
const password = randomUUID(),
  secret = new Secret({ size: 20 }).base32,
  origin = "http://127.0.0.1:4191";
const source = process.argv[2];
assert(source, "Pass the private seeded UAT database path");
const dir = mkdtempSync(join(tmpdir(), "zbc-scorecard-"));
const database = join(dir, "test.sqlite");
copyFileSync(source, database);
const svc = await createService({
  DEMO_MODE: "1",
  APP_ENV: "test",
  DEMO_DB_DIR: "memory://",
  ZBC_CONTRACT_DB: database,
  DEMO_PASSWORD: password,
  DEMO_TOTP_SECRET: secret,
  API_ORIGIN: origin,
});
await svc.app.listen(4100, "127.0.0.1");
const app = express();
app.use("/api", (req, res) => {
  const proxy = http.request(
    {
      hostname: "127.0.0.1",
      port: 4100,
      path: req.originalUrl,
      method: req.method,
      headers: { ...req.headers, host: "127.0.0.1:4100" },
    },
    (reply) => {
      res.writeHead(reply.statusCode!, reply.headers);
      reply.pipe(res);
    },
  );
  req.pipe(proxy);
});
app.use(express.static("cloudflare/dist"));
const server = app.listen(4191, "127.0.0.1");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.setDefaultTimeout(16000);
  page.on("pageerror", (e) => console.log("Page error", e.message));
  const login = await ctx.request.post(origin + "/api/login", {
    headers: { Origin: origin },
    data: { password, otp: new TOTP({ secret }).generate() },
  });
  assert.equal(login.status(), 200);
  await page.goto(origin + "/?view=ceo-performance");
  for (const [chair, h, p, expected] of [
    [false, "Integrated", "Q1", "2.95"],
    [false, "Standalone", "Q1", "2.47"],
    [false, "Integrated", "Q2", "3.55"],
    [false, "Standalone", "Q2", "3.05"],
    [false, "Integrated", "Q3", "4.52"],
    [false, "Integrated", "Q4", "Unrated"],
    [true, "Integrated", "H1", "3.49"],
    [true, "Integrated", "FY", "Unrated"],
  ] as const) {
    await page
      .getByRole("button", {
        name: chair ? "Board Chair Scorecard" : "CEO Scorecard",
        exact: true,
      })
      .click();
    await page.getByLabel("Assessment", { exact: true }).selectOption(h);
    await page.getByLabel("Period", { exact: true }).selectOption(p);
    await page
      .getByRole("heading", {
        name: new RegExp(
          p +
            " · " +
            expected.replace(".", "\\.") +
            (expected === "Unrated" ? "" : "/6"),
        ),
      })
      .waitFor();
    assert.equal(
      await page
        .getByRole("navigation", { name: "Primary" })
        .locator("a,button")
        .count(),
      8,
    );
    await page.getByRole("button", { name: "Capture board pack" }).click();
    await page
      .getByText(/v1 · Draft/)
      .first()
      .waitFor();
    for (const fmt of ["PDF", "XLSX"]) {
      const wait = page.waitForEvent("download");
      await page
        .getByRole("button", { name: fmt, exact: true })
        .first()
        .click();
      const file = await wait,
        bytes = readFileSync((await file.path())!);
      if (fmt === "PDF") {
        const content = execFileSync(
          "pdftotext",
          ["-layout", await file.path(), "-"],
          { encoding: "utf8" },
        );
        assert(content.includes(expected));
        if (chair && p === "H1") assert(content.includes("3.79"));
        const pdf = await PDFDocument.load(bytes);
        assert(pdf.getPageCount() > 0);
        assert(Math.abs(pdf.getPage(0).getSize().width - 595.28) < 0.01);
      } else {
        const zip = unzipSync(bytes);
        const xml = strFromU8(zip["xl/worksheets/sheet1.xml"]);
        assert(xml.includes(">" + expected + "<"));
        if (chair && p === "H1") assert(xml.includes(">3.79<"));
      }
    }
    console.log(
      "Verified screen and exports",
      chair ? "Chair" : "CEO",
      p,
      h,
      expected,
    );
  }
  await page.getByLabel("Period", { exact: true }).selectOption("FY");
  await page.getByRole("heading", { name: /FY · Unrated/ }).waitFor();
  await page.getByLabel("Period", { exact: true }).selectOption("H1");
  await page
    .getByRole("button", { name: "OC1.1", exact: true })
    .first()
    .click();
  await page.getByRole("dialog").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.getByRole("dialog").isVisible());
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log("Verified eight-link sidebar and mobile drawer.");
} finally {
  await browser.close();
  server.close();
  await svc.close();
  rmSync(dir, { recursive: true, force: true });
}
