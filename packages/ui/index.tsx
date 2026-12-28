"use client"

import { cloneElement, useId, useRef, useState, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle, CheckCircle2, CircleAlert, CircleDashed, Info,
  LockKeyhole, User, Eye, EyeOff, KeyRound, X, type LucideIcon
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
    <span>ZBC M&amp;E Hub</span>
  </div>
}

export function Login({onLogin,busy=false,error,rosterLogin=false,passwordOnlyLogin=false}: {
  rosterLogin?:boolean;passwordOnlyLogin?:boolean;onLogin:(password:string,otp?:string,username?:string)=>void;busy?:boolean;error?:string
}) {
  const [visible, setVisible] = useState(false)
  return <main className="zbc-access">
    <form aria-label="Sign in" aria-busy={busy} onSubmit={event=>{
      event.preventDefault()
      if (busy) return
      const data = new FormData(event.currentTarget)
      onLogin(String(data.get('password')), passwordOnlyLogin ? undefined : String(data.get('otp')).trim(),
        (rosterLogin || passwordOnlyLogin) ? String(data.get('username')).trim() : undefined)
    }}>
      <img src="/zbc-login.svg" alt="Zimbabwe Broadcasting Corporation"/>
      {(rosterLogin || passwordOnlyLogin) && <label><User aria-hidden="true"/><input aria-label="Username" name="username" placeholder="Username" autoComplete="username" autoCapitalize="none" maxLength={64} required/></label>}
      <label><LockKeyhole aria-hidden="true"/><input aria-label="Password" type={visible?'text':'password'} name="password" placeholder="Password" autoComplete="current-password" maxLength={256} required/>
        <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff/>:<Eye/>}</button>
      </label>
      {!passwordOnlyLogin && <label><KeyRound aria-hidden="true"/><input aria-label="One-time code" name="otp" placeholder="Six-digit authenticator code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required/></label>}
      {error && <div className="error" role="alert">{error}</div>}
      <button className="zbc-submit" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
      <details><summary>Forgot password?</summary>Contact your system administrator to recover access.</details>
    </form>
  </main>
}
