import { mayReviewMeasurement } from "./performance";
import type { State } from "./index";
import { canPerformAction, actorRole, emptyGov, allowed } from "./governance";
import { check } from "./identity";

export function authorizeCommand(state: State, actor: string, raw: unknown) {
  const c = raw as {
    type: string;
    op?: string;
    id?: string;
    milestone?: string;
    decision?: string;
  };
  const g = state.governance ?? emptyGov();
  if (c.type === "departmentUpdate" && c.op === "decideEscalation") {
    const request = state.reporting?.requests.find(item => item.id === c.id);
    const escalation = request?.escalations?.at(-1);
    return check(canPerformAction(g, actor, "read") && escalation?.recipient === actor && !escalation.decision);
  }
  check(
    canPerformAction(g, actor, "read") &&
      actorRole(g, actor) !== "Executive Viewer",
  );
  if (c.type === "portfolio" && ["issue", "propose"].includes(c.op ?? "") && actor === "reviewer" && allowed(g,actor,"Verify Checkpoints")) return;
  if (c.type === "governance") {
    if (["rule", "staff", "config"].includes(c.op ?? ""))
      return check(canPerformAction(g, actor, "settings"));
    if (c.op === "approve")
      return check(
        canPerformAction(
          g,
          actor,
          "approvePack",
          g.packs.find((p) => p.id === c.id),
        ),
      );
  }
  if (c.type === "performanceKpi" || c.type === "configuration")
    return check(canPerformAction(g, actor, "settings"));
  if (c.type === "portfolio" && (c.op === "verify" || c.op === "revise")) {
    const m = state.portfolio?.projects
      .find((p) => p.id === c.id)
      ?.milestones.find((m) => m.id === c.milestone);
    return check(canPerformAction(g, actor, "verify", m));
  }
  if (c.type === "measurement" && c.op === "approve") {
    const m = state.measurements?.find((m) => m.id === c.id);
    return check(mayReviewMeasurement(state, actor, m));
  }
  if (
    c.type === "portfolio" &&
    ["resolve", "return", "reopen"].includes(c.op ?? "") &&
    allowed(g, actor, "Verify Checkpoints")
  )
    return;
  if (c.type === "board" && c.op === "verify")
    return check(allowed(g, actor, "Verify Checkpoints"));
  if (c.type === "departmentUpdate" && c.op === "report")
    return check(allowed(g, actor, "Verify Checkpoints") || allowed(g, actor, "Create/Edit"));
  if (c.type === "departmentUpdate" && c.op === "review") {
    const item = state.reporting?.requests.find((r) => r.id === c.id);
    return check(
      allowed(
        g,
        actor,
        item?.status === "Manager review"
          ? "Create/Edit"
          : "Verify Checkpoints",
      ),
    );
  }
  if (c.type === "queueDecision" && c.decision === "Verify") {
    const item = state.queue?.find((q) => q.id === c.id);
    if (item?.category !== "Board decision")
      return check(allowed(g, actor, "Verify Checkpoints"));
  }
  if (c.type === "measurement")
    return check(
      allowed(g, actor, "Create/Edit") ||
        allowed(g, actor, "Verify Checkpoints"),
    );
  return check(canPerformAction(g, actor, "edit"));
}
