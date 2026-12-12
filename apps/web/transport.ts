import {apply,project,seed,initialActor,type View} from '../../packages/shared'
export type Endpoint='state'|'login'|'logout'|'switch'|'command'
export type Body={actor?:string;password?:string;otp?:string;revision?:number;command?:unknown}
export interface Transport {offline:boolean;send:(path:Endpoint,body?:Body)=>Promise<View|null>; reset?:()=>void; ephemeral?:()=>boolean}
export class ApiError extends Error {constructor(message:string,public status:number){super(message)}}
export const remote:Transport={offline:false,async send(path,body){
 const result=await fetch('/api/'+path,{method:path==='state'?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:path==='state'?undefined:JSON.stringify(body??{})})
 if(result.status===204)return null
 const json=await result.json().catch(()=>null)
 if(!result.ok)throw new ApiError(json?.error||'The service could not complete this request.',result.status)
 return json
}}
export function portable():Transport{
 const key='meridian.draft-2026.v3.4'
 let saved:View={state:seed(),revision:0,actor:initialActor}
 let temporary=false
 try{const previous=localStorage.getItem(key)
  if(previous){
    const check=JSON.parse(previous) as View
    if(check.state){check.state.drafts??=[];check.state.draftLog??=[]}
    if(Number.isSafeInteger(check.revision)&&check.revision>=0&&check.state&&Array.isArray(check.state.notes)&&Object.keys(saved.state).every(k=>Object.hasOwn(check.state,k))){
     project(check.state,check.actor)
     saved=check
    }
  }
  localStorage.setItem(key,JSON.stringify(saved))
 }catch{temporary=true}
 function save(){try{ localStorage.setItem(key,JSON.stringify(saved)) }catch{temporary=true}}
 return {offline:true,ephemeral:()=>temporary,reset(){saved={state:seed(),actor:initialActor,revision:0};save()},async send(path,body){
   if(path==='switch'&&body?.actor){project(saved.state,body.actor); saved.actor=body.actor}
   if(path==='command'){
     if(body?.actor!==saved.actor||body?.revision!==saved.revision)throw new Error('Reload to use the latest version.')
     saved.state=apply(saved.state,saved.actor,body.command)
     saved.revision++
   }
   if(path!=='state') save()
   return {...saved,state:project(saved.state,saved.actor)}
 }}
}
