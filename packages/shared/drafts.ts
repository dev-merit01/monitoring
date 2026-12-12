import { z } from "zod";
import { period, RULE_VERSION, display, percent } from "../rules";
import { check, ensure } from "./identity";
import { card } from "./scores";
import type { State } from "./index";

function amount(value: string | null, unit: string) {
  return value === null ? "missing" : unit === "%" ? percent(value) : value;
}
export type Draft = {
  version: number;
  date: string;
  created: string;
  rule: string;
  template: string;
  sections: { title: string; rows: string[] }[];
};
export const canReadDrafts = (actor: string) =>
  actor === "manager" || actor === "auditor";
const commands = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("freeze") }),
  z.strictObject({
    type: z.literal("draftAccess"),
    version: z.int().positive(),
  }),
]);

export function draftCommand(s: State, actor: string, raw: unknown) {
  check(canReadDrafts(actor));
  const parsed = commands.safeParse(raw);
  ensure(parsed.success, "Invalid draft request.");
  const cmd = parsed.data;
  s.drafts ??= [];
  if (cmd.type === "draftAccess") {
    ensure(
      s.drafts.some((d) => d.version === cmd.version),
      "Unknown draft version.",
    );
    s.draftLog ??= [];
    s.draftLog.unshift({
      actor,
      version: cmd.version,
      at: new Date().toISOString(),
    });
    return;
  }
  check(actor === "manager");
  const sections: Draft["sections"] = [];
  const add = (title: string, rows: string[]) =>
    sections.push({
      title,
      rows: rows.length ? rows : ["No entries recorded."],
    });
  const ceo = card(s, "CEO", "Q2"),
    chair = card(s, "BC", "H1");
  const scores = [...ceo.rows, ...chair.rows];
  add("Decisions required", [
    ...s.matters
      .filter((m) => m.status !== "Closed")
      .map(
        (m) =>
          m.id + " | " + m.title + " | " + m.status + " | " + m.expectation,
      ),
    ...s.changes
      .filter((c) => c.status === "Pending")
      .map((c) => c.id + " | Q" + c.quarter + " target request | " + c.reason),
    ...scores
      .filter((r) => r.eligible && r.ratings.agreed == null)
      .map((r) => r.key + " | " + r.review),
  ]);
  add("Exceptions and release checks", [
    "Internal review only. No approval for publication.",
    ...[ceo, chair]
      .filter((c) => Number(c.summary.totalWeight) !== 100)
      .map(
        (c) =>
          c.rows[0].contract +
          " | " +
          c.summary.totalWeight +
          " mapped points against 100 stated. Reconcile weights.",
      ),
    ...scores
      .filter((r) => r.issues.length)
      .map((r) => r.key + " | " + r.issues.join(", ")),
    ...s.returns
      .filter(
        (r) =>
          r.quarter === 2 &&
          r.status === "Conflict" &&
          s.returns.find((t) => t.id === r.id && t.quarter === 2) === r,
      )
      .map((r) => r.id + " | Evidence conflict due " + r.due),
  ]);
  for (const [title, c] of [
    ["CEO | Q2 2026", ceo],
    ["Board Chair | H1 2026", chair],
  ] as const) {
    const a = c.summary;
    add(title, [
      "Provisional score " +
        (a.score === null ? "Not rated" : display(a.score) + " / 6") +
        " | Weight points out of " +
        a.totalWeight +
        ": rated " +
        a.ratedWeight +
        ", measured " +
        a.measuredWeight +
        ", complete " +
        a.completeWeight +
        ", formally verified " +
        a.verifiedWeight,
      ...c.rows.map((r) =>
        [
          r.key,
          r.measure.name,
          r.id,
          "Weight " + r.weight,
          r.measure.unit,
          "Signed annual " + amount(r.signed, r.measure.unit),
          "Actual / milestone " +
            amount(r.result.actual, r.measure.unit) +
            " / " +
            amount(r.result.target, r.measure.unit),
          "System / Self / Consultant / Agreed " +
            [
              r.ratings.system,
              r.ratings.self,
              r.ratings.consultant,
              r.ratings.agreed,
            ]
              .map((n) => n ?? "-")
              .join(" / "),
          r.selected.basis + " " + (r.selected.rating ?? ""),
          "Contribution " + (r.selected.contribution ?? "-"),
          r.review,
          r.assessment,
          "Formal sign-off " + r.formal,
          r.source,
        ].join(" | "),
      ),
    ]);
  }
  add(
    "Strategic Plan | YTD through Q2",
    s.measures
      .filter((m) => m.level.startsWith("SP"))
      .map((m) => {
        const accepted = s.returns.find(
          (t) =>
            t.id === m.id &&
            t.quarter === 2 &&
            t.status === "Accepted" &&
            !t.invalidated,
        );
        const y = period({ ...m, period: "YTD", through: 2 });
        return [
          m.id,
          m.name,
          m.dept,
          m.level,
          "Actual / target " +
            amount(y.actual, m.unit) +
            " / " +
            amount(y.target, m.unit),
          m.unit,
          m.frequency !== "Quarterly"
            ? "Not due · annual survey"
            : y.stale
              ? "Stale"
              : y.status,
          "Register " + m.source,
          accepted
            ? "Q2 revision " + accepted.revision + " · " + accepted.source
            : "Q2 register",
        ].join(" | ");
      }),
  );
  add(
    "Matters arising",
    s.matters.flatMap((m) => [
      [m.id, m.minute, m.title, m.resolution, m.status, m.risk].join(" | "),
      ...m.actions.map((a) =>
        [a.id, a.title, a.owner, a.due, a.status, a.means].join(" | "),
      ),
      ...[
        ...m.history.map((h) => ({ ...h, ref: m.id })),
        ...m.actions.flatMap((a) =>
          a.history.map((h) => ({ ...h, ref: a.id })),
        ),
      ].map((h) =>
        [
          h.ref,
          h.date,
          h.by,
          h.event,
          h.note,
          h.evidence,
          h.previousDue,
          h.revisedDue,
        ]
          .filter(Boolean)
          .join(" | "),
      ),
    ]),
  );
  add("Workbook reconciliation", [
    ...(s.importBatch?.stage === "Committed"
      ? s.importBatch.hashes
      : ["Workbook pair has not been committed."]),
    ...s.findings
      .filter((f) => ["Review", "Missing", "Conflict"].includes(f.disposition))
      .map((f) =>
        [f.source, f.sheet + "!" + f.cell, f.disposition, f.raw, f.reason].join(
          " | ",
        ),
      ),
  ]);
  add(
    "Indicator definitions and inputs",
    s.measures.map((m) =>
      [
        m.id,
        m.name,
        "v" + m.version,
        m.direction,
        m.aggregation,
        m.frequency,
        m.unit,
        "Annual " + amount(m.annual, m.unit),
        "ALV " + (m.alv === null ? "default" : amount(m.alv, m.unit)),
        "Q1 / Q2 targets " +
          m.targets
            .slice(0, 2)
            .map((v) => amount(v, m.unit))
            .join(" / "),
        "Actuals " +
          m.actuals
            .slice(0, 2)
            .map((v) => amount(v, m.unit))
            .join(" / "),
        m.source,
        m.claim,
        m.evidence,
      ].join(" | "),
    ),
  );
  add(
    "Evidence index and review history",
    s.returns
      .filter((r) => r.quarter === 2)
      .flatMap((r) => [
        [
          r.id,
          "Q2 revision " + r.revision,
          r.date,
          r.author,
          r.source,
          r.claim,
          "Reported " + (r.reported ?? "-"),
          "Observed " + (r.observation ?? "-"),
          r.status,
          r.assessment,
          r.invalidated ? "Superseded " + r.invalidated : "Formal " + r.formal,
          r.action,
        ].join(" | "),
        ...r.history.map((h) =>
          [r.id, h.date, h.actor, h.decision, h.note].join(" | "),
        ),
      ]),
  );
  add("Rating and target decisions", [
    ...scores.flatMap((r) =>
      r.history.map((m) =>
        [
          r.key,
          m.ref,
          m.stage,
          m.rating,
          m.by,
          m.date,
          m.reason,
          m.superseded ? "Superseded " + m.superseded : "Current",
        ].join(" | "),
      ),
    ),
    ...s.changes.map((c) =>
      [
        c.id,
        "Q" + c.quarter,
        c.previous + " to " + c.value,
        c.status,
        c.ref,
        c.by,
        c.approver,
        c.reason,
      ].join(" | "),
    ),
  ]);
  s.drafts.unshift({
    version: s.drafts.length + 1,
    created: new Date().toISOString(),
    date: s.date,
    rule: RULE_VERSION,
    template: "Internal Q2 v1",
    sections,
  });
}
