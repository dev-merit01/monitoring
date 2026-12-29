import {Choice, Portrait, projectTitle} from './PortfolioControls'
import { PortfolioRegister, health, severity, projectPillar, projectProvince } from './PortfolioRegister'
import {FolderKanban, CircleCheck, Clock3, Flag, Plus} from '../../packages/ui/icons'
import { useState, type ReactNode, type FormEvent } from 'react'
import {
  Badge,
  Button,
  Drawer,
  Field,
  PageTitle,
  Panel,
} from '../../packages/ui'
import { identity, roster } from '../../packages/shared'
import { EvidenceInput, EvidenceLink } from './Evidence'
import {
  portfolioToday,
  canAssign, milestonesVerified,
  canSponsor,
  emptyPortfolio,
  canWork,

  sourceChoices, confirmsSeverity, milestoneWeights,
  supervises,
  type Issue,
  type Project,
} from '../../modules/portfolio/workflow'
import { issueMetrics, slaDeadline } from '../../modules/portfolio/reporting'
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
  placeholder, narrative = false,
}: {
  name: string
  label: string
  type?: string
  value?: string
  placeholder?: string
  narrative?: boolean
  required?: boolean
}) {
  if (name==='sites' || name==='site') return <div><Field label={label}><input name={name} list={'stations-'+name} defaultValue={value} required={required}/></Field>
    <datalist id={'stations-'+name}>{['Harare - Pockets Hill','Bulawayo - Montrose','Nationwide'].map(site=><option key={site} value={site}/>)}</datalist></div>
  if (['scope','description','note','plan'].includes(name)) {
    const long = narrative || name !== 'note'
    const hint = long ? (name==='note' ? 'Describe the work completed, the result and the evidence that supports it.' : 'Provide full operational context, affected stations or services, and immediate actions taken.') : undefined
    return <Field label={label} hint={hint}><textarea name={name} defaultValue={value} rows={long?4:2} maxLength={1000} required={required}/></Field>
  }
  return (
    <Field label={label}>
      <input
        name={name}
        placeholder={placeholder}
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
  optional = false,
}: {
  name: string
  label: string
  optional?: boolean
  options: (string | { value: string; label: string })[]
}) {
  const [value,setValue]=useState('')
  const choices=options.map(o=>typeof o==='string'?{value:o,label:o}:o)
  return <div className="field"><span>{label}</span>
    <Choice label={label} value={value} change={setValue} people={['owner','sponsor','recipient'].includes(name)}
      options={optional?[{value:'',label:'Unspecified'},...choices]:choices}/>
    <input className="pf-validate" aria-label={'Selected '+label} name={name} required={!optional} value={value} onChange={()=>{}} tabIndex={-1}
      onInvalid={e=>e.currentTarget.parentElement?.querySelector('button')?.focus()}/>
  </div>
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
      if (['province','dueTime'].includes(k) && !v) continue
      if(k==='weight' && v==='') continue
      values[k] = ['weight','value', 'budget', 'baseline', 'target','progress','expenditure'].includes(k)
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
const auditTime = new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Harare',dateStyle:'medium',timeStyle:'short'})
function History({ record }: { record: Issue | Project }) {
  return (
    <section>
      <h3>Audit trail ({record.history.length})</h3>
      <ol className="pf-history">
        {record.history
          .slice()
          .reverse()
          .map((h, n) => (
            <li key={n}>
              {roster[h.by] && <Portrait id={h.by}/>}<div><strong>{h.action}</strong><small><time dateTime={h.timestamp??h.date}>{h.timestamp && Number.isFinite(Date.parse(h.timestamp))?auditTime.format(new Date(h.timestamp)):h.date}</time> · {roster[h.by]?.name??h.by}</small><p>{h.note}</p></div>{' '}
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
          name="note" narrative={['submit','deliver','measure'].includes(op)}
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
  const [currency,setCurrency]=useState('USD')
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
      <h3>Project identity</h3>
      <Input name="title" label="Project title" value={source?.title}/>
      <Select name="pillar" label="Strategic pillar" options={['RBM 1 - Digitization','RBM 2 - Transmission','RBM 3 - Content','RBM 4 - Revenue',...pillars]}/>
      <Select name="province" label="Province" options={provinces}/>
      <Input name="sites" label="Station / site and dependencies" required={false}/>
      <h3>Ownership &amp; timeline</h3>
      <Select name="owner" label="Project manager" options={personOptions(people.filter(p=>canAssign(x.actor,p.id)))}/>
      <Select name="sponsor" label="Approving sponsor" options={personOptions(people.filter(p=>p.person!==identity(x.actor).person && canSponsor(p.id)))}/>
      <Input name="contact" label="Owner contact (email or extension)" required={false}/>
      <Input name="start" label="Start date" type="date"/>
      <Input name="end" label="Target completion date" type="date"/>
      <h3>Financial allocation</h3>
      <div className="field"><span>Currency</span><Choice label="Currency" value={currency} change={setCurrency} options={['USD','ZWG']}/><input type="hidden" name="currency" value={currency}/></div>
      <label className="field">CapEx budget<span className="pf-money"><b aria-hidden="true">{currency==='USD'?'$':'ZWG'}</b><input aria-label="CapEx budget" name="budget" type="number" min="0" step=".01" max="1000000000000" required/></span></label>
      <Input name="scope" label="Project scope" value={source && ('description' in source?source.description:source.resolution)}/>
      <h3>Results &amp; reporting</h3>
      <Input name="output" label="Planned output"/>
      <Input name="outcome" label="Intended outcome"/>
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
      <IssueSummary issue={i}/>

      <dl className="pf-facts">{Object.entries({Directorate:i.directorate,'Root cause':i.cause,Mitigation:i.plan,'Owner contact':contact(i.owner,i.contact)}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'Awaiting assessment'}</dd></div>)}</dl>
      {i.description.trim().toLowerCase()!==i.title.trim().toLowerCase() && <p>{i.description}</p>}
      <dl className="pf-facts">
        {Object.entries({
          Source: i.source,
          Reference: i.reference || '—',
          [i.severityConfirmation==='Proposed'?'Proposed Severity':'Severity Level']: severityOptions.find(o=>o.value===i.priority)?.label,
          'Reported by': label(i.reporter),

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
  const views=['Weighted Deliverables & Evidence','Checkpoint Calendar','Audit & Activity Log']
  const [tab,setTab]=useState(views[0])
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
      <ProjectSummary project={p}/>
      <div className="pf-detail-tabs" role="tablist" aria-label="Project detail views">
        {views.map((name,index)=><button type="button" role="tab" id={'detail-tab-'+index} aria-controls="project-detail-panel" tabIndex={tab===name?0:-1}
          key={name} aria-selected={tab===name} onClick={()=>setTab(name)} onKeyDown={e=>{
            const offset={ArrowRight:1,ArrowLeft:-1,Home:-index,End:views.length-1-index}[e.key as 'ArrowRight'|'ArrowLeft'|'Home'|'End']
            if(offset===undefined)return
            e.preventDefault()
            const next=(index+offset+views.length)%views.length
            setTab(views[next])
            e.currentTarget.parentElement?.querySelectorAll('button')[next].focus()
          }}>{name}</button>)}
      </div><div className="stack" role="tabpanel" id="project-detail-panel" aria-labelledby={'detail-tab-'+views.indexOf(tab)}>
      {tab==='Checkpoint Calendar' && <CheckpointCalendar project={p}/>}
      {tab==='Audit & Activity Log' && <History record={p}/>}
      {tab==='Weighted Deliverables & Evidence' && <>
      <h3>Weighted deliverables</h3>
      {!p.milestones.length && <p>No deliverables have been assigned yet.</p>}

      {p.milestones.map((m,index) => (
        <section key={m.id} className="pf-item">
          <strong>{m.title}</strong>
          <p>
            {formatPercent(milestoneWeights(p)[index])}% weight · {milestoneStatus(m)} · {label(m.owner)} · {m.due}
          </p>
          {p.history.filter(h=>h.action==='deliver' && h.note.startsWith(m.id+' · ') && h.file).map((h,n)=><EvidenceLink key={n} file={h.file}/>)}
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
                  title="Approve"
                />
                <Action
                  x={x}
                  record={p}
                  op="revise"
                  extra={{ milestone: m.id }}
                  title="Return with Reason"
                />
              </>
            )}
        </section>
      ))}
      <section><h3>Provincial delivery</h3><ul>{(p.sites||'Site breakdown pending').split(';').map((site,n)=><li key={n}>{site.trim()}</li>)}</ul></section>
      <p><strong>Owner contact</strong> · {contact(p.owner,p.contact)}</p>
      <p>{p.scope}</p>
      <dl className="pf-facts">
        {Object.entries({
          Sponsor: label(p.sponsor),

          Period: p.start + ' – ' + p.end,
          'Planned output': p.output,
          'Intended outcome': p.outcome,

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
            <Input name="weight" label="Weight (%) · optional" type="number" required={false}/>
            <Input name="due" label="Due date" type="date" />
          </CommandForm>
        </Drawer>}</>
      )}
      {active &&
        sponsor &&
        milestonesVerified(p) && (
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
      </>}</div>
    </>
  )
}
const contact=(owner:string,detail?:string)=>label(owner)+' · '+identity(owner).role+' · '+(detail||'Workspace username: '+owner)
export default function PortfolioScreen(x: Screen) {
  const d = x.state.portfolio ?? emptyPortfolio(),
    projects = x.page === 'projects',
    stats = issueMetrics(d, portfolioToday())
  const [localSelection, select] = useState('')
  const selected = localSelection || x.returnId || ''
  const i = d.issues.find((i) => i.id === selected),
    p = d.projects.find((p) => p.id === selected)
  const [quick,setQuick]=useState('')
  const quickRecord = d.projects.find(project => project.id === quick)
  const quickIssue=d.issues.find(issue=>issue.id===quick)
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
      <PortfolioRegister records={projects ? d.projects : d.issues} projects={projects} actor={x.actor}
        today={portfolioToday()} details={id=>x.go(x.page,id)} progress={setQuick} convert={id=>x.go('projects','propose/'+id)}>
      <nav className="pf-tabs" aria-label="Activities & Issues views">{[['projects','Projects',d.projects.length],['issues','Arising Matters',d.issues.length]].map(([id,title,count])=><a key={id} href={(x.offline?'#?':'?')+'tab='+(id==='projects'?'projects':'matters')} aria-current={id===x.page?'page':undefined} onClick={e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;e.preventDefault();x.go(String(id))}}>{title} <b>({count})</b></a>)}</nav>
      </PortfolioRegister>
      {quickRecord && <Drawer className="pf-update" title={quickRecord.status==='Proposed'?'Approve proposal':'Update Progress'} subtitle={projectTitle(quickRecord.title)} onClose={()=>setQuick('')}>
        {quickRecord.status==='Proposed' ? <CommandForm x={x} op="approve" id={quick} action="Approve" after={()=>setQuick('')}><Input name="note" label="Approval note"/></CommandForm> :
        <ProgressUpdate x={x} project={quickRecord} close={()=>setQuick('')}/>}
        {x.requestError && <p role="alert">{x.requestError}</p>}</Drawer>}
      {quickIssue && <Drawer className="pf-update" title="Update Matter" subtitle={quickIssue.title} onClose={()=>setQuick('')}>
        <MatterUpdate x={x} issue={quickIssue} close={()=>setQuick('')}/>
        {x.requestError && <p role="alert">{x.requestError}</p>}</Drawer>}
      {(create || i || p) && (
        <Drawer
          className={create?'pf-create':p?'pf-detail pf-project-detail':'pf-detail'}
          subtitle={create?(projects?'Define the project, assign ownership and set its budget.':'Record the impact, assign a resolver and set the SLA target.'):undefined}
          kicker={create?<span className="pf-icon"><FolderKanban size={18}/></span>:<div className="pf-kicker"><small>{selected}</small><span className="record-tag" data-status={p?health(p):severity(i!)}>{p?health(p):severity(i!)}</span></div>}
          footer={!create && <><Button onClick={dismiss}>Close</Button>{i && (i.owner===x.actor||supervises(x.actor,i.owner)) && <Button onClick={()=>x.go('projects','propose/'+i.id)}>Convert to Project</Button>}
            {p && <Button variant="primary" disabled={p.status!=='Active' || !(p.owner===x.actor||supervises(x.actor,p.owner))} title={p.status==='Proposed'?'Available after sponsor approval':undefined} onClick={()=>setQuick(selected)}>Update Progress</Button>}
            {i && (i.owner===x.actor||supervises(x.actor,i.owner)) && <Button variant="primary" onClick={()=>setQuick(selected)}>Update Status</Button>}</>}
          title={
            create
              ? projects
                ? 'Create New Project'
                : 'Log Arising Matter'
              : p ? projectTitle(p.title) : i!.title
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
              <Segments name="priority" label={confirmsSeverity(x.actor,x.actor)?'Severity Level':'Proposed Severity'} choices={severityOptions} initial="Normal"/>
              {!confirmsSeverity(x.actor,x.actor) && <p className="muted small">Final severity is confirmed by the Department Manager.</p>}<h3>Core details</h3><Input name="title" label="Matter title" />
              <Input name="description" label="Immediate operational impact" />
              <Select name="directorate" label="Directorate" options={directorates}/>
              <Select name="category" label="Category" options={[...categories,'Technical / Transmitter','Editorial / Legal','Executive Directive']}/>
              <Select name="province" label="Province" options={provinces} optional/>
              <Input name="site" label="Location"/>
              <Input name="contact" label="Owner contact (email or extension)" required={false}/>
              <Input name="cause" label="Root cause" required={false}/>
              <Input name="plan" label="Mitigation plan"/>
              <div className="pf-source-pair">
                <Field label="Source"><select name="source" defaultValue="" required><option value="" disabled>Select…</option>{sourceChoices.map(v=><option key={v}>{v}</option>)}</select></Field>
                <Input name="reference" label="Source Reference" placeholder="e.g. Board Minute #14 or Incident Ref" required={false}/>
              </div>
              <h3>Ownership &amp; SLA</h3>
              <Select
                name="owner"
                label="Assigned owner"
                options={personOptions(
                  people.filter((p) => canAssign(x.actor, p.id)),
                )}
              />
              <Input name="due" label="Due date" type="date"/><Input name="dueTime" label="SLA time (Harare)" type="time" required={false}/>
            </CommandForm>
          )}
          {i && <IssueDetail x={x} i={i} />}{' '}
          {p && <ProjectDetail key={p.id} x={x} p={p} />}
        </Drawer>
      )}
    </section>
  )
}

const severityOptions = [
  {value:'Urgent',label:'Critical'}, {value:'High',label:'High'},
  {value:'Normal',label:'Medium'}, {value:'Low',label:'Low'}
]
function Segments({name,label,choices,initial}:{name:string;label:string;choices:{value:string;label:string;disabled?:boolean}[];initial:string}) {
  return <fieldset className="pf-segments"><legend>{label}</legend>{choices.map(v=>
    <label key={v.value} data-tone={v.value}><input type="radio" name={name} value={v.value} defaultChecked={initial===v.value} disabled={v.disabled}/><span>{v.label}</span></label>
  )}</fieldset>
}
function ProgressUpdate({x,project:p,close}:{x:Screen;project:Project;close:()=>void}) {
  const [progress,setProgress]=useState(p.progress??0)
  const [delta,setDelta]=useState('')
  const spent=p.spend+Number(delta)
  const ratio=p.budget?100*spent/p.budget:0
  const money=(n:number)=>new Intl.NumberFormat('en',{style:'currency',currency:p.currency,maximumFractionDigits:2}).format(n)
  return <CommandForm x={x} op="health" id={p.id} action="Save status" after={close}>
    <div className="pf-meter"><Field label="Physical completion (%)"><input name="progress" type="number" min="0" max="100" required value={progress} onChange={e=>setProgress(Math.max(0,Math.min(100,Number(e.target.value))))}/></Field>
    <input type="range" aria-label="Adjust physical completion" min="0" max="100" value={progress} onChange={e=>setProgress(Number(e.target.value))}/><progress value={progress} max={100}/></div>
    {x.actor===p.owner && <Field label={'New CapEx expenditure ('+p.currency+')'}><input type="number" name="expenditure" min="0" max="1000000000000" step=".01" placeholder="0.00" value={delta} onChange={e=>setDelta(e.target.value)}/></Field>}
    <div className="pf-total" aria-live="polite">New total <strong>{money(spent)} of {money(p.budget)} ({p.budget?Math.round(ratio)+'%':'—'})</strong>
    {(ratio-progress>15 || (!p.budget && spent>0)) && <small>Spending is ahead of physical delivery. Review the variance before saving.</small>}</div>
    <Segments label="Delivery status" name="health" initial={p.health??'On Track'} choices={['Proposed','On Track','Delayed','Critical','Completed'].map(v=>({value:v,label:v,disabled:v==='Proposed'||(v==='Completed' && !(x.actor===p.sponsor && milestonesVerified(p) && progress===100))}))}/>
    <Input name="note" label="Implementation evidence summary" narrative/>
  </CommandForm>
}
function MatterUpdate({x,issue:i,close}:{x:Screen;issue:Issue;close:()=>void}) {
  const owner=x.actor===i.owner
  const actions:{value:string;label:string}[]=[]
  if(i.status!=='Resolved' && confirmsSeverity(x.actor,i.owner))actions.push({value:'severity',label:'Confirm severity'})
  if(owner && i.status==='Open')actions.push({value:'start',label:'Start work'})
  if(owner && ['Open','In progress'].includes(i.status))actions.push({value:'submit',label:'Submit resolution'})
  if(!owner && i.status==='Awaiting verification')actions.push({value:'resolve',label:'Verify and resolve'},{value:'return',label:'Return for correction'})
  if(!owner && i.status==='Resolved')actions.push({value:'reopen',label:'Reopen matter'})
  const [op,setOp]=useState(actions[0]?.value??'')
  if(!op)return <p>This matter is resolved. A supervisor can reopen it.</p>
  return <CommandForm x={x} op={op} id={i.id} action="Save update" after={close}>
    <Choice label="Matter action" options={actions} value={op} change={setOp}/>
    {op==='severity' && <Segments name="priority" label="Severity Level" choices={severityOptions} initial={i.priority}/>}
    <Input name="note" label={op==="submit"?"Implementation evidence summary":"Reason for update"} narrative={op==="submit"}/>
    {op==='submit' && !x.offline && <EvidenceInput/>}
  </CommandForm>
}
const formatPercent=(n:number)=>Number(n.toFixed(1))
const milestoneStatus=(m:Project['milestones'][number])=>m.status==='Verified'?'Verified':m.status==='Submitted'?'Pending Review':m.returned||m.evidence?'Returned':'Pending'
function CheckpointCalendar({project}:{project:Project}) {
  const today=portfolioToday()
  return <section><h3>Checkpoint Calendar</h3>{!project.milestones.length && <p>No checkpoints scheduled.</p>}
    <ol className="pf-calendar">{[...project.milestones].sort((a,b)=>a.due.localeCompare(b.due)).map(m=><li key={m.id}>
      <time dateTime={m.due}>{m.due}</time><strong>{m.title}</strong><span>{m.status==='Verified'?'Met':m.due<today?'Overdue':m.due===today?'Due today':'Upcoming'}</span>
    </li>)}</ol></section>
}
function ProjectSummary({project:p}:{project:Project}) {
  const weights=milestoneWeights(p)
  const share=(status:string)=>formatPercent(p.milestones.reduce((sum,m,i)=>sum+(m.status===status?weights[i]:0),0))
  const verified=share('Verified'),pending=share('Submitted')
  const amount=(v:number)=>(p.currency==='USD'?'$':p.currency+' ')+v.toLocaleString('en',{maximumFractionDigits:2})
  const days=Math.round((Date.parse(p.end)-Date.parse(portfolioToday()))/86400000)
  return <><div className="pf-summary-strip">
    <div><small>Verified Physical Completion</small><strong>{verified}%</strong><div className="pf-weight-bar" aria-hidden="true"><i style={{width:verified+'%'}}/><i style={{width:pending+'%'}}/></div><small>{pending}% pending M&amp;E review</small></div>
    <div><small>CapEx Budget Utilization</small><strong>{amount(p.spend)} / {amount(p.budget)}</strong><small>{amount(p.budget-p.spend)} remaining</small></div>
    <div><small>Timeline &amp; Target End Date</small><strong>{p.end}</strong><small>{p.start} → {p.end}</small><span className="record-tag">{p.status==='Completed'?'Completed':days<0?Math.abs(days)+' days overdue':days+' days remaining'}</span></div>
  </div><dl className="pf-facts pf-metadata">
    <div><dt>Strategic Pillar (RBM)</dt><dd>{projectPillar(p)}</dd></div><div><dt>Station / Province</dt><dd>{p.province||'Unspecified'}</dd></div>
    {([['Creating Manager',p.author],['Assigned Project Officer',p.owner]] as const).map(([role,id])=><div key={role}><dt>{role}</dt><dd>{roster[id] && <Portrait id={id}/>} {roster[id]?.name??'Unspecified'}</dd></div>)}
    <div><dt>Department</dt><dd>{identity(p.owner).dept}</dd></div></dl></>
}
function IssueSummary({issue:i}:{issue:Issue}) {
  const hours=Math.ceil((slaDeadline(i)-Date.now())/3600000)
  return <><div className="pf-alert"><strong>{severity(i)} · {i.status}</strong><span>{i.status==='Resolved'?'SLA closed':hours>0?'Due in '+hours+'h':'Past SLA'} · {i.due} {i.dueTime} · {i.site||i.province||'Station unspecified'}</span></div>
    <Metadata owner={i.owner} fields={{Category:i.category,'Station / province':[i.site,i.province].filter(Boolean).join(' · '),'Date logged':i.opened}}/></>
}
function Metadata({owner,fields}:{owner:string;fields:Record<string,string|undefined>}) {
  const person=identity(owner)
  return <dl className="pf-facts pf-metadata"><div><dt>Assigned owner</dt><dd><Portrait id={owner}/>{person.name}</dd></div>
    {Object.entries({...fields,Department:person.dept}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'Unspecified'}</dd></div>)}</dl>
}
