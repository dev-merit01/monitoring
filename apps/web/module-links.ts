export function openMatter(id:string,go:(page:string)=>void, action?:string){
 go('board')
 const next=new URLSearchParams(action ? {matter:id, action} : {matter:id}).toString()
 if(location.hash==='#'+next)window.dispatchEvent(new HashChangeEvent('hashchange'))
 else location.hash=next
}
