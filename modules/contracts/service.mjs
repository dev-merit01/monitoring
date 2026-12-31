import { evaluate, summarize } from "./engine.mjs";

export class ContractError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export const demand = (condition, message, status) => {
  if (!condition) throw new ContractError(message, status);
};
export function selection(params) {
  const version = params.get("version") ?? "CEO_2026",
    history = params.get("history") ?? "Integrated";
  const match = /^(CEO|BOARD_CHAIR)_(\d{4})(?:_v\d+)?$/.exec(version);
  demand(match, "Unknown contract");
  const chair = match[1] === "BOARD_CHAIR",
    period = params.get("period") ?? (chair ? "H1" : "Q3");
  demand(
    (chair ? ["H1", "FY"] : ["Q1", "Q2", "Q3", "Q4"]).includes(period),
    "Unknown reporting period",
  );
  demand(
    ["Integrated", "Standalone", "Reconciled"].includes(history) &&
      !(chair && history === "Standalone"),
    "Unknown assessment",
  );
  return { version, period, history, year: Number(match[2]) };
}
export async function card(db, s) {
  const statement = (sql, ...args) =>
    args.length ? db.prepare(sql).bind(...args) : db.prepare(sql);
  const queries = [
    statement(
      "SELECT * FROM contract_row WHERE version=? ORDER BY rowid",
      s.version,
    ),
    statement(
      "SELECT i.*,p.annual,p.alv,p.quarters,p.source FROM indicator i JOIN indicator_plan p USING(code) WHERE p.year=?",
      s.year,
    ),
    statement("SELECT * FROM indicator_return WHERE year=?", s.year),
    statement(
      "SELECT * FROM contract_rating WHERE version=? AND period=? AND history=?",
      s.version,
      s.period,
      s.history,
    ),
    statement("SELECT * FROM contract_rules ORDER BY id DESC LIMIT 1"),
    statement(
      "SELECT * FROM contract_issue WHERE status='Open' AND (affected LIKE ? OR affected=?) ORDER BY id",
      s.version + "|%",
      s.version,
    ),
    statement(
      "SELECT s.id,s.sequence,s.captured,s.generator,a.approver,a.approved_at,(SELECT json_group_array(DISTINCT json_extract(obs.value,'$.submitter')) FROM json_each(s.payload,'$.rows') row JOIN json_each(row.value,'$.returns') obs WHERE json_extract(obs.value,'$.submitter') IS NOT NULL) evidence_authors FROM contract_snapshot s LEFT JOIN contract_approval a USING(id) WHERE s.version=? AND s.period=? AND s.history=? ORDER BY sequence DESC",
      s.version,
      s.period,
      s.history,
    ),
    statement("SELECT generation FROM contract_generation WHERE id=1"),
    statement(
      "SELECT reporting_quarter FROM contract_cycle WHERE year=?",
      s.year,
    ),
  ];
  const [
    mapping,
    plans,
    returns,
    ratings,
    rules,
    issues,
    snapshots,
    clock,
    cycle,
  ] = (await db.batch(queries)).map((r) => r.results);
  const byCode = new Map(
    plans.map((p) => [p.code, { ...p, quarters: JSON.parse(p.quarters) }]),
  );
  const rows = mapping.map((row) => {
    const plan = byCode.get(row.code),
      rating = ratings.find((r) => r.ref === row.ref);
    let result = evaluate(
      row,
      plan,
      returns
        .filter((r) => r.code === row.code)
        .map((r) => ({ ...r, evidence: JSON.parse(r.evidence) })),
      rating,
      s.period,
      rules[0],
      cycle[0]?.reporting_quarter ?? 4,
    );
    // Historical standalone and reconciled assessments have explicit decisions only.
    if (
      (s.history === "Standalone" && result.basis !== "Agreed") ||
      (s.history === "Reconciled" && result.basis === "System")
    )
      result = {
        ...result,
        basis: "Unrated",
        effective: null,
        contribution: null,
      };
    return result;
  });
  return {
    ...s,
    rows,
    summary: summarize(rows),
    sections: Object.fromEntries(
      [...new Set(rows.map((r) => r.section))].map((section) => [
        section,
        summarize(rows.filter((r) => r.section === section)),
      ]),
    ),
    issues,
    snapshots,
    rules: rules[0],
    reportingQuarter: cycle[0]?.reporting_quarter ?? 4,
    generation: clock[0].generation,
  };
}
