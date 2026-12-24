import { calculate } from './hours.mts';
import type { Reading, Resolution, Scope } from './hours.mts';
import type { Point } from './meter.mts';

type Session = { id: string; site: string; role: string; active: boolean };
type Choice = { action: 'SELECT'; selectedId: string } | { action: 'EXCLUDE_ALL'; selectedId?: never };
type Request = Choice & { issue: string; key: string; expectedRevision: number; reason: string };
type Issue = {
  id: string;
  at: string;
  day: string;
  revision: number;
  code: 'CONFLICT';
  state: 'OPEN' | 'RESOLVED';
  candidates: { id: string; value: string }[];
};
type Current = { issue: Issue; snapshot: string; resolution?: Resolution };
type Decision = Choice & {
  issue: string;
  actor: string;
  recorded: number;
  reason: string;
  before: number;
  revision: number;
  snapshot: string;
  candidates: Issue['candidates'];
  hours: string | null;
};
const denied = { status: 'DENIED' } as const;

// Sequential model. The feed, session and receive clock come from trusted synthetic fixtures.
export class Conflicts {
  #scope: Scope;
  #calculationAccess: symbol | undefined;
  #anchor: Point | null = null;
  #confirmedAtAnchor = new Set<string>();
  #readings: Reading[] = [];
  #groups = new Map<number, Current>();
  #history: Decision[] = [];
  #receipts = new Map<string, { content: string; decision: Decision }>();

  constructor(scope: Scope, calculationAccess?: symbol) {
    calculate(scope, []);
    this.#scope = structuredClone(scope);
    this.#calculationAccess = calculationAccess;
  }

  fork() {
    const copy = new Conflicts(this.#scope, this.#calculationAccess);
    copy.#readings = structuredClone(this.#readings);
    copy.#groups = structuredClone(this.#groups);
    copy.#history = structuredClone(this.#history);
    copy.#receipts = structuredClone(this.#receipts);
    copy.#anchor = structuredClone(this.#anchor);
    copy.#confirmedAtAnchor = new Set(this.#confirmedAtAnchor);
    return copy;
  }

  #canManage(session: Session) {
    return session.active && session.role === 'manager' && session.site === this.#scope.site;
  }

