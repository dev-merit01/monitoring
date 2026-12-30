import type { State } from './index'

export type EvidenceFile = { digest: string; name: string; size: number }

export function visibleEvidence(state: State, digest: string) {
  const files = [
    ...(state.governance?.decisions??[]).flatMap(d=>d.evidence??[]),
    ...(state.portfolio?.issues??[]).flatMap(i=>i.history.map(h=>h.file)),
    ...(state.portfolio?.projects??[]).flatMap(p=>p.history.flatMap(h=>h.files??[h.file])),
    ...state.matters.flatMap(m => m.actions.flatMap(a => a.history.map(h => h.file))),
    ...(state.reporting?.requests ?? []).flatMap(r => [
      ...r.attempts.map(a => a.file),
      ...(r.assignments ?? []).map(a => a.reply?.file),
    ]),
  ]
  return files.find(f => f?.digest === digest)
}

/** One submission shares one set of documents across its selected checkpoints. */
export function validProgressFiles(files:File[]) {
  return files.length>0 && files.length<=12 &&
    files.every(f=>f.size>0 && f.name.length<=180 && !/[\x00-\x1f/\\]/.test(f.name) && /\.(pdf|docx|jpe?g|png)$/i.test(f.name)) &&
    files.reduce((total,f)=>total+f.size,0)<=8*1024*1024
}
