import React, {useState} from 'react';
import {hoursShown, namer, readHours, vnDay, vnTime} from '../text';
import {COMMA, SETTLED, held, hours, point, settledBy, type Decide, type Issues, type Period, type Proposal, type Reading} from './hours';
import {Reason} from './Reason';

type Props = {issues: Issues; round: number; disabled: boolean; decide: Decide};
type Group = Issues['groups'][number];
type Who = (member: string) => string;

const kinds: Record<string, (data: Record<string, unknown>) => string> = {
  MARK: data => data.marked ? 'Đánh dấu đồng hồ đã thay' : 'Bác dấu thay đồng hồ',
  RESOLVE: data => data.action === 'SELECT' ? 'Chọn một lượt trùng thời điểm' : 'Loại tất cả lượt trùng thời điểm',
  METER: data => `Xác nhận đồng hồ: đã chạy ${hoursShown(String(data.elapsed))} giờ, chỉ số mới ${hoursShown(String(data.current))}`,
  LOCK: data => `Chốt kỳ ${vnDay(String(data.day))}`,
  DECIDE: data => data.action === 'APPROVE' ? 'Duyệt đề nghị điều chỉnh' : 'Bác đề nghị điều chỉnh',
};

const described = (reading: Reading, who: Who) => `${vnTime(reading.atMs)} · ${hoursShown(reading.value)} giờ` +
  (reading.operator ? ' · ' + who(reading.operator) : '') + (reading.marked ? ' · có dấu thay đồng hồ' : '');

// W04, Q3. Readings of one instant: one is chosen or all are left out. Nothing is chosen beforehand.
function GroupCard({group, issues, disabled, decide, who}: {group: Group; issues: Issues; disabled: boolean; decide: Decide; who: Who}) {
  const [choice, setChoice] = useState(''), [missing, setMissing] = useState(false);
  const name = 'group-' + group.atMs;
  function confirm(reason: string) {
    if (!choice) {
      setMissing(true);
      document.querySelector<HTMLElement>(`input[name="${name}"]`)?.focus();
      return;
    }
    decide(`issues/${encodeURIComponent(group.id)}/decisions`, {book: issues.book, expectedRevision: group.revision,
      ...(choice === 'none' ? {action: 'EXCLUDE_ALL'} : {action: 'SELECT', selected: choice}), reason},
    'Đã ghi quyết định cho nhóm trùng thời điểm.');
  }
  const option = (value: string, label: string) => <label className="check" key={value}>
    <input type="radio" name={name} value={value} disabled={disabled} checked={choice === value}
      onChange={() => setChoice(value)}/> {label}</label>;
  return <article className="history" data-group-at={group.atMs} data-state={group.state}>
    <strong>Trùng thời điểm {vnTime(group.atMs)}</strong>
    {group.state === 'RESOLVED' ? <>
      <p>Đã quyết: {group.selected === null ? 'loại tất cả khỏi phép tính' : 'dùng lượt ' +
        described(group.candidates.find(reading => reading.reading === group.selected)!, who)}</p>
      <ul>{group.candidates.map(reading => <li key={reading.reading}>{described(reading, who)}</li>)}</ul>
    </> : !issues.writable ? <>
      <p>Chưa quyết. Sổ này chỉ còn xem.</p>
      <ul>{group.candidates.map(reading => <li key={reading.reading}>{described(reading, who)}</li>)}</ul>
    </> : <>
      <fieldset>
        <legend>Chọn lượt đúng</legend>
        {group.candidates.map(reading => option(reading.reading, 'Dùng ' + described(reading, who) +
          (reading.receivedMs ? ` · nhận lúc ${vnTime(reading.receivedMs)}` : '')))}
        {option('none', 'Loại tất cả khỏi phép tính')}
      </fieldset>
      {missing && !choice && <p className="review" role="alert">Chọn một lượt, hoặc loại tất cả.</p>}
      <Reason id={'why-' + group.atMs} disabled={disabled}
        actions={[{id: 'resolve', label: 'Xác nhận quyết định', primary: true, run: confirm}]}/>
    </>}
  </article>;
}

