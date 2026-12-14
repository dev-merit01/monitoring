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
const loginBody=z.union([z.strictObject({password,otp:z.string().regex(/^\d{6}$/)}),z.strictObject({password,username:z.string().trim().min(1).max(64)})])
const switchBody=z.strictObject({actor:actorSchema})
const changeBody=z.strictObject({actor:actorSchema,revision:z.number().int().min(1),command:z.record(z.string(),z.unknown())})
class UserInputError extends Error{}
function fault(res:Response,code:number,error:string){res.status(code).json({error})}
function view(readout:Readout<State>,actor:string):View{
 return {revision:readout.revision,actor,state:project(readout.state,actor)}
}

@Controller('api')
class Commands{
 constructor(@Inject('store') private store:Store<State>,@Inject('auth') private auth:PresenterAuth){}
 @Get('health')
 async health(@Res() res:Response){
   try{await this.store.read();res.json({status:'ok'})}catch{fault(res,503,'Not ready.')}
 }
 @Post('login')
 @HttpCode(200)
 async login(@Req() req:Request,@Res() res:Response){
   const body=loginBody.safeParse(req.body)
   if(!body.success)return fault(res,400,'Enter your sign-in details.')
   const session=await this.auth.login(body.data.password,'otp' in body.data ? body.data.otp : undefined,res,'username' in body.data ? body.data.username : undefined)
   if(session==='busy')return fault(res,429,'Wait a moment before signing in again.')
   if(session==='invalid')return fault(res,401,'Check your sign-in details and try again.')
   const previous=this.auth.get(req)
   if(previous)this.auth.forget(previous)
   res.json(view(await this.store.read(),session.actor))
 }
 private async withSession(req:Request,res:Response,handler:(s:Session)=>Promise<void>){
   const session=this.auth.get(req)
   if(!session){res.status(401).json({error:'Sign in to continue.',testLogin:this.auth.testLoginEnabled});return}
   if(session.busy)return fault(res,409,'A change is in progress. Refresh to continue.')
   session.busy=true
   try{await handler(session)}
   catch(error){
    if(error instanceof Denied)return fault(res,403,error.message)
    if(error instanceof Conflict)return fault(res,409,error.message)
    if(error instanceof UserInputError)return fault(res,422,error.message)
    fault(res,500,'The request could not be completed.')
   }finally{session.busy=false}
 }
 @Post('logout')
 @HttpCode(200)
 async logout(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{this.auth.revoke(session,res);res.status(204).end()})
 }
 @Get('state')
 async state(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{res.json(view(await this.store.read(),session.actor))})
 }
 @Post('switch')
 @HttpCode(200)
 async switch(@Req() req:Request,@Res() res:Response){
   return this.withSession(req,res,async session=>{
    const body=switchBody.safeParse(req.body)
    if(!body.success||!Object.hasOwn(roster,body.data.actor))return fault(res,403,'Unknown presenter role.')
    const actor=body.data.actor
    const result=await this.store.change(null,actor,'switch',activeState)
    session.actor=actor
    res.json(view(result,actor))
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
   const readout=await this.store.change(revision,actor,action,async state=>{
     try{return action === 'departmentUpdate' ? await applyDepartmentUpdate(state,actor,command) : apply(state,actor,command)}
     catch(error){
       if(error instanceof Denied||error instanceof Conflict)throw error
       if(error instanceof Error&&error.constructor===Error)throw new UserInputError(error.message)
       throw error
     }
   })
   res.json(view(readout,actor))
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
   if(req.method==='POST'&&!req.is('application/json'))return fault(res,415,'Send a JSON body.')
   next()
 })
 server.use(express.json({limit:'96kb',inflate:false,strict:true}))
 server.use((err:{status?:number},_req:Request,res:Response,_next:NextFunction)=>fault(res,err.status===413?413:400,'Invalid or oversized request.'))
 await app.init()
 let busy=false
 const timer=env.DEMO_DATABASE_URL?undefined:setInterval(async()=>{
   if(busy)return
   busy=true
   try{await tick(store)}catch{console.error('The local dispatch tick failed. Will retry on the next interval.')}finally{busy=false}
 },30000)
 timer?.unref()
 return {app,store,db,close:async()=>{clearInterval(timer);await app.close();await db.close()}}
}
