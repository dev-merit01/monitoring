import {validProgressFiles} from '../packages/shared/evidence'
import { apply, Denied, project } from '../packages/shared/index.ts'
import {logAuditEvent} from '../packages/shared/audit-event'
import {authorizeCommand} from '../packages/shared/command-policy'
import { sendMinutes } from '../modules/matters/minutes'

const maxFile = 8 * 1024 * 1024
export class UploadError extends Error {
  constructor(message,status=422){super(message);this.status=status}
}
async function formData(request) {
  if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))throw new UploadError('Select a document.',415)
  const limit=maxFile+1024*1024
  if(Number(request.headers.get('content-length'))>limit)throw new UploadError('Upload exceeds 8 MB.',413)
  const reader=request.body?.getReader()
  if(!reader)throw new UploadError('Missing upload.')
  const parts=[]
  let size=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.length
    if(size>limit){await reader.cancel();throw new UploadError('Upload exceeds 8 MB.',413)}
    parts.push(value)
  }
  try{return await new Response(new Blob(parts),{headers:{'content-type':request.headers.get('content-type')}}).formData()}
  catch{throw new UploadError('Invalid upload form.',400)}
}
export async function upload(request,store,actor,minutes){
  if(minutes && actor!=='secretary')throw new Denied('Only the Secretariat can upload minutes.')
  const form=await formData(request)
  const file=form.get('file')
  const formats=minutes?/\.(pdf|docx?)$/i:/\.(pdf|docx|xlsx|jpe?g|png)$/i
  if(!file || typeof file==='string' || !file.size || file.size>maxFile ||
    file.name.length>180 || /[\x00-\x1f/\\]/.test(file.name) || !formats.test(file.name))
    throw new UploadError('Choose a supported document up to 8 MB.')
  let body
  try{body=JSON.parse(String(form.get('envelope')))}catch{throw new UploadError('Invalid submission.',400)}
  if(!body || body.actor!==actor)throw new Denied('This submission belongs to another workspace.')
  if(!Number.isSafeInteger(body.revision)||body.revision<1)throw new UploadError('Invalid revision.',400)
  const c=body.command
  const portfolio=c?.type==='portfolio' && ['issue','submit','deliver','measure','submitProgress'].includes(c.op)
  const decision=c?.type==='governance' && c.op==='decisionEvidence'
  if(minutes ? c?.type!=='uploadMinutes' : !(decision || portfolio || c?.op==='submit' && ['departmentUpdate','board'].includes(c.type)))
    throw new Denied('Unavailable submission.')
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(minutes){
    const ext=file.name.toLowerCase().split('.').at(-1)
    const signature={pdf:[37,80,68,70,45],doc:[208,207,17,224,161,177,26,225],docx:[80,75,3,4]}[ext]
    if(!signature.every((value,index)=>bytes[index]===value))throw new UploadError('The file does not match its document format.')
  }
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
  const selected=form.getAll('file')
  if(c.op==='submitProgress' ? selected.some(v=>typeof v==='string') || !validProgressFiles(selected) : selected.length!==1)throw new UploadError('Choose supported evidence files up to 8 MB total.')
  const documents=[{digest,name:file.name,size:file.size,bytes}]
  for(const extra of selected.slice(1)){
    const bytes=new Uint8Array(await extra.arrayBuffer())
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
    documents.push({digest,name:extra.name,size:extra.size,bytes})
  }
  const attachments=documents.map(({digest,name,size})=>({digest,name,size}))
  const attachment=attachments[0]
  const result=await store.change(body.revision,actor,minutes?'meetingMinutes':portfolio?'portfolio':'submitEvidence',prior=>{
    try{
      if(minutes){
        authorizeCommand(prior,actor,{type:"meetingMinutes"})
        const before=structuredClone(prior)
        sendMinutes(prior,actor,{type:'meetingMinutes',meeting:c.meeting,date:c.date,audience:c.audience,text:form.get('text'),document:''},{digest,name:file.name})
        logAuditEvent(before,prior,actor,{type:"meetingMinutes",id:c.meeting},digest)
        return prior
      }
      const round=prior.reporting?.requests.find(r=>r.id===c.id)?.attempts.length??0
      const state=apply(prior,actor,c,attachments)
      if(portfolio){
        const records=c.op==='submit'?state.portfolio.issues:state.portfolio.projects
        const record=c.op==='issue'?state.portfolio.issues.at(-1):records.find(r=>r.id===c.id)
        record.history.at(-1).file=attachment
      }else if(c.type==='board'){
        state.matters.find(m=>m.id===c.id).actions.find(a=>a.id===c.action).history.at(-1).file=attachment
      }else if(!decision){
        const item=state.reporting.requests.find(r=>r.id===c.id)
        const task=item.assignments?.find(t=>t.round===round && t.assignee===actor)
        if(task?.reply)task.reply.file=attachment
        if(!task && item.attempts.length>round)item.attempts.at(-1).file=attachment
      }
      return state
    }catch(e){if(e.constructor===Error)throw new UploadError(e.message);throw e}
  },'presenter',documents)
  return {revision:result.revision,actor,state:project(result.state,actor)}
}
