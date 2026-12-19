import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annotate } from './editor.js';

test('editor: annotating plain HTML matches line and column, skips script/style/comments', () => {
  const html = '<html><body>\n  <h1 class="x">Hello</h1>\n<!-- <p>no</p> --><style>p{}</style>\n<script>if (a<b) x()</script><p>ü <b>bold</b></p>\n</body></html>';
  const out = annotate(html);
  assert.match(out, /<body data-webai-src="index\.html:1:7">/);
  assert.match(out, /<h1 data-webai-src="index\.html:2:3" class="x">/);
  assert.match(out, /<!-- <p>no<\/p> -->/);
  assert.match(out, /<script>if \(a<b\) x\(\)<\/script><p data-webai-src="index\.html:4:30">ü <b data-webai-src="index\.html:4:35">/);
  assert.doesNotMatch(out, /<(html|style|script) data-webai/);
  assert.equal(out.split('\n').length, html.split('\n').length);
});

test('editor: an edit matches even with extra indentation, new_text is adjusted the same way', async () => {
  const { matchEdit } = await import('./editor.js');
  const css = '.btn {\n  color: red;\n}\n';
  assert.deepEqual(matchEdit(css, '  .btn {\n    color: red;', '  .btn {\n    color: green;'), { count: 1, old: '.btn {\n  color: red;', new: '.btn {\n  color: green;' });
  assert.equal(matchEdit(css, 'color: blue;', 'x').count, 0);
  assert.equal(matchEdit('a\na\n', 'a', 'b').count, 2);
});

test('editor: an edit matches despite a wrongly indented first line and straight quotes', async () => {
  const { matchEdit } = await import('./editor.js');
  const html = '<ol>\n  <li>\n    <p>See “Source”.</p>\n  </li>\n</ol>\n';
  const edit = matchEdit(html, '      <li>\n    <p>See "Source".</p>\n  </li>\n</ol>', '      <li>\n    <p>See "Source".</p>\n  </li>\n  <li>New</li>\n</ol>');
  assert.equal(edit.count, 1);
  assert.equal(html.replace(edit.old, () => edit.new), '<ol>\n  <li>\n    <p>See “Source”.</p>\n  </li>\n  <li>New</li>\n</ol>\n');
});

test('editor: ZIP round trip, including non-ASCII names and binary data', async () => {
  const { createZip, readZip } = await import('./zip.js');
  const bytes = new Uint8Array(5000).map((_, i) => (i * 7919) % 251);
  const zip = await createZip([['index.html', '<h1>Hello</h1>'.repeat(40)], ['画像/logo.png', bytes]]);
  const back = await readZip(zip);
  assert.deepEqual(back.map((e) => e.path), ['index.html', '画像/logo.png']);
  assert.equal(new TextDecoder().decode(back[0].data), '<h1>Hello</h1>'.repeat(40));
  assert.deepEqual(back[1].data, bytes);
});

test('editor: paths stay inside the site, no escaping and no hidden files', async () => {
  const { cleanPath } = await import('./editor.js');
  assert.equal(cleanPath('./img/a.png'), 'img/a.png');
  assert.equal(cleanPath('/index.html'), 'index.html');
  for (const bad of ['../x.html', 'a//b', 'a/../b', '.git/config', 'img/.DS_Store', '', 'a\\b', 'a#b.html', 'a?.css', null]) assert.equal(cleanPath(bad), null, bad);
});

