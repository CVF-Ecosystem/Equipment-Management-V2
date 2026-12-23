import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { Rejected } from './http';

const derive = promisify(scrypt);
const RUNNING = 2;
const WAITING = 32;
const FREE_FAILURES = 5;
const MINUTE_MS = 60_000;
const BLOCK_LIMIT_MS = 15 * MINUTE_MS;
const FORGET_MS = 60 * MINUTE_MS;

export type Secret = { salt: Buffer; digest: Buffer };

let running = 0;
let admitted = 0;
const queue: (() => void)[] = [];
const names = new Map<string, { last: Promise<unknown>; waiting: number }>();

// At most RUNNING password computations at a time, whichever route asked.
export async function passwordHash(password: string, salt: Buffer) {
  if (running >= RUNNING) await new Promise<void>(resume => queue.push(resume));
  else running++;
  try {
    return await derive(password, salt, 64) as Buffer;
  } finally {
    const next = queue.shift();
    if (next) next();
    else running--;
  }
}

export async function newSecret(password: string): Promise<Secret> {
  const salt = randomBytes(16);
  return { salt, digest: await passwordHash(password, salt) };
}

// Bounds every request that is waiting for, or doing, password work.
export async function admitPasswordWork<T>(work: () => Promise<T>): Promise<T> {
  if (admitted >= RUNNING + WAITING) throw new Rejected(429, 'BUSY', 5);
  admitted++;
  try {
    return await work();
  } finally {
    admitted--;
  }
}

// Attempts on one name run one after another, so none can slip past the failure count.
// Taking turns before admitPasswordWork() leaves one name at most one place in the shared queue.
export function oneAtATime<T>(name: string, work: () => Promise<T>): Promise<T> {
  const turn = names.get(name) ?? { last: Promise.resolve(), waiting: 0 };
  if (turn.waiting >= WAITING) return Promise.reject(new Rejected(429, 'BUSY', 5));
  names.set(name, turn);
  turn.waiting++;
  const next = turn.last.then(work).finally(() => {
    if (--turn.waiting === 0) names.delete(name);
  });
  turn.last = next.catch(() => {});
  return next;
}

type Failures = { count: number; lastMs: number; blockedUntilMs: number };

export function createThrottle(capacity: number) {
  const entries = new Map<string, Failures>();
  const current = (key: string, time: number) => {
    const entry = entries.get(key);
    if (entry && time - entry.lastMs >= FORGET_MS) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  };
  // Expired entries go first. A blocked name is dropped only when every name is blocked.
  const makeRoom = (time: number) => {
    for (const [key, entry] of entries) {
      if (time - entry.lastMs >= FORGET_MS) entries.delete(key);
    }
    if (entries.size < capacity) return;
    let victim: string | undefined = entries.keys().next().value;
    for (const [key, entry] of entries) {
      if (entry.blockedUntilMs <= time) {
        victim = key;
        break;
      }
    }
    if (victim !== undefined) entries.delete(victim);
  };
  return {
    check(key: string, time: number) {
      const left = (current(key, time)?.blockedUntilMs ?? 0) - time;
      if (left > 0) throw new Rejected(429, 'TOO_MANY', Math.ceil(left / 1000));
    },
    fail(key: string, time: number) {
      const count = (current(key, time)?.count ?? 0) + 1;
      // Reinsert so iteration order is from the least recent failure.
      entries.delete(key);
      if (entries.size >= capacity) makeRoom(time);
      const block = count < FREE_FAILURES ? 0 : Math.min(MINUTE_MS * 2 ** (count - FREE_FAILURES), BLOCK_LIMIT_MS);
      entries.set(key, { count, lastMs: time, blockedUntilMs: block && time + block });
    },
    clear(key: string) {
      entries.delete(key);
    },
    keys: () => [...entries.keys()],
  };
}

export const loginThrottle = createThrottle(10_000);
export const loginName = (site: string, username: string) => JSON.stringify([site, username]);
