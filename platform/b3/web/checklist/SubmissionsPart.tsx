import React, {useState} from 'react';
import {hoursShown, namer, vnTime} from '../text';
import type {Decide, Issues, Stored, Submissions} from './hours';
import {Reason} from './Reason';
import {calculated, useFocus} from './words';

type Props = {view: Submissions; issues: Issues; round: number; disabled: boolean; decide: Decide; more: () => void};

// W04. Every submission with its answers under the form it was written on.
export function SubmissionsPart({view, issues, round, disabled, decide, more}: Props) {
  const [marking, setMarking] = useState('');
  const focus = useFocus();
  const who = namer(view.names);
  function card(item: Stored) {
    const questions = view.forms[item.formVersion] ?? [];
    const open = issues.writable && item.book === issues.book && item.meter !== null &&
      // Before a confirmed meter nothing is marked any more. At that very instant a later arrival still can be.
      !(issues.confirmedMs !== null && item.atMs < issues.confirmedMs);
    const blank = questions.filter(question => item.missing.includes(question.id)).map(question => question.label);
    return <article className="history" key={item.id} data-submission={item.id}>
      <strong>{vnTime(item.atMs)} · {who(item.operator)}</strong>
      <p>Đồng hồ: {item.meter ? hoursShown(item.meter) + ' giờ' : 'không ghi'} · Máy chủ nhận {vnTime(item.receivedMs)}</p>
      {item.marked && <p className="warning" data-marked>Đã đánh dấu: đồng hồ vừa được thay</p>}
      <p>Tính giờ: {calculated(item.calculation, item.calculationReason)}</p>
      {item.book !== issues.book && <p>Thuộc sổ của lần ở trước, chỉ xem.</p>}
      {blank.length > 0 && <p className="warning">Bỏ trống câu bắt buộc: {blank.join('; ')}</p>}
      <details><summary>Câu trả lời (mẫu bản {item.formVersion})</summary>
        <dl>{questions.map(question => <React.Fragment key={question.id}>
          <dt>{question.label}</dt>
          <dd>{item.answers.find(row => row.id === question.id)?.value ?? <em>Để trống</em>}</dd>
        </React.Fragment>)}</dl>
      </details>
      {open && (marking === item.id
        ? <Reason key={round} id={'mark-' + item.id} disabled={disabled} actions={[
          {id: 'mark', primary: true, label: item.marked ? 'Xác nhận bác dấu' : 'Xác nhận đánh dấu', run: reason => decide(
            `submissions/${item.id}/mark`, {book: issues.book, marked: !item.marked, reason},
            item.marked ? 'Đã bác dấu thay đồng hồ.' : 'Đã đánh dấu đồng hồ được thay.')},
          {id: 'cancel', label: 'Thôi', free: true, run: () => { setMarking(''); focus('open-' + item.id); }},
        ]}/>
        : <button id={'open-' + item.id} data-marking disabled={disabled}
          onClick={() => { setMarking(item.id); focus('mark-' + item.id); }}>
          {item.marked ? 'Bác dấu thay đồng hồ' : 'Đánh dấu đồng hồ đã thay'}</button>)}
    </article>;
  }
  return <>
    {!view.items.length && <div className="empty">Không có lượt nào trong khoảng ngày này.</div>}
    {view.items.map(card)}
    {view.next && <button id="hr-more" disabled={disabled} onClick={more}>Xem thêm</button>}
  </>;
}