  receive(reading: Reading, fault?: 'before-commit') {
    if (reading.site !== this.#scope.site || reading.asset !== this.#scope.asset) return { status: 'OUT_OF_SCOPE' };
    return this.#replace([...this.#readings, structuredClone(reading)], fault);
  }

  // Marks an existing reading as a meter change, or takes a mistaken mark back. A mark changes the snapshot
  // of a group of equal instants that holds the reading, so a decided group opens again.
  mark(id: string, replaced: boolean) {
    const reading = this.#readings.find(item => item.id === id);
    if (!reading || (reading.replaced === true) === replaced) return { status: 'STALE' as const };
    // What a meter confirmation settled stays settled. A reading that arrived at that instant later does not.
    if (this.#anchor && (Date.parse(reading.at) < this.#anchor.ms || this.#confirmedAtAnchor.has(id))) {
      return { status: 'SETTLED' as const };
    }
    const next = this.#readings.map(item => item === reading ? { ...item, replaced } : item);
    return this.#replace(next) as { status: 'ACCEPTED' };
  }

  // The state as plain data. load() takes the objects it is given; pass it a copy no one else holds.
  dump() {
    return { anchor: this.#anchor, confirmedAtAnchor: [...this.#confirmedAtAnchor], readings: this.#readings,
      groups: [...this.#groups], history: this.#history, receipts: [...this.#receipts] };
  }

  load(saved: ReturnType<Conflicts['dump']>) {
    this.#anchor = saved.anchor;
    this.#confirmedAtAnchor = new Set(saved.confirmedAtAnchor);
    this.#readings = saved.readings;
    this.#groups = new Map(saved.groups);
    this.#history = saved.history;
    this.#receipts = new Map(saved.receipts);
  }

  #replace(readings: Reading[], fault?: 'before-commit') {
    let calc: ReturnType<typeof calculate>;
    try {
      calc = calculate(this.#scope, readings);
    } catch (error) {
      if (error instanceof RangeError) return { status: 'INVALID' };
      throw error;
    }
    const byId = new Map(readings.map(item => [item.id, item]));
    const groups = new Map(this.#groups);
    for (const conflict of calc.conflicts) {
      const first = byId.get(conflict.ids[0])!;
      const at = Date.parse(first.at);
      const prior = groups.get(at);
      if (prior?.snapshot === conflict.snapshot) continue;
      const issue: Issue = { id: prior?.issue.id ?? 'I' + (groups.size + 1), at: prior?.issue.at ?? first.at,
        day: conflict.day, revision: (prior?.issue.revision ?? 0) + 1, code: 'CONFLICT', state: 'OPEN',
        candidates: conflict.ids.map(id => ({ id, value: byId.get(id)!.value })),
      };
      groups.set(at, { issue, snapshot: conflict.snapshot });
    }
    if (fault) return { status: 'FAILED' };
    this.#readings = readings;
    this.#groups = groups;
    return { status: 'ACCEPTED' };
  }

  #calculate(groups: Map<number, Current>) {
    const anchor = this.#anchor;
    const readings = !anchor ? this.#readings : this.#readings.filter(reading => Date.parse(reading.at) >= anchor.ms)
      .map(reading => this.#confirmedAtAnchor.has(reading.id) ? { ...reading, replaced: false } : reading);
    const activeGroups = [...groups.entries()].filter(([at]) => !anchor || at >= anchor.ms);
    const resolutions = activeGroups.flatMap(([at, group]) => {
      if (!group.resolution) return [];
      if (at !== anchor?.ms) return [group.resolution];
      // Clear only known flags for calculation, keeping the original decision bound to its complete raw group.
      const candidates = readings.filter(reading => group.issue.candidates.some(candidate => candidate.id === reading.id));
      const snapshot = calculate(this.#scope, candidates).conflicts[0].snapshot;
      return [{ ...group.resolution, snapshot }];
    });
    const result = calculate(this.#scope, readings, resolutions);
    const replaced = new Set(readings.filter(reading => reading.replaced).map(reading => reading.id));
    const firstSuppressed = activeGroups.filter(([, group]) =>
      group.resolution && !replaced.has(group.resolution.select ?? '') &&
      group.issue.candidates.some(candidate => replaced.has(candidate.id)))
      .sort(([left], [right]) => left - right)[0];
    if (firstSuppressed) {
      const [at, { issue }] = firstSuppressed;
      // Selecting a value or excluding a group does not confirm a flagged meter change.
      for (const period of result.periods) {
        if (period.day > issue.day || (period.day === issue.day && period.end && period.end.ms >= at)) {
          period.reason = 'REPLACED';
          period.hours = null;
          period.over25 = false;
        }
      }
    }
    if (anchor) {
      const point = result.periods.find(period => period.day === anchor.day)?.end;
      const group = groups.get(anchor.ms);
      // Equal observations alone cannot silently substitute an already confirmed identity.
      if (!group && point?.ms === anchor.ms && point.milli === anchor.milli) {
        for (const period of result.periods) {
          if (period.end === point) period.end = { ...point, id: anchor.id };
          if (period.start === point) period.start = { ...point, id: anchor.id };
        }
      } else if (point?.id !== anchor.id) {
        for (const period of result.periods) {
          if (period.reason !== 'CONFLICT') period.reason = 'REPLACED';
          period.hours = null;
          period.over25 = false;
        }
      }
    }
    return result;
  }

  // Periods owns this read capability. Actor-facing observations still require view(session).
  calculation(access: symbol) {
    if (typeof access !== 'symbol' || access !== this.#calculationAccess) throw new RangeError('calculation access');
    return this.#calculate(this.#groups);
  }

  confirmAnchor(access: symbol, anchor: Point) {
    if (typeof access !== 'symbol' || access !== this.#calculationAccess) throw new RangeError('calculation access');
    this.#anchor = structuredClone(anchor);
    this.#confirmedAtAnchor = new Set(this.#readings.filter(reading => Date.parse(reading.at) === anchor.ms).map(reading => reading.id));
  }

  view(session: Session) {
    if (!this.#canManage(session)) return denied;
    return { status: 'FOUND' as const, ...structuredClone({
      issues: [...this.#groups.values()].map(group => group.issue),
      readings: this.#readings,
      periods: this.#calculate(this.#groups).periods,
      history: this.#history,
    }) };
  }

  resolve(session: Session, request: Request, now: number, fault?: 'before-commit') {
    if (!this.#canManage(session)) return denied;
    const reason = typeof request.reason === 'string' ? request.reason.trim().normalize('NFC') : '';
    if (!reason || typeof request.key !== 'string' || !request.key.trim() || !Number.isSafeInteger(now) ||
        Object.keys(request).some(field => !['action', 'selectedId', 'issue', 'key', 'expectedRevision', 'reason'].includes(field))) {
      return { status: 'INVALID' as const };
    }
    // The shape checks also apply to untyped callers before a receipt can match.
    let choice: Choice;
    if (request.action === 'SELECT' && typeof request.selectedId === 'string' && request.selectedId.length) {
      choice = { action: 'SELECT', selectedId: request.selectedId };
    } else if (request.action === 'EXCLUDE_ALL' && request.selectedId === undefined) {
      choice = { action: 'EXCLUDE_ALL' };
    } else return { status: 'INVALID' as const };
    const key = JSON.stringify([session.id, request.key]);
    const content = JSON.stringify([request.issue, request.expectedRevision, choice, reason]);
    const receipt = this.#receipts.get(key);
    if (receipt) return receipt.content === content ? { status: 'REPLAY' as const, decision: structuredClone(receipt.decision) }
      : { status: 'KEY_REUSED' as const };

    const entry = [...this.#groups].find(([, value]) => value.issue.id === request.issue);
    if (!entry) return { status: 'STALE' as const };
    const [at, { issue, snapshot }] = entry;
    if (issue.state !== 'OPEN' || issue.revision !== request.expectedRevision) return { status: 'STALE' as const };
    if (choice.action === 'SELECT' && !issue.candidates.some(candidate => candidate.id === choice.selectedId)) {
      return { status: 'INVALID' as const };
    }
    const revision = issue.revision + 1;
    const groups = new Map(this.#groups);
    groups.set(at, {
      issue: { ...issue, state: 'RESOLVED', revision }, snapshot,
      resolution: { snapshot, select: choice.selectedId ?? null, reason },
    });
    const hours = this.#calculate(groups).periods.find(period => period.day === issue.day)?.hours ?? null;
    const decision: Decision = {
      ...choice, issue: issue.id, before: issue.revision, revision, actor: session.id, recorded: now,
      reason, snapshot, candidates: issue.candidates, hours,
    };
    if (fault) return { status: 'FAILED' as const };
    this.#groups = groups;
    this.#history.push(decision);
    this.#receipts.set(key, { content, decision });
    return { status: 'RESOLVED' as const, decision: structuredClone(decision) };
  }
}
