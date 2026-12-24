import React, {useRef, useState} from 'react';
import {useEmbedded, useReveal, useShow, type Embedded} from '../embedded';
import {hoursShown, vnDay, vnTime} from '../text';
import {FormPart, draftOf, listed, type Draft} from './FormPart';
import type {Car, FormView, Issues, Periods, Submissions} from './hours';
import {PeriodsPart} from './PeriodsPart';
import {ReconcilePart} from './ReconcilePart';
import {SubmissionsPart} from './SubmissionsPart';
import {Busy, Refused, call, useChange, type Change} from './words';

const parts = [['submissions', 'Lượt đã ghi'], ['review', 'Cần đối soát'], ['periods', 'Kỳ giờ máy'], ['form', 'Mẫu câu hỏi']] as const;
type Part = typeof parts[number][0];
type Range = {from: string; through: string};
type Detail = {id: string; issues: Issues; periods?: Periods; submissions?: Submissions};

const UNLOADED = 'Chưa tải được dữ liệu. Kiểm tra kết nối rồi bấm Tải lại.';
const reason = (error: unknown) => error instanceof Refused ? error.message : UNLOADED;

// What waits for the manager on a vehicle, in words.
function state(car: Car) {
  if (!car.writable) return 'Chỉ xem: ' + (car.lifecycle === 'RETIRED' ? 'xe đã thanh lý' : 'xe đã chuyển đi');
  if (!car.review) return 'Không có việc chờ';
  return 'Cần đối soát: ' + [car.conflicts && `${car.conflicts} nhóm trùng giờ`, car.meter && 'đồng hồ chờ xác nhận',
    car.marks && `${car.marks} dấu thay đồng hồ`, car.proposals && `${car.proposals} đề nghị điều chỉnh`].filter(Boolean).join(', ');
}

