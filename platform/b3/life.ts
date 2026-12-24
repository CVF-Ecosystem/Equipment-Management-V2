import { trimCell } from './catalog-import';
import { carryCycles } from './cycle';
import type { PoolClient } from 'pg';
import { id, identifier, note, Rejected, requireInput } from './http';
import type { Result, User } from './http';
import { assignableOperators, ensureSessionCurrent } from './identity';
import { memberNames } from './names';
import { now } from './runtime';

type Body = Record<string, unknown>;
type Asset = { asset: string; version: number; site: string; equipment: string;
  name: string; group_code: string; code: string; lifecycle: string };
type Proposal = { id: string; kind: 'TRANSFER' | 'RETIRE'; source: string; target: string | null;
  status: string; equipment: string; version: number };

function keys(body: Body, ...names: string[]) {
  requireInput(Object.keys(body).length === names.length && names.every(k => Object.hasOwn(body,k)));
}
function conflict(ok: unknown, code = 'CONFLICT'): asserts ok {
  requireInput(ok,409,code);
}
const success = (body: object): Result => ({status:200,body});

export async function overview(db: PoolClient, user: User) {
  const assets = await db.query(`
    SELECT e.id,e.code,e.lifecycle,c.version,c.name,
      (SELECT p.member_id FROM catalog_assignment a JOIN employee p ON (p.site,p.id)=(a.site,a.employee)
       WHERE (a.site,a.equipment)=(e.site,e.id) AND a.cancelled_ms IS NULL
       AND a.starts_ms <= $2 AND $2 < a.ends_ms LIMIT 1) AS member
    FROM catalog_equipment c JOIN equipment e ON (e.site,e.id)=(c.site,c.equipment)
    WHERE e.site=$1 ORDER BY e.code,e.id`,[user.site,now()]);
  const requests = await db.query(`
    SELECT r.id,r.kind,r.source,r.target,r.equipment,e.code,r.status
    FROM life_request r JOIN equipment e ON (e.site,e.id)=(r.source,r.equipment)
    WHERE r.status='PENDING' AND (r.source=$1 OR r.target=$1) ORDER BY r.id`,[user.site]);
  const events = await db.query(`
    SELECT l.actor,l.action,l.reason,l.occurred_ms AS "at",l.version,c.equipment
    FROM life_event l JOIN catalog_equipment c ON c.asset=l.asset AND c.site=$1
    WHERE l.site=$1 ORDER BY seq DESC LIMIT 50`,[user.site]);
  const operators = await assignableOperators(db, user.site);
  const names = await memberNames(db, user.site, [...operators,
    ...assets.rows.map(asset => asset.member), ...events.rows.map(event => event.actor)]);
  return success({assets:assets.rows,requests:requests.rows,events:events.rows,operators,...names});
}

async function lockAsset(db: PoolClient, site: string, equipment: string): Promise<Asset> {
  const {rows:[a]}=await db.query<Asset>(`
    SELECT c.*,e.code,e.lifecycle FROM equipment e
    JOIN catalog_equipment c ON (c.site,c.equipment)=(e.site,e.id)
    WHERE e.site=$1 AND e.id=$2 FOR UPDATE OF e,c`,[site,equipment]);
  requireInput(a,404,'NOT_FOUND');
  conflict(a.lifecycle==='ACTIVE','NOT_ACTIVE');
  return a;
}

