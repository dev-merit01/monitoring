import {Paperclip} from '../../packages/ui/icons'
import {Field} from '../../packages/ui'
import type {EvidenceFile} from '../../packages/shared/evidence'

export function EvidenceInput({onChange}: {onChange?: (file?: File) => void}) {
  return <Field label="Attach evidence file" hint="PDF, Word (.docx), Excel (.xlsx), JPEG or PNG · Up to 8 MB">
    <input type="file" name="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" onChange={e=>onChange?.(e.target.files?.[0])}/>
  </Field>
}
export function FileCard({name,href,label,download}: {name:string;href?:string;label?:string;download?:string|boolean}) {
  const body=<><Paperclip size={16} aria-hidden/><span>{name}</span><b>{href?'Download':'Reference'}</b></>
  return href?<a className="hub-file" href={href} download={download??name} aria-label={label??name}>{body}</a>:<span className="hub-file">{body}</span>
}
export function EvidenceLink({file}:{file?:EvidenceFile}) {
  return file?<FileCard name={file.name} href={'/api/evidence/'+file.digest}/>:null
}
