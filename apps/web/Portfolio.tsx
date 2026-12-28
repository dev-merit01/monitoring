import {FolderKanban, CircleCheck, Clock3, Flag, Plus} from '../../packages/ui/icons'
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
import { pillars, provinces, categories, directorates } from '../../modules/portfolio/demo'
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
      values[k] = ['value', 'budget', 'baseline', 'target','progress'].includes(k)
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
      }, op==='propose'?'Project created.':op==='issue'?'Arising matter logged.':'Record updated.')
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
      {values.map(([k, v], index) => {
        const Icon=[FolderKanban,CircleCheck,Clock3,Flag][index%4]
        return (
        <div key={k}>
          <dt>{k}<Icon aria-hidden="true" size={15}/></dt>
          <dd>{v}</dd>
        </div>
      )})}
    </dl>
  )
}
function History({ record }: { record: Issue | Project }) {
  return (
    <section>
      <h3>Audit trail ({record.history.length})</h3>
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
    </section>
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
  const [open,setOpen]=useState(false)
  return (
    <>
      <Button onClick={()=>setOpen(true)}>{title}</Button>
      {open && <Drawer title={title} onClose={()=>setOpen(false)}>
      {x.requestError && <p role="alert">{x.requestError}</p>}
      <CommandForm x={x} op={op} id={record.id} action={title} extra={extra} after={()=>setOpen(false)}>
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
    </Drawer>}
    </>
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
      action="Create project"
      extra={sourceId ? { sourceId } : {}}
      after={after}
    >
      {source && <p>Originating matter · {source.id}</p>}
      <Input name="title" label="Project title" value={source?.title} />
      <Input name="contact" label="Owner contact (email or extension)" required={false}/>
      <Select name="pillar" label="Strategic pillar" options={pillars}/>
      <Select name="province" label="Province" options={provinces}/>
      <Input name="sites" label="Sites and dependencies" required={false}/>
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
  const [linking,setLinking]=useState(false)
  const projects = (x.state.portfolio?.projects ?? []).filter(
    (p) => p.status === 'Active',
  )
  return (
    <>
      <Button onClick={() => x.go('projects', 'propose/' + id)}>
        Create New Project
      </Button>
      {projects.length > 0 && (
        <>
          <Button onClick={()=>setLinking(true)}>Link to an existing project</Button>
          {linking && <Drawer title="Link to an existing project" onClose={()=>setLinking(false)}>
          <CommandForm x={x} id={id} op="link" action="Link project" after={()=>setLinking(false)}>
            <Select
              name="projectId"
              label="Active project"
              options={projects.map((p) => ({ value: p.id, label: p.title }))}
            />
          </CommandForm>
        </Drawer>}</>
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
      <Badge>{severity(i)} · {i.status}</Badge>
      <p>{i.category} · {i.directorate}</p>
      <dl className="pf-facts">{Object.entries({Location:i.site,'Root cause':i.cause,Mitigation:i.plan,'Owner contact':contact(i.owner,i.contact)}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'Awaiting assessment'}</dd></div>)}</dl>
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
      {(owner||review) && i.status!=='Resolved' && <Action x={x} record={i} op="incidentPlan" title="Update mitigation plan"><Input name="cause" label="Root cause" value={i.cause}/><Input name="plan" label="Mitigation plan" value={i.plan}/></Action>}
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
                  (p) => p.id !== x.actor && (supervises(p.id, i.owner) || ['ceo','chair'].includes(p.id)),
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
  const [linkedBoard,setLinkedBoard]=useState('')
  const linkedMatter=x.state.matters.find(m=>m.id===linkedBoard)
  const [adding,setAdding]=useState(false)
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
      <p>{p.pillar} · {p.province}</p>
      <section><h3>Provincial delivery</h3><ul>{(p.sites||'Site breakdown pending').split(';').map((site,n)=><li key={n}>{site.trim()}</li>)}</ul></section>
      <p><strong>Owner contact</strong> · {contact(p.owner,p.contact)}</p>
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
            {m.status==='Verified'?'Completed':m.status==='Submitted'?'Awaiting verification':m.phase??'Upcoming'} · {label(m.owner)} · {m.due}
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
        <>
          <Button onClick={()=>setAdding(true)}>Add milestone</Button>
          {adding && <Drawer title="Add milestone" onClose={()=>setAdding(false)}>
          <CommandForm x={x} op="milestone" id={p.id} action="Assign milestone" after={()=>setAdding(false)}>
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
        </Drawer>}</>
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
        <Button key={l.matter} onClick={() => setLinkedBoard(l.matter)}>
          {l.matter} · {x.state.matters.find((m) => m.id === l.matter)?.title}
        </Button>
      ))}
      {linkedMatter && <Drawer title={linkedMatter.title} onClose={()=>setLinkedBoard('')}><p>{linkedMatter.id}</p><p>{linkedMatter.resolution}</p></Drawer>}
      <History record={p} />
    </>
  )
}
const severity=(i:Issue)=>i.status==='Resolved'?'Resolved':i.priority==='Urgent'?'Critical':'Amber'
const health=(p:Project)=>p.status==='Completed'?'Completed':p.health??p.status
const contact=(owner:string,detail?:string)=>label(owner)+' · '+identity(owner).role+' · '+(detail||'Workspace username: '+owner)
const colour=(v:string)=>v==='Critical'?'red':['Delayed','Amber'].includes(v)?'amber':['Completed','Resolved','On Track'].includes(v)?'green':'neutral'
function Filter({label,value,options,onChange}:{label:string;value:string;options:string[];onChange:(v:string)=>void}){
 return <label>{label}<select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}><option value="">All</option>{options.map(v=><option key={v}>{v}</option>)}</select></label>
}
export default function PortfolioScreen(x: Screen) {
  const d = x.state.portfolio ?? emptyPortfolio(),
    projects = x.page === 'projects',
    stats = issueMetrics(d, portfolioToday())
  const [selected, select] = useState(x.returnId ?? ''),
    [query, search] = useState('')
  const i = d.issues.find((i) => i.id === selected),
    p = d.projects.find((p) => p.id === selected)
  const [first,setFirst]=useState(''),[second,setSecond]=useState(''),[third,setThird]=useState('')
  const [quick,setQuick]=useState(''),[alerts,setAlerts]=useState('')
  const rows=(projects?d.projects:d.issues).filter(r=>{
    const tags='budget' in r?[r.pillar,health(r),r.province]:[severity(r),r.directorate,r.category]
    return [first,second,third].every((v,n)=>!v || (projects && n===2 ? tags[n]?.includes(v):tags[n]===v)) &&
      [r.id,r.title,label(r.owner),identity(r.owner).role,r.status,...tags,'budget' in r?r.sites:r.site].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  const quickRecord=(projects?d.projects:d.issues).find(r=>r.id===quick)
  const dismiss=()=>{select('');if(x.returnId)x.go(x.page)}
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
    <section className="stack pf-workspace">
      <PageTitle
        title="Activities and Issues" subtitle="Strategic RBM projects and executive escalations"
        actions={canWork(x.actor)&&<Button variant="primary" onClick={()=>select('new')}><Plus size={16}/>{projects?'Create New Project':'Log Arising Matter'}</Button>}
      />
      <Stats values={projects ? [
        ['Portfolio projects',d.projects.length],
        ['On track',d.projects.filter(p=>health(p)==='On Track').length],
        ['Delayed or critical',d.projects.filter(p=>['Delayed','Critical'].includes(health(p))).length],
        ['Completed',d.projects.filter(p=>p.status==='Completed').length],
      ] : issueStats.slice(0,4)}/>
      <nav className="pf-tabs" aria-label="Activities & Issues views">{[['projects','Projects',d.projects.length],['issues','Arising Matters',d.issues.length]].map(([id,title,count])=><a key={id} href={(x.offline?'#?':'?')+'tab='+(id==='projects'?'projects':'matters')} aria-current={id===x.page?'page':undefined} onClick={e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;e.preventDefault();x.go(String(id))}}>{title} <b>({count})</b></a>)}</nav>
      {!projects && <div className="pf-alerts"><strong>Executive escalations</strong>{['Critical','Amber'].map(v=><button key={v} className={'rag '+colour(v)} onClick={()=>setAlerts(v)}>{d.issues.filter(i=>severity(i)===v).length} {v}</button>)}</div>}
      <div className="pf-filters"><InputSearch value={query} change={search}/>
        <Filter label={projects?'Strategic pillar':'Severity'} value={first} onChange={setFirst} options={projects?pillars:['Critical','Amber','Resolved']}/>
        <Filter label={projects?'Status':'Directorate'} value={second} onChange={setSecond} options={projects?['On Track','Delayed','Critical','Completed','Proposed','Active','Rejected']:directorates}/>
        <Filter label={projects?'Province':'Category'} value={third} onChange={setThird} options={projects?provinces:categories}/>
      </div>
      <div className={projects?'pf-cards':'pf-register'}>{rows.map(r=>{
        const project='budget' in r, status=project?health(r):severity(r)
        return <article key={r.id} className="pf-record" onClick={()=>select(r.id)}>
          <div className="spread"><small>{r.id} · {project?r.pillar:r.category}</small><button className={'rag '+colour(status)} onClick={e=>{e.stopPropagation();setQuick(r.id)}}>{status}</button></div>
          <h3><span className="pf-monogram" aria-hidden="true">{r.title.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()}</span><button aria-label={r.id+' '+r.title} onClick={()=>select(r.id)}>{r.title}</button></h3>
          {project?<><p>{r.province||'Coverage pending'} · {identity(r.owner).dept}</p>
          <label>Physical completion · {r.progress??0}%<progress value={r.progress??0} max={100}/></label>
          <p>Capex · {r.currency} {r.spend.toLocaleString()} / {r.budget.toLocaleString()}</p></>:<p>{r.directorate||identity(r.owner).dept} · Due {r.due}</p>}
          <div className="spread"><small>{label(r.owner)} · {identity(r.owner).role}</small><Button onClick={()=>select(r.id)}>{project?'View details':'Inspect / Update'}</Button></div>
        </article>
      })}</div>
      {!rows.length && <Empty title="No matching records" />}
      {alerts && <Drawer title={alerts+' matters'} onClose={()=>setAlerts('')}>{d.issues.filter(i=>severity(i)===alerts).map(i=><Button key={i.id} onClick={()=>{setAlerts('');select(i.id)}}>{i.title}</Button>)}{!d.issues.some(i=>severity(i)===alerts)&&<p>No outstanding matters at this severity.</p>}</Drawer>}
      {quickRecord && <Drawer title="Status update" onClose={()=>setQuick('')}><strong>{quickRecord.title}</strong>
        {(x.actor===quickRecord.owner||supervises(x.actor,quickRecord.owner)) && ('budget' in quickRecord?quickRecord.status==='Active':quickRecord.status!=='Resolved') ?
        <CommandForm x={x} op={'budget' in quickRecord?'health':'severity'} id={quickRecord.id} action="Save status" after={()=>setQuick('')}>
          {'budget' in quickRecord?<><Select name="health" label="Delivery status" options={['On Track','Delayed','Critical']}/><Input name="progress" label="Physical completion (%)" type="number" value={String(quickRecord.progress??0)}/></>:<Select name="priority" label="Severity" options={[{value:'High',label:'Amber'},{value:'Urgent',label:'Critical'}]}/>}
          <Input name="note" label="Reason for update"/>
        </CommandForm>:<p>{'budget' in quickRecord?health(quickRecord):severity(quickRecord)}</p>}
        {x.requestError && <p role="alert">{x.requestError}</p>}
        <Button onClick={()=>{setQuick('');select(quickRecord.id)}}>Inspect record</Button></Drawer>}
      {(create || i || p) && (
        <Drawer
          title={
            create
              ? projects
                ? 'Create New Project'
                : 'Log Arising Matter'
              : (p ?? i)!.title
          }
          onClose={dismiss}
        >
          {x.requestError && <div role="alert">{x.requestError}</div>}
          {create && projects && (
            <Proposal
              x={x}
              sourceId={selected.split('/')[1]}
              after={dismiss}
            />
          )}
          {create && !projects && (
            <CommandForm
              x={x}
              op="issue"
              action="Record matter"
              after={dismiss}
            >
              <Input name="title" label="Matter title" />
              <Input name="description" label="Issue description" />
              <Select name="directorate" label="Directorate" options={directorates}/>
              <Select name="category" label="Category" options={categories}/>
              <Input name="site" label="Location"/>
              <Input name="contact" label="Owner contact (email or extension)" required={false}/>
              <Input name="cause" label="Root cause" required={false}/>
              <Input name="plan" label="Mitigation plan"/>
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
