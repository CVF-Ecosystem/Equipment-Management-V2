import type { PoolClient } from 'pg';
import { hash, id, identifier, note, Rejected, requireInput, type Result, type User } from './http';
import { ensureSessionCurrent } from './identity';
import { now } from './runtime';
import { trimCell } from './catalog-import';
import { memberNames } from './names';
import { cycleInterval, cycleLabels, parseCycleRequest, previewCycleDue, createBatchCycle, vietnamDate } from './cycle';

type Body = Record<string, unknown>;
type Template = { id: string; group: string; system: string; kind: 'SERVICE' | 'OVERHAUL';
  job: string; months: number | null; hours: number | null; revision: number };
type Asset = { id: string; code: string; group_code: string };
type Create = Extract<ReturnType<typeof parseCycleRequest>, {action:'CREATE'}>;
const day = 86_400_000;
// Object field order is immaterial. Preserve array order for the line numbers.
function digest(value: object) {
  return hash(JSON.stringify(value, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item));
}
const columns = 't.id, t.group_code AS "group", t.system, t.kind, t.job, t.months, t.hours::float8, t.revision';

export async function batchOverview(db: PoolClient, user: User) {
  const { rows: groups } = await db.query('SELECT code,name FROM catalog_group WHERE site=$1 ORDER BY code',[user.site]);
  const { rows: templates } = await db.query(`
    SELECT ${columns}, (SELECT jsonb_agg(jsonb_build_object('revision',h.revision,'actor',h.actor,
      'atMs',h.at_ms,'reason',h.reason,'job',h.job,'months',h.months,'hours',h.hours) ORDER BY h.revision)
      FROM maintenance_template_event h WHERE (h.site,h.template_id)=(t.site,t.id)) AS history
    FROM maintenance_template t WHERE t.site=$1 ORDER BY t.group_code,t.system,t.kind`,[user.site]);
  const actors = templates.flatMap(template => (template.history as { actor: string }[] | null)?.map(event => event.actor) ?? []);
  return { today:vietnamDate(now()), groups, templates, ...await memberNames(db, user.site, actors) };
}

