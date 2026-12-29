import { useState } from 'react'
import { Button, Empty } from '../../packages/ui'
import {
  FolderKanban,
  CircleCheck,
  Clock3,
  Flag,
  Search,
} from '../../packages/ui/icons'
import { identity } from '../../packages/shared/identity'
import {
  type Issue,
  type Project,
  type Portfolio,
  supervises,
} from '../../modules/portfolio/workflow'
import { categories, pillars, provinces } from '../../modules/portfolio/demo'

export const health = (p: Project) =>
  p.status === 'Completed' ? 'Completed' : (p.health ?? p.status)
export const severity = (i: Issue) =>
  i.status === 'Resolved'
    ? 'Resolved'
    : (
        {
          Urgent: 'Critical',
          High: 'High',
          Normal: 'Medium',
          Low: 'Low',
        } as const
      )[i.priority]
type RecordItem = Issue | Project
const isProject = (record: RecordItem): record is Project => 'budget' in record
const statusOf = (record: RecordItem) =>
  isProject(record) ? health(record) : severity(record)
const coverage = (record: RecordItem) =>
  record.province ||
  (!isProject(record) &&
    provinces.find((p) =>
      record.site?.toLowerCase().includes(p.toLowerCase()),
    )) ||
  ''
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 2,
})
const percent = (part: number, total: number) =>
  total ? Math.round((100 * part) / total) + '%' : '—'
function projectMetrics(projects: Project[]) {
  const totals = new Map<string, { spent: number; budget: number }>()
  for (const p of projects) {
    const sum = totals.get(p.currency) ?? { spent: 0, budget: 0 }
    sum.spent += p.spend
    sum.budget += p.budget
    totals.set(p.currency, sum)
  }
  const money = [...totals].map(([currency, sum]) => ({
    value: currency + ' ' + compact.format(sum.spent),
    note:
      currency +
      ' ' +
      compact.format(sum.budget) +
      ' budget (' +
      percent(sum.spent, sum.budget) +
      ')',
  }))
  const onTrack = projects.filter((p) => health(p) === 'On Track').length
  return [
    [
      'Portfolio projects',
      projects.length,
      projects.filter((p) => p.status === 'Completed').length + ' completed',
    ],
    ['On track', onTrack, percent(onTrack, projects.length) + ' of portfolio'],
    [
      'Delayed / at risk',
      projects.filter((p) => ['Critical', 'Delayed'].includes(health(p)))
        .length,
      'Needs attention',
    ],
    [
      'CapEx utilized',
      money.map((v) => v.value).join(' · ') || '0',
      money.map((v) => v.note).join(' · ') || 'No budget recorded',
    ],
  ]
}
function issueMetrics(issues: Issue[], today: string) {
  const open = issues.filter((i) => i.status !== 'Resolved')
  const resolved = issues.filter(
    (i) => i.status === 'Resolved' && i.resolved?.startsWith(today.slice(0, 7)),
  )
  const week = new Date(today + 'T00:00:00Z')
  week.setUTCDate(week.getUTCDate() - ((week.getUTCDay() + 6) % 7))
  const start = week.toISOString().slice(0, 10)
  const days = resolved.reduce(
    (n, i) => n + (Date.parse(i.resolved!) - Date.parse(i.opened)) / 86400000,
    0,
  )
  const overdue = open.filter((i) => i.due < today)
  return [
    [
      'Open matters',
      open.length,
      issues.filter((i) => i.opened >= start && i.opened <= today).length +
        ' logged this week',
    ],
    [
      'Critical matters',
      open.filter((i) => severity(i) === 'Critical').length,
      'Immediate attention needed',
    ],
    [
      'Overdue matters',
      overdue.length,
      overdue.filter((i) => i.escalatedTo).length + ' escalated',
    ],
    [
      'Resolved this month',
      resolved.length,
      resolved.length
        ? 'Average resolution: ' +
          number.format(days / resolved.length) +
          ' days'
        : 'No resolutions this month',
    ],
  ]
}
export function RegisterSummary({
  data,
  projects,
  today,
}: {
  data: Portfolio
  projects: boolean
  today: string
}) {
  const metrics = projects
    ? projectMetrics(data.projects)
    : issueMetrics(data.issues, today)
  return (
    <dl className="register-kpis">
      {metrics.map(([name, value, note], idx) => {
        const Icon = [FolderKanban, CircleCheck, Clock3, Flag][idx]
        return (
          <div key={name}>
            <dt>
              {name}
              <Icon size={15} />
            </dt>
            <dd>{value}</dd>
            <dd className="kpi-note">{note}</dd>
          </div>
        )
      })}
    </dl>
  )
}

