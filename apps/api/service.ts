import {readContractSubmission} from '../../modules/contracts/evidence.mjs'
import {dailyReminders,harareDay} from '../../modules/contracts/calendar.mjs'
import {localContracts} from '../../modules/contracts/local.mjs'
import {contractRequest} from '../../modules/contracts/commands.mjs'
import {allowed} from '../../packages/shared/governance'
import {portfolioToday} from "../../modules/portfolio/workflow"
import {authorizeCommand} from "../../packages/shared/command-policy"
import {logAuditEvent} from "../../packages/shared/audit-event"
import {canPerformAction} from "../../packages/shared/governance"
import {auditCsv,filteredAudit} from "../../packages/shared/audit-report"
import {renderPack} from "../../packages/shared/pack-export"
import {accountActive,actorRole,emptyGov} from '../../packages/shared/governance'
import {visibleEvidence,validProgressFiles} from '../../packages/shared/evidence'
import {createHash} from 'node:crypto'
import {readMinutes} from './minutes-reader'
import {readsMinutes,sendMinutes} from '../../modules/matters/minutes'
import 'reflect-metadata'
import {applyDepartmentUpdate} from './department-returns.ts'
import {Controller,Get,Post,Req,Res,Module,Inject,HttpCode} from '@nestjs/common'
import {NestFactory} from '@nestjs/core'
import express, {type Request,type Response, type NextFunction} from 'express'
import {z} from 'zod'
import {activeState,apply,project,roster,isUserCommand,Conflict,Denied,type State,type View} from '../../packages/shared/index.ts'
import {type Readout,type Store} from '../../packages/db/index.ts'
import {PresenterAuth,type Session} from './auth.ts'
import {openStore,tick} from './dispatch.ts'

