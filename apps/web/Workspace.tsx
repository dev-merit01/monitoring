'use client'
import { useState, useEffect, useRef } from 'react'
import {accountEmail} from '../../packages/shared/work-email'
import { Login, PageTitle, Panel } from '../../packages/ui'
import { type View } from '../../packages/shared'
import { canBoard } from '../../modules/matters/board'
import { activePack, canConfigure } from '../../modules/matters/config'
import { canReadMeetingPacks } from '../../modules/matters/meetings'
import ModuleShell, { menuEntries, modules } from './ModuleShell'
import {LandingDashboard, LandingSkeleton} from './LandingDashboard'
import Calendar from './CheckpointCalendar'
import {Strategic,Scorecards} from './Performance'
import {Reports,Settings} from './Governance'
import ActionQueue from './ActionQueue'
import MyMatters from './MyMatters'
import GovernanceDecisions from './GovernanceDecisions'
import Configuration from './Configuration'
import Board from './Board'
import PortfolioScreen from './Portfolio'
import {participates,oversight} from '../../modules/portfolio/workflow'
import Organisation from './Organisation'
import DepartmentReturns from './DepartmentReturns'
import { canUseReturns } from '../../modules/returns/workflow'
import { ApiError, type Body, type Endpoint, type Transport } from './transport'
import './module-shell.css'
import './hub-surfaces.css'
import {PilotProvider, usePilot} from './pilot/components'
import {ClipboardList, FileCheck2} from '../../packages/ui/icons'
import {Requests} from './pilot/views/Requests'
import {Workflow} from './pilot/views/Workflow'
import {Logs} from './pilot/views/Logs'
import {Executive} from './pilot/views/Executive'
import {Returns} from './pilot/views/Returns'
import {Queue} from './pilot/views/Queue'
import {BoardReports} from './pilot/views/Reports'
import {Settings as PilotSettings} from './pilot/views/Settings'
export type Run = (command: unknown, message?: string) => Promise<boolean>
export interface Screen extends View {
  requestError?:string
  busy: boolean
  run: Run
  go: (page: string, returnId?: string) => void
  returnId?: string
  page: string
  offline: boolean
}
export function Workspace({ transport }: { transport: Transport }) {
  const [view, set] = useState<View | null>(null),
    [phase, setPhase] = useState<'starting' | 'busy' | 'idle'>('starting')
  const [error, fail] = useState(''),
    [message, announce] = useState(''),
    [page, show] = useState('')
  const [rosterLogin,setRosterLogin]=useState(false)
  const [passwordOnlyLogin,setPasswordOnlyLogin]=useState(false)
  const [rosterActors,setRosterActors]=useState<string[]>([])
  const [targetUser,setTargetUser]=useState('')
  const busy = phase !== 'idle',
    inFlight = useRef(false)
  const [queueSearch,setQueueSearch]=useState('')
  const [returnId, setReturnId] = useState<string>()
  const restoreLocation = () => {
    const params=new URLSearchParams(location.protocol==='file:' && location.hash.startsWith('#?') ? location.hash.slice(2) : location.search)
    const tab=params.get('tab')
    if(location.hash.startsWith('#matter=')){show('board');setReturnId(undefined);return}
    show(tab==='projects'?'projects':tab==='matters'?'issues':params.get('view')??'')
    setReturnId(params.get('record')??undefined)
  }
  useEffect(()=>{
    restoreLocation()
    window.addEventListener('popstate',restoreLocation)
    return ()=>window.removeEventListener('popstate',restoreLocation)
  },[])
  const go = (p: string, id?: string) => {
    const url=new URL(location.href)
    if(url.protocol==='file:'&&url.hash.startsWith('#?'))url.search=url.hash.slice(1)
    if(p!=='board') url.hash=''
    url.searchParams.delete('tab')
    url.searchParams.delete('view')
    url.searchParams.delete('record')
    if(p==='projects'||p==='issues') url.searchParams.set('tab',p==='projects'?'projects':'matters')
    else if(p) url.searchParams.set('view',p)
    if(id) url.searchParams.set('record',id)
    if(url.protocol==='file:'){
      const query=url.search
      url.search=''
      if(query || url.hash.startsWith('#?')) url.hash=query
    }
    if(url.href!==location.href) history.pushState(null,'',url)
    setReturnId(id)
    show(p)
    fail('')
    announce('')
    window.scrollTo(0, 0)
  }
  async function request(path: Endpoint, body?: Body, done?: string) {
    if (inFlight.current) return false
    inFlight.current = true
    if (path !== 'state') setPhase('busy')
    fail('')
    announce('')
    try {
      const data = await transport.send(path, body)
      if (data && 'rosterLogin' in data) setRosterLogin(data.rosterLogin === true)
      if (data && 'rosterPasswordOnly' in data) setPasswordOnlyLogin(data.rosterPasswordOnly === true)
      if (data && 'rosterActors' in data && Array.isArray(data.rosterActors)) setRosterActors(data.rosterActors.filter((id):id is string=>typeof id==='string'))
      set(data)
      if (path==='login' && targetUser) {setTargetUser('');setQueueSearch('');go('')}
      else if(path==='state'||path==='login') restoreLocation()
      else if(path!=='command') go('')
      if (done) announce(done)
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        if (path !== 'login' || !targetUser) {set(null);show('')}
        if (path === 'login' && e.rosterLogin) setPasswordOnlyLogin(e.passwordOnlyLogin)
        if (path === 'state') {setRosterLogin(e.rosterLogin);setPasswordOnlyLogin(e.passwordOnlyLogin);return false}
      }
      if (e instanceof ApiError && e.status === 409) {
        try {
          set(await transport.send('state'))
        } catch {
          set(null)
        }
        fail(
          'This record changed. Review the latest values before trying again.',
        )
      } else fail(e instanceof Error ? e.message : 'Please try again.')
      return false
    } finally {
      inFlight.current = false
      setPhase('idle')
    }
  }
  useEffect(() => {
    void request('state')
  }, [transport])
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => announce(''), 4300)
    return () => clearTimeout(t)
  }, [message])
  useEffect(() => {
    if (!view?.actor || !['','welcome','my-work','action-queue'].includes(page) || transport.offline) return
    let active = true
    let reading = false
    async function refresh() {
      if (reading || inFlight.current || document.hidden) return
      reading = true
      try {
        const latest = await transport.send('state')
        if (active && !inFlight.current) {
          set(current => current && latest?.actor === current.actor && latest.revision >= current.revision ? latest : current)
        }
      } catch (e) {
        if (active && !inFlight.current) {
          if (e instanceof ApiError && e.status === 401) { set(null); setRosterLogin(e.rosterLogin);setPasswordOnlyLogin(e.passwordOnlyLogin) }
          else fail('Could not refresh assignments. The last loaded list is shown.')
        }
      } finally { reading = false }
    }
    void refresh()
    window.addEventListener('focus', refresh)
    const timer = window.setInterval(refresh, 30000)
    return () => { active = false; window.removeEventListener('focus', refresh); window.clearInterval(timer) }
  }, [page, transport, view?.actor])
  if (phase === 'starting')
    return <main aria-label="Opening workspace" aria-busy="true"><LandingSkeleton/></main>
  if (!view && transport.offline)
    return <main className="zbc-access"><button className="zbc-submit" onClick={()=>void request('login')}>Open demo workspace</button></main>
  if (!view || targetUser)
    return (
      <Login key={targetUser} initialUsername={accountEmail(targetUser,view?.state.governance?.staff.find(person=>person.id===targetUser))} onCancel={targetUser ? ()=>{setTargetUser('');fail('')} : undefined}
        rosterLogin={rosterLogin} passwordOnlyLogin={passwordOnlyLogin}
        onLogin={(password, otp, username) => void request('login', { password, otp, username })}
        error={error}
        busy={busy}
      />
    )
  const { actor, revision, state } = view
  const pages = menuEntries(
    activePack(state).name,
    canBoard(actor),
    canConfigure(actor),
    canReadMeetingPacks(actor),
    canUseReturns(actor),
    participates(actor),oversight(actor),
  )
  const active = ['checkpoint-calendar','pilot-requests','pilot-logs'].includes(page) ? page : (page==='issues' && pages.some(x=>x.id==='projects') ? 'issues' : pages.find((x) => x.id === page)?.id) || 'welcome'
  const run: Run = (command, text = 'Changes saved.') =>
    request('command', { command, revision, actor }, text)
  const screen: Screen = {
    ...view,
    requestError:error,
    page: active,
    go,
    returnId,
    run,
    busy,
    offline: transport.offline,
  }
  return <PilotProvider key={actor} actor={actor}><AuthenticatedShell screen={screen} pages={pages} queueSearch={queueSearch} setQueueSearch={setQueueSearch} rosterLogin={rosterLogin} rosterActors={rosterActors} signInAs={id=>{setTargetUser(id);fail('')}} switchTo={actor=>void request('switch',{actor})} logout={()=>void request('logout')} reset={()=>{transport.reset?.();void request('state')}} ephemeral={!!transport.ephemeral?.()} message={message} error={error}/></PilotProvider>
}