// W05, Q4. The newest reading is the server's; the manager only says how long the machine ran.
function MeterCard({issues, disabled, decide, who}: {issues: Issues; disabled: boolean; decide: Decide; who: Who}) {
  const meter = issues.meter!;
  const [elapsed, setElapsed] = useState(''), [wrong, setWrong] = useState(false);
  function confirm(reason: string) {
    const run = readHours(elapsed);
    if (!run) {
      setWrong(true);
      document.getElementById('hr-elapsed')?.focus();
      return;
    }
    decide('meter', {book: issues.book, issue: meter.issue, expectedRevision: meter.revision, elapsed: run,
      current: meter.anchor!.value, reason}, 'Đã xác nhận đồng hồ. Lịch bảo dưỡng theo giờ chuyển sang chờ xác nhận giờ.');
  }
  return <article className="history" id="hr-meter">
    <strong>{meter.reason === 'REPLACED' ? 'Đồng hồ được báo thay' : 'Chỉ số giảm so với mốc trước'}</strong>
    <p>Mốc tốt cuối: {point(meter.since, who)}</p>
    <p>Mốc ngày mới nhất, chỉ số mới theo máy chủ: <b id="hr-current">{point(meter.anchor, who)}</b></p>
    {!meter.since && meter.canConfirm && <p className="review" id="hr-nofirst">Sổ chưa có mốc nào trước lúc thay. Nếu đây là
      lượt đầu tiên của xe, hãy bác dấu ở dưới để lượt này thành mốc đầu.</p>}
    {meter.canConfirm ? <>
      <label>Số giờ đã chạy từ mốc tốt cuối đến mốc mới nhất <small>(phần lẻ dùng dấu phẩy)</small>
        <input id="hr-elapsed" inputMode="decimal" autoComplete="off" disabled={disabled} value={elapsed}
          aria-invalid={wrong && !readHours(elapsed)} onChange={e => setElapsed(e.target.value)}/></label>
      {wrong && !readHours(elapsed) &&
        <p className="review" role="alert">Nhập số giờ đã chạy, ví dụ 8 hoặc 7,5. Không dùng dấu chấm.</p>}
      <Reason id="hr-meter-reason" disabled={disabled}
        actions={[{id: 'meter', label: 'Xác nhận đồng hồ', primary: true, run: confirm}]}/>
    </> : <p>{!issues.writable ? 'Sổ này chỉ còn xem.'
      : issues.groups.some(group => group.state === 'OPEN') ? 'Chưa xác nhận được: hãy quyết các nhóm trùng thời điểm trước.'
      : 'Chờ mốc ngày kế tiếp để xác nhận.'}</p>}
  </article>;
}

const span = (row: Period, who: Who, confirmedMs: number | null) => <>{vnDay(row.day)}: <b>{
  settledBy(row, confirmedMs) ? SETTLED : row.hours === null ? held(row.reason) : hours(row.hours)}</b>
  <small>Từ {point(row.start, who)} đến {point(row.end, who)}</small></>;

