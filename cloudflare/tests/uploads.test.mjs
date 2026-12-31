import assert from 'node:assert/strict'
import {test} from 'node:test'
import {zipSync,strToU8} from 'fflate'
import {seed,apply,Denied} from '../../packages/shared/index.ts'
import {upload} from '../uploads.mjs'

test('Secretariat originals, department evidence and role boundaries',async()=>{
  let state=seed(),revision=1
  const originals=new Map()
  const store={async change(expected,actor,action,update,presenter,file){
    assert.equal(expected,revision)
    const next=await update(structuredClone(state))
    for(const document of Array.isArray(file)?file:[file])originals.set(document.digest,document.bytes)
    state=next
    return {revision:++revision,state}
  }}
  const data=zipSync({'word/document.xml':strToU8('<document/>')})
  const document=new File([data],'minutes.docx')
  const text='Resolution: test the standby generator.'
  function post(actor,command,minutes,file=document){
    const form=new FormData()
    form.set('file',file)
    form.set('text',text)
    form.set('envelope',JSON.stringify({actor,revision,command}))
    return upload(new Request('https://example.test/api/'+(minutes?'minutes-file':'evidence'),{method:'POST',body:form}),store,actor,minutes)
  }
  const minutes={type:'uploadMinutes',meeting:'Engineering review',date:state.date,audience:'Board only'}
  await assert.rejects(post('manager',minutes,true),Denied)
  await assert.rejects(post('secretary',minutes,true,new File(['bad'],'minutes.docx')),/format/)
  assert.equal(originals.size,0)
  const sent=await post('secretary',minutes,true)
  const attachment=sent.state.minutes.at(-1).attachment
  assert.deepEqual(originals.get(attachment.digest),data)
  state=apply(state,'manager',{type:'departmentUpdate',op:'request',title:'Signal report',period:'2026-07',department:'Studio',instructions:'Submit the log.',due:'2026-07-20'})
  const id=state.reporting.requests.at(-1).id
  const submission={type:'departmentUpdate',op:'submit',id,results:'Available',evidence:'Signed log'}
  await assert.rejects(post('head',submission,false),Denied)
  const sentEvidence=await post('studio-head',submission,false)
  assert.equal(sentEvidence.state.reporting.requests.at(-1).attempts.at(-1).file.digest,attachment.digest)
  assert.equal(originals.size,1)
})
