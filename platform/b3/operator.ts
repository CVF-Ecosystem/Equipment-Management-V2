import type { PoolClient } from 'pg';
import { identifier, Rejected, requireInput } from './http';
import type { Download, User } from './http';
import { readPhotoFile } from './runtime';

// A photo is visible through its ticket only: to the manager of the site, the technician assigned now and
// the operator who reported it. Everyone else gets the answer for an id that does not exist.
export async function readRepairPhoto(db: PoolClient, user: User, photoId: string): Promise<Download> {
  requireInput(identifier(photoId), 404, 'NOT_FOUND');
  const { rows: [photo] } = await db.query<{ digest: string }>(`
    SELECT p.digest FROM photo p JOIN repair r ON (r.site, r.id) = (p.site, p.repair_id)
    WHERE p.site = $1 AND p.id = $2 AND ($3::text = 'MANAGER'
      OR ($3 = 'OPERATOR' AND r.reporter = $4) OR ($3 = 'TECH' AND r.assignee = $4))`,
  [user.site, photoId, user.role, user.member]);
  requireInput(photo, 404, 'NOT_FOUND');
  const file = await readPhotoFile(photoId, photo.digest);
  if (!file) throw new Rejected(409, 'PHOTO_UNAVAILABLE');
  return { status: 200, ...file };
}

type OwnRepair = {
  id: string; code: string; description: string; state: string;
  openedMs: number; closedMs: number | null; work: string | null; photos: string[];
};

// Every ticket the operator reported stays readable, also after the vehicle is no longer theirs.
export async function ownRepairs(
  db: PoolClient, user: User, after: { value: string; id: string } | undefined, limit: number,
) {
  const { rows } = await db.query<OwnRepair>(`
    SELECT r.id, e.code, r.description, r.state, r.opened_ms::double precision AS "openedMs",
      r.closed_ms::double precision AS "closedMs", r.work,
      ARRAY(SELECT p.id FROM photo p WHERE p.site = r.site AND p.repair_id = r.id ORDER BY p.id) AS photos
    FROM repair r JOIN equipment e ON (e.site, e.id) = (r.site, r.equipment)
    WHERE r.site = $1 AND r.reporter = $2
      AND ($3::bigint IS NULL OR r.opened_ms < $3 OR (r.opened_ms = $3 AND r.id > $4::text))
    ORDER BY r.opened_ms DESC, r.id LIMIT $5`,
  [user.site, user.member, after?.value ?? null, after?.id ?? null, limit]);
  return rows;
}
