"use client"

import { cloneElement, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle, CheckCircle2, ChevronDown, CircleAlert, CircleDashed, Info,
  LockKeyhole, LogOut, Menu, Monitor, RotateCcw, X, type LucideIcon
} from 'lucide-react'

export type Tone = 'neutral' | 'good' | 'warning' | 'danger' | 'info'
const statusIcons: Record<Tone, LucideIcon> = {
  neutral: CircleDashed, good: CheckCircle2, warning: AlertTriangle, danger: CircleAlert, info: Info
}

export function Badge({tone = 'neutral', children, className = ''}: {
  tone?: Tone; children: ReactNode; className?: string
}) {
  const Icon = statusIcons[tone]
  return <span className={`badge badge-${tone} ${className}`}><Icon size={14} aria-hidden="true"/>{children}</span>
}

export function Button({variant = 'secondary', type = 'button', className = '', ...props}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger'
}) {
  return <button type={type} className={`btn btn-${variant} ${className}`} {...props}/>
}

type LabelledChild = {id?: string;'aria-describedby'?: string; 'aria-invalid'?: boolean}
export function Field({label, hint, error, children, className=''}: {
  label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactElement<LabelledChild>; className?: string
}) {
  const generated = useId()
  const id = children.props.id || generated
  const description = [children.props['aria-describedby'], hint && id+'-hint', error && id+'-error'].filter(Boolean).join(' ')
  return <div className={'field '+className}>
    <label htmlFor={id}>{label}</label>
    {cloneElement(children,{id, 'aria-describedby': description || undefined, 'aria-invalid': error ? true : children.props['aria-invalid']})}
    {hint && <span id={id+'-hint'} className="muted small">{hint}</span>}
    {error && <span id={id+'-error'} className="error small" role="alert">{error}</span>}
  </div>
}

type HeadingProps = {title: ReactNode; subtitle?: ReactNode; actions?: ReactNode}
export function PageTitle({title,subtitle,actions}: HeadingProps) {
  return <div className="page-title spread">
    <div><h1>{title}</h1>{subtitle && <div className="page-subtitle">{subtitle}</div>}</div>
    {actions && <div className="row page-actions">{actions}</div>}
  </div>
}

export function Panel({title,subtitle,actions,children,className=''}: Partial<HeadingProps> & {
  children: ReactNode; className?: string
}) {
  return <section className={'panel '+className}>
    {(title || subtitle || actions) && <div className="panel-heading spread">
      <div>{title && <h2>{title}</h2>}{subtitle && <div className="muted small">{subtitle}</div>}</div>
      {actions && <div className="row">{actions}</div>}
    </div>}
    {children}
  </section>
}

export function Empty({title,detail,children}: {title: ReactNode;detail?: ReactNode;children?: ReactNode}) {
  return <div className="empty">
    <strong>{title}</strong>{detail && <div className="muted small">{detail}</div>}{children}
  </div>
}

