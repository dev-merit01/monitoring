import { z } from "zod";
import { check, ensure, roster } from "./identity";
import {
  milestoneWeights,
  portfolioToday,
} from "../../modules/portfolio/workflow";
import { allowed, canPerformAction, emptyGov } from "./governance";
import type { State } from "./index";
import {periodSchema,reportingPeriods,type Period} from "./reporting-period";
export {periods,reportingPeriods,type Period} from "./reporting-period";
const legacyPeriod = (p: Period) => p === "Q4 2026" || p === "FY 2026";
export const pillars = [
  {
    title: "Digital Transformation & Broadcast Modernization",
    owner: "IT & Engineering",
  },
  { title: "Audience Reach & Local Content Growth", owner: "Radio Services" },
  {
    title: "Revenue Diversification & Commercial Sustainability",
    owner: "Finance",
  },
  { title: "Governance & Operational Excellence", owner: "Executive Office" },
];
const schema = z
  .object({
    id: z.string().max(80),
    name: z.string().trim().min(2).max(150),
    pillar: z.number().int().min(0).max(3),
    unit: z.string().trim().min(1).max(30),
    baseline: z.number().finite().nonnegative(),
    target: z.number().finite().positive(),
    actual: z.number().finite().nonnegative().nullable(),
    weight: z.number().positive().max(100),
    projectId: z.string().max(100),
    period: periodSchema,
    verified: z.boolean(),
    calculation_method: z
      .enum([
        "weighted_project_completion",
        "verified_count_or_sum",
        "manual_approved_measurement",
      ])
      .optional(),
    direction: z.enum(["higher_is_better", "lower_is_better"]).optional(),
  })
  .strict();
export type Kpi = z.infer<typeof schema>;
export type Metric = Kpi & {
  sample?: boolean;
  reporting_period?: Period;
  target_value?: number;
  baseline_value?: number;
  attainment_pct?: number | null;
  rag_status?: string;
  allowed_actions?: string[];
};
const templates = [
  ["Digital service availability", "%", 92, 99, 97, 60, "RBM-2"],
  ["HD production readiness", "%", 45, 80, 75, 40, "RBM-1"],
  ["Provincial transmission coverage", "%", 59, 80, 65, 60, "RBM-3"],
  ["Local programming share", "%", 45, 65, 60, 40, ""],
  ["Licence collections against plan", "%", 70, 100, 89, 65, "RBM-4"],
  ["Digital commercial partnerships", "partners", 3, 10, 7, 35, ""],
  ["Board resolutions closed on time", "%", 65, 95, 80, 50, ""],
  ["Verified departmental returns", "%", 70, 100, 94, 50, ""],
] as const;
function definitions(state: State, period: Period): Metric[] {
  const defaults = templates.map(
    ([name, unit, baseline, target, actual, weight, projectId], i) => ({
      id: "KPI-" + (i + 1),
      name,
      unit,
      baseline,
      target: period === "Q1 2027" && unit !== "%" ? target + 1 : target,
      actual: legacyPeriod(period) ? actual : null,
      weight,
      projectId,
      period,
      verified: legacyPeriod(period) && i % 3 !== 2,
      pillar: Math.floor(i / 2),
      sample: true,
    }),
  );
  const data = new Map<string, Metric>(defaults.map((k) => [k.id, k]));
  for (const k of state.performance ?? [])
    if (k.period === period) data.set(k.id, k);
  return [...data.values()];
}
export type Thresholds = { on: number; risk: number };
export type PeriodSnapshot = {
  closed_at: string;
  thresholds: Thresholds;
  metrics: Metric[];
};
export type Measurement = {
  allowed_actions?: string[];
  id: string;
  period: Period;
  kpi: string;
  value: number;
  evidence_ref: string;
  by: string;
  approved_by?: string;
};

export function bounds(period: Period) {
  const [q, year] = period.split(" ");
  const first = q === "FY" ? 1 : 1 + 3 * (Number(q[1]) - 1);
  const end = new Date(
    Date.UTC(Number(year), first - 1 + (q === "FY" ? 12 : 3), 0),
  );
  return [
    year + "-" + String(first).padStart(2, "0") + "-01",
    end.toISOString().slice(0, 10),
  ];
}

export function thresholds(state: State, period: Period): Thresholds {
  const config =
    state.closedPeriods?.[period]?.thresholds ?? state.governance?.config;
  return { on: config?.on ?? 80, risk: config?.risk ?? 60 };
}

