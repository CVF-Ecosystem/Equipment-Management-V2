// X02 to X05. The reports as tables of typed cells. The page shows these and the Excel file holds these, so a
// cell of the file is the figure on screen, and a missing figure is words in both.
import type {Report, ReportHoursRow, ReportSchedule} from '../../report-answer';
import {hiddenReasons, whyHidden, type Periods} from '../checklist/hours';
import {namer, vnDay, vnTime} from '../text';

export type Cell = string | {number: number; digits: 0 | 2 | 3} | {time: number} | {day: string};
export type Table = {id: string; name: string; columns: [label: string, width: number][]; rows: Cell[][]; empty: string};

export function shown(cell: Cell) {
  if (typeof cell === 'string') return cell;
  if ('time' in cell) return vnTime(cell.time);
  if ('day' in cell) return vnDay(cell.day);
  return new Intl.NumberFormat('vi-VN', {minimumFractionDigits: cell.digits, maximumFractionDigits: cell.digits})
    .format(cell.number);
}

const whole = (number: number): Cell => ({number, digits: 0});
const states: Record<string, string> = {REPORTED: 'Chờ phân công', ASSIGNED: 'Đang xử lý', CLOSED: 'Đã hoàn thành'};
const kinds: Record<string, string> = {SERVICE: 'Bảo dưỡng', OVERHAUL: 'Đại tu'};
export const lifecycles: Record<string, string> =
  {ACTIVE: 'Đang hoạt động', TRANSFERRED: 'Đã chuyển đi', RETIRED: 'Đã thanh lý'};

export function vehicleLabel(report: Report) {
  const vehicle = report.vehicles.find(item => item.id === report.equipment);
  return vehicle ? vehicle.code : 'Mọi xe';
}

function repairs(report: Report): Table {
  const {rows, totals} = report.repairs;
  const figures = (row: typeof totals) =>
    [whole(row.carried), whole(row.opened), whole(row.closed), whole(row.open)];
  const time = ({timeMs, totalMs}: typeof rows[number]): Cell[] => timeMs === null || totalMs === null
    ? ['Cần đối soát', 'Cần đối soát', 'Cần đối soát']
    : [timeMs, totalMs - timeMs, totalMs].map(ms => ({number: ms / 3_600_000, digits: 2}));
  const lines: Cell[][] = rows.map(row => [row.code, lifecycles[row.lifecycle] ?? row.lifecycle, ...figures(row),
    ...time(row), whole(row.pending), whole(row.review)]);
  if (report.equipment === null && rows.length) {
    lines.push(['Cộng các xe', 'Tất cả', ...figures(totals), ...Array(3).fill('Không cộng giữa các xe'),
      whole(totals.pending), whole(totals.review)]);
  }
  return {id: 'repairs', name: 'Sửa chữa theo xe', empty: 'Không có xe nào có phiếu trong khoảng ngày này.',
    columns: [['Xe', 14], ['Tình trạng xe', 16], ['Còn mở từ trước', 14], ['Mở trong khoảng', 14], ['Đóng trong khoảng', 14],
      ['Còn mở lúc hết khoảng', 18], ['Giờ của phiếu đã đóng', 24],
      ['Giờ thêm của phiếu đang mở, tạm tính', 24], ['Tổng giờ có phiếu mở', 24], ['Phiếu chưa đóng lúc xem', 22], ['Phiếu cần đối soát', 14]],
    rows: lines};
}

function tickets(report: Report): Table {
  const who = namer(report.names);
  return {id: 'tickets', name: 'Phiếu', empty: 'Không có phiếu nào trong khoảng ngày này.',
    columns: [['Xe', 14], ['Mô tả', 46], ['Giờ mở', 20], ['Giờ đóng', 20], ['Người xử lý', 28], ['Trạng thái', 16],
      ['Việc đã làm', 46], ['Đối soát', 30]],
    rows: report.repairs.tickets.map(ticket => [ticket.code, ticket.description, {time: ticket.openedMs},
      ticket.closedMs !== null ? {time: ticket.closedMs} : 'Chưa đóng',
      ticket.assignee ? who(ticket.assignee) : 'Chưa phân công', states[ticket.state] ?? ticket.state,
      ticket.work ?? 'Chưa ghi', ticket.review ? 'Cần đối soát: giờ đóng thiếu hoặc trước giờ mở' : 'Không'])};
}

