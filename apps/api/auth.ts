import {argon2,createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {TOTP} from 'otpauth'
import type {Request,Response} from 'express'
import {initialActor,roster} from '../../packages/shared/index.ts'
import {namedStaffIds} from '../../packages/shared/identity'
import {accountEmail,workEmail} from '../../packages/shared/work-email'
import type {Governance} from '../../packages/shared/governance'
import {checkDemo} from './dispatch.ts'

function derive(password:string,salt:Buffer){
 return new Promise<Buffer>((resolve,reject)=>{
  argon2('argon2id',{message:password,nonce:salt,memory:32768,passes:3,parallelism:1,tagLength:32},(error,key)=>error?reject(error):resolve(key))
 })
}
export interface Session {key:string;actor:string;expires:number;busy:boolean}
const ttl=60*60*1000
const tokenKey=(token:string)=>createHash('sha256').update(token).digest('hex')
export class PresenterAuth {
 private sessions=new Map<string,Session>()
 private tester?: {username:string;hash:Buffer}
 get testLoginEnabled(){return !!this.tester}
 private accounts=new Map<string,{hash:Buffer;otp:TOTP;counter:number}>()
 get rosterActors(){return [...this.accounts.keys()]}
 get rosterLogin(){return this.accounts.size>0}
 private requireRosterTotp=true
 get rosterPasswordOnly(){return this.rosterLogin && !this.requireRosterTotp}
 private failures=0
 private retryAfter=0
 private lastCounter=-1
 private busy=false
 private constructor(private hash:Buffer,private salt:Buffer,private otp:TOTP, readonly origin:string,private now:()=>number){}
 static async init(env:NodeJS.ProcessEnv,now=Date.now){
  checkDemo(env)
  const pass=env.DEMO_PASSWORD,secret=env.DEMO_TOTP_SECRET
  if(!pass||pass.length<12||pass.length>256||!secret||!/^[A-Z2-7]{32,128}$/.test(secret))throw new Error('Configure a local presenter password and TOTP before starting.')
  const url=new URL(env.API_ORIGIN||'http://localhost:3000')
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw new Error('Use a loopback or HTTPS browser origin.')
  const salt=randomBytes(24)
  const auth=new PresenterAuth(await derive(pass,salt),salt,new TOTP({secret}),url.origin,now)
  auth.requireRosterTotp = env.DEMO_REQUIRE_ROSTER_TOTP !== 'false'
  if(env.DEMO_TEST_USERNAME || env.DEMO_TEST_PASSWORD){
    const username=env.DEMO_TEST_USERNAME, password=env.DEMO_TEST_PASSWORD
    if(!username || !password || password.length<8 || password.length>256)throw new Error('Invalid test account configuration.')
    auth.tester={username,hash:await derive(password,salt)}
  }
  if(env.DEMO_ROSTER_ACCOUNTS !== undefined){
    const entries=JSON.parse(env.DEMO_ROSTER_ACCOUNTS)
    if(!Array.isArray(entries)||!entries.length) throw Error('Missing demo accounts.')
    const temporaryPassword = env.DEMO_NAMED_STAFF_PASSWORD
    if (temporaryPassword !== undefined) {
      if (temporaryPassword.length < 8 || temporaryPassword.length > 256) throw Error('Invalid staff password configuration.')
      if (!auth.requireRosterTotp) {
        for (const actor of namedStaffIds) {
          if (!entries.some((entry: {actor:string}) => entry.actor === actor)) {
            entries.push({actor, password:randomBytes(32).toString('hex'), secret:new TOTP().secret.base32})
          }
        }
      }
    }
    for(const {actor,password,secret} of entries){
      if(!Object.hasOwn(roster,actor)||auth.accounts.has(actor)||typeof password!=='string'||password.length<12||password.length>256||typeof secret!=='string'||!/^[A-Z2-7]{32,128}$/.test(secret)) throw Error('Invalid demo account.')
      const effectivePassword = temporaryPassword && namedStaffIds.includes(actor) ? temporaryPassword : actor === 'manager' ? env.DEMO_MANAGER_PASSWORD ?? password : password
      if(effectivePassword.length<8 || effectivePassword.length>256) throw Error('Invalid demo manager password.')
      auth.accounts.set(actor,{hash:await derive(effectivePassword,salt),otp:new TOTP({secret}),counter:-1})
    }
  }
  return auth
 }
 private get options(){
   return {httpOnly:true,sameSite:'strict' as const,secure:this.origin.startsWith('https:'),path:'/api'}
 }
 async login(password:string,code:string|undefined,res:Response,username?:string,staff:Governance["staff"]=[]) {
   if(this.busy||this.now()<this.retryAfter)return 'busy'
   this.busy=true
   try{
     const result=await derive(password,this.salt)
     const timestamp=this.now()
     const email = username && workEmail(username)
     const directory = new Map(staff.map(person => [person.id, person]))
     const matchingActors = email ? this.rosterActors.filter(id => accountEmail(id,directory.get(id)) === email) : []
     const actor = matchingActors.length === 1 ? matchingActors[0] : undefined
     const account = actor ? this.accounts.get(actor) : undefined
     const match=code && !this.rosterPasswordOnly ? (account?.otp ?? this.otp).validate({timestamp,token:code,window:1}) : null
     const counter=Math.floor(timestamp/30000)+(match??0)
     const valid = this.rosterLogin ? !!account && timingSafeEqual(result,account.hash) && (this.rosterPasswordOnly || (match!==null && counter>account.counter)) : username !== undefined
       ? !!this.tester && timingSafeEqual(result,this.tester.hash) && !!email && email===workEmail(this.tester.username)
       : timingSafeEqual(result,this.hash) && match!==null && counter>this.lastCounter
     if(!valid){
       this.failures++
       if(this.failures>=3)this.retryAfter=timestamp+Math.min(60000,1000*2**(this.failures-3))
       return 'invalid'
     }
     if(account && this.requireRosterTotp)account.counter=counter
     else if(username===undefined)this.lastCounter=counter
     this.failures=0
     this.retryAfter=0
     for(const [id,s] of this.sessions)if(s.expires<=timestamp)this.sessions.delete(id)
     const token=randomBytes(32).toString('hex')
     const key=tokenKey(token)
     const session:Session={key,actor:actor ?? initialActor,expires:timestamp+ttl,busy:false}
     this.sessions.set(key,session)
     res.cookie('meridian_session',token,{...this.options,maxAge:ttl})
     return session
   }finally{this.busy=false}
 }
 get(req:Request){
    const token=req.headers.cookie?.match(/(?:^|;\s*)meridian_session=([a-f0-9]{64})(?:;|$)/)?.[1]
    if(!token)return
    const key=tokenKey(token),s=this.sessions.get(key)
    if(s&&s.expires>this.now())return s
    this.sessions.delete(key)
 }
 forget(session:Session){this.sessions.delete(session.key)}
 revoke(session:Session,res:Response){
   this.sessions.delete(session.key)
   res.clearCookie('meridian_session',this.options)
 }
}
