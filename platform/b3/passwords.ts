import { randomBytes, scrypt } from 'node:crypto';
import { isIPv4, isIPv6 } from 'node:net';
import { promisify } from 'node:util';
import { Rejected } from './http';

const derive = promisify(scrypt);
const RUNNING = 2;
const WAITING = 32;
// Places for requests doing or waiting for password work: for one source, and for the whole server.
const SOURCE_PLACES = RUNNING + WAITING;
const ALL_PLACES = 4 * SOURCE_PLACES;
const FREE_FAILURES = 5;
const MINUTE_MS = 60_000;
const BLOCK_LIMIT_MS = 15 * MINUTE_MS;
const FORGET_MS = 60 * MINUTE_MS;
const SOURCE_FAILURES = 100;
const SOURCE_WINDOW_MS = 15 * MINUTE_MS;
const SOURCE_BLOCK_MS = 5 * MINUTE_MS;

export type Secret = { salt: Buffer; digest: Buffer };

let running = 0;
const queue: (() => void)[] = [];
type Line = { places: number; waiting: (() => void)[] };
let places = 0;
let turns = 0;
const lines = new Map<string, Line>();
// Sources with waiting requests, in the order of their next turn.
const rotation: Line[] = [];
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

// Bounds every request that is waiting for, or doing, password work, and runs RUNNING of them at a time.
// Waiting sources take turns one request at a time, so a flood from one does not keep the others out.
// The whole of the work runs inside the turn, which also bounds the database connections sign-in can hold.
export async function admitPasswordWork<T>(work: () => Promise<T>, source = ''): Promise<T> {
  const line = lines.get(source) ?? { places: 0, waiting: [] };
  if (line.places >= SOURCE_PLACES || places >= ALL_PLACES) throw new Rejected(429, 'BUSY', 5);
  lines.set(source, line);
  line.places++;
  places++;
  try {
    if (turns < RUNNING) turns++;
    else await new Promise<void>(resume => {
      if (line.waiting.push(resume) === 1) rotation.push(line);
    });
    try {
      return await work();
    } finally {
      passTurn();
    }
  } finally {
    places--;
    if (--line.places === 0) lines.delete(source);
  }
}

function passTurn() {
  const line = rotation.shift();
  if (!line) {
    turns--;
    return;
  }
  const resume = line.waiting.shift()!;
  if (line.waiting.length) rotation.push(line);
  resume();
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

export function refuseFor(left: number) {
  if (left > 0) throw new Rejected(429, 'TOO_MANY', Math.ceil(left / 1000));
}

// Expired entries go first. A blocked entry is dropped only when every entry is blocked.
function makeRoom<T>(entries: Map<string, T>, capacity: number, expired: (entry: T) => boolean, blocked: (entry: T) => boolean) {
  for (const [key, entry] of entries) {
    if (expired(entry)) entries.delete(key);
  }
  if (entries.size < capacity) return;
  let victim: string | undefined = entries.keys().next().value;
  for (const [key, entry] of entries) {
    if (!blocked(entry)) {
      victim = key;
      break;
    }
  }
  if (victim !== undefined) entries.delete(victim);
}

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
  const left = (key: string, time: number) => Math.max(0, (current(key, time)?.blockedUntilMs ?? 0) - time);
  return {
    // Milliseconds still blocked.
    left,
    check(key: string, time: number) {
      refuseFor(left(key, time));
    },
    fail(key: string, time: number) {
      const count = (current(key, time)?.count ?? 0) + 1;
      // Reinsert so iteration order is from the least recent failure.
      entries.delete(key);
      if (entries.size >= capacity) {
        makeRoom(entries, capacity, entry => time - entry.lastMs >= FORGET_MS, entry => entry.blockedUntilMs > time);
      }
      const block = count < FREE_FAILURES ? 0 : Math.min(MINUTE_MS * 2 ** (count - FREE_FAILURES), BLOCK_LIMIT_MS);
      entries.set(key, { count, lastMs: time, blockedUntilMs: block && time + block });
    },
    clear(key: string) {
      entries.delete(key);
    },
    keys: () => [...entries.keys()],
  };
}

// Wrong passwords from one source, whatever the names: SOURCE_FAILURES within the window block the source for a
// fixed time, after which the count starts again. A successful sign-in does not clear it.
export function createSourceThrottle(capacity: number) {
  const entries = new Map<string, { times: number[]; blockedUntilMs: number }>();
  return {
    left(key: string, time: number) {
      return Math.max(0, (entries.get(key)?.blockedUntilMs ?? 0) - time);
    },
    fail(key: string, time: number) {
      const entry = entries.get(key);
      // Already computing when the block began: nothing more is added to it.
      if (entry && entry.blockedUntilMs > time) return;
      const times = entry?.times.filter(at => time - at < SOURCE_WINDOW_MS) ?? [];
      times.push(time);
      // Reinsert so iteration order is from the least recent failure.
      entries.delete(key);
      if (entries.size >= capacity) {
        makeRoom(entries, capacity,
          old => old.blockedUntilMs <= time && !old.times.some(at => time - at < SOURCE_WINDOW_MS),
          old => old.blockedUntilMs > time);
      }
      entries.set(key, times.length < SOURCE_FAILURES ? { times, blockedUntilMs: 0 }
        : { times: [], blockedUntilMs: time + SOURCE_BLOCK_MS });
    },
    keys: () => [...entries.keys()],
  };
}

// Who is sending, from the connection alone. IPv4 written as IPv6 is that IPv4; other IPv6 counts by its /64.
export function sourceOf(address: string | undefined) {
  const text = address?.split('%')[0] ?? '';
  if (isIPv4(text)) return text;
  if (!isIPv6(text)) return 'unknown';
  // The URL parser writes every IPv6 address one way, with a dotted ending as two groups.
  const [head, tail] = new URL(`http://[${text}]`).hostname.slice(1, -1).split('::');
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
  if (groups.slice(0, 5).every(group => group === '0') && groups[5] === 'ffff') {
    const [high, low] = [parseInt(groups[6], 16), parseInt(groups[7], 16)];
    return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
}

export const loginThrottle = createThrottle(10_000);
export const sourceThrottle = createSourceThrottle(10_000);
export const loginName = (site: string, username: string) => JSON.stringify([site, username]);
