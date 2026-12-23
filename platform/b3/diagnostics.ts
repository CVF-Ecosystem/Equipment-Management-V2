import { resolve, sep } from 'node:path';

const appRoot = resolve(__dirname, '..') + sep;
// Only real code locations. A multi-line message could otherwise look like a stack frame.
const FRAME = /^at [^\n]*?(?:node:|file:\/\/|[A-Za-z]:[\\/]|\/)[^()]*:\d+:\d+\)?$/;

type Failure = Partial<Record<'message' | 'stack' | 'code' | 'severity' | 'constraint' | 'table', string>>;

// Messages, details and query text can carry submitted values, so none of them is logged.
export function describeError(error: unknown) {
  const failure = (error ?? {}) as Failure;
  let trace = typeof failure.stack === 'string' ? failure.stack : '';
  if (failure.message) trace = trace.split(failure.message).join('');
  const at = trace.split('\n').map(line => line.trim()).filter(line => FRAME.test(line)).slice(0, 8)
    .map(line => line.split(appRoot).join(''));
  const database = failure.severity !== undefined;
  return {
    error: error instanceof Error ? error.constructor.name : typeof error,
    ...(database ? { sqlstate: failure.code } : failure.code ? { code: failure.code } : {}),
    ...(failure.constraint && { constraint: failure.constraint }),
    ...(failure.table && { table: failure.table }),
    at,
  };
}
