import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

type Equipment = { id: string; code: string; lifecycle: string };
type Repair = { id: string; version: number; state: 'REPORTED' | 'ASSIGNED' | 'CLOSED' };
type Session = { site: string; member: string; role: string };
type Summary = { open: number; closed: number };
const roleNames: Record<string, string> = { 'A-O': 'Đơn vị A · Người vận hành', 'A-M': 'Đơn vị A · Quản lý', 'A-T': 'Đơn vị A · Kỹ thuật viên', 'B-O': 'Đơn vị B · Người vận hành', 'B-M': 'Đơn vị B · Quản lý', 'B-T': 'Đơn vị B · Kỹ thuật viên' };
const stateNames: Record<string, string> = { REPORTED: 'Mới báo hỏng', ASSIGNED: 'Đã phân công', CLOSED: 'Đã hoàn thành' };
const key = () => `web-${crypto.randomUUID()}`;

function App() {
  const [role, setRole] = useState('A-O');
  const roleRef = useRef(role); roleRef.current = role;
  const [session, setSession] = useState<Session | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [selectedEquipment, setSelectedEquipment] = useState('');
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [selectedRepair, setSelectedRepair] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [note, setNote] = useState('');
  const [work, setWork] = useState('');
  const [photo, setPhoto] = useState('');
  const [status, setStatus] = useState('Đang kết nối…');
  const [busy, setBusy] = useState(false);
  const retry = useRef<Record<string, { payload: string; key: string }>>({});
  const request = useCallback(async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
    const headers = new Headers(options.headers);
    headers.set('Authorization', `Bearer ${role}`);
    const response = await fetch(`/v1${path}`, { ...options, headers });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`${result.message || 'Không thể hoàn tất yêu cầu'}${result.code ? ` (${result.code})` : ''}`);
    return result as T;
  }, [role]);
  const retryKey = (action: string, payload: string) => {
    const previous = retry.current[action];
    if (!previous || previous.payload !== payload) retry.current[action] = { payload, key: key() };
    return retry.current[action].key;
  };
  const mutate = async <T,>(action: string, path: string, payload: unknown): Promise<T> => {
    const body = JSON.stringify(payload);
    const scope = `${action}:${path}`;
    const result = await request<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': retryKey(scope, body) }, body });
    delete retry.current[scope];
    return result;
  };
  const refresh = useCallback(async (equipmentId?: string) => {
    const [who, list, totals] = await Promise.all([
      request<Session>('/session'), request<{ items: Equipment[] }>('/equipment'), role.endsWith('-M') ? request<Summary>('/reports/summary') : Promise.resolve(null)
    ]);
    const chosen = equipmentId && list.items.some(item => item.id === equipmentId) ? equipmentId : list.items[0]?.id || '';
    const history = chosen ? await request<{ items: Repair[] }>(`/equipment/${encodeURIComponent(chosen)}/repairs`) : { items: [] };
    if (roleRef.current !== role) return;
    setSession(who); setEquipment(list.items); setSelectedEquipment(chosen); setRepairs(history.items); setSummary(totals);
    setSelectedRepair(previous => history.items.some(item => item.id === previous) ? previous : history.items[0]?.id || '');
  }, [request, role]);
  useEffect(() => {
    let active = true;
    setSession(null); setEquipment([]); setSelectedEquipment(''); setRepairs([]); setSelectedRepair(''); setSummary(null); setPhoto(''); setNote(''); setWork(''); retry.current = {};
    setStatus('Đang kết nối…');
    refresh().then(() => { if (active) setStatus('Sẵn sàng thao tác với dữ liệu thử.'); }).catch(error => { if (active) setStatus(error.message); });
    return () => { active = false; };
  }, [refresh]);
  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    try { await operation(); } catch (error) { setStatus(error instanceof Error ? error.message : 'Không thể hoàn tất yêu cầu.'); }
    finally { setBusy(false); }
  };
  const current = repairs.find(item => item.id === selectedRepair);
  const chooseEquipment = (id: string) => { setSelectedEquipment(id); run(async () => { await refresh(id); setStatus('Đã cập nhật lịch sử thiết bị.'); }); };
  const upload = () => run(async () => {
    // A fixed, valid 1×1 PNG; no local file or camera is accessed.
    const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQqsgEAAHDAQSZuF4JAAAAAElFTkSuQmCC'), c => c.charCodeAt(0));
    const form = new FormData(); form.append('file', new Blob([bytes], { type: 'image/png' }), 'anh-thu.png');
    const result = await request<{ id: string }>('/photos', { method: 'POST', headers: { 'Idempotency-Key': retryKey('photo', 'generated-png') }, body: form });
    delete retry.current.photo; setPhoto(result.id); setStatus('Đã tải ảnh thử lên. Ảnh sẽ được đính kèm khi gửi phiếu.');
  });
  const report = (event: React.FormEvent) => { event.preventDefault(); run(async () => {
    if (!selectedEquipment || !note.trim()) throw new Error('Chọn thiết bị và nhập mô tả trước khi gửi.');
    const result = await mutate<Repair>('report', '/repairs', { equipmentId: selectedEquipment, description: note.trim(), attachmentIds: photo ? [photo] : [] });
    setNote(''); setPhoto(''); await refresh(selectedEquipment); setSelectedRepair(result.id); setStatus(`Đã tạo phiếu ${result.id}.`);
  }); };
  const assign = () => run(async () => {
    if (!current) throw new Error('Chọn một phiếu trong lịch sử trước khi phân công.');
    const result = await mutate<Repair>('assign', `/repairs/${encodeURIComponent(current.id)}/assign`, { version: current.version, assignee: `${role[0]}-T` });
    await refresh(selectedEquipment); setSelectedRepair(result.id); setStatus(`Đã phân công phiếu ${result.id}.`);
  });
  const close = () => run(async () => {
    if (!current || !work.trim()) throw new Error('Chọn phiếu và nhập công việc đã thực hiện.');
    const result = await mutate<Repair>('close', `/repairs/${encodeURIComponent(current.id)}/close`, { version: current.version, work: work.trim() });
    setWork(''); await refresh(selectedEquipment); setSelectedRepair(result.id); setStatus(`Đã hoàn thành phiếu ${result.id}.`);
  });
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><span className="brand-mark">✳</span><div><strong>THIẾT BỊ</strong><small>QUẢN LÝ BẢO TRÌ</small></div></div><div className="side-label">KHÔNG GIAN LÀM VIỆC</div><div className="nav-active"><span>▦</span> Tổng quan bảo trì</div><div className="side-bottom"><div className="side-dot"/> Môi trường thử cục bộ<br/><small>Chỉ sử dụng dữ liệu mẫu</small></div></aside>
    <main><header className="topbar"><div className="breadcrumb">Không gian làm việc <span>/</span> <strong>Bảo trì thiết bị</strong></div><div className="identity"><span className="identity-icon">●</span><div><strong>{session?.member || 'Phiên mẫu'}</strong><small>{session ? `Đơn vị ${session.site}` : 'Đang kết nối'}</small></div></div></header>
      <div className="content"><div className="heading"><div><div className="eyebrow"><span/> TRUNG TÂM BẢO TRÌ</div><h1>Chăm sóc thiết bị,<br/><em>giữ công việc thông suốt.</em></h1><p>Theo dõi tình trạng, ghi nhận sự cố và phối hợp xử lý tại một nơi.</p></div><div className="role-card"><label htmlFor="role">VAI TRÒ THỬ NGHIỆM</label><select id="role" value={role} disabled={busy} onChange={event => setRole(event.target.value)}>{Object.entries(roleNames).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><small>Phiên giả lập · dữ liệu mẫu</small></div></div>
      <div id="status" role="status" className="notice"><span>●</span> {status}</div>
      <section id="summary" className="summary-grid" aria-label="Tổng hợp"><div className="metric"><span className="metric-icon mint">▣</span><div><small>THIẾT BỊ HIỆN CÓ</small><strong>{equipment.length}</strong><p>Trong đơn vị của bạn</p></div></div><div className="metric"><span className="metric-icon amber">◷</span><div><small>PHIẾU ĐANG MỞ</small><strong>{summary?.open ?? '—'}</strong><p>Cần theo dõi xử lý</p></div></div><div className="metric"><span className="metric-icon blue">✓</span><div><small>ĐÃ HOÀN THÀNH</small><strong>{summary?.closed ?? '—'}</strong><p>Phiếu đã đóng</p></div></div></section>
      <div className="workspace"><div className="main-column"><section className="card"><div className="card-heading"><div><div className="section-kicker">01 / GHI NHẬN</div><h2>Báo sự cố thiết bị</h2><p>Thông tin rõ ràng giúp đội kỹ thuật xử lý nhanh hơn.</p></div><span className="round-icon">＋</span></div><form onSubmit={report}><label htmlFor="equipment">Thiết bị</label><select id="equipment" value={selectedEquipment} onChange={event => chooseEquipment(event.target.value)} disabled={busy || !equipment.length}>{equipment.map(item => <option value={item.id} key={item.id}>{item.code} · {item.lifecycle === 'ACTIVE' ? 'Đang hoạt động' : item.lifecycle}</option>)}</select><label htmlFor="note">Mô tả sự cố</label><textarea id="note" placeholder="Ví dụ: Thiết bị phát ra tiếng động bất thường khi vận hành…" value={note} onChange={event => setNote(event.target.value)} maxLength={500}/><div className="attachment"><div><strong>Ảnh minh họa</strong><small>{photo ? `Đã tải ảnh thử · ${photo}` : 'Tạo ảnh PNG mẫu để đính kèm phiếu'}</small></div><button type="button" id="photo" className="button secondary" onClick={upload} disabled={busy}>＋ Tạo ảnh thử</button></div><div className="form-footer"><span>Thông tin được lưu trong môi trường thử.</span><button id="report" className="button primary" type="submit" disabled={busy}>Gửi báo hỏng <b>↗</b></button></div></form></section>
      <section className="card history-card" id="history"><div className="card-heading"><div><div className="section-kicker">02 / THEO DÕI</div><h2>Lịch sử xử lý</h2><p>Chọn một phiếu để xem và cập nhật tiến độ.</p></div><span className="count">{repairs.length} phiếu</span></div>{repairs.length ? <div className="history-list">{repairs.map(item => <button data-testid="ticket" data-ticket-id={item.id} key={item.id} className={`history-row ${selectedRepair === item.id ? 'selected' : ''}`} onClick={() => setSelectedRepair(item.id)}><span className="history-symbol">▧</span><span className="history-title"><strong>Phiếu {item.id}</strong><small>Phiên bản {item.version}</small></span><span className={`badge ${item.state.toLowerCase()}`}>{stateNames[item.state]}</span><span className="arrow">→</span></button>)}</div> : <div className="empty"><span>▤</span><strong>Chưa có phiếu cho thiết bị này</strong><small>Phiếu mới sẽ xuất hiện tại đây sau khi gửi.</small></div>}</section></div>
      <aside className="detail-column"><section className="card detail-card"><div className="section-kicker">03 / XỬ LÝ</div><h2>Chi tiết phiếu</h2><p>Phân công và cập nhật kết quả công việc.</p><div className="detail-box"><small>PHIẾU ĐANG CHỌN</small><strong>{current ? current.id : 'Chưa chọn phiếu'}</strong><span>{current ? `${stateNames[current.state]} · Phiên bản ${current.version}` : 'Chọn từ lịch sử xử lý'}</span></div><div className="step"><span>1</span><div><strong>Phân công kỹ thuật viên</strong><p>Giao cho kỹ thuật viên mẫu của đơn vị hiện tại.</p></div></div><button id="assign" className="button secondary full" onClick={assign} disabled={busy || !current}>Phân công xử lý →</button><div className="divider"/><div className="step"><span>2</span><div><strong>Hoàn thành công việc</strong><p>Ghi lại nội dung đã thực hiện trước khi đóng phiếu.</p></div></div><label htmlFor="work">Nội dung xử lý</label><textarea id="work" placeholder="Mô tả công việc đã thực hiện…" value={work} onChange={event => setWork(event.target.value)} maxLength={500}/><button id="close" className="button dark full" onClick={close} disabled={busy || !current}>Hoàn thành phiếu ✓</button></section><div className="help-card"><span>✦</span><div><strong>Một quy trình, rõ từng bước.</strong><p>Báo hỏng → Phân công → Hoàn thành. Dữ liệu được cập nhật theo đơn vị của phiên thử.</p></div></div></aside></div><footer>THIẾT BỊ <span>·</span> Không gian thử nghiệm cục bộ</footer></div></main></div>;
}

createRoot(document.getElementById('root')!).render(<App/>);
