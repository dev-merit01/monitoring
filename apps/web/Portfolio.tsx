import { useState, type ReactNode, type FormEvent } from 'react'
import {
  Badge,
  Button,
  Drawer,
  Empty,
  Field,
  PageTitle,
  Panel,
} from '../../packages/ui'
import { identity, roster } from '../../packages/shared'
import { EvidenceInput, EvidenceLink } from './Evidence'
import {
  portfolioToday,
  canAssign,
  canSponsor,
  emptyPortfolio,
  canWork,
  priorities,
  sources,
  supervises,
  type Issue,
  type Project,
} from '../../modules/portfolio/workflow'
import { issueMetrics } from '../../modules/portfolio/reporting'
import type { Screen } from './Workspace'
import { canBoard } from '../../modules/matters/board'
import { openMatter } from './module-links'
import './portfolio.css'

const people = Object.values(roster)
const label = (id: string) => identity(id).name
const personOptions = (ids: typeof people) =>
  ids.map((p) => ({ value: p.id, label: p.name + ' · ' + p.role }))
function Input({
  name,
  label,
  type = 'text',
  value = '',
  required = true,
}: {
  name: string
  label: string
  type?: string
  value?: string
  required?: boolean
}) {
  return (
    <Field label={label}>
      <input
        name={name}
        type={type}
        defaultValue={value}
        step={type === 'number' ? 'any' : undefined}
        required={required}
      />
    </Field>
  )
}
function Select({
  name,
  label,
  options,
}: {
  name: string
  label: string
  options: (string | { value: string; label: string })[]
}) {
  return (
    <Field label={label}>
      <select name={name} required defaultValue="">
        <option value="" disabled>
          Select…
        </option>
        {options.map((o) =>
          typeof o === 'string' ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </Field>
  )
}
function CommandForm({
  x,
  op,
  id,
  action,
  children,
  extra = {},
  after,
}: {
  x: Screen
  op: string
  id?: string
  action: string
  children?: ReactNode
  extra?: Record<string, string>
  after?: () => void
}) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const values: Record<string, string | number | File> = {}
    for (const [k, v] of new FormData(form)) {
      if (v instanceof File) {
        if (v.size) values[k] = v
        continue
      }
      values[k] = ['value', 'budget', 'baseline', 'target'].includes(k)
        ? Number(v)
        : String(v)
    }
    if (
      await x.run({
        type: 'portfolio',
        op,
        ...(id && { id }),
        ...values,
        ...extra,
      })
    ) {
      form.reset()
      after?.()
    }
  }
  return (
    <form className="pf-form" onSubmit={submit}>
      {children}
      <Button type="submit" variant="primary" disabled={x.busy}>
        {action}
      </Button>
    </form>
  )
}
function Stats({ values }: { values: [string, string | number][] }) {
  return (
    <dl className="register-summary pf-stats">
      {values.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
function History({ record }: { record: Issue | Project }) {
  return (
    <details>
      <summary>Record history ({record.history.length})</summary>
      <ol>
        {record.history
          .slice()
          .reverse()
          .map((h, n) => (
            <li key={n}>
              <strong>{h.action}</strong> · {h.date} · {label(h.by)} {h.note}{' '}
              <EvidenceLink file={h.file} />
            </li>
          ))}
      </ol>
    </details>
  )
}
function Action({
  x,
  record,
  op,
  title,
  extra,
  children,
}: {
  x: Screen
  record: Issue | Project
  op: string
  title: string
  extra?: Record<string, string>
  children?: ReactNode
}) {
  return (
    <details>
      <summary>{title}</summary>
      <CommandForm x={x} op={op} id={record.id} action={title} extra={extra}>
        {children}
        <Input
          name="note"
          label={
            op === 'submit' || op === 'deliver' || op === 'measure'
              ? 'Evidence reference and findings'
              : 'Decision or reason'
          }
        />
        {!x.offline && ['submit', 'deliver', 'measure'].includes(op) && (
          <EvidenceInput />
        )}
      </CommandForm>
    </details>
  )
}
function Proposal({
  x,
  sourceId,
  after,
}: {
  x: Screen
  sourceId?: string
  after: () => void
}) {
  const source =
    x.state.portfolio?.issues.find((i) => i.id === sourceId) ??
    x.state.matters.find((m) => m.id === sourceId)
  return (
    <CommandForm
      x={x}
      op="propose"
      action="Submit proposal"
      extra={sourceId ? { sourceId } : {}}
      after={after}
    >
      {source && <p>Originating matter · {source.id}</p>}
      <Input name="title" label="Project title" value={source?.title} />
      <Input
        name="scope"
        label="Scope and justification"
        value={
          source &&
          ('description' in source ? source.description : source.resolution)
        }
      />
      <Input name="output" label="Planned output" />
      <Input name="outcome" label="Intended outcome" />
      <Select
        name="owner"
        label="Project manager"
        options={personOptions(people.filter((p) => canAssign(x.actor, p.id)))}
      />
      <Select
        name="sponsor"
        label="Approving sponsor"
        options={personOptions(
          people.filter(
            (p) => p.person !== identity(x.actor).person && canSponsor(p.id),
          ),
        )}
      />
      <Input name="start" label="Start date" type="date" />
      <Input name="end" label="End date" type="date" />
      <Select name="currency" label="Currency" options={['USD', 'ZWG']} />
      <Input name="budget" label="Proposed budget" type="number" />
      <Input name="indicator" label="Outcome indicator" />
      <Input name="unit" label="Measurement unit" />
      <Input name="baseline" label="Baseline" type="number" />
      <Input name="target" label="Target" type="number" />
      <Input name="period" label="Reporting period" />
    </CommandForm>
  )
}
function RelatedActions({ x, id }: { x: Screen; id: string }) {
  const projects = (x.state.portfolio?.projects ?? []).filter(
    (p) => p.status === 'Active',
  )
  return (
    <>
      <Button onClick={() => x.go('projects', 'propose/' + id)}>
        Propose project
      </Button>
      {projects.length > 0 && (
        <details>
          <summary>Link to an existing project</summary>
          <CommandForm x={x} id={id} op="link" action="Link project">
            <Select
              name="projectId"
              label="Active project"
              options={projects.map((p) => ({ value: p.id, label: p.title }))}
            />
          </CommandForm>
        </details>
      )}
    </>
  )
}
export function BoardProjectLinks({ x, id }: { x: Screen; id: string }) {
  return (
    <section>
      <h3>Related projects</h3>
      {x.state.portfolio?.boardLinks
        .filter((l) => l.matter === id)
        .map((l) => (
          <Button key={l.project} onClick={() => x.go('projects', l.project)}>
            {l.project} ·{' '}
            {x.state.portfolio?.projects.find((p) => p.id === l.project)?.title}
          </Button>
        ))}
      {['manager', 'secretary'].includes(x.actor) && (
        <RelatedActions x={x} id={id} />
      )}
    </section>
  )
}
function IssueDetail({ x, i }: { x: Screen; i: Issue }) {
  const owner = x.actor === i.owner,
    review = supervises(x.actor, i.owner) && !owner
  const projectIds = Array.from(
    new Set([...i.proposals, ...(i.projectId ? [i.projectId] : [])]),
  )
  return (
    <>
      <Badge>{i.status}</Badge>
      <p>{i.description}</p>
      <dl className="pf-facts">
        {Object.entries({
          Source: i.source,
          Reference: i.reference || '—',
          Priority: i.priority,
          'Reported by': label(i.reporter),
          'Reported on': i.opened,
          Owner: label(i.owner),
          Due: i.due,
          'Escalated to': i.escalatedTo ? label(i.escalatedTo) : '—',
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {owner && i.status === 'Open' && (
        <Action x={x} record={i} op="start" title="Start work" />
      )}
      {owner && ['Open', 'In progress'].includes(i.status) && (
        <Action x={x} record={i} op="submit" title="Submit resolution" />
      )}
      {review && i.status === 'Awaiting verification' && (
        <>
          <Action x={x} record={i} op="resolve" title="Verify and resolve" />
          <Action x={x} record={i} op="return" title="Return for correction" />
        </>
      )}
      {review && i.status === 'Resolved' && (
        <Action x={x} record={i} op="reopen" title="Reopen matter" />
      )}
      {(owner || review || i.reporter === x.actor) &&
        i.status !== 'Resolved' && (
          <Action x={x} record={i} op="escalate" title="Escalate matter">
            <Select
              name="recipient"
              label="Escalate to"
              options={personOptions(
                people.filter(
                  (p) => p.id !== x.actor && supervises(p.id, i.owner),
                ),
              )}
            />
          </Action>
        )}
      <h3>Related projects</h3>
      {projectIds.map((id) => {
        const p = x.state.portfolio?.projects.find((p) => p.id === id)
        return (
          p && (
            <Button key={id} onClick={() => x.go('projects', id)}>
              {p.title} · {p.status}
            </Button>
          )
        )
      })}
      {(owner || review) && <RelatedActions x={x} id={i.id} />}
      <History record={i} />
    </>
  )
}
function ProjectDetail({ x, p }: { x: Screen; p: Project }) {
  const d = x.state.portfolio ?? emptyPortfolio(),
    active = p.status === 'Active',
    owner = p.owner === x.actor,
    sponsor = p.sponsor === x.actor
  const related = d.issues.filter(
    (i) => i.projectId === p.id || i.proposals.includes(p.id),
  )
  const links = d.boardLinks.filter((l) => l.project === p.id)
  return (
    <>
      <Badge>{p.status}</Badge>
      <p>{p.scope}</p>
      <dl className="pf-facts">
        {Object.entries({
          Sponsor: label(p.sponsor),
          'Project manager': label(p.owner),
          Period: p.start + ' – ' + p.end,
          'Planned output': p.output,
          'Intended outcome': p.outcome,
          Budget: p.currency + ' ' + p.budget.toLocaleString(),
          'Actual spend': p.currency + ' ' + p.spend.toLocaleString(),
          'Budget remaining':
            p.currency + ' ' + (p.budget - p.spend).toLocaleString(),
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {sponsor && p.status === 'Proposed' && (
        <>
          <Action x={x} record={p} op="approve" title="Approve proposal" />
          <Action x={x} record={p} op="reject" title="Reject proposal" />
        </>
      )}
      {active && owner && (
        <Action x={x} record={p} op="spend" title="Update actual spend">
          <Input
            name="value"
            label={'Cumulative spend (' + p.currency + ')'}
            type="number"
          />
        </Action>
      )}
      <h3>
        Milestones ·{' '}
        {p.milestones.filter((m) => m.status === 'Verified').length} of{' '}
        {p.milestones.length} verified
      </h3>
      {p.milestones.map((m) => (
        <section key={m.id} className="pf-item">
          <strong>{m.title}</strong>
          <p>
            {m.status} · {label(m.owner)} · {m.due}
          </p>
          {m.evidence && <p>{m.evidence}</p>}
          {active && m.status === 'Assigned' && m.owner === x.actor && (
            <Action
              x={x}
              record={p}
              op="deliver"
              extra={{ milestone: m.id }}
              title="Submit milestone"
            />
          )}
          {active &&
            m.status === 'Submitted' &&
            x.actor !== m.owner &&
            [p.sponsor, 'manager', 'reviewer'].includes(x.actor) && (
              <>
                <Action
                  x={x}
                  record={p}
                  op="verify"
                  extra={{ milestone: m.id }}
                  title="Verify milestone"
                />
                <Action
                  x={x}
                  record={p}
                  op="revise"
                  extra={{ milestone: m.id }}
                  title="Return milestone"
                />
              </>
            )}
        </section>
      ))}
      {active && owner && (
        <details>
          <summary>Add milestone</summary>
          <CommandForm x={x} op="milestone" id={p.id} action="Assign milestone">
            <Input name="title" label="Deliverable" />
            <Select
              name="owner"
              label="Assigned employee"
              options={personOptions(
                people.filter(
                  (v) =>
                    canWork(v.id) &&
                    (x.actor === 'manager' ||
                      v.id === x.actor ||
                      (v.dept !== 'Corporate' &&
                        v.dept === identity(x.actor).dept)),
                ),
              )}
            />
            <Input name="due" label="Due date" type="date" />
          </CommandForm>
        </details>
      )}
      {active &&
        sponsor &&
        p.milestones.length > 0 &&
        p.milestones.every((m) => m.status === 'Verified') && (
          <Action
            x={x}
            record={p}
            op="complete"
            title="Accept and complete project"
          />
        )}
      <h3>Outcome · {p.indicator}</h3>
      <p>
        {p.period} · Baseline {p.baseline} {p.unit} · Target {p.target} {p.unit}
      </p>
      {p.actuals.map((m, n) => (
        <p key={n}>
          {m.date} · {m.value} {p.unit} · {m.evidence}
        </p>
      ))}
      {(active || p.status === 'Completed') &&
        (owner || x.actor === 'reviewer') && (
          <Action
            x={x}
            record={p}
            op="measure"
            title="Record outcome measurement"
          >
            <Input
              name="value"
              label={'Measured value (' + p.unit + ')'}
              type="number"
            />
          </Action>
        )}
      <h3>Related matters ({related.length + links.length})</h3>
      {related.map((i) => (
        <Button key={i.id} onClick={() => x.go('issues', i.id)}>
          {i.id} · {i.title} · {i.status}
        </Button>
      ))}
      {links.map((l) => (
        <Button key={l.matter} onClick={() => openMatter(l.matter, x.go)}>
          {l.matter} · {x.state.matters.find((m) => m.id === l.matter)?.title}
        </Button>
      ))}
      <History record={p} />
    </>
  )
}
export default function PortfolioScreen(x: Screen) {
  const d = x.state.portfolio ?? emptyPortfolio(),
    projects = x.page === 'projects',
    stats = issueMetrics(d, portfolioToday())
  const [selected, select] = useState(x.returnId ?? ''),
    [query, search] = useState('')
  const i = d.issues.find((i) => i.id === selected),
    p = d.projects.find((p) => p.id === selected)
  const rows = (projects ? d.projects : d.issues).filter((r) =>
    (r.id + ' ' + r.title + ' ' + r.status + ' ' + label(r.owner))
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  const create = selected === 'new' || selected.startsWith('propose/')
  const issueStats: [string, number | string][] = [
    ['Open matters', stats.open],
    ['Overdue', stats.overdue],
    ['Escalated', stats.escalated],
    ['Oldest open (days)', stats.oldest],
    ['Avg. resolution (days)', stats.resolutionDays ?? '—'],
    ['Reopened', stats.reopened],
  ]
  const projectStats: [string, number][] = [
    ['Proposals', d.projects.filter((p) => p.status === 'Proposed').length],
    ['Active projects', d.projects.filter((p) => p.status === 'Active').length],
    ['Completed', d.projects.filter((p) => p.status === 'Completed').length],
    [
      'Verified milestones',
      d.projects
        .flatMap((p) => p.milestones)
        .filter((m) => m.status === 'Verified').length,
    ],
  ]
  if (x.page === 'work-overview')
    return (
      <div className="stack">
        <PageTitle title="Work management overview" />
        <Panel
          title="Operational matters"
          actions={
            <Button onClick={() => x.go('issues')}>
              Open matters register
            </Button>
          }
        >
          <Stats values={issueStats} />
          {d.issues
            .filter(
              (i) =>
                i.status !== 'Resolved' &&
                (i.escalatedTo || i.due < portfolioToday()),
            )
            .map((i) => (
              <Button key={i.id} onClick={() => x.go('issues', i.id)}>
                {i.id} · {i.title} ·{' '}
                {i.escalatedTo
                  ? 'Escalated to ' + label(i.escalatedTo)
                  : 'Overdue since ' + i.due}
              </Button>
            ))}
        </Panel>
        <Panel
          title="Project portfolio"
          actions={
            <Button onClick={() => x.go('projects')}>Open projects</Button>
          }
        >
          <Stats values={projectStats} />
          {d.projects
            .filter((p) => p.status === 'Active')
            .map((p) => (
              <Button key={p.id} onClick={() => x.go('projects', p.id)}>
                {p.id} · {p.title} · {p.currency}{' '}
                {(p.budget - p.spend).toLocaleString()} remaining ·{' '}
                {p.milestones.filter((m) => m.status === 'Verified').length}/
                {p.milestones.length} milestones verified
                {p.actuals.length > 0 &&
                  ' · ' +
                    p.indicator +
                    ': ' +
                    p.actuals.at(-1)!.value +
                    ' / ' +
                    p.target +
                    ' ' +
                    p.unit}
              </Button>
            ))}
        </Panel>
      </div>
    )
  return (
    <section className="stack">
      <PageTitle
        title={projects ? 'Projects' : 'Operational matters'}
        subtitle={
          projects
            ? 'Proposals, delivery and outcome measurement.'
            : 'Incidents, field findings and follow-ups.'
        }
        actions={
          <>
            {!projects && canBoard(x.actor) && (
              <Button onClick={() => x.go('board')}>Board resolutions</Button>
            )}
            {canWork(x.actor) && (
              <Button onClick={() => select('new')} variant="primary">
                {projects ? 'Propose project' : 'Report matter'}
              </Button>
            )}
          </>
        }
      />
      <Stats values={projects ? projectStats : issueStats} />
      <Panel title={projects ? 'Project register' : 'Matter register'}>
        <InputSearch value={query} change={search} />
        {rows.length ? (
          <ul className="pf-list">
            {rows.map((r) => (
              <li key={r.id}>
                <button onClick={() => select(r.id)}>
                  <span className="small muted">
                    {r.id} · {label(r.owner)}
                  </span>
                  <strong>{r.title}</strong>
                  <Badge>{r.status}</Badge>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            title={
              query
                ? 'No matching records'
                : projects
                  ? 'No projects in your workspace'
                  : 'No operational matters in your workspace'
            }
          />
        )}
      </Panel>
      {(create || i || p) && (
        <Drawer
          title={
            create
              ? projects
                ? 'Project proposal'
                : 'Report operational matter'
              : (p ?? i)!.title
          }
          onClose={() => select('')}
        >
          {x.requestError && <div role="alert">{x.requestError}</div>}
          {create && projects && (
            <Proposal
              x={x}
              sourceId={selected.split('/')[1]}
              after={() => select('')}
            />
          )}
          {create && !projects && (
            <CommandForm
              x={x}
              op="issue"
              action="Record matter"
              after={() => select('')}
            >
              <Input name="title" label="Matter title" />
              <Input name="description" label="Issue description" />
              <Select name="source" label="Source" options={[...sources]} />
              <Input
                name="reference"
                label="Source reference (required for meetings)"
                required={false}
              />
              <Select
                name="priority"
                label="Priority"
                options={[...priorities]}
              />
              <Select
                name="owner"
                label="Assigned owner"
                options={personOptions(
                  people.filter((p) => canAssign(x.actor, p.id)),
                )}
              />
              <Input name="due" label="Due date" type="date" />
            </CommandForm>
          )}
          {i && <IssueDetail x={x} i={i} />}{' '}
          {p && <ProjectDetail x={x} p={p} />}
        </Drawer>
      )}
    </section>
  )
}
function InputSearch({
  value,
  change,
}: {
  value: string
  change: (q: string) => void
}) {
  return (
    <Field label="Search register">
      <input
        type="search"
        value={value}
        onChange={(e) => change(e.target.value)}
        placeholder="Title, reference, owner or status"
      />
    </Field>
  )
}