async function record(db:PoolClient,user:User,a:Asset,time:number,action:string,reason:string,
                      request:string|null,details:object) {
  await ensureSessionCurrent(db,user);
  await db.query('UPDATE catalog_equipment SET version=version+1 WHERE site=$1 AND equipment=$2',
    [a.site,a.equipment]);
  await db.query(`INSERT INTO life_event(asset,site,actor,action,reason,occurred_ms,version,request,details)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [a.asset,user.site,user.member,action,reason,time,a.version+1,request,details]);
}

async function endOfficial(db:PoolClient,a:Asset,time:number) {
  await db.query(`UPDATE catalog_assignment SET cancelled_ms=$3
    WHERE site=$1 AND equipment=$2 AND cancelled_ms IS NULL AND ends_ms>$3`,[a.site,a.equipment,time]);
}

export async function change(db:PoolClient,user:User,body:Body,assign:boolean) {
  const {equipment,version,member,reason,kind,target}=body;
  keys(body,'equipment','version','reason',...(assign?['member']:['kind','target']));
  requireInput(identifier(equipment) && Number.isSafeInteger(version) && note(reason));
  const a=await lockAsset(db,user.site,equipment);
  conflict(a.version===version,'STALE');
  const pending=await db.query("SELECT 1 FROM life_request WHERE asset=$1 AND status='PENDING'",[a.asset]);
  conflict(!pending.rowCount,'PENDING');
  if(assign){
    requireInput(identifier(member));
    const {rows:[person]}=await db.query(`
      SELECT p.id FROM member m JOIN employee p ON (p.site,p.id)=(m.site,m.employee)
      JOIN account ac ON (ac.site,ac.member)=(m.site,m.id)
      WHERE m.site=$1 AND m.id=$2 AND m.role='OPERATOR' AND m.active AND p.active FOR SHARE OF m,p`,
      [a.site,member]);
    requireInput(person,404,'NOT_FOUND');
    const time=now();
    await endOfficial(db,a,time);
    await db.query(`INSERT INTO catalog_assignment(site,equipment,employee,starts_ms,ends_ms)
      VALUES($1,$2,$3,$4,9223372036854775807)`,[a.site,equipment,person.id,time]);
    await record(db,user,a,time,'ASSIGN',reason,null,{member});
    return success({version:a.version+1});
  }
  requireInput((kind==='RETIRE' && target===null) ||
    (kind==='TRANSFER' && identifier(target) && target!==user.site));
  if(target!==null){
    const other=await db.query('SELECT 1 FROM site WHERE id=$1',[target]);
    requireInput(other.rowCount,404,'NOT_FOUND');
  }
  const request=id();
  await db.query(`INSERT INTO life_request(id,asset,source,equipment,target,kind,version)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[request,a.asset,a.site,equipment,target,kind,a.version+1]);
  await record(db,user,a,now(),'PROPOSE_'+kind,reason,request,{target});
  return success({id:request});
}

async function arrive(db:PoolClient,a:Asset,target:string,code:string,time:number){
  const {rows:[old]}=await db.query(`SELECT c.equipment,e.code,e.lifecycle FROM catalog_equipment c
    JOIN equipment e ON (e.site,e.id)=(c.site,c.equipment) WHERE c.site=$1 AND c.asset=$2 FOR UPDATE OF c,e`,
    [target,a.asset]);
  // An import holds this counter while it adds vehicles. Take it before adding one here, or the two wait
  // for each other on the same new code.
  await db.query('SELECT 1 FROM catalog_import_state WHERE site=$1 OR site=$2 ORDER BY site FOR UPDATE',[a.site,target]);
  const dest=old?.equipment ?? id();
  if(old){
    conflict(old.lifecycle==='TRANSFERRED' && old.code===code,'ORIGINAL_CODE_REQUIRED');
    await db.query("UPDATE equipment SET lifecycle='ACTIVE' WHERE site=$1 AND id=$2",[target,dest]);
    await db.query('UPDATE catalog_equipment SET version=$3 WHERE site=$1 AND equipment=$2',
      [target,dest,a.version+1]);
  }else{
    requireInput([...code].length<=200 && !code.startsWith('='));
    const group=await db.query('SELECT 1 FROM catalog_group WHERE site=$1 AND code=$2',[target,a.group_code]);
    conflict(group.rowCount,'GROUP_REQUIRED');
    await db.query("INSERT INTO equipment(site,id,code,lifecycle) VALUES($1,$2,$3,'ACTIVE')",[target,dest,code]);
    await db.query(`INSERT INTO catalog_equipment(site,equipment,name,group_code,asset,version)
      VALUES($1,$2,$3,$4,$5,$6)`,[target,dest,a.name,a.group_code,a.asset,a.version+1]);
  }
  await db.query('INSERT INTO life_period(asset,site,equipment,starts_ms) VALUES($1,$2,$3,$4)',
    [a.asset,target,dest,time]);
  await db.query('UPDATE equipment_qr SET site=$3,equipment=$4 WHERE site=$1 AND equipment=$2',
    [a.site,a.equipment,target,dest]);
  return dest;
}

