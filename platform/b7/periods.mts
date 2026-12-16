import { calculate, pairTotal } from './hours.mts';
import type { Reading, Scope } from './hours.mts';
import { Conflicts } from './conflicts.mts';

type Session = { id: string; site: string; role: string; active: boolean };
type Calculation = ReturnType<typeof calculate>;
type Period = Calculation['periods'][number];
type Version = Period & {
  revision: number;
  state: 'OPEN' | 'CLOSED';
  closedBy?: string;
  closedAt?: number;
};
type Proposal = {
  id: string;
  day: string;
  revision: number;
  state: 'PENDING' | 'SUPERSEDED' | 'APPROVED' | 'REJECTED';
  base: string;
  old: Version;
  proposed: Period[];
  delta: string | null;
  blocked: boolean;
};
type Lock = { day: string; expectedRevision: number; key: string };
type Decide = { proposal: string; expectedRevision: number; key: string; action: 'APPROVE' | 'REJECT'; reason: string };
type Event = { action: 'LOCK' | Decide['action']; actor: string; at: number; reason?: string; proposal?: string;
  before: Version; after: Version[] };
type Receipt = { content: string; event: Event };
type State = {
  current: Version[];
  history: Version[];
  proposals: Proposal[];
  events: Event[];
  receipts: Map<string, Receipt>;
};

const denied = { status: 'DENIED' } as const;
const format = (milli: bigint) => {
  const magnitude = milli < 0n ? -milli : milli;
  return (milli < 0n ? '-' : '') + (magnitude / 1000n) + '.' + String(magnitude % 1000n).padStart(3, '0');
};
const milli = (hours: string) => BigInt(hours.replace('.', ''));

function samePeriod(a: Period, b: Period) {
  return a.day === b.day && a.start?.id === b.start?.id && a.end?.id === b.end?.id &&
    a.hours === b.hours && a.reason === b.reason;
}

function remember(state: State, period: Period, closed?: Pick<Version, 'closedBy' | 'closedAt'>) {
  const previous = state.history.findLast(row => row.day === period.day);
  const row: Version = { ...period, revision: (previous?.revision ?? 0) + 1,
    state: closed ? 'CLOSED' : 'OPEN', ...closed };
  state.history.push(row);
  return row;
}

function total(scope: Scope, rows: readonly Period[]) {
  let sum = 0n;
  for (const [index, row] of rows.entries()) {
    if (!row.start || !row.end || row.hours === null) return null;
    if (index !== 0) {
      const previous = rows[index - 1];
      // Check both continuity and the established adjacent-period safety constraints.
      try {
        if (pairTotal({ ...scope, start: previous.start!.id, end: previous.end!.id, hours: previous.hours },
          { ...scope, start: row.start.id, end: row.end.id, hours: row.hours }).needsReconciliation) return null;
      } catch (error) {
        if (error instanceof RangeError) return null;
        throw error;
      }
    }
    sum += milli(row.hours);
  }
  return rows.length && sum <= BigInt(Number.MAX_SAFE_INTEGER) ? format(sum) : null;
}

function blockingConflictsBetween(result: Calculation, from: string, through: string) {
  return result.periods.filter(period => !period.end && from <= period.day && period.day <= through)
    .flatMap(period => {
      // The first unresolved group on a day without an anchor is the one holding the calculation.
      const conflict = result.conflicts.find(item => item.day === period.day && !item.resolved);
      return conflict ? [conflict] : [];
    });
}

// One scope with synthetic trusted input and a staged commit for each state change.
export class Periods {
  #scope: Scope;
  #calculationAccess = Symbol();
  #conflicts: Conflicts;
  #state: State = { current: [], history: [], proposals: [], events: [], receipts: new Map() };

  constructor(scope: Scope) {
    this.#scope = structuredClone(scope);
    this.#conflicts = new Conflicts(scope, this.#calculationAccess);
  }

