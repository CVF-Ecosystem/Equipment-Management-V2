import type { Reading } from './hours.mts';

// Sequential model over synthetic fixtures. Access arguments represent current, trusted session facts.
type Scope = { site: string; asset: string };
type Actor = {
  id: string;
  active: boolean;
  role: 'manager' | 'operator' | 'admin' | 'technician';
  site: string;
  assigned: readonly string[];
};
type Window = Scope & {
  source: string;
  from: number;
  until: number | null;
  revision: number;
};
type Location = Scope & { from: number; until: number | null };
type Question = { id: string; label: string; required: boolean; ordinal: number };
type Form = {
  site: string;
  id: string;
  version: number;
  effective: number;
  publisher: string;
  questions: readonly Question[];
};
type Answer = { question: string; value: string | null };
type Draft = Scope & { form: string; version: number; answers: readonly Answer[] };
type Internal = Draft & { key: string; at: number; meter?: string; sourceRevision?: number };
type ImportPosition = {
  namespace: string;
  stream: string;
  position: number;
  source: string;
};
type ImportIdentity = {
  key: string;
  originalId: string;
  at: string;
};
type ReadingInput = Scope & ImportIdentity & {
  source: string;
  value: string;
  previous: string | null;
  valid: boolean;
  submissionId?: string;
};
type Imported = Draft & ImportPosition & ImportIdentity & { reading?: ReadingInput };
type ImportedReading = ReadingInput & ImportPosition;
type Fault = 'after-first-answer' | 'after-reading';
type MeterReading = Reading & {
  previous: string | null;
  source: string;
  sourceRevision: number;
  namespace: string | null;
  key: string;
  originalId: string | null;
  submission: number | null;
};
type Stream = { namespace: string; id: string; source: string; position: number; enabled: boolean; site?: string };
type SourceChange = Scope & {
  source: string;
  from: number;
  expectedRevision: number;
  reason: string;
};
type Entry = Scope & {
  id: number;
  at: number;
  operator: string | null;
  form: Form;
  answers: Answer[];
  missing: string[];
  meter?: string;
  reading?: MeterReading;
  origin: {
    source: string;
    revision: number;
    key: string;
    namespace: string | null;
    originalId: string | null;
    originalAt: string | null;
  };
};
type SourceEvent = Scope & {
  actor: string; reason: string; recorded: number; before: Window; after: Window;
};
type EntryEvent = Scope & { actor: string; recorded: number; entry: number };
type Receipt = { entry: Entry; digest: string };
type Hold = {
  site: string;
  stream: string;
  position: number;
  key: string;
  digest: string;
  reason: 'SOURCE' | 'CONTENT';
};
type Status = 'DENIED' | 'RELOAD' | 'INVALID' | 'OFFLINE' | 'POSITION' | 'FAILED' | 'RECONCILE' | 'KEY_REUSED';
type Accepted = { status: 'ACCEPTED' | 'REPLAY'; entry: Entry };

const INTERNAL = 'INTERNAL';
const validId = (value: string) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
const sameScope = (left: Scope, right: Scope) => left.site === right.site && left.asset === right.asset;
const covers = (interval: { from: number; until: number | null }, at: number) =>
  interval.from <= at && (interval.until === null || at < interval.until);
const keyOf = (...parts: (string | number)[]) => JSON.stringify(parts);
const isHours = (value: string) => typeof value === 'string' && /^(0|[1-9]\d{0,12})\.\d{3}$/.test(value) &&
  Number.isSafeInteger(Number(value.replace('.', '')));
const embeddedReadingFields = new Set(['site', 'asset', 'source', 'key', 'originalId', 'at', 'value', 'previous', 'valid', 'submissionId']);

function digestReading(reading: ReadingInput) {
  if (!reading || !validId(reading.key) || !validId(reading.originalId) || !Number.isSafeInteger(parseImportedTime(reading.at)) ||
      !isHours(reading.value) || (reading.previous !== null && !isHours(reading.previous)) ||
      typeof reading.valid !== 'boolean' || (reading.submissionId !== undefined && !validId(reading.submissionId))) return null;
  return JSON.stringify([reading.site, reading.asset, reading.source, reading.key, reading.originalId, reading.at,
    reading.value, reading.previous, reading.valid, reading.submissionId ?? null]);
}

