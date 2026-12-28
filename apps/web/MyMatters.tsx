import {portfolioAssignments} from '../../modules/portfolio/reporting'
import {emptyPortfolio,portfolioToday} from '../../modules/portfolio/workflow'
import { useState } from 'react'
import { ArrowUpRight, ListChecks } from '../../packages/ui/icons'
import { Badge, Button, Empty, PageTitle, Panel } from '../../packages/ui'
import type { Screen } from './Workspace'
import { returnAssignments } from '../../modules/returns/my-work'
import { canBoard } from '../../modules/matters/board'
import { openMatter } from './module-links'

export default function MyMatters({ state, actor, go }: Screen) {
  const [overdueOnly, setOverdueOnly] = useState(false)
  const board = state.work.tasks
    .filter((t) => t.kind === 'board' && t.owner === actor)
    .flatMap((t) => {
      const rec = state.matters.find(
        (m) =>
          'board:' + m.id === t.id ||
          m.actions.some((a) => 'board:' + a.id === t.id),
      )
      return rec ? [{ ...t, reference: rec.id, action: rec.actions.find(a => 'board:' + a.id === t.id)?.id, task: 'Board resolution', page: 'board' as const }] : []
    })
  const assignments = [...board,...portfolioAssignments(state.portfolio??emptyPortfolio(),actor), ...returnAssignments(state.reporting?.requests ?? [], actor, state.date)]
    .sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title))
  const pastDue=(a:typeof assignments[number])=>a.due < (['projects','issues'].includes(a.page)?portfolioToday():state.date)
  const late = assignments.filter(pastDue)
  const visible = overdueOnly ? late : assignments
  return (
    <div className="stack">
      <PageTitle
        title="My work"
        actions={canBoard(actor) && <Button onClick={() => go('board')}>Open register <ArrowUpRight size={15} aria-hidden /></Button>}
        subtitle="Your assigned actions, verification requests and decisions."
      />
      <Panel
        title="Assigned to me"
      >
        <div className="work-switch" role="group" aria-label="Assignment filters">
          <button aria-pressed={!overdueOnly} onClick={() => setOverdueOnly(false)}>All assignments <span>{assignments.length}</span></button>
          <button aria-pressed={overdueOnly} onClick={() => setOverdueOnly(true)}>Overdue <span>{late.length}</span></button>
        </div>
        {!visible.length ? (
          <Empty
            title={<><ListChecks size={22} aria-hidden /> {overdueOnly ? 'No overdue assignments' : 'You’re up to date'}</>}
            detail={overdueOnly ? undefined : 'New assignments will appear here.'}
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Assignment</th>
                  <th>Reference</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <button
                        className="clickable"
                        onClick={() => a.page === 'board' ? openMatter(a.reference, go, a.action) : go(a.page,a.page==='returns'?a.id:a.reference)}
                      >
                        {a.title}
                      </button>
                      <div className="small muted">{a.task}</div>
                    </td>
                    <td>{a.reference}</td>
                    <td>
                      {a.due}{' '}
                      {pastDue(a) && (
                        <Badge tone="warning">Overdue</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

    </div>
  )
}
