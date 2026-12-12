export function openMatter(id:string,go:(page:string)=>void){
 go('board')
 const next='matter='+encodeURIComponent(id)
 if(location.hash==='#'+next)window.dispatchEvent(new HashChangeEvent('hashchange'))
 else location.hash=next
}
