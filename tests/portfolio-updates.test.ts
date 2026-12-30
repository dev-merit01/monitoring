import assert from 'node:assert/strict'
import test from 'node:test'
import { seed } from '../packages/shared'
import { seedActivities } from '../modules/portfolio/demo'
import { portfolioCommand } from '../modules/portfolio/workflow'
import { pastSla } from '../modules/portfolio/reporting'

test('legacy projects with checkpoints reject manual physical completion and spend overrides', () => {
  const state = seedActivities(seed())
  const p = state.portfolio!.projects[0]
  const change = {
    type: 'portfolio',
    id: p.id,
    op: 'health',
    health: 'On Track',
    progress: 80,
    expenditure: 30000,
    note: 'Installation certified.',
  }
  const before = structuredClone(p)
  assert.throws(() => portfolioCommand(state, 'manager', change))
  assert.deepEqual(p, before)
  assert.throws(() =>
    portfolioCommand(state, p.owner, { ...change, health: 'Completed' }),
  )
  assert.deepEqual(p, before)
  assert.throws(()=>portfolioCommand(state,p.owner,change))
  assert.deepEqual(p,before)
})

test('Harare SLA time is inclusive and date-only legacy records keep their full day', () => {
  const issue = seedActivities(seed()).portfolio!.issues[0]
  const specified = { ...issue, due: '2027-01-05', dueTime: '12:00' }
  const deadline = Date.parse('2027-01-05T10:00:00Z')
  assert.equal(pastSla(specified, specified.due, deadline - 1), false)
  assert.equal(pastSla(specified, specified.due, deadline), true)
  assert.equal(
    pastSla({ ...specified, dueTime: undefined }, specified.due, deadline),
    false,
  )
})


test('weighted progress requires an attachment, books batch spend once and preserves returned evidence',()=>{
  const s=seedActivities(seed()), p=s.portfolio!.projects[0], owner=p.owner
  const run=(actor:string,op:string,fields:object,file?:{name:string;digest:string;size:number})=>portfolioCommand(s,actor,{type:'portfolio',id:p.id,op,...fields},file)
  const objectives=p.milestones.map(m=>({id:m.id,title:m.title,due:m.due,weight:25}))
  const scope={budget:p.budget,objectives,note:'Adopt the approved schedule.'}
  assert.throws(()=>run('manager','scopeChange',{...scope,objectives:objectives.slice(1)}))
  run('manager','scopeChange',scope)
  const selected=p.milestones.filter(m=>m.status==='Assigned'),milestones=selected.map(m=>m.id)
  const spend=p.spend, submission={milestones,expenditure:100,note:'Hardware installed.'}
  const file={name:'signed-log.pdf',size:128,digest:'a'.repeat(64)}
  assert.throws(()=>run(owner,'submitProgress',submission))
  assert.throws(()=>run(owner,'submitProgress',{...submission,milestones:[milestones[0],'unknown']},file))
  assert.equal(p.spend,spend)
  run(owner,'submitProgress',submission,file)
  assert.equal(p.spend,spend+100)
  assert.equal(p.progress,50)
  assert.throws(()=>run(owner,'submitProgress',submission,file))
  const review={milestone:milestones[0],note:'Missing signed receipt.'}
  assert.throws(()=>run(owner,'verify',review))
  run('manager','revise',review)
  assert.equal(selected[0].returnReason,review.note)
  run(owner,'submitProgress',{...submission,milestones:[milestones[0]],expenditure:0},file)
  run('manager','verify',{...review,note:'Signed receipt checked.'})
  assert.equal(p.progress,75)
  assert.equal(p.spend,spend+100)
  assert.equal(p.history.filter(h=>h.file).length,2)
  assert.ok(selected[0].verifiedOn)
})

test('new weighted schedules validate totals, slices and checkpoint dates before creating records',()=>{
  const state=seedActivities(seed()),count=state.portfolio!.projects.length
  const base={type:'portfolio',op:'propose',title:'Studio acceptance',owner:'digital',sponsor:'ceo',scope:'Commission studio systems.',start:'2027-01-01',end:'2027-03-01',currency:'USD',budget:10000,output:'Console',outcome:'Continuity',indicator:'Uptime',unit:'hours',baseline:0,target:20,period:'Monthly'}
  const row={title:'Sign-off',weight:100,due:base.end,budgetSlice:9500}
  for(const bad of [{weight:99.99},{due:'2027-03-02'},{budgetSlice:10001}]){
    assert.throws(()=>portfolioCommand(state,'manager',{...base,objectives:[{...row,...bad}]}))
    assert.equal(state.portfolio!.projects.length,count)
  }
  portfolioCommand(state,'manager',{...base,objectives:[row]})
  const p=state.portfolio!.projects.at(-1)!
  assert.equal(p.milestones[0].owner,'digital')
  assert.equal(p.milestones[0].budgetSlice,9500)
  const revised={...row,id:p.milestones[0].id,weight:60}
  p.milestones[0].status='Verified'
  portfolioCommand(state,'manager',{type:'portfolio',op:'scopeChange',id:p.id,budget:12000,note:'Extend site commissioning.',objectives:[revised,{...row,title:'Acceptance test',weight:40,budgetSlice:2500}]})
  assert.equal(p.progress,60)
  assert.equal(p.budget,12000)
})
