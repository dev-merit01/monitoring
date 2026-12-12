export const departments = ['HR','Finance','Research','Digital','Studio','Outreach','Secretariat'] as const
export const initialActor='manager'
export interface Identity { id:string; name:string; role:string; dept:string; person:string }
const people: Identity[]=[]
function add(id:string,name:string,role:string,dept='Corporate',person=id){
  people.push({id,name,role,dept,person})
}
add('manager','Alex Ncube','M&E Manager')
add('reviewer','Sam Moyo','M&E Officer')
add('hr','Tari Dube','HR data owner','HR')
add('head','Rudo Ndlovu','HR department head','HR')
add('ceo','Chris Marufu','CEO')
add('consultant','Luca Neri','Consultant')
add('moderator','Jo Nkomo','Moderator')
add('secretary','Lee Danda','Board Secretariat')
add('chair','Pat Chuma','Board Chair')
add('member','Tai Nyoni','Committee member')
add('executive','Mira Costa','Executive')
add('auditor','Kim Phiri','Internal Audit')
add('external','Ali Fox','External reviewer')
add('admin','Max Vale','Platform Admin')
for (const [i,dept] of departments.slice(1).entries()) {
  add(dept.toLowerCase(),['Theo Kari','Jules Brook','Eli Manda','Rene Zo','Sky Grey','Indi Jones'][i],dept+' data owner',dept)
  add(dept.toLowerCase()+'-head',['Sally Long','Ari Mula','Mo Ran','Cam Chase','Van Ellis','Tendai Zulu'][i],dept+' department head',dept)
}
export const roster:Record<string,Identity>=Object.fromEntries(people.map(p=>[p.id,p]))
export class Denied extends Error {}
export class Conflict extends Error {}
export function check(condition:unknown,message='This role does not have permission for that action.'):asserts condition{
 if(!condition) throw new Denied(message)
}
export function ensure(condition:unknown,message:string): asserts condition { if(!condition) throw new Error(message) }
export function identity(id:string) {
 check(Object.hasOwn(roster,id),'Unknown identity.')
 return roster[id]
}
export function isOwner(id:string) {return identity(id).role.endsWith('data owner')}
export function isHead(id:string) {return identity(id).role.endsWith('department head')}
export function canNote(id:string){return isOwner(id)||isHead(id)||['manager','reviewer'].includes(id)}
export function canReadNotes(id:string){return canNote(id)||id==='auditor'}
