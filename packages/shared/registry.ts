import {z} from 'zod'
import {Decimal} from 'decimal.js'
import {analyse,type ReconciliationRow} from '../imports'
import {period,type Series,type Ratings,type Period,type Rating} from '../rules'
import snapshot from './registry.json'
import {identity,check,ensure} from './identity'

export type Indicator=Pick<Series,'aggregation'|'direction'|'alv'> & {
 id:string;name:string;level:string;unit:string;annual:string;targets:string[];actuals:(string|null)[]
 frequency:string;dept:string;source:string;row:number;version:number;evidence:string;claim:string
}
export type Line={contract:'CEO'|'BC';key:string;ref:string;id:string;group:string;section:string;weight:string;signed:string;row:number;ratings:Partial<Record<Period,Ratings>>}
export type Change={id:string;version:number;quarter:2|3|4;previous:string;value:string;effective:string;retrospective:boolean;before:Rating|null;after:Rating|null;by:string;date:string;reason:string;status:'Pending'|'Approved'|'Rejected';ref?:string;approver?:string;decided?:string}
export type Registry={measures:Indicator[];lines:Line[];changes:Change[]
 importBatch:null|{stage:'Staged'|'Committed';by:string;date:string;hashes:string[];checks:number;rows:number}
 findings:ReconciliationRow[]
}
export const initialRegistry=():Registry=>({...structuredClone(snapshot) as Pick<Registry,'measures'|'lines'>,changes:[],importBatch:null,findings:[]})
export const canImport=(id:string)=>['manager','auditor'].includes(id)
export const allContracts=(id:string)=>['manager','auditor','reviewer','executive','consultant','moderator'].includes(id)
export const allowed=(id:string,contract:Line['contract'])=>allContracts(id)||(contract==='CEO'?id==='ceo':id==='chair')
export function registryScope(s:Registry,actor:string):Registry{
 const u=identity(actor),lines=s.lines.filter(l=>allowed(actor,l.contract))
 const measures=s.measures.filter(m=>['manager','reviewer','auditor'].includes(actor)||m.dept===u.dept||lines.some(l=>l.id===m.id))
 return {measures,lines,changes:s.changes.filter(c=>['manager','reviewer','auditor'].includes(actor)&&measures.some(m=>m.id===c.id)),importBatch:canImport(actor)?s.importBatch:null,findings:canImport(actor)?s.findings:[]}
}
const reason=z.string().trim().min(2).max(400)
const key={id:z.string().max(40),version:z.int().positive()}
const schema=z.union([
 z.strictObject({type:z.enum(['stage','commit']),hashes:z.array(z.string().length(64)).length(2)}),
 z.strictObject({type:z.literal('target'),...key,quarter:z.union([z.literal(2),z.literal(3),z.literal(4)]),value:z.string().regex(/^\d{1,10}(\.\d{1,6})?$/),reason}),
 z.strictObject({type:z.literal('targetDecision'),...key,ref:reason,approve:z.boolean()})
])
export function revise(s:Registry&{date:string},actor:string,raw:unknown){
 const parsed=schema.safeParse(raw)
 ensure(parsed.success,'Check the workbook pair, target, reason and decision details.')
 const cmd=parsed.data
 if('hashes' in cmd){
  check(actor==='manager')
  const a=analyse()
  ensure(!a.mismatches.length&&a.ceoHash===cmd.hashes[0]&&a.integratedHash===cmd.hashes[1],'The workbooks do not match the reference pair.')
  if(s.importBatch){
   ensure(cmd.hashes.every((h,i)=>s.importBatch!.hashes[i]===h),'The source version changed.')
   if(s.importBatch.stage==='Committed'||cmd.type==='stage')return
  }else ensure(cmd.type==='stage','Stage and review the batch first.')
  s.importBatch={stage:cmd.type==='stage'?'Staged':'Committed',by:actor,date:s.date,hashes:cmd.hashes,checks:a.checks,rows:a.rows.length}
  if(cmd.type==='commit')s.findings=structuredClone(a.rows)
  return
 }
 check(actor===(cmd.type==='target'?'reviewer':'manager'))
 const m=s.measures.find(x=>x.id===cmd.id)
 ensure(m&&m.version===cmd.version,'Review the latest indicator version.')
 const pending=s.changes.find(c=>c.status==='Pending'&&c.id===m.id)
 if(cmd.type==='target'){
  ensure(!pending,'A request is already pending.')
  const value=new Decimal(cmd.value),previous=m.targets[cmd.quarter-1]
  ensure(!value.eq(previous)&&value.gt(0)&&(m.unit!=='%'||value.lte(1))&&(m.unit!=='Number'||value.isInteger()),'Use a different positive target in the indicator unit.')
  const targets=[...m.targets]
  targets[cmd.quarter-1]=value.toString()
  const rate=(targets:string[])=>period({...m,targets,period:('Q'+cmd.quarter) as Period}).system
  const effective=['','2026-01-01','2026-04-01','2026-07-01','2026-10-01'][cmd.quarter]
  s.changes.unshift({effective,retrospective:cmd.quarter===2||m.actuals[cmd.quarter-1]!==null,before:rate(m.targets),after:rate(targets),id:m.id,version:m.version,by:actor,date:s.date,status:'Pending',value:value.toString(),previous,quarter:cmd.quarter,reason:cmd.reason})
 }else{
  ensure(pending&&pending.version===m.version,'No current request.')
  check(identity(pending.by).person!==identity(actor).person)
  pending.status=cmd.approve?'Approved':'Rejected'
  pending.approver=actor;pending.ref=cmd.ref;pending.decided=s.date
  if(cmd.approve){m.targets[pending.quarter-1]=pending.value;m.version++}
 }
}
