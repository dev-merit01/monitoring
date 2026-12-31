import {allowed,checkpointNotices,emptyGov,govScope,governanceCommand,type Governance} from './governance'
import {saveKpi,type Kpi} from './performance'
import {queueDecision,visibleQueue,type ActionItem} from './action-queue'
import {portfolioCommand,portfolioScope,type Portfolio} from '../../modules/portfolio/workflow'
import { readsMinutes, sendMinutes, type Minutes } from '../../modules/matters/minutes'
import { departmentUpdate, reportingScope, type Reporting } from '../../modules/returns/workflow'
import {
  captureMeetingPack,
  meetingPackScope,
  type MeetingPack,
} from '../../modules/matters/meetings'
import {
  configScope,
  configure,
  type Configuration,
} from '../../modules/matters/config'
import { check, ensure, identity } from './identity'
import { initialBoard, boardScope, boardCommand, type Matter } from '../../modules/matters/board'
import {
  initialWork,
  persistedWork,
  workScope,
  dispatch,
  workCommand,
  type Automation,
} from './work'

export * from './identity'
export interface State {
  governance?:Governance
  performance?: Kpi[]
  queue?: ActionItem[]
  portfolio?: Portfolio
  reporting?: Reporting
  schemaVersion: 1
  date: string
  matters: Matter[]
  work: Automation
  configuration?: Configuration
  minutes?: Minutes[]
  meetingPacks?: MeetingPack[]
  meetingDownloads?: {
    key: string
    version: number
    actor: string
    format: 'pdf' | 'xlsx'
    date: string
  }[]
}
export type View = { state: State; revision: number; actor: string }

export function seed(): State {
  const state: State = {
    schemaVersion: 1,
    date: '2026-07-08',
    matters: initialBoard(),
    work: initialWork(),
  }
  dispatch(state)
  return state
}

// Old database revisions remain in the audit chain. Use a positive list to
// materialise the active module on read and when writing a new revision.
export function activeState(prior: State): State {
  ensure(
    prior && (prior.schemaVersion === undefined || prior.schemaVersion === 1),
    'Unsupported workspace version.',
  )
  ensure(
    Array.isArray(prior.matters) &&
      Array.isArray(prior.work?.mail) &&
      Array.isArray(prior.work?.challenges) &&
      typeof prior.date === 'string',
    'Incomplete workspace record.',
  )
  return {
    schemaVersion: 1,
    date: prior.date,
    matters: prior.matters,
    ...(prior.governance && {governance:prior.governance}),
    ...(prior.performance && {performance:prior.performance}),
    ...(prior.queue && {queue:prior.queue}),
    ...(prior.portfolio && {portfolio:prior.portfolio}),
    ...(prior.reporting && { reporting: prior.reporting }),
    work: persistedWork(prior.work),
    ...(prior.configuration && { configuration: prior.configuration }),
    ...(prior.minutes && { minutes: prior.minutes }),
    ...(prior.meetingPacks && { meetingPacks: prior.meetingPacks }),
    ...(prior.meetingDownloads && { meetingDownloads: prior.meetingDownloads }),
  }
}

export function project(prior: State, actor: string): State {
  identity(actor)
  const state = activeState(prior)
  const matters = boardScope(state, actor)
  const work=workScope(state,actor)
  work.mail=[...checkpointNotices(state,actor),...work.mail]
  return structuredClone({
    schemaVersion: 1,
    date: state.date,
    governance:govScope(state,actor),
    ...(state.performance && {performance:state.performance}),
    queue:visibleQueue(state,actor),
    matters,
    ...(state.portfolio && {portfolio:portfolioScope(state,actor)}),
    reporting: reportingScope(state, actor),
    work,
    configuration: configScope(
      state,
      actor,
      matters.map((m) => m.configVersion ?? 1),
    ),
    ...(readsMinutes(actor) && state.minutes && { minutes: state.minutes }),
    meetingPacks: meetingPackScope(state, actor),
  })
}

const userCommands = ['governance','performanceKpi','queueDecision','portfolio', 'departmentUpdate', 'meetingMinutes', 'board', 'configuration', 'meetingPack', 'work'] as const
export function isUserCommand(type: unknown): type is (typeof userCommands)[number] {
  return userCommands.some(command => command === type)
}
export function apply(prior: State, actor: string, raw: unknown, attachment?: import('./evidence').EvidenceFile | import('./evidence').EvidenceFile[]): State {
  const type =
    raw && typeof raw === 'object' && 'type' in raw ? raw.type : undefined
  if (actor === 'worker') {
    check(type === 'dispatch' && Object.keys(raw as object).length === 1)
    const state = structuredClone(activeState(prior))
    dispatch(state)
    return state
  }
  identity(actor)
  check(isUserCommand(type), 'Unavailable operation.')
  const state = structuredClone(activeState(prior))
  switch (type) {
    case 'governance': governanceCommand(state,actor,raw,Array.isArray(attachment)?attachment[0]:attachment); break
    case 'performanceKpi': {
      saveKpi(state,actor,raw)
      const metric=(raw as {metric:{id:string;name:string}}).metric
      ;(state.governance??=emptyGov()).audit.unshift({action:'Scorecard Updated',at:new Date().toISOString(),by:actor,code:metric.id||state.performance!.at(-1)!.id,note:metric.name})
      break
    }
    case 'queueDecision': queueDecision(state,actor,raw); break
    case 'portfolio':
      // Governance can narrow verification access. The portfolio workflow still checks
      // the verifier's identity, independence and the checkpoint submission state.
      if(state.governance && (raw as {op?:string}).op==='verify')check(allowed(state.governance,actor,'Verify Checkpoints'))
      portfolioCommand(state, actor, raw, attachment)
      break
    case 'departmentUpdate': departmentUpdate(state, actor, raw); break
    case 'meetingMinutes': sendMinutes(state, actor, raw); break
    case 'board': boardCommand(state, actor, raw); break
    case 'configuration': configure(state, actor, raw); break
    case 'meetingPack': captureMeetingPack(state, actor, raw); break
    case 'work': workCommand(state, actor, raw); break
    default: throw new Error('Unavailable operation.')
  }
  const op=raw as {op?:string;id?:string;milestone?:string}
  if(type==='portfolio'&&op.op==='verify'||type==='governance'&&op.op==='queue'){
    const locate=(s:State)=>type==='portfolio'?s.portfolio?.projects.find(p=>p.id===op.id)?.milestones.find(m=>m.id===op.milestone):s.governance?.decisions.find(d=>d.id===op.id)
    const before=locate(prior),after=locate(state)
    if(JSON.stringify(before)!==JSON.stringify(after)){
      const g=state.governance??=emptyGov()
      g.audit.unshift({action:type==='portfolio'?'verifyCheckpoint':'pushResolutionToQueue',code:op.milestone??op.id!,by:actor,note:'',transaction_id:crypto.randomUUID(),actor_role_at_time:g.staff.find(p=>p.id===actor)?.role??identity(actor).role,at:new Date().toISOString(),zone:'Africa/Harare',before:structuredClone(before??null),after:structuredClone(after??null),evidence_ref:op.id})
    }
  }
  dispatch(state)
  return state
}
