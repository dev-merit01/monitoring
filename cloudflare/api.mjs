import {dailyReminders} from '../modules/contracts/calendar.mjs'
import {readContractSubmission} from '../modules/contracts/evidence.mjs'
import {contractRequest} from '../modules/contracts/commands.mjs'
import {ContractError} from '../modules/contracts/service.mjs'
import {workEmail,accountEmail} from '../packages/shared/work-email'
import {documents} from '../packages/shared/search'
import {auditCsv,filteredAudit} from '../packages/shared/audit-report'
import {renderPack} from '../packages/shared/pack-export'
import {accountActive,actorRole,canPerformAction,allowed,emptyGov} from '../packages/shared/governance'
// Entry point for the roster-authenticated JSON API. Deploy behind the same origin as the UI.
import { upload, UploadError } from './uploads.mjs'
import { TOTP } from 'otpauth'
import { WorkspaceStore } from './store.mjs'
import { apply, project, isUserCommand, roster, Denied } from '../packages/shared/index.ts'
import { visibleEvidence } from '../packages/shared/evidence'
import { readsMinutes } from '../modules/matters/minutes'

const tenant = 'demo-broadcasting'
const bytes = new TextEncoder()
const hex = data => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2,'0')).join('')
const fromHex = value => Uint8Array.from(value.match(/../g), pair => parseInt(pair,16))
const hash = async value => hex(await crypto.subtle.digest('SHA-256', bytes.encode(value)))
const headers = { 'cache-control':'no-store, private', 'x-content-type-options':'nosniff', 'content-security-policy':"default-src 'none'; frame-ancestors 'none'" }
const json = (value, status = 200, extra = {}) => Response.json(value, { status, headers:{ ...headers, ...extra } })
const error = (message, status) => json({error:message},status)
const cookie = 'meridian_session'
const attributes = '; Path=/api; Secure; HttpOnly; SameSite=Strict'

async function rosterActors(db) {
  return (await db.prepare('SELECT actor FROM roster_account').all()).results.map(row=>row.actor)
}
async function staffView(db,workspace,actor) {
  const state=project(workspace.state,actor), accounts=await rosterActors(db)
  if(state.governance)state.governance.login_accounts=accounts
  return {actor,revision:workspace.revision,state,rosterLogin:true,rosterPasswordOnly:true,rosterActors:accounts}
}
async function login(request, db, store) {
  const {username:input,password,otp}=await request.json()
  const email=typeof input==='string' && workEmail(input)
  if (!email || typeof password !== 'string' || password.length===0 || password.length>256) return error('Check your sign-in details.',401)
  const state=await store.read(), staff=new Map((state.state.governance?.staff??[]).map(p=>[p.id,p]))
  const matching=(await rosterActors(db)).filter(id=>accountEmail(id,staff.get(id))===email)
  if(matching.length!==1)return error('Check your sign-in details.',401)
  const username=matching[0]
  const now = Date.now()
  // Reserve attempts atomically, including simultaneous requests on different isolates.
  const account = await db.prepare('UPDATE roster_account SET attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END, window_start=CASE WHEN window_start<=? THEN ? ELSE window_start END WHERE actor=? AND (attempts<5 OR window_start<=?) RETURNING *')
    .bind(now-60000,now-60000,now,username,now-60000).first()
  if (!account) return error('Sign-in unavailable. Wait a minute and try again.',429)
  const salt = fromHex(account.salt)
  const material = await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveBits'])
  const derived = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:100000},material,256)
  const expected = fromHex(account.verifier)
  let diff = 0
  const actual = new Uint8Array(derived)
  for (let i=0; i<actual.length; i++) diff |= actual[i] ^ expected[i]
  if (diff !== 0) return error('Check your sign-in details.',401)
  let counter = null
  if (account.otp_secret !== 'password-only') {
    if (otp === undefined) return json({error:'Enter your six-digit authenticator code.',rosterLogin:true,rosterPasswordOnly:false},401)
    if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) return error('Check your sign-in details.',401)
    const delta = new TOTP({secret:account.otp_secret}).validate({token:otp,timestamp:now,window:1})
    if (delta === null) return error('Check your sign-in details.',401)
    counter = Math.floor(now/30000) + delta
  }
  const token = hex(crypto.getRandomValues(new Uint8Array(32)))
  if(state.state.governance?.staff.find(p=>p.id===username)?.active===false)return error("Account deactivated.",401)
  const prior = request.headers.get('Cookie')?.match(/(?:^|;\s*)meridian_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  const statements=[
    db.prepare('DELETE FROM session WHERE expires<=?').bind(now),
    db.prepare('INSERT INTO session(key,actor,expires) SELECT ?,actor,? FROM roster_account WHERE actor=? AND verifier=? AND otp_secret=? AND (? IS NULL OR last_counter<?)').bind(await hash(token),now+3600000,username,account.verifier,account.otp_secret,counter,counter),
    db.prepare('UPDATE roster_account SET last_counter=COALESCE(?,last_counter),attempts=0 WHERE actor=? AND verifier=? AND otp_secret=? AND (? IS NULL OR last_counter<?)').bind(counter,username,account.verifier,account.otp_secret,counter,counter)
  ]
  if(prior) statements.push(db.prepare('DELETE FROM session WHERE key=? AND EXISTS(SELECT 1 FROM session WHERE key=?)').bind(await hash(prior),await hash(token)))
  const result=await db.batch(statements)
  if (result[1].meta.changes!==1) return error('Check your sign-in details.',401)
  return json(await staffView(db,state,username),200,
    {'set-cookie':cookie+'='+token+attributes+'; Max-Age=3600'})
}

