import { calculate } from './hours.mts';
import type { Reading, Scope } from './hours.mts';
import { Sources } from './sources.mts';
import { meterConfirmation, meterIssue, validateConfirmation } from './meter.mts';
import type { Confirm, MeterDecision, Point, ServiceFacts } from './meter.mts';

type SourceActor = Parameters<Sources['submitInternal']>[0];
type Session = Omit<SourceActor, 'assigned'>;
export type Assignment = Scope & { operator: string; from: number; until: number | null };

export function actorAt(session: Session, assignments: readonly Assignment[], now: number): SourceActor {
  const assigned = assignments.filter(item => item.site === session.site && item.operator === session.id &&
    item.from <= now && (item.until === null || now < item.until)).map(item => item.asset);
  return { id: session.id, site: session.site, role: session.role, active: session.active, assigned };
}

// Sessions, assignments and the receive clock are trusted synthetic model inputs.
export class Handover {
  #sources: Sources;
  #assignments: Assignment[];

  constructor(fixtures: ConstructorParameters<typeof Sources>[0], assignments: readonly Assignment[]) {
    this.#sources = new Sources(fixtures);
    this.#assignments = structuredClone([...assignments]);
  }

  #actor(session: Session, now: number): SourceActor {
    return actorAt(session, this.#assignments, now);
  }

  submit(session: Session, draft: Parameters<Sources['submitInternal']>[1], now: number,
    fault?: Parameters<Sources['submitInternal']>[3]) {
    if (Number.isSafeInteger(draft.at) && !this.#actor(session, draft.at).assigned.includes(draft.asset)) {
      return denied;
    }
    return this.#sources.submitInternal(this.#actor(session, now), draft, now, fault);
  }

  view(session: Session, site: string, id: number, now: number) {
    return this.#sources.view(this.#actor(session, now), site, id, now);
  }

  publishForm(session: Session, form: Parameters<Sources['publishForm']>[1], now: number) {
    return this.#sources.publishForm(this.#actor(session, now), form, now);
  }
}

type Period = ReturnType<typeof calculate>['periods'][number];
const denied = { status: 'DENIED' } as const;
const sameScope = (scope: Scope, point: Scope) => scope.site === point.site && scope.asset === point.asset;

// One vehicle/site, with a frozen history and one live span after the last confirmation.
export class MeterHistory {
  #scope: Scope;
  #facts: ServiceFacts;
  #readings: Reading[];
  #revision: number;
  #anchor: Point | null = null;
  #anchorReadings = new Set<string>();
  #history: Period[] = [];
  #decisions: MeterDecision[] = [];
  #receipts = new Map<string, { content: string; decision: MeterDecision }>();

  constructor(scope: Scope, readings: readonly Reading[], facts: ServiceFacts, revision = 1) {
    if (!Number.isSafeInteger(revision) || revision < 1) throw new RangeError('revision');
    this.#scope = structuredClone(scope);
    this.#facts = structuredClone(facts);
    this.#readings = structuredClone(readings.filter(reading => sameScope(scope, reading)));
    calculate(this.#scope, this.#readings);
    this.#revision = revision;
  }

  #canManage(session: Session) {
    return session.active && session.role === 'manager' && session.site === this.#scope.site;
  }

  #live() {
    const anchor = this.#anchor;
    const reads = anchor === null ? this.#readings : this.#readings
      .filter(reading => Date.parse(reading.at) >= anchor.ms)
      .map(reading => this.#anchorReadings.has(reading.id)
        ? { ...reading, replaced: false }
        : reading);
    const result = calculate(this.#scope, reads);
    const issue = meterIssue(this.#scope, result.periods, this.#revision);
    const periods = anchor && result.periods[0]?.day === anchor.day
      ? result.periods.slice(1)
      : result.periods;
    return { ...result, periods, latestPoint: result.periods.at(-1)?.end, issue: issue ?? null };
  }

  view(session: Session) {
    if (!this.#canManage(session)) return denied;
    const { periods, conflicts, issue } = this.#live();
    return {
      status: 'FOUND' as const,
      ...structuredClone({
        revision: this.#revision, periods: this.#history.concat(periods), conflicts,
        issue, maintenance: this.#facts, decisions: this.#decisions,
      }),
    };
  }

  // Feed from the same pre-authorized local fixture as the constructor.
  addReading(reading: Reading) {
    if (!sameScope(this.#scope, reading)) return { status: 'OUT_OF_SCOPE' as const };
    const candidate = structuredClone(reading);
    try {
      calculate(this.#scope, [...this.#readings, candidate]);
    } catch (error) {
      if (error instanceof RangeError) return { status: 'INVALID' as const };
      throw error;
    }
    if (this.#anchor && Date.parse(candidate.at) < this.#anchor.ms) return { status: 'HISTORICAL' as const };
    this.#readings.push(candidate);
    this.#revision += 1;
    return { status: 'ADDED' as const };
  }

  confirm(session: Session, request: Confirm, now: number) {
    if (!this.#canManage(session)) return denied;
    const values = validateConfirmation(session.id, request, now);
    if (!values) return { status: 'INVALID' as const };
    const { key, content, reason } = values;
    const receipt = this.#receipts.get(key);
    if (receipt) return receipt.content === content
      ? { status: 'REPLAY' as const, decision: structuredClone(receipt.decision) }
      : { status: 'KEY_REUSED' as const };
    const live = this.#live();
    const confirmation = meterConfirmation(session.id, request, reason, now, live.issue, live.latestPoint,
      live.conflicts.some(conflict => !conflict.resolved));
    if (confirmation.status !== 'CONFIRMED') return confirmation;
    const { anchor, decision } = confirmation;
    this.#history.push(...live.periods);
    this.#anchor = anchor;
    this.#anchorReadings = new Set(this.#readings.filter(reading => Date.parse(reading.at) === anchor.ms).map(reading => reading.id));
    this.#revision = decision.revision;
    this.#decisions.push(decision);
    this.#receipts.set(key, { content, decision });
    return { status: 'CONFIRMED' as const, decision: structuredClone(decision) };
  }
}
