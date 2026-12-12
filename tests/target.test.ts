import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,seed} from '../packages/shared'
test('Retrospective change is versioned, prospective change leaves Q2 intact, signed target remains immutable',()=>{
 const s=seed()
 const request={type:'target',quarter:2,id:'OP1.6',value:'15',version:1,reason:'Programme definition expanded'}
 const pending=apply(s,'reviewer',request)
 const decision={type:'targetDecision',id:request.id,version:1,approve:true,ref:'M-102'}
 const result=apply(pending,'manager',decision)
 assert.deepEqual([result.changes[0].before,result.changes[0].after,result.changes[0].retrospective,result.changes[0].effective],[5,2,true,'2026-04-01'])
 assert.deepEqual(result.lines,s.lines)
 assert.equal(pending.measures[0].targets[1],'10')
 assert.equal(result.measures[0].targets[1],'15')
 const next=apply(result,'reviewer',{...request,quarter:3,version:2})
 assert.throws(()=>apply(next,'manager',decision))
 assert.equal(apply(next,'manager',{...decision,version:2}).measures[0].targets[1],'15')
 assert.equal(apply(next,'manager',{...decision,version:2,approve:false}).measures[0].version,2)
})
