import React, {useEffect, useState} from 'react';
import {Photos, type LoadPhoto} from '../Photos';

type Repair = {
  id: string; code: string; description: string; state: string;
  openedMs: number; closedMs: number | null; work: string | null; photos: string[];
};
type Page = {items: Repair[]; nextCursor?: string};

const states: Record<string, string> = {REPORTED: 'Chờ phân công', ASSIGNED: 'Đang sửa', CLOSED: 'Đã sửa xong'};
const time = (ms: number) => new Date(ms).toLocaleString('vi-VN', {timeZone: 'Asia/Ho_Chi_Minh'});

function Item({repair, load}: {repair: Repair; load: LoadPhoto}) {
  // Pictures are downloaded only when asked for.
  const [open, setOpen] = useState(false);
  return <article data-mine={repair.id} data-state={repair.state}>
    <div className="heading"><strong>Xe {repair.code}</strong><span className="badge">{states[repair.state]}</span></div>
    <p>{repair.description}</p>
    <small>Báo lúc {time(repair.openedMs)}{repair.closedMs !== null && ' · Đóng lúc ' + time(repair.closedMs)}</small>
    {repair.work && <p className="done"><b>Đã làm:</b> {repair.work}</p>}
    {repair.photos.length > 0 && (open
      ? <Photos ids={repair.photos} load={load}/>
      : <div className="actions"><button data-show-photos onClick={() => setOpen(true)}>Xem ảnh ({repair.photos.length})</button></div>)}
  </article>;
}

// `fresh` changes after each sent report so that the list is read again.
export function MyRepairs({read, load, fresh}: {
  read: (cursor?: string) => Promise<Page>; load: LoadPhoto; fresh: number;
}) {
  const [items, setItems] = useState<Repair[]>([]);
  const [next, setNext] = useState<string>();
  const [note, setNote] = useState('Đang tải phiếu của bạn…');
  const [busy, setBusy] = useState(false);
  async function show(cursor?: string) {
    setBusy(true);
    try {
      const page = await read(cursor);
      setItems(old => cursor ? [...old, ...page.items] : page.items);
      setNext(page.nextCursor);
      setNote(cursor || page.items.length ? '' : 'Bạn chưa gửi phiếu nào.');
    } catch {
      setNote('Chưa tải được phiếu của bạn. Kiểm tra kết nối rồi bấm Cập nhật.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { show(); }, [fresh]);
  return <section className="card mine" id="mine">
    <div className="heading"><h2>Phiếu của tôi</h2>
      <button id="mine-reload" disabled={busy} onClick={() => show()}>Cập nhật</button>
    </div>
    {note && <p id="mine-note">{note}</p>}
    {items.map(repair => <Item key={repair.id} repair={repair} load={load}/>)}
    {next && <div className="actions"><button id="mine-more" disabled={busy} onClick={() => show(next)}>Xem thêm</button></div>}
  </section>;
}
