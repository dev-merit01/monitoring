import {
  evaluate,
  needsModeration,
  quarters,
  summarize,
} from "../utils/scoring";
import {
  checkpoints,
  validDate,
  workingDate,
  requestOverdue,
} from "../utils/workflow";
import { blankReturn } from "../data/seed";
import type {
  InformationRequest,
  RequestTemplate,
  ReportingCycle,
  WorkflowEvent,
  Quarter,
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
      action: "approve" | "return" | "flag" | "note" | "qualify";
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
  | {
      type: "head-review";
      row: QuarterlyReturn;
      accept: boolean;
      reason: string;
    }
  | { type: "cycle"; cycle: ReportingCycle }
  | { type: "generate" }
  | { type: "automation" }
  | { type: "request-create"; request: InformationRequest }
  | {
      type: "request-action";
      id: string;
      action: "remind" | "escalate" | "respond" | "accept" | "return";
      note: string;
      source?: InformationRequest["source"];
    }
  | { type: "template"; template: RequestTemplate }
  | { type: "signoff"; note: string }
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
  const at = new Date().toISOString();
  const event = (
    entity: string,
    action: string,
    detail: string,
    quarter?: Quarter,
  ): WorkflowEvent => ({
    id: crypto.randomUUID(),
    entity,
    action,
    detail,
    actor,
    at,
    ...(quarter === undefined ? {} : { quarter }),
  });
  if (
    state.published &&
    ![
      "export",
      "calculate",
      "request-create",
      "request-action",
      "template",
    ].includes(command.type)
  )
    throw Error("This pilot period is locked.");
  if (
    [
      "returns",
      "head-review",
      "review",
      "moderate",
      "indicator",
      "rules",
      "activate",
      "cycle",
      "generate",
      "automation",
    ].includes(command.type) &&
    state.secretariatSignoff
  )
    state = { ...state, secretariatSignoff: null };
  switch (command.type) {
    case "returns": {
      if (!["Draft", "With department head", "Pending"].includes(command.stage))
        throw Error("Invalid submission stage.");
      if (command.stage === "Pending")
        throw Error("The department head must sign off in My Action Queue.");
      const rows = command.rows.map((r) => ({
        ...r,
        status: command.stage,
        assessment: "Unverified" as const,
        reviewerNote: "",
      }));
      if (
        !rows.length ||
        new Set(rows.map((r) => r.indicatorId + ":" + r.quarter)).size !==
          rows.length
      )
        throw Error("Select distinct return rows.");
      if (
        rows.some(
          (r) =>
            ![1, 2, 3, 4].includes(r.quarter) ||
            !state.indicators.some(
              (i) =>
                i.id === r.indicatorId &&
                (r.actual === null || i.targets[r.quarter - 1] !== null),
            ) ||
            (r.actual !== null && !Number.isFinite(r.actual)),
        )
      )
        throw Error("Invalid numeric return.");
      if (
        rows.some((r) =>
          state.returns.some(
            (old) =>
              sameReturn(old, r) && !["Draft", "Returned"].includes(old.status),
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
      if (
        command.stage !== "Draft" &&
        rows.some((r) => {
          const i = state.indicators.find((i) => i.id === r.indicatorId)!;
          const projected = {
            ...state,
            returns: [...state.returns.filter((v) => !sameReturn(v, r)), r],
          };
          return (
            evaluate(projected, i, r.quarter).rag === "Off-track" &&
            (!r.correctiveAction.trim() || !r.variance.trim())
          );
        })
      )
        throw Error(
          "Off-track results require a variance explanation and corrective action.",
        );
      return {
        ...state,
        workflow: [
          ...state.workflow,
          ...rows.map((r) =>
            event(
              r.indicatorId,
              command.stage === "Draft" ? "Draft saved" : "Submitted to head",
              r.comment || "Quarterly return",
              r.quarter,
            ),
          ),
        ],
        returns: [
          ...state.returns.filter(
            (r) => !rows.some((row) => sameReturn(r, row)),
          ),
          ...rows,
        ],
        sources: [
          ...state.sources.filter(
            (s) =>
              s.requestId ||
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
      const { action } = command;
      const current = state.returns.find((r) => sameReturn(r, command.row));
      if (!current || !["Pending", "Under review"].includes(current.status))
        throw Error("Select a pending return.");
      // A reviewer may assess a claim, never overwrite the submitted actual or source.
      const row = {
        ...current,
        assessment: command.row.assessment,
        reviewerNote: command.row.reviewerNote,
      };
      if (
        ![
          "Unverified",
          "Fully supported",
          "Partly supported",
          "Contradicted",
        ].includes(row.assessment)
      )
        throw Error("Select a valid evidence assessment.");
      if (
        action === "approve" &&
        (row.actual === null ||
          !Number.isFinite(row.actual) ||
          row.assessment !== "Fully supported" ||
          !row.source.documentTitle.trim() ||
          !row.source.pageSection.trim() ||
          !row.source.period.trim())
      )
        throw Error(
          "Approval requires a numeric actual and fully supported evidence.",
        );
      if (
        action === "qualify" &&
        (row.actual !== null || !command.reason?.trim())
      )
        throw Error("An unmeasured return requires a qualification reason.");
      if ((action === "return" || action === "note") && !command.reason?.trim())
        throw Error("A reason is required.");
      const errors: ErrorLog[] =
        action === "return" || action === "note" || action === "qualify"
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
            : action === "qualify"
              ? "Qualified"
              : action === "return"
                ? "Returned"
                : "Under review",
        flagged:
          action === "qualify" ? false : action === "flag" || row.flagged,
      };
      return {
        ...state,
        errors,
        workflow: [
          ...state.workflow,
          event(
            row.indicatorId,
            action === "approve"
              ? "Verified"
              : action === "qualify"
                ? "Qualified as unmeasured"
                : action === "return"
                  ? "Returned"
                  : action === "flag"
                    ? "Flagged for moderation"
                    : "Error logged",
            command.reason || row.reviewerNote || row.assessment,
            row.quarter,
          ),
        ],
        returns: state.returns.map((r) => (sameReturn(r, row) ? updated : r)),
      };
    }
    case "moderate": {
      const indicator = state.indicators.find(
        (i) => i.id === command.indicatorId,
      );
      if (
        !indicator ||
        indicator.contract === "Strategic" ||
        !(indicator.contract === "CEO"
          ? [1, 2, 3, 4].includes(Number(command.period))
          : ["H1", "FY"].includes(String(command.period))) ||
        evaluate(state, indicator, command.period).comparison.target === null
      )
        throw Error(
          "Moderation requires a targeted contract indicator and valid period.",
        );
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
        workflow: [
          ...state.workflow,
          event(
            command.indicatorId,
            "Agreed rating (" + command.period + ")",
            command.rationale,
            typeof command.period === "number" ? command.period : undefined,
          ),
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
        !["CEO", "BC", "Strategic"].includes(i.contract) ||
        !["Higher", "Lower"].includes(i.direction) ||
        !["Sum", "Latest"].includes(i.aggregation) ||
        i.targets.length !== 4 ||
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
      if (!state.rulesets.some((r) => r.id === command.id))
        throw Error("Unknown ruleset.");
      return { ...state, activeRuleset: command.id };
    case "head-review": {
      const row = state.returns.find((r) => sameReturn(r, command.row));
      if (!row || row.status !== "With department head")
        throw Error("Select a return awaiting department head review.");
      if (!command.accept && !command.reason.trim())
        throw Error("Return reason is required.");
      return {
        ...state,
        returns: state.returns.map((r) =>
          sameReturn(r, row)
            ? { ...r, status: command.accept ? "Pending" : "Returned" }
            : r,
        ),
        workflow: [
          ...state.workflow,
          event(
            row.indicatorId,
            command.accept ? "Head signed off" : "Head returned",
            command.reason || "Forwarded to M&E.",
            row.quarter,
          ),
        ],
        errors: command.accept
          ? state.errors
          : [
              ...state.errors,
              {
                indicatorId: row.indicatorId,
                quarter: row.quarter,
                reason: command.reason,
                actor,
                at,
              },
            ],
      };
    }
    case "cycle":
      if (
        !validDate(command.cycle.asOf) ||
        command.cycle.holidays.some((d) => !validDate(d)) ||
        ![1, 2, 3, 4].includes(command.cycle.quarter)
      )
        throw Error("Select valid reporting dates.");
      return { ...state, cycle: command.cycle };
    case "generate": {
      const q = state.cycle.quarter;
      const rows = state.indicators
        .filter(
          (i) =>
            !state.returns.some(
              (r) => r.indicatorId === i.id && r.quarter === q,
            ),
        )
        .map((i) => blankReturn(i.id, q));
      return {
        ...state,
        returns: [...state.returns, ...rows],
        workflow: [
          ...state.workflow,
          event(
            "Q" + q,
            "Returns generated",
            rows.length + " new returns; existing returns preserved.",
            q,
          ),
        ],
      };
    }
    case "automation": {
      const { cycle } = state,
        dates = checkpoints(cycle);
      const existing = new Set(state.workflow.map((e) => e.id));
      const additions: WorkflowEvent[] = [];
      const record = (
        id: string,
        entity: string,
        action: string,
        detail: string,
      ) => {
        if (!existing.has(id)) {
          existing.add(id);
          additions.push({
            ...event(entity, action, detail, cycle.quarter),
            id,
          });
        }
      };
      if (cycle.asOf >= dates.close)
        for (const i of state.indicators.filter(
          (i) => i.targets[cycle.quarter - 1] !== null,
        ))
          record(
            "open:" + cycle.quarter + ":" + i.id,
            i.id,
            "Owner notified",
            "Quarter opened; return assigned.",
          );
      const generated =
        cycle.asOf >= dates.close
          ? state.indicators
              .filter(
                (i) =>
                  !state.returns.some(
                    (r) =>
                      r.indicatorId === i.id && r.quarter === cycle.quarter,
                  ),
              )
              .map((i) => blankReturn(i.id, cycle.quarter))
          : [];
      for (const r of [...state.returns, ...generated].filter(
        (r) => r.quarter === cycle.quarter,
      )) {
        const indicator = state.indicators.find((i) => i.id === r.indicatorId);
        if (
          !indicator ||
          indicator.targets[cycle.quarter - 1] === null ||
          ["Verified", "Qualified"].includes(r.status)
        )
          continue;
        const waitingHead = [
          "Draft",
          "Returned",
          "With department head",
        ].includes(r.status);
        const due = waitingHead ? dates.submission : dates.verification,
          reminder = waitingHead
            ? dates.submissionReminder
            : dates.verificationReminder,
          stage = waitingHead ? "WD10" : "WD15";
        if (cycle.asOf >= reminder)
          record(
            "remind:" + cycle.quarter + ":" + stage + ":" + r.indicatorId,
            r.indicatorId,
            "Reminder queued",
            stage + " · " + indicator.department + " · due " + due,
          );
        if (cycle.asOf >= workingDate(due, 1, cycle.holidays))
          record(
            "escalate:" + cycle.quarter + ":" + stage + ":" + r.indicatorId,
            r.indicatorId,
            "Escalation queued",
            stage + " overdue · " + indicator.department,
          );
        const projected = evaluate(state, indicator, cycle.quarter);
        if (projected.rag === "Off-track" && !r.correctiveAction.trim())
          record(
            "correct:" + cycle.quarter + ":" + r.indicatorId,
            r.indicatorId,
            "Corrective action required",
            "KPI is off-track.",
          );
      }
      const requests = state.requests.map((r) => {
        if (!requestOverdue(r, cycle.asOf) || r.status === "Escalated")
          return r;
        record(
          "request-escalate:" + r.id,
          r.id,
          "Escalation queued",
          "Request overdue · " + r.department,
        );
        return { ...r, status: "Escalated" as const };
      });
      return {
        ...state,
        returns: [...state.returns, ...generated],
        requests,
        workflow: [...state.workflow, ...additions],
      };
    }
    case "request-create": {
      const r = command.request;
      if (
        !r.title.trim() ||
        !r.department.trim() ||
        !r.assignee.trim() ||
        !r.instructions.trim() ||
        !validDate(r.deadline) ||
        r.deadline < state.cycle.asOf ||
        (r.indicatorId &&
          !state.indicators.some((i) => i.id === r.indicatorId)) ||
        state.requests.some((v) => v.id === r.id)
      )
        throw Error(
          "Complete the request, recipient, due date, and instructions.",
        );
      return {
        ...state,
        requests: [...state.requests, r],
        workflow: [
          ...state.workflow,
          event(r.id, "Request created", r.title, r.quarter),
        ],
      };
    }
    case "request-action": {
      const r = state.requests.find((v) => v.id === command.id);
      if (!r) throw Error("Request not found.");
      const { action, note } = command;
      let next = { ...r };
      if (action === "respond") {
        if (
          !["Awaiting response", "Returned", "Escalated"].includes(r.status) ||
          !note.trim() ||
          !command.source?.documentTitle.trim() ||
          !command.source.pageSection.trim() ||
          !command.source.period.trim()
        )
          throw Error("A response and complete source reference are required.");
        next = {
          ...r,
          status: "Submitted",
          response: note,
          source: command.source,
          receivedAt: state.cycle.asOf,
        };
      } else if (action === "accept" || action === "return") {
        if (r.status !== "Submitted" || !note.trim())
          throw Error("Review a submitted response and record your reason.");
        next.status = action === "accept" ? "Verified" : "Returned";
      } else {
        if (!["Awaiting response", "Returned", "Escalated"].includes(r.status))
          throw Error(
            "Only outstanding requests can be reminded or escalated.",
          );
        if (action === "escalate") next.status = "Escalated";
      }
      return {
        ...state,
        requests: state.requests.map((v) => (v.id === r.id ? next : v)),
        sources:
          action === "accept" && r.indicatorId
            ? [
                ...state.sources,
                {
                  indicatorId: r.indicatorId,
                  quarter: r.quarter,
                  requestId: r.id,
                  ...r.source,
                },
              ]
            : state.sources,
        workflow: [
          ...state.workflow,
          event(
            r.id,
            {
              respond: "Response submitted",
              accept: "Response verified",
              return: "Response returned",
              remind: "Reminder queued",
              escalate: "Escalation queued",
            }[action],
            note || "Simulated notification to " + r.assignee,
            r.quarter,
          ),
        ],
      };
    }
    case "template": {
      const t = command.template;
      if (
        !t.name.trim() ||
        !t.instructions.trim() ||
        !Number.isInteger(t.days) ||
        t.days < 1 ||
        t.days > 90
      )
        throw Error(
          "A template requires a name, instructions and 1–90 working days.",
        );
      return {
        ...state,
        templates: [...state.templates.filter((v) => v.id !== t.id), t],
      };
    }
    case "signoff":
      if (!command.note.trim())
        throw Error("A Secretariat sign-off note is required.");
      return {
        ...state,
        secretariatSignoff: { actor, at, note: command.note },
        workflow: [
          ...state.workflow,
          event(
            "Board pack",
            "Secretariat sign-off",
            command.note,
            state.cycle.quarter,
          ),
        ],
      };
    case "publish":
      if (
        ["CEO", "BC"].some(
          (contract) =>
            Math.abs(
              state.indicators
                .filter((i) => i.contract === contract)
                .reduce((sum, i) => sum + i.weight, 0) -
                (contract === "CEO" ? 100 : 103),
            ) > 1e-8,
        )
      )
        throw Error(
          "Reconcile CEO (100%) and Board Chair (103%) contracted weights before publication.",
        );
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
            const r = evaluate(
              state,
              i,
              i.contract === "BC"
                ? state.cycle.quarter < 4
                  ? "H1"
                  : "FY"
                : state.cycle.quarter,
            );
            return needsModeration(
              state,
              r,
              i.contract === "BC"
                ? state.cycle.quarter < 4
                  ? "H1"
                  : "FY"
                : state.cycle.quarter,
            );
          })
      )
        throw Error("Resolve outstanding moderation flags before locking.");
      if (!state.secretariatSignoff)
        throw Error("Record Board Secretariat sign-off before publication.");
      const ceo = summarize(
        state.indicators
          .filter((i) => i.contract === "CEO")
          .map((i) => evaluate(state, i, state.cycle.quarter)),
      );
      const board = summarize(
        state.indicators
          .filter((i) => i.contract === "BC")
          .map((i) =>
            evaluate(state, i, state.cycle.quarter < 4 ? "H1" : "FY"),
          ),
      );
      return {
        ...state,
        published: true,
        packs: [
          ...state.packs,
          {
            id: "PACK-" + (state.packs.length + 1),
            quarter: state.cycle.quarter,
            ruleset: state.activeRuleset,
            actor,
            at,
            ceo: ceo.score,
            board: board.score,
            coverage: ceo.coverage,
            status: "Published",
          },
        ],
        workflow: [
          ...state.workflow,
          event(
            "Board pack",
            "Published",
            "Frozen reporting snapshot.",
            state.cycle.quarter,
          ),
        ],
      };
    case "calculate":
    case "export":
      return state;
  }
}
