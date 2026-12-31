import { z } from "zod";
import type { State } from "./index";
export const periods = ["Q1 2027", "Q4 2026", "FY 2026"] as const;
export type Period = `${"Q1" | "Q2" | "Q3" | "Q4" | "FY"} ${number}`;
export const periodSchema = z
  .string()
  .regex(/^(Q[1-4]|FY) 20[0-9]{2}$/)
  .transform((p) => p as Period);
export function reportingPeriods(s: State): Period[] {
  const year = s.governance?.config.year ?? 2027;
  return [
    ...new Set<Period>([
      ...periods,
      ...(["Q1", "Q2", "Q3", "Q4"] as const).map(
        (q) => `${q} ${year}` as Period,
      ),
      ...(s.performance?.map((k) => k.period) ?? []),
      ...(Object.keys(s.closedPeriods ?? {}) as Period[]),
    ]),
  ];
}