// W04, W05, W02 and W06 for the manager. start: the vehicle a figure of the overview led to.
export function HoursPage({app, start}: {app: Embedded; start?: string}) {
  const [cars, setCars] = useState<Car[] | null>(null);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState('');
  const [part, setPart] = useState<Part>(start ? 'review' : 'submissions');
  // '' is the book of the present stay.
  const [book, setBook] = useState('');
  const [range, setRange] = useState<Range>({from: '', through: ''});
  const [detail, setDetail] = useState<Detail | null>(null);
  const [form, setForm] = useState<FormView | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [lost, setLost] = useState<string[]>([]);
  // Raised after a decision and after a refusal: what had been chosen for the old data is dropped.
  const [round, setRound] = useState(0);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('Đang tải…');
  const [arrived, setArrived] = useState('');
  const {pending, sending, send} = useChange(app);
  // Only the answer to the newest request is shown.
  const asked = useRef(0), askedForm = useRef(0);
  const locked = !!pending;
  // The questions as last on screen, for an answer that arrives later.
  const writing = useRef<{form: FormView | null; draft: Draft | null}>({form, draft});
  writing.current = {form, draft};

  async function loadCars() {
    const view = await call<{assets: Car[]}>(app, '/v2/checklist/assets');
    setCars(view.assets);
    return view.assets;
  }

  async function loadDetail(id: string, at: Part, inBook: string, days: Range, after?: string) {
    const mine = ++asked.current;
    if (!id || at === 'form') return;
    setLoading(true);
    try {
      const base = '/v2/checklist/assets/' + encodeURIComponent(id);
      const issues = await call<Issues>(app, `${base}/issues${inBook ? '?book=' + inBook : ''}`);
      const query = new URLSearchParams({...(days.from && {from: days.from}), ...(days.through && {through: days.through}),
        ...(issues.book && {book: issues.book}), ...(after && {after})});
      const periods = at === 'periods' ? await call<Periods>(app, `${base}/periods?${query}`) : undefined;
      const submissions = at === 'submissions' ? await call<Submissions>(app, `${base}/submissions?${query}`) : undefined;
      if (mine !== asked.current || !app.token.current) return;
      setDetail(old => {
        const before = old?.submissions;
        return {id, issues, periods, submissions: submissions && after && before ? {...submissions,
          items: [...before.items, ...submissions.items], forms: {...before.forms, ...submissions.forms},
          names: {...before.names, ...submissions.names}} : submissions};
      });
      const used = periods ?? submissions;
      if (used) setRange({from: used.from, through: used.through});
    } finally {
      if (mine === asked.current) setLoading(false);
    }
  }

  async function loadForm() {
    const mine = ++askedForm.current;
    const view = await call<FormView>(app, '/v2/checklist/form');
    if (mine !== askedForm.current || !app.token.current) return;
    setForm(view);
    // What is being written stays while the published version is the one it was based on. Written on an older
    // one it cannot be published any more, and is shown beside the new one instead of vanishing.
    const {form: before, draft: old} = writing.current;
    if (old && old.version === view.formVersion) return;
    if (old && before && String(listed(old.rows)) !== String(listed(draftOf(before).rows))) setLost(listed(old.rows));
    setDraft(draftOf(view));
  }

  // Shows a part for a vehicle, reading it from the server.
  async function show(id: string, at: Part, inBook = book, days = range, after?: string) {
    try {
      if (at === 'form') await loadForm(); else await loadDetail(id, at, inBook, days, after);
      return true;
    } catch (error) {
      if (app.token.current) setStatus(reason(error));
      return false;
    }
  }

  const reload = async () => {
    try { await loadCars(); } catch (error) { setStatus(reason(error)); return false; }
    return show(chosen, part);
  };

  function choose(id: string) {
    setChosen(id); setBook(''); setDetail(null); setRound(n => n + 1);
    setStatus(part === 'form' ? '' : 'Đang xem xe đã chọn.');
    // What the list says of the vehicle must not lag behind what its details show.
    loadCars().catch(() => {});
    show(id, part, '');
  }
  function turn(at: Part) {
    setPart(at); setDetail(null);
    setStatus(at === 'form' ? 'Mẫu câu hỏi chung của địa điểm.' : chosen ? 'Đang xem xe đã chọn.' : 'Chọn một xe.');
    show(chosen, at);
  }

  // A change and what follows its answer. Refused because the data moved: read again, decide again.
  async function apply(change: Change, labels?: string[]) {
    setStatus('Đang gửi…');
    try {
      await send(change);
      if (!app.token.current) return;
      setRound(n => n + 1);
      if (labels) { setDraft(null); setLost([]); }
      setStatus(await reload() ? change.done : change.done + ' Chưa tải lại được, hãy bấm Tải lại.');
    } catch (error) {
      if (!app.token.current) return;
      if (error instanceof Refused) {
        if (error.status === 409 || error.status === 404) {
          setRound(n => n + 1);
          if (labels) setLost(labels);
          if (!await reload()) return setStatus('Chưa ghi, vì dữ liệu đã đổi, và chưa tải lại được. Hãy bấm Tải lại.');
        }
        setStatus(error.message + ' Chưa ghi.');
      } else if (error instanceof Busy) {
        setStatus('Máy chủ đang bận, chưa ghi. Bấm Gửi lại.');
      } else {
        setStatus('Chưa rõ máy chủ đã ghi chưa. Bấm Gửi lại để gửi đúng nội dung này.');
      }
    }
  }
  const decide = (path: string, body: object, done: string) => apply({url:
    `/v2/checklist/assets/${encodeURIComponent(chosen)}/${path}`, body, key: crypto.randomUUID(), done});
  const publish = (body: object, labels: string[]) => apply({url: `/v2/checklist/forms/${encodeURIComponent(form!.formId)}/versions`,
    body, key: crypto.randomUUID(), done: `Đã công bố bản ${form!.formVersion + 1}.`}, labels);

  useEmbedded(app, async () => {
    try {
      const list = await loadCars();
      if (!start) return setStatus('Chọn một xe.');
      const car = list.find(item => item.id === start);
      if (!car) return setStatus('Xe này không còn trong danh sách. Hãy xem lại Tổng quan.');
      setChosen(start); setArrived('#hr-detail');
      setStatus(car.review ? 'Đang xem việc cần đối soát của xe đã chọn.' : 'Xe này không còn việc chờ đối soát.');
      await show(start, 'review', '');
    } catch (error) { setStatus(reason(error)); }
  });
  useReveal(app, chosen, '#hr-detail');
  useShow(arrived);

  const called = (car: Car) => car.name ? `${car.code} · ${car.name}` : car.code;
  const wanted = search.trim().toLocaleLowerCase('vi');
  const found = cars?.filter(car => called(car).toLocaleLowerCase('vi').includes(wanted)) ?? [];
  const car = cars?.find(item => item.id === chosen);
  const view = detail?.id === chosen ? detail : null;
  const disabled = locked || loading;
  const earlier = view && (view.issues.books.length > 1 || (!view.issues.book && view.issues.books.length > 0));
  // Once a vehicle left, the book shown first is that of its last stay here.
  const gone = !!car && car.lifecycle !== 'ACTIVE';

  return <main className="checklist">
    <div className="intro">
      <div>
        <div className="eyebrow">QUẢN LÝ</div>
        <h1>Giờ máy</h1>
        <p>Đối soát lượt Checklist, chốt kỳ giờ máy và soạn mẫu câu hỏi của địa điểm.</p>
      </div>
      <button id="reload" disabled={locked} onClick={async () => {
        setRound(n => n + 1);
        if (await reload()) setStatus('Đã tải lại.');
      }}>↻ &nbsp; Tải lại</button>
    </div>
    <p id="status" role="status" className="notice">{status}</p>
    {locked && !sending && <div className="retry">
      <div><strong>Đang giữ thao tác chưa có kết quả</strong><p>Gửi lại đúng nội dung này; không bị ghi hai lần.</p></div>
      <button id="hr-resend" className="primary" onClick={() => apply(pending!,
        'questions' in pending!.body ? (pending!.body as {questions: {label: string}[]}).questions.map(q => q.label) : undefined)}>
        Gửi lại</button>
    </div>}
    <div className="parts" role="group" aria-label="Phần của Giờ máy">
      {parts.map(([id, label]) => <button key={id} data-part={id} aria-pressed={part === id} disabled={locked}
        onClick={() => turn(id)}>{label}</button>)}
    </div>
    {part === 'form' ? <section className="card" id="hr-form">
      <h2>Mẫu câu hỏi</h2>
      {form && draft ? <FormPart view={form} draft={draft} change={setDraft} lost={lost} disabled={locked} publish={publish}/>
        : <p>Đang tải…</p>}
    </section> : <div className="workspace">
      <section className="card">
        <h2>Xe</h2>
        {cars && <label>Tìm theo mã hoặc tên<input id="hr-search" value={search} onChange={e => setSearch(e.target.value)}/></label>}
        {cars && !cars.length && <div className="empty">Chưa có xe.</div>}
        {!!cars?.length && !found.length && <div className="empty">Không tìm thấy xe.
          <button onClick={() => setSearch('')}>Bỏ lọc</button></div>}
        {found.map(item => <button key={item.id} data-car={item.code} disabled={locked} aria-pressed={item.id === chosen}
          className={'ticket' + (item.id === chosen ? ' selected' : '')} onClick={() => choose(item.id)}>
          <span><strong>{called(item)}</strong>
            <small className={item.review ? 'needs' : undefined}>{state(item)}</small>
            {item.latest && <small>Chỉ số mới nhất {hoursShown(item.latest.value)} · {vnDay(item.latest.day)}</small>}</span>
        </button>)}
      </section>
      {car && <section className="card detail" id="hr-detail">
        <h2>{called(car)}</h2>
        <p>{state(car)}</p>
        {view && earlier && <label>Sổ giờ máy<select id="hr-book" disabled={locked} value={book} onChange={e => {
          setBook(e.target.value); setRound(n => n + 1); show(chosen, part, e.target.value);
        }}>
          <option value="">{gone ? 'Sổ của lần ở gần nhất' : 'Sổ của lần ở hiện tại'}</option>
          {view.issues.books.filter((item, i) => !item.current && !(gone && !i)).map(item => <option key={item.id} value={item.id}>
            {item.stayMs ? 'Sổ từ lúc đến ' + vnTime(item.stayMs) : 'Sổ của lần ở đầu tiên'}</option>)}
        </select></label>}
        {view && !view.issues.writable && view.issues.book &&
          <p className="warning" id="hr-readonly">Sổ này chỉ còn xem, không chốt hay quyết định được.</p>}
        {part !== 'review' && <div className="pair">
          <label>Từ ngày<input id="hr-from" type="date" value={range.from} onChange={e => setRange({...range, from: e.target.value})}/></label>
          <label>Đến ngày<input id="hr-through" type="date" value={range.through}
            onChange={e => setRange({...range, through: e.target.value})}/></label>
          <button id="hr-range" disabled={disabled} onClick={() => show(chosen, part)}>Xem khoảng ngày này</button>
        </div>}
        {!view ? <p>Đang tải…</p>
          : part === 'review' ? <ReconcilePart issues={view.issues} round={round} disabled={disabled} decide={decide}/>
          : part === 'periods' ? view.periods && <PeriodsPart key={`${chosen}-${round}`} view={view.periods}
            issues={view.issues} code={car.code} disabled={disabled} decide={decide}/>
          : view.submissions && <SubmissionsPart key={`${chosen}-${round}`} view={view.submissions} issues={view.issues}
            round={round} disabled={disabled} decide={decide} more={() => show(chosen, part, book,
              {from: view.submissions!.from, through: view.submissions!.through}, view.submissions!.next)}/>}
      </section>}
    </div>}
  </main>;
}