const filters = {
  projects: [
    {
      label: 'Strategic pillar',
      choices: pillars,
      value: (r: RecordItem) => (isProject(r) ? (r.pillar ?? '') : ''),
    },
    { label: 'Status', choices: [], value: statusOf },
  ],
  issues: [
    {
      label: 'Severity',
      choices: ['Critical', 'High', 'Medium', 'Low', 'Resolved'],
      value: statusOf,
    },
    {
      label: 'Category',
      choices: categories,
      value: (r: RecordItem) => (isProject(r) ? '' : (r.category ?? '')),
    },
  ],
}
const provinceFilter = {
  label: 'Province',
  choices: provinces,
  value: coverage,
}
type RegisterProps = {
  records: RecordItem[]
  projects: boolean
  actor: string
  details: (id: string) => void
  progress: (id: string) => void
  convert: (id: string) => void
}
export function PortfolioRegister({
  records,
  projects,
  actor,
  details,
  progress,
  convert,
}: RegisterProps) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Record<string, string>>({})
  const fields = [...filters[projects ? 'projects' : 'issues'], provinceFilter]
  const term = query.trim().toLowerCase()
  const rows = records.filter((r) => {
    const values = fields.map((f) => f.value(r))
    if (
      !fields.every(
        (f, i) =>
          !selected[f.label] ||
          (f.label === 'Province'
            ? values[i].split(/\s*&\s*|,\s*/).includes(selected[f.label])
            : values[i] === selected[f.label]),
      )
    )
      return false
    const owner = identity(r.owner)
    return (
      !term ||
      [
        r.id,
        r.title,
        owner.name,
        owner.role,
        r.status,
        ...values,
        isProject(r) ? r.sites : r.site,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    )
  })
  return (
    <>
      <div className="register-tools">
        <label className="register-search">
          <Search size={15} />
          <input
            type="search"
            aria-label="Search register"
            placeholder={projects ? 'Search projects…' : 'Search matters…'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {fields.map((f) => {
          const stored = records.flatMap((r) =>
            f.label === 'Province'
              ? coverage(r).split(/\s*&\s*|,\s*/)
              : [f.value(r)],
          )
          return (
            <label key={f.label}>
              {f.label}
              <select
                aria-label={f.label}
                value={selected[f.label] ?? ''}
                onChange={(e) =>
                  setSelected({ ...selected, [f.label]: e.target.value })
                }
              >
                <option value="">All</option>
                {[...new Set([...f.choices, ...stored].filter(Boolean))].map(
                  (v) => (
                    <option key={v}>{v}</option>
                  ),
                )}
              </select>
            </label>
          )
        })}
      </div>
      <div className="register-grid">
        {rows.map((r) => {
          const project = isProject(r),
            status = statusOf(r),
            owner = identity(r.owner)
          const canEdit = actor === r.owner || supervises(actor, r.owner)
          return (
            <article className="register-card" key={r.id}>
              <header>
                <small>{r.id}</small>
                <span className="record-tag" data-status={status}>
                  {status}
                </span>
              </header>
              <h3>
                <button
                  onClick={() => details(r.id)}
                  aria-label={r.id + ' ' + r.title}
                >
                  {r.title}
                </button>
              </h3>
              <p className="record-meta">
                {project ? r.pillar : r.category}
                {(project ? r.province : r.site) && (
                  <> · {project ? r.province : r.site}</>
                )}
              </p>
              <p className="record-owner">
                <span aria-hidden="true">
                  {owner.name
                    .split(' ')
                    .slice(0, 2)
                    .map((s) => s[0])
                    .join('')}
                </span>
                {owner.name} · {owner.role}
              </p>
              {project ? (
                <>
                  <label className="record-progress">
                    Physical completion · {r.progress ?? 0}%
                    <progress
                      data-status={status}
                      value={r.progress ?? 0}
                      max={100}
                    />
                  </label>
                  <p>
                    Budget spent · {r.currency} {number.format(r.spend)} of{' '}
                    {number.format(r.budget)} ({percent(r.spend, r.budget)})
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Due {r.due} · {r.status}
                  </p>
                  <p>{r.description}</p>
                  <p className="record-meta">
                    Logged {r.opened} · {r.source}
                  </p>
                </>
              )}
              <footer>
                {project ? (
                  <>
                    {canEdit && r.status === 'Active' && (
                      <Button onClick={() => progress(r.id)}>
                        Update progress
                      </Button>
                    )}
                    <Button onClick={() => details(r.id)}>View details</Button>
                  </>
                ) : (
                  <>
                    <Button onClick={() => details(r.id)}>
                      {canEdit ? 'Update' : 'View details'}
                    </Button>
                    {canEdit && (
                      <Button onClick={() => convert(r.id)}>
                        Convert to project
                      </Button>
                    )}
                  </>
                )}
              </footer>
            </article>
          )
        })}
      </div>
      {!rows.length && <Empty title="No matching records" />}
    </>
  )
}
