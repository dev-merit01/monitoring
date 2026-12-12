import {z} from 'zod'

export const manifestSchema=z.strictObject({
  id:z.string().regex(/^[a-z][a-z0-9-]+$/),
  name:z.string().min(2),
  group:z.enum(['Workspace','Performance','Operations','People']),
  description:z.string().min(4),
  position:z.number().int().nonnegative(),
  available:z.boolean(),
  icon:z.enum(['register','target','chart','indicators','returns','reminders','reports','people'])
})
export type ModuleManifest=z.infer<typeof manifestSchema>
export function registry(entries:unknown):ModuleManifest[]{
 const modules=z.array(manifestSchema).parse(entries)
 if(new Set(modules.map(m=>m.id)).size!==modules.length)throw Error('Duplicate module identifier')
 return modules.sort((a,b)=>a.position-b.position)
}
