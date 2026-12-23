import {setTimeout as delay} from 'node:timers/promises'
import {describeError} from './diagnostics'
import {pool, log, matches} from './runtime'

const FIRST_RETRY_MS = 250
const LAST_RETRY_MS = 5000

// Returns false when there was nothing to check.
async function step(){
  await pool.query(`INSERT INTO heartbeat(singleton,last_seen) VALUES(true,clock_timestamp())
    ON CONFLICT(singleton) DO UPDATE SET last_seen=excluded.last_seen`)
  const {rows:[job]}=await pool.query(`
    WITH picked AS (
      SELECT site,photo_id FROM jobs
      WHERE result IS NULL AND (lease_until IS NULL OR lease_until<clock_timestamp())
      ORDER BY attempts,photo_id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE jobs j SET lease_until=clock_timestamp()+interval '2 seconds', attempts=attempts+1
    FROM picked p WHERE p.site=j.site AND p.photo_id=j.photo_id
    RETURNING j.*, (SELECT digest FROM photo WHERE site=j.site AND id=j.photo_id) AS digest`)
  if(!job)return false
  const trace={requestId:job.request_id,job:job.photo_id,attempt:job.attempts}
  log({...trace,event:'claimed'})
  // Deterministic interruption between claim and acknowledgement in P06.
  if(process.env.B3_PAUSE_CLAIM==='fixture') await delay(60000)
  const result=await matches(job.photo_id,job.digest)?'MATCH':'MISMATCH'
  const saved=await pool.query(`UPDATE jobs SET result=$1,lease_until=NULL
    WHERE site=$2 AND photo_id=$3 AND attempts=$4 AND result IS NULL`,
    [result,job.site,job.photo_id,job.attempts])
  if(saved.rowCount)log({...trace,event:'checked',result})
  return true
}

export async function run(){
  let retryMs=FIRST_RETRY_MS
  // A lost database is retried for as long as it takes. An unfinished claim expires and is taken again.
  for(;;){
    try{
      const worked=await step()
      retryMs=FIRST_RETRY_MS
      if(!worked)await delay(250)
    }catch(error){
      log({event:'worker_error',retryMs,...describeError(error)})
      await delay(retryMs)
      retryMs=Math.min(retryMs*2,LAST_RETRY_MS)
    }
  }
}
