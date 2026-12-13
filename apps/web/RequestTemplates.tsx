import { useState } from 'react'
import { Button, Field, Panel } from '../../packages/ui'
import type { RequestTemplate } from '../../modules/returns/workflow'
import type { Run } from './Workspace'

export default function RequestTemplates({
  templates,
  run,
  busy,
}: {
  templates: RequestTemplate[]
  run: Run
  busy: boolean
}) {
  const [selected, select] = useState('')
  const current = templates.find((t) => t.name === selected)
  const [error, fail] = useState('')
  async function save(next: RequestTemplate[], name: string) {
    if (
      await run(
        { type: 'departmentUpdate', op: 'templates', templates: next },
        'Request templates saved.',
      )
    ) {
      select(name)
      fail('')
    }
  }
  return (
    <Panel
      title="Request templates"
      subtitle="Set reusable instructions and deadlines. You can adjust them for each request."
    >
      <Field label="Template to edit">
        <select
          value={selected}
          onChange={(e) => {
            select(e.target.value)
            fail('')
          }}
        >
          <option value="">New template</option>
          {templates.map((t) => (
            <option key={t.name}>{t.name}</option>
          ))}
        </select>
      </Field>
      <form
        key={selected}
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          const value = (k: string) => String(form.get(k) ?? '').trim()
          const template = {
            name: value('name'),
            title: value('title'),
            instructions: value('instructions'),
            days: Number(value('days')),
          }
          if (
            templates.some(
              (t) =>
                t !== current &&
                t.name.toLowerCase() === template.name.toLowerCase(),
            )
          ) {
            fail('Choose a unique template name.')
            return
          }
          void save(
            current
              ? templates.map((t) => (t === current ? template : t))
              : [...templates, template],
            template.name,
          )
        }}
      >
        <div className="cols2">
          <Field label="Template name">
            <input
              name="name"
              required
              maxLength={160}
              defaultValue={current?.name}
            />
          </Field>
          <Field label="Days to respond">
            <input
              type="number"
              name="days"
              required
              min={0}
              max={365}
              defaultValue={current?.days ?? 7}
            />
          </Field>
        </div>
        <Field label="Default request title">
          <input
            name="title"
            required
            maxLength={160}
            defaultValue={current?.title}
          />
        </Field>
        <Field label="Default instructions and evidence needed">
          <textarea
            name="instructions"
            required
            maxLength={4000}
            defaultValue={current?.instructions}
          />
        </Field>
        {error && <p role="alert">{error}</p>}
        <div className="row">
          <Button
            disabled={busy || (!current && templates.length >= 20)}
            type="submit"
            variant="primary"
          >
            Save template
          </Button>
          {current && (
            <Button
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm('Remove this template from future requests?')
                )
                  void save(
                    templates.filter((t) => t !== current),
                    '',
                  )
              }}
            >
              Remove template
            </Button>
          )}
        </div>
      </form>
    </Panel>
  )
}
