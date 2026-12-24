import React, {useState} from 'react';
import {namer, vnTime} from '../text';
import type {FormView} from './hours';
import {useFocus} from './words';

// The questions being written: based on one published version, and not yet published themselves.
export type Draft = {version: number; next: number; reason: string;
  rows: {key: number; id: string | null; label: string; required: boolean}[]};
export const draftOf = (view: FormView): Draft => {
  const rows = (view.example ?? view.questions).map((question, key) =>
    // The example is offered for a first publication; its numbers mean nothing yet.
    ({key, id: view.example ? null : question.id, label: question.label, required: question.required}));
  return {version: view.formVersion, next: rows.length, reason: '', rows};
};

type Props = {view: FormView; draft: Draft; change: (draft: Draft) => void; lost: string[]; disabled: boolean;
  publish: (body: object, labels: string[]) => void};

export const listed = (questions: {label: string; required: boolean}[]) => questions.map(question =>
  question.label + (question.required ? ' (bắt buộc)' : ''));

// W02, Q1. A published version never changes; a change is a new version of the whole list.
export function FormPart({view, draft, change, lost, disabled, publish}: Props) {
  const [problem, setProblem] = useState('');
  const focus = useFocus();
  const who = namer(view.names);
  const {rows} = draft;
  const edit = (key: number, part: object) => change({...draft, rows: rows.map(row => row.key === key ? {...row, ...part} : row)});
  function move(from: number, to: number) {
    const next = [...rows];
    next.splice(to, 0, ...next.splice(from, 1));
    change({...draft, rows: next});
    focus('q-' + rows[from].key);
  }
  function add() {
    change({...draft, next: draft.next + 1, rows: [...rows, {key: draft.next, id: null, label: '', required: false}]});
    focus('q-' + draft.next);
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const empty = rows.find(row => !row.label.trim());
    const wrong = !rows.length ? ['Mẫu cần ít nhất một câu hỏi.', 'hr-add']
      : empty ? ['Câu hỏi chưa có nội dung. Nhập nội dung hoặc bỏ câu đó.', 'q-' + empty.key]
      : !draft.reason.trim() ? ['Cần ghi lý do công bố.', 'hr-form-reason'] : null;
    setProblem(wrong?.[0] ?? '');
    if (wrong) return focus(wrong[1]);
    publish({expectedVersion: draft.version, reason: draft.reason.trim(),
      questions: rows.map(row => ({id: row.id, label: row.label.trim(), required: row.required}))}, listed(rows));
  }
  return <>
    <p id="hr-version">{view.formVersion ? `Đang dùng bản ${view.formVersion}, chung cho mọi xe của địa điểm. ` +
      'Bản mới có hiệu lực ngay khi công bố; lượt đã ghi giữ bản cũ.'
      : 'Chưa công bố mẫu nào. Dưới đây là mẫu ví dụ để sửa, chỉ được dùng sau khi bạn bấm Công bố.'}</p>
    {lost.length > 0 && <div className="review" id="hr-lost">Đã có bản mới do người khác công bố. Danh sách bạn soạn chưa được
      công bố, hãy đối chiếu rồi soạn lại trên bản mới:<ol>{lost.map((line, i) => <li key={i}>{line}</li>)}</ol></div>}
    <form noValidate onSubmit={submit}>
      <ol className="questions">{rows.map((row, i) => <li key={row.key} data-row={i}>
        <label>Câu {i + 1}<textarea id={'q-' + row.key} data-label rows={1} maxLength={view.limits.label} disabled={disabled}
          value={row.label} onChange={e => edit(row.key, {label: e.target.value})}/></label>
        <label className="check"><input type="checkbox" checked={row.required} disabled={disabled}
          onChange={e => edit(row.key, {required: e.target.checked})}/> Bắt buộc trả lời</label>
        <div className="actions">
          <button type="button" data-up disabled={disabled || !i} aria-label={`Đưa câu ${i + 1} lên`}
            onClick={() => move(i, i - 1)}>↑ Lên</button>
          <button type="button" data-down disabled={disabled || i === rows.length - 1} aria-label={`Đưa câu ${i + 1} xuống`}
            onClick={() => move(i, i + 1)}>↓ Xuống</button>
          <button type="button" data-remove disabled={disabled} aria-label={`Bỏ câu ${i + 1}`}
            onClick={() => { change({...draft, rows: rows.filter(item => item.key !== row.key)}); focus('hr-add'); }}>Bỏ câu</button>
        </div>
      </li>)}</ol>
      <button type="button" id="hr-add" disabled={disabled || rows.length >= view.limits.questions} onClick={add}>＋ Thêm câu hỏi</button>
      <label>Lý do công bố (bắt buộc)<textarea id="hr-form-reason" rows={2} maxLength={500} disabled={disabled}
        value={draft.reason} onChange={e => change({...draft, reason: e.target.value})}/></label>
      {problem && <p className="review" role="alert">{problem}</p>}
      <button id="hr-publish" className="primary wide" disabled={disabled}>Công bố bản mới</button>
    </form>
    {view.versions.length > 0 && <div className="operation">
      <h3>Các bản đã công bố</h3>
      {view.versions.map(version => <details key={version.version} data-version={version.version}>
        <summary>Bản {version.version} · {vnTime(version.effectiveMs)}</summary>
        <p>{who(version.publisher)} · Lý do: {version.reason}</p>
        <ol>{listed(version.questions).map((line, i) => <li key={i}>{line}</li>)}</ol>
      </details>)}
    </div>}
  </>;
}
