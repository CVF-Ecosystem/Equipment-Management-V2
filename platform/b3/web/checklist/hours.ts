// The shapes of the manager's answers, and the words the four parts share.
import {hoursShown, vnDay} from '../text';
import type {Names} from '../text';
import type {Answer, Question} from './words';

export type Car = {id: string; code: string; name: string | null; lifecycle: string; writable: boolean; book: string | null;
  review: boolean; conflicts: number; meter: boolean; marks: number; proposals: number; latest: {day: string; value: string} | null};
export type Book = {id: string; stayMs: number; current?: boolean};
export type Point = {day: string; atMs: number; value: string; operator: string | null} | null;
export type Period = {day: string; hours: string | null; reason: string | null; over25: boolean; start: Point; end: Point};
export type Reading = {reading: string; atMs: number; value: string; marked: boolean; submission: string | null;
  operator: string | null; receivedMs: number | null};
export type Proposal = {id: string; revision: number; day: string; delta: string | null; canApprove: boolean;
  canReject: boolean; old: Period; proposed: Period[]};
export type Issues = {equipment: string; code: string; lifecycle: string; book: string | null; writable: boolean; books: Book[];
  review: boolean;
  groups: {id: string; revision: number; state: 'OPEN' | 'RESOLVED'; atMs: number; selected: string | null; candidates: Reading[]}[];
  meter: {issue: string; revision: number; reason: string; canConfirm: boolean; since: Point; anchor: Point} | null;
  marks: Reading[]; waitingAnchor: boolean; confirmedMs: number | null; proposals: Proposal[]; historical: Reading[];
  history: {seq: number; kind: string; actor: string; atMs: number; data: Record<string, unknown>}[]; names?: Names};
export type Periods = {code: string; from: string; through: string; baseline: string | null; writable: boolean;
  rows: (Period & {revision: number; state: 'OPEN' | 'CLOSED'; closedBy?: string; closedMs?: number; canLock: boolean})[];
  total: string | null; reasons: string[];
  proposals: {id: string; day: string; state: 'PENDING' | 'APPROVED' | 'REJECTED'}[];
  confirmed: {day: string; fromDay: string; elapsed: string; current: string; reason: string; actor: string; recordedMs: number}[];
  names?: Names};
export type Stored = {id: string; book: string; atMs: number; receivedMs: number; formVersion: number; answers: Answer[];
  missing: string[]; meter: string | null; meterChanged: boolean; marked: boolean; calculation?: string;
  calculationReason?: string | null; operator: string};
export type Submissions = {from: string; through: string; items: Stored[]; forms: Record<number, Question[]>; next?: string;
  names?: Names};
export type Version = {version: number; effectiveMs: number; publisher: string; reason: string; questions: Question[]};
export type FormView = {formId: string; formVersion: number; questions: Question[]; versions: Version[];
  example?: Question[]; limits: {questions: number; label: number}; names?: Names};

// A change of the manager, relative to the vehicle on screen.
export type Decide = (path: string, body: object, done: string) => void;

export const hours = (value: string | null) => value === null ? '' : hoursShown(value) + ' giờ';
export const point = (value: Point, who: (member: string) => string) => !value ? 'chưa có'
  : `${vnDay(value.day)} · ${hoursShown(value.value)}${value.operator ? ' · ' + who(value.operator) : ''}`;

const waiting: Record<string, string> = {
  CONFLICT: 'Chờ quyết chỉ số trùng thời điểm', DECREASE: 'Chỉ số giảm, chờ xác nhận đồng hồ',
  REPLACED: 'Đồng hồ được báo thay, chờ xác nhận', MISSING_START: 'Thiếu mốc đầu',
};
// What a period shows in place of hours: never a zero.
export const held = (reason: string | null) => waiting[reason ?? ''] ?? 'Chờ đối soát';

const hidden: Record<string, string> = {
  CONFLICT: 'còn chỉ số trùng thời điểm chưa quyết', DECREASE: 'chỉ số giảm chưa được xác nhận',
  REPLACED: 'đồng hồ được báo thay chưa được xác nhận', MISSING_START: 'mới có mốc đầu, chưa có giờ',
  PROPOSAL: 'có đề nghị điều chỉnh chờ duyệt hoặc đã bác', BOUNDARY: 'có kỳ đã chốt giữ số cũ, không khớp với lượt ghi hoặc kỳ liền kề',
  NO_DATA: 'chưa có kỳ nào trong khoảng ngày này',
  CONFIRMED: 'khoảng ngày này có lúc thay đồng hồ, giờ của khoảng đó đã xác nhận riêng và không cộng vào tổng. ' +
    'Muốn xem tổng, hãy chọn khoảng ngày trước hoặc sau những ngày đó',
};
// A period inside a confirmed meter change stays without a figure for good: it must not read as still waiting.
const byMeter = (reason: string | null) => reason === 'REPLACED' || reason === 'DECREASE';
export const settled = (row: Period, confirmed: Periods['confirmed']) => row.hours === null && byMeter(row.reason) &&
  confirmed.some(item => item.fromDay <= row.day && row.day <= item.day);
// The same for a period of a proposal, by the instant up to which the newest confirmation reaches.
export const settledBy = (row: Period, confirmedMs: number | null) => row.hours === null && byMeter(row.reason) &&
  confirmedMs !== null && !!row.end && row.end.atMs <= confirmedMs;
export const SETTLED = 'Thay đồng hồ, giờ đã xác nhận riêng';
// "1,000 giờ" is easily read as a thousand.
export const COMMA = 'Sau dấu phẩy là phần lẻ của giờ: 1,000 giờ là một giờ.';
export const hiddenReasons = (view: Periods) => [...new Set(view.reasons.map(reason => byMeter(reason) &&
  !view.rows.some(row => row.reason === reason && row.hours === null && !settled(row, view.confirmed)) ? 'CONFIRMED' : reason))];
export const whyHidden = (reasons: string[]) => reasons.map(reason => hidden[reason] ?? 'chờ đối soát').join('; ');
