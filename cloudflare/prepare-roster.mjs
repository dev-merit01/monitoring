// Run on the trusted source host with Railway environment variables already set.
// The output contains OTP enrolment secrets. Import privately and never commit it.
import {randomBytes,pbkdf2Sync} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
const [destination]=process.argv.slice(2)
if(!destination)throw Error('Specify a new private SQL file.')
const accounts=JSON.parse(process.env.DEMO_ROSTER_ACCOUNTS ?? 'null')
if(!Array.isArray(accounts)||!accounts.length)throw Error('Existing roster is required.')
const seen=new Set()
const statements=[await readFile(new URL('./accounts.sql',import.meta.url),'utf8')]
for(const {actor,password,secret} of accounts){
  if(typeof actor!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(actor)||seen.has(actor))throw Error('Invalid or duplicate actor.')
  if(typeof secret!=='string'||!/^[A-Z2-7]{32,128}$/.test(secret))throw Error('Invalid verification enrolment.')
  const effective=actor==='manager'?process.env.DEMO_MANAGER_PASSWORD??password:password
  if(typeof effective!=='string'||effective.length<8||effective.length>256)throw Error('Missing or invalid existing password.')
  const salt=randomBytes(24)
  const verifier=pbkdf2Sync(effective,salt,100000,32,'sha256').toString('hex')
  statements.push("INSERT INTO roster_account(actor,salt,verifier,otp_secret) VALUES ('"+actor+"','"+salt.toString('hex')+"','"+verifier+"','"+secret+"');")
  seen.add(actor)
}
await writeFile(destination,statements.join('\n'),{flag:'wx',mode:0o600})
console.log('Prepared '+seen.size+' roster accounts.')
