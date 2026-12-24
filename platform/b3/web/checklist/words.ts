// What the two Checklist pages share: talking to the server, sending a change and its words.
import {useEffect, useState} from 'react';
import type {Embedded} from '../embedded';

const messages: Record<string, string> = {
  SESSION: 'Phiên đã hết. Hãy đăng nhập lại.',
  ROLE: 'Tài khoản không có quyền làm việc này.',
  NOT_FOUND: 'Không tìm thấy trong phạm vi bạn được phép.',
  INVALID: 'Thông tin chưa hợp lệ. Kiểm tra lại các ô.',
  REASON_REQUIRED: 'Cần ghi lý do.',
  FUTURE: 'Thời điểm ghi đang sau giờ máy chủ. Hãy sửa lại thời điểm.',
  FORM_CHANGED: 'Mẫu câu hỏi đã đổi. Hãy xem lại mẫu mới rồi gửi.',
  NO_FORM: 'Chưa có mẫu, hãy báo quản lý.',
  UNKNOWN_FORM: 'Mẫu câu hỏi không còn khớp. Hãy tải lại.',
  UNKNOWN_QUESTION: 'Mẫu câu hỏi không còn khớp. Hãy tải lại.',
  BEFORE_ARRIVAL: 'Thời điểm ghi trước lúc xe đến địa điểm này. Hãy sửa lại thời điểm.',
  NOT_ASSIGNED_THEN: 'Bạn không được giao xe này vào thời điểm đã ghi. Sửa thời điểm, hoặc báo quản lý.',
  STALE: 'Dữ liệu đã đổi trong lúc bạn xem. Đã tải lại, hãy xem rồi quyết định lại.',
  READ_ONLY: 'Phần này chỉ còn xem: xe đã rời đi, đã thanh lý, hoặc là sổ của lần ở trước.',
  CONFLICT_OPEN: 'Còn chỉ số trùng thời điểm chưa quyết. Hãy chọn một lượt hoặc loại tất cả trước.',
  METER_VALUE: 'Chỉ số đã đưa ra không còn là mốc ngày mới nhất. Đã tải lại, hãy đối chiếu rồi xác nhận.',
  SETTLED: 'Lượt này thuộc phần đã xác nhận đồng hồ, không đánh dấu hay bác dấu được nữa.',
  BLOCKED: 'Chưa làm được: kỳ này còn việc đối soát, hoặc không khớp mốc với kỳ đã chốt liền kề.',
  NO_READING: 'Lượt này không có chỉ số nên không đánh dấu được.',
  KEY_REUSED: 'Nội dung khác lần gửi trước. Chưa ghi gì; hãy tải lại và làm lại.',
  BOOK_MISMATCH: 'Sổ giờ máy của xe này không khớp. Chưa ghi gì, hãy báo người quản trị.',
  BUSY: 'Máy chủ đang bận, chưa ghi. Hãy gửi lại.',
};

// The server said no: nothing was written and there is nothing to send again.
export class Refused extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(messages[code] ?? 'Không thể thực hiện. Hãy tải lại và kiểm tra.');
  }
}
// Nothing was written because the server was busy; the same change may go again.
export class Busy extends Error {
  constructor() { super(messages.BUSY); }
}
// No answer that can be read: the change may or may not have been written.
export class Unanswered extends Error {
  constructor() { super('Không nhận được trả lời của máy chủ. Kiểm tra kết nối.'); }
}

export async function call<T>(app: Embedded, url: string, body?: object, key?: string): Promise<T> {
  const used = app.token.current;
  let response: Response, value: {code?: string};
  try {
    response = await fetch(url, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: {Authorization: 'Bearer ' + used, ...(body && {'Content-Type': 'application/json'}),
        ...(key && {'Idempotency-Key': key})},
    });
    // A late answer for a sign-in already left must not end the next one.
    if (response.status === 401) {
      if (used === app.token.current) app.end();
      throw new Refused(401, 'SESSION');
    }
    value = await response.json();
  } catch (error) {
    if (error instanceof Refused) throw error;
    throw new Unanswered();
  }
  if (response.status === 503 && value.code === 'BUSY') throw new Busy();
  if (response.status >= 500) throw new Unanswered();
  if (!response.ok) throw new Refused(response.status, value.code ?? '');
  return value as T;
}

export type Change = {url: string; body: object; key: string; done: string};

// One change at a time. It is kept, with its key, until the server has answered, and the menu is held
// meanwhile, since leaving the page would lose it.
export function useChange(app: Embedded) {
  const [pending, setPending] = useState<Change | null>(null);
  const [sending, setSending] = useState(false);
  useEffect(() => { app.hold(!!pending); }, [!!pending]);

  async function send<T>(change: Change): Promise<T> {
    setPending(change); setSending(true);
    try {
      for (let attempt = 1; ; attempt++) {
        try {
          const answer = await call<T>(app, change.url, change.body, change.key);
          setPending(null);
          return answer;
        } catch (error) {
          // Busy wrote nothing: the same change goes again by itself a couple of times.
          if (!(error instanceof Busy) || attempt === 3) throw error;
          await new Promise(done => setTimeout(done, 1000));
          if (!app.token.current) throw error;
        }
      }
    } catch (error) {
      if (error instanceof Refused) setPending(null);
      throw error;
    } finally { setSending(false); }
  }
  return {pending, sending, send};
}

// Puts the keyboard on the field to fix, once the page shows it.
export function useFocus() {
  const [wanted, setWanted] = useState<{id: string} | null>(null);
  useEffect(() => { if (wanted) document.getElementById(wanted.id)?.focus(); }, [wanted]);
  return (id: string) => setWanted({id});
}

export type Question = {id: string; label: string; required: boolean};
export type Answer = {id: string; value: string | null};

const held: Record<string, string> = {
  HISTORICAL: 'quản lý đã xác nhận đồng hồ ở mốc sau lượt này, chỉ lưu vào lịch sử', CONFLICT: 'cùng thời điểm có chỉ số khác, chờ quản lý chọn',
  REPLACED: 'đồng hồ được báo thay, chờ quản lý xác nhận', DECREASE: 'chỉ số thấp hơn mốc trước, chờ quản lý xác nhận',
  PROPOSAL: 'chờ quản lý duyệt chênh lệch',
};
const unused: Record<string, string> = {
  NO_METER: 'Chưa dùng để tính: không có chỉ số đồng hồ', BEFORE_06: 'Chưa dùng để tính: trước 06:00 không làm mốc ngày',
  METER_CHANGED: 'Không dùng để tính: thuộc lúc thay đồng hồ, quản lý đã xác nhận giờ riêng',
};
// W01. Received is one thing; whether the figure entered the calculation is said apart from it.
export function calculated(result: string | undefined, reason: string | null | undefined) {
  if (result === 'CALCULATED') return 'Đã tính';
  if (result === 'HELD') return 'Chờ đối soát: ' + (held[reason ?? ''] ?? 'chờ quản lý xem');
  if (result === 'UNUSED') return unused[reason ?? ''] ?? 'Không dùng để tính';
  return 'Chưa có kết quả tính giờ';
}
