import {landingData,type LandingData} from './landing-dashboard'
import {authorizeCommand} from "./command-policy"
import {refreshReminders,type CheckpointReminder} from "./checkpoint-reminders"
import {logAuditEvent} from "./audit-event"
import {accountActive,actorRole,canPerformAction,allowed,checkpointNotices,emptyGov,govScope,governanceCommand,type Governance} from './governance'
import {saveKpi,measureKpi,mayReviewMeasurement,freezePeriods,serializeMetrics,reportingPeriods,type Metric,type PeriodSnapshot,type Measurement,type Period,type Kpi} from './performance'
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
  landing?:LandingData
  governance?:Governance
  reminderDay?: string
  checkpointReminders?: CheckpointReminder[]
  metricProjection?: Partial<Record<Period,Metric[]>>
  closedPeriods?: Partial<Record<Period,PeriodSnapshot>>
  measurements?: Measurement[]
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
    reminderDay:prior.reminderDay,checkpointReminders:prior.checkpointReminders,
    closedPeriods:prior.closedPeriods?{...prior.closedPeriods}:undefined, measurements:prior.measurements,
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
  check(accountActive(prior.governance??emptyGov(),actor))
  const state = activeState(prior)
  freezePeriods(state)
  const matters = boardScope(state, actor)
  const work=workScope(state,actor)
  const reminders=state.checkpointReminders?.filter(r=>r.recipient===actor && !r.closed)
  work.mail=[...(reminders??checkpointNotices(state,actor)),...work.mail]
  const g=state.governance??emptyGov()
  check(allowed(g,actor,"View"))
  const executive=actorRole(g,actor)==="Executive Viewer"
  const result:State=structuredClone({
    schemaVersion: 1,
    date: state.date,
    governance:govScope(state,actor),
    closedPeriods:state.closedPeriods, metricProjection:Object.fromEntries(reportingPeriods(state).map(period=>[period,serializeMetrics(state,period,actor)])),
    ...(state.performance && {performance:state.performance}),
    measurements:state.measurements?.filter(m=>!executive && (m.by===actor || mayReviewMeasurement(state,actor,m))).map(m=>({...m,allowed_actions:["read",...(!m.approved_by && !state.closedPeriods?.[m.period] && mayReviewMeasurement(state,actor,m)?["approve"]:[])]})),
    checkpointReminders:reminders,
    queue:executive?[]:visibleQueue(state,actor),
    matters,
    ...(!executive && state.portfolio && {portfolio:portfolioScope(state,actor)}),
    reporting: reportingScope(state, actor),
    work,
    configuration: configScope(
      state,
      actor,
      matters.map((m) => m.configVersion ?? 1),
    ),
    ...(!executive && readsMinutes(actor) && state.minutes && { minutes: state.minutes }),
    meetingPacks: executive?[]:meetingPackScope(state, actor),
  })
  const annotate=(value:unknown)=>{
    if(!value||typeof value!=="object")return;
    const record=value as Record<string,unknown>;
    if(typeof record.id==="string" && !record.allowed_actions)record.allowed_actions=["read"];
    // Configuration field definitions and immutable documents are data, not actionable records.
    for(const [key,item] of Object.entries(record)){
      if(!["changed_values","configuration","snapshot"].includes(key))annotate(item);
    }
  };
  result.landing=landingData(state,result,actor);
  annotate(result);
  return result;
}

const userCommands = ['governance','measurement','performanceKpi','queueDecision','portfolio', 'departmentUpdate', 'meetingMinutes', 'board', 'configuration', 'meetingPack', 'work'] as const
export function isUserCommand(type: unknown): type is (typeof userCommands)[number] {
  return userCommands.some(command => command === type)
}
export function apply(prior: State, actor: string, raw: unknown, attachment?: import('./evidence').EvidenceFile | import('./evidence').EvidenceFile[]): State {
  const type =
    raw && typeof raw === 'object' && 'type' in raw ? raw.type : undefined
  if (actor === 'worker') {
    check(type === 'dispatch' && Object.keys(raw as object).length === 1)
    const state = structuredClone(activeState(prior))
    freezePeriods(state); refreshReminders(state); dispatch(state)
    return state
  }
  identity(actor)
  authorizeCommand(prior,actor,raw)
  check(isUserCommand(type), 'Unavailable operation.')
  const state = structuredClone(activeState(prior))
  freezePeriods(state)
  switch (type) {
    case "measurement": measureKpi(state,actor,raw); break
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
  dispatch(state)
  refreshReminders(state)
  const command=raw as {type:string;op?:string;id?:string;milestone?:string}
  const file=Array.isArray(attachment)?attachment[0]:attachment
  const reference=command.milestone && state.portfolio?.projects.find(p=>p.id===command.id)?.history.slice().reverse().find(h=>h.milestones?.includes(command.milestone!))?.file?.digest
  logAuditEvent(prior,state,actor,command,file?.digest || reference || undefined)
  return state
}
