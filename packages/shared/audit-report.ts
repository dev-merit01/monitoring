import type { State } from "./index";
import type { Audit } from "./governance";
import { roster } from "./identity";
export function auditRecords(state: State) {
  const items: Audit[] = [...(state.governance?.audit ?? [])];
  for (const r of [
    ...(state.portfolio?.projects ?? []),
    ...(state.portfolio?.issues ?? []),
  ])
    for (const h of r.history) {
      if (h.transaction_id) continue;
      items.push({
        at: h.timestamp || h.date,
        by: h.by,
        code: r.id,
        action: h.action.toLowerCase().includes("verif")
          ? "Checkpoint Verified"
          : h.action.toLowerCase().includes("escalat")
            ? "Issue Escalated"
            : "budget" in r
              ? "Project Modified"
              : h.action,
        note: h.action + " · " + h.note,
      });
    }
  return items;
}
export type AuditFilter = {
  action?: string;
  officer?: string;
  from?: string;
  to?: string;
};
export function filteredAudit(state: State, f: AuditFilter) {
  return auditRecords(state)
    .filter(
      (e) =>
        (!f.action || e.action === f.action) &&
        (!f.officer || e.by === f.officer) &&
        (!f.from || e.at.slice(0, 10) >= f.from) &&
        (!f.to || e.at.slice(0, 10) <= f.to),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}
export function auditCsv(records: Audit[]) {
  const header = [
    "Timestamp",
    "User & Role",
    "Action Performed",
    "Target Entity / Project Code",
    "Verification Notes",
    "Transaction ID",
    "Actor ID",
    "Entity Type",
    "Changed Values",
    "Evidence Reference",
  ];
  const rows = records.map((e) => [
    e.at,
    (roster[e.by]?.name ?? e.by) +
      " · " +
      (e.actor_role_at_time ?? roster[e.by]?.role ?? "System"),
    e.action,
    e.code,
    e.note,
    e.transaction_id ?? "",
    e.by,
    e.entity_type ?? "",
    JSON.stringify(e.changed_values ?? null),
    e.evidence_ref ?? "",
  ]);
  const cell = (s: string) =>
    '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
  return (
    "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")
  );
}
