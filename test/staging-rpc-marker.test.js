const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
// Staging harness - the page's own call marker (joint review PJ11).
//
// The walkthrough's idle() used to wait only for the shell's "calls in
// flight" count to read 0. The shell counts a call when the page's message
// reaches it and clears the count before the answer reaches the page, so
// straight after a click, or on a busy machine, idle() could return before
// the call was counted, or before the page had shown the answer, and a check
// read the screen too early (a stale-tab refusal dialog not yet shown).
// gsr-shim.js now marks, on the page's own <html>, how many calls it has
// sent and how many have been answered with their handler run to the end;
// idle() also waits until the two agree. This test pins the marker.
//
//   node test/staging-rpc-marker.test.js

const fs = require('fs');
const vm = require('vm');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const SHIM = fs.readFileSync(SCEMS_REPO_ROOT_ + '/staging/client/gsr-shim.js', 'utf8');

function page() {
  const attrs = {};
  const posted = [];
  const listeners = [];
  const parent = { postMessage: m => posted.push(m) };
  const win = {
    __STG_FUNCS__: ['approveSignoffV1', 'refreshV1'],
    parent: parent,
    console: { error: () => {} },
    addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn); },
    setTimeout: (fn) => fn()
  };
  win.window = win;
  win.document = { documentElement: {
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: k => (k in attrs ? attrs[k] : null)
  } };
  vm.createContext(win);
  vm.runInContext(SHIM, win);
  const mark = () => ({ sent: attrs['data-stg-sent'] || null, answered: attrs['data-stg-answered'] || null });
  const answer = (id, ok, value, error) => {
    listeners.forEach(fn => fn({ source: parent, data: { stg: 'rpc-result', id: id, fn: 'x', ok: ok, value: value, error: error } }));
  };
  return { win, posted, mark, answer };
}

section('A call is marked as sent the moment the page makes it');
{
  const p = page();
  p.win.google.script.run.withSuccessHandler(() => {}).approveSignoffV1(5, 'why');
  ok(p.posted.length === 1, 'the call is posted to the shell');
  ok(p.mark().sent === '1', 'sent reads 1 straight away, before the shell has seen the message');
  ok(p.mark().answered === '0', 'answered reads 0 until the answer has been handled');
}

section('Answered only once the handler has run to the end');
{
  const p = page();
  let seenInHandler = null;
  p.win.google.script.run.withFailureHandler(() => { seenInHandler = p.mark(); }).approveSignoffV1(5, 'why');
  p.answer(p.posted[0].id, false, null, { name: 'Error', message: 'That row is RECORDED, not OPEN.' });
  ok(seenInHandler && seenInHandler.sent === '1' && seenInHandler.answered === '0',
     'while the failure handler runs (an alert in it still open), the call is not yet answered');
  ok(p.mark().sent === '1' && p.mark().answered === '1', 'after it, sent and answered agree');
}

section('A call made from inside a handler keeps the page busy until it too is answered');
{
  const p = page();
  p.win.google.script.run.withFailureHandler(() => {
    p.win.google.script.run.withSuccessHandler(() => {}).refreshV1();   // the desk read again
  }).approveSignoffV1(5, 'why');
  p.answer(p.posted[0].id, false, null, { message: 'refused' });
  ok(p.mark().sent === '2' && p.mark().answered === '1', 'after the first answer: 2 sent, 1 answered');
  p.answer(p.posted[1].id, true, { ok: true });
  ok(p.mark().sent === '2' && p.mark().answered === '2', 'after the second: 2 and 2');
}

section('A handler that throws still counts as answered, and its error is not swallowed');
{
  const p = page();
  p.win.google.script.run.withSuccessHandler(() => { throw new Error('page bug'); }).refreshV1();
  let thrown = '';
  try { p.answer(p.posted[0].id, true, 1); } catch (e) { thrown = e.message; }
  ok(thrown === 'page bug', 'the error reaches the page as before');
  ok(p.mark().sent === '1' && p.mark().answered === '1', 'and the call is marked answered');
}

section('A call refused in the page (an illegal argument) is never sent, so never counted');
{
  const p = page();
  p.win.google.script.run.withFailureHandler(() => {}).refreshV1(vm.runInContext('new Date()', p.win));   // the page's own Date
  ok(p.posted.length === 0, 'nothing is posted');
  ok(p.mark().sent === null || p.mark().sent === '0', 'and nothing is marked as sent');
}

section('The walkthrough waits on the marker');
{
  const w = fs.readFileSync(SCEMS_REPO_ROOT_ + '/staging/walkthrough.js', 'utf8');
  const idle = (w.match(/async function idle\(page\) \{[\s\S]*?\n  \}/) || [''])[0];
  ok(/data-stg-inflight/.test(idle) && /data-stg-sent/.test(idle) && /data-stg-answered/.test(idle),
     'idle() waits for no call in flight and for sent and answered to agree');
  const settle = (w.match(/async function settle\(page, timeout\) \{[\s\S]*?\n  \}/) || [''])[0];
  ok(/data-stg-sent/.test(settle) && /data-stg-answered/.test(settle), 'settle() does too');
  const stale = (w.match(/step\('stale-tab-approve'[\s\S]*?\n    \}\);/) || [''])[0];
  ok(/waitFor\(stale, \(\) => report\.dialogs\.length > nd\)/.test(stale),
     'the stale-tab step waits for the refusal dialog before checking it');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
