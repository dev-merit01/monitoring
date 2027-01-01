import assert from "node:assert/strict";
import { request } from "node:http";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { createService } from "../apps/api/service";
import { seedPilot } from "../packages/shared/pilot";
import { accountEmail } from "../packages/shared/work-email";
import { emptyGov, templates } from "../packages/shared/governance";
import type { View } from "../packages/shared";

test("live API independently verifies evidence, serves matching PDF and XLSX figures and revokes sessions", async (t) => {
  const secret = "A".repeat(32),
    password = randomBytes(18).toString("hex");
  const accounts = [
    "manager",
    "admin",
    "ebt-tv-manager",
    "reviewer",
    "ceo",
  ].map((actor) => ({ actor, password, secret }));
  const env = {
    NODE_ENV: "test" as const,
    APP_ENV: "test",
    DEMO_MODE: "1",
    DEMO_DB_DIR: "memory://",
    DEMO_PASSWORD: password,
    DEMO_TOTP_SECRET: secret,
    DEMO_ROSTER_ACCOUNTS: JSON.stringify(accounts),
    DEMO_REQUIRE_ROSTER_TOTP: "false",
  };
  const api = await createService(env);
  t.after(() => api.close());
  const server = await api.app.listen(0, "127.0.0.1");
  const port = server.address().port,
    cookies = new Map<string, string>();
  const call = async (actor: string, path: string, body?: unknown) => {
    const headers: Record<string, string> = {
      Host: "127.0.0.1:4100",
      Origin: "http://localhost:3000",
      Cookie: cookies.get(actor) ?? "",
    };
    let bytes: Buffer | undefined;
    if (body instanceof FormData) {
      const r = new Request("http://localhost", { method: "POST", body });
      headers["Content-Type"] = r.headers.get("content-type")!;
      bytes = Buffer.from(await r.arrayBuffer());
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      bytes = Buffer.from(JSON.stringify(body));
    }
    return new Promise<{ status: number; bytes: Buffer; json: () => any }>(
      (resolve, reject) => {
        const r = request(
          {
            hostname: "127.0.0.1",
            port,
            path: "/api/" + path,
            method: bytes ? "POST" : "GET",
            headers,
          },
          (res) => {
            const chunks: Buffer[] = [];
            if (res.headers["set-cookie"])
              cookies.set(actor, res.headers["set-cookie"][0].split(";")[0]);
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
              const bytes = Buffer.concat(chunks);
              resolve({
                status: res.statusCode!,
                bytes,
                json: () => JSON.parse(bytes.toString()),
              });
            });
          },
        );
        r.on("error", reject);
        r.end(bytes);
      },
    );
  };
  // Match directory mailboxes to provisioned accounts, including case-insensitive full addresses.
  await api.store.change(null, "worker", "configure directory mail", state => {
    (state.governance ??= emptyGov()).staff.push({
      id:"reviewer", name:"Test Verifier", title:"Verifier", dept:"M&E Unit",
      email:"verifier.test@zbc.co.zw", role:"Verifier", active:true
    })
    return state
  });
  for (const invalid of ["verifier.test@example.com", "reviewer@zbc.co.zw"])
    assert.equal((await call("reviewer", "login", { username:invalid, password })).status, 401);
  for (const { actor } of accounts)
    assert.equal(
      (await call(actor, "login", { username: actor === "reviewer" ? "VERIFIER.TEST@ZBC.CO.ZW" : accountEmail(actor), password })).status,
      200,
    );
  await api.store.change(null, "worker", "seed_zbc_data", seedPilot);
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2027-01-29T10:00:00Z"),
  });
  async function command(actor: string, command: object, revision?: number) {
    return call(actor, "command", {
      actor,
      revision: revision ?? (await api.store.read()).revision,
      command,
    });
  }
  const id = "RBM-1",
    milestone = id + "-M3",
    owner = "ebt-tv-manager";
  const form = new FormData();
  form.append(
    "file",
    new Blob(["%PDF-1.4\nZBC acceptance"], { type: "application/pdf" }),
    "verified.pdf",
  );
  form.append(
    "envelope",
    JSON.stringify({
      actor: owner,
      revision: (await api.store.read()).revision,
      command: {
        type: "portfolio",
        op: "submitProgress",
        id,
        milestones: [milestone],
        expenditure: 0,
        note: "Studio commissioning record",
      },
    }),
  );
  const uploaded = await call(owner, "evidence", form);
  assert.equal(uploaded.status, 201, uploaded.bytes.toString().slice(0, 160));
  const review = {
    type: "portfolio",
    op: "verify",
    id,
    milestone,
    note: "Accepted against commissioning record",
  };
  assert.equal((await command(owner, review)).status, 403);
  const rev = uploaded.json().revision;
  const verified = await command("reviewer", review, rev);
  assert.equal(verified.status, 200, verified.bytes.toString().slice(0, 120));
  const conflict = await command("manager", review, rev);
  assert.equal(conflict.status, 409);
  assert.equal(
    conflict
      .json()
      .state.portfolio.projects.find((p: { id: string }) => p.id === id)
      .progress,
    75,
  );
  const packId = crypto.randomUUID();
  assert.equal(
    (
      await command("manager", {
        type: "governance",
        op: "pack",
        id: packId,
        period: "Q1 2027",
        template: templates[0],
        title: "ZBC Q1 commissioning",
      })
    ).status,
    200,
  );
  assert.equal((await call("ceo", "packs/" + packId + "/pdf")).status, 404);
  assert.equal(
    (
      await command("manager", {
        type: "governance",
        op: "approve",
        id: packId,
      })
    ).status,
    403,
  );
  assert.equal(
    (await command("admin", { type: "governance", op: "approve", id: packId }))
      .status,
    200,
  );
  const read = (await call("ceo", "state")).json() as View;
  const snapshot = read.state.governance!.packs.find((p) => p.id === packId)!;
  const metric = snapshot.rows.find(
    (row) => row[0] === "Pockets Hill verified physical completion",
  )!;
  assert.deepEqual(metric, [
    "Pockets Hill verified physical completion",
    "75",
    "%",
    "100",
    "75",
    "At Risk",
  ]);
  assert.ok(
    snapshot.rows.some(
      (row) => row[0] === "Verified project attainment · CEO weights" && row[1] === "81.0%",
    ),
  );
  const pdf = await call("ceo", "packs/" + packId + "/pdf"),
    xlsx = await call("ceo", "packs/" + packId + "/xlsx");
  assert.equal(pdf.status, 200);
  assert.equal(xlsx.status, 200);
  const xml = strFromU8(unzipSync(xlsx.bytes)["xl/worksheets/sheet1.xml"]);
  assert.ok(
    xml
      .split("<row")
      .some((row) => metric.every((cell) => row.includes(">" + cell + "<"))),
  );
  const doc = await PDFDocument.load(pdf.bytes);
  const streams = doc.context
    .enumerateIndirectObjects()
    .map(([, obj]) => obj)
    .filter((o) => o instanceof PDFRawStream);
  const encoded = streams
    .map((s) => Buffer.from(decodePDFRawStream(s).decode()).toString())
    .join("\n");
  const text = [...encoded.matchAll(/<([0-9A-F]+)>\s*Tj/gi)]
    .map((m) => Buffer.from(m[1], "hex").toString("latin1"))
    .join("\n");
  assert.ok(text.includes(metric.join(" | ")));
  const csv = await call(
    "manager",
    "audit.csv?action=Checkpoint%20Verified&officer=reviewer",
  );
  assert.equal(csv.status, 200);
  assert.ok(csv.bytes.includes(Buffer.from(milestone)));
  assert.ok(!csv.bytes.includes(Buffer.from("Measurement submitted")));
  assert.equal((await call("ceo", "audit.csv")).status, 403);
  const deactivated = await command("admin", {
    type: "governance",
    op: "staff",
    data: {
      id: "reviewer",
      name: "Rumbidzai Mavhunga",
      email: "reviewer@example.test",
      title: "M&E Officer",
      dept: "M&E Unit",
      role: "Verifier",
      active: false,
    },
  });
  assert.equal(deactivated.status, 200);
  assert.equal((await call("reviewer", "search?q=RBM-1")).status, 403);
});
