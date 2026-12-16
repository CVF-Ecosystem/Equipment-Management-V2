import { Sources } from './sources.mts';
import { actorAt } from './handover.mts';
import type { Assignment } from './handover.mts';
import { Periods } from './periods.mts';
import type { Scope } from './hours.mts';
import type { ServiceFacts } from './meter.mts';

type Actor = Parameters<typeof actorAt>[0];
type Internal = Parameters<Sources['submitInternal']>[1];
type Submission = Parameters<Sources['importSubmission']>[1];
type ImportedReading = Parameters<Sources['importReading']>[1];
type SourceFault = Parameters<Sources['submitInternal']>[3];
type Fault = SourceFault | 'before-periods' | 'after-periods' | 'lost-response';
type IntakeResult = ReturnType<Sources['submitInternal']> | ReturnType<Sources['importReading']>;
type PeriodStatus = 'ACCEPTED' | 'HISTORICAL';
const denied = { status: 'DENIED' } as const;
const invalid = { status: 'INVALID' } as const;
const failed = { status: 'FAILED' } as const;
const scopeKey = (scope: Scope) => JSON.stringify([scope.site, scope.asset]);
const streamKey = (namespace: string, stream: string) => JSON.stringify([namespace, stream]);
const canManage = (actor: Actor, site: string) => actor.active && actor.role === 'manager' && actor.site === site;
const hasFields = (value: object, fields: readonly string[]) => Object.keys(value).every(field => fields.includes(field));
const formFields = ['site', 'asset', 'at', 'form', 'version', 'answers', 'key'];
const importFields = ['namespace', 'stream', 'position', 'source', 'originalId'];
const sourceFault = (fault?: Fault) => fault === 'after-reading' || fault === 'after-first-answer' ? fault : undefined;

function validAnswers(answers: Internal['answers']) {
  return Array.isArray(answers) && answers.every(answer => answer && hasFields(answer, ['question', 'value']));
}

// Owns the only allocation ledger and period registry reachable through this integration model.
export class Intake {
  #sources: Sources;
  #readingAccess = Symbol();
  #assignments: Assignment[];
  #maintenance: ServiceFacts | undefined;
  #periods = new Map<string, Periods>();
  #readingOutcomes = new Map<string, PeriodStatus>();
  #scopes: Set<string>;
  #streamSites = new Map<string, string | undefined>();

  constructor(fixtures: ConstructorParameters<typeof Sources>[0], assignments: readonly Assignment[], maintenance?: ServiceFacts) {
    const sites = new Set(fixtures.locations.map(location => location.site));
    const streams = fixtures.streams.flatMap(stream => {
      const sourceSites = new Set(fixtures.windows.filter(window => window.source === stream.source).map(window => window.site));
      const possibleSites = sourceSites.size ? sourceSites : sites;
      const site = stream.site ?? (possibleSites.size === 1 ? [...possibleSites][0] : undefined);
      this.#streamSites.set(streamKey(stream.namespace, stream.id), site);
      return site === undefined ? [] : [{ ...stream, site }];
    });
    this.#sources = new Sources({ ...fixtures, streams }, this.#readingAccess);
    this.#assignments = structuredClone([...assignments]);
    this.#maintenance = structuredClone(maintenance);
    this.#scopes = new Set(fixtures.locations.map(scopeKey));
  }

  #canImport(actor: Actor, input: Pick<Submission, 'site' | 'namespace' | 'stream'>) {
    const key = streamKey(input.namespace, input.stream);
    return canManage(actor, input.site) && (!this.#streamSites.has(key) || this.#streamSites.get(key) === actor.site);
  }

