'use client'
import { useEffect, useState, useRef, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  PanelLeft,
  Menu,
  Files,
  Search,
  ChevronsUpDown,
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
  type LucideIcon,
} from 'lucide-react'
import { departmentLabel, roster, type View } from '../../packages/shared'
import { Button, Drawer } from '../../packages/ui'
import { registry, type ModuleManifest } from '../../packages/platform/manifest'
import catalog from '../../modules/catalog/index.json'
import { openMatter } from './module-links'
export const modules = registry(catalog)
const icons: Record<ModuleManifest['icon'], LucideIcon> = {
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
  icon: LucideIcon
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
          { id: 'my-work', label: 'My work', icon: ListChecks },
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
    ...(!board && returns ? [{ id: 'my-work', label: 'My work', icon: ListChecks }] : []),
    ...(portfolio ? [{id:'projects',label:'Activities and Issues',icon:ClipboardList}] : []),
    ...(portfolio && !board && !returns ? [{id:'my-work',label:'My work',icon:ListChecks}] : []),
    ...(overview ? [{id:'work-overview',label:'Work overview',icon:ChartNoAxesColumn}] : []),
    { id: 'organisation', label: 'ZBC organisation', icon: UsersRound },
    ...modules
      .filter((m) => !m.available)
      .map((m) => ({
        id: m.id,
        label: m.name,
        icon: icons[m.icon],
        planned: true,
      })),
  ]
}
interface Props extends View {
  pages: PageEntry[]
  active: string
  busy: boolean
  offline: boolean
  go: (id: string, record?:string) => void
  switchTo?: (id: string) => void
  reset?: () => void
  logout: () => void
  children: ReactNode
}
export default function ModuleShell({
  pages,
  active,
  busy,
  offline,
  state,
  actor,
  go,
  switchTo,
  reset,
  logout,
  children,
}: Props) {
  const [collapsed, collapse] = useState(false),
    [mobile, setMobile] = useState(false),
    [planned, showPlanned] = useState(false)
  const [dialog, setDialog] = useState<'search' | 'help' | 'account' | 'notifications' | null>(null),
    [query, search] = useState('')
  const main = useRef<HTMLElement>(null)
  const page = pages.find((p) => p.id === active)!
  useEffect(() => {
    try {
      collapse(localStorage.getItem('meridian.sidebar.' + actor) === 'compact')
    } catch {}
  }, [actor])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setMobile(false)
        search('')
        setDialog((v) => (v === 'search' ? null : 'search'))
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (!mobile) return
    const compact = window.matchMedia('(max-width: 960px)')
    const closeOnDesktop = () => {
      if (!compact.matches) setMobile(false)
    }
    compact.addEventListener('change', closeOnDesktop)
    return () => compact.removeEventListener('change', closeOnDesktop)
  }, [mobile])
  const toggle = () => {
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
    setDialog(null)
    go(id)
    requestAnimationFrame(() => main.current?.focus())
  }
  const launchSearch = () => {
    search('')
    setDialog('search')
  }
  const launchHelp = () => {
    setMobile(false)
    setDialog('help')
  }
  const folded = collapsed && !mobile
  function navButton(p: PageEntry) {
    const Icon = p.icon
    if(p.id==='projects') return <a key={p.id} className="pf-nav-link" title={p.label}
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
        title={p.label}
        aria-label={p.label}
        aria-current={active === p.id ? 'page' : undefined}
        onClick={() => navigate(p.id)}
      >
        <Icon size={17} aria-hidden="true" />
        {!folded && (
          <>
            <span>{p.label}</span>
            {p.planned && <small>Soon</small>}
          </>
        )}
      </button>
    )
  }
  const nav = (
    <>
      <div className="shell-identity">
        <img src="/zbc-login.svg" alt="Zimbabwe Broadcasting Corporation"/>
        <button
          className="mod-icon mod-desktop"
          title="Toggle sidebar"
          aria-label="Toggle sidebar"
          aria-expanded={!collapsed}
          onClick={toggle}
        >
          <PanelLeft size={18} />
        </button>
        {mobile && <button className="mod-icon" aria-label="Close navigation" onClick={()=>setMobile(false)}><X size={18}/></button>}
      </div>
      <nav aria-label="Primary">
        {!folded && <div className="shell-nav-heading">Workspace</div>}

        {[...pages.filter(p=>p.id==='projects'), ...pages.filter(p=>p.id!=='projects')]
          .filter((p) => !p.planned && p.id !== 'configuration' && p.id !== 'board')
          .map(navButton)}
        <button
          type="button"
          className="mod-planned-toggle"
          aria-label="Planned modules"
          title="Planned modules"
          aria-expanded={planned}
          onClick={() => {
            if (folded) toggle()
            showPlanned(!planned)
          }}
        >
          <ChevronDown size={16} />
          {!folded && 'Planned modules'}
        </button>
        {planned && pages.filter((p) => p.planned).map(navButton)}
      </nav>
      <div className="shell-profile">
        <button title="Account options" aria-haspopup="dialog" onClick={()=>{setMobile(false);setDialog('account')}}>
          <span className="mod-avatar" aria-hidden="true">{roster[actor].name.split(' ').slice(0,2).map(n=>n[0]).join('')}</span>
          <span className="mod-role"><b>{roster[actor].name}</b><small>{roster[actor].role}</small></span>
          <ChevronDown className="shell-account-chevron" size={15} aria-hidden="true" />
          <span className="sr-only">Account options</span>
        </button>
        {switchTo && <label className="mod-persona shell-switch">            <ChevronsUpDown size={13} />
            <select
              aria-label="View as"
              value={actor}
              disabled={busy}
              onChange={(e) => {
                if (location.hash)
                  history.replaceState(
                    null,
                    '',
                    location.pathname + location.search,
                  )
                switchTo(e.target.value)
              }}
            >
              {[...new Set(Object.values(roster).map(p => departmentLabel(p.dept)))].map((unit) => (
                <optgroup key={unit} label={unit}>
                  {Object.values(roster).filter(p => departmentLabel(p.dept) === unit).map(p => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
                </optgroup>
              ))}
            </select>
</label>}
      </div>
    </>
  )
  const notices=state.work.mail.filter(n=>n.recipient===actor && n.delivered && !n.closed)
  const q = query.trim().toLowerCase()
  const hits = state.matters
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
        {collapsed && <button
          className="mod-icon mod-desktop"
          title="Toggle sidebar"
          aria-label="Toggle sidebar"
          aria-expanded={!collapsed}
          onClick={toggle}
        >
          <PanelLeft size={18} />
        </button>}
        <Dialog.Root open={mobile} onOpenChange={setMobile}>
          <Dialog.Trigger asChild>
            <button
              type="button"
              className="mod-icon mod-mobile"
              aria-label="Open navigation"
            >
              <Menu size={19} />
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
        <form className="shell-search" role="search" onSubmit={event=>{event.preventDefault();setDialog('search')}}>
          <Search size={17} aria-hidden="true"/>
          <input aria-label="Search workspace" placeholder="Search workspace..." value={dialog==='search'?'':query} onChange={event=>{search(event.target.value);setDialog('search')}}/>
          <kbd aria-hidden="true">⌘ K</kbd>
        </form>
        <button className="shell-bell mod-icon" aria-label="Notifications" onClick={()=>setDialog('notifications')}><Bell size={19}/></button>
      </header>
      <div className="mod-body">
        <aside className="mod-sidebar" aria-label="Workspace">
          {nav}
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
        {notices.length ? notices.map(n=><section key={n.key}><strong>{n.subject}</strong><p>{n.assignment} · Due {n.due}</p></section>) : <p>You have no outstanding notifications.</p>}
      </Drawer>}
      {dialog==='account' && <Drawer title="Account options" onClose={()=>setDialog(null)}>
                {pages.filter((p) => (p.id === 'configuration' || p.id === 'board')).map(p=><Button key={p.id} onClick={()=>navigate(p.id)}>{p.label}</Button>)}
        <button onClick={launchHelp} title="Help" aria-label="Help">
          <HelpCircle size={17} />
          {!folded && 'Help'}
        </button>
        {offline ? (
          <button
            aria-label="Reset demo"
            title="Reset demo"
            disabled={busy}
            onClick={() => {
              if (confirm('Reset your fictional workspace and local changes?'))
                reset?.()
            }}
          >
            <RotateCcw size={16} />
            {!folded && 'Reset demo'}
          </button>
        ) : (
          <button
            aria-label="Sign out"
            title="Sign out"
            disabled={busy}
            onClick={()=>{setDialog(null);logout()}}
          >
            <LogOut size={16} />
            {!folded && 'Sign out'}
          </button>
        )}

      </Drawer>}
      {dialog === 'search' && (
        <Drawer title="Search workspace" onClose={() => setDialog(null)}>
          <label className="field">
            Search pages, projects and matters
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Search by title, reference or owner"
            />
          </label>
          <h3>Pages</h3>
          {pages
            .filter((p) => !p.planned && p.label.toLowerCase().includes(q))
            .map((p) => (
              <Button key={p.id} onClick={() => navigate(p.id)}>
                {p.label}
              </Button>
            ))}
          {q && pages.some(p=>p.id==='projects') && <>
            <h3>Projects and arising matters</h3>
            {[...(state.portfolio?.projects??[]),...(state.portfolio?.issues??[])].filter(r=>
              [r.id,r.title,roster[r.owner]?.name].some(v=>v?.toLowerCase().includes(q))
            ).slice(0,25).map(r=><button key={r.id} className="mod-hit" onClick={()=>{
              setDialog(null)
              go('budget' in r?'projects':'issues',r.id)
            }}><small>{r.id}</small> {r.title}</button>)}
          </>}
          <h3>Resolutions</h3>
          {hits.length ? (
            hits.map((m) => (
              <button
                key={m.id}
                className="mod-hit"
                onClick={() => {
                  setDialog(null)
                  openMatter(m.id, go)
                }}
              >
                <small>{m.id}</small> {m.title}
              </button>
            ))
          ) : (
            <p>No matching resolutions in your scope.</p>
          )}
        </Drawer>
      )}
      {dialog === 'help' && (
        <Drawer title="Workspace help" onClose={() => setDialog(null)}>
          <h3>Try a resolution from start to finish</h3>
          <p>Use the Board starter pack and a new resolution called “Review archive access”. Switch people using <strong>View as</strong>. You can return to Help between steps.</p>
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
            </p>
          )}
        </Drawer>
      )}
    </div>
  )
}