export async function decide(db:PoolClient,user:User,body:Body,carryInstalled:boolean) {
  const {id:request,action,reason,code}=body;
  requireInput(identifier(request) && note(reason) &&
    (action==='ACCEPT'||action==='REJECT'||action==='CANCEL'));
  const {rows:[r]}=await db.query<Proposal>(`
    SELECT * FROM life_request WHERE id=$1 AND (source=$2 OR target=$2) FOR UPDATE`,[request,user.site]);
  requireInput(r,404,'NOT_FOUND');
  const allowed=action==='CANCEL' ? r.source : r.target ?? r.source;
  requireInput(user.site===allowed && !(action==='REJECT' && !r.target),403,'ROLE');
  conflict(r.status==='PENDING','SETTLED');
  const transfer=action==='ACCEPT' && r.kind==='TRANSFER';
  keys(body,'id','action','reason',...(transfer?['code']:[]));
  if(transfer)requireInput(typeof code==='string' && trimCell(code).length>0 && code.length<=1200 && !code.includes('\0'));
  const a=await lockAsset(db,r.source,r.equipment);
  conflict(a.version===r.version,'STALE');
  const time=now();
  let equipment=a.equipment;
  if(action==='ACCEPT'){
    // Report creation holds a shared lock on the same equipment until commit.
    const open=await db.query("SELECT 1 FROM repair WHERE site=$1 AND equipment=$2 AND state<>'CLOSED'",
      [a.site,a.equipment]);
    conflict(!open.rowCount,'OPEN_REPAIR');
    const ended=await db.query(`UPDATE life_period SET ends_ms=$3
      WHERE site=$1 AND equipment=$2 AND ends_ms IS NULL AND starts_ms<$3`,[a.site,a.equipment,time]);
    conflict(ended.rowCount,'LOCATION_TIME');
    await endOfficial(db,a,time);
    await db.query(`UPDATE equipment_grant SET revoked_ms=$3,ended_request=$4
      WHERE site=$1 AND equipment=$2 AND revoked_ms IS NULL AND ends_ms>$3`,[a.site,a.equipment,time,request]);
    await db.query("UPDATE equipment SET lifecycle=$3 WHERE site=$1 AND id=$2",
      [a.site,a.equipment,transfer?'TRANSFERRED':'RETIRED']);
    if(transfer && r.target && typeof code==='string'){
      try {
        equipment=await arrive(db,a,r.target,trimCell(code).toUpperCase(),time);
      }catch(err){
        if((err as {code?:string}).code==='23505')throw new Rejected(409,'CODE_CONFLICT');
        throw err;
      }
      // Same transaction: if the schedules cannot be written the vehicle does not move.
      if(carryInstalled)await carryCycles(db,user,{site:a.site,equipment:a.equipment},equipment,time,reason);
    }
    await db.query(`UPDATE catalog_import_state s SET version=version+1,
      counts[4]=(SELECT count(*) FROM catalog_equipment WHERE site=s.site)
      WHERE site=$1 OR site=$2`,[a.site,r.target]);
  }
  await db.query('UPDATE life_request SET status=$2 WHERE id=$1',[request,action]);
  await record(db,user,a,time,action+'_'+r.kind,reason,request,{equipment,source:a.site,target:r.target});
  return success({equipment});
}
