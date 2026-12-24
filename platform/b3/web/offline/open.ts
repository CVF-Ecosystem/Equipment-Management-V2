import {read, unlock} from './store';

export type Vehicle = {id: string; code: string};
type Call = <T>(url: string, body?: object) => Promise<T>;

export async function vehicles(call: Call) {
  const list: Vehicle[] = [];
  let cursor: string | undefined;
  do {
    const page: {items: Vehicle[]; nextCursor?: string} =
      await call('/v1/equipment' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
    list.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return list;
}

// Unlocks the drafts this account keeps on the machine and reads the vehicles it may report.
export async function openQueue(call: Call) {
  const vault = await unlock(await call('/v2/offline-key', {}));
  const assets = await vehicles(call);
  try {
    return {vault, assets, rows: await read(vault)};
  } catch {
    throw new Error('Không mở được danh sách chờ. Dữ liệu trên máy vẫn được giữ.');
  }
}
