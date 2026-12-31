'use client'
import {queueItems} from '../../packages/shared/action-queue'
import {Portrait} from './PortfolioControls'
import { useEffect, useState, useRef, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  SidebarPanel,
  Briefcase,
  Search,
  SwitchUser,
  HelpCircle,
  LogOut,
  RotateCcw,
  ChevronDown,
  LayoutList,
  ListChecks,
  CalendarDays,
  Settings2,
  Target,
  ChartNoAxesColumn,
  SlidersHorizontal,
  FileCheck2,
  Bell,
  ClipboardList,
  UsersRound,
  X,
  type HubIcon,
} from '../../packages/ui/icons'
import { departmentLabel, roster, type View } from '../../packages/shared'
import { Button, Drawer } from '../../packages/ui'
import { registry, type ModuleManifest } from '../../packages/platform/manifest'
import catalog from '../../modules/catalog/index.json'
import { openMatter } from './module-links'
export const modules = registry(catalog)
const icons: Record<ModuleManifest['icon'], HubIcon> = {
  register: LayoutList,
  target: Target,
  chart: ChartNoAxesColumn,
  indicators: SlidersHorizontal,
  returns: FileCheck2,
  reminders: Bell,
  reports: ClipboardList,
  people: UsersRound,
}
export interface PageEntry {
  id: string
  label: string
  icon: HubIcon
  planned?: boolean
}
export function menuEntries(
  name: string,
  board: boolean,
  admin: boolean,
  meetings: boolean,
  returns: boolean,
  portfolio: boolean, overview: boolean,
): PageEntry[] {
  return [
    ...(board
      ? [
          { id: 'board', label: name === 'Matters Arising' ? 'Board register' : name, icon: LayoutList },
          { id: 'my-work', label: 'My work', icon: Briefcase },
        ]
      : []),
    ...(meetings
      ? [{ id: 'meetings', label: 'Meetings', icon: CalendarDays }]
      : []),
    ...(admin
      ? [
          {
            id: 'configuration',
            label: 'Configuration Studio',
            icon: Settings2,
          },
        ]
      : []),
    ...(returns ? [{ id: 'returns', label: 'Returns & Verification', icon: FileCheck2 }] : []),
    ...(!board && returns ? [{ id: 'my-work', label: 'My work', icon: Briefcase }] : []),
    ...(portfolio ? [{id:'projects',label:'Activities and Issues',icon:ListChecks}] : []),
    ...(portfolio && !board && !returns ? [{id:'my-work',label:'My work',icon:Briefcase}] : []),
    ...(overview ? [{id:'work-overview',label:'Work overview',icon:ChartNoAxesColumn}] : []),
    { id: 'organisation', label: 'ZBC organisation', icon: UsersRound },
    {id:'action-queue',label:'My Action Queue',icon:Briefcase},
    ...(!meetings?[{id:'meetings',label:'Meetings & Decisions',icon:CalendarDays}]:[]),
    {id:'settings',label:'Settings',icon:Settings2},
    ...(portfolio ? [{id:'checkpoint-calendar',label:'Checkpoint Calendar',icon:CalendarDays}] : []),
    ...modules
      .filter((m) => !m.available)
      .map((m) => ({
        id: m.id,
        label: ({indicators:'Strategic Pillars & KPIs','ceo-performance':'Executive Scorecards',reports:'Board & Audit Reports'} as Record<string,string>)[m.id] ?? m.name,
        icon: icons[m.icon],
        planned: !['indicators','ceo-performance','reports'].includes(m.id),
      })),
  ]
}
interface Props extends View {
  pages: PageEntry[]
  onSearch:(value:string)=>void
  active: string
  busy: boolean
  offline: boolean
  go: (id: string, record?:string) => void
  switchTo?: (id: string) => void
  rosterActors?: string[]
  signInAs: (id: string) => void
  reset?: () => void
  logout: () => void
  children: ReactNode
}
export default function ModuleShell({
  pages,
  onSearch,
  active,
  busy,
  offline,
  state,
  actor,
  go,
  switchTo,
  rosterActors,
  signInAs,
  reset,
  logout,
  children,
}: Props) {
  const [collapsed, collapse] = useState(false),
    [mobile, setMobile] = useState(false)
  const [dialog, setDialog] = useState<'search' | 'help' | 'account' | 'notifications' | null>(null),
    [query, search] = useState('')
  useEffect(()=>{onSearch(query)},[query,onSearch])
  useEffect(()=>{const clear=()=>search('');window.addEventListener('queue-clear-search',clear);return()=>window.removeEventListener('queue-clear-search',clear)},[])
  const main = useRef<HTMLElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null)
  const user = roster[actor]
  useEffect(() => {
    try {
      collapse(localStorage.getItem('meridian.sidebar.' + actor) === 'compact')
    } catch {}
    setTip(null)
  }, [actor])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setMobile(false)
        setTip(null)
        setDialog('search')
        requestAnimationFrame(() => {
          searchInput.current?.focus()
          searchInput.current?.select()
        })
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (!mobile) return
    const compact = window.matchMedia('(max-width: 767px)')
    const closeOnDesktop = () => {
      if (!compact.matches) setMobile(false)
    }
    compact.addEventListener('change', closeOnDesktop)
    return () => compact.removeEventListener('change', closeOnDesktop)
  }, [mobile])
  const toggle = () => {
    setTip(null)
    setDialog(null)
    const next = !collapsed
    collapse(next)
    try {
      localStorage.setItem(
        'meridian.sidebar.' + actor,
        next ? 'compact' : 'expanded',
      )
    } catch {}
  }
  function navigate(id: string) {
    if (location.hash.startsWith('#matter='))
      history.replaceState(null, '', location.pathname + location.search)
    setMobile(false)
    setTip(null)
    setDialog(null)
    go(id)
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    if (dialog !== 'account' && dialog !== 'search') return
    const closeOutside = (event: PointerEvent) => {
      const selector = dialog === 'account' ? '.shell-profile' : '.shell-search'
      if (event.target instanceof Element && !event.target.closest(selector)) setDialog(null)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [dialog])

  function showTip(target: EventTarget) {
    if (!collapsed || mobile || !(target instanceof Element)) return
    const link = target.closest('a, button')
    const label = link?.getAttribute('aria-label')
    if (!link || !label) {
      setTip(null)
      return
    }
    const bounds = link.getBoundingClientRect()
    setTip({ label, top: bounds.top + bounds.height / 2 })
  }

  const outstanding=queueItems(state,actor).filter(i=>i.owner===actor&&i.status!=='Completed').length
  const folded = collapsed && !mobile
  function navButton(p: PageEntry) {
    const Icon = p.icon
    if(p.id==='projects') return <a key={p.id} className="pf-nav-link" title={folded ? undefined : p.label}
      aria-label={p.label} aria-current={active===p.id?'page':undefined}
      href={offline?'#?tab=projects':'?tab=projects'}
      onClick={event=>{
        if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
        event.preventDefault()
        navigate(p.id)
      }}>
      <Icon size={17} aria-hidden="true"/>{!folded && <span>{p.label}</span>}
    </a>
    return (
      <button
        type="button"
        key={p.id}
        title={folded ? undefined : p.label}
        aria-label={p.id==='action-queue' && !folded ? undefined:p.label}
        aria-current={active === p.id ? 'page' : undefined}
        onClick={() => navigate(p.id)}
      >
        <Icon size={17} aria-hidden="true" />
        {!folded && (
          <>
            <span>{p.label}</span>
            {p.id==='action-queue' && <><i className="aq-dot"/><b className="aq-count">{' '}{outstanding}</b></>}
          </>
        )}
      </button>
    )
  }
  const testUsers = Object.values(roster).filter(p=>!rosterActors || rosterActors.includes(p.id))
  const persona = testUsers.length > 1 && (
    <label className="shell-test-switch" title="Switch test user">
      <SwitchUser size={16} aria-hidden="true"/>
      {!folded && <span>Switch test user</span>}
      <select aria-label={switchTo ? 'View as' : 'Switch test user'} value={actor} disabled={busy}
        onChange={e => {
          setDialog(null)
          setMobile(false)
          if (switchTo) switchTo(e.target.value)
          else signInAs(e.target.value)
        }}>
              {[...new Set(testUsers.map(p => departmentLabel(p.dept)))].map((unit) => (
                <optgroup key={unit} label={unit}>
                  {testUsers.filter(p => departmentLabel(p.dept) === unit).map(p => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
  )
  const nav = (
    <>
      <div className="shell-identity">
        {!folded && <img src="/zbc-login.svg" alt="Zimbabwe Broadcasting Corporation" />}
        {mobile ? (
          <button className="mod-icon" aria-label="Close navigation" onClick={() => setMobile(false)}>
            <X />
          </button>
        ) : (
          <button className="mod-icon shell-toggle" title={folded ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Toggle sidebar" aria-expanded={!collapsed} aria-controls="workspace-sidebar" onClick={toggle}>
            {folded && <img src="/zbc-login.svg" alt="" />}
            <SidebarPanel />
          </button>
        )}
      </div>
      <nav aria-label="Primary" onMouseOver={event => showTip(event.target)}
        onFocus={event => showTip(event.target)} onBlur={() => setTip(null)}
        onMouseLeave={() => setTip(null)} onScroll={() => setTip(null)}
        onKeyDown={event => { if (event.key === 'Escape') setTip(null) }}>
        {([
          ['Operations',[['projects','Activities & Issues'],['action-queue','My Action Queue'],['checkpoint-calendar','Checkpoint Calendar']]],
          ['Performance',[['indicators','Strategic Pillars & KPIs'],['ceo-performance','Executive Scorecards']]],
          ['Governance',[['reports','Board & Audit Reports'],['meetings','Meetings & Decisions'],['settings','Settings']]],
        ] as [string,string[][]][]).map(([group,entries])=>{
          const links=entries.flatMap(([id,label])=>{const p=pages.find(row=>row.id===id);return p?[{...p,label}]:[]})
          return links.length>0 && <div key={group}>{!folded&&<div className="shell-nav-heading">{group.toUpperCase()}</div>}{links.map(navButton)}</div>
        })}
      </nav>
      {folded && tip && <span className="shell-tip" aria-hidden="true" style={{ top: tip.top }}>{tip.label}</span>}
      {persona}
      <div className="shell-profile"
        onBlur={event => {
          if (dialog === 'account' && !event.currentTarget.contains(event.relatedTarget)) setDialog(null)
        }}
        onKeyDown={event => {
          if (event.key === 'Escape' && dialog === 'account') {
            event.preventDefault()
            setDialog(null)
            event.currentTarget.querySelector('button')?.focus()
          }
        }}>
        <button title="Account options" aria-expanded={dialog === 'account'}
          onClick={() => setDialog(dialog === 'account' ? null : 'account')}>
          <span className="mod-avatar"><Portrait id={actor}/></span>
          {!folded && <>
            <span className="mod-role"><b>{user.name}</b><small>{user.role}</small></span>
            <ChevronDown className="shell-account-chevron" size={13} />
          </>}
          <span className="sr-only">Account options</span>
        </button>
        {dialog === 'account' && (
          <div className="shell-account shell-popover" role="group" aria-label="Account options">
            <button onClick={() => { setMobile(false); setDialog('help') }}><HelpCircle size={16} />Help</button>
              <button className="shell-logout" disabled={busy} onClick={() => {
                setDialog(null)
                setMobile(false)
                logout()
              }}><LogOut size={16} />Sign out</button>
          </div>
        )}
      </div>
    </>
  )
  const notices=state.work.mail.filter(n=>n.recipient===actor && n.delivered && !n.closed)
  const returned=(state.portfolio?.projects??[]).flatMap(p=>p.milestones
    .filter(m=>m.owner===actor && m.returned && m.status==='Assigned')
    .map(m=>({project:p.id,m})))
  const [contractNotices,setContractNotices]=useState<{code:string;kind:string;due:string}[]>([])
  useEffect(()=>{let current=true;setContractNotices([]);fetch('/api/contracts/reminders').then(r=>r.ok?r.json():[]).then(n=>{if(current)setContractNotices(n)}).catch(()=>{});return()=>{current=false}},[actor,dialog])
  const noticeCount=notices.length+returned.length+contractNotices.length
  const countLabel = noticeCount > 99 ? '99+' : noticeCount
  const q = query.trim().toLowerCase()
  const [indicatorHit,setIndicatorHit]=useState<{code:string;name:string}|null>(null)
  useEffect(()=>{
    let current=true
    setIndicatorHit(null)
    if(dialog==='search' && /^[a-z]{2,8}[-.0-9a-z]+$/i.test(q)){
      fetch('/api/contracts/search?q='+encodeURIComponent(q)).then(r=>r.ok?r.json():[]).then(rows=>{
        if(current)setIndicatorHit(rows[0]??null)
      }).catch(()=>{})
    }
    return ()=>{current=false}
  },[dialog,q])
  const matchingPages = pages.filter(p => !p.planned && (
    p.label.toLowerCase().includes(q) || p.id === 'projects' && 'projects'.includes(q)
  ))
  const records = dialog === 'search' && q && pages.some(p => p.id === 'projects')
    ? [...(state.portfolio?.projects ?? []), ...(state.portfolio?.issues ?? [])]
        .filter(r => [r.id, r.title, roster[r.owner]?.name].some(v => v?.toLowerCase().includes(q)))
        .slice(0, 25)
    : []
  const hits = dialog !== 'search' ? [] : state.matters
    .filter((m) =>
      [
        m.id,
        m.title,
        m.resolution,
        m.meeting,
        ...m.actions.map((a) => a.title),
      ].some((t) => t.toLowerCase().includes(q)),
    )
    .slice(0, 25)
  return (
    <div className={'mod-app' + (collapsed ? ' mod-compact' : '')}>
      <a className="skip-link" href="#workspace-main">
        Skip to content
      </a>
      <header className="mod-header">
        <Dialog.Root open={mobile} onOpenChange={setMobile}>
          <Dialog.Trigger asChild>
            <button
              type="button"
              className="mod-icon mod-mobile"
              aria-label="Open navigation"
            >
              <img src="/zbc-login.svg" width="34" height="28" alt="" />
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="overlay" />
            <Dialog.Content
              className="mod-mobile-nav"
              aria-describedby={undefined}
            >
              <Dialog.Title className="sr-only">Navigation</Dialog.Title>
              {nav}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <form className="shell-search" role="search"
          onSubmit={event => {
            event.preventDefault()
            if (dialog === 'search') event.currentTarget.querySelector<HTMLButtonElement>('.shell-results button')?.click()
            else setDialog('search')
          }}
          onBlur={event => {
            if (dialog === 'search' && !event.currentTarget.contains(event.relatedTarget)) setDialog(null)
          }}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              event.preventDefault()
              searchInput.current?.focus()
              setDialog(null)
            }
          }}>
          <Search size={16} />
          <input ref={searchInput} aria-label="Search workspace" placeholder="Search workspace..."
            value={query} onFocus={() => setDialog('search')} onClick={() => setDialog('search')}
            onChange={event => { search(event.target.value); setDialog('search') }} />
          <kbd aria-hidden="true">⌘ K</kbd>
          {dialog === 'search' && active!=='action-queue' && (
            <div className="shell-results shell-popover">
              {indicatorHit&&<button type="button" onClick={()=>{setDialog(null);go('indicators',indicatorHit.code)}}>{indicatorHit.code} · {indicatorHit.name}</button>}
              {state.governance?.decisions.filter(d=>d.id.toLowerCase()===q).map(d=><button type="button" key={d.id} onClick={()=>{setDialog(null);go('meetings',d.id)}}>{d.id} · {d.title}</button>)}
              {records.filter(r=>r.id.toLowerCase()===q).map(r=><button type="button" key={r.id} onClick={()=>{setDialog(null);go('budget' in r?'projects':'issues',r.id)}}>{r.id} · {r.title}</button>)}
              {matchingPages.length > 0 && <h3>Pages</h3>}
              {matchingPages.map(p => (
                <button type="button" key={p.id} onClick={() => navigate(p.id)}>
                  <p.icon size={16} />{p.label}
                </button>
              ))}
              {records.length > 0 && <h3>Projects and arising matters</h3>}
              {records.filter(r=>r.id.toLowerCase()!==q).map(r => (
                <button type="button" key={r.id} onClick={() => {
                  setDialog(null)
                  go('budget' in r ? 'projects' : 'issues', r.id)
                }}><small>{r.id}</small> {r.title}</button>
              ))}
              {hits.length > 0 && <h3>Resolutions</h3>}
              {hits.map(m => (
                <button type="button" key={m.id} onClick={() => {
                  setDialog(null)
                  openMatter(m.id, go)
                }}><small>{m.id}</small> {m.title}</button>
              ))}
              {!indicatorHit && !state.governance?.decisions.some(d=>d.id.toLowerCase()===q) && !matchingPages.length && !records.length && !hits.length && <p role="status">No matches found.</p>}
            </div>
          )}
        </form>
        <button className="shell-bell mod-icon" onClick={() => setDialog('notifications')}>
          <Bell size={18} /><span className="sr-only">Notifications</span>
          {noticeCount > 0 && <span className="shell-count">{countLabel}</span>}
        </button>
      </header>
      <div className="mod-body">
        <aside id="workspace-sidebar" className="mod-sidebar" aria-label="Workspace">
          {!mobile && nav}
        </aside>
        <main
          id="workspace-main"
          tabIndex={-1}
          ref={main}
          aria-busy={busy}
          className="mod-main"
        >
          {children}
        </main>
      </div>
      {dialog==='notifications' && <Drawer title="Notifications" onClose={()=>setDialog(null)}>
        {returned.map(({project,m})=><section key={m.id}><strong>Evidence returned · {m.title}</strong><p>{m.returnReason}</p><Button onClick={()=>{setDialog(null);go('projects',project)}}>Open checkpoint</Button></section>)}
        {contractNotices.map(n=><section key={n.kind+n.code}><b>{n.code} · Quarterly {n.kind}</b><p>Due {n.due}</p><button onClick={()=>{setDialog(null);go("indicators",n.code)}}>Open indicator</button></section>)}
        {notices.map(n=><section key={n.key}><strong>{n.subject}</strong><p>{n.assignment} · Due {n.due}</p></section>)}{noticeCount===0 && <p>You have no outstanding notifications.</p>}
      </Drawer>}
      {dialog === 'help' && (
        <Drawer title="Workspace help" onClose={() => setDialog(null)}>
          <h3>Try a resolution from start to finish</h3>
          <p>Use the Board starter pack and a new resolution called “Review archive access”. Switch people using <strong>Switch test user</strong>. You can return to Help between steps.</p>
          <ol className="guide-steps">
            <li><strong>{roster.secretary.name} · Board Secretariat.</strong> Choose <b>Record matter</b> and describe the issue raised. Use “Broadcast oversight” for the meeting, “DEMO-07” for the minute and “Board only” for visibility. Record the decision to check the archive access list. Add an action called “Verify sample access records”, assign it to {roster.hr.name}, set a deadline and enter “Signed access list” as the means of verification. Save the resolution.</li>
            <li><strong>{roster.hr.name} · HR owner.</strong> Open <b>My work</b>, choose the assignment, then its action. Add a management comment, enter “SAMPLE-A” as the evidence reference, and choose <b>Submit proof</b>.</li>
            <li><strong>{roster.reviewer.name} · M&amp;E Officer.</strong> Find the resolution and select its action. Enter “Please supply the signed copy” and choose <b>Return action</b>. Switch back to {roster.hr.name} and resubmit with “SAMPLE-B”. As {roster.reviewer.name}, review the correction, add a comment and choose <b>Verify action</b>.</li>
            <li><strong>{roster.chair.name} · Board Chair.</strong> Open the <b>Decision queue</b>, choose the resolution and its action. Enter your closure decision and choose <b>Close resolution</b>. Return to the register to see <b>Closed</b>.</li>
            <li><strong>{roster.secretary.name} · Board Secretariat.</strong> Open <b>Meetings</b>, select “Broadcast oversight”, then <b>Capture snapshot</b>. Download the meeting record as PDF or Excel.</li>
          </ol>
          {offline && (
            <p>
              This rehearsal saves changes in this browser. Use fictional
              information only.
              <button onClick={()=>{if(confirm('Reset your fictional workspace and local changes?')) reset?.()}}><RotateCcw size={14}/> Reset demo</button>
            </p>
          )}
        </Drawer>
      )}
    </div>
  )
}
