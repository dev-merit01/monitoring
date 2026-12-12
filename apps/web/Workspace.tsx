'use client'
import {useState,useEffect,useRef} from 'react'
import {useForm} from 'react-hook-form'
import {Badge,Button,PageTitle,Panel,Shell,Login,Field,Empty,type NavSection} from '../../packages/ui'
import {canNote,canReadNotes,roster,type View} from '../../packages/shared'
import Registry from './Registry'
import Reconcile from './Reconcile'
import {canImport} from '../../packages/shared'
import Performance from './Performance'
import Scorecards from './Scorecards'
import Work from './Work'
import Board from './Board'
import Returns from './Returns'
import Drafts from './Drafts'
import {canReadDrafts} from '../../packages/shared/drafts'
import Strategy from './Strategy'
import {canBoard} from '../../packages/shared/board'
import {NotebookPen,ShieldCheck,LibraryBig,Sheet,ChartNoAxesCombined,Landmark,ClipboardList,FileChartColumn,Layers3,LayoutDashboard} from 'lucide-react'
import {ApiError,type Body,type Endpoint,type Transport} from './transport'
export type Run=(command:unknown,message?:string)=>Promise<boolean>
export interface Screen extends View {busy:boolean;run:Run;go:(page:string)=>void;page:string;offline:boolean}
export function Workspace({transport}:{transport:Transport}){
 const [view,set]=useState<View|null>(null),[phase,setPhase]=useState<'starting'|'busy'|'idle'>('starting')
 const [error,fail]=useState(''),[message,announce]=useState(''),[page,show]=useState('')
 const busy=phase!=='idle',inFlight=useRef(false)
 const go=(p:string)=>{show(p);fail('');announce('');window.scrollTo(0,0)}
 async function request(path:Endpoint,body?:Body,done?:string){
   if(inFlight.current)return false
   inFlight.current=true
   if(path!=='state')setPhase('busy')
   fail('');announce('')
   try{
    const data=await transport.send(path,body)
    set(data)
    if(path!=='command')go('')
    if(done)announce(done)
    return true
   }catch(e){
    if(e instanceof ApiError&&e.status===401){
     set(null);show('')
     if(path==='state')return false
    }
    if(e instanceof ApiError && e.status===409){
     try{set(await transport.send('state'))}catch{set(null)}
     fail('This record changed. Review the latest values before trying again.')
    }else fail(e instanceof Error?e.message:'Please try again.')
    return false
   }finally{inFlight.current=false;setPhase('idle')}
 }
 useEffect(()=>{void request('state')},[transport])
 useEffect(()=>{if(!message)return;const t=setTimeout(()=>announce(''),4300);return ()=>clearTimeout(t)},[message])
 if(phase==='starting')return <main className="loading">Opening the workspace…</main>
 if(!view)return <Login onLogin={(password,otp)=>void request('login',{password,otp})} error={error} busy={busy}/>
 const {actor,revision,state}=view
 const sections=nav(view)
 const pages=sections.flatMap(x=>x.items)
 const active=pages.find(x=>x.id===page)?.id||pages[0].id
 const run:Run=(command,text='Changes saved.')=>request('command',{command,revision,actor},text)
 const screen:Screen={...view,page:active,go,run,busy,offline:transport.offline}
 return <Shell offline={transport.offline} onReset={()=>{transport.reset?.();void request('state')}} sections={sections} active={active} persona={actor} identities={Object.values(roster)} busy={busy} onNavigate={go} onPersona={actor=>void request('switch',{actor})} onLogout={()=>void request('logout')} context={<strong>Q2 2026 <span className="muted small"> · {state.date}</span></strong>} actions={<Badge tone="info">{transport.offline?'Rehearsal':'Demo'}</Badge>}>
  {transport.ephemeral?.()&&<div className="notice">Browser storage is unavailable. Changes last only until you close this tab.</div>}
  {error&&<div role="alert" className="notice error">{error}</div>}
  {message&&<div className="saved" role="status">{message}</div>}
  <Content key={actor+active} {...screen}/>
 </Shell>
}
function nav(v:View):NavSection[]{
 const {actor,state}=v
 type Items=NavSection['items'][number][]
 const primary:Items=[],performance:Items=[],data:Items=[]
 const decision=['manager','reviewer','auditor','executive'].includes(actor)
 if(decision)primary.push({id:'overview',label:actor==='executive'?'Performance':'Reporting cycle',icon:LayoutDashboard})
 if(!['admin','external'].includes(actor))primary.push({id:'work',label:'My work',icon:ClipboardList})
 if(state.measures.length)primary.push({id:'returns',label:'Department returns',icon:FileChartColumn})
 if(canBoard(actor))primary.push({id:'board',label:'Board business',icon:Landmark})
 if(state.lines.length)performance.push({id:'scores',label:'Performance contracts',icon:ChartNoAxesCombined})
 if(state.measures.some(m=>m.level.startsWith('SP')))performance.push({id:'strategy',label:'Strategic Plan',icon:Layers3})
 if(canReadDrafts(actor))performance.push({id:'drafts',label:'Draft reports',icon:FileChartColumn})
 if(state.measures.length)data.push({id:'registry',label:'Indicator register',icon:LibraryBig})
 if(canImport(actor))data.push({id:'imports',label:'Excel reconciliation',icon:Sheet})
 if(canReadNotes(actor))data.push({id:'notes',label:'Field notes',icon:NotebookPen})
 if(!primary.length)primary.push({id:'access',label:'My access',icon:ShieldCheck})
 if(['member','secretary','chair'].includes(actor))primary.sort((a,b)=>Number(b.id==='board')-Number(a.id==='board'))
 if(['ceo','moderator','consultant'].includes(actor)&&performance.length)primary.unshift(performance.shift()!)
 return [{label:'Workspace',items:primary},{label:'Performance',items:performance},{label:'Records',items:data}]
}
function Content(x:Screen){
 if(x.page==='overview')return <Performance {...x}/>
 if(x.page==='work')return <Work {...x}/>
 if(x.page==='returns')return <Returns {...x}/>
 if(x.page==='board')return <Board {...x}/>
 if(x.page==='scores')return <Scorecards {...x}/>
 if(x.page==='drafts')return <Drafts {...x}/>
 if(x.page==='strategy')return <Strategy {...x}/>
 if(x.page==='registry')return <Registry {...x}/>
 if(x.page==='imports')return <Reconcile {...x}/>
 if(x.page==='notes')return <Notes {...x}/>
 const u=roster[x.actor]
 return <><PageTitle title="My access"/><Panel title={u.role}><div className="pad">Signed in as {u.name}. Department field notes are restricted.</div></Panel></>
}
function Notes({actor,state,busy,run}:Screen){
 const u=roster[actor]
 const {register,handleSubmit,reset}=useForm<{note:string}>()
 return <div className="stack">
  <PageTitle title="Field notes" subtitle={actor==='auditor'?'Review department and M&E observations. Read only.':u.dept==='Corporate'?'Review all departments. Corporate notes are visible to M&E and Internal Audit.':'Visible to your department, M&E and Internal Audit.'}/>
  {canNote(actor)&&<Panel title={u.dept+' observations'}><form className="pad stack" onSubmit={handleSubmit(async({note})=>{if(await run({type:'note',dept:u.dept,text:note},'Field note saved.'))reset()})}>
   <Field label="Observation" hint="Fictional information only. Use up to 600 characters."><textarea rows={3} required maxLength={600} {...register('note')}/></Field>
   <div><Button type="submit" variant="primary" disabled={busy}>Save note</Button></div>
  </form></Panel>}
  <Panel title="Recent notes" actions={<Badge>{state.notes.length}</Badge>}>
   {state.notes.length?state.notes.map((entry,i)=><div className="record" key={i}><div className="small muted">{entry.dept} · {roster[entry.author]?.name}</div><p>{entry.text}</p></div>):<Empty title="No observations yet" detail="New notes will appear here."/>}
  </Panel>
 </div>
}
