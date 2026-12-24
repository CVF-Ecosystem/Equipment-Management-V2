import React, {useEffect, useRef, useState} from 'react';
import type {Embedded} from '../embedded';
import {namer, vnDay, vnTime, type Names} from '../text';

type Ticket = {id: string; code: string; description: string; assignee: string | null; dueMs: number | null; review: boolean};
type Schedule = {id: string; code: string; system: string; job: string; kind: string; date: string | null;
  meter: number | null; currentMeter: number | null; linked: boolean};
type Request = {id: string; code: string; kind: 'TRANSFER' | 'RETIRE'; from: string; to: string | null};
type Reconcile = {id: string; code: string; conflicts: number; meter: boolean; marks: number; proposals: number};
type Groups = {waiting?: Ticket[]; working?: Ticket[]; overdue?: Ticket[]; review?: Ticket[];
  due?: Schedule[]; soon?: Schedule[]; confirm?: Schedule[]; approve?: Request[]; sent?: Request[]; reconcile?: Reconcile[]};
type Data = {atMs: number; thresholds: {days: number; hoursPercent: number}; groups: Groups; names?: Names};
type Key = keyof Groups;

// Each figure, and the page its rows lead to. A part whose tables are not installed sends no group.
const sections: {title: string; page: string; groups: [Key, string, string][]}[] = [
  {title: 'Phiếu sửa chữa', page: 'tickets', groups: [['waiting', 'Chờ phân công', 'flow'], ['working', 'Đang xử lý', 'flow'],
    ['overdue', 'Quá hạn kế hoạch', 'plan'], ['review', 'Hạn cần đối soát', 'plan']]},
  {title: 'Bảo dưỡng', page: 'schedules', groups: [['due', 'Bảo dưỡng đến hạn', 'cycle'], ['soon', 'Sắp đến hạn', 'cycle'],
    ['confirm', 'Chờ xác nhận giờ', 'cycle']]},
  {title: 'Xe chuyển và thanh lý', page: 'requests', groups: [['approve', 'Chờ nơi mình duyệt', 'life'],
    ['sent', 'Đã gửi, chờ nơi khác', 'life']]},
  {title: 'Giờ máy', page: 'hours', groups: [['reconcile', 'Xe cần đối soát giờ máy', 'hours']]},
];
const kinds: Record<string, string> = {SERVICE: 'Bảo dưỡng', OVERHAUL: 'Đại tu'};

