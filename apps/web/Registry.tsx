import {useState} from 'react'
import {Decimal} from 'decimal.js'
import {Badge,PageTitle,Field,Button,Drawer,Panel,Empty} from '../../packages/ui'
import {phaseCheck,targetCheck,percent} from '../../packages/rules'
import {roster,type Indicator} from '../../packages/shared'
import type {Screen} from './Workspace'
export function amount(v:string|null,unit:string){
 return v===null?'—':unit==='%'?percent(v,2):new Decimal(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',')
}
export default function Registry(x:Screen){
 const {state}=x
 const [filter,setFilter]=useState(''),[selected,pick]=useState('')
 const filtered=state.measures.filter(m=>(m.id+' '+m.dept+' '+m.name).toLowerCase().includes(filter.toLowerCase()))
 const item=state.measures.find(m=>m.id===selected)
 return <div className="stack">
  <PageTitle title="Indicator register" subtitle="Compare working milestones and signed annual benchmarks. Select a measure for its source and change history."/>
  <Panel title="2026 measures" subtitle={filtered.length+' of '+state.measures.length+' indicators · '+state.lines.length+' visible contract lines'} actions={<input type="search" aria-label="Search indicators" placeholder="Search measure, ID or owner" value={filter} onChange={e=>setFilter(e.target.value)}/>}>
   {filtered.length?<div className="table-wrap" tabIndex={0} role="region" aria-label="Indicator list">
   <table><thead><tr>{['Indicator','Owner','Unit','Annual','Q1','Q2','Q3','Q4','Control'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{filtered.map(m=>{
    const problem=phaseCheck(m.annual,m.targets,m.aggregation)!=='OK'?'Phasing':state.lines.some(l=>l.id===m.id&&targetCheck(l.signed,m.annual)!=='Match')?'Benchmark':null
    return <tr key={m.id}><td><button className="clickable" onClick={()=>pick(m.id)}>{m.name}</button><div className="muted small">{m.id} · v{m.version}</div></td>
     <td>{m.dept}</td><td>{m.unit}</td>{[m.annual,...m.targets].map((v,i)=><td key={i}>{amount(v,m.unit)}</td>)}
     <td>{state.changes.some(c=>c.id===m.id&&c.status==='Pending')?<Badge tone="info">Pending</Badge>:problem?<Badge tone="warning">{problem}</Badge>:<Badge tone="good">Aligned</Badge>}</td></tr>
   })}</tbody></table></div>:<Empty title="No matching indicators" detail="Try another name or department."/>}
  </Panel>
  {item&&<Detail {...x} item={item} close={()=>pick('')}/>}
 </div>
}
function Detail({item:m,close,state,actor,run,busy}:Screen&{item:Indicator;close:()=>void}){
 const [quarter,choose]=useState(3),[value,change]=useState(''),[reason,explain]=useState(''),[ref,decide]=useState('')
 const changes=state.changes.filter(c=>c.id===m.id)
 const pending=changes.find(c=>c.status==='Pending')
 const controls=['manager','reviewer','auditor'].includes(actor)
 const valid=/^\d{1,10}(\.\d{1,6})?$/.test(value)&&new Decimal(value).gt(0)&&!new Decimal(value).eq(m.targets[quarter-1])&&(m.unit!=='Number'||new Decimal(value).isInteger())&&(m.unit!=='%'||new Decimal(value).lte(1))
 const key={id:m.id,version:m.version}
 return <Drawer title={m.name} onClose={close}>
  <div className="row"><Badge tone="info">{m.id}</Badge><Badge>{m.dept}</Badge><Badge>{m.level}</Badge><Badge>Version {m.version}</Badge></div>
  <div><h3>Working target · {amount(m.annual,m.unit)} {m.unit==='%'?'':m.unit}</h3>
   <p className="muted small">{m.aggregation} · {m.direction} is better · {m.frequency} · Annual allowable variance (ALV) {m.alv??'10% default (proposed)'}</p></div>
  <div className="row">{m.targets.map((t,i)=><Badge key={i}>Q{i+1} · {amount(t,m.unit)}</Badge>)}</div>
  {phaseCheck(m.annual,m.targets,m.aggregation)!=='OK'&&<div className="note">{phaseCheck(m.annual,m.targets,m.aggregation)}. Review the milestones before release.</div>}
  <div><h3>Means of verification</h3><p>{m.source}</p><p className="muted small">Indicator_Register · row {m.row} · 2026 baseline version 1</p></div>
  {state.lines.filter(l=>l.id===m.id).map(l=><div className="record" key={l.key}><strong>{l.contract==='CEO'?'CEO':'Board Chair'} · {l.section} · line {l.ref} · {l.weight} points</strong>
   <p>Signed annual target {amount(l.signed,m.unit)} · {targetCheck(l.signed,m.annual)} · Contract_Map row {l.row}</p></div>)}
  {controls&&<div className="notice">An M&E Officer requests a milestone change. An independent M&E Manager records the decision. Signed terms and the closed first quarter are protected.</div>}
  {actor==='reviewer'&&!pending&&<form className="stack" onSubmit={async e=>{e.preventDefault();if(valid&&await run({type:'target',...key,quarter,reason,value},'Sent for independent approval.')){explain('');change('')}}}>
    <Field label="Quarter"><select value={quarter} onChange={e=>choose(Number(e.target.value))}>{[2,3,4].map(q=><option key={q} value={q}>Q{q}{q===2?' · retrospective':''}</option>)}</select></Field>
    <Field label={'New Q'+quarter+' target'} hint={m.unit==='%'?'Enter a fraction, for example 0.8 for 80%.':'Current milestone '+m.targets[quarter-1]+' · '+m.unit} error={value&&!valid?'Use a different positive value in the indicator unit.':undefined}><input required value={value} inputMode="decimal" onChange={e=>change(e.target.value)}/></Field>
    <Field label="Reason"><textarea required value={reason} maxLength={400} onChange={e=>explain(e.target.value)}/></Field>
    <Button type="submit" variant="primary" disabled={busy||!valid||reason.trim().length<2}>Request change</Button>
  </form>}
  {changes.map((c,i)=><div key={i} className="record"><div className="spread"><strong>Q{c.quarter} · {c.previous} → {c.value}</strong><Badge tone={c.status==='Approved'?'good':'info'}>{c.status}</Badge></div>
   <p className="small muted">v{c.version} · {roster[c.by].name} · {c.date}</p><p>{c.reason}</p><p className="small">Effective {c.effective} · {c.retrospective?'Retrospective':'Planned'} · System rating at request {c.before??'—'} → {c.after??'—'}</p>
   {c.approver&&<p className="small">{roster[c.approver].name} · {c.decided} · {c.ref}</p>}</div>)}
  {pending&&actor==='manager'&&<>
   <Field label="Decision reference"><input value={ref} maxLength={400} onChange={e=>decide(e.target.value)}/></Field>
   <div className="row">{[true,false].map(approve=><Button key={String(approve)} variant={approve?'primary':'secondary'} disabled={busy||ref.trim().length<2} onClick={()=>void run({type:'targetDecision',...key,ref,approve},'Decision recorded.')}>{approve?'Approve change':'Reject change'}</Button>)}</div>
  </>}
 </Drawer>
}
