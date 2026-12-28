import {seedActivities} from '../portfolio/demo'
import { seed, type State } from '../../packages/shared'
import { departmentUpdate } from './workflow'

// Used only to initialise an empty fictional demo workspace.
export function presentationSeed(): State {
  const state = seed()
  const issue = (actor: string, op: string, fields: object) =>
    departmentUpdate(state, actor, { type: 'departmentUpdate', op, ...fields })
  const request = (department: string, title: string, instructions: string, due: string) =>
    issue('manager', 'request', {department, title, instructions, due, period: '2026-07'})

  state.date = '2026-07-01'
  request('Procurement', 'Studio spares delivery', 'Confirm the expected delivery date for the replacement studio power supplies and cite the supplier acknowledgement.', '2026-07-07')
  request('Digital', 'Social media reach', 'Report accounts reached during the campaign and cite the analytics export.', '2026-07-07')
  request('EBT OB', 'OB vehicle readiness', 'Confirm the status of both outside broadcast vehicles and supply signed inspection references for each.', '2026-07-08')

  state.date = '2026-07-06'
  issue('digital-head', 'submit', {id:'RET-2', results:'The public-service campaign reached 48,200 accounts across 12 posts.', evidence:'Fictional analytics export DIG-JUL-06, campaign summary.'})
  issue('ebt-ob-manager','delegate',{id:'RET-3',assignee:'ebt-ob-chief',due:'2026-07-07',instructions:'Check both vehicles.'})
  issue('ebt-ob-chief', 'submit', {id:'RET-3', results:'Both OB vehicles completed inspection. The signed record for OB-02 is outstanding.', evidence:'Fleet register F-07 and signed inspection OB-01-0706.'})
  state.date = '2026-07-07'
  issue('reviewer','review',{id:'RET-2',accept:true,note:'Reconciled reach and post count with the campaign export.'})
  issue('ebt-ob-manager','review',{id:'RET-3',accept:false,note:'Please add the signed OB-02 inspection record before I forward this to M&E.'})
  issue('ebt-ob-manager','delegate',{id:'RET-3',assignee:'ebt-ob-chief',due:'2026-07-08',instructions:'Supply the missing inspection.'})
  state.date = '2026-07-08'
  issue('manager','report',{period:'2026-07'})
  return seedActivities(state)
}
