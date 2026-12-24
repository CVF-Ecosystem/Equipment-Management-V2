// Uses a running trial application as a person would: sign in, send pictures, report, assign and close.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {jpeg, png} from './data.mjs';
import {accounts} from './lib.mjs';

export async function call(names, path, {token, body, form, method} = {}) {
  const response = await fetch(names.base + path, {method: method ?? (body || form ? 'POST' : 'GET'),
    body: form ?? (body && JSON.stringify(body)), headers: {...(body && {'Content-Type': 'application/json'}),
      ...(token && {Authorization: 'Bearer ' + token}), ...((body || form) && {'Idempotency-Key': randomBytes(8).toString('hex')})}});
  return response;
}

export async function json(names, path, options) {
  const response = await call(names, path, options);
  assert.ok(response.ok, `${path} ${response.status}`);
  return response.json();
}

export const signIn = async (names, member, password = accounts(names).passwords[member]) =>
  (await json(names, 'v2/login', {body: {site: member[0], username: member, password}})).token;

export async function upload(names, token, kind, shade = 1) {
  const form = new FormData();
  form.append('file', new Blob([kind === 'jpg' ? jpeg() : png(shade)], {type: kind === 'jpg' ? 'image/jpeg' : 'image/png'}),
    'anh.' + kind);
  return (await json(names, kind === 'jpg' ? 'v2/photos' : 'v1/photos', {token, form})).id;
}

export async function report(names, token, photos = []) {
  const {items} = await json(names, 'v1/equipment', {token});
  return json(names, 'v1/repairs', {token, body: {equipmentId: items[0].id, description: 'Đèn báo lỗi', attachmentIds: photos}});
}

// A reported ticket with a PNG, an assigned one with a JPEG, and a picture still in a draft.
export async function sample(names) {
  const operator = await signIn(names, 'A-NV11'), manager = await signIn(names, 'A-M'), tech = await signIn(names, 'A-NV13');
  const pictured = await upload(names, operator, 'png', 1), camera = await upload(names, operator, 'jpg');
  await report(names, operator, [pictured]);
  const assigned = await report(names, operator, [camera]);
  await json(names, `v1/repairs/${assigned.id}/assign`, {token: manager, body: {version: 1, assignee: 'A-NV13'}});
  const draft = await upload(names, operator, 'png', 2);
  return {operator, manager, tech, assigned: assigned.id, pictured, camera, draft};
}