const actorSchema=z.string().min(1).max(48)
const password=z.string().min(1).max(256)
const loginBody=z.union([z.strictObject({password,username:z.string().trim().min(1).max(74),otp:z.string().regex(/^\d{6}$/)}),z.strictObject({password,otp:z.string().regex(/^\d{6}$/)}),z.strictObject({password,username:z.string().trim().min(1).max(74)})])
const switchBody=z.strictObject({actor:actorSchema})
const changeBody=z.strictObject({actor:actorSchema,revision:z.number().int().min(1),command:z.record(z.string(),z.unknown())})
class UserInputError extends Error{}
function fault(res:Response,code:number,error:string){res.status(code).json({error})}
@Controller('api')
class Commands{
 constructor(@Inject('store') private store:Store<State>,@Inject('auth') private auth:PresenterAuth){}
 private view(readout:Readout<State>,actor:string):View{
   const state=project(readout.state,actor);
   if(state.governance)state.governance.login_accounts=this.auth.rosterActors
   return {revision:readout.revision,actor,state}
 }
 @Get('health')
 async health(@Res() res:Response){
   try{await this.store.read();res.json({status:'ok'})}catch{fault(res,503,'Not ready.')}
 }
 @Post('login')
 @HttpCode(200)
 async login(@Req() req:Request,@Res() res:Response){
   const body=loginBody.safeParse(req.body)
   if(!body.success)return fault(res,400,'Enter your sign-in details.')
   const staff=this.auth.rosterLogin ? (await this.store.read()).state.governance?.staff : undefined
   const session=await this.auth.login(body.data.password,'otp' in body.data ? body.data.otp : undefined,res,'username' in body.data ? body.data.username : undefined,staff)
   if(session==='busy')return fault(res,429,'Wait a moment before signing in again.')
   if(session==='invalid')return fault(res,401,'Check your sign-in details and try again.')
   const previous=this.auth.get(req)
   if(previous)this.auth.forget(previous)
   const current=await this.store.read()
   if(!accountActive(current.state.governance??emptyGov(),session.actor)){this.auth.revoke(session,res);return fault(res,403,'Account inactive.')}
   res.json({...this.view(current,session.actor),rosterLogin:this.auth.rosterLogin,rosterPasswordOnly:this.auth.rosterPasswordOnly,rosterActors:this.auth.rosterActors})
 }
 private async withSession(req:Request,res:Response,handler:(s:Session)=>Promise<void>){
   const session=this.auth.get(req)
   if(!session){res.status(401).json({error:'Sign in to continue.',rosterLogin:this.auth.rosterLogin,rosterPasswordOnly:this.auth.rosterPasswordOnly,testLogin:!this.auth.rosterLogin && this.auth.testLoginEnabled});return}
   if(session.busy)return fault(res,409,'A change is in progress. Refresh to continue.')
   session.busy=true
   try{
     const current=await this.store.read()
     const g=current.state.governance??emptyGov()
     if(!accountActive(g,session.actor) || !canPerformAction(g,session.actor,"read")){this.auth.revoke(session,res);return fault(res,403,'Account inactive.')}
     if(req.method==="POST" && /\/(change|command|evidence|minutes)(?:$|\?)/.test(req.path) && actorRole(g,session.actor)==="Executive Viewer")return fault(res,403,'Read-only account.')
     await handler(session)
   }
   catch(error){
    if(error instanceof Denied)return fault(res,403,error.message)
    if(error instanceof Conflict){res.status(409).json({error:error.message,...this.view(await this.store.read(),session.actor)});return}
    if(error instanceof UserInputError)return fault(res,422,error.message)
    fault(res,500,'The request could not be completed.')
   }finally{session.busy=false}
 }
 @Post('logout')
 @HttpCode(200)
 async logout(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{this.auth.revoke(session,res);res.status(204).end()})
 }
 @Get('packs/:id/:format')
 async pack(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
     const g=(await this.store.read()).state.governance??emptyGov()
     const p=g.packs.find(pack=>pack.id===req.params.id),format=req.params.format
     if(!p || !canPerformAction(g,session.actor,"readPack",p))return fault(res,404,"Pack unavailable.")
     if(format!=="pdf" && format!=="xlsx")return fault(res,404,"Unknown format.")
     res.attachment("ZBC-"+p.period+"-v"+(p.version??1)+"."+format).send(Buffer.from(await renderPack(p,format)))
   })
 }
 @Get('audit.csv')
 async audit(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
     const scoped=project((await this.store.read()).state,session.actor)
     if(actorRole(scoped.governance??emptyGov(),session.actor)==="Executive Viewer")return fault(res,403,"Audit access is restricted.")
     const fields=z.object({action:z.string().max(80).optional(),officer:z.string().max(80).optional(),from:z.union([z.literal(""),z.iso.date()]).optional(),to:z.union([z.literal(""),z.iso.date()]).optional()}).safeParse(req.query)
     if(!fields.success)return fault(res,422,"Invalid audit filters.")
     res.attachment("ZBC-verification-audit.csv").send(auditCsv(filteredAudit(scoped,fields.data)))
   })
 }
 @Get('search')
 async search(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
     const term=z.string().trim().min(1).max(120).safeParse(req.query.q)
     if(!term.success)return fault(res,422,"Enter a search term of up to 120 characters.")
     res.json(await this.store.search(session.actor,term.data))
   })
 }
 @Get('state')
 async state(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{const latest=await this.store.read();const current=latest.state.reminderDay===portfolioToday()?latest:await tick(this.store);res.json({...this.view(current,session.actor),rosterLogin:this.auth.rosterLogin,rosterPasswordOnly:this.auth.rosterPasswordOnly,rosterActors:this.auth.rosterActors})})
 }
 @Post('switch')
 @HttpCode(200)
 async switch(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
    if(this.auth.rosterLogin)return fault(res,403,'This account is assigned to one workspace.')
    const body=switchBody.safeParse(req.body)
    if(!body.success||!Object.hasOwn(roster,body.data.actor))return fault(res,403,'Unknown presenter role.')
    const actor=body.data.actor
    const result=await this.store.change(null,actor,'switch',activeState)
    session.actor=actor
    res.json(this.view(result,actor))
   })
 }
 @Post('minutes-file')
 @HttpCode(200)
 async upload(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
     if(session.actor!=='secretary')return fault(res,403,'Only the Secretariat can upload minutes.')
     const meta=z.object({meeting:z.string().min(2).max(120),date:z.iso.date(),audience:z.string().max(80),name:z.string().min(1).max(180),revision:z.coerce.number().int().positive()}).safeParse(req.query)
     if(!meta.success||!Buffer.isBuffer(req.body))return fault(res,400,'Complete the meeting details and select a document.')
     const {name,revision,...details}=meta.data
     const ext=name.split('.').at(-1)?.toLowerCase()
     if(!ext||!['pdf','docx','doc'].includes(ext))return fault(res,422,'Choose a PDF or Word file.')
     let text:string
     try{text=await readMinutes(req.body,ext)}catch(error){return fault(res,422,error instanceof Error?error.message:'Could not read the file.')}
     const digest=createHash('sha256').update(req.body).digest('hex')
     const result=await this.store.change(revision,session.actor,'meetingMinutes',state=>{
       const prior=structuredClone(state)
       authorizeCommand(state,session.actor,{type:"meetingMinutes"})
       try{sendMinutes(state,session.actor,{type:'meetingMinutes',...details,text,document:''},{digest,name})}
       catch(error){throw new UserInputError(error instanceof Error?error.message:'Invalid minutes.')}
       logAuditEvent(prior,state,session.actor,{type:'meetingMinutes',id:details.meeting},digest)
       return state
     },'presenter',{digest,bytes:req.body})
     res.json(this.view(result,session.actor))
   })
 }
 @Get('minutes-file/:digest')
 async original(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
     if(actorRole((await this.store.read()).state.governance??emptyGov(),session.actor)==='Executive Viewer' || !readsMinutes(session.actor))return fault(res,403,'Meeting minutes are restricted.')
     const digest=String(req.params.digest)
     const file=(await this.store.read()).state.minutes?.find(m=>m.attachment?.digest===digest)?.attachment
     if(!file)return fault(res,404,'Document not found.')
     const bytes=await this.store.minutesFile(digest)
     if(!bytes)return fault(res,404,'Document not found.')
     res.attachment(file.name).send(Buffer.from(bytes))
   })
 }
 @Post('evidence')
 async evidence(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
     let form: FormData
     try {
       const request = new globalThis.Request('http://localhost/',{method:'POST',headers:{'Content-Type':req.get('content-type')!},body:new Uint8Array(req.body)})
       form = await request.formData()
     } catch {return fault(res,400,'Invalid file upload.')}
     const file=form.get('file')
     if(!file || typeof file==='string' || !file.size || file.size>8*1024*1024 || file.name.length>180 ||
       !/\.(pdf|docx|xlsx|jpg|jpeg|png)$/i.test(file.name) || /[\x00-\x1f/\\]/.test(file.name)) return fault(res,422,'Choose a PDF, DOCX, XLSX, JPEG or PNG up to 8 MB.')
     let envelope
     try {envelope=changeBody.parse(JSON.parse(String(form.get('envelope'))))} catch{return fault(res,400,'Invalid submission.')}
     const {actor,revision,command}=envelope
     const portfolioUpload=command.type==='portfolio' && ['issue','submit','deliver','measure','submitProgress'].includes(String(command.op))
     const decisionUpload=command.type==='governance' && command.op==='decisionEvidence'
     if(actor!==session.actor || !(decisionUpload || portfolioUpload || command.op==='submit' && ['board','departmentUpdate'].includes(String(command.type)))) return fault(res,403,'Unavailable submission.')
     const files=form.getAll('file').filter((v):v is File=>typeof v!=='string')
     const progress=portfolioUpload && command.op==='submitProgress'
     if(progress || decisionUpload ? !validProgressFiles(files) || (decisionUpload && files.length!==1) : files.length!==1)return fault(res,422,'Choose supported evidence files up to 8 MB total.')
     const documents=await Promise.all(files.map(async f=>{
       const bytes=Buffer.from(await f.arrayBuffer()),digest=createHash('sha256').update(bytes).digest('hex')
       return {bytes,digest,name:f.name,size:f.size}
     }))
     const attachments=documents.map(({digest,name,size})=>({digest,name,size}))
     const attachment=attachments[0]
     const result=await this.store.change(revision,actor,portfolioUpload?'portfolio':'submitEvidence',async prior=>{
       try {
         authorizeCommand(prior,actor,command)

         const round=prior.reporting?.requests.find(r=>r.id===command.id)?.attempts.length ?? 0
         const updated=command.type==='board'||portfolioUpload||decisionUpload ? apply(prior,actor,command,attachments) : await applyDepartmentUpdate(prior,actor,command)
         if(decisionUpload)return updated
         if(portfolioUpload){
           const data=updated.portfolio!
           const record=command.op==='issue'?data.issues.at(-1):command.op==='submit'?data.issues.find(i=>i.id===command.id):data.projects.find(p=>p.id===command.id)
           record!.history.at(-1)!.file=attachment
         } else if(command.type==='board'){
           const history=updated.matters.find(m=>m.id===command.id)!.actions.find(a=>a.id===command.action)!.history
           history[history.length-1].file=attachment
         } else {
           const item=updated.reporting!.requests.find(r=>r.id===command.id)!
           const task=item.assignments?.find(a=>a.round===round && a.assignee===actor)
           if(task?.reply)task.reply.file=attachment
           if(item.attempts.length>round && !task)item.attempts[item.attempts.length-1].file=attachment
         }
         if(command.type==="departmentUpdate" && updated.governance?.audit[0])updated.governance.audit[0].evidence_ref=attachment.digest
         return updated
       } catch(error){if(error instanceof Error && error.constructor===Error) throw new UserInputError(error.message);throw error}
     },'presenter',documents)
     res.json(this.view(result,actor))
   })
 }
 @Get('evidence/:digest')
 async downloadEvidence(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
     const digest=String(req.params.digest)
     const file=visibleEvidence(project((await this.store.read()).state,session.actor),digest)
     if(!file)return fault(res,404,'Evidence not available.')
     const bytes=await this.store.minutesFile(digest)
     if(!bytes)return fault(res,404,'Evidence not available.')
     res.attachment(file.name).type('application/octet-stream').send(Buffer.from(bytes))
   })
 }
 @Post('command')
 @HttpCode(200)
 async command(@Req() req:Request,@Res() res:Response){
  return this.withSession(req,res,async session=>{
   const parsed=changeBody.safeParse(req.body)
   if(!parsed.success)return fault(res,400,'Invalid command envelope.')
   const {actor,revision,command}=parsed.data
   if(actor!==session.actor)return fault(res,409,'Your role changed. Refresh to continue.')
   const action=command.type
   if(!isUserCommand(action))return fault(res,403,'Unavailable operation.')
   const commutative=action==='governance' && command.op==='queue';
   const readout=await this.store.change(commutative?null:revision,actor,action,async state=>{
     try{
       if(action!=="departmentUpdate")return apply(state,actor,command)
       return await applyDepartmentUpdate(state,actor,command)
     }
     catch(error){
       if(error instanceof Denied||error instanceof Conflict)throw error
       if(error instanceof Error&&error.constructor===Error)throw new UserInputError(error.message)
       throw error
     }
   })
   res.json(this.view(readout,actor))
  })
 }
}

