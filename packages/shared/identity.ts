export const departments = ['HR','Finance','Research','Digital','Studio','Outreach','Secretariat'] as const
export const initialActor='manager'
export interface Identity { id:string; name:string; role:string; dept:string; person:string }
const people: Identity[]=[]
function add(id:string,name:string,role:string,dept='Corporate',person=id){
  people.push({id,name,role,dept,person})
}
add('manager','Tendai Chiweshe','M&E Manager')
add('reviewer','Rumbidzai Mavhunga','M&E Officer')
add('hr','Tariro Chikonde','HR data owner','HR')
add('head','Rudo Mapuranga','HR department head','HR')
add('ceo','Tinashe Gwarada','CEO')
add('consultant','Farai Mugariri','Consultant')
add('moderator','Vimbai Chitiyo','Moderator')
add('secretary','Nyasha Muchena','Board Secretariat')
add('chair','Tatenda Mupfumi','Board Chair')
add('member','Tanaka Chikowore','Committee member')
add('executive','Chipo Madzima','Executive')
add('auditor','Rutendo Makoni','Internal Audit')
add('external','Tawanda Mutasa','External reviewer')
add('admin','Kudzai Chikomo','Platform Admin')
for (const [i,dept] of departments.slice(1).entries()) {
  add(dept.toLowerCase(),['Simbarashe Marufu','Chiedza Mudzimba','Takudzwa Chivasa','Rufaro Maturure','Tapiwa Chinyere','Kundai Murehwa'][i],dept+' data owner',dept)
  add(dept.toLowerCase()+'-head',['Tsitsi Matanda','Anesu Marondera','Panashe Mudavanhu','Shamiso Chitiga','Tinotenda Manyika','Ropafadzo Murwira'][i],dept+' department head',dept)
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