  #accept<T extends IntakeResult>(operation: (staged: Sources) => T, fault?: Fault):
    T | (T & { periodStatus: PeriodStatus }) | typeof failed | { status: 'INTEGRITY' | 'LOST_RESPONSE' } {
    const staged = this.#sources.fork();
    const result = operation(staged);
    if (result.status !== 'ACCEPTED' && result.status !== 'REPLAY') {
      if (result.status === 'RECONCILE') this.#sources = staged;
      return result;
    }
    const id = 'entry' in result ? result.entry.reading?.id : 'reading' in result ? result.reading.id : undefined;
    if (result.status === 'REPLAY') {
      if (id && !this.#readingOutcomes.has(id)) return { status: 'INTEGRITY' };
      this.#sources = staged; // A consecutive external replay may acknowledge only the cursor.
      return id ? { ...result, periodStatus: this.#readingOutcomes.get(id)! } : result;
    }

    let periodStatus: PeriodStatus | undefined;
    if (id) {
      if (fault === 'before-periods') return failed;
      const reading = staged.stagedReading(this.#readingAccess, id);
      if (!reading || this.#readingOutcomes.has(id)) return { status: 'INTEGRITY' };
      const key = scopeKey(reading);
      const periods = this.#periods.get(key)?.fork() ?? this.#newPeriods(reading);
      const accepted = periods.receive(reading);
      if (accepted.status !== 'ACCEPTED' && accepted.status !== 'HISTORICAL') return { status: 'INTEGRITY' };
      if (fault === 'after-periods') return failed;
      periodStatus = accepted.status;
      this.#periods.set(key, periods);
      this.#readingOutcomes.set(id, periodStatus);
    }
    this.#sources = staged;
    if (fault === 'lost-response') return { status: 'LOST_RESPONSE' };
    return periodStatus ? { ...result, periodStatus } : result;
  }

  submit(actor: Actor, draft: Internal, now: number, fault?: Fault) {
    if (!actor.active || actor.role !== 'operator' || actor.site !== draft.site) return denied;
    const current = actorAt(actor, this.#assignments, now);
    if (!current.assigned.includes(draft.asset)) return denied;
    if (!Number.isSafeInteger(draft.at) || !Number.isSafeInteger(now) ||
      !hasFields(draft, [...formFields, 'meter', 'sourceRevision']) || !validAnswers(draft.answers)) return invalid;
    if (!actorAt(actor, this.#assignments, draft.at).assigned.includes(draft.asset)) return denied;
    return this.#accept(staged => staged.submitInternal(current, draft, now, sourceFault(fault)), fault);
  }

  importSubmission(actor: Actor, input: Submission, now: number, fault?: Fault) {
    if (!this.#canImport(actor, input)) return denied;
    if (!Number.isSafeInteger(now) || !hasFields(input, [...formFields, ...importFields, 'reading']) ||
        !validAnswers(input.answers)) return invalid;
    return this.#accept(staged => staged.importSubmission(actorAt(actor, this.#assignments, now), input, now, sourceFault(fault)), fault);
  }

  importReading(actor: Actor, input: ImportedReading, now: number, fault?: Fault) {
    if (!this.#canImport(actor, input)) return denied;
    if (!Number.isSafeInteger(now) || !hasFields(input, [...importFields, 'site', 'asset', 'at', 'key', 'value',
      'previous', 'valid'])) return invalid;
    return this.#accept(staged => staged.importReading(actorAt(actor, this.#assignments, now), input, now,
      fault === 'after-reading' ? fault : undefined), fault);
  }

  switchSource(actor: Actor, input: Parameters<Sources['switchSource']>[1], now: number, online = true) {
    if (!canManage(actor, input.site)) return denied;
    if (!Number.isSafeInteger(now) || !hasFields(input, ['site', 'asset', 'source', 'from', 'expectedRevision', 'reason'])) return invalid;
    return this.#sources.switchSource(actorAt(actor, this.#assignments, now), input, now, online);
  }

  publishForm(actor: Actor, input: Parameters<Sources['publishForm']>[1], now: number) {
    if (!canManage(actor, input.site)) return denied;
    if (!Number.isSafeInteger(now) || !hasFields(input, ['site', 'id', 'version', 'effective', 'publisher', 'questions']) ||
        !Array.isArray(input.questions) || input.questions.some(question => !question ||
          typeof question.label !== 'string' || !hasFields(question, ['id', 'label', 'required', 'ordinal']))) return invalid;
    return this.#sources.publishForm(actorAt(actor, this.#assignments, now), input, now);
  }

  view(actor: Actor, site: string, id: number, now: number) {
    return this.#sources.view(actorAt(actor, this.#assignments, now), site, id, now);
  }

  snapshot(actor: Actor) {
    return this.#sources.snapshot(actorAt(actor, this.#assignments, 0));
  }

  #newPeriods(scope: Scope) {
    return new Periods(scope, this.#scopes.size === 1 ? this.#maintenance : undefined);
  }

  #forManager(actor: Actor, scope: Scope) {
    if (!canManage(actor, scope.site)) return undefined;
    const key = scopeKey(scope);
    if (!this.#scopes.has(key)) return undefined;
    return this.#periods.get(key) ?? this.#newPeriods(scope);
  }

  periods(actor: Actor, scope: Scope, range?: Parameters<Periods['view']>[1]) {
    return this.#forManager(actor, scope)?.view(actor, range) ?? denied;
  }

  lock(actor: Actor, scope: Scope, input: Parameters<Periods['lock']>[1], now: number, fault?: 'before-commit') {
    return this.#forManager(actor, scope)?.lock(actor, input, now, fault) ?? denied;
  }

  decide(actor: Actor, scope: Scope, input: Parameters<Periods['decide']>[1], now: number, fault?: 'before-commit') {
    return this.#forManager(actor, scope)?.decide(actor, input, now, fault) ?? denied;
  }

  resolve(actor: Actor, scope: Scope, input: Parameters<Periods['resolve']>[1], now: number, fault?: 'before-commit') {
    return this.#forManager(actor, scope)?.resolve(actor, input, now, fault) ?? denied;
  }

  confirm(actor: Actor, scope: Scope, input: Parameters<Periods['confirm']>[1], now: number, fault?: 'before-commit') {
    return this.#forManager(actor, scope)?.confirm(actor, input, now, fault) ?? denied;
  }
}
