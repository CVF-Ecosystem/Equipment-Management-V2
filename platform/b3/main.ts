import { describeError } from './diagnostics'

// Also used before the configuration is loaded, so it cannot depend on runtime.
function fatal(event: string, error: unknown) {
  const failure = error as { message?: string; code?: string }
  // Configuration errors are bare names such as B3_PORT. Anything else is not written out.
  const reason = /^[A-Z0-9_]+$/.test(failure?.message ?? '') ? failure.message : failure?.code || 'CONFIG'
  console.error(JSON.stringify({ time: new Date().toISOString(), event, reason, ...describeError(error) }))
  process.exit(1)
}
process.on('uncaughtException', error => fatal('crash', error))
process.on('unhandledRejection', error => fatal('crash', error))

async function main(){
  const { verify } = await import('./runtime.js')
  await verify()
  if(process.argv[2]==='worker') await (await import('./worker.js')).run()
  else if(process.argv[2]==='api') await (await import('./api.js')).start()
  else throw Error('Expected api or worker')
}
main().catch(error => fatal('B3_START_FAILED', error))