export function selectSource(windows: readonly Window[], scope: Scope, at: number, source: string) {
  const matches = windows.filter(window => window.asset === scope.asset && covers(window, at));
  const window = matches[0];
  return matches.length === 1 && sameScope(window, scope) && window.source === source
    ? { status: 'MATCH' as const, revision: window.revision }
    : { status: 'RECONCILE' as const };
}

function parseImportedTime(at: string) {
  if (typeof at !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\+07:00$/.test(at)) return NaN;
  const date = new Date(at.slice(0, 10) + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === at.slice(0, 10) ? Date.parse(at) : NaN;
}

export function normalizeAnswers(form: Form, rows: readonly Answer[], imported: boolean) {
  const answers: Answer[] = [];
  const values = new Map<string, string | null>();
  if (!Array.isArray(rows)) return null;
  for (const row of rows) {
    if (!row || !form.questions.some(question => question.id === row.question) || values.has(row.question)) return null;
    if (row.value !== null && typeof row.value !== 'string') return null;
    const value = row.value === null ? null : row.value.trim().normalize('NFC') || null;
    if (imported && value !== row.value) return null;
    values.set(row.question, value);
    answers.push({ question: row.question, value });
  }
  answers.sort((left, right) => left.question < right.question ? -1 : Number(left.question > right.question));
  const missing = form.questions.filter(question => question.required && values.get(question.id) == null);
  return { answers, missing: missing.map(question => question.id) };
}

export class Sources {
  #windows: Window[];
  #locations: Location[];
  #forms: Form[];
  #streams: Map<string, Stream>;
  #entries: Entry[] = [];
  #readings: MeterReading[] = [];
  #readingReceipts = new Map<string, { reading: MeterReading; digest: string }>();
  #readingEvents: { reading: string; actor: string; recorded: number }[] = [];
  #receipts = new Map<string, Receipt>();
  #originSites = new Map<string, string>();
  #originalIds = new Map<string, string>();
  #positionKeys = new Map<string, string>();
  #holds: Hold[] = [];
  #sourceEvents: SourceEvent[] = [];
  #entryEvents: EntryEvent[] = [];

  constructor(fixtures: {
    windows: Window[];
    locations: Location[];
    forms: Form[];
    streams: Stream[];
  }, readingAccess?: symbol) {
    const { windows, locations, forms, streams } = structuredClone(fixtures);
    this.#windows = windows;
    this.#locations = locations;
    this.#forms = forms;
    this.#streams = new Map(streams.map(stream => [keyOf(stream.namespace, stream.id), stream]));
    this.#lastReadingAccess = readingAccess;
  }

  fork() {
    const copy = new Sources({ windows: this.#windows, locations: this.#locations, forms: this.#forms,
      streams: [...this.#streams.values()] }, this.#lastReadingAccess);
    copy.#entries = structuredClone(this.#entries);
    copy.#readings = structuredClone(this.#readings);
    copy.#readingReceipts = structuredClone(this.#readingReceipts);
    copy.#readingEvents = structuredClone(this.#readingEvents);
    copy.#receipts = structuredClone(this.#receipts);
    copy.#originSites = new Map(this.#originSites);
    copy.#originalIds = new Map(this.#originalIds);
    copy.#positionKeys = new Map(this.#positionKeys);
    copy.#holds = structuredClone(this.#holds);
    copy.#sourceEvents = structuredClone(this.#sourceEvents);
    copy.#entryEvents = structuredClone(this.#entryEvents);
    return copy;
  }

  #lastReadingAccess?: symbol;

  // Intake reads only the record created on the still-private staged store.
  stagedReading(access: symbol, id: string) {
    if (access !== this.#lastReadingAccess || typeof access !== 'symbol') throw new RangeError('reading access');
    return structuredClone(this.#readings.at(-1)?.id === id ? this.#readings.at(-1) : undefined);
  }

  #locatedAt(scope: Scope, at: number) {
    const matches = this.#locations.filter(location => location.asset === scope.asset && covers(location, at));
    return matches.length === 1 && sameScope(matches[0], scope);
  }

  #effectiveForm(scope: Pick<Draft, 'site' | 'form'>, at: number) {
    return this.#forms.filter(form => form.site === scope.site && form.id === scope.form && form.effective <= at)
      .reduce<Form | undefined>((latest, form) => !latest || latest.effective < form.effective ? form : latest, undefined);
  }

  switchSource(actor: Actor, input: SourceChange, now: number, online = true): { status: 'CHANGED'; revision: number } | { status: Status } {
    if (!actor.active || actor.role !== 'manager' || actor.site !== input.site || !this.#locatedAt(input, now)) {
      return { status: 'DENIED' };
    }
    if (!online) return { status: 'OFFLINE' };
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (!reason || !validId(input.source) || !Number.isSafeInteger(input.from) || input.from < now || !this.#locatedAt(input, input.from)) {
      return { status: 'INVALID' };
    }
    const windows = this.#windows.filter(window => window.asset === input.asset);
    const revision = Math.max(0, ...windows.map(window => window.revision));
    if (input.expectedRevision !== revision) return { status: 'RELOAD' };
    const overlaps = windows.filter(window => window.until === null || window.until > input.from);
    const before = overlaps[0];
    if (overlaps.length !== 1 || !sameScope(before, input) || before.from >= input.from ||
        before.until !== null || before.source === input.source) return { status: 'INVALID' };
    const closed = { ...before, until: input.from };
    const after: Window = { site: input.site, asset: input.asset, from: input.from, until: null, source: input.source, revision: revision + 1 };
    this.#windows = this.#windows.map(window => window === before ? closed : window).concat(after);
    this.#sourceEvents.push({ site: input.site, asset: input.asset, actor: actor.id, reason, recorded: now, before, after });
    return { status: 'CHANGED', revision: after.revision };
  }

  publishForm(actor: Actor, form: Form, now: number) {
    if (!actor.active || actor.role !== 'manager' || actor.site !== form.site) return { status: 'DENIED' };
    const versions = this.#forms.filter(item => item.site === form.site && item.id === form.id);
    const questionIds = new Set(form.questions.map(question => question.id));
    if (!validId(form.id) || form.version !== Math.max(0, ...versions.map(item => item.version)) + 1 ||
        !Number.isSafeInteger(form.effective) || form.effective < now || versions.some(item => item.effective >= form.effective) ||
        !questionIds.size || questionIds.size !== form.questions.length ||
        form.questions.some(question => !validId(question.id) || typeof question.required !== 'boolean' ||
          !question.label.trim() || !Number.isSafeInteger(question.ordinal) || question.ordinal < 1) ||
        new Set(form.questions.map(question => question.ordinal)).size !== form.questions.length) return { status: 'INVALID' };
    this.#forms.push(structuredClone({ ...form, publisher: actor.id }));
    return { status: 'PUBLISHED' };
  }

  #store(actor: Actor, input: Draft, at: number, form: Form, origin: Entry['origin'],
    content: NonNullable<ReturnType<typeof normalizeAnswers>>, key: string, digest: string, now: number, reading?: MeterReading) {
    const entry: Entry = {
      id: this.#entries.length + 1,
      site: input.site,
      asset: input.asset,
      at,
      operator: origin.namespace === null ? actor.id : null,
      form: structuredClone(form),
      ...content,
      origin,
      ...(reading && { meter: reading.value, reading }),
    };
    const result = structuredClone(entry);
    this.#entries.push(entry);
    this.#receipts.set(key, { entry, digest });
    this.#entryEvents.push({ entry: entry.id, site: input.site, asset: input.asset, actor: actor.id, recorded: now });
    if (reading) this.#recordReading(actor, reading, now);
    return { status: 'ACCEPTED' as const, entry: result };
  }

  #recordReading(actor: Actor, reading: MeterReading, now: number) {
    this.#readings.push(reading);
    this.#readingEvents.push({ reading: reading.id, actor: actor.id, recorded: now });
  }

  #meter(scope: Scope, fields: Omit<MeterReading, keyof Scope | 'id'>): MeterReading {
    return { site: scope.site, asset: scope.asset, id: 'R' + (this.#readings.length + 1), ...fields };
  }

  submitInternal(actor: Actor, input: Internal, now: number, fault?: Fault): Accepted | { status: Status } {
    if (!actor.active || actor.role !== 'operator' || actor.site !== input.site ||
        !actor.assigned.includes(input.asset) || !this.#locatedAt(input, now)) return { status: 'DENIED' };
    const occurrence = new Date(input.at);
    if (!validId(input.key) || !Number.isSafeInteger(input.at) || !Number.isFinite(occurrence.valueOf())) return { status: 'INVALID' };
    if (['source', 'sourceId', 'valid', 'previous', 'reading', 'submission', 'submissionId',
      'originalId', 'readingId', 'readingKey', 'namespace', 'operator', 'operatorId', 'replaced']
      .some(field => Object.hasOwn(input, field))) return { status: 'INVALID' };
    const readingAt = occurrence.toISOString();
    if ((input.meter !== undefined && (!isHours(input.meter) || input.sourceRevision === undefined ||
      input.at > now || !/^\d{4}-/.test(readingAt))) ||
        (input.sourceRevision !== undefined && (!Number.isSafeInteger(input.sourceRevision) || input.sourceRevision < 1))) {
      return { status: 'INVALID' };
    }
    const key = keyOf('internal', input.site, actor.id, input.key);
    const prior = this.#receipts.get(key);
    const changed = () => ({ status: input.meter !== undefined || prior?.entry.reading ? 'KEY_REUSED' : 'RECONCILE' } as const);
    if (prior && prior.entry.asset !== input.asset) return changed();
    const form = this.#forms.find(item => item.site === input.site && item.id === input.form && item.version === input.version);
    const content = form && normalizeAnswers(form, input.answers, false);
    if (!form || !content) return { status: 'INVALID' };
    const digest = JSON.stringify([input.asset, input.at, input.form, input.version, content.answers, input.meter ?? null, input.sourceRevision ?? null]);
    if (prior) return prior.digest === digest ? { status: 'REPLAY', entry: structuredClone(prior.entry) } : changed();
    if (this.#effectiveForm(input, now)?.version !== input.version) return { status: 'RELOAD' };
    const source = selectSource(this.#windows, input, input.at, INTERNAL);
    if (source.status !== 'MATCH' || !this.#locatedAt(input, input.at)) return { status: 'RECONCILE' };
    if (input.sourceRevision !== undefined && input.sourceRevision !== source.revision) return { status: 'RELOAD' };
    if (fault === 'after-first-answer' && content.answers.length) return { status: 'FAILED' };
    const reading = input.meter === undefined ? undefined : this.#meter(input, {
      at: readingAt, value: input.meter, previous: null, valid: true,
      source: INTERNAL, sourceRevision: source.revision, key: input.key, namespace: null,
      originalId: null, submission: this.#entries.length + 1,
    });
    if (fault === 'after-reading' && reading) return { status: 'FAILED' };
    return this.#store(actor, input, input.at, form,
      { source: INTERNAL, revision: source.revision, key: input.key, namespace: null, originalId: null, originalAt: null },
      content, key, digest, now, reading);
  }

  #cursor(input: ImportPosition & Scope, stream: Stream, key: string, digest: string) {
    const next = input.position === stream.position + 1;
    const streamKey = keyOf(input.namespace, input.stream);
    const positionKey = keyOf(input.namespace, input.stream, input.position);
    return {
      next,
      allowed: next || this.#positionKeys.get(positionKey) === key,
      blocked: this.#holds.some(item => item.stream === streamKey && item.position === input.position),
      advance: () => {
        this.#positionKeys.set(positionKey, key);
        stream.position = input.position;
      },
      hold: (reason: Hold['reason']) => {
        if (!this.#holds.some(item => item.stream === streamKey && item.position === input.position &&
          item.key === key && item.digest === digest)) {
          this.#holds.push({ site: input.site, stream: streamKey, position: input.position, key, digest, reason });
        }
        return { status: 'RECONCILE' as const };
      },
    };
  }

  #readingKeys(namespace: string, input: ReadingInput) {
    return { key: keyOf('reading', namespace, input.source, input.key), original: keyOf(namespace, 'reading', input.originalId) };
  }

  #sourceReading(namespace: string, input: ReadingInput, submission: number | null) {
    const at = parseImportedTime(input.at);
    const source = selectSource(this.#windows, input, at, input.source);
    if (source.status !== 'MATCH' || !this.#locatedAt(input, at)) return undefined;
    return this.#meter(input, {
      at: input.at, value: input.value, previous: input.previous, valid: input.valid,
      source: input.source, sourceRevision: source.revision, key: input.key, namespace, originalId: input.originalId, submission,
    });
  }

  #registerReading(namespace: string, input: ReadingInput, reading: MeterReading, digest: string) {
    const { key, original } = this.#readingKeys(namespace, input);
    this.#readingReceipts.set(key, { reading, digest });
    this.#originalIds.set(original, key);
  }

  importSubmission(actor: Actor, input: Imported, now: number, fault?: Fault): Accepted | { status: Status } {
    if (!actor.active || actor.role !== 'manager' || actor.site !== input.site) return { status: 'DENIED' };
    const streamKey = keyOf(input.namespace, input.stream);
    const stream = this.#streams.get(streamKey);
    if (stream?.site !== undefined && stream.site !== actor.site) return { status: 'DENIED' };
    if (!stream?.enabled) return { status: 'OFFLINE' };
    if (stream.source !== input.source) return { status: 'INVALID' };
    const at = parseImportedTime(input.at);
    if (!validId(input.key) || !validId(input.originalId) || !Number.isSafeInteger(at) ||
        !Number.isSafeInteger(input.position) || input.position < 1) return { status: 'INVALID' };
    const originKey = keyOf('submission', input.namespace, input.source, input.key);
    const ownerSite = this.#originSites.get(originKey);
    if (ownerSite !== undefined && ownerSite !== actor.site) return { status: 'DENIED' };
    const key = keyOf('submission', input.site, input.namespace, input.source, input.key);
    const prior = this.#receipts.get(key);
    const form = this.#forms.find(item => item.site === input.site && item.id === input.form && item.version === input.version);
    const content = form && normalizeAnswers(form, input.answers, true);
    if (!form || !content) return { status: 'INVALID' };
    const readingDigest = input.reading === undefined ? null : digestReading(input.reading);
    if (input.reading !== undefined && (readingDigest === null ||
        Object.keys(input.reading).some(field => !embeddedReadingFields.has(field)))) return { status: 'INVALID' };
    const digest = JSON.stringify([input.originalId, input.asset, input.site, at, input.form, input.version,
      content.answers, readingDigest]);
    const { allowed, next, blocked, advance, hold } = this.#cursor(input, stream, key, digest);
    if (!allowed) return { status: 'POSITION' };
    if (prior?.digest === digest) {
      if (next && blocked) return { status: 'RECONCILE' };
      if (next) advance();
      return { status: 'REPLAY', entry: structuredClone(prior.entry) };
    }
    const original = keyOf(input.namespace, 'submission', input.originalId);
    if (prior || this.#originalIds.has(original)) return hold('CONTENT');
    const source = selectSource(this.#windows, input, at, input.source);
    if (source.status !== 'MATCH' || !this.#locatedAt(input, at)) return hold('SOURCE');
    if (this.#effectiveForm(input, at)?.version !== input.version) return { status: 'RELOAD' };
    if (blocked) return { status: 'RECONCILE' };

    // Complete the local staging loop before updating any committed collection or position.
    const staged: Answer[] = [];
    for (const answer of content.answers) {
      staged.push(answer);
      if (fault === 'after-first-answer') return { status: 'FAILED' };
    }
    let reading: MeterReading | undefined;
    if (input.reading && readingDigest) {
      const { key: readingKey, original: readingOriginal } = this.#readingKeys(input.namespace, input.reading);
      if (input.reading.submissionId !== input.originalId ||
          !sameScope(input.reading, input) || input.reading.source !== input.source) {
        return hold('SOURCE');
      }
      if (this.#readingReceipts.has(readingKey) || this.#originalIds.has(readingOriginal)) return hold('CONTENT');
      reading = this.#sourceReading(input.namespace, input.reading, this.#entries.length + 1);
      if (!reading) return hold('SOURCE');
      if (fault === 'after-reading') return { status: 'FAILED' };
    }
    const result = this.#store(actor, input, at, form,
      { source: input.source, revision: source.revision, namespace: input.namespace, key: input.key, originalId: input.originalId, originalAt: input.at },
      { ...content, answers: staged }, key, digest, now, reading);
    if (input.reading && reading && readingDigest) this.#registerReading(input.namespace, input.reading, reading, readingDigest);
    this.#originSites.set(originKey, input.site);
    this.#originalIds.set(original, key);
    advance();
    return result;
  }

  importReading(actor: Actor, input: ImportedReading, now: number, fault?: 'after-reading'):
    { status: 'ACCEPTED' | 'REPLAY'; reading: MeterReading } | { status: Status } {
    if (!actor.active || actor.role !== 'manager' || actor.site !== input.site) return { status: 'DENIED' };
    const stream = this.#streams.get(keyOf(input.namespace, input.stream));
    if (stream?.site !== undefined && stream.site !== actor.site) return { status: 'DENIED' };
    if (!stream?.enabled) return { status: 'OFFLINE' };
    const digest = digestReading(input);
    if (stream.source !== input.source || digest === null || input.submissionId !== undefined ||
        !Number.isSafeInteger(input.position) || input.position < 1) {
      return { status: 'INVALID' };
    }
    const { key, original } = this.#readingKeys(input.namespace, input);
    const receipt = this.#readingReceipts.get(key);
    if (receipt && receipt.reading.site !== actor.site) return { status: 'DENIED' };
    const { allowed, next, blocked, advance, hold } = this.#cursor(input, stream, key, digest);
    if (!allowed) return { status: 'POSITION' };
    if (receipt?.digest === digest) {
      if (next && blocked) return { status: 'RECONCILE' };
      if (next) advance();
      return { status: 'REPLAY', reading: structuredClone(receipt.reading) };
    }
    if (receipt || this.#originalIds.has(original)) return hold('CONTENT');
    const reading = this.#sourceReading(input.namespace, input, null);
    if (!reading) return hold('SOURCE');
    if (blocked) return { status: 'RECONCILE' };
    if (fault) return { status: 'FAILED' };
    this.#registerReading(input.namespace, input, reading, digest);
    this.#recordReading(actor, reading, now);
    advance();
    return { status: 'ACCEPTED', reading: structuredClone(reading) };
  }

  view(actor: Actor, site: string, id: number, now: number) {
    if (!actor.active || (actor.role !== 'manager' && actor.role !== 'operator') || actor.site !== site) return { status: 'DENIED' };
    const entry = this.#entries.find(item => item.site === site && item.id === id);
    if (!entry || (actor.role === 'operator' && (entry.operator !== actor.id ||
      !actor.assigned.includes(entry.asset) || !this.#locatedAt(entry, now)))) return { status: 'DENIED' };
    return { status: 'FOUND', entry: structuredClone(entry) };
  }

  // Scoped observations for the synthetic integration checks.
  snapshot(actor: Actor) {
    if (!actor.active || actor.role !== 'manager') return { status: 'DENIED' as const };
    const { site } = actor;
    const windows = this.#windows.filter(window => window.site === site);
    const entries = this.#entries.filter(entry => entry.site === site);
    const readings = this.#readings.filter(reading => reading.site === site);
    const readingIds = new Set(readings.map(reading => reading.id));
    const sourceKeys = new Set([...this.#receipts].filter(([, receipt]) => receipt.entry.site === site).map(([key]) => key));
    const readingKeys = new Set([...this.#readingReceipts].filter(([, receipt]) => receipt.reading.site === site).map(([key]) => key));
    const ownsKey = (key: string) => sourceKeys.has(key) || readingKeys.has(key);
    const streams = [...this.#streams.values()].filter(stream => {
      if (stream.site !== undefined) return stream.site === site;
      const sites = new Set(this.#windows.filter(window => window.source === stream.source).map(window => window.site));
      return sites.size === 1 && sites.has(site);
    });
    return { status: 'FOUND' as const, ...structuredClone({
      windows, streams, entryCount: entries.length, receipts: sourceKeys.size,
      originalIds: [...this.#originalIds.values()].filter(ownsKey).length,
      originSites: [...this.#originSites.values()].filter(owner => owner === site).length,
      positions: [...this.#positionKeys.values()].filter(ownsKey).length,
      sourceEvents: this.#sourceEvents.filter(event => event.site === site),
      entryEvents: this.#entryEvents.filter(event => event.site === site),
      holds: this.#holds.filter(hold => hold.site === site).length, readings,
      readingEvents: this.#readingEvents.filter(event => readingIds.has(event.reading)), readingReceipts: readingKeys.size,
    }) };
  }

  // An observation of synthetic state for local assertions, outside the actor-facing operations.
  inspect() {
    return structuredClone({
      windows: this.#windows, streams: [...this.#streams.values()], entryCount: this.#entries.length,
      receipts: this.#receipts.size, originalIds: this.#originalIds.size, originSites: this.#originSites.size,
      positions: this.#positionKeys.size, sourceEvents: this.#sourceEvents,
      entryEvents: this.#entryEvents, holds: this.#holds.length, readings: this.#readings,
      readingEvents: this.#readingEvents, readingReceipts: this.#readingReceipts.size,
    });
  }
}
