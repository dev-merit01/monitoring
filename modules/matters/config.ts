import {z} from 'zod'
import presets from './presets.json'
import {check,ensure,Conflict} from '../../packages/shared/identity'

export const columnKeys=['reference','title','status','owner','due','risk','priority','source'] as const
export const workflowKeys=['Open','Awaiting closure','Closed'] as const
export const actionKeys=['Open','In progress','Pending verification','Closed'] as const
const label=z.string().trim().min(1).max(60).regex(/^[^<>\u0000-\u001f]+$/)
const fieldKey=z.string().regex(/^[a-z][a-z0-9_]{0,31}$/).refine(k=>!Object.hasOwn(Object.prototype,k),'Choose another field ID.')
const unique=(values:readonly string[])=>new Set(values.map(s=>s.trim().toLowerCase())).size===values.length
const fieldSchema=z.strictObject({id:fieldKey,kind:z.enum(['text','number','choice']),label,required:z.boolean(),options:z.array(label).max(30)})
 .refine(f=>f.kind==='choice'?f.options.length>=2&&unique(f.options):!f.options.length,'A choice field needs at least two distinct options.')
export const packSchema=z.strictObject({
 name:label,singular:label,plural:label,prefix:z.string().regex(/^[A-Z][A-Z0-9]{0,7}$/),
 columns:z.array(z.enum(columnKeys)).min(2).max(8).refine(v=>unique(v)&&v.includes('title')&&v.includes('reference'),'Include distinct columns with a reference and title.'),
 columnLabels:z.record(z.enum(columnKeys),label),statusLabels:z.record(z.enum(workflowKeys),label),actionLabels:z.record(z.enum(actionKeys),label),
 riskLabels:z.record(z.enum(['Low','Medium','High']),label),priorityLabels:z.record(z.enum(['Routine','Important','Urgent']),label),
 customFields:z.array(fieldSchema).max(20)
}).refine(p=>unique(p.customFields.map(f=>f.id))&&unique([...Object.values(p.columnLabels),...p.customFields.map(f=>f.label)]),'Field IDs and names must be distinct.')
.refine(p=>[p.statusLabels,p.actionLabels,p.riskLabels,p.priorityLabels].every(group=>unique(Object.values(group))),'Each stage or scale needs distinct labels.')
export type MatterPack=z.infer<typeof packSchema>
export const coreRegisterColumns = ['title','resolution','owner','due','status'] as const
export type RegisterColumn = MatterPack['columns'][number] | 'resolution'
export function isCoreColumn(key:RegisterColumn) {return coreRegisterColumns.some(column=>column===key)}
export function registerColumns(pack:MatterPack):RegisterColumn[] {
 return [...coreRegisterColumns,...pack.columns.filter(key=>!isCoreColumn(key))]
}
export function registerLabel(pack:MatterPack, key:RegisterColumn) {
 if (key==='resolution') return 'Resolution'
 if (key==='title' && pack.columnLabels.title==='Resolution') return 'Matter at hand'
 return pack.columnLabels[key]
}
export type PackVersion={version:number;author:string;reason:string;at:string;pack:MatterPack;restoredFrom?:number}
export type Configuration={active:number;versions:PackVersion[];draft:{base:number;pack:MatterPack;author:string}|null}
type Configured={configuration?:Configuration}
export const canConfigure=(actor:string)=>actor==='admin'
export function starterPack(kind:keyof typeof presets='board'){return packSchema.parse(presets[kind])}
export function initialConfiguration():Configuration{
 return {active:1,versions:[{version:1,author:'system',reason:'Initial Board register',at:'2026-07-08',pack:starterPack()}],draft:null}
}
export function configFor(s:Configured){return s.configuration??initialConfiguration()}
export function activePack(s:Configured):MatterPack{
 const c=configFor(s)
 return c.versions.find(v=>v.version===c.active)!.pack
}
export function recordPack(s:Configured,m:{configVersion?:number}):MatterPack{
 return configFor(s).versions.find(v=>v.version===(m.configVersion??1))!.pack
}
export function configScope(s:Configured,actor:string,needed:readonly number[]):Configuration{
 const c=configFor(s)
 if(canConfigure(actor))return c
 const visible=new Set([c.active,...needed])
 return {active:c.active,draft:null,versions:c.versions.filter(v=>visible.has(v.version)).map(v=>({...v,author:'',reason:'',at:''}))}
}
const base={type:z.literal('configuration'),base:z.int().positive()}
const reason=z.string().trim().min(3).max(300)
const commands=z.discriminatedUnion('op',[
 z.strictObject({...base,op:z.literal('draft'),pack:packSchema}),
 z.strictObject({...base,op:z.literal('publish'),reason}),
 z.strictObject({...base,op:z.literal('discard')}),
 z.strictObject({...base,op:z.literal('restore'),version:z.int().positive(),reason})
])
export function configure(s:Configured&{date:string},actor:string,raw:unknown){
 check(canConfigure(actor))
 const parsed=commands.safeParse(raw)
 ensure(parsed.success,parsed.error?.issues[0]?.message??'Check the configuration.')
 const c=s.configuration??=initialConfiguration()
 const cmd=parsed.data
 if(cmd.base!==c.active)throw new Conflict('Configuration has changed. Refresh and review it again.')
 if(cmd.op==='draft'){c.draft={base:cmd.base,author:actor,pack:cmd.pack};return}
 if(cmd.op==='discard'){c.draft=null;return}
 const pack=cmd.op==='publish'?c.draft?.pack:c.versions.find(v=>v.version===cmd.version)?.pack
 ensure(pack,'Choose a saved draft or an existing version.')
 ensure(cmd.op!=='restore'||!c.draft,'Publish or discard the draft first.')
 ensure(JSON.stringify(pack)!==JSON.stringify(activePack(s)),'There are no changes to publish.')
 c.versions.push({version:c.active+1,pack:structuredClone(pack),author:actor,reason:cmd.reason,at:s.date,...(cmd.op==='restore'?{restoredFrom:cmd.version}:{})})
 c.active++
 c.draft=null
}
export function parseCustomValues(pack:MatterPack,raw:Record<string,string|number>):Record<string,string|number>{
 ensure(Object.keys(raw).every(k=>pack.customFields.some(f=>f.id===k)),'A field has changed. Review the current form.')
 const values:Record<string,string|number>={}
 for(const f of pack.customFields){
  const v=Object.hasOwn(raw,f.id)?raw[f.id]:undefined
  if(v===undefined||v===''){ensure(!f.required,'Enter '+f.label+'.');continue}
  if(f.kind==='number'){ensure(typeof v==='number'&&Number.isFinite(v),'Enter a finite number for '+f.label+'.');values[f.id]=v}
  else{
   ensure(typeof v==='string'&&v.trim().length>0&&v.length<=450,'Enter up to 450 characters for '+f.label+'.')
   ensure(f.kind!=='choice'||f.options.includes(v),'Choose a listed option for '+f.label+'.')
   values[f.id]=v.trim()
  }
 }
 return values
}
export function configChanges(a:MatterPack,b:MatterPack):string[]{
 const differences:string[]=[]
 for(const key of ['name','singular','plural','prefix'] as const)if(a[key]!==b[key])differences.push(a[key]+' → '+b[key])
 if(a.columns.join()!==b.columns.join())differences.push('Register columns · '+b.columns.map(k=>b.columnLabels[k]).join(', '))
 for(const key of ['columnLabels','statusLabels','actionLabels','riskLabels','priorityLabels'] as const){
  for(const [k,value] of Object.entries(b[key])){
   const before=(a[key] as Record<string,string>)[k]
   if(value!==before)differences.push(before+' → '+value)
  }
 }
 for(const f of a.customFields)if(!b.customFields.some(g=>g.id===f.id))differences.push('Remove field · '+f.label)
 for(const f of b.customFields){
  const old=a.customFields.find(g=>f.id===g.id)
  if(!old)differences.push('Add field · '+f.label)
  else if(JSON.stringify(f)!==JSON.stringify(old))differences.push('Change field · '+f.label)
 }
 return differences
}
