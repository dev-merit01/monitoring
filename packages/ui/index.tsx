"use client"

import { cloneElement, useId, useRef, useState, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'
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

export function Drawer({title,children,onClose,className="",footer,kicker,subtitle}: {className?:string;footer?:ReactNode;kicker?:ReactNode;subtitle?:ReactNode;title:ReactNode;children:ReactNode;onClose:()=>void}) {
  const opener = useRef(typeof document !== 'undefined' ? document.activeElement : null)
  return <Dialog.Root open onOpenChange={open=>{if (!open) onClose()}}>
    <Dialog.Portal>
      <Dialog.Overlay className="overlay"/>
      <Dialog.Content className={'drawer '+className} aria-describedby={undefined}
        onEscapeKeyDown={event=>{
          const pop=document.querySelector<HTMLElement>('.pf-project-detail .pf-checkpoint-pop:popover-open')
          if(pop){event.preventDefault();pop.hidePopover()}
        }}
        onCloseAutoFocus={event=>{
          if(opener.current instanceof HTMLElement && opener.current.isConnected) {
            event.preventDefault()
            opener.current.focus()
          }
        }}>
        <div className="spread drawer-header">
          <div>{kicker}<Dialog.Title>{title}</Dialog.Title>{subtitle && <p>{subtitle}</p>}</div>
          <Dialog.Close className="btn btn-quiet icon-button" aria-label="Close"><X size={20} aria-hidden="true"/></Dialog.Close>
        </div>
        <div className="drawer-content stack">{children}</div>{footer && <footer className="pf-drawer-foot">{footer}</footer>}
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
