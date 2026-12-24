import React, {useRef, useState} from 'react';
import {loginWait} from '../loginWait';
import {said, useEmbedded, type Embedded} from '../embedded';
import {namer, toMs, vnTime, type Names} from '../text';

type State = 'UPCOMING' | 'ACTIVE' | 'ENDED' | 'REVOKED';
type Grant = {id: string; member: string; equipment: string; code: string; startMs: number; endMs: number; reason: string;
  revokedMs: number | null; state: State};
type Data = {items: Grant[]; nowMs: number; operators: string[]; vehicles: {id: string; code: string; name?: string | null}[];
  names?: Names};
const states: Record<State, string> = {UPCOMING: 'Sắp tới', ACTIVE: 'Đang hiệu lực', ENDED: 'Đã hết', REVOKED: 'Đã thu hồi'};
const messages: Record<string, string> = {
  SESSION: 'Phiên đã hết. Vui lòng đăng nhập lại.', ROLE: 'Tài khoản không có quyền giao xe.',
  NOT_FOUND: 'Người hoặc xe đã chọn không còn dùng được.', INVALID: 'Thông tin chưa hợp lệ. Kiểm tra giờ và lý do.',
};
// The server said no. Anything else that goes wrong leaves it unknown whether the change was made.
class Refused extends Error {}

