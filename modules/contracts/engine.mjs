// All comparisons and weighted sums use base-ten integers. Convert to a JS number only for display.
function decimal(value) {
  const [mantissa, exponent = "0"] = String(value).toLowerCase().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const scale = fraction.length - Number(exponent);
  return [
    BigInt(whole + fraction) * 10n ** BigInt(Math.max(0, -scale)),
    Math.max(0, scale),
  ];
}
function operate(a, b, operation) {
  const [x, m] = decimal(a),
    [y, n] = decimal(b);
  const scale = operation === "multiply" ? m + n : Math.max(m, n);
  const left = x * 10n ** BigInt(scale - m),
    right = y * 10n ** BigInt(scale - n);
  if (operation === "compare") return left < right ? -1 : Number(left > right);
  const value =
    operation === "multiply"
      ? x * y
      : operation === "subtract"
        ? left - right
        : left + right;
  const digits = String(value < 0n ? -value : value).padStart(scale + 1, "0");
  return (
    (value < 0n ? "-" : "") +
    (scale ? digits.slice(0, -scale) + "." + digits.slice(-scale) : digits)
  );
}
const add = (a, b) => operate(a, b, "add"),
  sub = (a, b) => operate(a, b, "subtract"),
  mul = (a, b) => operate(a, b, "multiply"),
  cmp = (a, b) => operate(a, b, "compare");
const present = (v) =>
  v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const sum = (values) => values.reduce(add, "0");
const windows = {
  Q1: [1],
  Q2: [2],
  Q3: [3],
  Q4: [4],
  H1: [1, 2],
  FY: [1, 2, 3, 4],
};

export function periodResult(plan, returns, period) {
  const quarters = windows[period],
    closing = quarters.at(-1);
  const targets = quarters.map((q) => plan.quarters[q - 1]);
  const observations = quarters.map(
    (q) => returns.find((r) => r.quarter === q)?.actual ?? null,
  );
  const flow = plan.mode === "Sum";
  const aggregate = (values) => {
    const numeric = values.filter(present);
    return numeric.length ? (flow ? sum(numeric) : numeric.at(-1)) : null;
  };
  const target =
    period === "FY" && present(plan.annual) ? plan.annual : aggregate(targets);
  const actual = aggregate(observations);
  const annualAlv = plan.alv ?? mul(Math.abs(Number(plan.annual ?? 0)), "0.10");
  const alv = mul(annualAlv, flow ? String(quarters.length / 4) : "1");
  const missing = flow
    ? quarters.filter(
        (q, i) => present(targets[i]) && !present(observations[i]),
      )
    : present(observations.at(-1))
      ? []
      : [closing];
  const reason = !present(target)
    ? "Missing target"
    : !present(actual)
      ? "Missing actual"
      : flow && !targets.some(present)
        ? "Missing target phasing"
        : missing.length
          ? "Incomplete period"
          : null;
  return {
    target,
    actual,
    alv,
    missing,
    eligible: reason === null,
    reason,
    quarters,
  };
}

export function propose(p, direction, rules) {
  if (!p.eligible) return null;
  const { actual: a, target: t, alv } = p,
    lower = direction === "Lower";
  if (cmp(t, 0) <= 0)
    return lower
      ? cmp(a, t) <= 0
        ? 4
        : cmp(sub(a, t), alv) <= 0
          ? 3
          : 2
      : cmp(a, t) >= 0
        ? 4
        : 2;
  if (!lower && cmp(a, 0) <= 0) return 1;
  for (const [rating, threshold] of [
    [6, rules.exceptional],
    [5, rules.above],
    [4, "1"],
  ]) {
    const boundary = mul(t, lower ? sub(2, threshold) : threshold);
    if (lower ? cmp(a, boundary) <= 0 : cmp(a, boundary) >= 0) return rating;
  }
  return cmp(lower ? sub(a, t) : sub(t, a), alv) <= 0 ? 3 : 2;
}

export function evaluate(
  row,
  plan,
  returns,
  rating,
  period,
  rules,
  reportingQuarter = 4,
) {
  const comparison = periodResult(plan, returns, period);
  if (comparison.quarters.at(-1) > reportingQuarter) {
    comparison.eligible = false;
    comparison.reason = "Reporting period has not closed";
  }
  const system = propose(comparison, plan.direction, rules);
  const tiers = {
    Agreed: rating?.agreed ?? null,
    Consultant: rating?.consultant ?? null,
    Self: rating?.self ?? null,
    System: system,
  };
  const basis =
    Object.keys(tiers).find((key) => tiers[key] !== null) ?? "Unrated";
  const effective = tiers[basis] ?? null;
  const flags = Object.entries(tiers)
    .filter(
      ([k, v]) =>
        k !== "System" &&
        v !== null &&
        system !== null &&
        Math.abs(v - system) >= 2,
    )
    .map(([tier, v]) => ({ tier, difference: v - system }));
  return {
    ...row,
    plan,
    comparison,
    returns: returns.filter((r) => comparison.quarters.includes(r.quarter)),
    rating,
    tiers,
    basis,
    effective,
    flags,
    contribution:
      effective === null ? null : mul(mul(row.weight, effective), "0.01"),
  };
}

export function summarize(rows) {
  const rated = rows.filter((r) => r.effective !== null),
    measured = rated.filter((r) => present(r.comparison.actual));
  const weight = (list) => Number(sum(list.map((r) => r.weight)));
  const score = (list) =>
    weight(list)
      ? Number(sum(list.map((r) => mul(r.weight, r.effective)))) / weight(list)
      : null;
  const ratedWeight = weight(rated),
    totalWeight = weight(rows);
  const basis = {};
  for (const row of rated) basis[row.basis] = (basis[row.basis] ?? 0) + 1;
  return {
    score: score(rated),
    measuredOnly: score(measured),
    measuredWeight: weight(measured),
    ratedWeight,
    totalWeight,
    coverage: totalWeight ? (100 * ratedWeight) / totalWeight : null,
    ratedCount: rated.length,
    count: rows.length,
    basis,
  };
}
