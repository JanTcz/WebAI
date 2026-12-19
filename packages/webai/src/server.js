import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { callTool } from './mcp/tools.js';
import { PageHub } from './pages.js';
import { sameSecret } from './secret.js';

export const BASE = '/__webai';
export const BRIDGE_TOKEN_FILE = 'bridge-token';

const PING_MS = 15000;

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * The overlay's HTTP API. The endpoints run an agent with write access to the
 * sources, so they are protected by:
 * - a token from the injected script,
 * - Origin/Sec-Fetch-Site against requests from foreign pages,
 * - Host against DNS rebinding (a foreign domain pointed at 127.0.0.1),
 * - client address: this machine only, even when `astro dev --host` exposes the site to the network.
 *
 * `allowRemote` lets other machines in (a dev server in a container: the
 * browser comes in over the Docker network); Host must still be a name of this
 * machine, an IP address or one of `allowedHosts`, since rebinding needs a DNS name.
 * `crossOrigin`: the page is on another port of this machine (Next.js, whose
 * proxy can't pass on the browser's address): CORS for loopback pages only.
 */
export function createMiddleware(session, token, { allowRemote = false, crossOrigin = false, allowedHosts = [], mcpToken = null } = {}) {
  const api = createApi(session);
  return (req, res, next) => {
    const route = routeOf(req);
    if (route == null) return next();
    // MCP tools: a local process (not a page) with its own token.
    if (route.startsWith('/mcp/')) return toolAllowed(req, mcpToken) ? api(req, res, route) : json(res, 403, { error: 'forbidden' });
    if (!browserAllowed(req, token, { allowRemote, crossOrigin, allowedHosts })) return json(res, 403, { error: 'forbidden' });
    return api(req, res, route);
  };
}

/**
 * Variant for a dev server in a container: checks the browser like
 * `createMiddleware`, but forwards the request to the bridge on the host, where the agents run.
 * The bridge token is read on every request so it survives a bridge restart.
 */
export function createProxyMiddleware({ token, bridge, root, stateDir, allowRemote = true, allowedHosts = [] }) {
  const tokenFile = path.resolve(root, stateDir, BRIDGE_TOKEN_FILE);
  const down = `The agent bridge on the host is not responding (${bridge}). Start it on the host: npx @jantcz/webai bridge`;
  return (req, res, next) => {
    const route = routeOf(req);
    if (route == null) return next();
    if (!browserAllowed(req, token, { allowRemote, allowedHosts })) return json(res, 403, { error: 'forbidden' });

    let bridgeToken;
    try {
      bridgeToken = fs.readFileSync(tokenFile, 'utf8').trim();
    } catch {
      return json(res, 502, { error: `${down} (missing ${path.relative(root, tokenFile)})` });
    }
    const url = new URL(BASE + route + new URL(req.url, 'http://x').search, bridge);
    const headers = { 'x-webai-token': bridgeToken };
    for (const h of ['content-type', 'content-length', 'last-event-id']) if (req.headers[h]) headers[h] = req.headers[h];

    const upstream = http.request(url, { method: req.method, headers }, (up) => {
      if (up.statusCode === 403) {
        up.resume();
        return json(res, 502, { error: 'The bridge rejected the token. Is it running for this project (--root)?' });
      }
      res.writeHead(up.statusCode, up.headers);
      // The bridge going away mid-stream (SSE) must end the browser's response too.
      up.on('aborted', () => res.destroy());
      up.pipe(res);
    });
    upstream.on('error', () => res.headersSent ? res.end() : json(res, 502, { error: down }));
    // SSE: when the browser leaves, close the bridge connection too.
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  };
}

/** Bridge on the host: called only by the dev server (not the browser), with a token. */
export function createBridgeHandler(session, token, describe) {
  const api = createApi(session);
  return (req, res) => {
    const route = routeOf(req);
    if (route == null) return json(res, 404, { error: 'not found' });
    // No token: the dev server only reports to the terminal what the bridge offers.
    if (route === '/health' && req.method === 'GET') return json(res, 200, { agents: describe() });
    // Browsers send Origin, the dev server doesn't: no direct access from web pages.
    if (req.headers.origin || !sameSecret(req.headers['x-webai-token'], token)) return json(res, 403, { error: 'forbidden' });
    return api(req, res, route);
  };
}

