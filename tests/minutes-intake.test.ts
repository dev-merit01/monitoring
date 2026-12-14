import {test} from 'node:test'
import assert from 'node:assert/strict'
import {zipSync,strToU8} from 'fflate'
import {PDFDocument} from 'pdf-lib'
import {readMinutes} from '../apps/api/minutes-reader'
import {minuteDrafts} from '../modules/matters/minute-drafts'

const lines=['Minute 4: Studio repairs','Matter: The standby alarm failed.',
  'Resolution: Repair the alarm.','Owner: EBT TV','Due date: 10 July',
  'Minute 5: Connectivity','Issue: The newsroom link dropped.',
  'The committee agreed that IT will test the link.']
test('PDF and Word extraction preserve both draft decisions and recorded assignment hints',async()=>{
  const pdf=await PDFDocument.create()
  const page=pdf.addPage()
  lines.forEach((line,i)=>page.drawText(line,{x:36,y:760-i*24,size:11}))
  const word=zipSync({'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+lines.map(l=>'<w:p><w:r><w:t>'+l+'</w:t></w:r></w:p>').join('')+'</w:body></w:document>')})
  for(const [format,bytes] of [['docx',word],['pdf',await pdf.save()]] as const){
    const drafts=minuteDrafts(await readMinutes(Buffer.from(bytes),format))
    assert.equal(drafts.length,2)
    assert.deepEqual(drafts[0],{matter:'The standby alarm failed.',resolution:'Repair the alarm.',reference:'Minute 4',instructions:'Owner: EBT TV\nDue date: 10 July'})
    assert.equal(drafts[1].resolution,'IT will test the link.')
  }
  assert.deepEqual(minuteDrafts('Welcome and introductions.'),[])
  await assert.rejects(readMinutes(Buffer.from('invalid'),'pdf'))
})
