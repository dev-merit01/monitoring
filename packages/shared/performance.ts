import { z } from "zod";
import { check, ensure } from "./identity";
import type { State } from "./index";
export const periods = ["Q1 2027", "Q4 2026", "FY 2026"] as const;
export type Period = (typeof periods)[number];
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
    period: z.enum(periods),
    verified: z.boolean(),
  })
  .strict();
export type Kpi = z.infer<typeof schema>;
export type Metric = Kpi & { sample?: boolean };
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
export function metrics(state: State, period: Period): Metric[] {
  const defaults = templates.map(
    ([name, unit, baseline, target, actual, weight, projectId], i) => ({
      id: "KPI-" + (i + 1),
      name,
      unit,
      baseline,
      target: period === "Q1 2027" && unit !== "%" ? target + 1 : target,
      actual: period === "Q1 2027" ? null : actual,
      weight,
      projectId,
      period,
      verified: period !== "Q1 2027" && i % 3 !== 2,
      pillar: Math.floor(i / 2),
      sample: true,
    }),
  );
  const data = new Map<string, Metric>(defaults.map((k) => [k.id, k]));
  for (const k of state.performance ?? [])
    if (k.period === period) data.set(k.id, k);
  return [...data.values()];
}
export function saveKpi(state: State, actor: string, raw: unknown) {
  check(actor === "manager");
  const c = z
    .object({ type: z.literal("performanceKpi"), metric: schema })
    .strict()
    .parse(raw);
  const k = c.metric,
    rows = (state.performance ??= []);
  ensure(
    !k.verified || k.actual !== null,
    "Record an actual before verifying.",
  );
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
export function score(rows: Metric[]) {
  const recorded = rows.filter((k) => k.actual !== null);
  const weights = recorded.reduce((sum, k) => sum + k.weight, 0);
  return weights
    ? recorded.reduce(
        (sum, k) =>
          sum + Math.min(100, (k.actual! / k.target) * 100) * k.weight,
        0,
      ) / weights
    : null;
}
export const rating = (value: number | null) =>
  value === null
    ? "Awaiting data"
    : value >= 90
      ? "On Track"
      : value >= 75
        ? "Watch"
        : "Off Track";