export function GrantPage({app}: {app: Embedded}) {
  const [data, setData] = useState<Data | null>(null);
  const [status, setStatus] = useState('Đang tải…');
  const [busy, setBusy] = useState(false), [sending, setSending] = useState(false);
  // A grant sent without an answer: nothing is sent again before the list has been read again.
  const [unsure, setUnsure] = useState(false);
  const [member, setMember] = useState(''), [equipment, setEquipment] = useState('');
  const [start, setStart] = useState(''), [end, setEnd] = useState(''), [reason, setReason] = useState('');
  const ahead = useRef(0);

  async function call<T>(url: string, body?: object): Promise<T> {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
      headers: {Authorization: 'Bearer ' + app.token.current, ...(body && {'Content-Type': 'application/json'})},
    });
    if (response.status === 401) { app.end(); throw new Refused(messages.SESSION); }
    if (response.status >= 500) throw new TypeError();
    const value = await response.json();
    if (response.status === 429) throw new Refused(loginWait(response, value.code));
    if (!response.ok) throw new Refused(messages[value.code] || 'Không thể thực hiện. Hãy tải lại và kiểm tra.');
    return value as T;
  }

  // Also drops a choice that is no longer offered.
  async function load() {
    const view = await call<Data>('/v2/grants');
    ahead.current = view.nowMs - Date.now();
    setData(view); setUnsure(false);
    setMember(old => view.operators.includes(old) ? old : '');
    setEquipment(old => view.vehicles.some(x => x.id === old) ? old : '');
    return view;
  }

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await work(); }
    catch (error) { setStatus(said(error)); }
    finally { setBusy(false); }
  }

  const startMs = toMs(start), endMs = toMs(end);
  // The same grant again, usually after a lost answer. Two of them would need taking back twice.
  const given = data?.items.some(x => (x.state === 'UPCOMING' || x.state === 'ACTIVE') && x.member === member
    && x.equipment === equipment && x.startMs === startMs && x.endMs === endMs && x.reason === reason.trim());
  const problem = () => !start || !end ? '' : endMs <= startMs ? 'Giờ kết thúc phải sau giờ bắt đầu.'
    : endMs <= Date.now() + ahead.current ? 'Giờ kết thúc đã qua. Hãy chọn giờ kết thúc sau lúc này.'
    : given ? 'Lượt giao này đã có trong danh sách. Không cần giao lại.' : '';
  const wrong = problem();

  function give(event: React.FormEvent) {
    event.preventDefault();
    if (problem()) return setStatus(problem());
    run(async () => {
      setSending(true);
      try {
        await call('/v2/grants', {member, equipment, startMs, endMs, reason: reason.trim()});
      } catch (error) {
        if (!app.token.current) return;
        if (error instanceof Refused) {
          const view = await load().catch(() => null);
          const dropped = view && (!view.operators.includes(member) ? ' Người nhận đã chọn không còn trong danh sách.'
            : !view.vehicles.some(x => x.id === equipment) ? ' Xe đã chọn không còn trong danh sách.' : '');
          setStatus(error.message + ' Chưa giao xe.' + (dropped ? dropped + ' Hãy chọn lại.' : ''));
          return;
        }
        setUnsure(true);
        setStatus('Chưa rõ đã giao xe hay chưa. Đang tải lại danh sách để kiểm tra…');
        try {
          await load();
          setStatus('Chưa nhận được trả lời khi giao xe. Danh sách đã được tải lại: xem đã có lượt giao này chưa rồi hãy gửi lại.');
        } catch {
          setStatus('Chưa rõ đã giao xe hay chưa và chưa tải lại được danh sách. Kiểm tra kết nối rồi bấm Tải lại trước khi giao.');
        }
        return;
      } finally { setSending(false); }
      setMember(''); setEquipment(''); setStart(''); setEnd(''); setReason('');
      try { await load(); setStatus('Đã giao xe tạm.'); }
      catch { setStatus('Đã giao xe tạm. Chưa tải được danh sách, hãy bấm Tải lại.'); }
    });
  }

  function revoke(grant: Grant) {
    run(async () => {
      try { await call(`/v2/grants/${encodeURIComponent(grant.id)}/revoke`, {}); }
      catch (error) {
        if (!app.token.current) return;
        await load().catch(() => {});
        setStatus(error instanceof Refused ? error.message
          : 'Chưa rõ đã thu hồi hay chưa. Xem lại danh sách; nếu lượt giao vẫn còn hiệu lực, bấm Thu hồi lần nữa.');
        return;
      }
      try { await load(); setStatus('Đã thu hồi.'); }
      catch { setStatus('Đã thu hồi. Chưa tải được danh sách, hãy bấm Tải lại.'); }
    });
  }

  useEmbedded(app, () => run(async () => { await load(); setStatus('Chọn người nhận, xe và thời gian.'); }), sending);
  const who = namer(data?.names);

  return <main>
    <div className="intro">
      <div>
        <div className="eyebrow">QUẢN LÝ XE</div>
        <h1>Giao xe tạm</h1>
        <p>Cho người vận hành khác dùng một xe trong một khoảng thời gian. Người phụ trách chính của xe không đổi.</p>
      </div>
      <button id="reload" disabled={busy} onClick={() => run(async () => { await load(); setStatus('Đã tải lại.'); })}>
        ↻ &nbsp; Tải lại</button>
    </div>
    <p id="status" role="status" className="notice">{status}</p>
    {data && <div className="workspace">
      <section className="card">
        <h2>Giao một xe</h2>
        <form onSubmit={give}>
          <label>Người nhận
            <select id="grant-member" disabled={busy} value={member} onChange={e => setMember(e.target.value)}>
              <option value="">Chọn người nhận</option>
              {data.operators.map(x => <option key={x} value={x}>{who(x)}</option>)}
            </select></label>
          {!data.operators.length && <p className="review">Chưa có người vận hành nào có tài khoản đang dùng được.
            Nhờ quản trị tài khoản cấp hoặc mở khóa tài khoản rồi tải lại.</p>}
          <label>Xe
            <select id="grant-equipment" disabled={busy} value={equipment} onChange={e => setEquipment(e.target.value)}>
              <option value="">Chọn xe</option>
              {data.vehicles.map(x => <option key={x.id} value={x.id}>{x.name ? `${x.code} · ${x.name}` : x.code}</option>)}
            </select></label>
          {!data.vehicles.length && <p className="review">Chưa có xe đang hoạt động ở địa điểm này. Thêm xe ở mục Danh mục.</p>}
          <label>Bắt đầu <small>(giờ Việt Nam)</small>
            <input id="grant-start" type="datetime-local" disabled={busy} value={start} onChange={e => setStart(e.target.value)}/></label>
          <label>Kết thúc <small>(giờ Việt Nam)</small>
            <input id="grant-end" type="datetime-local" disabled={busy} value={end} onChange={e => setEnd(e.target.value)}/></label>
          <label>Lý do
            <textarea id="grant-reason" maxLength={500} disabled={busy} value={reason} onChange={e => setReason(e.target.value)}/></label>
          {wrong && <p id="grant-problem" className="review" role="alert">{wrong}</p>}
          <button id="grant" className="primary wide"
            disabled={busy || unsure || !member || !equipment || !start || !end || !reason.trim() || !!wrong}>Giao xe</button>
        </form>
      </section>
      <section className="card">
        <h2>Các lượt giao <span className="count">{data.items.length}</span></h2>
        <p>Trạng thái tính theo giờ máy chủ lúc {vnTime(data.nowMs)} (giờ Việt Nam).</p>
        {!data.items.length && <div className="empty">Chưa có lượt giao tạm nào.</div>}
        <div id="grants">
          {[...data.items].reverse().map(x => <article className="grant" key={x.id} data-grant={x.id} data-state={x.state}>
            <div className="grant-head"><strong>{x.code} · {who(x.member)}</strong>
              <span className={'grant-state ' + x.state.toLowerCase()}>{states[x.state]}</span></div>
            <p>Từ {vnTime(x.startMs)} đến {vnTime(x.endMs)}</p>
            <p>Lý do: {x.reason}</p>
            {x.state === 'REVOKED' && <p>Thu hồi lúc {vnTime(x.revokedMs!)}</p>}
            {(x.state === 'UPCOMING' || x.state === 'ACTIVE') && <button data-revoke disabled={busy}
              aria-label={`Thu hồi xe ${x.code} đã giao cho ${who(x.member)}`} onClick={() => revoke(x)}>Thu hồi</button>}
          </article>)}
        </div>
      </section>
    </div>}
  </main>;
}
