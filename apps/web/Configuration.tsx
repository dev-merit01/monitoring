'use client'
import {useState} from 'react'
import {ArrowDown,ArrowUp,Trash2} from '../../packages/ui/icons'
import {Badge,Button,Field,PageTitle,Panel} from '../../packages/ui'
import {
 registerColumns,registerLabel,isCoreColumn,activePack,actionKeys,canConfigure,columnKeys,configChanges,configFor,packSchema,starterPack,workflowKeys,
 type MatterPack
} from '../../modules/matters/config'
import type {Screen} from './Workspace'

const areas=['Terminology','Register columns','Custom fields','Preview'] as const
type Area=typeof areas[number]
const versionTitle=(v:number)=>'Version '+v

export default function Configuration(x:Screen){
 if(!canConfigure(x.actor))return <PageTitle title="Access restricted"/>
 const config=configFor(x.state)
 return <Editor key={config.active} {...x}/>
}
function Editor({state,run,busy}:Screen){
 const config=configFor(state)
 const active=activePack(state)
 const [form,edit]=useState<MatterPack>(()=>structuredClone(config.draft?.pack??active))
 const [tab,choose]=useState<Area>('Terminology'),[reason,explain]=useState(''),[preset,setPreset]=useState('')
 const [error,report]=useState('')
 const changes=configChanges(active,form)
 const parsed=packSchema.safeParse(form)
 const dirty=JSON.stringify(config.draft?.pack??active)!==JSON.stringify(form)
 const base=config.active
 function update<K extends keyof MatterPack>(key:K,value:MatterPack[K]){edit({...form,[key]:value});report('')}
 function patchField(index:number,patch:Partial<MatterPack['customFields'][number]>){
  update('customFields',form.customFields.map((f,i)=>i===index?{...f,...patch}:f))
 }
 async function save(){
  if(!parsed.success){report(parsed.error.issues[0].message);return}
  if(await run({type:'configuration',op:'draft',base,pack:parsed.data},'Draft saved.'))edit(parsed.data)
 }
 async function discard(){
  if(config.draft&&!(await run({type:'configuration',op:'discard',base},'Draft discarded.')))return
  edit(structuredClone(active));report('');setPreset('')
 }
 function moveColumn(key:MatterPack['columns'][number],offset:number){
  const columns=form.columns.filter(k=>!isCoreColumn(k)),i=columns.indexOf(key)
  if(i<0||i+offset<0||i+offset>=columns.length)return
  ;[columns[i],columns[i+offset]]=[columns[i+offset],columns[i]]
  update('columns',[...form.columns.filter(isCoreColumn),...columns])
 }
 const helper=<p className="muted small">Published column labels apply across the register. Existing records keep the custom fields and reference assigned at creation.</p>
 return <div className="stack configuration-studio">
  <PageTitle title="Configuration Studio" subtitle="Matters Arising settings" actions={<Badge tone="info">{versionTitle(base)}</Badge>}/>
  <Panel title="Register settings" actions={<Badge tone={config.draft||dirty?'warning':'good'}>{dirty?'Unsaved edits':config.draft?'Saved draft':'Published'}</Badge>}>
   <div className="stack">
    <Field label="Starter pack" hint="Load a starting point into the editor. Save and publish when ready."><select value={preset} onChange={e=>{
      const name=e.target.value;setPreset(name)
      edit(name==='board'||name==='review'?starterPack(name):structuredClone(config.draft?.pack??active));report('')
     }}><option value="">Current settings</option><option value="board">Board matters</option><option value="review">Review findings</option></select></Field>
    <div className="row" role="group" aria-label="Settings areas">{areas.map(a=><Button key={a} aria-pressed={a===tab} variant={a===tab?'primary':'secondary'} onClick={()=>choose(a)}>{a}</Button>)}</div>
    {tab==='Terminology'&&<>
     <div className="cols2"><Field label="Module name"><input maxLength={60} value={form.name} onChange={e=>update('name',e.target.value)}/></Field><Field label="Reference prefix" hint={'Example '+(form.prefix||'MA')+'-2026-001'}><input value={form.prefix} maxLength={8} onChange={e=>update('prefix',e.target.value.toUpperCase())}/></Field></div>
     <div className="cols2"><Field label="Singular term"><input value={form.singular} maxLength={60} onChange={e=>update('singular',e.target.value)}/></Field><Field label="Plural term"><input value={form.plural} maxLength={60} onChange={e=>update('plural',e.target.value)}/></Field></div>
     {(['statusLabels','actionLabels','riskLabels','priorityLabels'] as const).map(group=><details key={group}><summary>{{statusLabels:'Matter status labels',actionLabels:'Action status labels',riskLabels:'Risk labels',priorityLabels:'Priority labels'}[group]}</summary><div className="cols2">
     {Object.entries(form[group]).map(([code,value])=><Field key={code} label={code}><input value={value} maxLength={60} onChange={e=>update(group,{...form[group],[code]:e.target.value})}/></Field>)}</div></details>)}
    </>}
    {tab==='Register columns'&&<>{helper}<div className="stack">{[...form.columns,...columnKeys.filter(k=>!form.columns.includes(k))].map(k=>{
     const extras=form.columns.filter(key=>!isCoreColumn(key))
     const idx=extras.indexOf(k)
     return <div className="cols2" key={k}><Field label={'Column label · '+k}><input value={registerLabel(form,k)} maxLength={60} onChange={e=>update('columnLabels',{...form.columnLabels,[k]:e.target.value})}/></Field>
      <div className="row"><label><input type="checkbox" checked={isCoreColumn(k)||idx>=0} disabled={isCoreColumn(k)||k==='reference'} onChange={e=>update('columns',e.target.checked?[...form.columns,k]:form.columns.filter(v=>v!==k))}/> Visible</label>
      <Button aria-label={'Move '+k+' up'} disabled={idx<=0} onClick={()=>moveColumn(k,-1)}><ArrowUp size={16}/></Button>
      <Button aria-label={'Move '+k+' down'} disabled={idx<0||idx===extras.length-1} onClick={()=>moveColumn(k,1)}><ArrowDown size={16}/></Button></div>
     </div>
    })}</div></>}
    {tab==='Custom fields'&&<>
     {form.customFields.length===0&&<p className="muted">Add a field to collect additional information during capture.</p>}
     {form.customFields.map((f,i)=><section key={i} className="record stack"><div className="spread"><strong>Field {i+1}</strong><Button aria-label={'Remove field '+(i+1)} onClick={()=>update('customFields',form.customFields.filter((_,j)=>j!==i))}><Trash2 size={16}/></Button></div>
      <div className="cols2"><Field label="Field label"><input maxLength={60} value={f.label} onChange={e=>patchField(i,{label:e.target.value})}/></Field>
      <Field label="Field ID" hint="Use lowercase letters, numbers and underscores."><input value={f.id} maxLength={32} onChange={e=>patchField(i,{id:e.target.value})}/></Field></div>
      <Field label="Field type"><select value={f.kind} onChange={e=>{
       const kind=e.target.value as typeof f.kind;patchField(i,{kind,options:kind==='choice'?['Option 1','Option 2']:[]})
      }}><option value="text">Text</option><option value="number">Number</option><option value="choice">Choice</option></select></Field>
      {f.kind==='choice'&&<Field label="Choices" hint="One choice per line"><textarea value={f.options.join('\n')} onChange={e=>patchField(i,{options:e.target.value.split('\n')})}/></Field>}
      <label><input type="checkbox" checked={f.required} onChange={e=>patchField(i,{required:e.target.checked})}/> Required at capture</label>
     </section>)}
     <div><Button disabled={form.customFields.length>=20} onClick={()=>{
      let n=1;while(form.customFields.some(f=>f.id==='field_'+n))n++
      update('customFields',[...form.customFields,{id:'field_'+n,label:'New field '+n,kind:'text',required:false,options:[]}])
     }}>Add field</Button></div>
    </>}
    {tab==='Preview'&&<div className="stack"><h3>{form.name||'Module name'}</h3><div className="row">{registerColumns(form).map(k=><Badge key={k}>{registerLabel(form,k)}</Badge>)}</div>
     <p>{workflowKeys.map(k=>form.statusLabels[k]).join(' → ')}</p><p className="small muted">Action stages · {actionKeys.map(k=>form.actionLabels[k]).join(' → ')}</p>
     <div>{form.customFields.map(f=><p key={f.id}>{f.label} · {f.kind}{f.required?' · Required':''}</p>)}</div>{helper}</div>}
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="row"><Button variant="primary" disabled={busy||!dirty} onClick={()=>void save()}>Save draft</Button>
     <Button disabled={busy||(!config.draft&&!dirty)} onClick={()=>void discard()}>Discard edits</Button></div>
   </div>
  </Panel>
  <Panel title="Publish and restore"><div className="stack">
   <details open={!!config.draft}><summary>Changes · {changes.length}</summary>{changes.length?<ul>{changes.map((c,i)=><li key={i}>{c}</li>)}</ul>:<p>No changes to review.</p>}{helper}</details>
   <Field label="Publication reason"><input value={reason} maxLength={300} onChange={e=>explain(e.target.value)} placeholder="Explain the decision"/></Field>
   <div><Button variant="primary" disabled={busy||dirty||!config.draft||!changes.length||reason.trim().length<3} onClick={()=>void run({type:'configuration',op:'publish',base,reason},'Published configuration.')}>Publish version</Button></div>
   <details><summary>Version history</summary>{[...config.versions].reverse().map((v,i,history)=><div className="record stack" key={v.version}>
    <strong>{versionTitle(v.version)} · {v.pack.name}</strong><p>{v.reason}</p><p className="small muted">{v.author} · {v.at}{v.restoredFrom?' · Restored from version '+v.restoredFrom:''}</p>
    {history[i+1]&&<ul>{configChanges(history[i+1].pack,v.pack).map((change,j)=><li key={j}>{change}</li>)}</ul>}
    {v.version!==base&&<div><Button disabled={busy||dirty||!!config.draft||reason.trim().length<3} onClick={()=>void run({type:'configuration',op:'restore',version:v.version,base,reason},'Published the restored configuration.')}>Restore version {v.version}</Button></div>}
   </div>)}</details>
  </div></Panel>
 </div>
}
