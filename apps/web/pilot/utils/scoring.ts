import type {
  Indicator,
  Period,
  PilotState,
  QuarterlyReturn,
  Rating,
  Rag,
  Ruleset,
} from "../types";
export const sections = {
  A1: "Outcomes",
  A2: "Outputs",
  B: "Service Delivery",
  C: "Resources",
  D: "Cross-Cutting",
} as const;
export const ragLabels: Rag[] = [
  "Achieved",
  "Within ALV",
  "Off-track",
  "Incomplete",
  "Not reported",
  "No target",
];
export function quarters(period: Period): number[] {
  return period === "FY" ? [1, 2, 3, 4] : period === "H1" ? [1, 2] : [period];
}
export function compare(
  indicator: Indicator,
  returns: QuarterlyReturn[],
  period: Period,
  rules: Ruleset,
) {
  const window = quarters(period);
  const targets = window.map((q) => indicator.targets[q - 1] ?? null);
  const actuals = window.map(
    (q) =>
      returns.find((r) => r.indicatorId === indicator.id && r.quarter === q)
        ?.actual ?? null,
  );
  const aggregate = (values: (number | null)[]) => {
    const measured = values.filter(
      (v): v is number => v !== null && Number.isFinite(v),
    );
    return measured.length
      ? indicator.aggregation === "Sum"
        ? measured.reduce((a, b) => a + b, 0)
        : measured.at(-1)!
      : null;
  };
  const target =
      indicator.aggregation === "Latest" ? targets.at(-1)! : aggregate(targets),
    actual =
      indicator.aggregation === "Latest" ? actuals.at(-1)! : aggregate(actuals);
  const allowance =
    (indicator.alv ??
      Math.abs(indicator.annualTarget ?? 0) * rules.defaultAlv) *
    (indicator.aggregation === "Sum" ? window.length / 4 : 1);
  const incomplete =
    indicator.aggregation === "Latest"
      ? actuals.at(-1) === null || targets.at(-1) === null
      : rules.id === "legacy" && period === "FY"
        ? actuals.at(-1) === null
        : targets.some((t, i) => t !== null && actuals[i] === null);
  return {
    target,
    actual,
    allowance,
    incomplete,
    hasObservation: actuals.some((a) => a !== null),
  };
}
export function propose(
  c: Pick<
    ReturnType<typeof compare>,
    "target" | "actual" | "allowance" | "incomplete"
  >,
  direction: Indicator["direction"],
  rules: Ruleset,
): Rating | null {
  const { target: t, actual: a, allowance, incomplete } = c;
  if (
    t === null ||
    a === null ||
    !Number.isFinite(t) ||
    !Number.isFinite(a) ||
    incomplete
  )
    return null;
  const lower = direction === "Lower",
    miss = lower ? a - t : t - a;
  if (t <= 0) return miss <= 0 ? 4 : lower && miss <= allowance ? 3 : 2;
  if (!lower && a <= 0) return 1;
  const meets = (threshold: number) =>
    lower ? a <= t * (2 - threshold) + 1e-9 : a + 1e-9 >= t * threshold;
  if (meets(rules.exceptional)) return 6;
  if (meets(rules.above)) return 5;
  if (meets(1)) return 4;
  return miss <= allowance + 1e-9 ? 3 : 2;
}
export function evaluate(
  state: PilotState,
  indicator: Indicator,
  period: Period,
) {
  const rules = state.rulesets.find((r) => r.id === state.activeRuleset)!;
  const comparison = compare(indicator, state.returns, period, rules);
  const system = propose(comparison, indicator.direction, rules);
  const log = state.ratings.find(
    (r) => r.indicatorId === indicator.id && r.period === period,
  );
  const self = log?.self ?? null,
    consultant = log?.consultant ?? null,
    agreed = log?.agreed ?? null;
  const effective =
    comparison.target === null
      ? null
      : (agreed ?? consultant ?? self ?? system);
  const variance =
    system === null
      ? 0
      : Math.max(
          0,
          ...[self, consultant]
            .filter((r): r is Rating => r !== null)
            .map((r) => Math.abs(r - system)),
        );
  const started = state.returns.some(
    (r) =>
      r.indicatorId === indicator.id &&
      quarters(period).includes(r.quarter) &&
      r.comment.trim() !== "",
  );
  const rag: Rag =
    comparison.target === null
      ? "No target"
      : comparison.actual === null
        ? started || comparison.hasObservation
          ? "Incomplete"
          : "Not reported"
        : comparison.incomplete
          ? "Incomplete"
          : system !== null && system >= 4
            ? "Achieved"
            : system === 3
              ? "Within ALV"
              : "Off-track";
  return {
    indicator,
    comparison,
    system,
    self,
    consultant,
    agreed,
    effective,
    variance,
    rag,
  };
}
export type Evaluated = ReturnType<typeof evaluate>;
export function summarize(rows: Evaluated[]) {
  // Only contractual indicators can contribute to a score or coverage.
  rows = rows.filter((r) => r.indicator.contract !== "Strategic");
  const weight = (rs: Evaluated[]) =>
    rs.reduce((sum, r) => sum + r.indicator.weight, 0);
  const rated = rows.filter((r) => r.effective !== null);
  const measured = rated.filter((r) => r.system !== null);
  const score = (rs: Evaluated[]) =>
    weight(rs)
      ? rs.reduce((s, r) => s + r.indicator.weight * r.effective!, 0) /
        weight(rs)
      : null;
  const total = weight(rows),
    ratedWeight = weight(rated);
  return {
    score: score(rated),
    measuredOnly: score(measured),
    total,
    ratedWeight,
    coverage: total ? (100 * ratedWeight) / total : 0,
    unmeasuredWeight: total - weight(measured),
    count: rows.length,
    measuredWeight: weight(measured),
    weightedPoints: rated.reduce(
      (sum, r) => sum + (r.indicator.weight * r.effective!) / 100,
      0,
    ),
  };
}
export function needsModeration(
  state: PilotState,
  row: Evaluated,
  period: Period,
) {
  return (
    row.comparison.target !== null &&
    ((row.variance >= 2 && row.agreed === null) ||
      state.returns.some(
        (r) =>
          r.indicatorId === row.indicator.id &&
          quarters(period).includes(r.quarter) &&
          r.flagged,
      ))
  );
}
export function counts(rows: Evaluated[]) {
  return Object.fromEntries(
    ragLabels.map((label) => [
      label,
      rows.filter((r) => r.rag === label).length,
    ]),
  ) as Record<Rag, number>;
}
export const scoreText = (value: number | null) =>
  value === null ? "Unrated" : value.toFixed(2) + " / 6";

export function onTrackRate(rag: Record<Rag, number>) {
  const reported = rag.Achieved + rag["Within ALV"] + rag["Off-track"];
  return reported
    ? (100 * (rag.Achieved + rag["Within ALV"])) / reported
    : null;
}
