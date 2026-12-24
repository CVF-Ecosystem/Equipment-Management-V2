import React, {useEffect, useRef, useState} from 'react';
import {useReveal, type Embedded} from '../embedded';
import {fromInput, hoursShown, readHours, vnInput, vnTime} from '../text';
import {Busy, Refused, call, calculated, useChange, useFocus, type Answer, type Change, type Question} from './words';

type Vehicle = {id: string; code: string; name: string | null};
type Form = {formId: string; formVersion: number; questions: Question[]; serverMs: number; arrivedMs: number;
  limits: {value: number}};
type Sent = {id: string; atMs: number; receivedMs: number; formVersion: number; meter: string | null;
  meterChanged: boolean; missing: string[]; calculation?: string; calculationReason?: string | null};
type Stored = Sent & {answers: Answer[]; marked: boolean};
type Past = {items: Stored[]; forms: Record<number, Question[]>; from: string; through: string; next?: string};
// timed: the person chose the time, so it is not moved to the present again.
type Typed = {at: string; timed: boolean; meter: string; changed: boolean; answers: Record<string, string>};

const nothing: Typed = {at: '', timed: false, meter: '', changed: false, answers: {}};
const filled = (value: string | undefined) => !!value?.trim();
const untouched = (typed: Typed) => !typed.timed && !filled(typed.meter) && !Object.values(typed.answers).some(filled);
const called = (vehicle: Vehicle) => vehicle.name ? `${vehicle.code} · ${vehicle.name}` : vehicle.code;
// Never the server's number for a question: where its words are not known, that is said instead.
const labelsOf = (questions: Question[], ids: string[]) =>
  ids.map(id => questions.find(question => question.id === id)?.label ?? 'một câu của mẫu khác').join('; ');