function AuthenticatedShell({screen,pages,queueSearch,setQueueSearch,rosterLogin,rosterActors,signInAs,switchTo,logout,reset,ephemeral,message,error}: {screen:Screen;pages:ReturnType<typeof menuEntries>; queueSearch:string;setQueueSearch:(v:string)=>void;rosterLogin:boolean;rosterActors:string[];signInAs:(id:string)=>void;switchTo:(id:string)=>void;logout:()=>void;reset:()=>void;ephemeral:boolean;message:string;error:string}) {
  const [pilot,setPilot]=useState(false)
  useEffect(()=>{const sync=()=>setPilot(new URLSearchParams(location.protocol==='file:'&&location.hash.startsWith('#?')?location.hash.slice(2):location.search).get('pilot')==='1');sync();window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync)},[])
  const {notices,state:pilotState,reset:resetMock}=usePilot()
  const {actor,page:active,returnId,busy,go,offline}=screen
  const usePilotView=pilot&&!returnId
  useEffect(()=>{if(!pilot&&!new URLSearchParams(location.protocol==='file:'&&location.hash.startsWith('#?')?location.hash.slice(2):location.search).has('pilot')&&['pilot-requests','pilot-logs'].includes(active))go(active==='pilot-requests'?'action-queue':'settings')},[pilot,active])
  function switchPilot(next:boolean){
    setPilot(next)
    const url=new URL(location.href)
    if(url.protocol==='file:'&&url.hash.startsWith('#?'))url.search=url.hash.slice(1)
    if(next)url.searchParams.set('pilot','1')
    else url.searchParams.delete('pilot')
    if(url.protocol==='file:'){url.hash=url.search;url.search=''}
    history.replaceState(null,'',url)
    if(!next&&active==='pilot-requests')go('action-queue')
    if(!next&&active==='pilot-logs')go('settings')
    if(next&&returnId&&['action-queue','ceo-performance','indicators','reports','settings'].includes(active))go(active)
  }
  return (
    <ModuleShell
      {...screen}
      pages={pilot?[...pages,{id:'pilot-requests',label:'Central Requests',icon:ClipboardList},{id:'pilot-logs',label:'Workbook & Audit Logs',icon:FileCheck2}]:pages}
      onSearch={setQueueSearch}
      active={active==='issues'?'projects':active}
      busy={busy}
      offline={offline}
      go={go}
      rosterActors={rosterLogin ? rosterActors : undefined}
      signInAs={signInAs}
      switchTo={rosterLogin ? undefined : switchTo}
      logout={logout}
      reset={()=>{resetMock();reset()}}
      pilot={pilot}
      togglePilot={()=>switchPilot(!pilot)}
      pilotNotices={notices}
      pilotQueueCount={pilotState.returns.filter(r=>['Pending','Under review','With department head'].includes(r.status)).length}
    >
      {ephemeral && (
        <div className="notice">
          Browser storage is unavailable. Changes last until this tab closes.
        </div>
      )}
      {error && (
        <div role="alert" className="notice error">
          {error}
        </div>
      )}
      {message && (
        <div className="saved" role="status">
          {message}
        </div>
      )}
      {usePilotView&&active==='ceo-performance'?<Executive/>:usePilotView&&active==='indicators'?<Returns openReview={()=>go('action-queue')}/>:usePilotView&&active==='action-queue'?<Queue search={queueSearch} openOperations={()=>go('pilot-requests')}/>:usePilotView&&active==='reports'?<BoardReports openContext={()=>go('projects')}/>:usePilotView&&active==='settings'?<PilotSettings go={go} openConnected={()=>switchPilot(false)}/>:usePilotView&&active==='pilot-requests'?<Requests/>:usePilotView&&active==='pilot-logs'?<Logs/>:usePilotView&&active==='checkpoint-calendar'?<Workflow go={go}/>:active==='action-queue' && ['dashboard','reviews'].includes(returnId??'')?<LandingDashboard key={actor+returnId} x={screen} full/>:active==='action-queue'?<ActionQueue key={actor} {...screen} search={queueSearch}/>:<Content key={actor + active} {...screen} />}
    </ModuleShell>
  )
}
function Content(x: Screen) {
  if (x.page === 'welcome') return <LandingDashboard x={x}/>
  if(x.page==='settings')return <Settings x={x}/>
  if(x.page==='indicators')return <Strategic x={x}/>
  if(x.page==='ceo-performance')return <Scorecards x={x}/>
  if(x.page==='reports')return <Reports x={x}/>

  if (['projects','issues','work-overview'].includes(x.page)) return <PortfolioScreen key={x.page} {...x}/>
  if(x.page==='checkpoint-calendar') return <Calendar x={x}/>
  if (x.page === 'organisation') return <Organisation />
  if (x.page === 'returns') return <>
    {participates(x.actor) && <nav className="pf-dashboard-links" aria-label="Activities and issues shortcuts">
      {(['projects','matters'] as const).map(tab=>{
        const projects=tab==='projects'
        return <a key={tab} href={x.offline?'#?tab='+tab:'?tab='+tab} onClick={e=>{
          if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
          e.preventDefault()
          x.go(projects?'projects':'issues')
        }}><span>{projects?'Strategic projects':'Arising matters'}</span>
        <strong>{(projects?x.state.portfolio?.projects:x.state.portfolio?.issues)?.length??0}</strong></a>
      })}
    </nav>}
    <DepartmentReturns {...x} />
  </>
  if (x.page === 'board') return <Board {...x} />
  if (x.page === 'my-work') return <MyMatters {...x} />
  if (x.page === 'meetings') return <GovernanceDecisions x={x}/>
  if (x.page === 'configuration') return <Configuration {...x} />
  const planned = modules.find((m) => m.id === x.page && !m.available)
  if (planned)
    return (
      <PageTitle
        title={planned.name}
        subtitle={planned.description + ' Planned for a later module.'}
      />
    )
  return (
    <>
      <PageTitle title="My access" />
      <Panel title="No module assignments">
        <p>Your current role has no active module assignments.</p>
      </Panel>
    </>
  )
}
