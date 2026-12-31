import type { State } from "./index";
import { portfolioToday } from "../../modules/portfolio/workflow";
import type { Notice } from "./work";
export type CheckpointReminder = Notice & {
  checkpoint: string;
  project: string;
};
export function refreshReminders(s: State, today = portfolioToday()) {
  const active = new Set<string>(),
    rows = (s.checkpointReminders ??= []),
    known = new Map(rows.map((r) => [r.key, r]));
  for (const p of s.portfolio?.projects ?? [])
    for (const m of p.milestones) {
      if (p.status !== "Active" || m.status === "Verified") continue;
      const days = (Date.parse(m.due) - Date.parse(today)) / 86400000;
      if (days > (s.governance?.config.lead ?? 3)) continue;
      const type = days < 0 ? "overdue" : days === 0 ? "due" : "upcoming";
      const key = JSON.stringify([m.id, m.owner, m.due, type]);
      active.add(key);
      const prior = known.get(key);
      if (prior) {
        prior.closed = null;
        continue;
      }
      rows.push({
        key,
        checkpoint: m.id,
        project: p.id,
        assignment: p.id + " · " + m.title,
        recipient: m.owner,
        kind: "board",
        due: m.due,
        day: -days,
        scheduled: today,
        next: today,
        delivered: today,
        attempts: 0,
        status: "Delivered",
        closed: null,
        subject:
          days < 0 ? "Escalation" : days === 0 ? "Due today" : "Reminder",
      });
    }
  for (const r of rows) if (!active.has(r.key) && !r.closed) r.closed = today;
  s.checkpointReminders = rows;
  s.reminderDay = today;
}
