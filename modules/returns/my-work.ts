import { identity } from '../../packages/shared/identity'
import { currentEscalation, activeAssignments, canRespond, departmentHead, isME, type Update } from './workflow'

export function returnAssignments(requests: Update[], actor: string, today: string) {
  return requests.flatMap(request => {
    if (request.status === 'Verified') return []
    let task = ''
    let due = request.due
    const last = request.attempts.at(-1)
    if (canRespond(request, actor)) {
      const delegated = activeAssignments(request).find(a => a.assignee === actor)
      due = delegated?.due ?? due
      task = request.status === 'Returned' ? 'Correct response' : 'Submit results'
    } else if (request.status === 'Submitted' && isME(actor) && last && identity(last.by).person !== identity(actor).person) {
      task = 'Verify submission'
    } else if (request.status === 'Manager review' && actor === departmentHead(request.department).id && last && identity(last.by).person !== identity(actor).person) {
      task = 'Review submission'
    } else if (currentEscalation(request)?.recipient === actor) {
      task = 'Review escalation'
    } else if (actor === 'manager' && due < today && request.status !== 'Submitted') {
      task = 'Follow up on overdue response'
    }
    return task ? [{ id: request.id, reference: request.id, title: request.title, task, due, page: 'returns' as const }] : []
  })
}
