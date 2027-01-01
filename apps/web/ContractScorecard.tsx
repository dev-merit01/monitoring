"use client";
import { useEffect, useState, type FormEvent } from "react";
import {FileCard} from "./Evidence";
import { Drawer, Facts, DialogActions, AuditEntry } from "../../packages/ui";
import type { Pack } from "../../packages/shared/governance";
import { exportPack } from "./GovernanceExports";

type Scalar = number | string | null;
type Summary = {
  score: number | null;
  measuredOnly: number | null;
  coverage: number | null;
  ratedCount: number;
  count: number;
  ratedWeight: number;
  totalWeight: number;
  basis: Record<string, number>;
};
type Return = {
  quarter: number;
  actual: Scalar;
  verification: string;
  assessment: string | null;
  evidence: string[];
  source: string;
};
type Row = {
  ref: string;
  code: string;
  name: string;
  section: string;
  weight: number;
  source: string;
  basis: string;
  effective: number | null;
  signed_target: Scalar;
  links?: { version: string; ref: string }[];
  deadlines: {
    quarter: number;
    submission: string;
    verification: string;
    timeliness: string;
  }[];
  plan: { owner: string; unit: string; level?: string; programme?: string };
  comparison: {
    target: Scalar;
    actual: Scalar;
    alv: Scalar;
    reason: string | null;
    quarters: number[];
    missing: number[];
  };
  returns: Return[];
  tiers: Record<string, number | null>;
  flags: { tier: string; difference: number }[];
  allowed_actions: string[];
};
type Card = {
  reportingQuarter: number;
  generation: number;
  summary: Summary;
  sections: Record<string, Summary>;
  rows: Row[];
  issues: { id: string; description: string; owner: string }[];
  rules: { above: string; exceptional: string };
  allowed_actions: string[];
  snapshots: {
    id: string;
    sequence: number;
    allowed_actions: string[];
    approver: string | null;
  }[];
};
const displayValue = (v: Scalar, unit: string) =>
  v === null || v === ""
    ? "—"
    : new Intl.NumberFormat("en-GB", {
        style: unit === "%" ? "percent" : "decimal",
        maximumFractionDigits: 5,
      }).format(Number(v));
const show = (v: number | null) =>
  v === null ? "Unrated" : v.toFixed(2) + "/6";
