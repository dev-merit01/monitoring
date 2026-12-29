import {mkdir,writeFile,readFile,rename,rm,mkdtemp} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'

export async function snapshot(db){
  const mount=process.env.RAILWAY_VOLUME_MOUNT_PATH
  if(!mount)throw Error('Private export requires the Railway volume mount.')
  const root=join(mount,'zbc-private-export')
  await mkdir(root,{mode:0o700,recursive:true})
  const final=join(root,'snapshot')
  try{
    await readFile(join(final,'SHA256SUMS'),'utf8')
    return
  }catch(e){if(e.code!=='ENOENT')throw e}
  const head=await db.query('SELECT revision FROM meridian.head WHERE tenant=$1',['demo-broadcasting'])
  if(!head.rows.length)throw Error('Refusing to snapshot an empty workspace.')
  const tmp=await mkdtemp(join(root,'.pending-'))
  try{
    const archive=Buffer.from(await (await db.dumpDataDir('gzip')).arrayBuffer())
    await writeFile(join(tmp,'source.tar.gz'),archive,{mode:0o600,flag:'wx',flush:true})
    await promisify(execFile)(process.execPath,[fileURLToPath(new URL('./prepare-roster.mjs',import.meta.url)),join(tmp,'accounts.sql')])
    const checksum=value=>createHash('sha256').update(value).digest('hex')
    await writeFile(join(tmp,'SHA256SUMS'),checksum(archive)+'  source.tar.gz\n'+checksum(await readFile(join(tmp,'accounts.sql')))+'  accounts.sql\n',{mode:0o600,flag:'wx',flush:true})
    await rename(tmp,final)
    console.log('Private migration snapshot ready on the mounted volume.')
  }finally{await rm(tmp,{recursive:true,force:true})}
}
