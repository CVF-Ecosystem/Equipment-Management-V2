import React, {useEffect, useRef, useState} from 'react';
import type {Report, ReportVehicle} from '../../report-answer';
import type {Embedded} from '../embedded';
import {COMMA} from '../checklist/hours';
import {vnDay, vnTime} from '../text';
import {idleNote, lifecycles, notes, scheduleCounts, shown, tables, totalsNote, vehicleLabel, type Table} from './tables';
import {XLSX, fileName, workbook} from './xlsx';

// How many tickets are put on screen at a time. The file always holds them all.
const PAGE = 200;
// A vehicle without machine hours: only these columns say anything about it on screen.
const NO_HOURS = [1, 3, 4];

const refused: Record<string, string> = {
  INVALID: 'Khoảng ngày chưa hợp lệ: ngày đầu không sau ngày cuối và không sau hôm nay.',
  NOT_FOUND: 'Không tìm thấy xe này trong địa điểm của bạn.',
  ROLE: 'Tài khoản không có quyền xem báo cáo.',
  REPORT_DAYS: 'Khoảng ngày dài quá 366 ngày. Hãy thu hẹp khoảng ngày.',
  REPORT_TICKETS: 'Có quá 10.000 phiếu trong khoảng này. Hãy thu hẹp khoảng ngày hoặc chọn một xe.',
  REPORT_TIME: 'Lập báo cáo mất quá lâu. Hãy chọn một xe. Thu hẹp khoảng ngày gần như không làm nhanh hơn.',
  BUSY: 'Máy chủ đang bận. Hãy bấm Xem báo cáo lại.',
};

type Filter = {from: string; through: string; equipment: string};

