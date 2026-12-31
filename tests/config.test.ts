import {test} from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
import {apply,project,roster,seed,Denied,Conflict} from '../packages/shared'
import {activePack,recordPack,configFor,configChanges,packSchema,starterPack} from '../modules/matters/config'

const load={type:'configuration',op:'draft',base:1,pack:starterPack('review')}
const publish={type:'configuration',op:'publish',base:1,reason:'Test the review register.'}
const create={
 type:'board',op:'create',title:'Confirm the recording sample',origin:'Committee',date:'2026-07-01',meeting:'Editorial reviews',
 minute:'MR 71',audience:'Board only',resolution:'Confirm the approved sample.',expectation:'A dated review note.',
 priority:'Important',risk:'Medium',actions:[{title:'Review the sample',owner:'hr',due:'2026-07-22',means:'Dated review note'}]
}

test('Governed publication changes the active register, capture fields and numbering, and keeps prior definitions',()=>{
 const initial=seed()
 const archived=apply(initial,'secretary',create)
 assert.equal(archived.matters[0].configVersion,1)
 const drafted=apply(archived,'admin',load)
 assert.equal(activePack(drafted).name,'Matters Arising')
 assert.deepEqual(configFor(project(drafted,'admin')).draft?.pack,load.pack)
 assert.equal(configFor(project(drafted,'manager')).draft,null)
 const current=apply(drafted,'admin',publish)
 assert.equal(activePack(current).name,'Review findings')
 assert.equal(configFor(current).versions.at(-1)?.reason,publish.reason)
 assert.equal(recordPack(current,archived.matters[0]).name,'Matters Arising')
 assert.ok(configChanges(starterPack(),activePack(current)).includes('Add field · Sample size'))
 assert.throws(()=>apply(current,'secretary',{...create,minute:'MR 72',customValues:{sample_size:2}}),/Enter Review area/)
 for(const customValues of [{review_area:'invented'},{review_area:'Finance',sample_size:'7'},{review_area:'Finance',outside:'intrusion'}]){
  assert.throws(()=>apply(current,'secretary',{...create,minute:'MR 72',customValues}))
 }
 const accepted=apply(current,'secretary',{...create,minute:'MR 72',customValues:{review_area:'Finance',sample_size:7}})
 const finding=accepted.matters[0]
 assert.equal(finding.id,'RF-2026-001')
 assert.deepEqual(finding.customValues,{review_area:'Finance',sample_size:7})
 const restored=apply(accepted,'admin',{type:'configuration',op:'restore',base:2,version:1,reason:'Restore Board language.'})
 assert.equal(configFor(restored).active,3)
 assert.equal(activePack(restored).name,'Matters Arising')
 assert.equal(configFor(restored).versions[2].restoredFrom,1)
 assert.equal(recordPack(project(restored,'secretary'),finding).name,'Review findings')
 assert.equal(configFor(project(restored,'secretary')).versions[2].reason,'')
 assert.equal(configFor(project(restored,'external')).versions.length,1)
 assert.equal(configFor(accepted).active,2)
})

test('Configuration rejects invalid metadata, stale edits and forged administrative authority',()=>{
 const s=seed()
 for(const id of Object.keys(roster).filter(id=>id!=='admin')){
  for(const cmd of [load,publish,{type:'configuration',op:'restore',base:1,version:1,reason:'Forged'}])
   assert.throws(()=>apply(s,id,cmd),Denied)
 }
 const newer=apply(apply(s,'admin',load),'admin',publish)
 assert.throws(()=>apply(newer,'admin',load),Conflict)
 assert.throws(()=>apply(s,'admin',{...load,role:'admin'}))
 for(const patch of [{columns:['reference','title','title']},{columns:['status']},{name:'<script>'},{role:'admin'},
  {customFields:[{id:'constructor',label:'Finding detail',kind:'text',required:false,options:[]}]},
  {statusLabels:{Open:'Archive','Awaiting closure':'Archive',Closed:'Closed'}}]){
  assert.throws(()=>apply(s,'admin',{...load,pack:{...load.pack,...patch}}))
 }
 assert.deepEqual(activePack(s),starterPack())
})

test('Generated valid column permutations stay in order after publication and restore reproducibly',()=>{
 const baseline=starterPack()
 fc.assert(fc.property(fc.shuffledSubarray(['source','status','owner','due','risk','priority'] as const),cols=>{
  const variant=packSchema.parse({...baseline,name:'Findings',columns:['reference','title',...cols]})
  const s=apply(apply(seed(),'admin',{...load,pack:variant}),'admin',publish)
  assert.deepEqual(activePack(s).columns,variant.columns)
  const restored=apply(s,'admin',{type:'configuration',op:'restore',base:2,version:1,reason:'Return to baseline'})
  assert.deepEqual(activePack(restored),baseline)
 }),{numRuns:30})
})
