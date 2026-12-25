import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {loginWait} from '../loginWait';
import type {Embedded} from '../embedded';
import {openQueue} from '../offline/open';
import {OperatorQueue, type QueueStart} from '../offline/OperatorQueue';
import {FlowPage} from '../flow/FlowPage';
import {PlanPage} from '../plan/PlanPage';
import {CyclePage} from '../cycle/CyclePage';
import {BatchPage} from '../batch/BatchPage';
import {ImportPage} from '../import/ImportPage';
import {LifePage} from '../life/LifePage';
import {QrPage} from '../qr/QrPage';
import {IdentityPage} from '../IdentityPage';
import {OverviewPage} from '../overview/OverviewPage';
import {GrantPage} from '../grant/GrantPage';
import {ChecklistPage} from '../checklist/ChecklistPage';
import {HoursPage} from '../checklist/HoursPage';
import {ReportPage} from '../report/ReportPage';
import './app.css';
// Page styles use the same plain class names, so only those of the page on screen are applied.
import flowCss from '../flow/flow.css?inline';
import queueCss from '../offline/queue.css?inline';
import operatorCss from '../offline/offline.css?inline';
import planCss from '../plan/plan.css?inline';
import cycleCss from '../cycle/cycle.css?inline';
import batchCss from '../batch/batch.css?inline';
import baseCss from '../style.css?inline';
import identityCss from '../identity.css?inline';
import importCss from '../import/import.css?inline';
import lifeCss from '../life/life.css?inline';
import qrCss from '../qr/qr.css?inline';
import overviewCss from '../overview/overview.css?inline';
import grantCss from '../grant/grant.css?inline';
import checklistCss from '../checklist/checklist.css?inline';
import reportCss from '../report/report.css?inline';

type User = Embedded['user'];
type Session = {app: Embedded; expiresAt: number; checklist: boolean; queue?: QueueStart};
type Entry = [id: string, label: string, css: string[]];

// What each role can open. The server decides every permission again on each request.
const menus: Record<string, {name: string; entries: Entry[]}> = {
  OPERATOR: {name: 'Vận hành', entries: [
    ['report', 'Báo hỏng', [operatorCss]], ['drafts', 'Nháp', [operatorCss]], ['mine', 'Phiếu của tôi', [operatorCss]],
    ['checklist', 'Checklist', [operatorCss, checklistCss]],
  ]},
  TECH: {name: 'Kỹ thuật', entries: [
    ['work', 'Việc của tôi', [flowCss, queueCss]], ['journal', 'Nhật ký', [flowCss, queueCss]],
  ]},
  MANAGER: {name: 'Quản lý', entries: [
    ['overview', 'Tổng quan', [planCss, overviewCss]], ['flow', 'Điều phối', [flowCss, queueCss]], ['plan', 'Kế hoạch', [planCss]],
    ['cycle', 'Lịch bảo dưỡng', [cycleCss]], ['hours', 'Giờ máy', [planCss, checklistCss]], ['reports', 'Báo cáo', [planCss, reportCss]],
    ['batch', 'Nhập theo nhóm', [batchCss]],
    ['import', 'Danh mục', [baseCss, identityCss, importCss]], ['life', 'Xe', [lifeCss]],
    ['grant', 'Giao xe tạm', [planCss, grantCss]],
    ['qr', 'Mã QR', [baseCss, identityCss, qrCss]],
  ]},
  ACCOUNT_ADMIN: {name: 'Quản trị tài khoản', entries: [
    ['accounts', 'Tài khoản', [baseCss, identityCss]], ['approve', 'Duyệt nhân viên', [baseCss, identityCss]],
  ]},
};

// Offered only when the server says the Checklist is installed.
const CHECKLIST = ['checklist', 'hours'];

const ENDED = 'Phiên đã hết. Hãy đăng nhập lại.';
const UNREACHABLE = 'Không kết nối được máy chủ. Kiểm tra ứng dụng còn đang chạy rồi thử lại.';
class Refused extends Error {}

const bearer = (token: string) => ({Authorization: 'Bearer ' + token});
const post = (url: string, token: string, body: object) => fetch(url, {
  method: 'POST', headers: {'Content-Type': 'application/json', ...(token && bearer(token))}, body: JSON.stringify(body),
});

async function answer<T>(response: Response): Promise<T> {
  const value = await response.json().catch(() => ({}));
  if (response.status === 429) throw new Refused(loginWait(response, value.code));
  if (response.status === 401) throw new Refused('Sai địa điểm, tên đăng nhập hoặc mật khẩu.');
  if (!response.ok) throw new Refused('Chưa đăng nhập được. Hãy thử lại.');
  return value as T;
}

