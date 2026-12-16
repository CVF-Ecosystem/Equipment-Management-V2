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
type Internal = Draft & { key: string; at: number };
type Imported = Draft & {
  namespace: string;
  stream: string;
  position: number;
  source: string;
  key: string;
  originalId: string;
  at: string;
};
type Stream = { namespace: string; id: string; source: string; position: number; enabled: boolean };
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
  stream: string;
  position: number;
  key: string;
  digest: string;
  reason: 'SOURCE' | 'CONTENT';
};
type Status = 'DENIED' | 'RELOAD' | 'INVALID' | 'OFFLINE' | 'POSITION' | 'FAILED' | 'RECONCILE';
type Accepted = { status: 'ACCEPTED' | 'REPLAY'; entry: Entry };

const INTERNAL = 'INTERNAL';
const validId = (value: string) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
const sameScope = (left: Scope, right: Scope) => left.site === right.site && left.asset === right.asset;
const covers = (interval: { from: number; until: number | null }, at: number) =>
  interval.from <= at && (interval.until === null || at < interval.until);
const keyOf = (...parts: (string | number)[]) => JSON.stringify(parts);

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

function normalizeAnswers(form: Form, rows: readonly Answer[], imported: boolean) {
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
  }) {
    const { windows, locations, forms, streams } = structuredClone(fixtures);
    this.#windows = windows;
    this.#locations = locations;
    this.#forms = forms;
    this.#streams = new Map(streams.map(stream => [keyOf(stream.namespace, stream.id), stream]));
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
    content: NonNullable<ReturnType<typeof normalizeAnswers>>, key: string, digest: string, now: number) {
    const entry: Entry = {
      id: this.#entries.length + 1,
      site: input.site,
      asset: input.asset,
      at,
      operator: origin.namespace === null ? actor.id : null,
      form: structuredClone(form),
      ...content,
      origin,
    };
    this.#entries.push(entry);
    this.#receipts.set(key, { entry, digest });
    this.#entryEvents.push({ entry: entry.id, site: input.site, asset: input.asset, actor: actor.id, recorded: now });
    return { status: 'ACCEPTED' as const, entry: structuredClone(entry) };
  }

  submitInternal(actor: Actor, input: Internal, now: number): Accepted | { status: Status } {
    if (!actor.active || actor.role !== 'operator' || actor.site !== input.site ||
        !actor.assigned.includes(input.asset) || !this.#locatedAt(input, now)) return { status: 'DENIED' };
    if (!validId(input.key) || !Number.isSafeInteger(input.at)) return { status: 'INVALID' };
    const key = keyOf('internal', input.site, actor.id, input.key);
    const prior = this.#receipts.get(key);
    if (prior && prior.entry.asset !== input.asset) return { status: 'RECONCILE' };
    const form = this.#forms.find(item => item.site === input.site && item.id === input.form && item.version === input.version);
    const content = form && normalizeAnswers(form, input.answers, false);
    if (!form || !content) return { status: 'INVALID' };
    const digest = JSON.stringify([input.asset, input.at, input.form, input.version, content.answers]);
    if (prior) return prior.digest === digest ? { status: 'REPLAY', entry: structuredClone(prior.entry) } : { status: 'RECONCILE' };
    if (this.#effectiveForm(input, now)?.version !== input.version) return { status: 'RELOAD' };
    const source = selectSource(this.#windows, input, input.at, INTERNAL);
    if (source.status !== 'MATCH' || !this.#locatedAt(input, input.at)) return { status: 'RECONCILE' };
    return this.#store(actor, input, input.at, form,
      { source: INTERNAL, revision: source.revision, key: input.key, namespace: null, originalId: null, originalAt: null },
      content, key, digest, now);
  }

  importSubmission(actor: Actor, input: Imported, now: number, fault?: 'after-first-answer'): Accepted | { status: Status } {
    if (!actor.active || actor.role !== 'manager' || actor.site !== input.site) return { status: 'DENIED' };
    const streamKey = keyOf(input.namespace, input.stream);
    const stream = this.#streams.get(streamKey);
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
    const digest = JSON.stringify([input.originalId, input.asset, input.site, at, input.form, input.version, content.answers]);
    const next = input.position === stream.position + 1;
    const positionKey = keyOf(input.namespace, input.stream, input.position);
    if (!next && this.#positionKeys.get(positionKey) !== key) return { status: 'POSITION' };
    const advance = () => {
      this.#positionKeys.set(positionKey, key);
      stream.position = input.position;
    };
    const hold = (reason: Hold['reason']) => {
      if (!this.#holds.some(item => item.stream === streamKey && item.position === input.position && item.key === key && item.digest === digest)) {
        this.#holds.push({ stream: streamKey, position: input.position, key, digest, reason });
      }
      return { status: 'RECONCILE' as const };
    };
    const blocked = this.#holds.some(item => item.stream === streamKey && item.position === input.position);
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
    const result = this.#store(actor, input, at, form,
      { source: input.source, revision: source.revision, namespace: input.namespace, key: input.key, originalId: input.originalId, originalAt: input.at },
      { ...content, answers: staged }, key, digest, now);
    this.#originSites.set(originKey, input.site);
    this.#originalIds.set(original, key);
    advance();
    return result;
  }

  view(actor: Actor, site: string, id: number, now: number) {
    if (!actor.active || (actor.role !== 'manager' && actor.role !== 'operator') || actor.site !== site) return { status: 'DENIED' };
    const entry = this.#entries.find(item => item.site === site && item.id === id);
    if (!entry || (actor.role === 'operator' && (entry.operator !== actor.id ||
      !actor.assigned.includes(entry.asset) || !this.#locatedAt(entry, now)))) return { status: 'DENIED' };
    return { status: 'FOUND', entry: structuredClone(entry) };
  }

  // An observation of synthetic state for local assertions, outside the actor-facing operations.
  inspect() {
    return structuredClone({
      windows: this.#windows, streams: [...this.#streams.values()], entryCount: this.#entries.length,
      receipts: this.#receipts.size, originalIds: this.#originalIds.size, originSites: this.#originSites.size,
      positions: this.#positionKeys.size, sourceEvents: this.#sourceEvents,
      entryEvents: this.#entryEvents, holds: this.#holds.length,
    });
  }
}
