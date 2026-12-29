// node cloudflare/check-export.mjs /private/path/export
import {readFile} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
const [dir,accounts]=process.argv.slice(2)
if(!dir||!accounts)throw Error('Specify the NDJSON directory and private accounts.sql.')
const lines=name=>createInterface({input:createReadStream(join(dir,name+'.ndjson')),crlfDelay:Infinity})
let head
for await(const line of lines('head')){const r=JSON.parse(line);if(r.tenant==='demo-broadcasting')head=r}
if(!head)throw Error('Workspace head missing.')
let state
for await(const line of lines('version')){const r=JSON.parse(line);if(r.tenant===head.tenant && r.revision===head.revision && r.digest===head.digest)state=r.data}
if(!state)throw Error('Workspace state missing.')
const projects=state.portfolio?.projects??[]
if(!projects.some(p=>p.id==='PRJ-0001' && p.title?.trim().toLowerCase()==='studio b'))throw Error('PRJ-0001 studio b was not found in the active workspace. Keep the source service.')
const referenced=new Set()
function walk(value){
  if(!value||typeof value!=='object')return
  if(typeof value.name==='string' && /^[a-f0-9]{64}$/.test(value.digest))referenced.add(value.digest)
  for(const child of Object.values(value))walk(child)
}
walk(state)
const stored=new Set()
for await(const line of lines('minutes_file')){const r=JSON.parse(line);if(r.tenant===head.tenant)stored.add(r.digest)}
if([...referenced].some(d=>!stored.has(d)))throw Error('A referenced original is missing from the export.')
const db=new DatabaseSync(':memory:')
db.exec(await readFile(accounts,'utf8'))
const {accounts:count}=db.prepare('SELECT count(*) AS accounts FROM roster_account').get()
if(count<1)throw Error('No accounts found.')
console.log(JSON.stringify({revision:head.revision,headDigest:head.digest,projects:projects.length,studioB:true,minutes:state.minutes?.length??0,returns:state.reporting?.requests?.length??0,storedOriginals:stored.size,referencedOriginals:referenced.size,accounts:count},null,2))
db.close()
