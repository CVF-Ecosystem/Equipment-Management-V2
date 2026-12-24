import type { PoolClient } from 'pg';

// V02. Today's names of the members a response already mentions, at the caller's site only. The ids stay
// as they are and the names travel beside them, in a field that is left out when there is nothing to say.
// to_jsonb keeps a schema without the name column working: it then has no names at all.
export async function memberNames(db: PoolClient, site: string, members: (string | null | undefined)[]) {
  const wanted = [...new Set(members.filter((member): member is string => !!member))];
  if (!wanted.length) return {};
  const { rows } = await db.query<{ member: string; name: string }>(`
    SELECT e.member_id AS member, to_jsonb(e)->>'display_name' AS name FROM employee e
    WHERE e.site = $1 AND e.member_id = ANY($2::text[]) AND to_jsonb(e)->>'display_name' <> ''`, [site, wanted]);
  return rows.length ? { names: Object.fromEntries(rows.map(row => [row.member, row.name])) } : {};
}
