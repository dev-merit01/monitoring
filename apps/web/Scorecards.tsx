import {useState} from 'react'
import {Decimal} from 'decimal.js'
import {Badge,Button,Drawer,Field,PageTitle,Panel} from '../../packages/ui'
import {basisLabel,display,percent,PROPOSED,select,type Period,type Summary} from '../../packages/rules'
import {card,summarise,nextMark,assignee,canChallenge,type ScoreRow} from '../../packages/shared/scores'
import {roster,type Line} from '../../packages/shared'
import {amount} from './Registry'
import type {Screen} from './Workspace'

const periods:Record<Line['contract'],Period[]>={CEO:['Q2','Q1','Q3','Q4'],BC:['H1','FY']}
const labels={CEO:'CEO',BC:'Board Chair'}
const name={self:'self-rating',consultant:'consultant rating',agreed:'agreed rating',challenge:'response'}
const points=(s:Summary)=>s.score===null?'Not rated':display(s.score)+' / 6'
const value=(r:ScoreRow,v:string|null)=>amount(v,r.measure.unit)
const pair=(r:ScoreRow)=>value(r,r.result.actual)+' / '+value(r,r.result.target)
function progress(r:ScoreRow){
  const stage=nextMark(r)
  return stage?'Awaiting '+name[stage]:r.review
}

