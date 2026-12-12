import {z} from 'zod'
import type {State} from './index'
import {identity,check,ensure} from './identity'
import {allowed,type Indicator,type Line} from './registry'
import {period,select,score,phaseCheck,targetCheck,RULE_VERSION,type Period,type PeriodResult,type Ratings,type Rating,type Selection} from '../rules'

type Contract=Line['contract']
type Stage='self'|'consultant'|'agreed'
const stages:Stage[]=['self','consultant','agreed']
export type Mark={
  key:string
  period:Period
  stage:Stage|'challenge'
  rating:Rating|null
  reason:string
  by:string|null
  date:string|null
  ref:string
  superseded?:string
  inputs:null|{
    version:number
    revision:number
    rule:string
    source:string
    result:PeriodResult
  }
}

export function marksScope(s:State,actor:string):Mark[]{
  const keys=new Set(s.lines.filter(l=>allowed(actor,l.contract)).map(l=>l.key))
  return s.marks.filter(m=>keys.has(m.key))
}

// Original assessments remain recoverable even when a revised input makes them unusable.
// The signed contract row and unrelated period ratings stay unchanged.
export function invalidate(s:State,id:string,quarter:number):void {
  ensure([1,2,3,4].includes(quarter),'Unknown quarter.')
  for(const line of s.lines.filter(l=>l.id===id)){
    const affected:Period[]=line.contract==='CEO'?['Q'+quarter as Period]:quarter<=2?['H1','FY']:['FY']
    for(const p of affected){
      for(const mark of s.marks){
        if(mark.key===line.key&&mark.period===p&&!mark.superseded)mark.superseded=s.date
      }
      const historical=line.ratings[p]
      if(!historical||s.marks.some(m=>m.key===line.key&&m.period===p&&m.by===null))continue
      for(const stage of stages){
        const rating=historical[stage]
        if(rating!=null)s.marks.push({key:line.key,period:p,stage,rating,reason:'Prior workbook rating',by:null,date:null,ref:'Ratings_Log · '+line.key+' · '+p,inputs:null,superseded:s.date})
      }
    }
  }
}

export type ScoreRow=Omit<Line,'ratings'>&{
  measure:Indicator
  result:PeriodResult
  period:Period
  ratings:Ratings
  selected:Selection
  measured:boolean
  verified:boolean
  assessment:string
  formal:string
  claim:string
  source:string
  review:string
  issues:string[]
  revision:number|null
  eligible:boolean
  history:Mark[]
}

export function summarise(rows:readonly ScoreRow[]){
  return score(rows.map(r=>({weight:r.weight,rating:r.selected.rating,measured:r.measured,complete:r.result.complete,verified:r.verified})))
}

