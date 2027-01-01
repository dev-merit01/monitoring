import { deadlines, harareDay, departmentOwns } from "./calendar.mjs";
import { card, selection, demand, ContractError } from "./service.mjs";
import { periodResult } from "./engine.mjs";

const readers = [
  "manager",
  "admin",
  "reviewer",
  "auditor",
  "secretary",
  "ceo",
  "chair",
  "consultant",
  "moderator",
  "executive",
  "member",
];
const text = (v, max = 1000) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;
const number = (v) =>
  (typeof v === "number" || text(v, 80)) &&
  /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,2})?$/i.test(String(v)) &&
  Number.isFinite(Number(v));
function owns(actor, owner) {
  return departmentOwns(actor.dept, owner);
}
export function canPerformAction(user, op, row, context) {
  if (!user.active || !user.can("View")) return false;
  if (user.role === "Executive Viewer" && op !== "read") return false;
  const manage = ["manager", "admin"].includes(user.id),
    read = readers.includes(user.id),
    live = context.history !== "Standalone";
  switch (op) {
    case "read":
      return read;
    case "submit":
      return (
        row &&
        live &&
        /^Q[1-4]$/.test(context.period) &&
        (manage || owns(user, row.plan.owner)) &&
        user.can("Create/Edit")
      );
    case "verify":
      return (
        row &&
        live &&
        /^Q[1-4]$/.test(context.period) &&
        user.can("Verify Checkpoints") &&
        row.returns.some(
          (r) =>
            r.submitter &&
            r.submitter !== user.id &&
            r.verification === "Pending",
        )
      );
    case "rate:Self":
      return (
        row &&
        live &&
        user.id === (context.version.startsWith("CEO") ? "ceo" : "chair")
      );
    case "rate:Consultant":
      return row && live && user.id === "consultant";
    case "rate:Agreed":
      return row && live && ["manager", "moderator"].includes(user.id);
    case "rules":
    case "resolve":
      return manage && user.can("Manage Settings");
    case "snapshot":
      return read && user.can("Create/Edit");
    case "approve":
      return read && user.can("Approve Board Packs");
    default:
      return false;
  }
}
async function register(db, s) {
  const queries = [
    db
      .prepare(
        "SELECT i.*,p.*,f.level,f.programme FROM indicator i JOIN indicator_plan p USING(code) LEFT JOIN indicator_framework f USING(code) WHERE year=? ORDER BY code",
      )
      .bind(s.year),
    db.prepare("SELECT * FROM indicator_return WHERE year=?").bind(s.year),
    db
      .prepare("SELECT version,ref,code FROM contract_row WHERE version LIKE ?")
      .bind("%_" + s.year + "%"),
  ];
  const [plans, returns, links] = (await db.batch(queries)).map(
    (r) => r.results,
  );
  return plans.map((p) => {
    const plan = { ...p, quarters: JSON.parse(p.quarters) },
      obs = returns
        .filter(
          (r) => r.code === p.code && r.quarter === Number(s.period.slice(1)),
        )
        .map((r) => ({ ...r, evidence: JSON.parse(r.evidence) }));
    return {
      code: p.code,
      ref: p.code,
      name: p.name,
      plan,
      comparison: periodResult(plan, obs, s.period),
      returns: obs,
      source: p.source,
      tiers: {},
      flags: [],
      links: links.filter((l) => l.code === p.code),
    };
  });
}
export async function contractRequest(db, user, url, body = null, file = null) {
  const params = url.searchParams,
    s = selection(params),
    mode = params.get("mode") ?? "score";
  demand(user.active && user.can("View"), "Unavailable operation", 403);
  const read = canPerformAction(user, "read", null, s);
  if (url.pathname.endsWith("/accounts")) {
    demand(!body && user.can("View"), "Directory unavailable", 403);
    return (
      user.loginActors ??
      (await db.prepare("SELECT actor FROM roster_account").all()).results.map(
        (r) => r.actor,
      )
    );
  }
  if (url.pathname.endsWith("/reminders")) {
    demand(!body, "Unknown operation");
    return (
      await db
        .prepare(
          "SELECT * FROM contract_reminder WHERE recipient=? AND day=? ORDER BY due,code",
        )
        .bind(user.id, harareDay())
        .all()
    ).results;
  }
  if (url.pathname.includes("/file/")) {
    const id = url.pathname.split("/").pop();
    const f = await db
      .prepare(
        "SELECT a.*,i.owner FROM contract_attachment a JOIN indicator i USING(code) WHERE id=?",
      )
      .bind(id)
      .first();
    demand(
      f && (read || owns(user, f.owner)) && !body,
      "Evidence unavailable",
      404,
    );
    const { results } = await db
      .prepare(
        "SELECT bytes FROM contract_attachment_chunk WHERE id=? ORDER BY part",
      )
      .bind(id)
      .all();
    return new Response(new Blob(results.map((r) => new Uint8Array(r.bytes))), {
      headers: {
        "content-type": "application/octet-stream",
        "cache-control": "no-store, private",
        "content-disposition":
          "attachment; filename*=UTF-8''" + encodeURIComponent(f.name),
      },
    });
  }
  if (url.pathname.endsWith("/search")) {
    const code = (params.get("q") ?? "").trim().toUpperCase();
    if (body || !text(code, 60)) return [];
    const record = await db
      .prepare("SELECT code,name,owner FROM indicator WHERE code=?")
      .bind(code)
      .first();
    return record && (read || owns(user, record.owner)) ? [record] : [];
  }
  if (url.pathname.includes("/snapshot/")) {
    demand(read && !body, "Unavailable operation", 403);
    const rec = await db
      .prepare(
        "SELECT s.*,a.approver,a.approved_at FROM contract_snapshot s LEFT JOIN contract_approval a USING(id) WHERE s.id=?",
      )
      .bind(url.pathname.split("/").pop())
      .first();
    demand(rec, "Snapshot unavailable", 404);
    const d = JSON.parse(rec.payload),
      t = d.summary;
    const formatted = (n) => (n === null ? "Unrated" : n.toFixed(2));
    const rows = [
      [
        "Score /6",
        "Coverage %",
        "Rated KPIs",
        "Total KPIs",
        "Rated weight",
        "Contract weight",
        "Measured only",
        "Rating basis",
      ],
      [
        formatted(t.score),
        t.coverage,
        t.ratedCount,
        t.count,
        t.ratedWeight,
        t.totalWeight,
        formatted(t.measuredOnly),
        JSON.stringify(t.basis),
      ],
      [
        "Assessment",
        d.history,
        "Rule version",
        d.rules.id,
        "Approval",
        rec.approver ?? "Draft",
        rec.approved_at ?? "",
      ],
      [
        "Section",
        "Contract ref",
        "Indicator",
        "Target",
        "Actual",
        "Weight",
        "Rating",
        "Basis",
        "Contribution",
        "Evidence",
      ],
    ];
    for (const r of d.rows)
      rows.push([
        r.section,
        r.ref,
        r.name,
        r.comparison.target,
        r.comparison.actual,
        r.weight,
        r.effective,
        r.basis,
        r.contribution,
        r.returns.flatMap((x) => x.evidence).join("; "),
      ]);
    for (const issue of d.issues)
      rows.push(["Open reconciliation", issue.description]);
    return {
      id: rec.id,
      title: safeTitle(rec.version) + " performance v" + rec.sequence,
      template: "Scorecard",
      period: rec.period,
      by: rec.generator,
      at: rec.captured,
      approved: !!rec.approver,
      approved_by: rec.approver,
      approved_at: rec.approved_at,
      version: rec.sequence,
      rows: rows.map((r) => r.map((v) => String(v ?? ""))),
    };
  }
  demand(["register", "settings", "score"].includes(mode), "Unknown view");
  demand(mode === "register" || read, "Unavailable operation", 403);
  const result = await card(db, s);
  if (mode === "settings") {
    result.issues = (
      await db
        .prepare("SELECT * FROM contract_issue WHERE status='Open' ORDER BY id")
        .all()
    ).results;
  }
  if (mode === "register") {
    demand(/^Q[1-4]$/.test(s.period), "Choose a quarter");
    const contractRows = result.rows;
    result.rows = (await register(db, s))
      .filter((r) => read || owns(user, r.plan.owner))
      .map((r) => {
        const match = contractRows.find((c) => c.code === r.code);
        return match
          ? {
              ...r,
              tiers: match.tiers,
              basis: match.basis,
              flags: match.flags,
              signed_target: match.signed_target,
              effective: match.effective,
            }
          : r;
      });
    result.summary = {};
    result.sections = {};
    result.issues = [];
    result.snapshots = [];
  }
  result.allowed_actions = ["rules", "resolve", "snapshot", "approve"].filter(
    (op) => canPerformAction(user, op, null, s),
  );
  result.snapshots = result.snapshots.map(({ evidence_authors, ...snap }) => ({
    ...snap,
    allowed_actions:
      !snap.approver &&
      snap.generator !== user.id &&
      !JSON.parse(evidence_authors).includes(user.id) &&
      result.allowed_actions.includes("approve")
        ? ["approve"]
        : [],
  }));
  for (const r of result.rows)
    r.allowed_actions = [
      "submit",
      "verify",
      ...(mode === "score"
        ? ["rate:Self", "rate:Consultant", "rate:Agreed"]
        : []),
    ].filter((op) => canPerformAction(user, op, r, s));
  for (const r of result.rows) {
    r.deadlines = r.comparison.quarters.map((q) => {
      const due = deadlines(s.year, q, user.holidays ?? []),
        obs = r.returns.find((x) => x.quarter === q);
      const submitted = obs?.submitted_at
        ? harareDay(new Date(obs.submitted_at))
        : null;
      return {
        quarter: q,
        ...due,
        timeliness: submitted
          ? submitted > due.submission
            ? "Late"
            : "On time"
          : obs?.actual != null
            ? "Submission date unknown"
            : harareDay() > due.submission
              ? "Overdue"
              : "Awaiting return",
      };
    });
  }
  if (!body) {
    if (params.has("review")) {
      const row = result.rows.find((r) => r.ref === params.get("review"));
      demand(row, "Record unavailable", 404);
      const keys = [
        s.version + "|" + s.period + "|" + s.history + "|" + row.ref,
        ...row.comparison.quarters.map(
          (q) => row.code + "|" + s.year + "|Q" + q,
        ),
      ];
      const entries = await db
        .prepare(
          "SELECT actor,role,action,at,result FROM contract_event WHERE entity IN (" +
            keys.map(() => "?").join(",") +
            ") ORDER BY at DESC",
        )
        .bind(...keys)
        .all();
      return entries.results.map((e) => ({
        ...e,
        result: JSON.parse(e.result).after,
      }));
    }
    return result;
  }
  const { op, requestId } = body;
  const row = result.rows.find((r) => r.ref === body.ref);
  const entity =
    body.id ??
    (["submit", "verify"].includes(op)
      ? [row?.code, s.year, s.period].join("|")
      : [s.version, s.period, s.history, body.ref ?? op].join("|"));
  demand(
    text(requestId, 64) && Number.isSafeInteger(body.generation),
    "Missing command revision",
  );
  const bytes = file ? new Uint8Array(await file.arrayBuffer()) : null;
  const digest = bytes
    ? Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("")
    : null;
  const signature = JSON.stringify({
      s,
      body,
      file: file ? [file.name, file.size, digest] : null,
    }),
    priorEvent = await db
      .prepare("SELECT actor,result FROM contract_event WHERE id=?")
      .bind(requestId)
      .first();
  if (priorEvent) {
    demand(
      priorEvent.actor === user.id &&
        JSON.parse(priorEvent.result).signature === signature,
      "Request ID reused",
      409,
    );
    return { saved: true };
  }
  demand(
    canPerformAction(user, op === "rate" ? "rate:" + body.tier : op, row, s),
    "Unavailable operation",
    403,
  );
  demand(result.generation === body.generation, "Refresh before saving", 409);
  const stmt = (sql, ...args) => db.prepare(sql).bind(...args);
  const statements = [
    stmt(
      "INSERT INTO contract_cas SELECT generation=? FROM contract_generation WHERE id=1",
      body.generation,
    ),
    db.prepare("DELETE FROM contract_cas"),
  ];
  const at = new Date().toISOString(),
    source = "Platform · " + user.id,
    q = Number(s.period.slice(1));
  let before = null,
    after;
  if (op === "submit") {
    demand(
      number(body.actual) && (file || text(body.evidence)),
      "Enter a numeric actual and evidence reference",
    );
    before = row.returns[0] ?? null;
    after = {
      actual: String(body.actual),
      evidence: body.evidence ? [body.evidence] : [],
      submitter: user.id,
      submitted_at: at,
    };
    if (file) {
      statements.push(
        stmt(
          "INSERT INTO contract_attachment VALUES(?,?,?,?,?,?,?,?)",
          requestId,
          row.code,
          s.year,
          q,
          user.id,
          file.name,
          digest,
          bytes.length,
        ),
      );
      for (let i = 0; i < bytes.length; i += 65536)
        statements.push(
          stmt(
            "INSERT INTO contract_attachment_chunk VALUES(?,?,?)",
            requestId,
            i / 65536,
            bytes.slice(i, i + 65536),
          ),
        );
      after.evidence.push("/api/contracts/file/" + requestId);
    }
    statements.push(
      stmt(
        "INSERT INTO indicator_return(code,year,quarter,actual,evidence,submitter,submitted_at,source) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(code,year,quarter) DO UPDATE SET actual=excluded.actual,evidence=excluded.evidence,submitter=excluded.submitter,submitted_at=excluded.submitted_at,source=excluded.source,verifier=NULL,verification='Pending',assessment=NULL,revision=revision+1",
        row.code,
        s.year,
        q,
        after.actual,
        JSON.stringify(after.evidence),
        user.id,
        at,
        source,
      ),
    );
  } else if (op === "verify") {
    demand(
      ["Verified", "Returned"].includes(body.status) && text(body.note),
      "Enter a verification decision and assessment",
    );
    before = row.returns[0];
    after = {
      verification: body.status,
      assessment: body.note,
      verifier: user.id,
    };
    statements.push(
      stmt(
        "UPDATE indicator_return SET verification=?,assessment=?,verifier=?,revision=revision+1 WHERE code=? AND year=? AND quarter=?",
        body.status,
        body.note,
        user.id,
        row.code,
        s.year,
        q,
      ),
    );
  } else if (op === "rate") {
    const tier = body.tier.toLowerCase(),
      value = Number(body.value);
    demand(
      ["self", "consultant", "agreed"].includes(tier) &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= 6 &&
        text(body.note),
      "Enter a 1–6 rating and rationale",
    );
    before = row.rating ?? null;
    after = { tier, value, rationale: body.note };
    statements.push(
      stmt(
        "INSERT INTO contract_rating(version,ref,period,history," +
          tier +
          ",rationale,source) VALUES(?,?,?,?,?,?,?) ON CONFLICT(version,ref,period,history) DO UPDATE SET " +
          tier +
          "=excluded." +
          tier +
          ",rationale=excluded.rationale,source=excluded.source,revision=revision+1",
        s.version,
        row.ref,
        s.period,
        s.history,
        value,
        body.note,
        source,
      ),
    );
  } else if (op === "rules") {
    demand(
      number(body.above) &&
        number(body.exceptional) &&
        Number(body.above) > 1 &&
        Number(body.exceptional) > Number(body.above) &&
        Number(body.exceptional) <= 2,
      "Thresholds must increase between 1 and 2",
    );
    const cutoff = Number(body.reportingQuarter ?? result.reportingQuarter);
    demand(
      Number.isInteger(cutoff) && cutoff >= 1 && cutoff <= 4,
      "Invalid reporting quarter",
    );
    statements.push(
      stmt(
        "INSERT INTO contract_cycle VALUES(?,?) ON CONFLICT(year) DO UPDATE SET reporting_quarter=excluded.reporting_quarter",
        s.year,
        cutoff,
      ),
    );
    before = { ...result.rules, reportingQuarter: result.reportingQuarter };
    after = {
      above: body.above,
      exceptional: body.exceptional,
      reportingQuarter: cutoff,
    };
    statements.push(
      stmt(
        "INSERT INTO contract_rules(above,exceptional,author) VALUES(?,?,?)",
        String(body.above),
        String(body.exceptional),
        user.id,
      ),
    );
  } else if (op === "resolve") {
    before = result.issues.find((i) => i.id === body.id);
    demand(
      before && text(body.note),
      "Choose an open issue and record the decision",
    );
    if (before.id.startsWith("ratings/")) {
      const [, version, period, ref] = before.id.split("/");
      const value = Number(body.agreed);
      demand(
        Number.isInteger(value) && value >= 1 && value <= 6,
        "Choose the reconciled agreed rating",
      );
      statements.push(
        stmt(
          "INSERT INTO contract_rating(version,ref,period,history,agreed,rationale,source) VALUES(?,?,?,'Reconciled',?,?,?) ON CONFLICT(version,ref,period,history) DO UPDATE SET agreed=excluded.agreed,rationale=excluded.rationale,source=excluded.source,revision=revision+1",
          version,
          ref,
          period,
          value,
          body.note,
          source,
        ),
      );
    }
    after = { decision: body.note, status: "Resolved" };
    statements.push(
      stmt(
        "UPDATE contract_issue SET decision=?,status='Resolved',revision=revision+1 WHERE id=?",
        body.note,
        body.id,
      ),
    );
  } else if (op === "snapshot") {
    demand(mode === "score" && result.rows.length, "No scorecard to capture");
    after = {
      id: requestId,
      sequence: (result.snapshots[0]?.sequence ?? 0) + 1,
    };
    statements.push(
      stmt(
        "INSERT INTO contract_snapshot VALUES(?,?,?,?,?,?,?,?)",
        requestId,
        s.version,
        s.period,
        s.history,
        after.sequence,
        user.id,
        at,
        JSON.stringify({ ...result, snapshots: [] }),
      ),
    );
  } else if (op === "approve") {
    const snap = await db
      .prepare(
        "SELECT * FROM contract_snapshot WHERE id=? AND version=? AND period=? AND history=?",
      )
      .bind(body.id, s.version, s.period, s.history)
      .first();
    demand(
      snap && snap.generator !== user.id,
      "Independent approval required",
      403,
    );
    demand(
      !JSON.parse(snap.payload).rows.some((r) =>
        r.returns.some((t) => t.submitter === user.id),
      ),
      "Evidence submitter cannot approve",
      403,
    );
    demand(
      !result.snapshots.find((p) => p.id === body.id)?.approver,
      "Pack already approved",
      409,
    );
    after = { approved_at: at, approver: user.id };
    statements.push(
      stmt("INSERT INTO contract_approval VALUES(?,?,?)", body.id, user.id, at),
    );
  }
  statements.push(
    stmt(
      "INSERT INTO contract_event(id,actor,role,action,entity,prior,result,evidence,at) VALUES(?,?,?,?,?,?,?,?,?)",
      requestId,
      user.id,
      user.role,
      op,
      String(entity),
      JSON.stringify(before),
      JSON.stringify({ after, signature }),
      JSON.stringify(after?.evidence ?? []),
      at,
    ),
  );
  try {
    await db.batch(statements);
  } catch (e) {
    if (/CHECK constraint|UNIQUE constraint/.test(String(e) + String(e.cause)))
      throw new ContractError("Refresh before retrying", 409);
    throw e;
  }
  return { saved: true };
}
const safeTitle = (v) => v.replaceAll("_", " ");
