import {openStore,tick} from '../api/dispatch'
if(!process.env.DEMO_DATABASE_URL)throw new Error('Use the in-process worker for embedded storage.')
const {db,store}=await openStore(process.env)
let running=true
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{running=false})
let delay=1000
while(running){
 try{await tick(store);delay=30000}
 catch{console.error('Delivery pass failed. Retrying.');delay=Math.min(delay*2,120000)}
 for(let left=delay;running&&left>0;left-=1000)await new Promise(r=>setTimeout(r,1000))
}
await db.close()
