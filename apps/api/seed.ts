import {presentationSeed} from '../../modules/returns/presentation'
import {connect,migrate,Store,clearDemo} from '../../packages/db/index.ts'
import {type State} from '../../packages/shared/index.ts'
import {dbConfig} from './dispatch.ts'

const options=process.argv.slice(2)
if(options.length && (options.length!==1 || options[0]!=='--reset-demo'))throw new Error('Unknown seed option.')
const db=await connect(dbConfig(process.env))
try{
 await migrate(db)
 const store=new Store<State>(db)
 if(options[0]==='--reset-demo')await clearDemo(db)
 const created=await store.seed(presentationSeed)
 if(!await store.verify())throw new Error('Inconsistent event chain.')
 console.log(created?'Created a fresh fictional tenant.':'Fictional tenant already exists. No change.')
} finally {await db.close()}
