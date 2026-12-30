import type { Issue, Portfolio } from './workflow'
import { supervises } from './workflow'
const elapsed = (start: string, end: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86400000)
export const slaDeadline = (issue:Issue) =>
  Date.parse(issue.due+'T'+(issue.dueTime || '23:59')+':00+02:00')
export const pastSla = (issue:Issue,today:string,now=Date.now()) =>
  issue.due < today || (issue.due === today && !!issue.dueTime && now >= slaDeadline(issue))
export function issueMetrics(data: Portfolio, today: string) {
  const open = data.issues.filter((i) => i.status !== 'Resolved')
  const resolved = data.issues.filter((i) => i.resolved)
  return {
    open: open.length,
    overdue: open.filter((i) => pastSla(i,today)).length,
    escalated: open.filter((i) => i.escalatedTo).length,
    oldest: open.length
      ? Math.max(...open.map((i) => elapsed(i.opened, today)))
      : 0,
    resolutionDays: resolved.length
      ? Math.round(
          resolved.reduce((n, i) => n + elapsed(i.opened, i.resolved!), 0) /
            resolved.length,
        )
      : null,
    reopened: data.issues.filter((i) => i.reopens > 0).length,
  }
}
export function portfolioAssignments(d: Portfolio, actor: string) {
  const rows: {
    id: string
    reference: string
    title: string
    task: string
    due: string
    page: 'issues' | 'projects'
  }[] = []
  for (const i of d.issues) {
    if (i.status === 'Resolved') continue
    const task =
      i.status === 'Awaiting verification' &&
      actor !== i.owner &&
      supervises(actor, i.owner)
        ? 'Verify resolution'
        : i.escalatedTo === actor
          ? 'Review escalation'
          : i.owner === actor && i.status !== 'Awaiting verification'
            ? 'Resolve matter'
            : ''
    if (task)
      rows.push({
        id: i.id,
        reference: i.id,
        title: i.title,
        task,
        due: i.due,
        page: 'issues',
      })
  }
  for (const p of d.projects) {
    if (p.status === 'Proposed' && p.sponsor === actor)
      rows.push({
        id: p.id,
        reference: p.id,
        title: p.title,
        task: 'Decide proposal',
        due: p.start,
        page: 'projects',
      })
    if (p.status !== 'Active') continue
    if (p.owner === actor)
      rows.push({
        id: p.id,
        reference: p.id,
        title: p.title,
        task: 'Manage project delivery',
        due: p.end,
        page: 'projects',
      })
    for (const m of p.milestones) {
      const task =
        m.status === 'Assigned' && m.owner === actor
          ? (m.returned?'Resubmit returned evidence':'Deliver milestone')
          : m.status === 'Submitted' &&
              m.owner !== actor &&
              actor==='manager'
            ? 'Verify milestone'
            : ''
      if (task)
        rows.push({
          id: m.id,
          reference: p.id,
          title: m.title,
          task,
          due: m.due,
          page: 'projects',
        })
    }
  }
  return rows
}
