import {Paperclip} from '../../packages/ui/icons'
import {Field} from '../../packages/ui'
import type {EvidenceFile} from '../../packages/shared/evidence'

export function EvidenceInput({onChange}: {onChange?: (file?: File) => void}) {
  return <Field label="Attach evidence file" hint="PDF, Word (.docx), Excel (.xlsx), JPEG or PNG · Up to 8 MB">
    <input type="file" name="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" onChange={e=>onChange?.(e.target.files?.[0])}/>
  </Field>
}
export function EvidenceLink({file}: {file?: EvidenceFile}) {
  return file ? <a className="evidence-link" href={'/api/evidence/'+file.digest} download={file.name}><Paperclip size={15} aria-hidden/>{file.name}</a> : null
}