export function card(s:State,contract:Contract,p:Period){
  ensure((contract==='CEO'&&['Q1','Q2','Q3','Q4'].includes(p))||(contract==='BC'&&['H1','FY'].includes(p)),'Choose a period for this contract.')
  const rows=s.lines.filter(l=>l.contract===contract).map((line):ScoreRow=>{
    const measure=s.measures.find(m=>m.id===line.id)
    ensure(measure,'Contract line has no matching measure.')
    const result=period({...measure,period:p})
    const history=s.marks.filter(m=>m.key===line.key&&m.period===p)
    const active=history.filter(m=>!m.superseded)
    // Workbook ratings remain immutable. A superseded source mark removes the
    // whole historical assessment from current selection for this period only.
    const historical=history.some(m=>m.by===null&&m.superseded)?{}:line.ratings[p]
    const ratings:Ratings={...historical,system:result.system}
    for(const m of active)if(m.stage!=='challenge')ratings[m.stage]=m.rating
    const selected=select(ratings,line.weight)
    const agreed=active.some(m=>m.stage==='agreed')
    const q=p==='Q3'?3:2
    const includesReturn=['Q2','Q3','H1'].includes(p)
    const record=includesReturn?s.returns.filter(r=>r.id===line.id&&r.quarter===q&&r.status==='Accepted'&&!r.invalidated).sort((a,b)=>b.revision-a.revision)[0]:undefined
    const measured=result.actual!==null&&!result.stale
    const componentVerified=!!record&&record.formal==='Yes'&&record.actual!==null&&measure.actuals[q-1]===record.actual
    // Q1 has no formal sign-off in the source. Q2 verification never transfers to H1.
    const verified=componentVerified&&measured&&p==='Q'+q
    const formal=verified?'Yes':p==='H1'?'Pending':record?.formal==='No'?'No':record?'Pending':'Unknown'
    const baseline=p==='Q2'
    const assessment=p==='H1'?(record?'Q2 '+record.assessment+' · Q1 unknown':'No H1 assessment'):record?.assessment??(baseline?measure.evidence:'Unknown')
    const claim=p==='H1'?(record?'Q2 only · '+record.claim:'No H1 claim on file'):record?.claim??(baseline?measure.claim:'No claim on file')
    const source=record?('Q'+q+' return v'+record.revision+' · '+record.source):baseline?measure.source:'Indicator_Register row '+measure.row
    const eligible=(p==='Q2'||p==='H1')&&componentVerified&&result.complete
    const issues:string[]=[]
    if(targetCheck(line.signed,measure.annual)!=='Match')issues.push('Signed benchmark differs')
    if(phaseCheck(measure.annual,measure.targets,measure.aggregation)!=='OK')issues.push('Review target phasing')
    if(measure.alv===null)issues.push('Proposed default ALV')
    if(selected.review&&!agreed)issues.push('Self and System differ by at least two')
    if(!measured&&selected.rating!==null)issues.push('Rated without measurement')
    if(measured&&!result.complete)issues.push('Partial measurement')
    if(!verified&&selected.rating!==null)issues.push('No formal verification')
    if(!agreed&&ratings.agreed!=null)issues.push('Agreement copied from source')
    const review=agreed?'Moderation recorded':ratings.agreed!=null?'Historical agreement only':selected.review?'Review required':eligible?'Awaiting moderation':selected.rating!==null?'Provisional':'Not rated'
    return {...line,measure,period:p,result,ratings,selected,measured,verified,assessment,formal,claim,source,review,issues,eligible,revision:record?.revision??null,history}
  })
  return {summary:summarise(rows),rows}
}

export function nextMark(row:ScoreRow):Stage|null {
  if(!row.eligible)return null
  return stages.find(stage=>row.ratings[stage]==null)??null
}
export function assignee(row:ScoreRow,stage:Stage|'challenge'){
  return stage==='self'||stage==='challenge'?(row.contract==='BC'?'chair':'ceo'):stage==='agreed'?'moderator':'consultant'
}
export function canChallenge(row:ScoreRow){
  return nextMark(row)==='agreed'&&!row.history.some(m=>m.stage==='challenge'&&!m.superseded)
}
const common={type:z.literal('rate'),key:z.string().max(40),period:z.enum(['Q2','H1']),reason:z.string().trim().min(2).max(600)}
const command=z.union([
  z.strictObject({...common,rating:z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.literal(5),z.literal(6)])}),
  z.strictObject({...common,challenge:z.literal(true)})
])

export function moderate(s:State,actor:string,raw:unknown):void{
  const parsed=command.safeParse(raw)
  ensure(parsed.success,'Select a rating from 1 to 6 and explain the decision.')
  const cmd=parsed.data
  const contract=cmd.period==='Q2'?'CEO':'BC'
  check(allowed(actor,contract))
  const row=card(s,contract,cmd.period).rows.find(r=>r.key===cmd.key)
  check(row)
  const stage='challenge' in cmd?'challenge':nextMark(row)
  ensure(stage&&row.revision!==null&&row.eligible,'The current Q2 return must be verified and the rating stage must be open.')
  check(actor===assignee(row,stage))
  if(stage==='consultant'||stage==='agreed'){
    const submission=s.returns.find(r=>r.id===row.id&&r.quarter===2&&r.revision===row.revision)
    check(submission&&identity(submission.author).person!==identity(actor).person)
  }
  if(stage==='challenge')ensure(canChallenge(row),'A response may be recorded once before the agreement.')
  else check(!row.history.some(m=>!m.superseded&&m.by&&identity(m.by).person===identity(actor).person))
  s.marks.push({key:row.key,period:cmd.period,stage,by:actor,date:s.date,reason:cmd.reason,rating:'rating' in cmd?cmd.rating:null,ref:'M-'+String(s.marks.length+1).padStart(4,'0'),
    inputs:{version:row.measure.version,revision:row.revision,rule:RULE_VERSION,source:row.source,result:row.result}})
}
