import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
if(!existsSync('.env')&&!process.env.DEMO_PASSWORD) throw new Error('Run node scripts/setup.mjs to enrol a presenter first.')
if(existsSync('.env')) process.loadEnvFile('.env')
const dev=process.argv.includes('--dev')
const children=[]
function start(args,env) {
 const child=spawn(process.execPath,args,{stdio:'inherit',env})
 children.push(child)
 child.on('exit',(code)=>{ stop(code??1) })
}
let stopping=false
function stop(code=0){if(stopping)return; stopping=true; for(const c of children) c.kill();process.exitCode=code}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop())
start(['--import','tsx','apps/api/main.ts'],process.env)
const webEnv={...process.env}
for(const key of Object.keys(webEnv)) if(/DEMO_|SECRET|PASSWORD|DATABASE_URL/.test(key))delete webEnv[key]
start(['node_modules/next/dist/bin/next',dev?'dev':'start','apps/web',...(dev?['--webpack']:[]),'-H',process.env.WEB_BIND||'127.0.0.1','-p',process.env.PORT||'3000'],webEnv)
