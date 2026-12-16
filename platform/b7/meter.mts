import type { calculate, Scope } from './hours.mts';

type Period = ReturnType<typeof calculate>['periods'][number];
export type Point = NonNullable<Period['end']>;
export type ServiceFacts = {
  monthlyDue: string;
  monthlyAlert: boolean;
  overhaul: { due: string; completed: string | null };
};
export type Confirm = {
  issue: string; expectedRevision: number; key: string; reason: string; elapsed: string; current: string;
};
export type MeterDecision = {
  issue: string; before: number; revision: number; actor: string; recorded: number;
  reason: string; elapsed: string; current: string; anchor: string;
};

function isHours(value: string) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,12})\.\d{3}$/.test(value) &&
    Number.isSafeInteger(Number(value.replace('.', '')));
}

export function meterIssue(scope: Scope, periods: readonly Period[], revision: number) {
  const hold = periods.find(period => period.reason === 'DECREASE' || period.reason === 'REPLACED');
  return hold ? {
    id: JSON.stringify([scope.site, scope.asset, hold.day, hold.end?.id ?? null, hold.reason]),
    revision, reason: hold.reason,
  } : null;
}

export function validateConfirmation(actor: string, request: Confirm, now: number) {
  const reason = typeof request.reason === 'string' ? request.reason.trim() : '';
  if (!reason || typeof request.key !== 'string' || !request.key.trim() ||
      !isHours(request.elapsed) || !isHours(request.current) || !Number.isSafeInteger(now) ||
      Object.keys(request).some(field => !['issue', 'expectedRevision', 'key', 'reason', 'elapsed', 'current'].includes(field))) return null;
  return {
    reason, key: JSON.stringify([actor, request.key]),
    content: JSON.stringify([request.issue, request.expectedRevision, reason, request.elapsed, request.current]),
  };
}

export function meterConfirmation(actor: string, request: Confirm, reason: string, now: number,
  issue: ReturnType<typeof meterIssue>, anchor: Point | null | undefined, unresolved: boolean) {
  if (issue && (issue.id !== request.issue || request.expectedRevision !== issue.revision)) return { status: 'STALE' as const };
  if (unresolved) return { status: 'CONFLICT' as const };
  if (!issue) return { status: 'STALE' as const };
  if (!anchor || anchor.ms > now || anchor.milli !== Number(request.current.replace('.', ''))) return { status: 'INVALID' as const };
  const decision: MeterDecision = {
    issue: issue.id, before: issue.revision, revision: issue.revision + 1, actor, recorded: now,
    reason, elapsed: request.elapsed, current: request.current, anchor: anchor.id,
  };
  return { status: 'CONFIRMED' as const, decision, anchor };
}
