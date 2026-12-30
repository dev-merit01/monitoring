import {seedActivities} from '../../modules/portfolio/demo'
import {presentationSeed} from '../../modules/returns/presentation'
import {
  activeState,
  apply,
  project,
  initialActor,
  ensure,
  identity,
  type View,
} from '../../packages/shared'
export type Endpoint = 'state' | 'login' | 'logout' | 'switch' | 'command'
export type Body = {
  actor?: string
  password?: string
  username?: string
  otp?: string
  revision?: number
  command?: unknown
}
export interface Transport {
  offline: boolean
  send: (path: Endpoint, body?: Body) => Promise<View | null>
  reset?: () => void
  ephemeral?: () => boolean
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public passwordOnlyLogin = false,
    public rosterLogin = false,
  ) {
    super(message)
  }
}
export const remote: Transport = {
  offline: false,
  async send(path, body) {
    const upload = path==='command' ? body?.command as {type?:string;file?:File;meeting?:string;date?:string;audience?:string} : undefined
    const submission = body?.command as {type?: string; op?: string; file?: File; files?:File[]} | undefined
    if (path === 'command' && submission && ['issue','submit','deliver','measure','submitProgress','decisionEvidence'].includes(submission.op??'') && submission.file instanceof File && submission.file.size) {
      const {file, files, ...command} = submission
      const form = new FormData()
      for(const attachment of files??[file])form.append('file',attachment)
      form.append('envelope', JSON.stringify({...body, command}))
      const res = await fetch('/api/evidence', {method:'POST', credentials:'same-origin', body:form})
      const result = await res.json().catch(() => null)
      if (!res.ok) throw new ApiError(result?.error || 'Upload failed. Please try again.', res.status)
      return result
    }
    const file=upload?.type==='uploadMinutes' ? upload.file : undefined
    const endpoint=file && upload ? 'minutes-file?'+new URLSearchParams({
      meeting:upload.meeting ?? '',date:upload.date ?? '',audience:upload.audience ?? '',name:file.name,revision:String(body?.revision)
    }) : path
    const result = await fetch('/api/' + endpoint, {
      method: path === 'state' ? 'GET' : 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': file ? 'application/octet-stream' : 'application/json' },
      body: path === 'state' ? undefined : file ?? JSON.stringify(body ?? {}),
    })
    if (result.status === 204) return null
    const json = await result.json().catch(() => null)
    if (!result.ok)
      throw new ApiError(
        json?.error || 'The service could not complete this request.',
        result.status,
        json?.testLogin === true || json?.rosterPasswordOnly === true,
        json?.rosterLogin === true,
      )
    return json
  },
}
export function portable(): Transport {
  const key = 'meridian.matters.v1'
  const legacyKey = 'meridian.draft-2026.v3.4'
  let saved: View = { state: presentationSeed(), revision: 0, actor: initialActor }
  let temporary = false
  let signedOut = false
  try { signedOut = sessionStorage.getItem(key+'.signedOut') === '1' } catch {}
  let blocked = false
  function save() {
    if (blocked) return
    try {
      localStorage.setItem(key, JSON.stringify(saved))
    } catch {
      temporary = true
    }
  }
  try {
    const previous =
      localStorage.getItem(key) ?? localStorage.getItem(legacyKey)
    if (previous !== null) {
      const prior = JSON.parse(previous) as View
      ensure(
        Number.isSafeInteger(prior.revision) && prior.revision >= 0,
        'Invalid saved revision.',
      )
      identity(prior.actor)
      const state = seedActivities(activeState(prior.state))
      project(state, prior.actor)
      saved = { revision: prior.revision, actor: prior.actor, state }
    }
    save()
  } catch {
    // Leave corrupt or future-version saves intact. A reset is the only
    // explicit action that permits replacement of an unreadable save.
    blocked = true
    temporary = true
  }
  return {
    offline: true,
    ephemeral: () => temporary,
    reset() {
      blocked = false
      temporary = false
      saved = { state: presentationSeed(), actor: initialActor, revision: 0 }
      save()
    },
    async send(path, body) {
      if (path === 'logout' || path === 'login') {
        signedOut = path === 'logout'
        try { if (signedOut) sessionStorage.setItem(key+'.signedOut','1'); else sessionStorage.removeItem(key+'.signedOut') } catch {}
      }
      if (signedOut) return null
      if (path === 'switch' && body?.actor) {
        project(saved.state, body.actor)
        saved.actor = body.actor
      }
      if (path === 'command') {
        if (body?.actor !== saved.actor || body?.revision !== saved.revision)
          throw new Error('Reload to use the latest version.')
        saved.state = apply(saved.state, saved.actor, body.command)
        saved.revision++
      }
      if (path !== 'state') save()
      return { ...saved, state: project(saved.state, saved.actor) }
    },
  }
}
