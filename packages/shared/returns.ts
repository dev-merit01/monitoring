import {z} from 'zod'
import {Decimal} from 'decimal.js'
import type {State} from './index'
import {check,ensure,identity,isHead,isOwner} from './identity'
import {registryScope,type Indicator} from './registry'
import {invalidate} from './scores'

const short=z.string().trim().max(450)
const required=short.min(2)
const numeral=z.string().regex(/^\d{1,13}(\.\d{1,6})?$/)
const basis={id:z.string().max(32),quarter:z.union([z.literal(2),z.literal(3)])}
const revision={...basis,revision:z.int().positive()}
const submission=z.strictObject({
 type:z.literal('submit'),...basis,actual:numeral.nullable(),forecast:numeral.nullable(),claim:required,source:required,
 observation:numeral.nullable(),unit:required,window:z.enum(['Q2','Q3']),scope:required,basis:z.enum(['Quarter','Cumulative']),
 reason:short,action:short
})
const commands=z.discriminatedUnion('type',[
 submission,
 z.strictObject({type:z.literal('endorse'),...revision,note:required,approve:z.boolean()}),
 z.strictObject({type:z.literal('verify'),...revision,note:required,assessment:z.enum(['Verified','Unverified','Partly supported','Contradicted','Not reported']),formal:z.enum(['Pending','Yes','No'])}),
 z.strictObject({type:z.literal('resolve'),...revision,note:required,choice:z.enum(['Claim','Evidence'])})
])
export type FormDataEntry=z.infer<typeof submission>
type Decision={actor:string;date:string;note:string;decision:string}
export type ReturnRecord=Omit<FormDataEntry,'type'> & {
 revision:number;status:'Submitted'|'Returned'|'Endorsed'|'Conflict'|'Accepted'
 author:string;date:string;assessment:string;formal:'Pending'|'Yes'|'No';reported:string|null;previous:string|null
 history:Decision[];targetVersion:number;choice?:'Claim'|'Evidence';due?:string;invalidated?:string
}
export const canReview=(actor:string)=>['manager','reviewer','auditor'].includes(actor)
export function returnScope(s:State,actor:string){
 const measures=registryScope(s,actor).measures
 return s.returns.filter(r=>measures.some(m=>m.id===r.id)&&(canReview(actor)||identity(actor).dept!=='Corporate'||r.status==='Accepted'))
}
export const due=(m:Indicator)=>m.frequency==='Quarterly'
export const definition=(m:Indicator)=>m.id==='OP1.6'?'Distinct programmes delivered':m.name
export const latest=(s:State,id:string,quarter:number)=>s.returns.find(r=>r.id===id&&r.quarter===quarter)
export function returnTasks(s:State){
 const tasks:{id:string;owner:string;title:string;quarter:2|3;version:number;verification:boolean;due?:string}[]=[]
 for(const quarter of [2,3] as const){
  if(quarter===3&&!s.work.open)continue
  for(const m of s.measures.filter(due)){
   const current=latest(s,m.id,quarter)
   if(current?.status==='Accepted')continue
   const head=m.dept==='HR'?'head':m.dept.toLowerCase()+'-head'
   const [owner,action]=current?.status==='Submitted'?[head,'Endorse']:current?.status==='Endorsed'?['reviewer','Verify']:current?.status==='Conflict'?['manager','Reconcile']:[m.dept.toLowerCase(),current?'Revise':'Report']
   const verification=['reviewer','manager'].includes(owner)
   // A resolved conflict needs a new assignment even though its return revision is unchanged.
   const suffix=action==='Verify'&&current?.choice?'-resolved':''
   tasks.push({id:'return-'+m.id+'-'+quarter+'-'+action+suffix,owner,title:action+' '+m.name+' · Q'+quarter,quarter,version:current?.revision??1,verification,
    ...(current?.status==='Conflict'&&current.due?{due:current.due}:{})})
  }
 }
 return tasks
}
function step(s:State,r:ReturnRecord,actor:string,decision:string,note:string){
 r.history.push({actor,date:s.date,decision,note})
}
function validateAmount(m:Indicator,v:string|null){
 if(v===null)return
 const d=new Decimal(v)
 ensure((m.unit!=='Number'||d.isInteger())&&(m.unit!=='%'||d.lte(1)),'Use whole counts and percentage fractions between zero and one.')
}
export function changeReturn(s:State,actor:string,raw:unknown) {
 const parsed=commands.safeParse(raw)
 ensure(parsed.success,'Check the return, evidence fields and decision note.')
 const cmd=parsed.data,u=identity(actor),m=s.measures.find(x=>x.id===cmd.id)
 check(m&&due(m)&&(u.dept===m.dept||['reviewer','manager'].includes(actor)))
 check(cmd.quarter===2||s.work.open,'The next cycle is still closed.')
 const r=latest(s,cmd.id,cmd.quarter)
 if(cmd.type==='submit'){
  check(isOwner(actor)&&u.dept===m.dept)
  ensure(!r||['Accepted','Returned'].includes(r.status),'A review is still pending.')
  ensure(!s.changes.some(c=>c.id===m.id&&c.quarter===cmd.quarter&&c.status==='Pending'),'A target decision is pending.')
  ensure(cmd.window==='Q'+cmd.quarter&&cmd.scope===definition(m)&&cmd.unit===m.unit&&cmd.basis==='Quarter','Check the unit, time window and population. Cumulative figures require prior reconciliation.')
  for(const v of [cmd.actual,cmd.forecast,cmd.observation])validateAmount(m,v)
  ensure(cmd.actual!==null||cmd.reason.length>1,'Explain why the result is unavailable.')
  ensure(cmd.actual!==null||cmd.observation===null,'Reconcile the numeric evidence with the missing claim.')
  const {type,...entry}=cmd
  const submission:ReturnRecord={...entry,revision:(r?.revision??0)+1,status:'Submitted',reported:cmd.actual,previous:m.actuals[cmd.quarter-1],date:s.date,author:actor,assessment:'Pending',formal:'Pending',history:[],targetVersion:m.version}
  step(s,submission,actor,'Submitted',entry.claim)
  s.returns.unshift(submission)
  return
 }
 check(r&&r.revision===cmd.revision&&identity(r.author).person!==u.person)
 if(cmd.type==='endorse'){
  check(isHead(actor)&&u.dept===m.dept&&r.status==='Submitted')
  r.status=cmd.approve?'Endorsed':'Returned'
  step(s,r,actor,r.status,cmd.note)
 }else if(cmd.type==='resolve'){
  check(actor==='manager'&&r.status==='Conflict'&&!r.history.some(h=>h.decision==='Endorsed'&&identity(h.actor).person===u.person))
  r.choice=cmd.choice
  r.actual=cmd.choice==='Evidence'?r.observation:r.reported
  r.status='Endorsed';r.assessment='Pending';r.formal='Pending'
  step(s,r,actor,'Selected '+cmd.choice,cmd.note)
 }else{
  check(actor==='reviewer'&&r.status==='Endorsed'&&!r.history.some(h=>(h.decision==='Endorsed'||h.decision.startsWith('Selected'))&&identity(h.actor).person===u.person))
  if(!r.choice&&r.reported!==null&&r.observation!==null&&!new Decimal(r.reported).eq(r.observation)){
   r.status='Conflict';r.formal='Pending';r.assessment='Contradicted'
   const dueDate=new Date(s.date+'T00:00:00Z');dueDate.setUTCDate(dueDate.getUTCDate()+5)
   r.due=dueDate.toISOString().slice(0,10)
   step(s,r,actor,'Conflict opened',cmd.note)
   return
  }
  ensure(cmd.assessment!=='Verified'||(r.actual!==null&&r.observation!==null&&new Decimal(r.actual).eq(r.observation)),'Verified requires a matching numeric source.')
  ensure(cmd.formal!=='Yes'||cmd.assessment==='Verified','Formal sign-off needs verified evidence.')
  ensure((r.actual===null)===(cmd.assessment==='Not reported'),'Check whether any result was reported.')
  r.formal=cmd.formal;r.assessment=cmd.assessment
  if(r.formal==='Yes'){
   r.status='Accepted'
   m.actuals[cmd.quarter-1]=r.actual
   if(cmd.quarter===2){m.evidence=r.assessment;m.claim=r.claim}
   invalidate(s,m.id,cmd.quarter)
  }else if(r.formal==='No'){r.status='Returned'}
  step(s,r,actor,r.assessment+' · '+r.formal,cmd.note)
 }
}
export function reopen(s:State,id:string,q:number){
 invalidate(s,id,q)
 const r=latest(s,id,q)
 // A target amendment retires every prior sign-off for this quarter,
 // including an older acceptance underneath a pending or rejected revision.
 for(const old of s.returns){
  if(old.id===id&&old.quarter===q&&old.status==='Accepted'&&!old.invalidated)old.invalidated=s.date
 }
 if(r&&r.status!=='Returned'){
  const revised=structuredClone(r)
  delete revised.invalidated
  revised.revision++
  revised.formal='Pending';revised.assessment='Pending';revised.status='Returned';revised.date=s.date
  step(s,revised,'manager','Target changed','Resubmit against the amended milestone.')
  s.returns.unshift(revised)
 }
}
