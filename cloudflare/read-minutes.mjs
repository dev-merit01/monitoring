import {Unzip,UnzipInflate} from 'fflate'

const maxText=120000
function docx(bytes){
  const parts=[]
  let total=0,found=false,complete=false
  const zip=new Unzip(entry=>{
    if(entry.name!=='word/document.xml')return
    if(found)throw Error('Duplicate Word document body.')
    found=true
    entry.ondata=(error,chunk,final)=>{
      if(error)throw error
      total+=chunk.length
      if(total>8*1024*1024)throw Error('Word document body is too large.')
      parts.push(chunk)
      complete=final
    }
    entry.start()
  })
  zip.register(UnzipInflate)
  for(let i=0;i<bytes.length;i+=4096)zip.push(bytes.subarray(i,i+4096),i+4096>=bytes.length)
  if(!complete)throw Error('Missing Word document body.')
  const xmlBytes=new Uint8Array(total)
  let offset=0
  for(const chunk of parts){xmlBytes.set(chunk,offset);offset+=chunk.length}
  const xml=new TextDecoder().decode(xmlBytes)
  if(/<!DOCTYPE/i.test(xml))throw Error('Unsupported Word document.')
  const dom=new DOMParser().parseFromString(xml,'application/xml')
  if(dom.getElementsByTagName('parsererror').length)throw Error('Invalid Word document.')
  const elements=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name))
  const content=node=>elements(node,'t').map(t=>t.textContent).join('')
  const body=elements(dom,'body')[0]
  if(!body)throw Error('Missing Word document body.')
  const lines=[]
  for(const block of body.children){
    if(block.localName==='p')lines.push(content(block))
    if(block.localName==='tbl'){
      const rows=Array.from(block.children).filter(e=>e.localName==='tr').map(tr=>Array.from(tr.children).filter(e=>e.localName==='tc').map(cell=>elements(cell,'p').map(content).join(' ').trim()))
      const labels=rows[0]??[]
      if(labels.some(x=>/^(decision|resolution)$/i.test(x)))for(const row of rows.slice(1)){
        row.forEach((v,j)=>{if(v&&labels[j])lines.push(labels[j]+': '+v)})
      }else for(const row of rows)lines.push(...row)
    }
  }
  return lines.join('\n')
}
async function legacyWord(bytes){
  const CFB=await import('cfb')
  const lib=CFB.default??CFB
  const archive=lib.read(bytes,{type:'array'})
  const stream=name=>{
    const entry=lib.find(archive,'/'+name)
    if(!entry?.content)throw Error('Unreadable Word document. Save it as DOCX and retry.')
    return new Uint8Array(entry.content)
  }
  const data=stream('WordDocument')
  const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength)
  const fib=view(data)
  if(fib.getUint16(0,true)!==0xa5ec || fib.getUint16(10,true)&0x0100)throw Error('Choose an unlocked Word document.')
  const table=stream(fib.getUint16(10,true)&0x0200?'1Table':'0Table'),t=view(table)
  const start=fib.getUint32(0x1a2,true),end=start+fib.getUint32(0x1a6,true)
  if(end>table.length)throw Error('Invalid Word piece table.')
  let pos=start
  while(pos<end&&table[pos]===1)pos+=3+t.getUint16(pos+1,true)
  if(table[pos]!==2)throw Error('Save the legacy document as DOCX and retry.')
  const n=(t.getUint32(pos+1,true)-4)/12
  if(!Number.isInteger(n)||n<1||pos+5+12*n+4>end)throw Error('Invalid Word text map.')
  pos+=5
  const main=fib.getUint32(76,true)
  if(main>maxText)throw Error('Split these minutes into smaller sections.')
  const lines=[]
  for(let i=0;i<n;i++){
    const first=t.getUint32(pos+4*i,true)
    if(first>=main)break
    const length=Math.min(main,t.getUint32(pos+4*(i+1),true))-first
    const location=t.getUint32(pos+4*(n+1)+8*i+2,true)
    const single=Boolean(location&0x40000000)
    const offset=(location&0x3fffffff)/(single?2:1)
    const last=offset+length*(single?1:2)
    if(length<0||last>data.length||!Number.isInteger(offset))throw Error('Invalid Word text range.')
    lines.push(new TextDecoder(single?'windows-1252':'utf-16le').decode(data.subarray(offset,last)))
  }
  return lines.join('').replace(/[\r\x07]/g,'\n')
}
async function pdf(bytes){
  const lib=await import('pdfjs-dist/build/pdf.mjs')
  lib.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs'
  const task=lib.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:false})
  try{
    const doc=await task.promise
    const lines=[]
    let length=0
    for(let i=1;i<=doc.numPages;i++){
      const page=await doc.getPage(i)
      const content=await page.getTextContent()
      const text=content.items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':' '):'').join('')
      length+=text.length
      if(length>maxText)throw Error('Split these minutes into smaller sections.')
      lines.push(text)
      page.cleanup()
    }
    return lines.join('\n')
  }finally{await task.destroy()}
}
export async function readMinutes(file){
  if(!file.size||file.size>8*1024*1024)throw Error('Choose a document up to 8 MB.')
  const bytes=new Uint8Array(await file.arrayBuffer())
  const ext=file.name.split('.').at(-1).toLowerCase()
  let text
  if(ext==='pdf')text=await pdf(bytes)
  else if(ext==='docx')text=docx(bytes)
  else if(ext==='doc')text=await legacyWord(bytes)
  else throw Error('Choose a PDF, DOCX or DOC file.')
  text=text.replaceAll('\0','').trim()
  if(text.length<2)throw Error('No readable text found. Use an unlocked, searchable document.')
  if(text.length>maxText)throw Error('Split these minutes into sections under 120,000 characters.')
  return text
}