function createApi(session) {
  return async (req, res, route) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && route === '/state') return json(res, 200, session.snapshot());
      if (req.method === 'GET' && route === '/events') {
        // After a drop EventSource sends Last-Event-ID, the `since` query stays the original.
        const since = Math.max(Number(url.searchParams.get('since') ?? 0), Number(req.headers['last-event-id'] ?? 0));
        return events(req, res, session, since, url.searchParams.get('tab'));
      }
      if (req.method === 'POST' && route === '/send') {
        const body = await readJson(req);
        if (typeof body.message !== 'string' || !body.message.trim()) return json(res, 400, { error: 'Empty message.' });
        return json(res, 202, { ok: true, queued: session.send(body) });
      }
      if (req.method === 'POST' && route === '/queue') {
        const { action, id } = await readJson(req);
        if (action === 'resume') session.queue.resume();
        else if (action === 'remove') return json(res, 200, { item: session.unqueue(id) });
        else if (action === 'now') session.sendNow(id);
        else return json(res, 400, { error: 'action is resume, remove or now.' });
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && route === '/settings') {
        return json(res, 200, { settings: session.setSettings(await readJson(req)) });
      }
      if (req.method === 'POST' && route === '/permission') {
        const { id, allow, always } = await readJson(req);
        if (typeof id !== 'string' || typeof allow !== 'boolean') return json(res, 400, { error: 'id is the request, allow is true or false.' });
        session.answerPermission(id, allow, always === true);
        return json(res, 200, { ok: true });
      }
      // What the overlay reports about its page, and its answers to MCP tool commands (see pages.js).
      if (req.method === 'POST' && route.startsWith('/page/')) {
        const body = await readJson(req);
        const pages = session.pages;
        if (route === '/page/hello') pages.hello(body);
        else if (route === '/page/log') pages.log(body.tab, body.entries);
        else if (route === '/page/selection') pages.selection(body.tab, body.element, body.page);
        else if (route === '/page/focus') pages.focus(body.tab);
        else if (route === '/page/result') return json(res, 200, { ok: pages.result(body.tab, body) });
        else return json(res, 404, { error: 'not found' });
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && route === '/mcp/call') {
        const { tool, args } = await readJson(req);
        return json(res, 200, { result: await callTool(session, tool, args) });
      }
      if (req.method === 'POST' && route === '/stop') return json(res, 200, { stopped: session.stop() });
      if (req.method === 'GET' && route === '/history') return json(res, 200, session.history.list());
      if (req.method === 'POST' && route === '/history/restore') {
        const { index } = await readJson(req);
        if (!Number.isInteger(index)) return json(res, 400, { error: 'index is a version number.' });
        return json(res, 200, session.restoreVersion(index));
      }
      if (req.method === 'POST' && route === '/reset') {
        session.reset();
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'not found' });
    } catch (err) {
      return json(res, err.status ?? (err instanceof BadRequest ? 400 : 500), { error: err.message });
    }
  };
}

export function routeOf(req) {
  const { pathname } = new URL(req.url, 'http://localhost');
  return pathname.startsWith(BASE + '/') ? pathname.slice(BASE.length) : null;
}

/** A tool call: this machine only, token, and not from a page (browsers always send Origin or Sec-Fetch-Site). */
function toolAllowed(req, token) {
  return !!token && isLoopback(req.socket.remoteAddress)
    && !req.headers.origin && !req.headers['sec-fetch-site']
    && sameSecret(req.headers['x-webai-token'], token);
}

export function browserAllowed(req, token, opts) {
  const url = new URL(req.url, 'http://localhost');
  return pageAllowed(req, opts) && sameSecret(req.headers['x-webai-token'] ?? url.searchParams.get('token'), token);
}

/**
 * Whether a request may come from the page in the browser: this machine (unless
 * `allowRemote`) and the same origin (`crossOrigin`: a loopback page on another
 * port). Also guards the script that carries the token.
 */
export function pageAllowed(req, { allowRemote = false, crossOrigin = false, allowedHosts = [] } = {}) {
  const host = req.headers.host;
  const name = hostname(host);
  if (crossOrigin) {
    if (!isLoopback(req.socket.remoteAddress) || !LOOPBACK.has(name)) return false;
    return loopbackOrigin(req);
  }
  if (!allowRemote && !(isLoopback(req.socket.remoteAddress) && LOOPBACK.has(name))) return false;
  // DNS rebinding needs a DNS name: a name of this machine, an IP address or an allowed host is fine.
  if (allowRemote && !(LOOPBACK.has(name) || net.isIP(name.replace(/^\[|\]$/g, '')) || allowedHosts.includes(name))) return false;
  return sameOrigin(req, host);
}

/**
 * A page on this machine (any port). Sec-Fetch-Site doesn't help here: `localhost`
 * and `127.0.0.1` are different sites to a browser, so a page on one calling the
 * other is `cross-site`. The Origin header, which a page can't forge, decides.
 */
export function loopbackOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return req.method === 'GET';
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && LOOPBACK.has(url.hostname);
  } catch {
    return false;
  }
}

function isLoopback(addr = '') {
  return addr === '::1' || addr.startsWith('127.') || addr.startsWith('::ffff:127.');
}

function hostname(host = '') {
  try {
    return new URL(`http://${host}`).hostname;
  } catch {
    return '';
  }
}

// Another port on localhost is `same-site`, not `same-origin`: neither may read the token.
function sameOrigin(req, host) {
  if (['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) return false;
  const origin = req.headers.origin;
  if (!origin) return req.method === 'GET';
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function events(req, res, session, since, tab) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    // no-transform: proxies in between (Next.js rewrites) must not gzip and so buffer the stream.
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
    Connection: 'keep-alive',
  });
  const write = (ev) => res.write(`id: ${ev.seq}\ndata: ${JSON.stringify(ev)}\n\n`);
  for (const ev of session.events) if (ev.seq > since) write(ev);
  res.write(`event: ready\ndata: ${JSON.stringify({ busy: session.busy, queue: session.queue.view() })}\n\n`);
  const unsubscribe = session.subscribe(write);
  // The same stream carries the commands MCP tools send to this page, so a tab holds one connection.
  const detach = PageHub.validId(tab)
    ? session.pages.attach(tab, (cmd) => res.write(`event: command\ndata: ${JSON.stringify(cmd)}\n\n`))
    : null;
  // The comment keeps proxies awake; the named event lets the panel see the connection is alive.
  const ping = setInterval(() => res.write(`: ping\nevent: ping\ndata: ${JSON.stringify({ busy: session.busy })}\n\n`), PING_MS);
  req.on('close', () => {
    clearInterval(ping);
    unsubscribe();
    detach?.();
  });
}

export function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

class BadRequest extends Error {}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new BadRequest('Request is too large.');
  }
  let body;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    throw new BadRequest('Request body is not valid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequest('Expected a JSON object.');
  return body;
}
