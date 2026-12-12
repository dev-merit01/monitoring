import {draftCommand,canReadDrafts,type Draft} from './drafts'
import {z} from 'zod'
import {type MeetingPack,meetingPackScope,captureMeetingPack} from '../../modules/matters/meetings'
import {configScope,configure,type Configuration} from '../../modules/matters/config'
import {identity,canNote,canReadNotes,check,ensure} from './identity'
import {initialRegistry,registryScope,revise,type Registry} from './registry'
import {changeReturn,reopen,returnScope,type ReturnRecord} from './returns'
import {marksScope,moderate,type Mark} from './scores'
import {initialBoard,boardScope,boardCommand,type Matter} from './board'
import {initialWork,workScope,dispatch,workCommand,type Automation} from './work'
export * from './registry'
export * from './identity'
export type Note = {dept:string;text:string;author:string}
export interface State extends Registry {
 meetingPacks?:MeetingPack[]
 meetingDownloads?:{key:string;version:number;actor:string;format:'pdf'|'xlsx';date:string}[]
 configuration?:Configuration
 drafts:Draft[]; draftLog:{actor:string;version:number;at:string}[]
 date:string; notes:Note[];returns:ReturnRecord[];marks:Mark[];matters:Matter[];work:Automation
}
export type View = {state:State; revision:number; actor:string}
export function seed(): State {
 const s:State={...initialRegistry(),date:'2026-07-08',drafts:[],draftLog:[],notes:[],returns:[],marks:[],matters:initialBoard(),work:initialWork()}
 dispatch(s)
 return s
}
export function project(state:State,actor:string): State {
 const me=identity(actor)
 const matters=boardScope(state,actor)
 const configuration=configScope(state,actor,matters.map(m=>m.configVersion??1))
 return structuredClone({date:state.date,meetingPacks:meetingPackScope(state,actor),configuration,drafts:canReadDrafts(actor)?state.drafts??[]:[],draftLog:canReadDrafts(actor)?state.draftLog??[]:[],...registryScope(state,actor),
 returns:returnScope(state,actor),marks:marksScope(state,actor),matters,work:workScope(state,actor),
 notes:state.notes.filter(n=>canReadNotes(actor)&&(me.dept==='Corporate'||me.dept===n.dept))})
}
const noteSchema=z.strictObject({type:z.literal('note'),dept:z.string().max(45),text:z.string().trim().min(1).max(600)})
export function apply(prior:State,actor:string,raw:unknown):State {
 const s=structuredClone(prior)
 const type=(raw as {type?:string})?.type
 if(actor==='worker'){check(type==='dispatch');dispatch(s);return s}
 const me=identity(actor)
 switch(type){
  case 'freeze':case 'draftAccess':draftCommand(s,actor,raw);break
  case 'meetingPack':captureMeetingPack(s,actor,raw);break
  case 'configuration':configure(s,actor,raw);break
  case 'board':boardCommand(s,actor,raw);break
  case 'work':workCommand(s,actor,raw);break
  case 'rate':moderate(s,actor,raw);break
  case 'submit':case 'endorse':case 'verify':case 'resolve':changeReturn(s,actor,raw);break
  case 'note':{
    const checked=noteSchema.safeParse(raw)
    ensure(checked.success,'Enter an observation of up to 600 characters.')
    check(canNote(actor)&&me.dept===checked.data.dept)
    s.notes.unshift({author:actor,dept:me.dept,text:checked.data.text})
    break
  }
  default:{
    revise(s,actor,raw)
    s.changes.forEach((c,i)=>{
     if(c.status==='Approved'&&prior.changes[i]?.status==='Pending'&&prior.changes.length===s.changes.length)reopen(s,c.id,c.quarter)
    })
  }
 }
 dispatch(s)
 return s
}
