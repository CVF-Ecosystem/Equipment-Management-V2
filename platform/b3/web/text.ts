// How people and times are written on the pages of the application.

// The server sends names beside the ids of one response only. Where there is none, the code stands alone.
export type Names = Record<string, string> | undefined;
export const person = (name: string | null | undefined, code: string) => name ? `${name} (${code})` : code;
export const namer = (names: Names) => (member: string) => person(names?.[member], member);

// Times are Vietnam's (UTC+7) whatever zone the computer is set to, both shown and typed.
const format = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh',
});
export const vnTime = (ms: number) => format.format(ms);
export const vnDay = (day: string) => day.split('-').reverse().join('/');
// The value of a date and time field.
export const toMs = (value: string) => value ? Date.parse(value + ':00+07:00') : NaN;
// The value of a date and time field with seconds, on Vietnam's clock, and back. The field leaves the
// seconds out when they are zero.
export const vnInput = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 19);
export const fromInput = (value: string) => value ? Date.parse((value.length === 16 ? value + ':00' : value) + '+07:00') : NaN;
// Hours travel with a decimal point and are written and typed with a comma.
export const hoursShown = (value: string) => value.replace('.', ',');
// '' is no figure at all. undefined is something that would have to be guessed at, so it is not taken:
// a point could be meant to group thousands.
export function readHours(typed: string): string | null | undefined {
  const text = typed.trim();
  if (!text) return null;
  const parts = /^(\d{1,13})(?:,(\d{1,3}))?$/.exec(text);
  if (!parts) return undefined;
  const value = `${BigInt(parts[1])}.${(parts[2] ?? '').padEnd(3, '0')}`;
  return Number.isSafeInteger(Number(value.replace('.', ''))) ? value : undefined;
}