// The same words as the periods page shows for the same book and days.
const why = (row: ReportHoursRow) => whyHidden(hiddenReasons(
  {reasons: row.reasons, rows: row.held, confirmed: row.confirmed} as unknown as Periods));

function hours(report: Report): Table {
  const stay = (row: ReportHoursRow) => !row.book ? 'Chưa có số liệu'
    : row.current ? row.stayMs ? 'Lần ở hiện tại, từ ' + vnTime(row.stayMs) : 'Lần ở hiện tại'
    : row.stayMs ? 'Lần ở từ ' + vnTime(row.stayMs) : 'Lần ở đầu tiên';
  return {id: 'hours', name: 'Giờ máy', empty: 'Không có xe nào có số liệu giờ máy.',
    columns: [['Xe', 14], ['Tình trạng xe', 16], ['Lần ở', 34], ['Tổng giờ', 20], ['Căn cứ, hoặc lý do chưa có tổng', 46], ['Số kỳ', 8],
      ['Số kỳ đã chốt', 14], ['Mốc đầu lúc', 20], ['Chỉ số mốc đầu', 16], ['Mốc cuối lúc', 20], ['Chỉ số mốc cuối', 16],
      ['Giờ đã xác nhận khi thay đồng hồ (không cộng vào tổng)', 30], ['Ngày xác nhận thay đồng hồ', 20]],
    rows: (report.hours?.rows ?? []).map(row => {
      const point = (value: ReportHoursRow['first']): Cell[] => value
        ? [{time: value.atMs}, {number: Number(value.value), digits: 3}] : ['Chưa có', 'Chưa có'];
      const [one, ...more] = row.confirmed;
      const confirmed: Cell[] = !one ? ['Không có', 'Không có']
        : !more.length ? [{number: Number(one.elapsed), digits: 3}, {day: one.day}]
        : [row.confirmed.map(item => `${vnDay(item.day)}: ${shown({number: Number(item.elapsed), digits: 3})}`).join('; '),
          'Nhiều lần'];
      return [row.code, lifecycles[row.lifecycle] ?? row.lifecycle, stay(row),
        !row.book ? 'Chưa có số liệu' : row.total !== null ? {number: Number(row.total), digits: 3} : 'Chưa hiện tổng giờ',
        !row.book ? 'Không có kỳ nào trong khoảng ngày này' : row.total !== null ? 'Đã đủ căn cứ' : why(row),
        whole(row.periods), whole(row.closed), ...point(row.first), ...point(row.last), ...confirmed];
    })};
}

const groups = (row: ReportSchedule) => [row.due && 'Đến hạn', row.soon && 'Sắp đến hạn',
  row.confirm && 'Chờ xác nhận giờ'].filter(Boolean).join(', ') || 'Không thuộc nhóm nào';

// The groups overlap, so their numbers are never added up.
export function scheduleCounts(report: Report): [string, number][] {
  const rows = report.maintenance?.schedules ?? [];
  return [['Đến hạn', rows.filter(row => row.due).length], ['Sắp đến hạn', rows.filter(row => row.soon).length],
    ['Chờ xác nhận giờ', rows.filter(row => row.confirm).length],
    ['Không thuộc nhóm nào', rows.filter(row => !row.due && !row.soon && !row.confirm).length]];
}

function schedules(report: Report): Table {
  return {id: 'schedules', name: 'Lịch bảo dưỡng', empty: 'Không có lịch bảo dưỡng nào của xe đang hoạt động.',
    columns: [['Xe', 14], ['Phân hệ', 22], ['Loại', 12], ['Việc', 30], ['Tình trạng', 34], ['Hạn ngày', 18],
      ['Mốc giờ đến hạn', 18], ['Đồng hồ', 16], ['Phiếu đang gắn', 16]],
    rows: (report.maintenance?.schedules ?? []).map(row => [row.code, row.system, kinds[row.kind] ?? row.kind, row.job,
      groups(row), row.date ? {day: row.date} : 'Không theo tháng',
      row.meter !== null ? {number: row.meter, digits: 2} : 'Chưa có mốc giờ',
      row.currentMeter !== null ? {number: row.currentMeter, digits: 2} : 'Chưa có',
      row.linked ? 'Có' : 'Không'])};
}

