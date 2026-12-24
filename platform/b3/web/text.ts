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
