import { Badge, Button, Empty, PageTitle, Panel } from '../../packages/ui'
import type { Screen } from './Workspace'
import { openMatter } from './module-links'

export default function MyMatters({ state, actor, go }: Screen) {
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
  return (
    <div className="stack">
      <PageTitle
        title="My work"
        subtitle="Your assigned actions, verification requests and decisions."
      />
      <Panel
        title="Assigned to me"
        actions={<Badge>{assignments.length}</Badge>}
      >
        {!assignments.length ? (
          <Empty
            title="You’re up to date"
            detail="New assignments will appear here."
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
                {assignments.map((a) => (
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
      <div>
        <Button onClick={() => go('board')}>Open register</Button>
      </div>
    </div>
  )
}