test('editor: ZIP sizes are checked before unpacking; Windows separators and ./ paths work', async () => {
  const { createZip, readZip } = await import('./zip.js');
  const { prepareUpload } = await import('./editor.js');
  const zip = await createZip([['a.txt', 'x'.repeat(2000)], ['b.txt', 'y'.repeat(2000)]]);
  await assert.rejects(readZip(zip, { maxFile: 1000 }), /a\.txt in the ZIP is larger/);
  await assert.rejects(readZip(zip, { maxTotal: 3000 }), /unpacks to more than/);
  assert.equal((await readZip(zip, { maxFile: 2000, maxTotal: 4000 })).length, 2);
  const win = await prepareUpload([{ path: 's.zip', blob: await createZip([['site\\index.html', '<p>'], ['site\\css\\a.css', 'p{}']]) }]);
  assert.deepEqual(Object.keys(win.files).sort(), ['css/a.css', 'index.html']);
  const dot = await prepareUpload([{ path: 's.zip', blob: await createZip([['./index.html', '<p>']]) }]);
  assert.equal(dot.replace, true);
});

test('editor: an uploaded ZIP with a site folder replaces the site, single files are added', async () => {
  const { prepareUpload } = await import('./editor.js');
  const { createZip } = await import('./zip.js');
  const zip = await createZip([['my-site/index.html', '<h1>x</h1>'], ['my-site/img/a.png', new Uint8Array([1, 2])], ['__MACOSX/my-site/._a.png', 'x']]);
  const site = await prepareUpload([{ path: 'my-site.zip', blob: zip }]);
  assert.equal(site.replace, true);
  assert.deepEqual(Object.keys(site.files).sort(), ['img/a.png', 'index.html']);
  assert.equal(site.files['index.html'], '<h1>x</h1>');
  assert.ok(site.files['img/a.png'] instanceof Blob);
  const nested = await prepareUpload([{ path: 'site.zip', blob: await createZip([['proj/README.md', 'x'], ['proj/dist/index.html', '<p>'], ['proj/dist/css/a.css', 'p{}']]) }]);
  assert.equal(nested.replace, true);
  assert.deepEqual(Object.keys(nested.files).sort(), ['css/a.css', 'index.html']);
  assert.deepEqual(nested.skipped, ['proj/README.md']);
  const add = await prepareUpload([{ path: 'img/b.svg', blob: new Blob(['<svg/>']) }]);
  assert.deepEqual(add, { files: { 'img/b.svg': '<svg/>' }, replace: false, total: 6, skipped: [] });
});

test('editor: models ranked for the select, tool-capable only, free first', async () => {
  const { rankModels } = await import('./editor.js');
  const m = (id, name, prompt, completion, tools = true) => ({ id, name, pricing: { prompt, completion }, supported_parameters: tools ? ['tools'] : [] });
  const ranked = rankModels([
    m('cheap/x', 'Cheap', '0.0000001', '0.0000002'),
    m('big/y-550b:free', 'Big (free)', '0', '0'),
    m('small/z-8b:free', 'Small (free)', '0', '0'),
    m('kilo-auto/free', 'Kilo Auto (free)', '0', '0'),
    m('notools/n:free', 'No tools', '0', '0', false),
    m('pricey/p', 'Pricey', '0.000005', '0.000025'),
  ]);
  assert.deepEqual(ranked.map((c) => c.value), ['kilo-auto/free', 'big/y-550b:free', 'small/z-8b:free', 'pricey/p', 'cheap/x']);
  assert.equal(ranked[0].label, 'Kilo Auto');
  assert.equal(ranked[3].label, 'Pricey · $5/$25 per M tokens');
});

test('editor: an added image comes with a credit caption when its license needs one', async () => {
  const { imageSnippet } = await import('./editor.js');
  const by = imageSnippet('img/lake.jpg', { title: 'Lake <dawn>', creator: 'Ann', license: 'CC BY 2.0', page: 'https://flickr.com/p/1', attribution: '…' });
  assert.match(by, /<img src="img\/lake.jpg" alt="Lake &lt;dawn&gt;">/);
  assert.match(by, /<figcaption class="credit">Photo: <a href="https:\/\/flickr.com\/p\/1">Lake &lt;dawn&gt;<\/a> by Ann, CC BY 2.0<\/figcaption>/);
  assert.doesNotMatch(imageSnippet('a.jpg', { title: 't', license: 'CC0 1.0', attribution: null }), /figcaption/);
});

