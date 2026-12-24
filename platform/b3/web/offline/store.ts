export type Vault = { owner: string; key: CryptoKey };
export type Draft = {
  id: string; version: number; created: number; equipmentId: string; code: string;
  description: string; reportKey: string;
  // Each picture keeps its own key and, once the server has it, its own id.
  photos?: {jpeg: string; key: string; id?: string}[];
  // Drafts made with the sample PNG, including those saved before real photos.
  png?: string; photoKey?: string; photoId?: string;
  state: 'draft' | 'sending' | 'review'; message?: string;
  // Persist intent before each request. A missing step on an old retry is ambiguous.
  step?: 'checking' | 'photo' | 'report';
  // Keep state=review so older clients cannot resend or discard this record.
  resolution?: {reason:string; reference?:string; at:number};
};
type Entry = { id: string; owner: string; version: number; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };

export async function unlock(source: {owner:string;key:string}): Promise<Vault> {
  const bytes = Uint8Array.from(atob(source.key), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt','decrypt']);
  return {owner:source.owner,key};
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open('equipment-reports-v1',1);
    req.onupgradeneeded = () => req.result.createObjectStore('queue',{keyPath:'id'}).createIndex('owner','owner');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function parameters(e: Omit<Entry,'data'>) {
  return {name:'AES-GCM',iv:e.iv,additionalData:new TextEncoder().encode(JSON.stringify([e.owner,e.id,e.version]))};
}

export async function read(vault: Vault): Promise<Draft[]> {
  const db = await database();
  try {
    const rows = await new Promise<Entry[]>((resolve,reject) => {
      const tx = db.transaction('queue');
      const request = tx.objectStore('queue').index('owner').getAll(vault.owner);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
    const drafts = await Promise.all(rows.map(async entry => {
      const plain = await crypto.subtle.decrypt(parameters(entry),vault.key,entry.data);
      return JSON.parse(new TextDecoder().decode(plain)) as Draft;
    }));
    return drafts.sort((a,b) => a.created-b.created);
  } finally { db.close(); }
}

// Encrypt outside the transaction. Compare and write in the same transaction so
// a stale tab cannot cancel an in-flight report or recreate a deleted one.
export async function commit(vault:Vault, before:Draft|null, next:Draft|null) {
  const id = (before ?? next)!.id;
  let entry: Entry | undefined;
  if (next) {
    const meta = {id,owner:vault.owner,version:next.version,iv:crypto.getRandomValues(new Uint8Array(12))};
    const data = await crypto.subtle.encrypt(parameters(meta),vault.key,new TextEncoder().encode(JSON.stringify(next)));
    entry = {...meta,data};
  }
  const db = await database();
  try {
    await new Promise<void>((resolve,reject) => {
      const tx = db.transaction('queue','readwrite');
      const store = tx.objectStore('queue');
      const req = store.get(id);
      req.onsuccess = () => {
        const current: Entry|undefined = req.result;
        if (before ? !current || current.owner!==vault.owner || current.version!==before.version : current) {
          tx.abort();
          return;
        }
        try {
          if (entry) store.put(entry);
          else store.delete(id);
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('STALE'));
    });
  } finally { db.close(); }
}
