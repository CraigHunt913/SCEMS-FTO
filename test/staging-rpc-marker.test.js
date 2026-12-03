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

section('PJ23: the wait conditions themselves, run against a shell and its app frame');
{
  // Joint review PJ23 (PJ11-MARKER-TEST-TEXT-ONLY): the checks above only find the marker's words in
  // idle() and settle(). Here the predicates they pass to page.waitForFunction are taken out of
  // walkthrough.js and run, as the browser runs them, against a fake shell document: its own <html>
  // (data-stg-inflight, data-stg-loaded) and the #stg-app frame's contentDocument (the page, which
  // gsr-shim.js marks with data-stg-sent and data-stg-answered).
  const w = fs.readFileSync(SCEMS_REPO_ROOT_ + '/staging/walkthrough.js', 'utf8');
  const body = re => (w.match(re) || [''])[0];
  // The first argument of each page.waitForFunction( in a piece of source: scanned to the comma that
  // closes it at depth 0, skipping quoted strings and comments.
  const predicates = src => {
    const out = [], key = 'page.waitForFunction(';
    let at = src.indexOf(key);
    while (at >= 0) {
      let i = at + key.length, depth = 0, q = '';
      for (; i < src.length; i++) {
        const c = src[i];
        if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
        if (c === '/' && src[i + 1] === '/') { const e = src.indexOf('\n', i); i = e < 0 ? src.length : e; continue; }
        if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 1; continue; }
        if (c === '\'' || c === '"' || c === '`') { q = c; continue; }
        if ('([{'.indexOf(c) >= 0) depth++;
        else if (')]}'.indexOf(c) >= 0) { if (depth === 0) break; depth--; }
        else if (c === ',' && depth === 0) break;
      }
      out.push(src.slice(at + key.length, i).trim());
      at = src.indexOf(key, i);
    }
    return out;
  };
  const el = a => ({ getAttribute: k => (Object.prototype.hasOwnProperty.call(a, k) ? String(a[k]) : null) });
  const shellDoc = (shellAttrs, appAttrs, viewText) => {
    const app = { documentElement: el(appAttrs),
                  getElementById: id => (id === 'view' ? { innerText: viewText === undefined ? 'Decisions due' : viewText } : null) };
    return { documentElement: el(Object.assign({ 'data-stg-loaded': '1' }, shellAttrs)),
             getElementById: id => (id === 'stg-app' ? { contentDocument: app } : null) };
  };
  const runIn = (src, doc) => {
    try { return vm.runInNewContext('(' + src + ')()', { document: doc }); }
    catch (e) { return 'threw: ' + e.message; }
  };
  const idleP = predicates(body(/async function idle\(page\) \{[\s\S]*?\n  \}/));
  const settleP = predicates(body(/async function settle\(page, timeout\) \{[\s\S]*?\n  \}/)).filter(s => /stg-app/.test(s));
  ok(idleP.length === 1 && settleP.length === 1,
     'PJ23: found the one wait condition in idle() and the frame wait in settle() (' + idleP.length + ', ' + settleP.length + ')');
  const cases = [
    ['the page has sent 2 calls and 1 is answered', { 'data-stg-inflight': '0' }, { 'data-stg-sent': '2', 'data-stg-answered': '1' }, false],
    ['the shell\'s own <html> carries an agreeing marker, the page does not',
     { 'data-stg-inflight': '0', 'data-stg-sent': '2', 'data-stg-answered': '2' }, { 'data-stg-sent': '2', 'data-stg-answered': '1' }, false],
    ['the shell still counts a call in flight', { 'data-stg-inflight': '1' }, { 'data-stg-sent': '2', 'data-stg-answered': '2' }, false],
    ['2 sent and 2 answered, nothing in flight', { 'data-stg-inflight': '0' }, { 'data-stg-sent': '2', 'data-stg-answered': '2' }, true],
    ['no call made yet (no marker), nothing in flight', { 'data-stg-inflight': '0' }, {}, true]
  ];
  cases.forEach(c => {
    const di = runIn(idleP[0] || 'null', shellDoc(c[1], c[2]));
    const ds = runIn(settleP[0] || 'null', shellDoc(c[1], c[2]));
    ok(di === c[3] && ds === c[3],
       'PJ23: ' + c[0] + ': idle() and settle() ' + (c[3] ? 'stop waiting' : 'keep waiting') + ' (idle ' + di + ', settle ' + ds + ')');
  });
  ok(runIn(settleP[0] || 'null', shellDoc({ 'data-stg-inflight': '0' }, { 'data-stg-sent': '1', 'data-stg-answered': '1' }, 'Opening…')) === false,
     'PJ23 control: settle() also keeps waiting while the page still says it is opening');
  // Joint review PJ30 (PJ23-AWAIT-NOT-CHECKED): a wait condition waits only when its call is awaited. Without
  // await, idle() or settle() returns at once and the walkthrough reads the page while a call is still out:
  // the race PJ11 closed. Every page.waitForFunction( in idle() and in settle() is called with await.
  for (const [name, re] of [['idle()', /async function idle\(page\) \{[\s\S]*?\n  \}/],
                            ['settle()', /async function settle\(page, timeout\) \{[\s\S]*?\n  \}/]]) {
    const src = body(re);
    const calls = src.split('page.waitForFunction(').length - 1;
    const awaited = (src.match(/await\s+page\.waitForFunction\(/g) || []).length;
    ok(calls > 0 && awaited === calls,
       'PJ30: every page.waitForFunction in ' + name + ' is awaited (' + awaited + ' of ' + calls + ' call(s))');
  }
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
