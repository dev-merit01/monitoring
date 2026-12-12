import { useMemo, useState } from 'react'
import { ArrowRight, Download, FileSpreadsheet, Files, Layers } from 'lucide-react'
import { analyse, bytes, verify } from '../../packages/imports'
import { roster } from '../../packages/shared/identity'
import { canImport } from '../../packages/shared/registry'
import { Badge, Button, Drawer, Empty, Field, PageTitle, Panel, type Tone } from '../../packages/ui'
import type { Screen } from './Workspace'
import './reconcile.css'

type Analysis = ReturnType<typeof analyse>
type Workbook = 'ceo' | 'integrated'
type FileCheck = 'built-in' | 'checking' | 'invalid' | 'matched'

const sources: Record<Workbook,string> = {ceo:'CEO tracker', integrated:'Integrated workbook'}
const tones: Record<string,Tone> = {
  Conflict:'danger', Review:'warning', Retain:'neutral', Calculated:'info', Missing:'warning'
}

function download(name:string, blob:Blob) {
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.download=name
  link.href=url
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

function Source({name,hash}:{name:Workbook;hash:string}) {
  function save(){
    download(name+'.xlsx',new Blob([new Uint8Array(bytes(name))],{
      type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    }))
  }
  return <div className="import-source">
    <FileSpreadsheet size={22} aria-hidden="true"/>
    <div>
      <strong>{sources[name]}</strong>
      <details>
        <summary className="small muted">{name}.xlsx · SHA-256</summary>
        <code>{hash}</code>
      </details>
    </div>
    <Button variant="quiet" onClick={save} aria-label={'Download '+name+'.xlsx'}>
      <Download aria-hidden="true"/>Download
    </Button>
  </div>
}

// Only compare local bytes to the allowlist. No filename, file or extracted data is submitted.
async function exactPair(files:File[]): Promise<boolean>{
  if(files.length!==2) return false
  const sizes=[bytes('ceo').length,bytes('integrated').length].sort((a,b)=>a-b)
  files.sort((a,b)=>a.size-b.size)
  if(files.some((f,i)=>f.size!==sizes[i])) return false
  const [first,second]=await Promise.all(files.map(async f=>new Uint8Array(await f.arrayBuffer())))
  return (verify('ceo',first)&&verify('integrated',second)) ||
    (verify('integrated',first)&&verify('ceo',second))
}

function ReconciliationRows({rows,committed}:{rows:Analysis['rows'];committed:boolean}){
  const [filter,setFilter]=useState('')
  const shown=rows.filter(row=>!filter||row.disposition===filter)
  const options=Array.from(new Set(rows.map(row=>row.disposition)))
  return <Panel title={committed?'Import receipt':'Reconciliation preview'}
    subtitle={'Showing '+shown.length+' of '+rows.length+' selected source records.'}
    actions={<select aria-label="Filter by finding" value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="">All findings</option>
      {options.map(value=><option key={value} value={value}>{value} ({rows.filter(r=>r.disposition===value).length})</option>)}
    </select>}>
    <div className="table-wrap import-table" tabIndex={0} role="region" aria-label="Source values and review findings">
      <table aria-label="Workbook reconciliation">
        <thead><tr>
          <th scope="col">Source record</th><th scope="col">Excel value</th>
          <th scope="col" className="numeric">Parsed value</th><th scope="col">Finding</th>
          <th scope="col">Reason</th>
        </tr></thead>
        <tbody>{shown.map((row,i)=><tr key={row.source+row.sheet+row.cell+i}>
          <td>
            <strong>{row.label}</strong>
            <div className="muted small">{sources[row.source]}</div>
            <div className="muted small">{row.sheet}!{row.cell}</div>
          </td>
          <td>
            <div className="import-raw">{row.raw||<span className="muted">Blank</span>}</div>
            {row.formula&&<details><summary>Formula</summary><code>{row.formula}</code></details>}
          </td>
          <td className="numeric">{row.amount||'—'}</td>
          <td><Badge tone={tones[row.disposition]}>{row.disposition}</Badge></td>
          <td>{row.reason}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="small muted import-caption">A dash means no numeric value is available. Formulas are displayed as text. Scroll across to see each finding and reason.</p>
  </Panel>
}

export default function Reconcile({state,run,busy,actor}:Screen){
  const allowed=canImport(actor)
  const analysis=useMemo(()=>{
    if(!allowed) return null
    try{return analyse()}catch{return null}
  },[allowed])
  const [fileCheck,setFileCheck]=useState<FileCheck>('built-in')
  const [reviewing,setReviewing]=useState(false)
  if(!allowed) return <PageTitle title="Excel reconciliation" subtitle="This view is restricted to M&E managers and Internal Audit."/>
  if(!analysis) return <>
    <PageTitle title="Excel reconciliation"/>
    <Panel><Empty title="Could not read the reference workbooks" detail="No import was attempted. Check the demo package and reload."/></Panel>
  </>
  const manager=actor==='manager'
  const batch=state.importBatch
  const committed=batch?.stage==='Committed'
  const hashes=[analysis.ceoHash,analysis.integratedHash]
  const {checks,mismatches,sheets}=analysis
  const rows=committed?state.findings:analysis.rows
  const changed=batch&&(batch.hashes.length!==2||batch.hashes.some((value,i)=>value!==hashes[i])
    ||batch.rows!==rows.length||batch.checks!==checks)
  const conflicts=rows.filter(row=>row.disposition==='Conflict')
  const tracker=rows.filter(row=>row.source==='ceo'&&['Conflict','Calculated'].includes(row.disposition))
  const blocked=busy||changed||mismatches.length>0||fileCheck==='checking'||fileCheck==='invalid'
  async function checkFiles(files:File[]){
    if(!files.length) return
    setFileCheck('checking')
    try{setFileCheck(await exactPair(files)?'matched':'invalid')}catch{setFileCheck('invalid')}
  }
  async function save(type:'stage'|'commit'){
    if(!manager||blocked||committed) return
    setReviewing(false)
    await run({type,hashes},type==='stage'?'Both workbooks staged. Review the findings before committing.':'Both workbooks committed as historical sources.')
  }
  function receipt(){
    const data={organisation:'Demo Broadcasting Corporation',demonstration:true,batch,
      sources:{'ceo.xlsx':hashes[0],'integrated.xlsx':hashes[1]},sheets,rows}
    download('Meridian-demo-reconciliation.json',new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  }
  return <div className="stack">
    <PageTitle title="Excel reconciliation"
      subtitle={manager?'Compare the two fictional workbooks and preserve the original values.':'Review the two fictional workbooks. Internal Audit has read-only access.'}
      actions={committed&&!changed?<Button onClick={receipt}><Download aria-hidden="true"/>Download receipt</Button>:
        manager&&!committed?<Button variant="primary" disabled={!!blocked} onClick={()=>batch?setReviewing(true):void save('stage')}>
          {batch?<><ArrowRight aria-hidden="true"/>Review import</>:<><Layers aria-hidden="true"/>Stage workbooks</>}
        </Button>:null}/>
    <Panel title="Source workbooks" subtitle={batch?batch.stage+' by '+(roster[batch.by]?.name??batch.by)+' · '+batch.date:'Both workbooks form one batch.'}
      actions={<Badge tone={committed?'good':'info'}>{batch?.stage??'Preview'}</Badge>}>
      <div className="cols2">
        <Source name="ceo" hash={hashes[0]}/>
        <Source name="integrated" hash={hashes[1]}/>
      </div>
      <div className="spread import-meta">
        <div className="row"><Files size={16} aria-hidden="true"/>{sheets} sheets
          <Badge tone={mismatches.length?'danger':'good'}>{mismatches.length?mismatches.length+' failed checks':checks+' checks passed'}</Badge>
        </div>
        {manager&&!batch&&<div className="muted">{fileCheck==='matched'?'Both copies match the built-in workbooks.':fileCheck==='built-in'?'Using built-in workbooks.':''}</div>}
      </div>
      {manager&&!batch&&<details className="import-picker" open={fileCheck!=='built-in'?true:undefined}>
        <summary>Check local copies instead{fileCheck==='invalid'?' · Select both original files':''}</summary>
        <Field label="Check workbook copies" hint="Choose ceo.xlsx and integrated.xlsx together. Only exact copies of the demo files are accepted. Files stay on this device."
          error={fileCheck==='invalid'?'The pair could not be verified. Choose both unmodified demo files or return to the built-in workbooks.':undefined}>
          <input type="file" accept=".xlsx" multiple disabled={busy||fileCheck==='checking'} onChange={e=>{
            const files=Array.from(e.currentTarget.files??[])
            e.currentTarget.value=''
            void checkFiles(files)
          }}/>
        </Field>
        <div className="row" role="status">
          {fileCheck==='checking'?'Checking both workbooks…':fileCheck==='matched'?<Badge tone="good">Exact match</Badge>:null}
          {fileCheck!=='built-in'&&fileCheck!=='checking'&&<Button onClick={()=>setFileCheck('built-in')}>Use built-in workbooks</Button>}
        </div>
      </details>}
    </Panel>
    {changed&&<div className="error" role="alert">These workbooks differ from the recorded batch. Restore the corresponding demo version to review the receipt.</div>}
    {!!mismatches.length&&<div className="error" role="alert">Import paused. The workbook checks failed.
      <ul>{mismatches.map((item,i)=><li key={i}>{item}</li>)}</ul>
    </div>}
    {!changed&&<>
      {conflicts.length>0&&<div className="note import-summary">
        <div>
          <strong>{conflicts.length} conflicting source {conflicts.length===1?'record':'records'}</strong>
          <p className="small">The original figures stay separate. Working results and approved decisions remain unchanged.</p>
        </div>
        {tracker.map(row=><div key={row.sheet+row.cell}>
          <div className="small">{row.label}</div>
          <strong>{row.amount}</strong>
        </div>)}
      </div>}
      <ReconciliationRows rows={rows} committed={committed}/>
    </>}
    {manager&&reviewing&&batch?.stage==='Staged'&&<Drawer title="Review historical import" onClose={()=>setReviewing(false)}>
      <p>Commit both workbooks as one historical batch? The receipt will include {rows.length} selected records from the workbook comparison.</p>
      {conflicts.map((row,i)=><div key={i}>
        <strong>{row.label} · {row.amount}</strong>
        <div className="small muted">{row.sheet}!{row.cell}</div>
        <p className="small">{row.reason}</p>
      </div>)}
      <div className="note">The original values will be preserved. No rating, target or actual will be approved or replaced.</div>
      <div className="row">
        <Button variant="primary" disabled={!!blocked} onClick={()=>void save('commit')}>Confirm import</Button>
        <Button onClick={()=>setReviewing(false)}>Cancel</Button>
      </div>
    </Drawer>}
  </div>
}