async function api(path: string, options?: RequestInit) {
  const r = await fetch("/api/contracts" + path, {
    cache: "no-store",
    ...options,
  });
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw Error(e?.error || "Contract service unavailable");
  }
  return r.json();
}
export function ContractScorecard({
  chair = false,
  mode = "score",
  code,
  onAvailability,
}: {
  chair?: boolean;
  mode?: "score" | "register" | "settings";
  code?: string;
  onAvailability?: (hasRows: boolean) => void;
}) {
  const [period, periodTo] = useState(chair ? "H1" : "Q3"),
    [history, setHistory] = useState("Integrated");
  const [year, setYear] = useState(2026),
    [data, setData] = useState<Card | null>(null),
    [error, fail] = useState(""),
    [busy, working] = useState(false);
  const [selected, select] = useState(code ?? ""),
    [refresh, reload] = useState(0);
  const version = (chair ? "BOARD_CHAIR_" : "CEO_") + year;
  const path = "?" + new URLSearchParams({ version, period, history, mode });
  useEffect(() => {
    let current = true;
    setData(null);
    fail("");
    api(path)
      .then((v) => {
        if (current) {
          setData(v);
          onAvailability?.(v.rows.length > 0);
        }
      })
      .catch((e) => {
        if (current) fail(e.message);
      });
    return () => {
      current = false;
    };
  }, [path, refresh, onAvailability]);
  const [audit, setAudit] = useState<
    {
      at: string;
      actor: string;
      action: string;
      result: { rationale?: string; assessment?: string };
    }[]
  >([]);
  useEffect(() => {
    let live = true;
    setAudit([]);
    if (selected)
      api(path + "&review=" + encodeURIComponent(selected))
        .then((v) => {
          if (live) setAudit(v);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [selected, path, refresh]);
  const row = data?.rows.find((r) => r.ref === selected || r.code === selected);
  async function command(op: string, fields: Record<string, unknown> = {}) {
    if (!data || busy) return;
    working(true);
    fail("");
    try {
      const { file, ...values } = fields;
      const body = JSON.stringify({
        op,
        ref: row?.ref,
        code: row?.code,
        generation: data.generation,
        requestId: crypto.randomUUID(),
        ...values,
      });
      if (file instanceof File && file.size) {
        const form = new FormData();
        form.set("command", body);
        form.set("file", file);
        await api("/upload" + path, { method: "POST", body: form });
      } else
        await api(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        });
      reload((v) => v + 1);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      working(false);
    }
  }
  const submit = (op: string) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void command(op, Object.fromEntries(new FormData(e.currentTarget)));
  };
  async function download(id: string, format: "pdf" | "xlsx") {
    try {
      const p: Pack = await api("/snapshot/" + encodeURIComponent(id));
      await exportPack(p, format, true);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <section className="rb-card">
      {mode === "score" && <h3>Contract assessment</h3>}
      <div className="rb-controls">
        <label>
          Reporting year{" "}
          <input
            type="number"
            min="2000"
            max="2100"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </label>
        <label>
          Period{" "}
          <select
            aria-label="Period"
            value={period}
            onChange={(e) => periodTo(e.target.value)}
          >
            {(chair ? ["H1", "FY"] : ["Q1", "Q2", "Q3", "Q4"]).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        {mode === "score" && (
          <label>
            Assessment{" "}
            <select
              aria-label="Assessment"
              value={history}
              onChange={(e) => setHistory(e.target.value)}
            >
              {(chair
                ? ["Integrated", "Reconciled"]
                : ["Integrated", "Standalone", "Reconciled"]
              ).map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && (
        <p role="alert">
          {error} <button onClick={() => reload((v) => v + 1)}>Refresh</button>
        </p>
      )}
      {!data && !error && <p role="status">Loading contract records…</p>}
      {data && (
        <>
          {mode === "score" && (
            <>
              <h2>
                {period} · {show(data.summary.score)} ·{" "}
                {data.summary.coverage?.toFixed(0) ?? "—"}% of contract weight
                rated ({data.summary.ratedCount}/{data.summary.count} KPIs)
              </h2>
              <p>
                {data.summary.ratedWeight}/{data.summary.totalWeight} weight
                points · Measured-only {show(data.summary.measuredOnly)}
              </p>
              {Object.entries(data.summary.basis).map(([k, n]) => (
                <span className="rb-status" key={k}>
                  {n} {k}
                </span>
              ))}
              <details>
                <summary>Section scores</summary>
                {Object.entries(data.sections).map(([k, s]) => (
                  <p key={k}>
                    {k} · {show(s.score)} · {s.ratedWeight}/{s.totalWeight}{" "}
                    points rated
                  </p>
                ))}
              </details>
            </>
          )}
          {data.issues.length > 0 && mode !== "register" && (
            <details className="contract-reconciliation">
              <summary>{data.issues.length} open reconciliation items</summary>
              {data.issues.map((i) => (
                <p key={i.id}>
                  {i.description} · {i.owner}{" "}
                  {data.allowed_actions.includes("resolve") && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        const note = window.prompt(
                          "Record the reconciliation decision",
                        );
                        if (note) {
                          const agreed = i.id.startsWith("ratings/")
                            ? window.prompt(
                                "Agreed rating for the reconciled assessment (1–6)",
                              )
                            : undefined;
                          if (agreed !== null)
                            void command("resolve", { id: i.id, note, agreed });
                        }
                      }}
                    >
                      Record decision
                    </button>
                  )}
                </p>
              ))}
            </details>
          )}
          {mode === "settings" ? (
            <form onSubmit={submit("rules")}>
              <h3>Proposed rating thresholds</h3>
              <label>
                Closed reporting quarter{" "}
                <input
                  name="reportingQuarter"
                  type="number"
                  min="1"
                  max="4"
                  defaultValue={data.reportingQuarter}
                />
              </label>
              <label>
                Above target multiple{" "}
                <input name="above" defaultValue={data.rules.above} required />
              </label>
              <label>
                Exceptional multiple{" "}
                <input
                  name="exceptional"
                  defaultValue={data.rules.exceptional}
                  required
                />
              </label>
              {data.allowed_actions.includes("rules") && (
                <button disabled={busy}>Save rule version</button>
              )}
            </form>
          ) : (
            <div className="rb-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Indicator",
                      "KPI",
                      "Target",
                      "Actual",
                      ...(mode === "score"
                        ? ["Weight", "Rating basis"]
                        : ["Department"]),
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.ref}>
                      <td>
                        <button onClick={() => select(r.ref)}>{r.code}</button>
                      </td>
                      <td>
                        {r.name}
                        {mode === "register" && (
                          <small>
                            {r.plan.level} · {r.plan.programme}
                          </small>
                        )}
                      </td>
                      <td>{displayValue(r.comparison.target, r.plan.unit)}</td>
                      <td>{displayValue(r.comparison.actual, r.plan.unit)}</td>
                      {mode === "score" ? (
                        <>
                          <td>{r.weight}</td>
                          <td>
                            <span className="rb-status">
                              {r.basis} {r.effective}
                            </span>
                          </td>
                        </>
                      ) : (
                        <td>{r.plan.owner}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data.rows.length && (
                <p>No imported records for this selection.</p>
              )}
            </div>
          )}
          {mode === "score" && (
            <>
              <h3>Board packs</h3>
              {data.allowed_actions.includes("snapshot") && (
                <button disabled={busy} onClick={() => command("snapshot")}>
                  Capture board pack
                </button>
              )}
              {data.snapshots.map((p) => (
                <p key={p.id}>
                  v{p.sequence} · {p.approver ? "Approved" : "Draft"}{" "}
                  {(["pdf", "xlsx"] as const).map((f) => (
                    <button key={f} onClick={() => download(p.id, f)}>
                      {f.toUpperCase()}
                    </button>
                  ))}{" "}
                  {p.allowed_actions.includes("approve") && (
                    <button
                      disabled={busy}
                      onClick={() => command("approve", { id: p.id })}
                    >
                      Approve
                    </button>
                  )}
                </p>
              ))}
            </>
          )}
        </>
      )}
      {row && (
        <Drawer
          className="rb-modal"
          title={row.name}
          kicker={row.code + " · " + period}
          onClose={() => select("")}
        >
          <Facts rows={[[ 'Actual',displayValue(row.comparison.actual,row.plan.unit) ],['Target used',displayValue(row.comparison.target,row.plan.unit)],['ALV',displayValue(row.comparison.alv,row.plan.unit)],['Unit',row.plan.unit],['Signed target',row.signed_target??'—'],['Source',row.source]]}/>
          {row.links?.map((l) => (
            <p key={l.version + l.ref}>
              {l.version} · KPI {l.ref}
            </p>
          ))}
          {row.deadlines.map((d) => (
            <p key={d.quarter}>
              Q{d.quarter} · {d.timeliness} · Submit by {d.submission} · Verify
              by {d.verification}
            </p>
          ))}
          {row.comparison.reason && (
            <p>
              {row.comparison.reason}{" "}
              {row.comparison.missing.map((q) => "Q" + q).join(", ")}
            </p>
          )}
          {Object.entries(row.tiers).map(([k, v]) => (
            <span className="rb-status" key={k}>
              {k} {v ?? "—"}
            </span>
          ))}
          {row.flags.map((f) => (
            <p key={f.tier}>
              <span className="rb-status">Review · ±2 points</span> {f.tier}{" "}
              differs from system by {f.difference} points
            </p>
          ))}
          {row.returns.map((r) => (
            <section key={r.quarter}>
              <b>
                Q{r.quarter} · {displayValue(r.actual, row.plan.unit)}
              </b>
              <p>
                {r.verification} ·{" "}
                {r.assessment ?? "Evidence assessment pending"}
              </p>
              {r.evidence.map((v, i) => (
                <p key={i}>
                  {/^\/api\/contracts\/file\/[a-f0-9-]+$/.test(v) ? (
                    <FileCard name={"Q"+r.quarter+" evidence"} href={v} label="Download evidence" download={true}/>
                  ) : (
                    v
                  )}
                </p>
              ))}
              <small>{r.source}</small>
            </section>
          ))}
          {audit.length > 0 && (
            <details>
              <summary>Decision history ({audit.length})</summary>
              <ol className="hub-timeline">{audit.map((a,i)=><AuditEntry key={i} actor={a.actor} action={a.action} time={new Date(a.at).toLocaleString('en-GB',{timeZone:'Africa/Harare'})}><p>{a.result.rationale??a.result.assessment}</p></AuditEntry>)}</ol>
            </details>
          )}
          {row.allowed_actions.includes("submit") && (
            <form id="contract-submit" onSubmit={submit("submit")}>
              <label>
                Quarter actual{" "}
                {row.plan.unit === "%"
                  ? "(fraction, e.g. 0.75 = 75%)"
                  : row.plan.unit}{" "}
                <input type="number" step="any" name="actual" required />
              </label>
              <label>
                Evidence reference <input name="evidence" />
              </label>
              <label>
                Evidence file{" "}
                <input
                  type="file"
                  name="file"
                  accept=".pdf,.xlsx,.docx,.jpg,.jpeg,.png"
                />
              </label>
              <DialogActions><button className="btn btn-primary" form="contract-submit" disabled={busy}>Submit quarterly return</button></DialogActions>
            </form>
          )}
          {row.allowed_actions.includes("verify") && (
            <form id="contract-verify" onSubmit={submit("verify")}>
              <select name="status">
                <option>Verified</option>
                <option>Returned</option>
              </select>
              <input name="note" placeholder="Evidence assessment" required />
              <DialogActions><button className="btn btn-primary" form="contract-verify" disabled={busy}>Record verification</button></DialogActions>
            </form>
          )}
          {row.allowed_actions.some((a) => a.startsWith("rate:")) && (
            <form id="contract-rate" onSubmit={submit("rate")}>
              <label>
                Rating basis{" "}
                <select name="tier">
                  {row.allowed_actions
                    .filter((a) => a.startsWith("rate:"))
                    .map((a) => (
                      <option key={a}>{a.slice(5)}</option>
                    ))}
                </select>
              </label>
              <input type="number" name="value" min="1" max="6" required />
              <label>
                Rationale <textarea name="note" required />
              </label>
              <DialogActions><button className="btn btn-primary" form="contract-rate" disabled={busy}>Record rating</button></DialogActions>
            </form>
          )}
        </Drawer>
      )}
    </section>
  );
}
