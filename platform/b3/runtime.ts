import {Pool} from 'pg'
import {access, readFile, realpath} from 'node:fs/promises'
import {readFileSync, constants, realpathSync} from 'node:fs'
import {join, resolve, dirname, basename, isAbsolute} from 'node:path'
import {createHash} from 'node:crypto'
import {describeError} from './diagnostics'

function required(name: string) {
  const value = process.env[name]
  if (!value?.trim()) throw Error(name)
  return value
}
function numberOf(name: string) {
  const value = required(name)
  if (!/^\d+$/.test(value) || +value < 1024 || +value > 65535) throw Error(name)
  return Number(value)
}
const env = required('B3_ENV')
if (!['test','restore'].includes(env)) throw Error('B3_ENV')
export const sessionMode = required('B3_SESSION_MODE')
if (sessionMode !== 'synthetic' && (sessionMode !== 'identity' || env !== 'test')) throw Error('B3_SESSION_MODE')
export const port = numberOf('B3_PORT')
const dbPort = numberOf('B3_DB_PORT')
if (dbPort === port) throw Error('B3_DB_PORT')
const password = required('B3_DB_PASSWORD')
const root = resolve(__dirname,'..')
export const webRoot = join(root,'web-dist')
// X06. How long a report may calculate. Only a test with its own clock can shorten it, to reach the limit.
export const reportLimitMs = env==='test' && process.env.B3_CLOCK==='fixture' && /^\d+$/.test(process.env.B3_REPORT_MS ?? '')
  ? Number(process.env.B3_REPORT_MS) : 30_000
export const files = required('B3_FILES')
const run = dirname(dirname(files))
if (!isAbsolute(files) || !/^[a-f0-9]{12}$/.test(basename(run))
    || files !== join(root,'.runtime',basename(run),env,'files')
    || realpathSync(files) !== files) throw Error('B3_FILES')

export const pool = new Pool({
  host:'127.0.0.1', port:dbPort, user:'b3', database:'b3_'+env, password,
  connectionTimeoutMillis:1500, query_timeout:5000, max:8, ssl:false,
  // The database gives up before the client does, so no abandoned statement or lock stays behind.
  statement_timeout:4000, lock_timeout:3000, idle_in_transaction_session_timeout:5000
})
export function log(data: object) {
  // Machine time, not the fixture clock.
  console.log(JSON.stringify({time:new Date().toISOString(),env,...data}))
}
pool.on('error',error=>log({event:'database_unavailable',...describeError(error)}))
export function now():number {
  if(env==='test' && process.env.B3_CLOCK==='fixture'){
    const ms=Number(readFileSync(join(dirname(files),'clock'),'utf8'))
    if(!Number.isSafeInteger(ms)||ms<=0)throw Error('invalid fixture time')
    return ms
  }
  return Date.now()
}
const photoTypes = [['.png','image/png'],['.jpg','image/jpeg']]
// The stored bytes and their type, only when they still have the recorded digest.
export async function readPhotoFile(id:string,digest:string) {
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return
  for(const [extension,type] of photoTypes){
    const file = join(files,id+extension)
    try {
      if(await realpath(file)!==file) continue
      const bytes = await readFile(file)
      if(createHash('sha256').update(bytes).digest('hex')===digest) return {bytes,type}
    } catch {}
  }
}
export async function matches(id:string,digest:string) {
  return !!await readPhotoFile(id,digest)
}
export async function verify() {
  await access(files,constants.R_OK|constants.W_OK)
  const db=await pool.query('SELECT current_database() AS name')
  if(db.rows[0].name!=='b3_'+env) throw Error('B3_DB_PORT')
  const { rows: [schema] } = await pool.query("SELECT to_regclass('public.b5_schema') IS NOT NULL AS identity")
  if (schema.identity !== (sessionMode === 'identity')) throw Error('B3_SESSION_MODE')
  if (schema.identity && (await pool.query('SELECT 1 FROM b5_schema WHERE version = 1')).rowCount !== 1) {
    throw Error('B5_SCHEMA')
  }
  for (const row of (await pool.query('SELECT id,digest FROM photo WHERE repair_id IS NOT NULL')).rows)
    if (!await matches(row.id,row.digest)) throw Error('PHOTO_MISMATCH')
}
export async function ready() {
  try {
    await access(files,constants.R_OK|constants.W_OK)
    const rows=await pool.query("SELECT 1 FROM heartbeat WHERE last_seen>clock_timestamp()-interval '3 seconds'")
    return rows.rowCount===1
  } catch { return false }
}
