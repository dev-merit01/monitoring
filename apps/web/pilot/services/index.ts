import { evaluate, quarters } from "../utils/scoring";
import type {
  ErrorLog,
  Indicator,
  Period,
  PilotState,
  QuarterlyReturn,
  Rating,
  Ruleset,
} from "../types";
export type Command =
  | {
      type: "returns";
      rows: QuarterlyReturn[];
      stage: QuarterlyReturn["status"];
    }
  | {
      type: "review";
      row: QuarterlyReturn;
      action: "approve" | "return" | "flag" | "note";
      reason?: string;
    }
  | {
      type: "moderate";
      indicatorId: string;
      period: Period;
      agreed: Rating;
      rationale: string;
    }
  | { type: "indicator"; indicator: Indicator }
  | { type: "rules"; ruleset: Ruleset }
  | { type: "activate"; id: Ruleset["id"] }
  | { type: "calculate" }
  | { type: "publish" }
  | { type: "export"; format: "PDF" | "XLSX" };
const delay = () => new Promise<void>((resolve) => setTimeout(resolve, 550));
const sameReturn = (a: QuarterlyReturn, b: QuarterlyReturn) =>
  a.indicatorId === b.indicatorId && a.quarter === b.quarter;
/**
 * Mock adapter boundary: replace with the contract REST client when approved.
 * returns -> quarterly return/Source_Log; review -> verification/Error_Log;
 * moderate -> Ratings_Log/Narrative_Log; indicator/rules/activate -> configuration;
 * calculate/publish -> scorecard calculation/snapshot; export -> annexure job.
 * The provider consumes a full updated state snapshot after each command.
 */