export function metrics(state: State, period: Period): Metric[] {
  if (state.metricProjection?.[period]) return state.metricProjection[period]!;
  if (state.closedPeriods?.[period])
    return state.closedPeriods[period]!.metrics;
  const [start, end] = bounds(period);
  return definitions(state, period).map((def) => {
    const method = def.calculation_method ?? "manual_approved_measurement";
    const row = {
      ...def,
      calculation_method: method,
      direction: def.direction ?? "higher_is_better",
    } as Metric;
    if (method === "manual_approved_measurement") {
      const approved = state.measurements
        ?.slice()
        .reverse()
        .find((m) => m.kpi === row.id && m.period === period && m.approved_by);
      if (approved) return { ...row, actual: approved.value, verified: true };
      return { ...row, actual: row.verified ? row.actual : null };
    }
    const project = state.portfolio?.projects.find(
      (p) => p.id === row.projectId,
    );
    const weights = project ? milestoneWeights(project) : [];
    const verified =
      project?.milestones.filter(
        (m) =>
          m.status === "Verified" &&
          m.verifiedOn &&
          m.verifiedOn >= start &&
          m.verifiedOn <= end,
      ) ?? [];
    if (!verified.length) return { ...row, actual: null, verified: false };
    const values =
      project?.milestones.flatMap((m, i) => {
        if (m.status !== "Verified" || (m.verifiedOn && m.verifiedOn > end))
          return [];
        if (method === "weighted_project_completion") return [weights[i]];
        const output = m.outputs?.[row.id];
        return m.verifiedOn && m.verifiedOn >= start && output !== undefined
          ? [output]
          : [];
      }) ?? [];
    return {
      ...row,
      actual: values.length ? values.reduce((a, b) => a + b, 0) : null,
      verified: !!values.length,
    };
  });
}

export function serializeMetrics(
  state: State,
  period: Period,
  actor: string,
): Metric[] {
  const g = state.governance ?? emptyGov();
  return metrics(state, period).map((k) => {
    const actual = attainment(k),
      owner = state.portfolio?.projects.find(
        (p) => p.id === k.projectId,
      )?.owner;
    const open =
      !state.closedPeriods?.[period] && bounds(period)[1] >= portfolioToday();
    const manual =
      open && k.calculation_method === "manual_approved_measurement";
    return {
      ...k,
      reporting_period: k.period,
      target_value: k.target,
      baseline_value: k.baseline,
      attainment_pct: actual,
      rag_status: rating(actual, thresholds(state, period)),
      allowed_actions: [
        "read",
        ...(open && canPerformAction(g, actor, "settings")
          ? ["editTarget"]
          : []),
        ...(manual && canPerformAction(g, actor, "measure", { owner })
          ? ["submitMeasurement"]
          : []),
      ],
    };
  });
}
export function freezePeriods(state: State, today = portfolioToday()) {
  for (const period of reportingPeriods(state)) {
    if (
      state.closedPeriods?.[period] ||
      (!legacyPeriod(period) && bounds(period)[1] >= today)
    )
      continue;
    const snapshot = {
      closed_at: today,
      thresholds: thresholds(state, period),
      metrics: metrics(state, period),
    };
    (state.closedPeriods ??= {})[period] = snapshot;
  }
}

