// A small driver for a real Chrome through its DevTools protocol, with real time and real clicks.
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const CHROME = process.env.B3_BROWSER || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

// Polls for something that will happen. It never decides the order of two events.
export async function until(check, what, timeout = 20_000) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('Timed out waiting for ' + what);
    await delay(50);
  }
}

export async function openBrowser() {
  const profile = await mkdtemp(join(tmpdir(), 'v2b6-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-background-networking', '--no-first-run',
    '--no-default-browser-check', '--disable-sync', '--disable-extensions', '--disable-component-update',
    '--disable-gpu', '--no-proxy-server', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'],
    {stdio: 'ignore', windowsHide: true});
  const exited = new Promise(resolve => chrome.once('exit', resolve));
  const portFile = join(profile, 'DevToolsActivePort');
  await until(() => existsSync(portFile), 'Chrome to start');
  const debugPort = await until(async () => (await readFile(portFile, 'utf8')).split('\n')[0], 'the Chrome port');
  const target = await until(async () => (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json())
    .find(item => item.type === 'page'), 'a Chrome page');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let next = 0;
  const waiting = new Map(), errors = [], listeners = new Map();
  socket.onmessage = ({data}) => {
    const message = JSON.parse(data);
    if (message.id) {
      const {resolve, reject} = waiting.get(message.id);
      waiting.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
      return;
    }
    if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    }
    // A request can be paused just as a test stops holding requests. Chrome then lets it go by itself and
    // refuses the answer for it; any other failure of a listener still fails the test.
    Promise.resolve(listeners.get(message.method)?.(message.params)).catch(error => {
      if (error.message !== 'Fetch domain is not enabled') throw error;
    });
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++next, {resolve, reject});
    socket.send(JSON.stringify({id: next, method, params}));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('DOM.enable');

  async function evaluate(expression) {
    const {result, exceptionDetails} = await send('Runtime.evaluate',
      {expression, awaitPromise: true, returnByValue: true});
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }
  const q = selector => JSON.stringify(selector);
  const page = {
    send, evaluate, errors,
    on: (method, handler) => listeners.set(method, handler),
    wait: (expression, what = expression, timeout) => until(() => evaluate(expression), what, timeout),
    has: selector => evaluate(`!!document.querySelector(${q(selector)})`),
    text: (selector = 'body') => evaluate(`document.querySelector(${q(selector)})?.innerText ?? ''`),
    // The text must appear; used to know that an answer has arrived.
    see: (text, selector = 'body') => until(() => evaluate(
      `(document.querySelector(${q(selector)})?.innerText ?? '').includes(${q(text)})`), `text "${text}"`),
    async goto(url) {
      const {errorText} = await send('Page.navigate', {url});
      if (errorText) throw new Error(errorText);
      await page.wait(`document.readyState === 'complete' && location.href !== 'about:blank'`, url);
    },
    // Waits until the control is there and usable, then clicks it.
    async click(selector) {
      await page.wait(`(() => { const e = document.querySelector(${q(selector)}); if (!e || e.disabled) return false;
        e.click(); return true; })()`, 'a usable ' + selector);
    },
    async fill(selector, value) {
      await page.wait(`(() => { const e = document.querySelector(${q(selector)}); if (!e || e.disabled) return false;
        const kind = e.tagName === 'SELECT' ? HTMLSelectElement : e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
        if (e.tagName === 'SELECT' && ![...e.options].some(o => o.value === ${q(value)})) return false;
        Object.getOwnPropertyDescriptor(kind.prototype, 'value').set.call(e, ${q(value)});
        e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true})); return true; })()`,
      'a fillable ' + selector);
    },
    async files(selector, paths) {
      await page.wait(`(() => { const e = document.querySelector(${q(selector)}); return !!e && !e.disabled; })()`, selector);
      const {root} = await send('DOM.getDocument');
      const {nodeId} = await send('DOM.querySelector', {nodeId: root.nodeId, selector});
      await send('DOM.setFileInputFiles', {nodeId, files: paths});
    },
    viewport: width => send('Emulation.setDeviceMetricsOverride',
      {width, height: width < 700 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 700}),
    async screenshot(path) {
      const {data} = await send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
      await writeFile(path, Buffer.from(data, 'base64'));
    },
    // What breaks the screen rules: sideways scrolling, text outside its button, controls under 44 px, text under 14 px.
    audit: () => evaluate(`(() => {
      const problems = [], name = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '')
        + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')
        + ' "' + (e.innerText || e.value || '').trim().slice(0, 30) + '"';
      const shown = e => { const s = getComputedStyle(e), r = e.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0' && r.width > 1 && r.height > 1
          && !e.closest('[hidden]'); };
      if (document.documentElement.scrollWidth > window.innerWidth) problems.push('sideways scroll: '
        + document.documentElement.scrollWidth + ' > ' + window.innerWidth);
      for (let e of document.querySelectorAll('button, input, select, textarea, a[href], label.pick')) {
        if (e.type === 'hidden' || e.matches('.pick input')) continue;
        if (e.type === 'checkbox' || e.type === 'radio') e = e.closest('label') ?? e;
        if (!shown(e)) continue;
        const r = e.getBoundingClientRect();
        if (r.height < 43.5 || r.width < 43.5) problems.push('small control ' + name(e) + ' '
          + Math.round(r.width) + 'x' + Math.round(r.height));
      }
      for (const e of document.querySelectorAll('button')) {
        const edge = e.getBoundingClientRect().right + 1;
        if (shown(e) && [...e.querySelectorAll('*')].some(part => part.getBoundingClientRect().right > edge)) {
          problems.push('text leaves its button ' + name(e));
        }
      }
      for (const e of document.body.querySelectorAll('*')) {
        if (e.tagName === 'STYLE' || e.tagName === 'SCRIPT' || e.tagName === 'OPTION') continue;
        if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !shown(e)) continue;
        const size = parseFloat(getComputedStyle(e).fontSize);
        if (size < 14) problems.push('small text ' + size + 'px ' + name(e));
      }
      return [...new Set(problems)];
    })()`),
    async close() {
      try { await Promise.race([send('Browser.close'), delay(3000)]); } catch {}
      socket.close();
      const force = setTimeout(() => chrome.kill('SIGKILL'), 5000);
      await exited;
      clearTimeout(force);
      await rm(profile, {recursive: true, force: true, maxRetries: 20, retryDelay: 200});
    },
  };
  return page;
}
