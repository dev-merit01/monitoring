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
  return structuredClone({
    schemaVersion: 1,
    date: state.date,
    matters,
    ...(state.portfolio && {portfolio:portfolioScope(state,actor)}),
    reporting: reportingScope(state, actor),
    work: workScope(state, actor),
    configuration: configScope(
      state,
      actor,
      matters.map((m) => m.configVersion ?? 1),
    ),
    ...(readsMinutes(actor) && state.minutes && { minutes: state.minutes }),
    meetingPacks: meetingPackScope(state, actor),
  })
}

const commands = {
  portfolio:portfolioCommand,
  departmentUpdate,
  meetingMinutes: sendMinutes,
  board: boardCommand,
  configuration: configure,
  meetingPack: captureMeetingPack,
  work: workCommand,
}
export function isUserCommand(type: unknown): type is keyof typeof commands {
  return typeof type === 'string' && Object.hasOwn(commands, type)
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
  if(type==='portfolio')portfolioCommand(state,actor,raw,attachment)
  else commands[type](state, actor, raw)
  dispatch(state)
  return state
}
