import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,seed,roster,Denied,project} from '../packages/shared'
import {card} from '../packages/shared/scores'

// Model one person with two distinct memberships in the fixture roster.
function denySecondRole(role:string,first:string,run:()=>unknown){
 const original=roster[role].person
 try{
  roster[role].person=roster[first].person
  assert.throws(run,Denied)
 }finally{roster[role].person=original}
}

test('Data owners cannot endorse, verify, evaluate or moderate their own submission through a second role',()=>{
 const id='OP1.6',quarter=2,note='Confirmed against register'
 const submission={type:'submit',id,quarter,actual:'11',forecast:null,claim:'Eleven sessions',source:'Training register',observation:'11',unit:'Number',window:'Q2',scope:'Distinct programmes delivered',basis:'Quarter',reason:'',action:''}
 const endorse={type:'endorse',id,quarter,revision:1,note,approve:true}
 const verify={type:'verify',id,quarter,revision:1,note,assessment:'Verified',formal:'Yes'}
 let s=apply(seed(),'hr',submission)
 denySecondRole('head','hr',()=>apply(s,'head',endorse))
 s=apply(s,'head',endorse)
 denySecondRole('reviewer','hr',()=>apply(s,'reviewer',verify))
 s=apply(s,'reviewer',verify)
 const row=card(s,'CEO','Q2').rows.find(r=>r.id===id)!
 const rate={type:'rate',key:row.key,period:'Q2',rating:4,reason:note}
 s=apply(s,'ceo',rate)
 denySecondRole('consultant','hr',()=>apply(s,'consultant',rate))
 s=apply(s,'consultant',rate)
 denySecondRole('moderator','hr',()=>apply(s,'moderator',rate))
 denySecondRole('moderator','ceo',()=>apply(s,'moderator',rate))
})

test('Proof submitters cannot verify or close through another role, and Board-only proof stays restricted',()=>{
 const command={type:'board',id:'MA-001',action:'MA-001-1',note:'Checked report'}
 let s=apply(seed(),'finance',{...command,op:'submit',version:1,evidence:'Restricted record'})
 const verify={...command,op:'verify',version:2,accept:true}
 denySecondRole('reviewer','finance',()=>apply(s,'reviewer',verify))
 s=apply(s,'reviewer',verify)
 const close={type:'board',id:command.id,note:command.note,op:'close'}
 denySecondRole('chair','finance',()=>apply(s,'chair',close))
 assert.equal(apply(s,'chair',close).matters.find(m=>m.id===command.id)?.status,'Closed')
 for(const actor of ['admin','member','external','hr'])assert.ok(!JSON.stringify(project(s,actor)).includes('Restricted record'))
})

test('Approved amendment retires previous sign-off even under a returned correction and preserves historical ratings once',()=>{
 const initial=seed()
 const id='OP1.6',quarter=2,note='Checked revision'
 const submission={type:'submit',id,quarter,actual:'11',forecast:null,claim:'Eleven sessions',source:'Training register',observation:'11',unit:'Number',window:'Q2',scope:'Distinct programmes delivered',basis:'Quarter',reason:'',action:''}
 const endorse={type:'endorse',id,quarter,revision:1,note,approve:true}
 let s=apply(initial,'hr',submission)
 s=apply(s,'head',endorse)
 s=apply(s,'reviewer',{type:'verify',id,quarter,revision:1,note,assessment:'Verified',formal:'Yes'})
 s=apply(s,'hr',submission)
 s=apply(s,'head',{...endorse,revision:2,approve:false})
 s=apply(s,'reviewer',{type:'target',id,quarter,version:1,value:'14',reason:note})
 const decision={type:'targetDecision',id,version:1,approve:true,ref:'Approval reference'}
 denySecondRole('manager','reviewer',()=>apply(s,'manager',decision))
 s=apply(s,'manager',decision)
 const row=card(s,'CEO','Q2').rows.find(r=>r.id===id)!
 assert.equal(row.verified,false)
 assert.equal(row.eligible,false)
 assert.equal(row.selected.basis,'System')
 assert.equal(row.history.filter(m=>m.by===null&&m.stage==='self').length,1)
 assert.deepEqual(s.lines,initial.lines)
})
