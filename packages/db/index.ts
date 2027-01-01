import {documents,hitKey,type Hit} from "../shared/search";
import {project,type State} from "../shared/index";
import {actorRole,emptyGov} from "../shared/governance";
import { createHash, randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile, rename, rm } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import {join} from "node:path";
import { Conflict } from "../shared/index.ts";

import type { Portfolio } from '../../modules/portfolio/workflow'
export const TENANT = 'demo-broadcasting';
export type Query = <T>(sql:string, args?:unknown[])=>Promise<T[]>;
type Transaction = <T>(fn:(query:Query)=>Promise<T>)=>Promise<T>
export interface Engine { transaction:Transaction; close:()=>Promise<void> }
export interface DBConfig {url?:string; dir?:string; backupDir?:string}
export async function connect({url,dir='.demo/db',backupDir}:DBConfig):Promise<Engine> {
 if(url){
   const pool = new pg.Pool({connectionString:url,max:5,connectionTimeoutMillis:5000})
   return { transaction: async fn=>{
     const client=await pool.connect();
     try {
       await client.query('BEGIN')
       const result=await fn(async (sql,args)=>(await client.query(sql,args)).rows);
       await client.query('COMMIT')
       return result
     } catch(error){
       await client.query('ROLLBACK')
       throw error
     } finally {client.release()}
   },close:()=>pool.end()}
 }
 if(dir!=='memory://') await mkdir(dir,{recursive:true,mode:0o700})
 const local=await PGlite.create(dir)
 if(process.env.ZBC_PRIVATE_EXPORT === '1' && dir !== 'memory://'){
   try {
     const { snapshot } = await import('../../cloudflare/source-snapshot.mjs')
     await snapshot(local)
   } catch(error) { await local.close(); throw error }
 }
 if(backupDir){
   try{
     const {rows}=await local.query<{needed:boolean}>("SELECT to_regclass('meridian.head') IS NOT NULL AND to_regclass('meridian.project') IS NULL AS needed")
     if(rows[0].needed){
       await mkdir(backupDir,{recursive:true,mode:0o700})
       const path=join(backupDir,'before-work-management.tar.gz')
       const pending=path+'.'+randomUUID()
       try{
         const archive=await local.dumpDataDir('gzip')
         await writeFile(pending,Buffer.from(await archive.arrayBuffer()),{mode:0o600,flag:'wx',flush:true})
         await rename(pending,path)
         console.log('Saved pre-migration Work Management database backup.')
       }finally{await rm(pending,{force:true})}
     }
   }catch(error){await local.close();throw error}
 }
 return {transaction:fn=>local.transaction(tx=>fn(async <T>(sql:string,args?:unknown[])=>{
    // Only the static migration contains more than one statement.
    if(sql.startsWith('-- Run once')){await tx.exec(sql);return []}
    return (await tx.query<T>(sql,args)).rows
 })), close:()=>local.close()}
}

export async function migrate(engine:Engine){
 const sql=await readFile(new URL('./prisma/migrations/0001_demo/migration.sql',import.meta.url),'utf8')
 await engine.transaction(async q=>{
    await q('SELECT pg_advisory_xact_lock(53090811)')
    const [existing]=await q<{found:boolean}>("SELECT to_regclass('meridian.head') IS NOT NULL AS found")
    if(!existing.found)await q(sql)
    const [files]=await q<{found:boolean}>("SELECT to_regclass('meridian.minutes_file') IS NOT NULL AS found")
    const [portfolio]=await q<{found:boolean}>("SELECT to_regclass('meridian.project') IS NOT NULL AS found")
    if(!portfolio.found)await q(await readFile(new URL('./prisma/migrations/0003_portfolio/migration.sql',import.meta.url),'utf8'))
    const [search]=await q<{found:boolean}>("SELECT to_regclass('meridian.search_document') IS NOT NULL AS found")
    if(!search.found)await q(await readFile(new URL('./prisma/migrations/0004_search/migration.sql',import.meta.url),'utf8'))
    if(!files.found)await q(await readFile(new URL('./prisma/migrations/0002_minutes/migration.sql',import.meta.url),'utf8'))
 })
}

