import { createService } from './service.ts'
const service=await createService(process.env)
const host=process.env.API_BIND==='0.0.0.0'?'0.0.0.0':'127.0.0.1'
await service.app.listen(4100,host)
console.log('Local demonstration API ready on port 4100.')
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await service.close();process.exit(0)})