// B8, X01 to X05: the manager's reports and the Excel file of what is on screen.
export function ReportPage({app}: {app: Embedded}) {
  const [filter, setFilter] = useState<Filter>({from: '', through: '', equipment: ''});
  const [vehicles, setVehicles] = useState<ReportVehicle[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [status, setStatus] = useState('Đang lập báo cáo…');
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(PAGE);
  // Only the answer for the filter on screen is shown. The request before it is dropped, and the server stops.
  const latest = useRef(0), running = useRef<AbortController | null>(null);

  function drop() {
    latest.current += 1;
    running.current?.abort();
    running.current = null;
  }

  async function load(asked: Filter) {
    drop();
    const mine = latest.current, control = running.current = new AbortController(), used = app.token.current;
    setReport(null); setBusy(true); setCount(PAGE); setStatus('Đang lập báo cáo…');
    try {
      const params = new URLSearchParams(Object.entries(asked).filter(([, value]) => value));
      const response = await fetch('/v2/report' + (params.size ? '?' + params : ''),
        {headers: {Authorization: 'Bearer ' + used}, signal: control.signal});
      // A late answer for a sign-in already left must not end the next one.
      if (response.status === 401) { if (used === app.token.current) app.end(); return; }
      const value = await response.json();
      if (mine !== latest.current || !app.token.current) return;
      if (value.vehicles) setVehicles(value.vehicles);
      if (!response.ok) return setStatus(refused[value.code] ?? 'Không lập được báo cáo. Hãy thử lại.');
      const answer = value as Report;
      setFilter({from: answer.from, through: answer.through, equipment: answer.equipment ?? ''});
      setReport(answer);
      setStatus(`Số liệu lúc ${vnTime(answer.atMs)} (giờ Việt Nam).`);
    } catch {
      if (mine === latest.current) setStatus('Không tải được báo cáo. Kiểm tra kết nối rồi bấm Xem báo cáo.');
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  }

  useEffect(() => { load(filter); return drop; }, []);

  // Figures never stand beside a filter they were not made for.
  function change(part: Partial<Filter>) {
    drop();
    setFilter({...filter, ...part});
    setReport(null); setBusy(false);
    setStatus('Bộ lọc đã đổi. Bấm Xem báo cáo.');
  }

  async function save(answer: Report) {
    const mine = latest.current;
    try {
      const bytes = await workbook(answer);
      if (mine !== latest.current || !app.token.current) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([bytes], {type: XLSX}));
      link.download = fileName(answer);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setStatus('Đã tạo tệp ' + link.download + '.');
    } catch {
      setStatus('Không tạo được tệp Excel. Hãy thử lại.');
    }
  }

  // A wide column of the file holds long text, so it takes a whole line on screen too.
  const rows = (table: Table, answer: Report, limit = table.rows.length) => !table.rows.length
    ? <div className="empty">{table.empty}</div>
    : table.rows.slice(0, limit).map((row, index) => {
      const bare = table.id === 'hours' && !answer.hours!.rows[index].book;
      return <article className="entry" key={index} data-entry>
        <strong>{shown(row[0])}</strong>
        <dl>{table.columns.map(([label, width], i) => i > 0 && (!bare || NO_HOURS.includes(i)) &&
          <div key={label} className={width >= 30 ? 'wide' : undefined}><dt>{label}</dt><dd>{shown(row[i])}</dd></div>)}</dl>
      </article>;
    });

  function section(table: Table, answer: Report) {
    const left = table.id === 'tickets' ? table.rows.length - count : 0;
    return <section className="card" key={table.id} data-table={table.id}>
      <h2>{table.name}{table.id === 'tickets' && ` (${table.rows.length})`}</h2>
      {table.id === 'repairs' && <p className="hint">{notes.repairs} {idleNote(answer)}</p>}
      {table.id === 'hours' && <p className="hint">{totalsNote(answer)} {notes.hours} {COMMA}</p>}
      {table.id === 'schedules' && <>
        <ul className="counts">{scheduleCounts(answer).map(([name, number]) =>
          <li key={name} data-count={name}><strong>{number}</strong> {name}</li>)}</ul>
        <p className="hint">{notes.schedules(answer)}</p>
      </>}
      {table.id === 'done' && <p className="hint">{notes.done}</p>}
      {rows(table, answer, table.id === 'tickets' ? count : undefined)}
      {left > 0 && <>
        <p className="hint" id="rp-left">Còn {left} phiếu chưa hiện. Tệp Excel có đủ.</p>
        <button id="rp-more" onClick={() => setCount(count + PAGE)}>Hiện thêm {Math.min(PAGE, left)} phiếu</button>
      </>}
    </section>;
  }

  return <main className="report" data-loading={busy}>
    <div className="intro">
      <div>
        <div className="eyebrow">QUẢN LÝ</div>
        <h1>Báo cáo</h1>
        <p>Sửa chữa, giờ máy và bảo dưỡng của địa điểm bạn, và một tệp Excel chứa đúng các số đó.</p>
      </div>
    </div>
    <p id="status" role="status" className="notice">{status}</p>
    <form className="card filters" onSubmit={event => { event.preventDefault(); load(filter); }}>
      <label>Từ ngày<input id="rp-from" type="date" value={filter.from} onChange={e => change({from: e.target.value})}/></label>
      <label>Đến ngày<input id="rp-through" type="date" value={filter.through}
        onChange={e => change({through: e.target.value})}/></label>
      <label>Xe<select id="rp-vehicle" value={filter.equipment} onChange={e => change({equipment: e.target.value})}>
        <option value="">Mọi xe</option>
        {vehicles.map(item => <option key={item.id} value={item.id}>
          {item.code}{item.name ? ' · ' + item.name : ''}
          {item.lifecycle !== 'ACTIVE' ? ` (${(lifecycles[item.lifecycle] ?? item.lifecycle).toLocaleLowerCase('vi')})` : ''}
        </option>)}
      </select></label>
      <button id="rp-view" className="primary" disabled={busy}>Xem báo cáo</button>
    </form>
    {report && <>
      <section className="card" id="rp-summary">
        <h2>Địa điểm {report.site} · {vnDay(report.from)} đến {vnDay(report.through)} · {vehicleLabel(report)}</h2>
        <p>Số liệu lúc {vnTime(report.atMs)} (giờ Việt Nam).
          {report.partial && ' Khoảng ngày chưa kết thúc: số tới lúc xem.'}</p>
        <button id="rp-excel" className="primary" onClick={() => save(report)}>Tải tệp Excel</button>
        <p className="hint">Tệp có tên người và nội dung phiếu. Hãy giữ tệp cẩn thận. Máy chủ không lưu bản sao.</p>
      </section>
      {tables(report).map(table => section(table, report))}
    </>}
  </main>;
}
