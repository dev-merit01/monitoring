import { directory, emptyGov } from "../packages/shared/governance";
import type { State } from "../packages/shared";
export function withChairSignatory(s: State): State {
  const g = (s.governance ??= emptyGov());
  const chair = directory(g).find((p) => p.id === "chair")!;
  g.staff.push({ ...chair, role: "Project Owner" });
  return s;
}
