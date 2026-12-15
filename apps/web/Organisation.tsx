import { useState } from 'react'
import { departmentLabel, departments, roster } from '../../packages/shared'
import { Empty, Field, PageTitle, Panel } from '../../packages/ui'

const sections = [
  { name: 'Executive offices', units: ['Corporate'] },
  {
    name: 'EBT · Engineering',
    units: ['EBT', 'EBT Radio', 'EBT TV', 'EBT OB'],
  },
  { name: 'IT & digital', units: ['IT', 'Digital'] },
  {
    name: 'Director portfolios',
    units: [
      'Radio Services',
      'News and Current Affairs',
      'Transport',
      'Finance',
    ],
  },
  {
    name: 'Other departmental teams',
    units: departments.filter((d) =>
      [
        'Procurement',
        'HR',
        'Research',
        'Studio',
        'Outreach',
        'Secretariat',
      ].includes(d),
    ),
  },
]
export default function Organisation() {
  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const people = Object.values(roster)
  const groups = sections
    .map((group) => ({
      ...group,
      units: group.units
        .map((unit) => {
          const staff = people.filter(
            (p) =>
              p.dept === unit &&
              (unit !== 'Corporate' ||
                ['ceo', 'coo', 'oversea', 'manager', 'reviewer'].includes(
                  p.id,
                )),
          )
          const label =
            unit === 'Corporate'
              ? 'Executive and M&E offices'
              : unit === 'EBT OB'
                ? 'EBT OB · Outside Broadcast'
                : departmentLabel(unit)
          return {
            label,
            staff: staff.filter((p) =>
              [group.name, label, p.name, p.role]
                .join(' ')
                .toLowerCase()
                .includes(needle),
            ),
          }
        })
        .filter((u) => u.staff.length),
    }))
    .filter((g) => g.units.length)
  return (
    <div className="stack directory">
      <PageTitle
        title="ZBC organisation"
        subtitle="Presentation directory · Fictional staff and demonstration assignments"
      />
      <Field label="Find a team, role or person">
        <input
          type="search"
          placeholder="Search by name, role or team"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Field>
      {groups.map((group) => (
        <Panel key={group.name} title={group.name}>
          <div className="team-grid">
            {group.units.map((unit) => (
              <section className="team-card" key={unit.label}>
                <h3>{unit.label}</h3>
                <ul>
                  {unit.staff.map((p) => (
                    <li key={p.id}>
                      <span className="staff-initials" aria-hidden>{p.name.split(' ').slice(0, 2).map(part => part[0]).join('')}</span>
                      <span><strong>{p.name}</strong><small>{p.role}</small></span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Panel>
      ))}
      {!groups.length && <Empty title="No matching teams or people" />}
    </div>
  )
}