export async function createService(env:NodeJS.ProcessEnv,now=Date.now){
 const auth=await PresenterAuth.init(env,now)
 const {store,db}=await openStore(env)
 @Module({controllers:[Commands],providers:[{provide:'store',useValue:store},{provide:'auth',useValue:auth}]})
 class DemoApi{}
 const app=await NestFactory.create(DemoApi,{logger:false,bodyParser:false,abortOnError:false})
 const server:express.Express=app.getHttpAdapter().getInstance()
 server.disable('x-powered-by')
 const hosts=new Set([new URL(auth.origin).host,'localhost:4100','127.0.0.1:4100','api:4100'])
 server.use((req:Request,res:Response,next:NextFunction)=>{
   res.set({'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'Referrer-Policy':'no-referrer'})
   if(!req.headers.host||!hosts.has(req.headers.host))return fault(res,403,'Unrecognised host.')
   if((req.method!=='GET'||req.headers.origin)&&req.headers.origin!==auth.origin)return fault(res,403,'Use the configured application origin.')
   if(req.method==='POST' && ['/api/evidence','/api/contracts/upload'].includes(req.path)){
     if(!auth.get(req))return fault(res,401,'Sign in to upload evidence.')
     if(!req.is('multipart/form-data'))return fault(res,415,'Choose an evidence file.')
     return next()
   }
   if(req.method==='POST' && req.path==='/api/minutes-file'){
     if(auth.get(req)?.actor!=='secretary')return fault(res,403,'Only the Secretariat can upload minutes.')
     if(!req.is('application/octet-stream'))return fault(res,415,'Send a document.')
     return next()
   }
   if(req.method==='POST'&&!req.is('application/json'))return fault(res,415,'Send a JSON body.')
   next()
 })
 server.use(['/api/evidence','/api/contracts/upload'],express.raw({type:'multipart/form-data',limit:'9mb',inflate:false}))
 server.use('/api/minutes-file',express.raw({type:'application/octet-stream',limit:'8mb',inflate:false}))
 server.use(express.json({limit:'96kb',inflate:false,strict:true}))
 server.use((err:{status?:number},_req:Request,res:Response,_next:NextFunction)=>fault(res,err.status===413?413:400,'Invalid or oversized request.'))
 const contractDB=localContracts(env.ZBC_CONTRACT_DB??(env.DEMO_DB_DIR==='memory://' ? ':memory:' : (env.DEMO_DB_DIR??'.demo/db')+'-contracts.sqlite'))
 server.all(['/api/contracts','/api/contracts/snapshot/:id','/api/contracts/search','/api/contracts/reminders','/api/contracts/accounts','/api/contracts/upload','/api/contracts/file/:id'],async(req,res)=>{
   if(!['POST','GET'].includes(req.method))return fault(res,405,'Unknown operation.')
   const session=auth.get(req)
   if(!session)return fault(res,401,'Sign in to continue.')
   try{
     const {state}=await store.read(),g=state.governance??emptyGov(),staff=g.staff.find(p=>p.id===session.actor)
     if(staff?.active===false){auth.revoke(session,res);return fault(res,401,'Account deactivated.')}
     const url=new URL(req.originalUrl,auth.origin)
     const submission=req.path==='/api/contracts/upload'?await readContractSubmission(new globalThis.Request(url,{method:'POST',headers:{'content-type':req.get('content-type')!},body:new Uint8Array(req.body)})):{body:req.method==='POST'?req.body:null,file:null}
     const output=await contractRequest(contractDB,{...roster[session.actor],dept:staff?.dept??roster[session.actor].dept,active:true,loginActors:auth.rosterActors,holidays:state.work.holidays,role:actorRole(g,session.actor),can:r=>allowed(g,session.actor,r)},url,submission.body,submission.file)
     if(output instanceof globalThis.Response){output.headers.forEach((v,k)=>res.set(k,v));res.send(Buffer.from(await output.arrayBuffer()))}
     else res.json(output)
   }catch(e){const err=e as Error & {status?:number};fault(res,err.status??500,err.status?err.message:'Contract service unavailable.')}
 })
 await app.init()
 let busy=false,lastReminderDay=""
 const timer=setInterval(async()=>{
   if(busy)return
   busy=true
   try{
     const {state}=await tick(store),day=harareDay()
     if(day!==lastReminderDay){
       await dailyReminders(contractDB,roster,state.governance??emptyGov(),state.work.holidays)
       lastReminderDay=day
     }
   }catch{console.error('The local dispatch tick failed. Will retry on the next interval.')}finally{busy=false}
 },env.DEMO_DATABASE_URL?3600000:30000)
 timer?.unref()
 return {app,store,db,close:async()=>{clearInterval(timer);contractDB.close();await app.close();await db.close()}}
}