async function save(db: PoolClient, user: User, data: Body, reason: string) {
  const { group, revision } = data;
  requireInput(Object.keys(data).length===9 && typeof group==='string' && trimCell(group).length>0 && !group.includes('\0'));
  const { system, kind, job } = cycleLabels(data.system,data.job,data.kind);
  const { months,hours } = cycleInterval(data);
  const groupRow = await db.query('SELECT 1 FROM catalog_group WHERE site=$1 AND code=$2 FOR SHARE',[user.site,group]);
  requireInput(groupRow.rowCount,404,'NOT_FOUND');
  const fields = [user.site,group,system,kind,job,months,hours];
  const result = revision === 0
    ? await db.query(`INSERT INTO maintenance_template(site,group_code,system,kind,job,months,hours,id,revision)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,1) ON CONFLICT DO NOTHING RETURNING id,revision`,[...fields,id()])
    : await db.query(`UPDATE maintenance_template SET job=$5,months=$6,hours=$7,revision=revision+1
        WHERE site=$1 AND group_code=$2 AND system=$3 AND kind=$4 AND revision=$8 RETURNING id,revision`,[...fields,revision]);
  requireInput(result.rowCount,409,revision===0?'DUPLICATE':'STALE');
  await ensureSessionCurrent(db,user);
  const saved = result.rows[0];
  await db.query(`INSERT INTO maintenance_template_event(site,template_id,revision,actor,at_ms,reason,job,months,hours)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[user.site,saved.id,saved.revision,user.member,now(),reason,job,months,hours]);
  return saved;
}

function rowCode(raw: unknown) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) return '';
  const code=(raw as Body).code;
  return typeof code==='string' && !code.includes('\0') ? trimCell(code).toUpperCase() : '';
}

async function inspect(db: PoolClient,user: User,t: Template,rows: unknown[],reason: string) {
  const codes=rows.map(rowCode);
  // Lock vehicles in stable order before checking for concurrent entries or transfers.
  const assets=await db.query<Asset>(`SELECT e.id,catalog_equipment_code(e.code) AS code,g.group_code FROM equipment e
    JOIN catalog_equipment g ON (e.site,e.id)=(g.site,g.equipment)
    WHERE e.site=$1 AND e.lifecycle='ACTIVE' AND catalog_equipment_code(e.code)=ANY($2::text[])
    ORDER BY e.id FOR UPDATE OF e FOR SHARE OF g`,[user.site,codes]);
  const existing=await db.query(`SELECT equipment,repair_id FROM maintenance_cycle
    WHERE site=$1 AND system=$2 AND kind=$3 AND equipment=ANY($4::text[])`,
    [user.site,t.system,t.kind,assets.rows.map(e=>e.id)]);
  const requests: Create[]=[];
  const today=vietnamDate(now());
  const results=rows.map((raw,index)=>{
    const code=codes[index], line=index+1;
    const fail=(error:string)=>({line,code,error,due:null});
    if (!code || Object.keys(raw as object).length!==4) return fail('INVALID');
    if (codes.indexOf(code)!==codes.lastIndexOf(code)) return fail('DUPLICATE');
    const asset=assets.rows.find(x=>x.code===code);
    if (!asset) return fail('UNAVAILABLE');
    if (asset.group_code!==t.group) return fail('WRONG_GROUP');
    const conflict=existing.rows.find(x=>x.equipment===asset.id);
    if (conflict) return fail(conflict.repair_id?'OPEN_REPAIR':'EXISTS');
    const {completed,completedMeter,currentMeter}=raw as Body;
    try {
      const req=parseCycleRequest({action:'CREATE',equipment:asset.id,system:t.system,kind:t.kind,
        job:t.job,months:t.months,hours:t.hours,completed,completedMeter,currentMeter,reason});
      requireInput(req.action==='CREATE');
      const due=previewCycleDue(req,today);
      requests.push(req);
      return {line,code,error:null,due};
    } catch (e) {
      if (e instanceof Rejected || e instanceof RangeError) return fail('INVALID');
      throw e;
    }
  });
  return {results,requests};
}

async function processRows(db:PoolClient,user:User,data:Body,reason:string):Promise<Result> {
  const {templateId,revision,rows,previewId}=data;
  const confirm=data.action==='CONFIRM';
  requireInput(Object.keys(data).length===(confirm?6:5) && identifier(templateId) &&
    Array.isArray(rows) && rows.length>=1 && rows.length<=50 && (!confirm || identifier(previewId)));
  const {rows:[template]}=await db.query<Template>(
    `SELECT ${columns} FROM maintenance_template t WHERE t.site=$1 AND t.id=$2 FOR SHARE`,[user.site,templateId]);
  requireInput(template,404,'NOT_FOUND');
  requireInput(template.revision===revision,409,'STALE');
  const fingerprint=digest({templateId,revision,reason,rows});
  const prior=confirm ? (await db.query(`SELECT * FROM maintenance_batch_preview
    WHERE site=$1 AND id=$2 AND actor=$3 FOR UPDATE`,[user.site,previewId,user.member])).rows[0] : null;
  if (confirm) {
    requireInput(prior,404,'NOT_FOUND');
    requireInput(prior.session_hash===user.sessionKey,409,'PREVIEW_SESSION');
    requireInput(prior.confirmed_ms===null,409,'PREVIEW_USED');
    requireInput(prior.fingerprint===fingerprint,409,'PREVIEW_CHANGED');
  }
  const {results,requests}=await inspect(db,user,template,rows,reason);
  const targets=requests.map(r=>r.equipment);
  await ensureSessionCurrent(db,user);
  const stamp=now();
  if (!confirm) {
    const token=requests.length===rows.length?id():null;
    if (token) await db.query(`INSERT INTO maintenance_batch_preview
      (site,id,actor,session_hash,template_id,revision,fingerprint,targets,expires_ms)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[user.site,token,user.member,user.sessionKey,templateId,
        revision,fingerprint,JSON.stringify(targets),stamp+day]);
    return {status:200,body:{previewId:token,rows:results}};
  }
  requireInput(stamp<Number(prior.expires_ms),409,'PREVIEW_EXPIRED');
  requireInput(requests.length===rows.length && JSON.stringify(targets)===JSON.stringify(prior.targets),409,'CONFLICT');
  const ids:string[]=[];
  for (const [index,req] of requests.entries()) {
    ids.push(await createBatchCycle(db,user,req,stamp,{templateId,revision:template.revision,line:index+1}));
  }
  await db.query('UPDATE maintenance_batch_preview SET confirmed_ms=$3 WHERE site=$1 AND id=$2',[user.site,previewId,stamp]);
  return {status:201,body:{ids}};
}

export async function writeBatch(db: PoolClient,user: User,data: Body,key: string | undefined): Promise<Result> {
  const {action,revision,reason}=data;
  requireInput(note(reason) && typeof revision==='number' && Number.isInteger(revision) && revision>=0 && revision<=2147483647);
  if (action==='PREVIEW') return processRows(db,user,data,reason.trim());
  requireInput((action==='SAVE'||action==='CONFIRM') && identifier(key));
  const fingerprint=digest(data);
  await ensureSessionCurrent(db,user);
  const {rows:[prior]}=await db.query(`SELECT fingerprint,retry_until_ms,response FROM maintenance_batch_request
    WHERE site=$1 AND actor=$2 AND request_key=$3`,[user.site,user.member,key]);
  if (prior) {
    requireInput(prior.fingerprint===fingerprint,409,'KEY_REUSED');
    requireInput(now()<Number(prior.retry_until_ms),409,'RETRY_EXPIRED');
    return {status:200,body:prior.response};
  }
  const result=action==='SAVE' ? {status:201,body:await save(db,user,data,reason.trim())}
    : await processRows(db,user,data,reason.trim());
  await db.query(`INSERT INTO maintenance_batch_request(site,actor,request_key,action,fingerprint,response,retry_until_ms)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`,[user.site,user.member,key,action,fingerprint,JSON.stringify(result.body),now()+day]);
  return result;
}
