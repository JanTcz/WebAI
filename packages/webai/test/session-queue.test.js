import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { AgentSession } from '../src/session.js';
import { adapter, cleanup, collect, make, msg, next, settled } from './session-helpers.js';

after(cleanup);

/** Waits until a file named `go` appears, then finishes (with an error for a prompt containing FAIL). */
const GATED = `const fs=require('fs'); out({type:'text',text:'ready'});
  const t=setInterval(()=>{ if(!fs.existsSync('go')) return; clearInterval(t);
    const ok=!process.argv[1].includes('FAIL'); out({type:'done',ok,error:ok?undefined:'failed'}); },10);`;
const open = (root) => fs.writeFileSync(path.join(root, 'go'), '');
const texts = (evs) => evs.filter((e) => e.type === 'user').map((e) => e.text);
/** Resolves once the queue is empty and the last turn is over. */
const idle = async (s) => {
  while (s.busy || s.queue.items.length) await new Promise((r) => setTimeout(r, 5));
};

test('queue: messages sent during a turn run one after another, each as its own version', async () => {
  const { s, root } = make({ fake: adapter(GATED + `require('fs').writeFileSync('page.html', process.argv[1]);`) });
  const evs = collect(s);
  assert.equal(s.send(msg('one')), false);
  assert.equal(s.send({ message: 'two', element: { src: 'a.astro:1:1', html: '<p>' } }), true);
  s.send({ message: 'three', element: { selector: 'h1' } });
  assert.deepEqual(s.queue.view().items.map(({ text, where }) => [text, where]), [['two', 'a.astro:1:1'], ['three', 'h1']]);
  open(root);
  await idle(s);
  assert.deepEqual(texts(evs), ['one', 'two', 'three']);
  assert.match(fs.readFileSync(path.join(root, 'page.html'), 'utf8'), /three/);
  assert.deepEqual(s.history.list().versions.slice(-3).map((v) => v.label), ['one', 'two', 'three']);
  assert.equal(s.events.some((e) => e.type === 'queue'), false, 'the history holds no queue states');
});

test('queue: a failed turn pauses it, Continue goes on', async () => {
  const { s, root } = make({ fake: adapter(GATED) });
  const evs = collect(s);
  s.send(msg('FAIL'));
  s.send(msg('two'));
  open(root);
  await settled(s);
  assert.equal(s.queue.paused, true);
  assert.deepEqual(texts(evs), ['FAIL']);
  s.queue.resume();
  await idle(s);
  assert.deepEqual(texts(evs), ['FAIL', 'two']);
});

test('queue: Stop pauses what was waiting; a message sent after Stop runs when the agent has exited', async () => {
  for (const waiting of [true, false]) {
    const { s, root } = make({ fake: adapter(GATED) });
    const evs = collect(s);
    const ready = next(s, 'text');
    s.send(msg('one'));
    await ready;
    if (waiting) s.send(msg('two'));
    s.stop();
    if (!waiting) s.send(msg('after stop'));
    open(root);
    if (waiting) {
      await settled(s);
      assert.equal(s.queue.paused, true);
      assert.deepEqual(texts(evs), ['one']);
    } else {
      await idle(s);
      assert.deepEqual(texts(evs), ['one', 'after stop']);
    }
  }
});

test('queue: a message can be taken out, sent out of turn when idle, and New empties the queue', async () => {
  const { s, root } = make({ fake: adapter(GATED) });
  const evs = collect(s);
  s.send(msg('FAIL'));
  for (const m of ['two', 'three', 'four']) s.send(msg(m));
  const [two, three] = s.queue.items;
  assert.throws(() => s.sendNow(two.id), { status: 409 }); // this agent reads no messages during a turn
  assert.equal(s.unqueue(two.id).message, 'two');
  assert.throws(() => s.unqueue(two.id), { status: 404 });
  open(root);
  await settled(s);
  s.sendNow(three.id);
  await settled(s);
  assert.deepEqual(texts(evs), ['FAIL', 'three']);
  assert.equal(s.queue.paused, true, 'the rest still waits for Continue');
  s.reset();
  assert.deepEqual(s.queue.view(), { paused: false, items: [] });
});

test('queue: it has a limit, and survives a server restart paused', async () => {
  const { s, root } = make({ fake: adapter(GATED) });
  s.send(msg('one'));
  for (let i = 0; i < 20; i++) s.send(msg(`m${i}`));
  assert.throws(() => s.send(msg('too many')), { status: 409 });
  const closed = new Promise((r) => s.proc.once('close', r));
  s.dispose();
  await closed;
  assert.equal(s.busy, false, 'nothing starts after the shutdown');
  const again = new AgentSession({ root, agents: { fake: adapter(GATED) }, stateDir: '.webai' });
  assert.equal(again.queue.items.length, 20);
  assert.equal(again.queue.paused, true);
  again.dispose();
});

