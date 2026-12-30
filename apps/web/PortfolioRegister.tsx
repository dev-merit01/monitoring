import {pastSla} from '../../modules/portfolio/reporting'
import {Choice, Portrait, projectTitle} from './PortfolioControls'
import { useState, type ReactNode } from 'react'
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
  supervises, projectHealth,verifiedShare,
} from '../../modules/portfolio/workflow'
import { categories, pillars, provinces } from '../../modules/portfolio/demo'

export const health = projectHealth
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
export const projectPillar=(p:Project)=>p.pillar?.trim() || 'General'
export const projectProvince=(p:Project)=>p.province?.trim() || 'Harare'
type RecordItem = Issue | Project
const isProject = (record: RecordItem): record is Project => 'budget' in record
const statusOf = (record: RecordItem) =>
  isProject(record) ? health(record) : severity(record)
const coverage = (record: RecordItem) =>
  (isProject(record) ? projectProvince(record) : record.province) ||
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
function amount(currency: string, value: number, abbreviated = false) {
  const prefix = currency === 'USD' ? '$' : currency + ' '
  return (
    prefix +
    (abbreviated
      ? compact.format(value).replace(/K$/, 'k')
      : number.format(value))
  )
}
function impactNote(issue: Issue) {
  const normalized = (text: string) =>
    text.trim().replace(/\s+/g, ' ').toLowerCase()
  return [issue.description, issue.cause].find(
    (text) => text?.trim() && normalized(text) !== normalized(issue.title),
  )
}
function projectMetrics(projects: Project[]) {
  const totals = new Map<string, { spent: number; budget: number }>()
  for (const p of projects) {
    const sum = totals.get(p.currency) ?? { spent: 0, budget: 0 }
    sum.spent += p.spend
    sum.budget += p.budget
    totals.set(p.currency, sum)
  }
  const money = [...totals].map(([currency, sum]) => ({
    value: amount(currency, sum.spent, true),
    note:
      'of ' +
      amount(currency, sum.budget, true) +
      ' budget (' +
      percent(sum.spent, sum.budget) +
      ')',
  }))
  const onTrack = projects.filter((p) => health(p) === 'On Track').length
  return [
    [
      'Portfolio Projects',
      projects.length,
      projects.filter((p) => p.status === 'Completed').length + ' completed',
    ],
    ['On Track', onTrack, percent(onTrack, projects.length) + ' of portfolio'],
    [
      'Delayed / At Risk',
      projects.filter((p) => health(p) === 'Delayed').length,
      'Needs attention',
    ],
    [
      'CapEx Utilized',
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
  const overdue = open.filter((i) => pastSla(i,today))
  return [
    [
      'Open Matters',
      open.length,
      issues.filter((i) => i.opened >= start && i.opened <= today).length +
        ' logged this week',
    ],
    [
      'Critical',
      open.filter((i) => severity(i) === 'Critical').length,
      'Immediate action needed',
    ],
    [
      'Overdue (Past SLA)',
      overdue.length,
      overdue.filter((i) => i.escalatedTo).length + ' escalated',
    ],
    [
      'Resolved This Month',
      resolved.length,
      resolved.length
        ? 'Average resolution: ' +
          number.format(days / resolved.length) +
          ' days'
        : 'No resolutions this month',
    ],
  ]
}
function RegisterSummary({ metrics }: { metrics: (string | number)[][] }) {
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
      value: (r: RecordItem) => (isProject(r) ? (projectPillar(r)) : ''),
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
  today: string
  children: ReactNode
  records: RecordItem[]
  projects: boolean
  actor: string
  details: (id: string) => void
  progress: (id: string) => void
  convert: (id: string) => void
}
export function PortfolioRegister({
  today,
  children,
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
      <RegisterSummary
        metrics={
          projects
            ? projectMetrics(rows.filter(isProject))
            : issueMetrics(
                rows.filter((r): r is Issue => !isProject(r)),
                today,
              )
        }
      />
      {children}
      <div className="register-tools">
        <label className="register-search">
          <Search size={15} />
          <input
            type="search"
            aria-label="Search register"
            placeholder={projects ? 'Search projects...' : 'Search matters...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="register-filters">
          {fields.map((f) => {
            const stored = records.flatMap((r) =>
              f.label === 'Province'
                ? coverage(r).split(/\s*&\s*|,\s*/)
                : [f.value(r)],
            )
            return (
              <Choice key={f.label} label={f.label} filter value={selected[f.label] || ''}
                options={[{value:'',label:'All'}, ...new Set([...f.choices,...stored].filter(Boolean))]}
                change={value=>setSelected({...selected,[f.label]:value})}/>
            )
          })}
        </div>
      </div>
      <div className="register-grid">
        {rows.map((r) => {
          const project = isProject(r),
            status = statusOf(r),
            owner = identity(r.owner)
          const impact = project ? undefined : impactNote(r)
          const tag = project ? projectPillar(r) : r.category
          const canEdit = actor === r.owner || supervises(actor, r.owner)
          return (
            <article className={project?"register-card project-card":"register-card"} key={r.id}>
              <header>
                <small>{r.id}</small>
                <span className="record-tag" data-status={status}>
                  {!project && r.severityConfirmation === "Proposed" ? "Proposed · " : ""}{status}
                </span>
              </header>
              <h3>
                <button
                  onClick={() => details(r.id)}
                  aria-label={r.id + ' ' + (project?projectTitle(r.title):r.title)}
                >
                  {project ? projectTitle(r.title) : r.title}
                </button>
              </h3>
              <p className="record-meta record-tags">
                {tag && <span className="record-kind">{tag}</span>}
                <span>{project ? projectProvince(r) : r.site || r.province}</span>
              </p>
              <p className="record-owner">
                <Portrait id={r.owner}/>
                <span className="owner-name">
                  {owner.name} · {owner.role}
                </span>
              </p>
              {project ? (
                <>
                  <label className="record-progress">
                    Physical completion: {r.weighted ? verifiedShare(r) : r.progress ?? 0}%
                    <progress
                      data-status={status}
                      value={r.weighted ? verifiedShare(r) : r.progress ?? 0}
                      max={100}
                    />
                  </label>
                  <p>
                    Budget Spent: {amount(r.currency, r.spend)} of{' '}
                    {amount(r.currency, r.budget)} ({percent(r.spend, r.budget)}
                    )
                  </p>
                </>
              ) : (
                <>
                  <p className="record-meta record-date">
                    Due: {r.due} • Logged: {r.opened}
                  </p>
                  {impact && (
                    <p className="record-meta record-impact" title={impact}>
                      Impact: {impact}
                    </p>
                  )}
                </>
              )}
              <footer>
                {project ? (
                  <>
                    {r.status==='Proposed' && <Button disabled={actor!==r.sponsor} title={actor!==r.sponsor?'Awaiting approval by '+identity(r.sponsor).name:undefined} onClick={()=>progress(r.id)}>Approve</Button>}
                    {r.status !== 'Proposed' && (
                      <Button disabled={r.status!=='Active' || !r.milestones.some(m=>m.owner===actor && m.status==='Assigned')} onClick={() => progress(r.id)}>
                        Update Progress
                      </Button>
                    )}
                    <Button onClick={() => details(r.id)}>View Details</Button>
                  </>
                ) : (
                  <>
                    <Button onClick={() => canEdit ? progress(r.id) : details(r.id)}>
                      {canEdit ? 'Update' : 'View Details'}
                    </Button>
                    {canEdit && (
                      <Button onClick={() => convert(r.id)}>
                        Convert to Project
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
