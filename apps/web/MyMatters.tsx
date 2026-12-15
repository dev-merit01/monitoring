import { useState } from 'react'
import { ArrowUpRight, ListChecks } from 'lucide-react'
import { Badge, Button, Empty, PageTitle, Panel } from '../../packages/ui'
import type { Screen } from './Workspace'
import { openMatter } from './module-links'

export default function MyMatters({ state, actor, go }: Screen) {
  const [overdueOnly, setOverdueOnly] = useState(false)
  const assignments = state.work.tasks
    .filter((t) => t.kind === 'board' && t.owner === actor)
    .flatMap((t) => {
      const rec = state.matters.find(
        (m) =>
          'board:' + m.id === t.id ||
          m.actions.some((a) => 'board:' + a.id === t.id),
      )
      return rec ? [{ ...t, matter: rec }] : []
    })
  const late = assignments.filter((a) => a.due < state.date)
  const visible = overdueOnly ? late : assignments
  return (
    <div className="stack">
      <PageTitle
        title="My work"
        actions={<Button onClick={() => go('board')}>Open register <ArrowUpRight size={15} aria-hidden /></Button>}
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
                  <th>Resolution</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <button
                        className="clickable"
                        onClick={() => openMatter(a.matter.id, go)}
                      >
                        {a.title}
                      </button>
                    </td>
                    <td>{a.matter.id}</td>
                    <td>
                      {a.due}{' '}
                      {a.due < state.date && (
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
