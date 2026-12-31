import {seedActivities} from '../../modules/portfolio/demo'
import {presentationSeed} from '../../modules/returns/presentation'
import {connect, migrate,Store,type DBConfig} from '../../packages/db/index.ts'
import {apply,type State} from '../../packages/shared/index.ts'

export function checkDemo(env:NodeJS.ProcessEnv){
 if(env.DEMO_MODE!=='1'||(!env.APP_ENV || !['demo','test','development','uat'].includes(env.APP_ENV))){
   throw new Error('Use DEMO_MODE=1 and APP_ENV=demo for the isolated demo only.')
 }
}
export function dbConfig(env:NodeJS.ProcessEnv):DBConfig{
 checkDemo(env)
 return {url:env.DEMO_DATABASE_URL,dir:env.DEMO_DB_DIR,backupDir:env.DEMO_BACKUP_DIR}
}
export async function openStore(env:NodeJS.ProcessEnv){
 const db=await connect(dbConfig(env))
 try{
   await migrate(db)
   const store=new Store<State>(db)
   await store.seed(presentationSeed)
   if(!await store.verify())throw new Error('Audit verification failed.')
   await store.initializeSearch()
   if(!(await store.read()).state.portfolio?.activitiesSeeded) await store.change(null,'worker','activities-demo-seed',seedActivities,'scheduler')
   return {store,db}
 }catch(e){await db.close();throw e}
}
export async function tick(store:Store<State>){
 return store.change(null,'worker','dispatch',state=>apply(state,'worker',{type:'dispatch'}),'scheduler')
}
export async function dispatch(){
 if(!process.env.DEMO_DATABASE_URL)throw new Error('Run a standalone worker only with the demo PostgreSQL service.')
 const {store,db}=await openStore(process.env)
 try {await tick(store)} finally {await db.close()}
}
