import test from 'node:test';
import assert from 'node:assert/strict';
import { createSubscribeHandler } from '../api/subscribe.js';

function response() {
  return { headers: {}, statusCode: 0, body: null,
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}
const headers = { origin: 'https://bocmi.example', host: 'bocmi.example', 'content-type': 'application/json' };

test('avisa al responsable sin dar de alta automáticamente al solicitante', async () => {
  const sent = [], keys = new Map();
  const handler = createSubscribeHandler({
    env: { BOCM_MAIL_FROM: 'owner@example.com', GOOGLE_APP_PASSWORD: 'app-password' },
    send: async email => sent.push(email), get: async key => keys.get(key),
    set: async (key, value) => keys.set(key, value)
  });
  const request = { method: 'POST', headers, body: { email: ' Reader@example.com ', consent: true, website: '' } };
  const first = response();
  await handler(request, first);
  assert.equal(first.statusCode, 200);
  assert.deepEqual(sent, ['reader@example.com']);
  const second = response();
  await handler(request, second);
  assert.equal(second.statusCode, 429);
  assert.equal(sent.length, 1);
});

test('no muestra el formulario sin SMTP y rechaza solicitudes sin consentimiento', async () => {
  const inactive = createSubscribeHandler({ env: {} });
  const check = response();
  await inactive({ method: 'GET', headers }, check);
  assert.deepEqual(check.body, { enabled: false });
  const active = createSubscribeHandler({ env: { BOCM_MAIL_FROM: 'owner@example.com', GOOGLE_APP_PASSWORD: 'password' },
    send: async () => { throw new Error('No debe enviar'); } });
  const rejected = response();
  await active({ method: 'POST', headers, body: { email: 'reader@example.com', consent: false } }, rejected);
  assert.equal(rejected.statusCode, 400);
});