export default function Scorecards(x:Screen){
  const contracts=[...new Set(x.state.lines.map(l=>l.contract))]
  const [contract,setContract]=useState(contracts[0])
  const [p,setPeriod]=useState(periods[contract][0])
  const [chosen,pick]=useState('')
  const [view,show]=useState('Performance')
  const {rows,summary:s}=card(x.state,contract,p)
  const selected=rows.find(r=>r.key===chosen)
  const action=rows.filter(r=>{const stage=nextMark(r);return stage&&assignee(r,stage)===x.actor})
  const open=rows.filter(r=>r.issues.length>0)
  const variance=new Decimal(s.totalWeight).minus(100)
  const folded=view==='Ratings'
  return <div className="stack">
    <PageTitle title="Performance contracts" subtitle={labels[contract]+' · '+p+' 2026 · '+(p==='Q1'?'Closed reference':p==='H1'||p==='Q2'?'Provisional review':'Forward view')+' · Proposed rules'}
      actions={<>
        <select aria-label="Contract" value={contract} onChange={e=>{const c=e.target.value as Line['contract'];setContract(c);setPeriod(periods[c][0])}}>
          {contracts.map(c=><option key={c} value={c}>{labels[c]}</option>)}
        </select>
        <select aria-label="Contract period" value={p} onChange={e=>setPeriod(e.target.value as Period)}>{periods[contract].map(q=><option key={q}>{q}</option>)}</select>
      </>}/>
    {action.length>0&&<div className="notice spread">
      <strong>{action.length} {action.length===1?'rating needs':'ratings need'} your review</strong>
      <Button onClick={()=>pick(action[0].key)}>Review {action[0].id}</Button>
    </div>}
    <Panel title={<>Working score · {points(s)}</>} actions={<Badge tone={open.length?'warning':'info'}>{open.length} of {rows.length} lines with exceptions</Badge>}
       subtitle={'Agreed → Consultant → Self → System (provisional) · '+s.contribution+' contribution points'}>
      <div className="grid4">
        {([['Rated',s.ratedWeight,s.coverage,s.score],['Measured',s.measuredWeight,s.measuredCoverage,s.measuredScore],['Complete',s.completeWeight,s.completeCoverage,s.completeScore],['Formally verified',s.verifiedWeight,s.verifiedCoverage,s.verifiedScore]] as const).map(([label,weight,fraction,score])=>
          <div key={label}>
            <div className="small muted">{label} weight</div>
            <h2>{weight} / {s.totalWeight} <span className="muted small">· {percent(fraction,1)}</span></h2>
            <div className="small">{score===null?'Not rated':'Score '+display(score)+' / 6'}</div>
          </div>)}
      </div>
    </Panel>
    {!variance.isZero()&&<div className="note" role="note"><strong>Weight warning · {s.totalWeight} mapped points</strong> against a nominal 100 ({variance.gt(0)?'+':''}{variance.toString()}). Each signed line keeps its weight. Coverage uses {s.totalWeight} points.</div>}
    <Panel title="Contract lines" subtitle="Select an indicator to inspect its source, calculation and decisions."
      actions={<select aria-label="Line view" value={view} onChange={e=>show(e.target.value)}><option>Performance</option><option>Ratings</option><option>Evidence</option></select>}>
      <div className="table-wrap" role="region" aria-label="Contract lines" tabIndex={0}><table>
        <thead><tr>{['Indicator',...(folded?['System','Self','Consultant','Agreed','Basis','Contribution']:view==='Evidence'?['Claim','Assessment','Formal','Review']:['Actual / target','Attainment','Points','Rating','Basis','Review'])].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r=><tr key={r.key}>
          <td><button className="clickable" onClick={()=>pick(r.key)}>{r.measure.name}</button><div className="muted small">{r.id} · {r.section} · {r.measure.dept}</div></td>
          {folded?<>{[r.result.system,r.ratings.self,r.ratings.consultant,r.ratings.agreed].map((v,i)=><td key={i}>{v??'—'}</td>)}
            <td>{basisLabel(r.selected.basis)}</td><td>{display(r.selected.contribution)}</td></>:view==='Evidence'?<>
            <td>{r.claim}</td><td>{r.assessment}</td><td>{r.formal}</td><td>{progress(r)}</td></>:<>
            <td>{pair(r)}<div className="muted small">{r.measure.unit}</div></td>
            <td>{r.result.status}{r.result.stale&&' · stale'}</td><td>{r.weight}</td><td><strong>{r.selected.rating??'—'}</strong></td>
            <td>{basisLabel(r.selected.basis)}</td>
            <td>{progress(r)}{r.issues.length>0&&<div className="muted small">{r.issues[0]}</div>}</td></>}
        </tr>)}</tbody>
      </table></div>
    </Panel>
    <Panel title="Section weights" subtitle="Scores use rated points only. All lines count toward mapped weight.">
      <div className="table-wrap" role="region" aria-label="Section weights" tabIndex={0}><table>
      <thead><tr>{['Section','Mapped points','Rated points','Coverage','Contribution','Score'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{[...new Set(rows.map(r=>r.section))].sort().map(section=>{
        const lines=rows.filter(r=>r.section===section),part=summarise(lines)
        return <tr key={section}><td>{section} · {lines[0].group}</td><td>{part.totalWeight}</td><td>{part.ratedWeight}</td><td>{percent(part.coverage,1)}</td><td>{display(part.contribution)}</td><td>{points(part)}</td></tr>
      })}</tbody>
      </table></div>
      <p className="muted small">Each rated line contributes its weight × rating ÷ 100. The working score divides the sum of weight × rating by {s.ratedWeight} rated points{!s.score?' once at least one line is rated':''}. Subset scores include only rated lines in each subset.</p>
    </Panel>
    {selected&&<Details {...x} row={selected} close={()=>pick('')}/>}
  </div>
}

function Details({row:r,close,...x}:Screen&{row:ScoreRow;close:()=>void}){
  const {measure:m,ratings,selected,period:p,result}=r
  const stage=nextMark(r)
  const pending=stage&&assignee(r,stage)===x.actor?stage:canChallenge(r)&&x.actor===assignee(r,'challenge')?'challenge':null
  const [rating,rate]=useState(''),[reason,change]=useState('')
  const tracker=select(ratings,r.weight,'tracker')
  const prior=r.history.filter(m=>m.superseded)
  return <Drawer title={m.name} onClose={close}>
    <div className="row"><Badge tone="info">{labels[r.contract]} · {p} 2026</Badge><Badge>{r.id}</Badge><Badge>{m.dept}</Badge></div>
    <div className="cols2">
      <div><div className="muted small">Actual / target</div><h2>{pair(r)}</h2><div className="small">{m.unit} · {result.status}</div></div>
      <div><div className="muted small">Working rating</div><h2>{selected.rating??'—'} · {basisLabel(selected.basis)}</h2><div className="small">{progress(r)}</div></div>
    </div>
    {r.issues.length>0&&<div className="note">{r.issues.join(' · ')}</div>}
    <div className="record">
      <h3>Claim and evidence</h3><p>{r.claim}</p>
      <p>{r.source}</p><p>Assessment · {r.assessment}<br/>Formal verification · {r.formal}</p>
      {p==='H1'&&<p className="small">Q1 formal verification is unknown. A Q2 decision alone cannot verify the half year.</p>}
    </div>
    <div className="row">{(['System','Self','Consultant','Agreed'] as const).map((title,i)=><Badge key={title}>{title} · {[ratings.system,ratings.self,ratings.consultant,ratings.agreed][i]??'—'}</Badge>)}</div>
    {r.history.filter(m=>!m.superseded).map(mark=><div className="record" key={mark.ref}>
      <strong>{mark.by&&roster[mark.by].name} · {name[mark.stage]} {mark.rating}</strong>
      <p>{mark.reason}</p><p className="small muted">{mark.ref} · {mark.date} · Return v{mark.inputs?.revision} · Target v{mark.inputs?.version}</p>
    </div>)}
    {pending&&<form className="stack record" onSubmit={async e=>{
      e.preventDefault()
      const cmd={type:'rate',key:r.key,period:p,reason,...(pending==='challenge'?{challenge:true}:{rating:Number(rating)})}
      if(await x.run(cmd,'Decision recorded.')){rate('');change('')}
    }}>
      <h3>Record {name[pending]}</h3>
      {pending!=='challenge'&&<Field label="Rating"><select required value={rating} onChange={e=>rate(e.target.value)}><option value="">Choose a rating</option>{[1,2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></Field>}
      <Field label="Reason" hint={pending==='challenge'?'Explain your response to the consultant before moderation.':'Cite the evidence and explain any difference from the other ratings.'}><textarea value={reason} required maxLength={600} onChange={e=>change(e.target.value)}/></Field>
      <Button type="submit" variant="primary" disabled={x.busy||reason.trim().length<2||(pending!=='challenge'&&!rating)}>Record {name[pending]}</Button>
    </form>}
    <div className="record">
      <h3>Calculation · proposed rules</h3>
      <p>Signed annual target {value(r,r.signed)} · Register {value(r,m.annual)} · {m.unit}</p>
      <p>{m.aggregation} · {m.direction} is better · {result.complete?'Complete':'Incomplete'}</p>
      {['H1','FY'].includes(p)&&<p>{m.actuals.slice(0,p==='H1'?2:4).map((v,i)=>'Q'+(i+1)+' '+value(r,v)).join(' · ')}</p>}
      {result.stale&&<p>Stale observation from Q{result.observedQuarter}. No system rating.</p>}
      <p>Period allowance {value(r,result.alv)}{m.alv===null?' from a proposed annual default of 10%':''}. System rating {result.system??'unavailable'}.</p>
      <p className="small">For positive targets, 4 meets target. Favourable differences of 10% or 30% earn 5 or 6. A shortfall within the allowance earns 3, otherwise 2. A non-positive result against a positive Higher target earns 1.</p>
      <p>{selected.rating===null?'No contribution without a rating.':r.weight+' × '+selected.rating+' ÷ 100 = '+selected.contribution+' contribution points.'}</p>
      {r.contract==='CEO'&&<p className="small">With the older Agreed-only method the same line contributes {tracker.contribution??'no points until Agreed is recorded'}.</p>}
      <p className="small muted">Compared before rounding. Display uses half up. Rule version {PROPOSED.version}.</p>
    </div>
    <div className="record">
      <h3>Source trail</h3><p>Integrated workbook · Contract_Map row {r.row} · Indicator_Register row {m.row} · Ratings_Log key {r.key}|{p}.</p>
      <p className="small">The baseline comes from Quarterly_Return row {m.row}. Accepted revisions take precedence. Workbook ratings alone cannot establish a moderation decision.</p>
      {prior.map((mark,i)=><p key={i} className="small">{mark.ref} · {name[mark.stage]} {mark.rating} superseded {mark.superseded} · {mark.reason}</p>)}
    </div>
  </Drawer>
}
