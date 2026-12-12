import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,seed,project,Denied,roster} from '../packages/shared'
test('Actor and department checked independently of presentation',()=>{
 const first=seed(), note={type:'note',dept:'HR',text:'Confirm priority with the HR lead'}
 const after=apply(first,'hr',note)
 assert.deepEqual(first.notes,[])
 for(const id of Object.keys(roster)){
  const canView=['hr','head','manager','reviewer','auditor'].includes(id)
  assert.equal(project(after,id).notes.length,canView?1:0,id)
  if (!['hr','head'].includes(id))assert.throws(()=>apply(first,id,note),Denied)
 }
 assert.throws(()=>apply(first,'constructor',note),Denied)
 assert.throws(()=>apply(first,'worker',note),Denied)
 for(const text of ['',null,42,' '.repeat(2),'x'.repeat(601)])assert.throws(()=>apply(first,'hr',{...note,text}))
 assert.throws(()=>apply(first,'hr',{...note,author:'manager'}))
 assert.ok(!JSON.stringify(project(after,'finance')).includes(note.text))
})
