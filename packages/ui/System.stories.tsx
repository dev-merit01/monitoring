import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { NotebookPen } from 'lucide-react'
import { Badge,Button,Drawer,Empty,Field,Login,PageTitle,Panel,Shell } from './index'

const meta = { title: 'Meridian/Components', parameters:{layout:'fullscreen'} } satisfies Meta
export default meta

type Story = StoryObj<typeof meta>

function Examples() {
  const [dialog, setDialog] = useState(false)
  const [persona, setPersona] = useState('reviewer')
  return <Shell active="notes" onNavigate={()=>{}} 
    sections={[{label:'Workspace',items:[{id:'notes',label:'Field notes',icon: NotebookPen}]}]}
    persona={persona} onPersona={setPersona} onLogout={()=>{}}
    identities={[{id:'reviewer',name:'Casey Nguni',role:'M&E Officer'},{id:'owner',name:'Tari Jude',role:'Department Data Owner'}]}
    context={<strong>Q2 2026</strong>} actions={<Badge tone="info">Demo</Badge>}>
    <div className="stack">
      <PageTitle title="Field notes" subtitle="Fictional observations and evidence." actions={<Button variant="primary" onClick={()=>setDialog(true)}>Add a note</Button>}/>
      <Panel title="Evidence assessment">
        <div className="row">
          <Badge tone="good">Verified</Badge>
          <Badge tone="warning">Partly supported</Badge>
          <Badge tone="danger">Contradicted</Badge>
          <Badge>Unverified</Badge>
          <Badge tone="info">Not reported</Badge>
        </div>
      </Panel>
      <div className="cols2">
        <Panel title="Note status"><Empty title="No observations yet" detail="Add a note to get started."/></Panel>
        <Panel title="Reviewer comments">
          <Field label="Comment" error="Give a reason for returning this claim."><textarea rows={3}/></Field>
          <div className="row"><Button disabled>Submit</Button><Button variant="quiet">Cancel</Button></div>
        </Panel>
      </div>
    </div>
    {dialog && <Drawer title="Add a note" onClose={()=>setDialog(false)}>
      <Field label="Observation" hint="Use fictional information only."><textarea rows={4}/></Field>
      <div className="row"><Button onClick={()=>setDialog(false)}>Cancel</Button></div>
    </Drawer>}
  </Shell>
}

export const Workspace: Story = {render: ()=><Examples/>}
export const Presenter: Story = {render: ()=><Login onLogin={()=>{}}/>}
export const ErrorState: Story = {render: ()=><Login error="Check the password and one-time code." onLogin={()=>{}}/>}