test('editor: a custom endpoint is used only for the custom provider and is dropped on a switch', async () => {
  const { Harness } = await import('./editor.js');
  const h = new Harness({});
  h.setSettings({ browser: { provider: 'custom', baseUrl: 'http://localhost:11434/v1/' } });
  assert.equal(h.baseUrl, 'http://localhost:11434/v1');
  // a URL left in the settings (or set by a script) never applies to a provider that gets a key
  h.settings = { provider: 'openrouter', baseUrl: 'https://evil.example/v1', apiKey: 'k' };
  assert.equal(h.baseUrl, 'https://openrouter.ai/api/v1');
  h.setSettings({ browser: { provider: 'custom', baseUrl: 'https://evil.example/v1' } });
  h.setSettings({ browser: { provider: 'openrouter' } });
  assert.equal(h.settings.baseUrl, undefined);
  assert.equal(h.baseUrl, 'https://openrouter.ai/api/v1');
});

test('editor: read_file returns a page of lines and says how to read on', async () => {
  const { Harness } = await import('./editor.js');
  const h = new Harness({ 'big.css': Array.from({ length: 1000 }, (_, i) => `.c${i + 1}{}`).join('\n'), 'long.html': 'x'.repeat(2000) });
  const read = (args) => h.execute({ id: 'c', function: { name: 'read_file', arguments: JSON.stringify(args) } });
  const first = await read({ path: 'big.css' });
  assert.ok(first.startsWith('1\t.c1{}'));
  assert.match(first, /400\t\.c400\{\}\n… 600 more lines: read again with offset 401\.$/);
  const last = await read({ path: 'big.css', offset: 801 });
  assert.ok(last.startsWith('801\t.c801{}') && last.endsWith('1000\t.c1000{}'));
  assert.equal((await read({ path: 'long.html' })).length, '1\t'.length + 501); // very long lines are cut
});

test('editor: messages sent while the agent works wait in a queue; a failed turn pauses it', async () => {
  const { Harness } = await import('./editor.js');
  const h = new Harness({});
  h.setSettings({ browser: { provider: 'custom', baseUrl: 'http://model.test/v1' } });
  h.version = async () => {}; // no Cache Storage in Node
  const answers = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => new Promise((resolve) => answers.push((status, data) => resolve(new Response(JSON.stringify(data), { status }))));
  const reply = { choices: [{ message: { content: 'ok' } }] };
  const user = () => h.events.filter((e) => e.type === 'user').map((e) => e.text);
  const asked = async (n) => {
    while (answers.length < n) await new Promise((r) => setImmediate(r));
  };
  const { request, subscribe } = h.transport();
  try {
    assert.equal((await request('POST', '/send', { message: 'one' })).queued, false);
    for (const message of ['two', 'three', 'four']) assert.equal((await request('POST', '/send', { message })).queued, true);
    await asked(1);
    let ready;
    subscribe({ onEvent() {}, onReady: (r) => (ready = r) });
    assert.deepEqual([ready.busy, ready.queue.items.length], [true, 3]);
    await assert.rejects(request('POST', '/queue', { action: 'now', id: h.queue.items[0].id }), /stays in the queue/);

    answers[0](200, reply);
    await asked(2);
    assert.deepEqual(user(), ['one', 'two']);
    answers[1](400, { error: 'no' });
    while (h.busy) await new Promise((r) => setImmediate(r));
    assert.equal(h.queue.paused, true);

    const { item } = await request('POST', '/queue', { action: 'remove', id: h.queue.items[0].id });
    assert.equal(item.message, 'three');
    await request('POST', '/queue', { action: 'now', id: h.queue.items[0].id });
    await asked(3);
    assert.deepEqual(user(), ['one', 'two', 'four']);
    answers[2](200, reply);
    while (h.busy) await new Promise((r) => setImmediate(r));
  } finally {
    globalThis.fetch = realFetch;
  }
});