async function route(request, env) {
  const url=new URL(request.url)
  const path=url.pathname
  const db=env.DB
  const store=new WorkspaceStore(db,tenant)
  if(request.method==='POST' && request.headers.get('Origin')!==url.origin) return error('Use the application origin.',403)
  if(path==='/api/health' && request.method==='GET'){
    await store.read()
    return json({status:'ok'})
  }
  if(request.method==='POST' && ['/api/login','/api/command','/api/switch','/api/logout','/api/contracts'].includes(path)){
    if(!request.headers.get('Content-Type')?.startsWith('application/json'))return error('Send a JSON body.',415)
    const reader=request.body?.getReader()
    const chunks=[]
    let size=0
    if(reader) for(;;){
      const {value,done}=await reader.read()
      if(done)break
      size+=value.length
      if(size>98304){await reader.cancel();return error('Request too large.',413)}
      chunks.push(value)
    }
    request=new Request(request.url,{method:'POST',headers:request.headers,body:new Blob(chunks)})
  }
  if(path==='/api/login' && request.method==='POST') return login(request,db,store)
  const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)meridian_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  const key=token && await hash(token)
  const session=key && await db.prepare('SELECT actor FROM session WHERE key=? AND expires>?').bind(key,Date.now()).first()
  if(!session)return json({error:'Sign in to continue.',rosterLogin:true,rosterPasswordOnly:true,testLogin:false},401)
  const actor=session.actor
  if(!Object.hasOwn(roster,actor))return error('Unknown account.',403)
  const workspace=await store.read()
  const governance=workspace.state.governance??emptyGov()
  const staff=governance.staff.find(p=>p.id===actor)
  if(!accountActive(governance,actor) || !canPerformAction(governance,actor,"read")){
    await db.prepare('DELETE FROM session WHERE key=?').bind(key).run()
    return error('Account deactivated.',401)
  }
  const viewer=actorRole(governance,actor)==='Executive Viewer'
  if(viewer && request.method==='POST' && path!=='/api/logout')return error('Read-only account.',403)
  if(path==='/api/search' && request.method==='GET'){
    const q=url.searchParams.get('q')?.trim().toLowerCase()
    if(!q || q.length>120)return error('Enter a search term of up to 120 characters.',422)
    const hits=documents(project(workspace.state,actor),!viewer).filter(h=>[h.code,h.title].some(v=>v.toLowerCase().includes(q)))
    return json(hits.sort((a,b)=>Number(b.code.toLowerCase()===q)-Number(a.code.toLowerCase()===q)).slice(0,40))
  }
  if(path==='/api/audit.csv' && request.method==='GET'){
    if(viewer)return error('Audit access is restricted.',403)
    return new Response(auditCsv(filteredAudit(project(workspace.state,actor),Object.fromEntries(url.searchParams))),{headers:{...headers,'content-type':'text/csv','content-disposition':'attachment; filename="ZBC-verification-audit.csv"'}})
  }
  const packMatch=path.match(/^\/api\/packs\/([^/]+)\/(pdf|xlsx)$/)
  if(packMatch && request.method==='GET'){
    const pack=governance.packs.find(p=>p.id===packMatch[1])
    if(!pack || !canPerformAction(governance,actor,'readPack',pack))return error('Pack unavailable.',404)
    return new Response(await renderPack(pack,packMatch[2]),{headers:{...headers,'content-type':packMatch[2]==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}})
  }
  if(path==='/api/contracts'||path==='/api/contracts/search'||path==='/api/contracts/reminders'||path==='/api/contracts/accounts'||path==='/api/contracts/upload'||path.startsWith('/api/contracts/file/')||path.startsWith('/api/contracts/snapshot/')){
    if(!['POST','GET'].includes(request.method))return error('Unknown operation.',405)
    const user={...roster[actor],dept:staff?.dept??roster[actor].dept,role:actorRole(governance,actor),active:true,holidays:workspace.state.work.holidays,can:right=>allowed(governance,actor,right)}
    const submission=path==='/api/contracts/upload' ? await readContractSubmission(request) : {body:request.method==='POST'?await request.json():null}
    const response=await contractRequest(db,user,url,submission.body,submission.file)
    return response instanceof Response?response:json(response)
  }
  if(request.method==='POST' && ['/api/minutes-file','/api/evidence'].includes(path))
    return json(await upload(request,store,actor,path==='/api/minutes-file'))
  if(path==='/api/logout' && request.method==='POST'){
    await db.prepare('DELETE FROM session WHERE key=?').bind(key).run()
    return new Response(null,{status:204,headers:{...headers,'set-cookie':cookie+'='+attributes+'; Max-Age=0'}})
  }
  if(path==='/api/switch')return error('This account is assigned to one workspace.',403)
  if(path==='/api/state' && request.method==='GET'){
    return json(await staffView(db,workspace,actor))
  }
  if(path==='/api/command' && request.method==='POST'){
    const body=await request.json()
    if(actor!==body.actor || !isUserCommand(body.command?.type))return error('Unavailable operation.',403)
    if(!Number.isSafeInteger(body.revision)||body.revision<1)return error('Invalid revision.',400)
    const {revision,state}=await store.change(body.revision,actor,body.command.type,prior=>apply(prior,actor,body.command))
    return json(await staffView(db,{revision,state},actor))
  }
  const match=path.match(/^\/api\/(evidence|minutes-file)\/([a-f0-9]{64})$/)
  if(match && request.method==='GET'){
    if(viewer)return error('File unavailable.',403)
    const [,kind,digest]=match
    const {state}=await store.read()
    const file=kind==='evidence'?visibleEvidence(project(state,actor),digest):
      readsMinutes(actor) && state.minutes?.find(m=>m.attachment?.digest===digest)?.attachment
    if(!file)return error('File unavailable.',404)
    const data=await store.document(digest)
    if(!data)return error('File unavailable.',404)
    return new Response(data,{headers:{...headers,'content-type':'application/octet-stream','content-disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name)}})
  }
  return error('Unknown endpoint.',404)
}
export default {
  async scheduled(event,env){
    const {state}=await new WorkspaceStore(env.DB,tenant).read()
    await dailyReminders(env.DB,roster,state.governance??emptyGov(),state.work.holidays,new Date(event.scheduledTime))
  },
  async fetch(request,env){
    try{return await route(request,env)}
    catch(e){
      if(e instanceof ContractError)return error(e.message,e.status)
      if(e instanceof UploadError)return error(e.message,e.status)
      if(e instanceof SyntaxError)return error('Invalid request.',400)
      if(e instanceof Denied)return error('Unavailable operation.',403)
      if(e.message==='Workspace revision conflict.')return error('Refresh and try again.',409)
      return error('The request could not be completed.',500)
    }
  }
}
