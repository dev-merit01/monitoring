import type { State } from './index'

export type EvidenceFile = { digest: string; name: string; size: number }

export function visibleEvidence(state: State, digest: string) {
  const files = [
    ...(state.portfolio?.issues??[]).flatMap(i=>i.history.map(h=>h.file)),
    ...(state.portfolio?.projects??[]).flatMap(p=>p.history.map(h=>h.file)),
    ...state.matters.flatMap(m => m.actions.flatMap(a => a.history.map(h => h.file))),
    ...(state.reporting?.requests ?? []).flatMap(r => [
      ...r.attempts.map(a => a.file),
      ...(r.assignments ?? []).map(a => a.reply?.file),
    ]),
  ]
  return files.find(f => f?.digest === digest)
}
