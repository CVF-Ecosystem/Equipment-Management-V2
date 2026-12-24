import React, {useState} from 'react';
import {hoursShown, namer, vnDay, vnTime} from '../text';
import {COMMA, SETTLED, held, hiddenReasons, hours, point, settled, whyHidden, type Decide, type Issues, type Periods} from './hours';
import {useFocus} from './words';

type Props = {view: Periods; issues: Issues; code: string; disabled: boolean; decide: Decide};

// W04, Q5. A figure that cannot be trusted is left out with its reason, never shown as 0.
export function PeriodsPart({view, issues, code, disabled, decide}: Props) {
  const [closing, setClosing] = useState('');
  const focus = useFocus();
  const who = namer(view.names);
  const cancel = (day: string) => { setClosing(''); focus('close-' + day); };
  // Of several proposals for one day the last one says how it stands.
  const proposed = (day: string) => view.proposals.filter(item => item.day === day).at(-1)?.state;
  return <>
    <div className="due" id="hr-total">
      {view.total !== null ? <strong>Tổng giờ trong khoảng ngày: {hours(view.total)}</strong>
        : <><strong>Chưa hiện tổng giờ</strong><p>Vì {whyHidden(hiddenReasons(view))}.</p></>}
    </div>
    <p className="hint">{COMMA}</p>
    {view.confirmed.length > 0 && <div className="due" id="hr-confirmed">
      <strong>Giờ đã xác nhận khi thay đồng hồ, không cộng vào tổng</strong>
      {view.confirmed.map(item => <p key={item.recordedMs}>{vnDay(item.day)}: {hours(item.elapsed)}, chỉ số mới{' '}
        {hoursShown(item.current)} · {who(item.actor)} · {vnTime(item.recordedMs)} · Lý do: {item.reason}</p>)}
    </div>}
    {view.proposals.some(item => item.state === 'PENDING') &&
      <p className="review">Có đề nghị điều chỉnh chờ duyệt ở phần Cần đối soát.</p>}
    {!view.rows.length && <div className="empty">Chưa có kỳ nào trong khoảng ngày này.</div>}
    {view.rows.map(row => <article className="history" key={row.day} data-period={row.day}>
      <strong>{vnDay(row.day)} · {row.day === view.baseline ? 'Mốc đầu của sổ, chưa tính giờ'
        : settled(row, view.confirmed) ? SETTLED
        : row.hours === null ? held(row.reason) : hours(row.hours)}</strong>
      <p>{row.state === 'CLOSED' ? `Đã chốt bởi ${who(row.closedBy!)} lúc ${vnTime(row.closedMs!)}` : 'Đang mở'}</p>
      <p>{row.start ? `Từ ${point(row.start, who)} · đến ${point(row.end, who)}` : `Mốc: ${point(row.end, who)}`}</p>
      {row.over25 && <p className="warning">Vượt quá 25 giờ trong một kỳ, hãy kiểm tra.</p>}
      {proposed(row.day) === 'REJECTED' && <p className="warning">
        Đề nghị điều chỉnh đã bác: giữ số đã chốt{view.total === null && ', tổng có kỳ này vẫn ẩn'}.</p>}
      {proposed(row.day) === 'APPROVED' && <p>Đã duyệt điều chỉnh.</p>}
      {row.canLock && (closing === row.day
        ? <div className="confirm" role="group" aria-label="Xác nhận chốt kỳ"
          onKeyDown={e => { if (e.key === 'Escape') cancel(row.day); }}>
          <p>Chốt kỳ của xe <b>{code}</b>, ngày <b>{vnDay(row.day)}</b>, <b>{hours(row.hours)}</b>? Số đã chốt được giữ.</p>
          <div className="actions">
            <button id="hr-close-yes" className="primary" disabled={disabled} onClick={() => decide(`periods/${row.day}/close`,
              {book: issues.book, expectedRevision: row.revision}, `Đã chốt kỳ ${vnDay(row.day)}.`)}>Xác nhận chốt</button>
            <button disabled={disabled} onClick={() => cancel(row.day)}>Chưa chốt</button>
          </div>
        </div>
        : <button id={'close-' + row.day} data-close disabled={disabled}
          onClick={() => { setClosing(row.day); focus('hr-close-yes'); }}>Chốt kỳ</button>)}
    </article>)}
  </>;
}