  #authorized(session: Session) {
    return session.active && session.role === 'manager' && session.site === this.#scope.site;
  }

  #basis(state: State, target: Version, result: Calculation) {
    const index = state.current.indexOf(target);
    const from = target.start!.day;
    const proposed = result.periods.filter(row => from < row.day && row.day <= target.day);
    const conflicts = blockingConflictsBetween(result, from, target.day);
    const candidateTotal = total(this.#scope, proposed);
    const blocked = proposed.at(0)?.start?.day !== from || proposed.at(-1)?.day !== target.day ||
      conflicts.length > 0 || candidateTotal === null;
    const decisions = result.conflicts.filter(conflict => conflict.resolved && from <= conflict.day && conflict.day <= target.day);
    const base = JSON.stringify([state.current[index - 1], target, state.current[index + 1], proposed, conflicts, decisions]);
    return { base, proposed, blocked, delta: candidateTotal === null ? null : format(milli(candidateTotal) - milli(target.hours!)) };
  }

  #updateProposals(state: State, result: Calculation) {
    for (const target of state.current.filter(row => row.state === 'CLOSED')) {
      const basis = this.#basis(state, target, result);
      const latest = state.proposals.findLast(proposal => proposal.day === target.day);
      if (latest?.base === basis.base && (latest.state === 'PENDING' || latest.state === 'REJECTED')) continue;
      if (latest?.state === 'PENDING') latest.state = 'SUPERSEDED';
      if (!basis.blocked && basis.proposed.length === 1 && samePeriod(target, basis.proposed[0])) continue;
      const id = 'P' + (state.proposals.length + 1);
      state.proposals.push({ id, revision: 1, state: 'PENDING', day: target.day, old: target, ...basis });
    }
  }

  receive(reading: Reading, fault?: 'before-commit') {
    const conflicts = this.#conflicts.fork();
    const response = conflicts.receive(reading);
    if (response.status !== 'ACCEPTED') return response;
    const next = this.#recalculate(conflicts.calculation(this.#calculationAccess));
    if (fault) return { status: 'FAILED' };
    this.#conflicts = conflicts;
    this.#state = next;
    return response;
  }

  resolve(session: Session, request: Parameters<Conflicts['resolve']>[1], now: number, fault?: 'before-commit') {
    if (!this.#authorized(session)) return denied;
    const conflicts = this.#conflicts.fork();
    const response = conflicts.resolve(session, request, now);
    if (response.status !== 'RESOLVED') return response;
    const next = this.#recalculate(conflicts.calculation(this.#calculationAccess));
    if (fault) return { status: 'FAILED' as const };
    this.#conflicts = conflicts;
    this.#state = next;
    return response;
  }

  #recalculate(result: Calculation) {
    const next = structuredClone(this.#state);
    const closed = next.current.filter(row => row.state === 'CLOSED');
    const open = result.periods.filter(row => !closed.some(lock => lock.start!.day < row.day && row.day <= lock.day));
    next.current = closed.concat(open.map(row => {
      const prior = next.current.find(item => item.day === row.day);
      return prior && samePeriod(prior, row) ? prior : remember(next, row);
    })).sort((a, b) => a.day.localeCompare(b.day));
    this.#updateProposals(next, result);
    return next;
  }

  view(session: Session, range?: { from: string; through: string }) {
    if (!this.#authorized(session)) return denied;
    const state = this.#state;
    const inRange = (day: string) => !range || (range.from <= day && day <= range.through);
    const rows = state.current.filter(row => inRange(row.day));
    const selected = rows.filter((row, index) => index !== 0 || row.reason !== 'MISSING_START' || !!range);
    const result = this.#conflicts.calculation(this.#calculationAccess);
    const conflictView = this.#conflicts.view(session);
    if (conflictView.status !== 'FOUND') return denied;
    const inRangeIssues = conflictView.issues.filter(issue => inRange(issue.day));
    const closed = state.current.filter(row => row.state === 'CLOSED');
    const blocked = selected.some(row => row.state === 'CLOSED' ? this.#basis(state, row, result).blocked :
      blockingConflictsBetween(result, row.start?.day ?? row.day, row.day).length > 0 ||
      closed.some(lock => row.start && row.start.day < lock.day && lock.start!.day < row.day));
    const verifiedTotal = blocked ? null : total(this.#scope, selected);
    return { status: 'FOUND' as const, ...structuredClone({
      rows, verifiedTotal, needsReconciliation: selected.length > 0 && verifiedTotal === null,
      conflicts: result.conflicts.filter(conflict => inRange(conflict.day)),
      issues: inRangeIssues,
      conflictHistory: conflictView.history.filter(decision => inRangeIssues.some(issue => issue.id === decision.issue)),
      history: state.history.filter(row => inRange(row.day)),
      proposals: state.proposals.filter(proposal => inRange(proposal.day)),
      events: state.events.filter(event => inRange(event.before.day)),
    }) };
  }

  #write(session: Session, operation: 'lock' | 'decide', key: string, content: string, now: number,
    change: (state: State) => Event | 'STALE' | 'BLOCKED', fault?: 'before-commit') {
    if (!this.#authorized(session)) return denied;
    if (typeof key !== 'string' || !key.trim() || !Number.isSafeInteger(now)) return { status: 'INVALID' as const };
    const receiptKey = JSON.stringify([operation, session.id, key]);
    const prior = this.#state.receipts.get(receiptKey);
    if (prior) return prior.content === content ? { status: 'REPLAY' as const, event: structuredClone(prior.event) }
      : { status: 'KEY_REUSED' as const };
    const next = structuredClone(this.#state);
    const event = change(next);
    if (typeof event === 'string') return { status: event };
    next.events.push(event);
    next.receipts.set(receiptKey, { content, event });
    if (fault) return { status: 'FAILED' as const };
    this.#state = next;
    return { status: 'SAVED' as const, event: structuredClone(event) };
  }

  lock(session: Session, request: Lock, now: number, fault?: 'before-commit') {
    return this.#write(session, 'lock', request.key, JSON.stringify([request.day, request.expectedRevision]), now, state => {
      const index = state.current.findIndex(row => row.day === request.day);
      const before = state.current[index];
      if (!before || before.revision !== request.expectedRevision || before.state !== 'OPEN') return 'STALE';
      const result = this.#conflicts.calculation(this.#calculationAccess);
      if (!before.start || !before.end || before.hours === null ||
          blockingConflictsBetween(result, before.start.day, before.day).length) return 'BLOCKED';
      // A neighbouring closed result may use a different reading at the shared boundary.
      const previous = state.current[index - 1];
      const next = state.current[index + 1];
      if ((previous?.state === 'CLOSED' && previous.end?.id !== before.start.id) ||
          (next?.state === 'CLOSED' && next.start?.id !== before.end.id)) return 'BLOCKED';
      const after = remember(state, before, { closedBy: session.id, closedAt: now });
      state.current[index] = after;
      this.#updateProposals(state, result);
      return { action: 'LOCK', actor: session.id, at: now, before, after: [after] };
    }, fault);
  }

  decide(session: Session, request: Decide, now: number, fault?: 'before-commit') {
    if (!this.#authorized(session)) return denied;
    const reason = typeof request.reason === 'string' ? request.reason.trim() : '';
    if (!reason || (request.action !== 'APPROVE' && request.action !== 'REJECT')) return { status: 'INVALID' as const };
    return this.#write(session, 'decide', request.key,
      JSON.stringify([request.proposal, request.expectedRevision, request.action, reason]), now, state => {
        const proposal = state.proposals.find(row => row.id === request.proposal);
        if (!proposal || proposal.state !== 'PENDING' || proposal.revision !== request.expectedRevision) return 'STALE';
        const index = state.current.findIndex(row => row.day === proposal.day && row.state === 'CLOSED');
        if (index < 0) return 'STALE';
        const before = state.current[index];
        const result = this.#conflicts.calculation(this.#calculationAccess);
        const basis = this.#basis(state, before, result);
        if (basis.base !== proposal.base) return 'STALE';
        if (request.action === 'APPROVE' && basis.blocked) return 'BLOCKED';
        const after = request.action === 'APPROVE' ? basis.proposed.map(row =>
          remember(state, row, { closedBy: session.id, closedAt: now })) : [before];
        proposal.state = request.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
        state.current.splice(index, 1, ...after);
        this.#updateProposals(state, result);
        return { action: request.action, actor: session.id, at: now, reason, proposal: proposal.id, before, after };
      }, fault);
  }
}
