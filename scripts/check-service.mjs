import {spawn} from 'node:child_process'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomBytes} from 'node:crypto'
import {Secret} from 'otpauth'
import {once} from 'node:events'
const dir=await mkdtemp(join(tmpdir(),'meridian-run-'))
const env={...process.env,BASE_URL:'http://localhost:3000',REHEARSAL_PATH:'',APP_ENV:'test',DEMO_MODE:'1',API_ORIGIN:'http://localhost:3000',DEMO_DB_DIR:dir,DEMO_DATABASE_URL:'',DEMO_PASSWORD:randomBytes(22).toString('hex'),DEMO_TOTP_SECRET:new Secret({size:20}).base32,PORT:'3000',WEB_BIND:'127.0.0.1',API_BIND:'127.0.0.1'}
const child=spawn(process.execPath,['scripts/start.mjs'],{stdio:'inherit',env})
try{
 let ready=false
 for(let i=0;i<60;i++){
  if(child.exitCode!==null)throw Error('Local service failed to boot.')
  try{if((await fetch('http://127.0.0.1:4100/api/health')).ok&&(await fetch(env.API_ORIGIN+'/api/health')).ok){ready=true;break}}catch{}
  await new Promise(r=>setTimeout(r,500))
 }
 if(!ready)throw Error('Local health check timed out.')
 for(const file of process.argv.slice(2).length?process.argv.slice(2):['tests/matters-browser.ts']){
  const checks=spawn(process.execPath,['--import','tsx',file],{stdio:'inherit',env})
  if((await once(checks,'exit'))[0]!==0)throw Error('Failed '+file)
 }
}finally{
 if(child.exitCode===null){child.kill();await once(child,'exit')}
 await rm(dir,{recursive:true,force:true})
}
