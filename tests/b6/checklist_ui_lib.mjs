// Shared by the Chrome tests of the Checklist screens: the world of checklist_lib (the built application, sample
// people and vehicles, one test clock, PostgreSQL) and a real Chrome on it, used as a person would use it.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {openBrowser, until} from './browser.mjs';
import {world} from './checklist_lib.mjs';

export const quote = JSON.stringify;

export async function screens(tag, start) {
  const app = await world(tag, start);
  const page = await openBrowser();
  await page.send('Network.enable');
  await page.goto(app.server.base);
  const value = selector => page.evaluate(`document.querySelector(${quote(selector)})?.value ?? null`);
  const count = selector => page.evaluate(`document.querySelectorAll(${quote(selector)}).length`);
  // Everything already received by the page is handled before the screen is looked at.
  const settled = () => page.evaluate(`fetch('/health/live').then(r => r.text())
    .then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))`);
  const focused = selector => page.wait(`document.activeElement?.matches(${quote(selector)}) ?? false`, 'focus on ' + selector);

  async function signIn(member) {
    await page.wait(`!!document.querySelector('#login')`, 'the sign-in screen');
    await page.fill('#site', member[0]);
    await page.fill('#username', member);
    await page.fill('#password', app.passwords[member]);
    await page.click('#login');
    await page.wait(`document.querySelector('#app-user')?.innerText.startsWith(${quote(member + ' ')})`, member + ' signed in');
  }
  async function signOut() {
    await page.click('#app-logout');
    await page.wait(`!!document.querySelector('#login')`, 'the sign-in screen');
  }
  const open = async menu => {
    await page.click(`[data-menu="${menu}"]`);
    await page.wait(`!!document.querySelector('[data-menu="${menu}"][aria-current]')`, menu);
  };
  // Operator: the Checklist with one vehicle's form on screen.
  async function vehicle(code) {
    await open('checklist');
    await page.click(`[data-vehicle="${code}"]`);
    await page.wait(`!!document.querySelector('#cl-at')?.value && document.querySelector('#cl-detail h2')
      .innerText.startsWith(${quote(code + ' ')})`, 'the form of ' + code);
  }
  // Fills the reading and answers every required question; `answers` replaces some of them by question id.
  async function fill(meter, answers = {}) {
    await page.fill('#cl-meter', meter);
    const all = {Q1: 'Đạt', Q2: 'Đạt', Q3: 'Đạt', Q4: 'Đạt', ...answers};
    for (const [id, text] of Object.entries(all)) if (await page.has('#cl-q-' + id)) await page.fill('#cl-q-' + id, text);
  }
  async function send() {
    await page.click('#cl-review');
    await page.click('#cl-send');
    await page.wait(`!!document.querySelector('#cl-receipt')`, 'the receipt');
  }
  // Manager: one part of Giờ máy for a vehicle.
  async function hours(code, part) {
    if (!await page.has('[data-menu="hours"][aria-current]')) await open('hours');
    await page.click(`[data-part="${part}"]`);
    if (part === 'form') return page.wait(`!!document.querySelector('#hr-publish')`, 'the form editor');
    if (code) await page.click(`[data-car="${code}"]`);
    await page.wait(`document.querySelector('#hr-detail h2')?.innerText.startsWith(${quote((code ?? '') + ' ')})
      && !document.querySelector('#hr-detail').innerText.includes('Đang tải')
      && !document.querySelector('#hr-range:disabled')`, `${part} of ${code}`);
  }

  // The screen rules at both widths, and a picture of each when SHOTS names a folder.
  async function shot(name) {
    for (const width of [390, 1200]) {
      await page.viewport(width);
      await settled();
      if (process.env.SHOTS) await page.screenshot(join(process.env.SHOTS, `${name}-${width}.png`));
      assert.deepEqual(await page.audit(), [], `${name} at ${width} px`);
    }
  }

  // Intercepts matching requests. The answer for each one: 'pass', 'fail' (the answer or the request is lost),
  // 'busy' (the server's 503), or anything else to keep it until released.
  async function hold(patterns, answer = () => 'keep') {
    const held = [], seen = [];
    page.on('Fetch.requestPaused', async paused => {
      seen.push(paused.request);
      const what = answer(paused);
      const go = paused.responseStatusCode ? 'Fetch.continueResponse' : 'Fetch.continueRequest';
      if (what === 'pass') return page.send(go, {requestId: paused.requestId});
      if (what === 'fail') return page.send('Fetch.failRequest', {requestId: paused.requestId, errorReason: 'Failed'});
      if (what === 'busy') {
        return page.send('Fetch.fulfillRequest', {requestId: paused.requestId, responseCode: 503,
          body: Buffer.from('{"code":"BUSY"}').toString('base64')});
      }
      held.push(paused);
    });
    await page.send('Fetch.enable', {patterns});
    return {
      seen,
      next: () => until(() => held.shift(), 'a held request'),
      release: paused => page.send(paused.responseStatusCode ? 'Fetch.continueResponse' : 'Fetch.continueRequest',
        {requestId: paused.requestId}),
      end: () => page.send('Fetch.disable'),
    };
  }

  const keys = {Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowDown: 40};
  async function press(key, shift = false) {
    const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined;
    const event = {key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: keys[key], modifiers: shift ? 8 : 0};
    await page.send('Input.dispatchKeyEvent', {type: text ? 'keyDown' : 'rawKeyDown', ...event,
      ...(text && {text, unmodifiedText: text})});
    await page.send('Input.dispatchKeyEvent', {type: 'keyUp', ...event});
  }
  // Tab until the control has the focus, as a person without a mouse would.
  async function tabTo(selector, shift = false) {
    for (let presses = 0; presses < 120; presses++) {
      if (await page.evaluate(`document.activeElement?.matches(${quote(selector)}) ?? false`)) return;
      await press('Tab', shift);
    }
    assert.fail('the keyboard does not reach ' + selector);
  }
  const type = text => page.send('Input.insertText', {text});

  return {app, page, value, count, settled, focused, signIn, signOut, open, vehicle, fill, send, hours, shot, hold,
    press, tabTo, type,
    close: async () => { await page.close(); await app.close(); }};
}