export function OverviewPage({app, visit, go}: {app: Embedded; visit: number; go: (page: string, id: string) => void}) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false), [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Key | ''>('');
  const latest = useRef(0);

  // Only the answer to the newest request is shown: an older one may arrive after it.
  async function load() {
    const mine = ++latest.current;
    setLoading(true);
    try {
      const response = await fetch('/v2/overview', {headers: {Authorization: 'Bearer ' + app.token.current}});
      if (response.status === 401) return app.end();
      if (!response.ok) throw new Error();
      const value = await response.json() as Data;
      if (mine !== latest.current) return;
      setData(value); setFailed(false);
    } catch {
      if (mine === latest.current) setFailed(true);
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }

  // On arrival and each time the menu entry is pressed again.
  useEffect(() => { load(); }, [visit]);
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') load(); };
    window.addEventListener('focus', seen);
    document.addEventListener('visibilitychange', seen);
    return () => {
      window.removeEventListener('focus', seen);
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);

  const who = namer(data?.names);
  const status = loading ? (data ? 'Đang tải lại…' : 'Đang tải…')
    : !failed ? `Số liệu lúc ${vnTime(data!.atMs)} (giờ Việt Nam).`
    : data ? `Chưa cập nhật được. Đây là số liệu cũ lúc ${vnTime(data.atMs)} (giờ Việt Nam). Kiểm tra kết nối rồi bấm Tải lại.`
    : 'Không tải được số liệu. Kiểm tra kết nối rồi bấm Tải lại.';

  function ticket(row: Ticket, group: Key) {
    return {title: `${row.code} · ${row.description}`, lines: [
      row.assignee ? 'Người làm: ' + who(row.assignee) : 'Chưa phân công',
      group === 'review' || row.review ? 'Hạn cần đối soát' : row.dueMs !== null ? 'Hạn: ' + vnTime(row.dueMs) : '',
    ]};
  }
  function schedule(row: Schedule, group: Key) {
    return {title: `${row.code} · ${row.system}`, lines: [
      `${row.job} · ${kinds[row.kind] || row.kind}`,
      row.date ? 'Hạn ngày: ' + vnDay(row.date) : '',
      row.meter !== null ? `Mốc giờ: ${row.meter} · Đồng hồ: ${row.currentMeter ?? 'chưa có'}` : '',
      group === 'confirm' ? 'Cần xác nhận giờ đã chạy' : '',
      row.linked ? 'Đã gắn phiếu sửa chữa đang mở' : '',
    ]};
  }
  function request(row: Request) {
    return {title: row.code, lines: [row.kind === 'RETIRE' ? 'Đề nghị thanh lý tại ' + row.from
      : `Đề nghị chuyển từ ${row.from} đến ${row.to}`]};
  }
  function vehicle(row: Reconcile) {
    return {title: row.code, lines: [
      row.conflicts ? `${row.conflicts} nhóm chỉ số trùng thời điểm chưa quyết` : '',
      row.meter ? 'Đồng hồ chờ xác nhận' : '',
      row.marks ? `${row.marks} dấu thay đồng hồ` : '',
      row.proposals ? `${row.proposals} đề nghị điều chỉnh chờ duyệt` : '',
    ]};
  }
  function rows(group: Key, page: string) {
    const list = data!.groups[group]!;
    if (!list.length) return <div className="empty">Không có mục nào.</div>;
    return list.map(row => {
      const {title, lines} = 'description' in row ? ticket(row, group) : 'system' in row ? schedule(row, group)
        : 'conflicts' in row ? vehicle(row) : request(row);
      return <button className="row" key={row.id} data-row={row.id} onClick={() => go(page, row.id)}>
        <strong>{title}</strong>
        {lines.filter(Boolean).map(line => <span key={line}>{line}</span>)}
      </button>;
    });
  }

  return <main data-loading={loading}>
    <div className="intro">
      <div>
        <div className="eyebrow">QUẢN LÝ</div>
        <h1>Tổng quan</h1>
        <p>Việc đang chờ tại địa điểm của bạn. Bấm vào một số để xem danh sách, bấm một dòng để mở đúng mục đó.</p>
      </div>
      <button id="reload" onClick={load}>↻ &nbsp; Tải lại</button>
    </div>
    <p id="status" role="status" className={failed && !loading ? 'notice review' : 'notice'}>{status}</p>
    {data && <>
      {sections.map(section => {
        const present = section.groups.filter(([key]) => data.groups[key]);
        if (!present.length) return null;
        const chosen = present.find(([key]) => key === open);
        return <section className="card figures" key={section.page} data-section={section.page}>
          <h2>{section.title}</h2>
          <div className="tiles">
            {present.map(([key, label]) => <button key={key} data-group={key} aria-expanded={open === key}
              onClick={() => setOpen(open === key ? '' : key)}>
              <strong>{data.groups[key]!.length}</strong>
              <span>{label}</span>
            </button>)}
          </div>
          {section.page === 'schedules' && <p className="assumption">“Sắp đến hạn” là còn không quá {data.thresholds.days} ngày
            hoặc còn không quá {data.thresholds.hoursPercent}% số giờ của chu kỳ. Hai mức này đang dùng thử.</p>}
          {chosen && <div className="rows" data-list={chosen[0]}>
            <h3>{chosen[1]}</h3>
            {rows(chosen[0], chosen[2])}
          </div>}
        </section>;
      })}
      <p className="assumption">Một phiếu, lịch hoặc đề nghị có thể nằm ở nhiều nhóm, nên không cộng các số với nhau.</p>
    </>}
  </main>;
}
