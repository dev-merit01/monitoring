import {authorizeCommand} from "../../packages/shared/command-policy"
import {freezePeriods} from "../../packages/shared/performance"
import {refreshReminders} from "../../packages/shared/checkpoint-reminders"
import {logAuditEvent} from "../../packages/shared/audit-event"
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  activeState,
  Denied,
  identity,
  isHead,
  type State,
} from '../../packages/shared'
import { dispatch } from '../../packages/shared/work'
import {
  departmentHead,
  delegates,
  returnEscalationTargets,
  parseUpdate,
} from '../../modules/returns/workflow'

const handler = fileURLToPath(
  new URL('./department_returns.py', import.meta.url),
)
class PythonUnavailable extends Error {}

function execute(payload: object): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      'python3',
      ['-I', handler],
      {
        timeout: 5000,
        killSignal: 'SIGKILL',
        maxBuffer: 32 * 1024 * 1024,
        env: { NODE_ENV: process.env.NODE_ENV },
        encoding: 'utf8',
      },
      (error, stdout) =>
        error
          ? reject(new PythonUnavailable('Departmental service unavailable.'))
          : resolve(stdout),
    )
    child.stdin!.on('error', () =>
      reject(new PythonUnavailable('Departmental service unavailable.')),
    )
    child.stdin!.end(JSON.stringify(payload))
  })
}

export async function applyDepartmentUpdate(
  prior: State,
  actor: string,
  raw: unknown,
) {
  authorizeCommand(prior,actor,raw)
  const command = parseUpdate(raw)
  const state = structuredClone(activeState(prior))
  freezePeriods(state)
  const data = (state.reporting ??= { requests: [], reports: [] })
  const index =
    'id' in command ? data.requests.findIndex((r) => r.id === command.id) : -1
  const item = data.requests[index]
  const submitter = item?.attempts.at(-1)?.by
  const output = JSON.parse(
    await execute({
      actor,
      date: state.date,
      command,
      item: item ?? null,
      owner: item
        ? departmentHead(item.department).id
        : command.op === 'request'
          ? departmentHead(command.department).id
          : null,
      delegates: item
        ? Object.fromEntries(
            delegates(item.department).map((p) => [p.id, p.name]),
          )
        : {},
      contacts: item
        ? returnEscalationTargets(item,actor).map((p) => p.id)
        : [],
      managerDepartment: isHead(actor) ? identity(actor).dept : null,
      sameSubmitter:
        !!submitter && identity(submitter).person === identity(actor).person,
      number:
        (command.op === 'report' ? data.reports.length : data.requests.length) +
        1,
      requests:
        command.op === 'report'
          ? data.requests.filter((r) => r.period === command.period)
          : [],
    }),
  )
  if (output.denied) throw new Denied(output.denied)
  if (output.invalid) throw new Error(output.invalid)
  if (command.op === 'templates' && Array.isArray(output.record?.templates)) {
    data.templates = output.record.templates
    dispatch(state);refreshReminders(state);logAuditEvent(prior,state,actor,command)
    return state
  }
  if (!output.record?.id)
    throw new PythonUnavailable('Invalid departmental response.')
  if (command.op === 'report') data.reports.push(output.record)
  else if (command.op === 'request') data.requests.push(output.record)
  else data.requests[index] = output.record
  dispatch(state);refreshReminders(state);logAuditEvent(prior,state,actor,command)
  return state
}
