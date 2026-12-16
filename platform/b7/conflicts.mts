import { calculate } from './hours.mts';
import type { Reading, Resolution, Scope } from './hours.mts';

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
    return copy;
  }

  #canManage(session: Session) {
    return session.active && session.role === 'manager' && session.site === this.#scope.site;
  }

  receive(reading: Reading, fault?: 'before-commit') {
    if (reading.site !== this.#scope.site || reading.asset !== this.#scope.asset) return { status: 'OUT_OF_SCOPE' };
    const readings = [...this.#readings, structuredClone(reading)];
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
    const resolutions = [...groups.values()].flatMap(group => group.resolution ? [group.resolution] : []);
    const result = calculate(this.#scope, this.#readings, resolutions);
    const replaced = new Set(this.#readings.filter(reading => reading.replaced).map(reading => reading.id));
    const firstSuppressed = [...groups.entries()].filter(([, group]) =>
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
    return result;
  }

  // Periods owns this read capability. Actor-facing observations still require view(session).
  calculation(access: symbol) {
    if (typeof access !== 'symbol' || access !== this.#calculationAccess) throw new RangeError('calculation access');
    return this.#calculate(this.#groups);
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
