import type { State } from '../../packages/shared'
import { emptyPortfolio, type Project, type Issue } from './workflow'

export const pillars = ['Digitization & Studio Upgrade','Digital Transformation','Transmission Infrastructure','Revenue & Licensing']
export const categories = ['Technical Fault','Regulatory/BAZ','Board/Ministry Directive','Supply Chain']
export const directorates = ['Transmission/Engineering','Licensing & Revenue','News & Current Affairs','Procurement/Finance']
export const provinces = ['National','Harare','Bulawayo','Manicaland','Mashonaland Central','Mashonaland East','Mashonaland West','Masvingo','Matabeleland North','Matabeleland South','Midlands']
const projects = [
  ['Pockets Hill Studio Digitization & HD Upgrade','Harare','ebt-tv-manager',75,420000,550000,'HD studios commissioned','Pockets Hill • Training in progress','Acoustic treatment|Camera & switcher installation|Staff technical training|Go-live test broadcast'],
  ['ZBC Digital Platforms & Automated Listener Engagement Rollout','National','digital-head',85,85000,100000,'News alert subscribers, on-demand radio catch-up streams and listener feedback logs','National digital platforms • Listener feedback validation','Platform integration|Catch-up streams|Listener engagement validation'],
  ['Nationwide DTT Gap-Filler Transmitter Rollout (Phase II)','Manicaland & Matabeleland North','ebt-tv-chief',50,610000,1200000,'Population reached by terrestrial television','Manicaland • Tower installation underway; Matabeleland North • Awaiting ZESA grid connection','Site surveys|Tower installation|ZESA connection|Commissioning'],
  ['Automated Radio & TV Licence Verification Portal','National','finance-head',90,68000,75000,'Motoring database integration, digital receipts and monthly licence collection variance by province','National • Provincial reconciliation underway','Compliance integration|Digital receipting|Provincial reconciliation']
] as const
const issues = [
 ['Transmitter Fault: Montrose (Bulawayo) FM Backup Generator Failure','ebt-radio-chief','Montrose, Bulawayo','Backup generator failed','Dispatch technicians from Harare; temporary power rerouted.'],
 ['Compliance Bottleneck: Handheld POS Sync Delays (Harare CBD Blitz)','finance-head','Harare CBD','Handheld devices delayed during API synchronisation','IT and Telecoms patching sync; manual receipting active.'],
 ['Editorial / PR Matter: Audio Sync Lag on ZBC News Online Live Stream','digital-head','ZBC News online','Encoder settings under low bandwidth','Adjusted encoder bitrate settings for low-bandwidth viewers.'],
 ['Supply Chain Delay: Customs Clearance Hold-up on Studio Lighting & OB Van Spares','procurement-head','Customs clearance','Exemption documentation awaiting clearance','Engage ZIMRA with parastatal exemption clearance documents.']
] as const
export function seedActivities(state:State):State {
 const data=state.portfolio ??= emptyPortfolio()
 if(data.activitiesSeeded) return state
 const date=state.date
 const history=(action:string,note:string)=>[{by:'manager',date,action,note}]
 projects.forEach(([title,province,owner,progress,spend,budget,output,sites,phases],n)=>{
   const id='RBM-'+(n+1)
   const p:Project={id,title,owner,author:'manager',sponsor:'ceo',status:'Active',pillar:pillars[n],province,progress,health:n===2?'Delayed':'On Track',scope:sites,sites,output,outcome:output,start:date,end:'2027-12-31',currency:'USD',spend,budget,indicator:output,unit:n===3?'USD':'count',baseline:0,target:1,period:'Quarterly',actuals:[],history:history('Portfolio baseline','Fictional presentation record'),milestones:phases.split('|').map((title,j)=>({id:id+'-M'+(j+1),title,owner,due:'2027-01-31',status:j<(n===2?1:2)?'Verified':'Assigned',phase:j===(n===2?1:2)?'In Progress':'Upcoming'}))}
   data.projects.push(p)
 })
 issues.forEach(([title,owner,site,cause,plan],n)=>{
   const due=new Date(date+'T00:00:00Z');due.setUTCDate(due.getUTCDate()+(n===0?1:7))
   const i:Issue={id:'ESC-'+(n+1),title,owner,site,cause,plan,directorate:directorates[n],category:categories[[0,1,0,3][n]],description:title,source:'Incident',priority:n===0||n===3?'Urgent':'High',status:n===2?'Resolved':'In progress',reference:'',reporter:'manager',opened:date,due:due.toISOString().slice(0,10),proposals:[],reopens:0,history:history(n===2?'Resolved':n===3?'Escalated to CEO':'Logged',plan),...(n===2?{resolved:date}:n===3?{escalatedTo:'ceo'}:{})}
   data.issues.push(i)
 })
 data.activitiesSeeded=true
 return state
}
