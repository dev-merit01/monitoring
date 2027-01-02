import type {
  InformationRequest,
  PilotState,
  Quarter,
  ReportingCycle,
} from "../types";
import { evaluate, needsModeration } from "./scoring";
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export function validDate(date: string) {
  if (!ISO_DATE.test(date)) return false;
  const parsed = new Date(date + "T00:00:00Z");
  return (
    Number.isFinite(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}
export function workingDate(start: string, days: number, holidays: string[]) {
  const date = new Date(start + "T00:00:00Z");
  let remaining = days;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (
      date.getUTCDay() !== 0 &&
      date.getUTCDay() !== 6 &&
      !holidays.includes(date.toISOString().slice(0, 10))
    )
      remaining--;
  }
  return date.toISOString().slice(0, 10);
}
export function checkpoints(cycle: ReportingCycle) {
  const close = new Date(Date.UTC(2026, cycle.quarter * 3, 0))
    .toISOString()
    .slice(0, 10);
  return {
    close,
    submission: workingDate(close, 10, cycle.holidays),
    verification: workingDate(close, 15, cycle.holidays),
    submissionReminder: workingDate(close, 8, cycle.holidays),
    verificationReminder: workingDate(close, 13, cycle.holidays),
  };
}
export function requestOverdue(r: InformationRequest, asOf: string) {
  return (
    r.deadline < asOf &&
    ["Awaiting response", "Returned", "Escalated"].includes(r.status)
  );
}
export function workflowSummary(state: PilotState, quarter: Quarter) {
  const targeted = state.indicators.filter(
    (i) => i.targets[quarter - 1] !== null,
  );
  const rows = state.returns.filter(
    (r) =>
      r.quarter === quarter &&
      state.indicators.some(
        (i) => i.id === r.indicatorId && i.targets[quarter - 1] !== null,
      ),
  );
  const pendingModeration = state.indicators
    .filter((i) => i.contract !== "Strategic")
    .map((i) =>
      evaluate(
        state,
        i,
        i.contract === "BC" ? (quarter < 4 ? "H1" : "FY") : quarter,
      ),
    )
    .filter((r) =>
      needsModeration(
        state,
        r,
        r.indicator.contract === "BC" ? (quarter < 4 ? "H1" : "FY") : quarter,
      ),
    ).length;
  return {
    total: targeted.length,
    draft:
      targeted.length -
      rows.length +
      rows.filter((r) => r.status === "Draft" || r.status === "Returned")
        .length,
    head: rows.filter((r) => r.status === "With department head").length,
    review: rows.filter(
      (r) => r.status === "Pending" || r.status === "Under review",
    ).length,
    qualified: rows.filter((r) => r.status === "Qualified").length,
    verified: rows.filter((r) => r.status === "Verified").length,
    pendingModeration,
    created: state.returns.filter((r) => r.quarter === quarter).length,
  };
}
