// Register a planned module in the same catalogue consumed by the application.
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises'
const name=process.argv.slice(2).join(' ').trim()
const id=name.toLowerCase().replace(/\s+/g,'-')
if(!/^[a-z][a-z0-9-]{1,45}$/.test(id))throw Error('Choose a module name using letters, digits, spaces or hyphens.')
const catalogPath=new URL('../modules/catalog/index.json',import.meta.url)
const entries=JSON.parse(await readFile(catalogPath,'utf8'))
if(entries.some(m=>m.id===id))throw Error('This module already exists.')
const dir=new URL('../modules/'+id+'/',import.meta.url)
await mkdir(dir)
try{
 const manifest={id,name,group:'Operations',description:'Workspace for '+name+'.',position:Math.max(...entries.map(m=>m.position))+1,available:false,icon:'register'}
 await writeFile(new URL('MODULE.md',dir),'# '+name+'\n\nPlanned module. Declare permissions and service interfaces before enabling its routes.\n')
 await writeFile(catalogPath,JSON.stringify([...entries,manifest],null,2)+'\n')
}catch(e){await rm(dir,{recursive:true});throw e}
console.log('Registered planned module '+name)