export async function execute(
  state: PilotState,
  command: Command,
  actor: string,
): Promise<PilotState> {
  await delay();
  if (state.published && !["export", "calculate"].includes(command.type))
    throw Error("This pilot period is locked.");
  switch (command.type) {
    case "returns": {
      const rows = command.rows.map((r) => ({ ...r, status: command.stage }));
      if (
        rows.some(
          (r) =>
            !state.indicators.some((i) => i.id === r.indicatorId) ||
            (r.actual !== null && !Number.isFinite(r.actual)),
        )
      )
        throw Error("Invalid numeric return.");
      if (
        rows.some((r) =>
          state.returns.some(
            (old) =>
              sameReturn(old, r) &&
              !["Draft", "Returned", "With department head"].includes(
                old.status,
              ),
          ),
        )
      )
        throw Error("Submitted or verified returns cannot be edited.");
      if (
        command.stage !== "Draft" &&
        rows.some(
          (r) =>
            r.actual !== null &&
            (!r.source.documentTitle.trim() ||
              !r.source.pageSection.trim() ||
              !r.source.period.trim()),
        )
      )
        throw Error(
          "Measured returns require a document title, page or section, and period.",
        );
      return {
        ...state,
        returns: [
          ...state.returns.filter(
            (r) => !rows.some((row) => sameReturn(r, row)),
          ),
          ...rows,
        ],
        sources: [
          ...state.sources.filter(
            (s) =>
              !rows.some(
                (r) =>
                  r.indicatorId === s.indicatorId && r.quarter === s.quarter,
              ),
          ),
          ...rows
            .filter((r) => r.source.documentTitle.trim())
            .map((r) => ({
              indicatorId: r.indicatorId,
              quarter: r.quarter,
              ...r.source,
            })),
        ],
      };
    }
    case "review": {
      const { row, action } = command;
      if (
        !["Pending", "Under review"].includes(
          state.returns.find((r) => sameReturn(r, row))?.status ?? "",
        )
      )
        throw Error("Select a pending return.");
      if (
        action === "approve" &&
        (row.actual === null || row.assessment !== "Fully supported")
      )
        throw Error(
          "Approval requires a numeric actual and fully supported evidence.",
        );
      if ((action === "return" || action === "note") && !command.reason?.trim())
        throw Error("A reason is required.");
      const errors: ErrorLog[] =
        action === "return" || action === "note"
          ? [
              ...state.errors,
              {
                indicatorId: row.indicatorId,
                quarter: row.quarter,
                reason: command.reason!.trim(),
                actor,
                at: new Date().toISOString(),
              },
            ]
          : state.errors;
      const updated: QuarterlyReturn = {
        ...row,
        status:
          action === "approve"
            ? "Verified"
            : action === "return"
              ? "Returned"
              : "Under review",
        flagged: action === "flag" || row.flagged,
      };
      return {
        ...state,
        errors,
        returns: state.returns.map((r) => (sameReturn(r, row) ? updated : r)),
      };
    }
    case "moderate": {
      if (
        !command.rationale.trim() ||
        !Number.isInteger(command.agreed) ||
        command.agreed < 1 ||
        command.agreed > 6
      )
        throw Error("Choose a rating and enter a rationale.");
      const prev = state.ratings.find(
        (r) =>
          r.indicatorId === command.indicatorId && r.period === command.period,
      );
      return {
        ...state,
        returns: state.returns.map((r) =>
          r.indicatorId === command.indicatorId &&
          quarters(command.period).includes(r.quarter)
            ? { ...r, flagged: false }
            : r,
        ),
        ratings: [
          ...state.ratings.filter((r) => r !== prev),
          {
            indicatorId: command.indicatorId,
            period: command.period,
            self: prev?.self ?? null,
            consultant: prev?.consultant ?? null,
            agreed: command.agreed,
          },
        ],
        narratives: [
          ...state.narratives,
          {
            indicatorId: command.indicatorId,
            period: command.period,
            agreed: command.agreed,
            rationale: command.rationale.trim(),
            actor,
            at: new Date().toISOString(),
          },
        ],
      };
    }
    case "indicator": {
      const i = command.indicator;
      if (
        !i.id.trim() ||
        !i.name.trim() ||
        !i.department.trim() ||
        !i.unit.trim() ||
        !Number.isFinite(i.weight) ||
        i.weight < 0 ||
        i.weight > 103 ||
        (i.annualTarget !== null && !Number.isFinite(i.annualTarget)) ||
        (i.alv !== null && (!Number.isFinite(i.alv) || i.alv < 0)) ||
        i.targets.some((t) => t !== null && !Number.isFinite(t))
      )
        throw Error("Complete valid indicator details.");
      if (i.contract === "Strategic" && i.weight !== 0)
        throw Error("Strategic context must have zero contract weight.");
      return {
        ...state,
        indicators: state.indicators.some((r) => r.id === i.id)
          ? state.indicators.map((r) => (r.id === i.id ? i : r))
          : [...state.indicators, i],
      };
    }
    case "rules":
      if (
        !Number.isFinite(command.ruleset.above) ||
        !Number.isFinite(command.ruleset.exceptional) ||
        !(
          command.ruleset.above > 1 &&
          command.ruleset.exceptional > command.ruleset.above &&
          command.ruleset.exceptional <= 2 &&
          command.ruleset.defaultAlv >= 0 &&
          command.ruleset.defaultAlv <= 1
        )
      )
        throw Error("Enter valid ordered thresholds and ALV.");
      return {
        ...state,
        rulesets: state.rulesets.map((r) =>
          r.id === command.ruleset.id ? command.ruleset : r,
        ),
      };
    case "activate":
      return { ...state, activeRuleset: command.id };
    case "publish":
      if (
        state.returns.some((r) =>
          [
            "Pending",
            "Under review",
            "With department head",
            "Returned",
          ].includes(r.status),
        )
      )
        throw Error(
          "Resolve outstanding verification and returns before locking.",
        );
      if (
        state.indicators
          .filter((i) => i.contract !== "Strategic")
          .some((i) => {
            const r = evaluate(state, i, i.contract === "BC" ? "H1" : 3);
            return r.variance >= 2 && r.agreed === null;
          }) ||
        state.returns.some((r) => r.flagged)
      )
        throw Error("Resolve outstanding moderation flags before locking.");
      return { ...state, published: true };
    case "calculate":
    case "export":
      return state;
  }
}
