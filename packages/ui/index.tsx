"use client"

import { cloneElement, useId, useRef, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle, CheckCircle2, CircleAlert, CircleDashed, Info,
  LockKeyhole, X, type LucideIcon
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

export function Login({onLogin,busy=false,error,testLogin=false}: {
  testLogin?:boolean;onLogin:(password:string,otp?:string,username?:string)=>void;busy?:boolean;error?:string
}) {
  return <main className="signin">
    <div className="signin-aside">
      <Brand/>
      <div className="signin-words">
        <div className="signin-label">Demo Broadcasting Corporation</div>
        <div className="signin-title">Monitoring &amp; Evaluation</div>
        <p>Track Board resolutions from assignment through verified closure.</p>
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
        onLogin(String(form.get('password')??''),testLogin ? undefined : String(form.get('otp')??'').trim(),testLogin ? String(form.get('username')??'').trim() : undefined)
      }}>
        <div><Badge tone="info">ZBC demonstration</Badge></div>
        <div>
          <h1>Presenter sign in</h1>
          <p className="muted">{testLogin ? 'Enter your demo username and password.' : 'Enter your password and authenticator code.'}</p>
        </div>
        {testLogin && <Field label="Username"><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={64}/></Field>}
        <Field label="Password"><input type="password" name="password" autoComplete="current-password" required maxLength={256}/></Field>
        {!testLogin && <Field label="One-time code" hint="Enter six digits from your authenticator.">
          <input type="text" name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required/>
        </Field>}
        {error && <div className="error" role="alert">{error}</div>}
        <Button variant="primary" type="submit" disabled={busy}>{busy?'Signing in…':'Sign in'}</Button>
        <div className="signin-note small muted"><LockKeyhole aria-hidden="true" size={16}/>Use fictional records only. No external correspondence.</div>
      </form>
    </div>
  </main>
}
