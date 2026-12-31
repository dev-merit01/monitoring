import type { State } from "./index";
import { actorRole, emptyGov } from "./governance";

type Change = { path: string; before: unknown; after: unknown };
function changes(before: unknown, after: unknown, path: string, out: Change[]) {
  if (before === after || JSON.stringify(before) === JSON.stringify(after))
    return;
  if (
    before &&
    after &&
    typeof before === "object" &&
    typeof after === "object"
  ) {
    const old = before as Record<string, unknown>,
      next = after as Record<string, unknown>;
    for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
      const field = path + "/" + key;
      if (field !== "/governance/audit")
        changes(old[key], next[key], field, out);
    }
  } else out.push({ path, before: before ?? null, after: after ?? null });
}

export function logAuditEvent(
  prior: State,
  state: State,
  actor: string,
  command: { type?: unknown; op?: unknown; id?: unknown; milestone?: unknown },
  evidence?: string,
) {
  const g = (state.governance ??= emptyGov());
  const previous = prior.governance ?? emptyGov();
  const diff: Change[] = [];
  const transaction = crypto.randomUUID();
  if (command.type === "portfolio") {
    const collections = [
      state.portfolio?.projects ?? [],
      state.portfolio?.issues ?? [],
    ].flat();
    for (const rec of collections) {
      const before =
        prior.portfolio?.projects.find((p) => p.id === rec.id) ??
        prior.portfolio?.issues.find((i) => i.id === rec.id);
      for (const event of rec.history.slice(before?.history.length ?? 0))
        event.transaction_id = transaction;
    }
  }
  const fields: Record<string, (keyof State)[]> = {
    board: ["matters"],
    portfolio: ["portfolio"],
    departmentUpdate: ["reporting"],
    meetingMinutes: ["minutes"],
    meetingPack: ["meetingPacks", "meetingDownloads"],
    work: ["work"],
    configuration: ["configuration"],
    performanceKpi: ["performance"],
    measurement: ["measurements"],
    queueDecision: ["queue", "governance"],
  };
  for (const key of fields[String(command.type)] ?? ["governance", "queue"]) {
    if (key === "governance")
      changes(
        { ...previous, audit: [] },
        { ...g, audit: [] },
        "/governance",
        diff,
      );
    else changes(prior[key], state[key], "/" + key, diff);
  }
  if (!diff.length) return;
  const existing =
    g.audit.length > previous.audit.length ? g.audit[0] : undefined;
  const action = String(command.op ?? command.type);
  const time = new Date();
  const timestamp = new Date(time.getTime() + 7200000)
    .toISOString()
    .replace("Z", "+02:00");
  const entity = String(
    command.milestone ?? command.id ?? existing?.code ?? command.type,
  );
  const entry = {
    actor_id: actor,
    timestamp,
    entity_id: entity,
    by: actor,
    at: timestamp,
    action:
      existing?.action ??
      { verify: "Checkpoint Verified", escalate: "Issue Escalated" }[action] ??
      action,
    code: entity,
    note:
      existing?.note ??
      String(
        (command as { note?: unknown; notes?: unknown }).note ??
          (command as { notes?: unknown }).notes ??
          "",
      ),
    actor_role_at_time:
      actor === "worker" ? "Scheduler" : actorRole(previous, actor),
    transaction_id: transaction,
    entity_type: String(command.type),
    changed_values: structuredClone(diff),
    evidence_ref:
      evidence ?? (command as { evidence_ref?: string }).evidence_ref,
  };
  if (existing) g.audit[0] = entry;
  else g.audit.unshift(entry);
}
