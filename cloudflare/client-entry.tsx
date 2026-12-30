import {createRoot} from 'react-dom/client'
import {Workspace} from '../apps/web/Workspace'
import {remote,ApiError,type Transport} from '../apps/web/transport'
import '../packages/ui/styles.css'
import '../apps/web/workspace.css'

const transport: Transport = {
  ...remote,
  async send(path,body){
    const upload=body?.command as {type?:string;file?:File}|undefined
    if(path!=='command'||upload?.type!=='uploadMinutes'||!(upload.file instanceof File))return remote.send(path,body)
    const {file,...command}=upload
    const {readMinutes}=await import('./read-minutes.mjs')
    const form=new FormData()
    form.set('text',await readMinutes(file))
    form.set('file',file)
    form.set('envelope',JSON.stringify({...body,command}))
    const response=await fetch('/api/minutes-file',{method:'POST',body:form,credentials:'same-origin'})
    const result=await response.json()
    if(!response.ok)throw new ApiError(result.error??'Upload failed.',response.status)
    return result
  }
}
createRoot(document.getElementById('app')!).render(<Workspace transport={transport}/>)