// W01. The operator's Checklist. It stays on the page while another entry is open, so that what was typed
// is still there, and reads the vehicles again each time its entry is opened.
export function ChecklistPage({app, active, visit}: {app: Embedded; active: boolean; visit: number}) {
  const [list, setList] = useState<Vehicle[] | null>(null);
  const [broken, setBroken] = useState(false);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [typed, setTyped] = useState<Typed>(nothing);
  const [step, setStep] = useState<'fill' | 'review' | 'sent'>('fill');
  // With the questions it was written on: the form may be replaced while the receipt is still on screen.
  const [receipt, setReceipt] = useState<Sent & {questions: Question[]} | null>(null);
  const [past, setPast] = useState<Past | null>(null);
  const [range, setRange] = useState({from: '', through: ''});
  // Questions a newer form no longer has. What was answered to them is still shown and never sent.
  const [gone, setGone] = useState<Question[]>([]);
  const [status, setStatus] = useState('Chọn xe để ghi Checklist.');
  const {pending, sending, send} = useChange(app);
  const focus = useFocus();
  // Which vehicle and which request are current: a late answer for an earlier one is dropped.
  const vehicle = useRef(''), listed = useRef(0), asked = useRef(0), shown = useRef<Form | null>(null);
  const ahead = useRef(0);
  const locked = !!pending;

  function clear() {
    asked.current++; shown.current = null;
    setForm(null); setTyped(nothing); setStep('fill'); setReceipt(null); setPast(null); setGone([]);
    setRange({from: '', through: ''});
  }
  // What the person may no longer see leaves the page.
  function lose(id: string, message: string) {
    vehicle.current = '';
    clear(); setChosen('');
    setList(old => old && old.filter(item => item.id !== id));
    setStatus(message);
  }

  async function load() {
    const mine = ++listed.current;
    try {
      const {assets} = await call<{assets: Vehicle[]}>(app, '/v2/checklist/assets');
      if (mine !== listed.current || !app.token.current) return;
      setList(assets); setBroken(false);
      const open = vehicle.current;
      if (!open) return;
      if (!assets.some(item => item.id === open)) return lose(open, 'Bạn không còn được giao xe đã chọn. Hãy chọn xe khác.');
      await openForm(open);
    } catch {
      if (mine !== listed.current || !app.token.current) return;
      setBroken(true);
      setStatus('Chưa tải được danh sách xe. Kiểm tra kết nối rồi bấm Thử tải lại.');
    }
  }
  // Read again each time the entry is opened; not while a sending still waits for its answer.
  useEffect(() => { if (active && !locked) load(); }, [visit]);

  // Also used to read a newer form: what was typed stays, and the person is asked to look again.
  async function openForm(id: string) {
    const mine = ++asked.current;
    try {
      const next = await call<Form>(app, `/v2/checklist/assets/${encodeURIComponent(id)}/form`);
      if (mine !== asked.current || !app.token.current) return;
      ahead.current = next.serverMs - Date.now();
      const before = shown.current;
      shown.current = next;
      setForm(next);
      // The time offered is the present one of the server, in whole seconds, until something is typed.
      setTyped(old => !old.at || untouched(old) ? {...old, at: vnInput(next.serverMs)} : old);
      // After a receipt nothing waits to be sent, so there is nothing to look at again.
      if (before?.formVersion && before.formVersion !== next.formVersion && step !== 'sent') {
        setStep(old => old === 'review' ? 'fill' : old);
        setGone(old => [...old, ...before.questions]
          .filter(question => !next.questions.some(item => item.id === question.id)));
        setStatus(`Mẫu câu hỏi đã đổi sang bản ${next.formVersion}. Lượt đang nhập chưa được gửi, nội dung vẫn còn. ` +
          'Hãy xem lại mẫu mới rồi gửi.');
      }
    } catch (error) {
      if (mine !== asked.current || !app.token.current) return;
      if (error instanceof Refused && (error.status === 404 || error.status === 403)) {
        return lose(id, 'Bạn không còn quyền với xe này.');
      }
      setStatus('Chưa tải được mẫu câu hỏi. Kiểm tra kết nối rồi bấm Tải lại.');
    }
  }

  function choose(id: string) {
    if (id === chosen) return;
    vehicle.current = id;
    clear(); setChosen(id); setStatus('Điền Checklist rồi bấm Kiểm tra trước khi gửi.');
    openForm(id);
  }

  const answer = (id: string, value: string) => setTyped(old => ({...old, answers: {...old.answers, [id]: value}}));
  const fail = (message: string, field: string) => { setStep('fill'); setStatus(message); focus(field); };

  // The content to send, or nothing when a field has to be fixed first.
  function content() {
    if (!form) return;
    const atMs = fromInput(typed.at);
    if (!Number.isFinite(atMs)) return fail('Nhập đủ ngày và giờ của lượt ghi.', 'cl-at');
    if (atMs > Date.now() + ahead.current) return fail('Thời điểm ghi đang sau giờ máy chủ. Hãy sửa lại thời điểm.', 'cl-at');
    if (atMs < form.arrivedMs) {
      return fail('Thời điểm ghi trước lúc xe đến địa điểm này. Hãy sửa lại thời điểm.', 'cl-at');
    }
    const meter = readHours(typed.meter);
    if (meter === undefined) {
      return fail('Đồng hồ chỉ nhập số, phần lẻ dùng dấu phẩy, tối đa ba số lẻ, ví dụ 125,5. ' +
        'Không dùng dấu chấm. Để trống nếu không ghi được.', 'cl-meter');
    }
    return {formId: form.formId, formVersion: form.formVersion, atMs,
      answers: form.questions.map(({id}) => ({id, value: filled(typed.answers[id]) ? typed.answers[id] : null})),
      ...(meter !== null && {meter, meterChanged: typed.changed})};
  }

  function review(event: React.FormEvent) {
    event.preventDefault();
    if (!content()) return;
    setStep('review'); setStatus('Xem lại rồi bấm gửi.'); focus('cl-summary');
  }

  function submit() {
    const body = content();
    if (!body) return;
    if (!navigator.onLine) return setStatus('Chưa gửi: máy đang mất mạng. Nội dung còn trên trang, hãy gửi khi có mạng.');
    deliver({url: `/v2/checklist/assets/${encodeURIComponent(chosen)}/submissions`, body, key: crypto.randomUUID(),
      done: 'Đã nhận lượt.'});
  }

  async function deliver(change: Change) {
    const id = chosen;
    setStatus('Đang gửi…');
    try {
      const result = await send<Sent>(change);
      if (!app.token.current) return;
      setReceipt({...result, questions: form!.questions}); setStep('sent'); setPast(null); setGone([]);
      setStatus(change.done); focus('cl-receipt');
    } catch (error) {
      if (!app.token.current) return;
      if (error instanceof Refused) {
        if (error.status === 404 || error.code === 'ROLE') {
          return lose(id, 'Bạn không còn quyền với xe này. Hỏi quản lý nếu cần biết lượt vừa gửi đã được nhận chưa.');
        }
        setStep('fill');
        if (['FORM_CHANGED', 'NO_FORM', 'UNKNOWN_FORM', 'UNKNOWN_QUESTION'].includes(error.code)) {
          setStatus(error.message + ' Chưa ghi lượt này.');
          return openForm(id);
        }
        setStatus(error.message + ' Chưa ghi lượt này.');
        if (['NOT_ASSIGNED_THEN', 'BEFORE_ARRIVAL', 'FUTURE'].includes(error.code)) focus('cl-at');
      } else if (error instanceof Busy) {
        setStatus('Máy chủ đang bận, chưa ghi. Bấm Gửi lại đúng lượt.'); focus('cl-resend');
      } else {
        setStatus('Chưa rõ máy chủ đã nhận lượt này. Đừng đóng trang, hãy bấm Gửi lại đúng lượt.'); focus('cl-resend');
      }
    }
  }

  // More of the list on screen: of its own days, not of those typed since.
  async function showPast(after?: string) {
    const id = chosen, days = after && past ? past : range;
    const query = new URLSearchParams({...(days.from && {from: days.from}), ...(days.through && {through: days.through}),
      ...(after && {after})});
    try {
      const view = await call<Past>(app, `/v2/checklist/assets/${encodeURIComponent(id)}/submissions?${query}`);
      if (vehicle.current !== id || !app.token.current) return;
      setPast(old => !after ? view : old?.next !== after ? old : {...view, items: [...old.items, ...view.items], forms: {...old.forms, ...view.forms}});
      setRange({from: view.from, through: view.through});
    } catch (error) {
      if (vehicle.current !== id || !app.token.current) return;
      if (error instanceof Refused && error.status === 404) return lose(id, 'Bạn không còn quyền với xe này.');
      setStatus(error instanceof Refused ? error.message : 'Chưa tải được lượt đã ghi. Kiểm tra kết nối rồi thử lại.');
    }
  }

  // A mistake is put right by sending again at the same time; this puts that time in the form.
  function again(item: Sent & {answers?: Answer[]}) {
    setTyped(old => ({at: vnInput(item.atMs), timed: true, meter: '', changed: false, answers: item.answers
      ? Object.fromEntries(item.answers.map(row => [row.id, row.value ?? ''])) : old.answers}));
    setStep('fill'); setStatus('Đã đặt đúng thời điểm của lượt cũ. Nhập số đúng rồi kiểm tra và gửi.'); focus('cl-meter');
  }

  useReveal(app, chosen, '#cl-detail');
  const current = list?.find(item => item.id === chosen);
  const wanted = search.trim().toLocaleLowerCase('vi');
  const found = list?.filter(item => called(item).toLocaleLowerCase('vi').includes(wanted)) ?? [];
  const missing = form?.questions.filter(question => question.required && !filled(typed.answers[question.id])) ?? [];
  const left = gone.filter(question => filled(typed.answers[question.id]));

  return <main className="checklist">
    <div className="intro">
      <div>
        <div className="eyebrow">VẬN HÀNH</div>
        <h1>Checklist</h1>
        <p>Ghi giờ máy và tình trạng xe được giao. Checklist cần có mạng, không chờ gửi sau như Báo hỏng.</p>
      </div>
      <button id="cl-reload" disabled={locked} onClick={load}>↻ &nbsp; Tải lại</button>
    </div>
    <p id="cl-status" role="status" className="notice">{status}</p>
    {locked && !sending && <div className="retry">
      <div><strong>Lượt đang giữ, chưa có kết quả</strong><p>Gửi lại đúng nội dung này; không bị ghi hai lần.</p></div>
      <button id="cl-resend" className="primary" onClick={() => deliver(pending!)}>Gửi lại đúng lượt</button>
    </div>}
    <div className="workspace">
      <section className="card">
        <h2>Xe được giao</h2>
        {!list && (broken ? <button id="cl-retry-list" onClick={load}>Thử tải lại</button> : <p>Đang tải…</p>)}
        {list && !list.length && <div className="empty">Chưa có xe được giao.</div>}
        {!!list?.length && <>
          <label>Tìm theo mã hoặc tên<input id="cl-search" value={search} onChange={e => setSearch(e.target.value)}/></label>
          {!found.length && <div className="empty">Không tìm thấy xe.
            <button id="cl-unfilter" onClick={() => setSearch('')}>Bỏ lọc</button></div>}
          {found.map(item => <button key={item.id} data-vehicle={item.code} disabled={locked} aria-pressed={item.id === chosen}
            className={'ticket' + (item.id === chosen ? ' selected' : '')} onClick={() => choose(item.id)}>
            <span><strong>{called(item)}</strong>{item.id === chosen && <small>Đang chọn</small>}</span></button>)}
        </>}
      </section>
      {current && <section className="card" id="cl-detail">
        <h2>{current.code} · Ghi Checklist</h2>
        {!form ? <><p>Đang tải mẫu…</p><button id="cl-reform" onClick={() => openForm(chosen)}>Tải lại mẫu</button></>
          : !form.formVersion ? <div className="empty" id="cl-noform">Chưa có mẫu, hãy báo quản lý.</div>
          : step === 'fill' ? <form noValidate onSubmit={review}>
            <p className="meta">Mẫu câu hỏi bản {form.formVersion} · Ghi trong ứng dụng</p>
            <label>Thời điểm ghi <small>(giờ Việt Nam, sửa lùi được)</small>
              <input id="cl-at" type="datetime-local" step="1" value={typed.at}
                onChange={e => setTyped({...typed, at: e.target.value, timed: true})}/></label>
            <label>Đồng hồ · giờ <small>(phần lẻ dùng dấu phẩy; để trống nếu không ghi được)</small>
              <input id="cl-meter" inputMode="decimal" autoComplete="off" value={typed.meter}
                onChange={e => setTyped({...typed, meter: e.target.value, changed: typed.changed && filled(e.target.value)})}/></label>
            <label className="check"><input id="cl-changed" type="checkbox" checked={typed.changed} disabled={!filled(typed.meter)}
              onChange={e => setTyped({...typed, changed: e.target.checked})}/> Đồng hồ vừa được thay
              {!filled(typed.meter) && <small>(cần có chỉ số)</small>}</label>
            {form.questions.map((question, i) => <label key={question.id}>{i + 1}. {question.label}{' '}
              <small>{question.required ? '· Bắt buộc' : '· Không bắt buộc'}</small>
              <textarea id={'cl-q-' + question.id} data-question={question.id} rows={1} maxLength={form.limits.value}
                value={typed.answers[question.id] ?? ''} onChange={e => answer(question.id, e.target.value)}/></label>)}
            {left.length > 0 && <div className="review" id="cl-left">Câu không còn trong mẫu mới, nội dung này sẽ không được gửi:
              <ul>{left.map(question => <li key={question.id}>{question.label}: {typed.answers[question.id]}</li>)}</ul></div>}
            <button id="cl-review" className="primary wide">Kiểm tra trước khi gửi</button>
          </form>
          : step === 'review' ? <div id="cl-summary" tabIndex={-1}>
            <h3>Xem lại trước khi gửi</h3>
            <dl>
              <dt>Xe</dt><dd>{called(current)}</dd>
              <dt>Thời điểm ghi</dt><dd>{vnTime(fromInput(typed.at))} (giờ Việt Nam)</dd>
              <dt>Đồng hồ</dt><dd>{readHours(typed.meter) ? hoursShown(readHours(typed.meter)!) + ' giờ' : 'Không ghi'}
                {typed.changed && ' · Đồng hồ vừa được thay'}
                {filled(typed.meter) && <small id="cl-comma">Sau dấu phẩy là phần lẻ của giờ: 1,250 là hơn một giờ. Một nghìn
                  hai trăm năm mươi giờ thì ghi 1250.</small>}</dd>
              {form.questions.map(question => <React.Fragment key={question.id}>
                <dt>{question.label}</dt>
                <dd>{filled(typed.answers[question.id]) ? typed.answers[question.id] : <em>Để trống</em>}</dd>
              </React.Fragment>)}
            </dl>
            {missing.length > 0 && <div className="review" id="cl-missing">
              <strong>Còn {missing.length} câu bắt buộc để trống</strong>
              <ul>{missing.map(question => <li key={question.id}>
                <button className="link" disabled={locked} data-missing={question.id}
                  onClick={() => { setStep('fill'); focus('cl-q-' + question.id); }}>{question.label}</button></li>)}</ul>
            </div>}
            <div className="actions">
              <button id="cl-back" disabled={locked} onClick={() => { setStep('fill'); focus('cl-at'); }}>Sửa câu trả lời</button>
              <button id="cl-send" className="primary" disabled={locked} onClick={submit}>
                {missing.length ? 'Gửi kèm cảnh báo' : 'Gửi Checklist'}</button>
            </div>
          </div>
          : receipt && <>
            <div className="due" id="cl-receipt" tabIndex={-1}>
              <strong>Đã nhận lượt của xe {current.code}</strong>
              <p>Thời điểm ghi: {vnTime(receipt.atMs)} · Máy chủ nhận: {vnTime(receipt.receivedMs)} (giờ Việt Nam)</p>
              <p>Đồng hồ: {receipt.meter ? hoursShown(receipt.meter) + ' giờ' : 'không ghi'}
                {receipt.meterChanged && ' · đã báo đồng hồ vừa được thay'} · Mẫu bản {receipt.formVersion}</p>
              <p id="cl-calculated">Tính giờ: {calculated(receipt.calculation, receipt.calculationReason)}</p>
              {receipt.missing.length > 0 &&
                <p className="warning">Câu bắt buộc bỏ trống: {labelsOf(receipt.questions, receipt.missing)}</p>}
            </div>
            <div className="actions">
              <button id="cl-again" onClick={() => again(receipt)}>Nhập lại cho đúng thời điểm này</button>
              <button id="cl-another" className="primary" onClick={() => {
                shown.current = null; setTyped(nothing); setReceipt(null); setStep('fill');
                setStatus('Điền Checklist rồi bấm Kiểm tra trước khi gửi.'); openForm(chosen); focus('cl-at');
              }}>Ghi lượt khác</button>
            </div>
          </>}
        <p className="hint">Ghi nhầm? Lượt đã gửi không sửa được. Hãy gửi một lượt mới, đặt đúng thời điểm của lượt cũ. Hai số
          khác nhau cùng thời điểm thì quản lý chọn số đúng.</p>
        <div className="operation">
          <h3>Lượt của tôi trên xe này</h3>
          <div className="pair">
            <label>Từ ngày<input id="cl-from" type="date" value={range.from} onChange={e => setRange({...range, from: e.target.value})}/></label>
            <label>Đến ngày<input id="cl-through" type="date" value={range.through}
              onChange={e => setRange({...range, through: e.target.value})}/></label>
          </div>
          <button id="cl-history" onClick={() => showPast()}>Xem lượt đã ghi</button>
          {past && !past.items.length && <div className="empty">Không có lượt nào trong khoảng ngày này.</div>}
          {past?.items.map(item => <article className="history" key={item.id} data-submission={item.id}>
            <strong>{vnTime(item.atMs)}</strong>
            <p>Đồng hồ: {item.meter ? hoursShown(item.meter) + ' giờ' : 'không ghi'}
              {item.marked && ' · đồng hồ được báo thay'}</p>
            <p>Tính giờ: {calculated(item.calculation, item.calculationReason)}</p>
            {item.missing.length > 0 &&
              <p className="warning">Câu bắt buộc bỏ trống: {labelsOf(past.forms[item.formVersion] ?? [], item.missing)}</p>}
            <details><summary>Câu trả lời (mẫu bản {item.formVersion})</summary>
              <dl>{(past.forms[item.formVersion] ?? []).map(question => <React.Fragment key={question.id}>
                <dt>{question.label}</dt>
                <dd>{item.answers.find(row => row.id === question.id)?.value ?? <em>Để trống</em>}</dd>
              </React.Fragment>)}</dl>
            </details>
            <button disabled={locked} data-again onClick={() => again(item)}>Nhập lại cho đúng thời điểm này</button>
          </article>)}
          {past?.next && <button id="cl-more" onClick={() => showPast(past.next)}>Xem thêm</button>}
        </div>
      </section>}
    </div>
  </main>;
}