// W04, Q6. A closed period keeps its figure until the manager approves another.
function ProposalCard({proposal, issues, disabled, decide, who}:
  {proposal: Proposal; issues: Issues; disabled: boolean; decide: Decide; who: Who}) {
  const send = (action: 'APPROVE' | 'REJECT', reason: string) => decide(`proposals/${encodeURIComponent(proposal.id)}/decisions`,
    {book: issues.book, expectedRevision: proposal.revision, action, reason},
    action === 'APPROVE' ? 'Đã duyệt điều chỉnh.' : 'Đã bác đề nghị, giữ số đã chốt. Tổng có kỳ này vẫn ẩn.');
  // Whether anything the manager can still settle could make the proposal approvable. If not, only rejecting ends it.
  const waits = !proposal.proposed.some(row => settledBy(row, issues.confirmedMs)) &&
    (!!issues.meter || issues.marks.length > 0 || issues.groups.some(group => group.state === 'OPEN'));
  return <article className="history" data-proposal={proposal.day}>
    <strong>Đề nghị điều chỉnh kỳ đã chốt {vnDay(proposal.day)}</strong>
    <p className="compare">Đang dùng — {span(proposal.old, who, issues.confirmedMs)}</p>
    {proposal.proposed.map(row => <p className="compare" key={row.day + row.start?.atMs}>Đề nghị — {span(row, who, issues.confirmedMs)}</p>)}
    {!proposal.proposed.length && <p className="compare">Đề nghị — không còn chỉ số nào để tính kỳ này</p>}
    {proposal.delta !== null && <p>Chênh lệch: {hours(proposal.delta)}</p>}
    {!proposal.canApprove && issues.writable &&
      <p className="warning">{waits ? 'Chưa duyệt được vì còn việc đối soát liên quan. Có thể bác để giữ số đã chốt.'
        : 'Không duyệt được vì không còn đủ mốc để tính lại kỳ này. Hãy bác đề nghị để giữ số đã chốt.'}</p>}
    {proposal.canReject && <Reason id={'why-' + proposal.id} disabled={disabled} actions={[
      ...(proposal.canApprove ? [{id: 'approve', label: 'Duyệt điều chỉnh', run: (reason: string) => send('APPROVE', reason)}] : []),
      {id: 'reject', label: 'Bác đề nghị', run: reason => send('REJECT', reason)},
    ]}/>}
  </article>;
}

export function ReconcilePart({issues, round, disabled, decide}: Props) {
  const who = namer(issues.names);
  const open = issues.groups.filter(group => group.state === 'OPEN');
  const settled = issues.groups.filter(group => group.state === 'RESOLVED');
  const card = (group: Group) => <GroupCard key={`${round}-${group.id}-${group.revision}`} group={group} issues={issues}
    disabled={disabled} decide={decide} who={who}/>;
  const nothing = !open.length && !issues.meter && !issues.marks.length && !issues.proposals.length;
  return <>
    {nothing && <div className="empty" id="hr-nothing">Không có việc chờ đối soát.</div>}
    {!nothing && <p className="hint">{COMMA}</p>}
    {open.map(card)}
    {issues.meter &&
      <MeterCard key={`${round}-${issues.meter.issue}-${issues.meter.revision}`} issues={issues} disabled={disabled}
        decide={decide} who={who}/>}
    {issues.waitingAnchor && <p className="review" id="hr-waiting">Chờ mốc ngày kế tiếp để xác nhận.</p>}
    {issues.marks.map(reading => <article className="history" key={reading.reading} data-mark={reading.submission}>
      <strong>Dấu thay đồng hồ</strong>
      <p>{described(reading, who)}</p>
      {issues.writable && reading.submission && <Reason key={round} id={'unmark-' + reading.submission} disabled={disabled}
        actions={[{id: 'unmark', label: 'Bác dấu (đánh dấu nhầm)', run: reason => decide(
          `submissions/${reading.submission}/mark`, {book: issues.book, marked: false, reason}, 'Đã bác dấu thay đồng hồ.')}]}/>}
    </article>)}
    {issues.proposals.map(proposal => <ProposalCard key={`${round}-${proposal.id}-${proposal.revision}`} proposal={proposal}
      issues={issues} disabled={disabled} decide={decide} who={who}/>)}
    {settled.length > 0 && <><h3>Nhóm đã quyết</h3>{settled.map(card)}</>}
    {issues.historical.length > 0 && <>
      <h3>Lượt đến muộn chỉ lưu vào lịch sử</h3>
      <p>Lượt trước mốc đã xác nhận không đổi số đã tính.</p>
      <ul id="hr-historical">{issues.historical.map(reading => <li key={reading.reading}>{described(reading, who)}</li>)}</ul>
    </>}
    {issues.history.length > 0 && <>
      <h3>Lịch sử quyết định</h3>
      <div id="hr-history">{issues.history.map(entry => <article className="history" key={entry.seq}>
        <strong>{kinds[entry.kind]?.(entry.data) ?? 'Quyết định'}</strong>
        <p>{who(entry.actor)} · {vnTime(entry.atMs)}{entry.data.reason ? ` · Lý do: ${entry.data.reason}` : ''}</p>
      </article>)}</div>
    </>}
  </>;
}