export function Drawer({title,children,onClose}: {title:ReactNode;children:ReactNode;onClose:()=>void}) {
  const opener = useRef(typeof document !== 'undefined' ? document.activeElement : null)
  return <Dialog.Root open onOpenChange={open=>{if (!open) onClose()}}>
    <Dialog.Portal>
      <Dialog.Overlay className="overlay"/>
      <Dialog.Content className="drawer" aria-describedby={undefined}
        onCloseAutoFocus={event=>{
          if(opener.current instanceof HTMLElement && opener.current.isConnected) {
            event.preventDefault()
            opener.current.focus()
          }
        }}>
        <div className="spread drawer-header">
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close className="btn btn-quiet icon-button" aria-label="Close"><X size={20} aria-hidden="true"/></Dialog.Close>
        </div>
        <div className="drawer-content stack">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

function Brand() {
  return <div className="brand">
    <svg aria-hidden="true" width="39" height="36" viewBox="0 0 39 36" fill="none">
      <g stroke="currentColor" strokeWidth="4.3" strokeLinecap="round">
        <path d="M3 24V12M11 31V5M19 23V13"/>
        <path stroke="#43dbc2" d="M27 31V5M35 24V12"/>
      </g>
    </svg>
    <span>Meridian</span>
  </div>
}

export function Login({onLogin,busy=false,error}: {
  onLogin:(password:string,otp:string)=>void;busy?:boolean;error?:string
}) {
  return <main className="signin">
    <div className="signin-aside">
      <Brand/>
      <div className="signin-words">
        <div className="signin-label">Demo Broadcasting Corporation</div>
        <div className="signin-title">Monitoring &amp; Evaluation</div>
        <p>Report results, review evidence and track Board decisions.</p>
      </div>
      <svg className="signal" aria-hidden="true" viewBox="0 0 640 340" fill="none" preserveAspectRatio="xMidYMax slice">
        {Array.from({length:30},(_,i)=><path key={i}
          d={`M-10 ${120+i*8} C 240 ${320+i*3}, 315 ${-120+i*7}, 660 ${120+i*9}`}
          stroke="#59dfcf" opacity={0.14+i*0.009} strokeWidth="1.2"/>)}
      </svg>
    </div>
    <div className="signin-content">
      <form className="signin-form stack" aria-busy={busy} onSubmit={event=>{
        event.preventDefault()
        if(busy) return
        const form=new FormData(event.currentTarget)
        onLogin(String(form.get('password')??''),String(form.get('otp')??'').trim())
      }}>
        <div><Badge tone="info">Local demonstration</Badge></div>
        <div>
          <h1>Presenter sign in</h1>
          <p className="muted">Use the credentials for this local workspace.</p>
        </div>
        <Field label="Password"><input type="password" name="password" autoComplete="current-password" required maxLength={256}/></Field>
        <Field label="One-time code" hint="Enter six digits from your authenticator.">
          <input type="text" name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required/>
        </Field>
        {error && <div className="error" role="alert">{error}</div>}
        <Button variant="primary" type="submit" disabled={busy}>{busy?'Signing in…':'Sign in'}</Button>
        <div className="signin-note small muted"><LockKeyhole aria-hidden="true" size={16}/>Use fictional records only. No external correspondence.</div>
      </form>
    </div>
  </main>
}

export interface Identity {id:string;name:string;role:string}
export interface NavSection {label:string;items:readonly {id:string;label:string;icon:LucideIcon;count?:number}[]}
export interface ShellProps {
  sections:readonly NavSection[]
  active:string
  onNavigate:(id:string)=>void
  identities:readonly Identity[]
  persona:string
  onPersona:(id:string)=>void
  onLogout:()=>void
  offline?:boolean
  onReset?:()=>void
  busy?:boolean
  context?:ReactNode
  actions?:ReactNode
  children:ReactNode
}

export function Shell({
  active,sections,identities,persona,onPersona,onNavigate,onLogout,offline=false,onReset,busy=false,context,actions,children
}:ShellProps) {
  const [open, setOpen]=useState(false)
  const content = useRef<HTMLElement>(null)
  const navigated = useRef(false)
  const identity = identities.find(i=>i.id===persona)
  const initials = identity?.name.split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase()
  function navigate(id:string) {
    navigated.current=true
    if(open) setOpen(false)
    onNavigate(id)
    if(!open) {
      navigated.current=false
      content.current?.focus({preventScroll:true})
    }
    window.scrollTo({top:0})
  }
  useEffect(()=>{
    if(!open) return
    const mq=window.matchMedia('(min-width: 901px)')
    const resize=()=>{ if(mq.matches) setOpen(false) }
    mq.addEventListener('change',resize)
    return ()=>mq.removeEventListener('change',resize)
  },[open])
  const navigation=<div className="rail">
    <div className="rail-header">
      <div className="spread"><Brand/>{open && <button type="button" aria-label="Close navigation" className="nav-dismiss" onClick={()=>setOpen(false)}><X aria-hidden="true"/></button>}</div>
      <div className="org">Demo Broadcasting Corporation</div>
    </div>
    <nav aria-label="Primary" className="main-nav">
      {sections.filter(section=>section.items.length).map(section=>
        <div key={section.label} className="nav-group">
          {section.label && <div className="nav-label">{section.label}</div>}
          {section.items.map(({id,label,icon:Icon,count})=>
            <button key={id} type="button" aria-current={active===id?'page':undefined} onClick={()=>navigate(id)}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true"/>
              <span>{label}</span>
              {count !== undefined && count>0 && <span className="nav-count">{count}</span>}
            </button>)}
        </div>)}
    </nav>
    <div className="rail-footer">
      <div className="rail-mode"><Monitor size={16} aria-hidden="true"/>{offline?'Browser rehearsal':'Local demonstration'}</div>
      <div className="rail-description">{offline?'Use one trusted device. No access controls.':'Fictional records only. All mail stays local.'}</div>
      {offline && onReset && <button type="button" disabled={busy} onClick={()=>{
        if(window.confirm('Reset this rehearsal? Your local changes will be removed.')) {
          setOpen(false)
          onReset()
        }
      }}><RotateCcw size={16} aria-hidden="true"/>Reset demo</button>}
      {!offline && <button type="button" disabled={busy} onClick={onLogout}><LogOut size={16} aria-hidden="true"/>Sign out</button>}
    </div>
  </div>
  return <div className="workspace">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside aria-label="Workspace" className="desktop-rail">{navigation}</aside>
    <div className="shell-body">
      <header className="topline">
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger aria-label="Open navigation" className="btn btn-quiet icon-button menu-trigger">
            <Menu aria-hidden="true" size={22}/>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="overlay"/>
            <Dialog.Content className="mobile-nav" aria-describedby={undefined} onCloseAutoFocus={event=>{
              if(navigated.current) {
                event.preventDefault()
                content.current?.focus({preventScroll:true})
                navigated.current=false
              }
            }}>
              <Dialog.Title className="sr-only">Navigation</Dialog.Title>
              {navigation}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <div className="shell-context">{context}</div>
        {actions && <div className="shell-actions">{actions}</div>}
        <div className="persona">
          <span className="persona-initials" aria-hidden="true">{initials}</span>
          <div className="persona-text" aria-hidden="true">
            <strong>{identity?.name}</strong>
            <span>{identity?.role}</span>
          </div>
          <ChevronDown size={17} aria-hidden="true"/>
          <select aria-label="View as" value={persona} disabled={busy} title="View as a fictional participant" onChange={event=>onPersona(event.target.value)}>
            {identities.map(({id,name,role})=><option key={id} value={id}>{name} — {role}</option>)}
          </select>
        </div>
        <div className="compact-mode">{offline?'Browser rehearsal on one trusted device. No access controls.':'Local demonstration with fictional records.'}</div>
      </header>
      <main id="main-content" tabIndex={-1} ref={content} className="content" aria-busy={busy}>
        {children}
      </main>
    </div>
  </div>
}
