const originalDepartments = [
  'HR',
  'Finance',
  'Research',
  'Digital',
  'Studio',
  'Outreach',
  'Secretariat',
] as const
export const departments = [
  ...originalDepartments,
  'EBT Radio',
  'EBT TV',
  'EBT OB',
  'IT',
  'Radio Services',
  'News and Current Affairs',
  'Transport',
  'Procurement',
] as const
export const departmentLabel = (dept: string) =>
  dept === 'Digital' ? 'ZBC Digital · Social Media' : dept
export const initialActor = 'manager'
export interface Identity {
  id: string
  name: string
  role: string
  dept: string
  person: string
}
const people: Identity[] = []
function add(
  id: string,
  name: string,
  role: string,
  dept = 'Corporate',
  person = id,
) {
  people.push({ id, name, role, dept, person })
}
add('manager', 'Blessing Muchineuta', 'M&E Manager')
add('reviewer', 'Rumbidzai Mavhunga', 'M&E Officer')
add('hr', 'Tariro Chikonde', 'HR data owner', 'HR')
add('head', 'Rudo Mapuranga', 'HR department head', 'HR')
add('ceo', 'Sugar Chagonda', 'CEO')
add('consultant', 'Farai Mugariri', 'Consultant')
add('moderator', 'Vimbai Chitiyo', 'Moderator')
add('secretary', 'Nyasha Muchena', 'Board Secretariat')
add('chair', 'Helliate Rushwaya', 'Board Chair')
add('member', 'Tanaka Chikowore', 'Committee member')
add('executive', 'Chipo Madzima', 'Executive')
add('auditor', 'Rutendo Makoni', 'Internal Audit')
add('external', 'Tawanda Mutasa', 'External reviewer')
add('admin', 'Kudzai Chikomo', 'Platform Admin')
for (const [i, dept] of originalDepartments.slice(1).entries()) {
  add(
    dept.toLowerCase(),
    [
      'Simbarashe Marufu',
      'Chiedza Mudzimba',
      'Takudzwa Chivasa',
      'Rufaro Maturure',
      'Tapiwa Chinyere',
      'Kundai Murehwa',
    ][i],
    dept + ' data owner',
    dept,
  )
  add(
    dept.toLowerCase() + '-head',
    [
      'Tsitsi Matanda',
      'Anesu Marondera',
      'Panashe Mudavanhu',
      'Shamiso Chitiga',
      'Tinotenda Manyika',
      'Ropafadzo Murwira',
    ][i],
    dept + ' department head',
    dept,
  )
}
// Fictional people and operational assignments used for the ZBC presentation.
const responders = new Set<string>()
const observers = new Set<string>()
for (const [dept, manager, chief, engineer] of [
  ['EBT Radio', 'Tinashe Zitsanza', 'Nokuthula Sibanda', 'Tafadzwa Hove'],
  ['EBT TV', 'Farai Ncube', 'Ropafadzo Duri', 'Takunda Zulu'],
  ['EBT OB', 'Nyasha Ndlovu', 'Tatenda Moyo', 'Shamiso Dube'],
  ['IT', 'Tawanda Manda', 'Rutendo Zenda', 'Munashe Chari'],
]) {
  const id = dept.toLowerCase().replace(' ', '-')
  add(id + '-manager', manager, dept + ' Manager', dept)
  add(
    id + '-chief',
    chief,
    dept === 'IT' ? 'IT Chief' : dept + ' Chief Engineer',
    dept,
  )
  add(id + '-owner', engineer, dept + ' data owner', dept)
  responders.add(id + '-manager')
  observers.add(id + '-chief')
}
for (const [dept, name, head, owner] of [
  ['Radio Services', 'Albert Chekayi', 'Chipo Nhema', 'Tendai Dube'],
  ['News and Current Affairs', 'Rudo Nyoni', 'Tariro Mandi', 'Vimbai Hove'],
  ['Transport', 'Musa Ndlovu', 'Rufaro Gumbo', 'Tawanda Moyo'],
  ['Finance', 'Tsitsi Dube', '', ''],
]) {
  const id = dept.toLowerCase().replaceAll(' ', '-')
  add('director-' + id, name, 'Director of ' + dept, dept)
  observers.add('director-' + id)
  if (head) {
    add(id + '-head', head, dept + ' department head', dept)
    add(id + '-owner', owner, dept + ' data owner', dept)
  }
}
add('radio-zimbabwe-manager', 'Sifelani Chikwape', 'Radio Zimbabwe Station Manager', 'Radio Services')
add('coo', 'Tapiwa Mudzamba', 'Chief Operating Officer')
add('oversea', 'Edmore Gosha', 'Engineering Overseer', 'EBT')
add(
  'procurement-head',
  'Rudo Chuma',
  'Procurement department head',
  'Procurement',
)
add(
  'procurement-owner',
  'Tariro Ncube',
  'Procurement data owner',
  'Procurement',
)
export const isTechnicalManager = (id: string) => responders.has(id)
export const isTechnicalChief = (id: string) =>
  observers.has(id) && id.endsWith('-chief')
export const canSubmitReturn = (id: string) =>
  isTechnicalChief(id) || (isHead(id) && !isTechnicalManager(id))
export const engineeringUnits = ['EBT Radio', 'EBT TV', 'EBT OB'] as const
export const readsBoardReports = (actor: string) =>
  ['ceo','coo','chair','member','executive'].includes(actor)
export const observesDepartment = (actor: string) => observers.has(actor)
export const roster: Record<string, Identity> = Object.fromEntries(
  people.map((p) => [p.id, p]),
)
export const namedStaffIds = [
  'ceo', 'coo', 'manager', 'oversea', 'director-radio-services',
  'ebt-radio-manager', 'radio-zimbabwe-manager', 'chair',
]
export function namedStaffEmail(id: string) {
  if (namedStaffIds.includes(id)) return roster[id].name.toLowerCase().replaceAll(' ', '.') + '@zbc.co.zw'
}
export class Denied extends Error {}
export class Conflict extends Error {}
export function check(
  condition: unknown,
  message = 'This role does not have permission for that action.',
): asserts condition {
  if (!condition) throw new Denied(message)
}
export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
export function identity(id: string) {
  check(Object.hasOwn(roster, id), 'Unknown identity.')
  return roster[id]
}
export function isOwner(id: string) {
  return identity(id).role.endsWith('data owner')
}
export function isHead(id: string) {
  return responders.has(id) || identity(id).role.endsWith('department head')
}

// Reporting relationships for the fictional presentation roster.
export function reportsTo(id: string): Identity | undefined {
  const person = identity(id)
  const team = people.filter(p => p.dept === person.dept)
  if (id === 'radio-zimbabwe-manager') return roster['director-radio-services']
  if (isTechnicalChief(id)) return team.find(p => isTechnicalManager(p.id))
  if (isOwner(id)) return team.find(p => isTechnicalChief(p.id)) ?? team.find(p => isHead(p.id))
  if (isHead(id)) return team.find(p => p.id.startsWith('director-')) ??
    roster[engineeringUnits.some(unit => unit === person.dept) ? 'oversea' : 'coo']
  if (id.startsWith('director-') || id === 'oversea') return roster.coo
  if (['coo','manager','executive'].includes(id)) return roster.ceo
  if (id === 'reviewer') return roster.manager
  if (['secretary','member','ceo'].includes(id)) return roster.chair
  return undefined
}