export async function restrict(q:Query,tenant?:string){
 await q('SET LOCAL ROLE meridian_demo_app')
 if(tenant)await q("SELECT set_config('meridian.tenant',$1,true)",[tenant])
}
type Audit={at:string;request:string;presenter:string;actor:string;action:string}
type RecordVersion<S>={revision:number;tenant:string;previous:string;digest:string;event:Audit;data:S}
type Head={revision:number;digest:string}
export type Readout<S>={revision:number;state:S}
const genesis='0'.repeat(64)
function canonical(value:unknown):string {
 return JSON.stringify(value,(_k,v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a===b?0:1)):v)
}
function hash({tenant,revision,previous,event,data}:Omit<RecordVersion<unknown>,'digest'>){
 return createHash('sha256').update(canonical([tenant,revision,previous,event,data])).digest('hex')
}
function check(v:RecordVersion<unknown>|undefined,head:Head){
 if(!v||v.revision!==head.revision||v.digest!==head.digest||hash(v)!==head.digest)
    throw new Error('Inconsistent audit anchor.')
}
export class Store<S>{
 constructor(private db:Engine,private tenant:string=TENANT){}
 private tx<T>(fn:(q:Query)=>Promise<T>){
   return this.db.transaction(async q=>{ await restrict(q,this.tenant); return fn(q) })
 }
 private async syncSearch(q:Query,state:S,prior?:S){
   const now=state as State;
   if(!Array.isArray(now.matters)||!now.work)return;
   const old=new Map((prior?documents(prior as unknown as State):[]).map(h=>[hitKey(h),h]));
   const updates:Hit[]=[];
   for(const hit of documents(now)){
     const key=hitKey(hit);
     if(JSON.stringify(old.get(key))!==JSON.stringify(hit))updates.push(hit);
     old.delete(key);
   }
   if(old.size)await q("DELETE FROM meridian.search_document WHERE tenant=$1 AND key=ANY($2::text[])",[this.tenant,[...old.keys()]]);
   if(updates.length)await q("INSERT INTO meridian.search_document(tenant,key,code,title,hit) SELECT $1,(h->>'page')||'/'||(h->>'record'),h->>'code',h->>'title',h FROM jsonb_array_elements($2::jsonb) h ON CONFLICT(tenant,key) DO UPDATE SET title=excluded.title,code=excluded.code,hit=excluded.hit",[this.tenant,JSON.stringify(updates)]);
 }
 async initializeSearch(){
   await this.tx(async q=>{
     const [row]=await q<{data:S}>("SELECT v.data FROM meridian.head h JOIN meridian.version v USING(tenant,revision) WHERE h.tenant=$1 FOR UPDATE OF h",[this.tenant]);
     const [doc]=await q("SELECT 1 FROM meridian.search_document WHERE tenant=$1 LIMIT 1",[this.tenant]);
     if(row&&!doc)await this.syncSearch(q,row.data);
   });
 }
 async search(actor:string,term:string){
   return this.tx(async q=>{
     const [row]=await q<{data:State}>("SELECT v.data FROM meridian.head h JOIN meridian.version v USING(tenant,revision) WHERE h.tenant=$1 FOR SHARE OF h",[this.tenant]);
     const scoped=project(row.data,actor);
     const keys=documents(scoped,actorRole(row.data.governance??emptyGov(),actor)!=="Executive Viewer").map(hitKey);
     const tokens=term.toLowerCase().match(/[\p{L}\p{N}]+/gu);
     if(!tokens?.length)return [];
     const hits=await q<{hit:Hit}>("SELECT hit FROM meridian.search_document WHERE tenant=$1 AND key=ANY($2::text[]) AND (lower(code)=lower($3) OR to_tsvector('simple',title) @@ to_tsquery('simple',$4)) ORDER BY (lower(code)=lower($3)) DESC,title,key LIMIT 40",[this.tenant,keys,term,tokens.map(t=>t+':*').join(' & ')]);
     return hits.map(r=>r.hit);
   });
 }
 private async append(q:Query,head:Head,state:S,log:Pick<Audit,'actor'|'action'|'presenter'>){
   const audit=(state as State).governance?.audit[0];
   const event:Audit={...log,request:randomUUID(),at:new Date().toISOString()}
   if(log.presenter==='presenter' && audit?.transaction_id && audit.by===log.actor && !['switch','seed'].includes(log.action))event.request=audit.transaction_id
   const revision=head.revision+1, previous=head.digest, tenant=this.tenant
   const digest=hash({tenant,revision,previous,event,data:state})
   await q('INSERT INTO meridian.version (tenant,revision,previous,digest,event,data) VALUES ($1,$2,$3,$4,$5,$6)',[tenant,revision,previous,digest,JSON.stringify(event),JSON.stringify(state)])
   await q('UPDATE meridian.head SET revision=$1, digest=$2 WHERE tenant=$3',[revision,digest,tenant])
   return {revision,state}
 }
 async seed(initial:()=>S){
   return this.tx(async q=>{
     const [created]=await q<Head>('INSERT INTO meridian.head VALUES($1,0,$2) ON CONFLICT DO NOTHING RETURNING revision,digest',[this.tenant,genesis])
     if(created)await this.append(q,created,initial(),{actor:'system',presenter:'cli',action:'seed'})
     return !!created
   })
 }
 async read():Promise<Readout<S>>{
   return this.tx(async q=>{
     const [v]=await q<RecordVersion<S>>('SELECT v.* FROM meridian.version v JOIN meridian.head h USING (tenant,revision,digest) WHERE tenant=$1',[this.tenant])
     if(!v)throw new Error('No consistent tenant head.')
     check(v,v)
     return {revision:v.revision,state:v.data}
   })
 }
 async change(expected:number|null, actor:string, action:string, transform:(state:S)=>S | Promise<S>,presenter='presenter',file?:{digest:string;bytes:Buffer}|{digest:string;bytes:Buffer}[]){
   return this.tx(async q=>{
     const [head]=await q<Head>('SELECT revision,digest FROM meridian.head WHERE tenant=$1 FOR UPDATE',[this.tenant])
     if(!head)throw new Error('No tenant head.')
     if(expected!==null&&expected!==head.revision)throw new Conflict('A newer revision exists. Refresh and try again.')
     const [v]=await q<RecordVersion<S>>('SELECT * FROM meridian.version WHERE tenant=$1 AND revision=$2',[this.tenant,head.revision])
     check(v,head)
     const state=await transform(structuredClone(v.data))
     if(action!=='switch'&&canonical(v.data)===canonical(state))return {revision:head.revision,state:v.data}
     if(action==='portfolio'){
       const next=(state as {portfolio:Portfolio}).portfolio
       const prior=(v.data as {portfolio?:Portfolio}).portfolio
       for(const project of next.projects){
         if(canonical(prior?.projects.find(p=>p.id===project.id))!==canonical(project))
           await q('INSERT INTO meridian.project(tenant,id,record) VALUES ($1,$2,$3) ON CONFLICT(tenant,id) DO UPDATE SET record=excluded.record',[this.tenant,project.id,JSON.stringify(project)])
       }
       for(const issue of next.issues){
         if(canonical(prior?.issues.find(i=>i.id===issue.id))!==canonical(issue))
           await q('INSERT INTO meridian.operational_matter(tenant,id,project_id,record) VALUES ($1,$2,$3,$4) ON CONFLICT(tenant,id) DO UPDATE SET project_id=excluded.project_id,record=excluded.record',[this.tenant,issue.id,issue.projectId??null,JSON.stringify(issue)])
       }
     }
     for(const item of (Array.isArray(file)?file:file?[file]:[]))await q('INSERT INTO meridian.minutes_file(tenant,digest,contents) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[this.tenant,item.digest,item.bytes])
     await this.syncSearch(q,state,v.data)
     return this.append(q,head,state,{actor,action,presenter})
   })
 }
 async minutesFile(digest:string){
   return this.tx(async q=>(await q<{contents:Uint8Array}>('SELECT contents FROM meridian.minutes_file WHERE tenant=$1 AND digest=$2',[this.tenant,digest]))[0]?.contents)
 }
 async verify(){
   return this.tx(async q=>{
     const [head]=await q<Head>('SELECT revision,digest FROM meridian.head WHERE tenant=$1 FOR UPDATE',[this.tenant])
     if(!head)return false
     let last=genesis, rev=0
     while(rev<head.revision){
       const versions=await q<RecordVersion<S>>('SELECT * FROM meridian.version WHERE tenant=$1 AND revision>$2 ORDER BY revision LIMIT 32',[this.tenant,rev])
       if(!versions.length)return false
       for(const row of versions){
         if(row.previous!==last || row.revision!==++rev || row.digest!==hash(row))return false
         last=row.digest
       }
     }
     return last===head.digest
   })
 }
}
export async function clearDemo(db:Engine){
 // This privileged operation is deliberately absent from the HTTP transport.
 await db.transaction(async q=>{await q('DELETE FROM meridian.head WHERE tenant=$1',[TENANT])})
}