test('queue: a message that cannot start is reported, the server goes on', async () => {
  const { s, root } = make({ fake: adapter(GATED) });
  s.send(msg('one'));
  s.send(msg('a\0b')); // spawn refuses an argument with a null byte
  open(root);
  await idle(s);
  assert.match(s.events.at(-1).error, /null bytes/);
});

/** Reads messages from stdin during the turn; `late`: confirms the second one only after its first answer. */
const steerable = (late) => {
  const script = `let n=0; require('readline').createInterface({input:process.stdin}).on('line',(l)=>{
    const m=JSON.parse(l); if(m.mode!==undefined) return out({type:'text',text:'mode '+m.mode});
    n++;
    if(n===1) return out({type:'ack'},{type:'text',text:'ready'});
    if(${late}) out({type:'done',ok:true,error:'early'});
    out({type:'ack'},{type:'text',text:'read '+m.prompt.includes('more')},{type:'done',ok:true}); }).on('close',()=>process.exit(0));`;
  return adapter(script, {
    steer: true,
    settings: { permission: [{ value: '', label: 'Edits' }, { value: 'plan', label: 'Plan only' }] },
    setMode: (mode) => JSON.stringify({ mode }) + '\n',
    command: () => ({ ...adapter(script).command(), stdin: true, interactive: true, input: (prompt) => JSON.stringify({ prompt }) + '\n' }),
  });
};

test('queue: "send now" puts the message into the running turn, which ends only once it is answered', async () => {
  for (const late of [false, true]) {
    const { s } = make({ fake: steerable(late) });
    const evs = collect(s);
    const ready = next(s, 'text');
    s.send(msg('one'));
    await ready;
    s.send(msg('more'));
    s.sendNow(s.queue.items[0].id);
    await settled(s);
    assert.ok(evs.some((e) => e.type === 'user' && e.text === 'more' && e.steer));
    assert.ok(evs.some((e) => e.text === 'read true'));
    assert.deepEqual(evs.filter((e) => e.type === 'done').map((e) => [e.ok, e.error]), [[true, undefined]]);
  }
});

test('permissions: a change reaches the running agent at once, others from the next message', async () => {
  const { s } = make({ fake: steerable(false) });
  const evs = collect(s);
  let ready = next(s, 'text');
  s.send(msg());
  await ready;
  const changed = next(s, 'text');
  s.setSettings({ fake: { permission: 'plan' } });
  assert.equal((await changed).text, 'mode plan');
  assert.equal(evs.findLast((e) => e.type === 'status').text, 'Permissions: Plan only');
  s.stop();
  await settled(s);

  const { command } = adapter(GATED);
  const m = make({ fake: { ...steerable(false), command, setMode: undefined } });
  ready = next(m.s, 'text');
  m.s.send(msg());
  await ready;
  m.s.setSettings({ fake: { permission: 'plan' } });
  assert.equal(m.s.events.at(-1).text, 'Permissions: Plan only (from the next message)');
  m.s.stop();
  await settled(m.s);
  assert.equal(m.s.events.at(-1).error, 'Stopped.');
  m.s.setSettings({ fake: { permission: '' } });
  assert.equal(m.s.events.at(-1).text, 'Permissions: Edits');
});

test('session: a turn the agent ends with its own error after Stop says Stopped.', async () => {
  const { s } = make({ fake: adapter(`process.on('SIGINT',()=>{ out({type:'done',ok:false,error:'error_during_execution'}); process.exit(0); });
    out({type:'text',text:'ready'}); setInterval(()=>{},1000)`) });
  const ready = next(s, 'text');
  s.send(msg());
  await ready;
  const done = next(s, 'done');
  s.stop();
  assert.equal((await done).error, 'Stopped.');
  await settled(s);
});

test('permissions: "allow in this conversation" is kept for later messages until New', async () => {
  const given = [];
  const script = `let n=0; require('readline').createInterface({input:process.stdin}).on('line',()=>{ n++;
    if(n<3) out({type:'permission',id:'R'+n,name:'Bash',rules:n===1?['Bash(ls *)']:undefined}); else out({type:'done',ok:true}); }).on('close',()=>process.exit(0));`;
  const a = adapter(script, {
    command: ({ rules }) => (given.push(rules), { ...adapter(script).command(), stdin: true, interactive: true, input: () => 'x\n' }),
    answer: () => 'a\n',
  });
  const { s } = make({ fake: a });
  const evs = collect(s);
  let asked = next(s, 'permission');
  s.send(msg());
  await asked;
  asked = next(s, 'permission');
  s.answerPermission('R1', true, true);
  await asked;
  s.answerPermission('R2', true, true); // nothing was suggested: allowed once
  await settled(s);
  assert.deepEqual(evs.filter((e) => e.type === 'permission-answer').map((e) => e.always), [true, undefined]);
  s.send(msg());
  assert.deepEqual(given, [[], ['Bash(ls *)']]);
  s.reset();
  assert.equal(s.current.rules, undefined);
});
