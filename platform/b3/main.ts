import { verify } from './runtime'
async function main(){
  await verify()
  if(process.argv[2]==='worker') await (await import('./worker.js')).run()
  else if(process.argv[2]==='api') await (await import('./api.js')).start()
  else throw Error('Expected api or worker')
}
main().catch(error=>{
  console.error(error.message==='PHOTO_MISMATCH' ? error.message : 'B3_START_FAILED '+(error.code||'CONFIG'))
  process.exit(1)
})
