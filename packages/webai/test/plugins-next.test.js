import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, mock, test } from 'node:test';
import { DEFAULT_PORT, startSidecar, withWebai } from '../src/next/index.js';

const KEY = Symbol.for('@jantcz/webai/next');
const DEV = 'phase-development-server';

afterEach(async () => {
  mock.restoreAll();
  const cached = globalThis[KEY];
  delete globalThis[KEY];
  const v = cached ? await cached.catch(() => null /* a failed start is what some tests check */) : null;
  if (v) {
    v.webai.dispose();
    v.server.closeAllConnections();
    v.server.close();
  }
});

const log = () => mock.method(console, 'log', () => {});
const request = (port, url) =>
  new Promise((resolve, reject) => {
    http.get({ port, host: '127.0.0.1', path: url, agent: false }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    }).on('error', reject);
  });

test('outside next dev the config passes through untouched (object and function forms)', async () => {
  const cfg = { reactStrictMode: true };
  assert.equal(await withWebai(cfg)('phase-production-build', {}), cfg);
  assert.equal(await withWebai(async (phase, ctx) => ({ phase, ctx }))('phase-production-server', 7).then((c) => c.ctx), 7);
  assert.deepEqual(await withWebai()('phase-export', {}), {});
  assert.equal(globalThis[KEY], undefined);
  assert.equal(DEFAULT_PORT, 4399);
});

test('next dev: sidecar on 127.0.0.1 serves /__webai, the page gets its address through env', async () => {
  log();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'webai-next-'));
  const out = await withWebai({ a: 1, env: { MINE: 'x' } }, { port: 0, root })(DEV, {});
  assert.equal(out.a, 1);
  assert.equal(out.rewrites, undefined); // no rewrite: Next's proxy would hide the client's address
  const { server, base } = await globalThis[KEY];
  const port = server.address().port;
  assert.equal(base, `http://127.0.0.1:${port}/__webai`);
  assert.deepEqual(out.env, { MINE: 'x', WEBAI_BOOT_URL: `${base}/boot.js` });
  assert.equal(process.env.WEBAI_BOOT_URL, `${base}/boot.js`);
  assert.equal(await request(port, '/other'), 404);
  assert.equal(await request(port, '/__webai/boot.js'), 200); // loopback socket, Host 127.0.0.1
  assert.equal(console.log.mock.calls.length, 1);
  assert.match(console.log.mock.calls[0].arguments[0], /^\[webai\] /);
  // the second call reuses the sidecar
  const again = await startSidecar(port + 1, {});
  assert.equal(again.server, server);
});

test('sidecar: a port held by the same project is left to it; anything else is an error', async () => {
  log();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'webai-next-'));
  // "another process" of the same project: a sidecar for this root already listens
  const first = await startSidecar(0, { root });
  const port = first.server.address().port;
  const kept = globalThis[KEY];
  delete globalThis[KEY];
  try {
    const second = await startSidecar(port, { root });
    assert.deepEqual(second, { base: `http://127.0.0.1:${port}/__webai`, server: null, webai: null });
    delete globalThis[KEY];
    await assert.rejects(startSidecar(port, { root: fs.mkdtempSync(path.join(os.tmpdir(), 'webai-next-')) }), /Port \d+ is taken \(webai of another project\)/);
  } finally {
    delete globalThis[KEY];
    globalThis[KEY] = kept;
  }
  const blocker = net.createServer((c) => c.destroy());
  await new Promise((r) => blocker.listen(0, '127.0.0.1', r));
  try {
    delete globalThis[KEY];
    await assert.rejects(startSidecar(blocker.address().port, { root }), /another program/);
  } finally {
    blocker.close();
    delete globalThis[KEY];
    globalThis[KEY] = kept;
  }
});

test('sidecar: other server errors reject', async () => {
  mock.method(http, 'createServer', () => {
    const s = new EventEmitter();
    s.listen = () => setImmediate(() => s.emit('error', Object.assign(new Error('denied'), { code: 'EACCES' })));
    return s;
  });
  await assert.rejects(startSidecar(1, {}), /denied/);
});

test('default sidecar port is 4399 (server faked, nothing is bound)', async () => {
  log();
  const listened = [];
  mock.method(http, 'createServer', () => ({
    once() {},
    unref() {},
    closeAllConnections() {},
    close() {},
    listen(port, host, cb) {
      listened.push([port, host]);
      setImmediate(cb);
    },
    address: () => ({ port: 4399 }),
  }));
  const out = await withWebai({}, { root: fs.mkdtempSync(path.join(os.tmpdir(), 'webai-next-')) })(DEV, {});
  assert.deepEqual(listened, [[4399, '127.0.0.1']]);
  assert.equal(out.env.WEBAI_BOOT_URL, 'http://127.0.0.1:4399/__webai/boot.js');
});