function done(report: Report): Table {
  const who = namer(report.names);
  return {id: 'done', name: 'Bảo dưỡng đã làm', empty: 'Không có việc bảo dưỡng nào hoàn tất trong khoảng ngày này.',
    columns: [['Xe', 14], ['Phân hệ', 22], ['Loại', 12], ['Việc', 30], ['Ngày hoàn tất', 16],
      ['Nội dung đã làm', 46], ['Người ghi', 28]],
    rows: (report.maintenance?.done ?? []).map(item => [item.code, item.system, kinds[item.kind] ?? item.kind, item.job,
      {day: item.date}, item.work, who(item.actor)])};
}

// A part whose tables are not installed is left out, never shown empty.
export function tables(report: Report) {
  return [repairs(report), tickets(report), ...(report.hours ? [hours(report)] : []),
    ...(report.maintenance ? [schedules(report), done(report)] : [])];
}

// What goes with the figures: the filter, the moment, and what each figure means.
export const notes = {
  repairs: 'Giờ có phiếu mở cắt tại hai đầu khoảng, khoảng trùng tính một lần. Phiếu đang mở tạm tính tới lúc xem, ' +
    'hoặc tới hết khoảng nếu khoảng đã kết thúc, và còn thay đổi cho đến khi đóng. Phần trùng với phiếu đã đóng chỉ nằm ở ' +
    'cột phiếu đã đóng. Mỗi số làm tròn riêng nên cộng hai cột có thể lệch 0,01 so với tổng. Đây không phải thời gian ngừng vận hành. Người xử lý và trạng thái phiếu là tại lúc xem.',
  hours: 'Kỳ thuộc khoảng theo ngày cuối kỳ, nên kỳ đầu có thể bắt đầu trước ngày đầu của khoảng. Mỗi lần xe ở ' +
    'địa điểm là một dòng, không cộng các dòng với nhau. Giờ đã xác nhận khi thay đồng hồ không cộng vào tổng.',
  schedules: (report: Report) => 'Tình trạng tại lúc xem, không theo khoảng ngày. Một lịch có thể thuộc hai nhóm, ' +
    `không cộng các nhóm. “Sắp đến hạn” là còn không quá ${report.maintenance!.thresholds.days} ngày hoặc còn không quá ` +
    `${report.maintenance!.thresholds.hoursPercent}% số giờ của chu kỳ. Hai mức này đang dùng thử.`,
  done: 'Mỗi lần đóng phiếu đã gắn lịch, theo ngày hoàn tất. Không có cột chỉ số vì lúc đóng phiếu hệ thống không ghi.',
};

export function idleNote(report: Report) {
  return report.equipment === null ? `Xe đang hoạt động không có phiếu trong khoảng: ${report.repairs.idle}.` : '';
}

export function totalsNote(report: Report) {
  const rows = report.hours?.rows ?? [];
  const given = rows.filter(row => row.total !== null).length;
  return `${given} dòng có tổng giờ, ${rows.length - given} dòng chưa có.`;
}

export function information(report: Report): Table {
  const rows: Cell[][] = [['Địa điểm', report.site], ['Từ ngày', {day: report.from}], ['Đến ngày', {day: report.through}],
    ['Xe', vehicleLabel(report)], ['Số liệu lúc (giờ Việt Nam)', {time: report.atMs}],
    ...(report.partial ? [['Khoảng ngày chưa kết thúc', 'Số tới lúc xem']] : []),
    ['Người xuất', namer(report.names)(report.member)],
    ['Khoảng ngày', 'Gồm cả hai ngày đầu và cuối, theo ngày Việt Nam. Tối đa 366 ngày (đang dùng thử).'],
    ['Sửa chữa', notes.repairs], ...(report.equipment === null ? [['Xe không có phiếu', idleNote(report)]] : []),
    ...(report.hours ? [['Giờ máy', notes.hours], ['Dòng giờ máy', totalsNote(report)]] : []),
    ...(report.maintenance ? [['Lịch bảo dưỡng', notes.schedules(report)],
      ['Nhóm lịch', scheduleCounts(report).map(([name, count]) => `${name}: ${count}`).join('; ')],
      ['Bảo dưỡng đã làm', notes.done]] : [])];
  return {id: 'information', name: 'Thông tin', columns: [['Mục', 30], ['Nội dung', 90]], rows, empty: ''};
}