function SignIn({notice, enter}: {notice: string; enter: (site: string, username: string, password: string) => Promise<void>}) {
  const [site, setSite] = useState('A'), [username, setUsername] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setProblem('');
    try { await enter(site.trim(), username.trim(), password); }
    catch (error) {
      setProblem(error instanceof Refused ? error.message : UNREACHABLE);
      setBusy(false);
    }
  }
  return <main className="app-signin">
    <h1>Sửa chữa thiết bị</h1>
    <form onSubmit={submit}>
      <h2>Đăng nhập</h2>
      <p id="app-status" role="status">{problem || notice}</p>
      <label>Địa điểm<input id="site" required value={site} onChange={e => setSite(e.target.value)}/></label>
      <label>Tên đăng nhập<input id="username" required autoComplete="username" autoCapitalize="none" value={username}
        onChange={e => setUsername(e.target.value)}/></label>
      <label>Mật khẩu<input id="password" type="password" required autoComplete="current-password" value={password}
        onChange={e => setPassword(e.target.value)}/></label>
      <button id="login" disabled={busy}>Đăng nhập</button>
    </form>
  </main>;
}

function App() {
  // The signed-in person lives in memory only: reloading or closing the page signs out.
  const live = useRef<Session | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [page, setPage] = useState('');
  // The item a figure of the overview led to. Choosing from the menu forgets it.
  const [target, setTarget] = useState<{page: string; id: string} | null>(null);
  // Counts presses of the menu, so that a page can read its data again when it is asked for again.
  const [visit, setVisit] = useState(0);
  const [held, setHeld] = useState(false);
  // On a phone a long menu is folded away behind one button that names the page on screen.
  const [unfolded, setUnfolded] = useState(false);
  const fold = useRef<HTMLButtonElement>(null);
  const [notice, setNotice] = useState('Đăng nhập bằng tài khoản được cấp.');
  // The part of the fault reports last shown, kept while the Checklist is on screen.
  const reporting = useRef<'report' | 'drafts' | 'mine'>('report');

  // Only the sign-in on screen can be ended, so a late answer for an earlier one changes nothing.
  function end(target: Session, message: string) {
    if (live.current !== target) return;
    live.current = null;
    target.app.token.current = '';
    setSession(null); setHeld(false); setNotice(message);
  }

  async function enter(site: string, username: string, password: string) {
    const {token, expiresAt} = await answer<{token: string; expiresAt: number}>(
      await post('/v2/login', '', {site, username, password}));
    try {
      const who = await fetch('/v2/session', {headers: bearer(token)});
      const user = await answer<User>(who);
      if (!menus[user.role]) throw new Refused('Tài khoản này chưa dùng được ứng dụng.');
      let queue: QueueStart | undefined;
      if (user.role === 'OPERATOR') {
        if (who.headers.get('X-Operator-Queue') !== '1') throw new Refused('Máy chủ chưa cài đủ để báo hỏng.');
        const call = async <T,>(url: string, body?: object) =>
          answer<T>(body ? await post(url, token, body) : await fetch(url, {headers: bearer(token)}));
        try {
          const {vault, assets, rows} = await openQueue(call);
          const realInput = who.headers.get('X-Real-Input') === '1';
          queue = {token, session: {user, vault, realInput}, assets, rows};
        } catch {
          throw new Refused('Không mở được danh sách chờ. Kiểm tra kết nối và quyền lưu trữ rồi đăng nhập lại.');
        }
      }
      const next: Session = {expiresAt, queue, checklist: who.headers.get('X-Checklist') === '1', app: {
        token: {current: token}, user,
        end: () => end(next, ENDED),
        hold: pending => { if (live.current === next) setHeld(pending); },
      }};
      live.current = next;
      setPage(menus[user.role].entries[0][0]); setTarget(null); setHeld(false); setUnfolded(false); setSession(next);
    } catch (error) {
      await post('/v2/logout', token, {}).catch(() => {});
      throw error;
    }
  }

  // all: also ends this person's sign-ins on other machines, for example on a lost phone.
  function logout(target: Session, all = false) {
    const token = target.app.token.current;
    const say = (message: string) => { if (!live.current) setNotice(message); };
    // The screen is cleared first; the server is told afterwards.
    end(target, all ? 'Đang đăng xuất khỏi mọi máy…' : 'Đã đăng xuất.');
    post(all ? '/v2/logout-all' : '/v2/logout', token, {}).then(response => {
      // An already ended sign-in is refused here, and then the other machines were not signed out.
      if (!response.ok && (all || response.status !== 401)) throw new Error();
      if (all) say('Đã đăng xuất khỏi mọi máy.');
    }).catch(() => say(all ? 'Đã khóa trên máy này. Chưa đăng xuất được các máy khác. Hãy đăng nhập rồi thử lại.'
      : 'Đã khóa trên máy. Chưa xác nhận đăng xuất với máy chủ.'));
  }

  // A sign-in the server has ended (time limit, locked account) is noticed without any action.
  useEffect(() => {
    if (!session) return;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      fetch('/v2/session', {headers: bearer(session.app.token.current)})
        .then(response => { if (response.status === 401) end(session, ENDED); })
        .catch(() => {});
    };
    const every = setInterval(check, 60_000);
    const left = session.expiresAt - Date.now();
    const limit = left > 0 ? setTimeout(() => end(session, ENDED), Math.min(left, 2_147_000_000)) : undefined;
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(every); clearTimeout(limit);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [session]);

  // A page brought back by the back or forward button must not show what was on it.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener('pageshow', restored);
    return () => window.removeEventListener('pageshow', restored);
  }, []);

  if (!session) return <SignIn notice={notice} enter={enter}/>;
  const {app} = session, role = menus[app.user.role];
  const entries = role.entries.filter(([id]) => session.checklist || !CHECKLIST.includes(id));
  const long = entries.length > 6;
  const css = role.entries.find(([id]) => id === page)![2];
  return <>
    <style>{css.join('\n')}</style>
    <nav className="app-bar" aria-label="Thực đơn">
      <div className="app-who">
        <strong>Sửa chữa thiết bị</strong>
        <span id="app-user">{app.user.member} · Địa điểm {app.user.site} · {role.name}</span>
      </div>
      <div className="app-leave">
        <button id="app-logout" onClick={() => logout(session)}>Đăng xuất</button>
        <button id="app-logout-all" title="Dùng khi mất điện thoại hoặc quên đăng xuất ở máy khác"
          onClick={() => logout(session, true)}>Đăng xuất mọi máy</button>
      </div>
      {long && <button id="app-fold" ref={fold} aria-expanded={unfolded} aria-controls="app-menu"
        onClick={() => setUnfolded(!unfolded)}>{`${unfolded ? 'Đóng thực đơn' : 'Thực đơn'} · ${
          entries.find(([id]) => id === page)![1]}`}</button>}
      <div id="app-menu" className={!long ? 'app-menu' : unfolded ? 'app-menu long' : 'app-menu long folded'}>
        {entries.map(([id, label]) => <button key={id} data-menu={id} aria-current={id === page ? 'page' : undefined}
          disabled={held && id !== page} onClick={() => open(id)}>{label}</button>)}
      </div>
      {held && <p id="app-held" role="status">Còn thao tác chưa rõ kết quả. Hãy gửi lại trước khi chuyển mục.</p>}
    </nav>
    <div className="app-page" data-page={page}>{content(session, page)}</div>
  </>;

  function open(id: string) {
    // The button pressed disappears with the folded menu, so the keyboard goes on from the one that stays.
    if (unfolded && fold.current?.offsetParent) fold.current.focus();
    setUnfolded(false);
    setTarget(null); setVisit(count => count + 1); setPage(id);
  }

  function content(current: Session, at: string) {
    const {app} = current;
    const start = target?.page === at ? target.id : undefined;
    if (current.queue) {
      // Both stay on the page, only one is shown: a draft being typed and a Checklist being filled in are kept.
      if (at !== 'checklist') reporting.current = at as typeof reporting.current;
      return <>
        <div hidden={at === 'checklist'}><OperatorQueue initial={current.queue} onExit={message => end(current, message)}
          shell={{token: app.token, section: reporting.current, visit, onSaved: () => setPage('drafts')}}/></div>
        {current.checklist && <div hidden={at !== 'checklist'}>
          <ChecklistPage app={app} active={at === 'checklist'} visit={visit}/></div>}
      </>;
    }
    if (at === 'hours') return <HoursPage key={at} app={app} start={start}/>;
    if (at === 'reports') return <ReportPage key={at} app={app}/>;
    if (at === 'overview') return <OverviewPage key={at} app={app} visit={visit}
      go={(to, id) => { setUnfolded(false); setTarget({page: to, id}); setPage(to); }}/>;
    if (at === 'grant') return <GrantPage key={at} app={app}/>;
    if (at === 'work' || at === 'journal' || at === 'flow') return <FlowPage key={at} app={app} journalOnly={at === 'journal'} start={start}/>;
    if (at === 'plan') return <PlanPage key={at} app={app} start={start}/>;
    if (at === 'cycle') return <CyclePage key={at} app={app} start={start}/>;
    if (at === 'batch') return <BatchPage key={at} app={app}/>;
    if (at === 'import') return <ImportPage key={at} app={app}/>;
    if (at === 'life') return <LifePage key={at} app={app} start={start}/>;
    if (at === 'qr') return <QrPage key={at} app={app}/>;
    return <IdentityPage key={at} app={app} section={at as 'accounts' | 'approve'}/>;
  }
}

createRoot(document.getElementById('root')!).render(<App/>);
