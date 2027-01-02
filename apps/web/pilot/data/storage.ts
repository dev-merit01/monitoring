import type { PilotState } from "../types";
import { seedPilot } from "./seed";
export const pilotStorageKey = "zbc.me.pilot.v1";
type StorageAdapter = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function readPilot(storage: StorageAdapter): PilotState {
  const raw = storage.getItem(pilotStorageKey);
  if (!raw) return seedPilot();
  const candidate = JSON.parse(raw) as PilotState;
  const keys = [
    "indicators",
    "returns",
    "ratings",
    "narratives",
    "errors",
    "sources",
    "rulesets",
    "workflow",
    "requests",
    "templates",
    "packs",
  ] as const;
  if (
    !candidate ||
    keys.some((k) => !Array.isArray(candidate[k])) ||
    !candidate.cycle ||
    !candidate.rulesets.some((r) => r.id === candidate.activeRuleset)
  )
    throw Error("Invalid pilot data. Reset the demo to restore its seed.");
  return candidate;
}
export function writePilot(storage: StorageAdapter, state: PilotState) {
  storage.setItem(pilotStorageKey, JSON.stringify(state));
}
export function resetPilot(storage: StorageAdapter) {
  storage.removeItem(pilotStorageKey);
}
