import type { State } from "./index";
import { directory, emptyGov } from "./governance";
import { metrics, reportingPeriods } from "./performance";

export type Hit = {
  group: string;
  page: string;
  record: string;
  code: string;
  title: string;
};
export const hitKey = (hit: Hit) => hit.page + "/" + hit.record;
export function documents(s: State, includeStaff = true): Hit[] {
  const hits: Hit[] = [];
  function add(
    group: string,
    page: string,
    record: string,
    code: string,
    title: string,
  ) {
    hits.push({ group, page, record, code, title });
  }
  for (const p of s.portfolio?.projects ?? []) {
    add("Projects", "projects", p.id, p.id, p.title);
    for (const m of p.milestones)
      add("Checkpoints", "projects", p.id + "/" + m.id, m.id, m.title);
  }
  for (const i of s.portfolio?.issues ?? [])
    add("Arising Matters", "issues", i.id, i.id, i.title);
  for (const d of s.governance?.decisions ?? [])
    add("Resolutions", "meetings", d.id, d.id, d.title);
  for (const d of s.matters)
    add("Resolutions", "meetings", d.id, d.id, d.resolution);
  for (const period of reportingPeriods(s))
    for (const k of metrics(s, period))
      add(
        "KPIs",
        "indicators",
        period + "/" + k.id,
        k.id,
        k.name + " · " + period,
      );
  if (includeStaff)
    for (const p of directory(s.governance ?? emptyGov()))
      add("Staff Directory", "settings", p.id, p.id, p.name + " · " + p.title);
  return hits;
}
