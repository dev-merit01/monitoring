"use client"

import { createPortal } from "react-dom"
import { createContext, useContext, cloneElement, useId, useRef, useState, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import {workEmail,workEmailSuffix} from '../shared/work-email'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle, CircleCheck, CircleAlert, CircleDashed, Info,
  LockKeyhole, User, Eye, EyeOff, KeyRound, X, type HubIcon
} from './icons'

export type Tone = 'neutral' | 'good' | 'warning' | 'danger' | 'info'
const statusIcons: Record<Tone, HubIcon> = {
  neutral: CircleDashed, good: CircleCheck, warning: AlertTriangle, danger: CircleAlert, info: Info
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

const FooterHost = createContext<HTMLElement|null>(null)
export function DialogActions({children}:{children:ReactNode}) {
  const host=useContext(FooterHost)
  return host ? createPortal(children,host) : <>{children}</>
}
export function Facts({rows}:{rows:[string,ReactNode][]}) {
  return <dl className="hub-facts">{rows.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
}
export function AuditEntry({actor,action,time,children}:{actor:string;action:string;time:string;children?:ReactNode}) {
  return <li className="hub-event"><span className="hub-initials" aria-hidden>{actor.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('')}</span>
    <div><strong>{actor}</strong> <span className="hub-decision">{action}</span><time>{time}</time>{children}</div></li>
}
export function Drawer({title,children,onClose,className="",footer,kicker,subtitle,status,wizard=false}: {
  className?:string;footer?:ReactNode;kicker?:ReactNode;subtitle?:ReactNode;status?:ReactNode;wizard?:boolean;
  title:ReactNode;children:ReactNode;onClose:()=>void
}) {
  const opener = useRef(typeof document !== 'undefined' ? document.activeElement : null)
  const panel=useRef<HTMLDivElement>(null)
  const [host,setHost]=useState<HTMLElement|null>(null)
  return <Dialog.Root open onOpenChange={open=>{if (!open) onClose()}}>
    <Dialog.Portal>
      <Dialog.Overlay className="overlay hub-backdrop"/>
      <Dialog.Content ref={panel} className={'drawer hub-dialog '+className} data-wizard={wizard||undefined} aria-describedby={undefined}
        onEscapeKeyDown={event=>{
          if(panel.current?.querySelector('.pf-choice-trigger[aria-expanded=true]')){event.preventDefault();return}
          const pop=panel.current?.querySelector<HTMLElement>('.pf-checkpoint-pop:popover-open')
          if(pop){event.preventDefault();pop.hidePopover()}
        }}
        onCloseAutoFocus={event=>{
          if(opener.current instanceof HTMLElement && opener.current.isConnected) {
            event.preventDefault()
            opener.current.focus()
          }
        }}>
        <header className="drawer-header">
          {(kicker||status)&&<div className="hub-meta">{kicker&&<div className="hub-ref">{kicker}</div>}{status}</div>}
          <Dialog.Title>{title}</Dialog.Title>{subtitle && <p>{subtitle}</p>}
          <Dialog.Close className="btn btn-quiet icon-button" aria-label="Close dialog"><X size={18}/></Dialog.Close>
        </header>
        <div className="drawer-content stack"><FooterHost.Provider value={host}>{children}</FooterHost.Provider></div>
        <footer className="hub-foot pf-drawer-foot">{footer??<Dialog.Close className="btn btn-secondary">Close</Dialog.Close>}<span className="hub-footer-slot" ref={setHost}/></footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

export function Login({onLogin,initialUsername,onCancel,busy=false,error,rosterLogin=false,passwordOnlyLogin=false}: {
  initialUsername?:string;onCancel?:()=>void;rosterLogin?:boolean;passwordOnlyLogin?:boolean;onLogin:(password:string,otp?:string,username?:string)=>void;busy?:boolean;error?:string
}) {
  const [visible, setVisible] = useState(false)
  const [mailbox,setMailbox] = useState(initialUsername?.split('@')[0] ?? '')
  return <main className="zbc-access">
    <form aria-label="Sign in" aria-busy={busy} onSubmit={event=>{
      event.preventDefault()
      if (busy) return
      const data = new FormData(event.currentTarget)
      const needsEmail = rosterLogin || passwordOnlyLogin
      const email = workEmail(mailbox)
      if (needsEmail && !email) {
        const input = event.currentTarget.elements.namedItem('username') as HTMLInputElement
        input.setCustomValidity('Enter the part before @zbc.co.zw, or your full ZBC work email.')
        input.reportValidity()
        return
      }
      onLogin(String(data.get('password')), passwordOnlyLogin ? undefined : String(data.get('otp')).trim(),
        needsEmail ? email : undefined)
    }}>
      <img src="/zbc-login.svg" alt="Zimbabwe Broadcasting Corporation"/>
      {(rosterLogin || passwordOnlyLogin) && <label><User aria-hidden="true"/><input aria-label="Work email" aria-describedby="work-domain" name="username" value={mailbox}
        onChange={event=>{
          const input=event.currentTarget
          input.setCustomValidity('')
          const value=input.value.trim()
          setMailbox(value.toLowerCase().endsWith(workEmailSuffix) ? value.slice(0,-workEmailSuffix.length) : value)
        }}
        placeholder="Work email" autoComplete="username" autoCapitalize="none" spellCheck={false} inputMode="email" maxLength={74} required/><span id="work-domain">{workEmailSuffix}</span></label>}
      <label><LockKeyhole aria-hidden="true"/><input aria-label="Password" type={visible?'text':'password'} name="password" placeholder="Password" autoComplete="current-password" maxLength={256} required/>
        <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff/>:<Eye/>}</button>
      </label>
      {!passwordOnlyLogin && <label><KeyRound aria-hidden="true"/><input aria-label="One-time code" name="otp" placeholder="Six-digit authenticator code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required/></label>}
      {error && <div className="error" role="alert">{error}</div>}
      <button className="zbc-submit" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
      {onCancel && <button type="button" disabled={busy} onClick={onCancel}>Cancel switch</button>}
      <details><summary>Forgot password?</summary>Contact your system administrator to recover access.</details>
    </form>
  </main>
}