export function mayReviewMeasurement(
  state: State,
  actor: string,
  m?: Measurement,
) {
  if (!m || m.approved_by || state.closedPeriods?.[m.period]) return false;
  const def = definitions(state, m.period).find((k) => k.id === m.kpi);
  const owner = state.portfolio?.projects.find(
    (p) => p.id === def?.projectId,
  )?.owner;
  return canPerformAction(state.governance ?? emptyGov(), actor, "verify", {
    owner: m.by,
    department: roster[owner ?? ""]?.dept ?? "Corporate",
  });
}
export function measureKpi(state: State, actor: string, raw: unknown) {
  const c = z
    .discriminatedUnion("op", [
      z.object({
        op: z.literal("submit"),
        id: z.uuid(),
        kpi: z.string(),
        period: periodSchema,
        value: z.number().nonnegative().finite(),
        evidence_ref: z.string().trim().min(1).max(500),
      }),
      z.object({ op: z.literal("approve"), id: z.uuid() }),
    ])
    .parse(raw);
  const rows = (state.measurements ??= []);
  const existing = rows.find((m) => m.id === c.id);
  const period = c.op === "submit" ? c.period : existing?.period;
  ensure(
    period && !state.closedPeriods?.[period],
    "Reporting period is closed or unavailable.",
  );
  const def = definitions(state, period).find(
    (k) => k.id === (c.op === "submit" ? c.kpi : existing?.kpi),
  );
  ensure(
    def &&
      (!def.calculation_method ||
        def.calculation_method === "manual_approved_measurement"),
    "Choose a manual indicator.",
  );
  const g = state.governance ?? emptyGov();
  if (c.op === "submit") {
    const owner = state.portfolio?.projects.find(
      (p) => p.id === def.projectId,
    )?.owner;
    check(canPerformAction(g, actor, "measure", { owner }));
    ensure(!existing, "Measurement already exists.");
    rows.push({ ...c, by: actor });
  } else {
    check(
      existing &&
        existing.by !== actor &&
        allowed(g, actor, "Verify Checkpoints"),
    );
    ensure(!existing.approved_by, "Measurement already approved.");
    existing.approved_by = actor;
    rows.splice(rows.indexOf(existing), 1);
    rows.push(existing);
  }
}

export function saveKpi(state: State, actor: string, raw: unknown) {
  check(allowed(state.governance ?? emptyGov(), actor, "Manage Settings"));
  const c = z
    .object({ type: z.literal("performanceKpi"), metric: schema })
    .strict()
    .parse(raw);
  const k = c.metric,
    rows = (state.performance ??= []);
  ensure(!state.closedPeriods?.[k.period], "Reporting period is closed.");
  const previous = definitions(state, k.period).find((m) => m.id === k.id);
  ensure(
    !k.verified && k.actual === null,
    "Submit actuals through the measurement workflow.",
  );
  k.actual = previous?.actual ?? null;
  k.verified = previous?.verified ?? false;
  k.direction ??= previous?.direction ?? "higher_is_better";
  k.calculation_method ??=
    previous?.calculation_method ?? "manual_approved_measurement";
  if (
    k.calculation_method &&
    k.calculation_method !== "manual_approved_measurement"
  ) {
    ensure(k.projectId, "Calculated indicators require a project.");
    if (k.calculation_method === "weighted_project_completion")
      ensure(k.unit === "%", "Weighted completion uses percent.");
  }
  ensure(
    !k.projectId || state.portfolio?.projects.some((p) => p.id === k.projectId),
    "Choose a project in the portfolio.",
  );
  if (k.id)
    ensure(
      metrics(state, k.period).some((m) => m.id === k.id),
      "Indicator not found.",
    );
  else k.id = "KPI-C" + (rows.length + 1);
  const idx = rows.findIndex((m) => m.period === k.period && m.id === k.id);
  if (idx < 0) rows.push(k);
  else rows[idx] = k;
}
export function attainment(k: Metric): number | null {
  if (!k.verified || k.actual === null) return null;
  if (k.direction === "lower_is_better")
    return k.actual === 0 ? 100 : (100 * k.target) / k.actual;
  return (100 * k.actual) / k.target;
}
export function score(rows: Metric[]) {
  let total = 0,
    weight = 0;
  for (const row of rows) {
    const value = attainment(row);
    if (value === null) continue;
    total += row.weight * value;
    weight += row.weight;
  }
  return weight ? total / weight : null;
}
export const rating = (
  value: number | null,
  limits: Thresholds = { on: 80, risk: 60 },
) =>
  value === null
    ? "Awaiting data"
    : value >= limits.on
      ? "On Track"
      : value >= limits.risk
        ? "At Risk"
        : "Off Track";

export function executiveScorecard(data: Metric[], chair: boolean) {
  const weights = chair ? [15, 15, 20, 50] : [35, 25, 25, 15];
  const rows = pillars.map((p, i) => {
    const kpis = data.filter((k) => k.pillar === i);
    const value = score(kpis);
    return {
      ...p,
      kpis,
      value,
      contribution: value === null ? null : (value * weights[i]) / 100,
      weight: weights[i],
      verification: kpis.every((k) => k.verified)
        ? "Verified"
        : kpis.some((k) => k.actual !== null)
          ? "Pending review"
          : "Awaiting data",
    };
  });
  const overall = rows.every((r) => r.value !== null)
    ? rows.reduce((sum, r) => sum + r.contribution!, 0)
    : null;
  return { rows, overall };
}
