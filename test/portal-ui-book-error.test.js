// Field Training page — the tracker itself cannot be read.
//
// CONTRACT item 1: refreshV1 (and the doGet BOOT object) carry `error` and
// `errorCode` ('NOT_CONFIGURED' | 'BOOK_UNAVAILABLE' | 'BOOK_TRASHED') when
// the tracker spreadsheet cannot be read. The production tracker is in the
// Drive trash today, so this is the screen people would actually meet.
//
// The page must name the problem and the fix and block the desk. It must
// never paint an empty programme, zeros, or "you are not set up" in its
// place - each of those would be a false statement. These tests feed the real
// portal/Index.html each payload, on first paint, through startLine() and
// through a reload() after a write, and read what it paints.
//
//   node test/portal-ui-book-error.test.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const page = fs.readFileSync(path.join(ROOT, 'portal', 'Index.html'), 'utf8');
const body = page.slice(page.lastIndexOf('<script>') + 8, page.lastIndexOf('</script>'));

function boot(bootObj) {
  const nodes = {}, alerts = [], calls = [];
  const doc = { getElementById: id => (nodes[id] = nodes[id] ||
    { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }) };
  const win = { scrollTo() {}, open() { return null; } };
  function chain(st) {
    return new Proxy({}, { get(_, prop) {
      if (prop === 'withSuccessHandler') return f => chain(Object.assign({}, st, { ok: f }));
      if (prop === 'withFailureHandler') return f => chain(Object.assign({}, st, { fail: f }));
      if (prop === 'withUserObject') return o => chain(Object.assign({}, st, { user: o }));
      return function () { calls.push({ fn: String(prop), args: [].slice.call(arguments), ok: st.ok, fail: st.fail }); };
    } });
  }
  const google = { script: { get run() { return chain({}); } } };
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    body.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) +
    '\nreturn { S: S, BOOT: BOOT, render: render,' +
    ' run: function (c, self) { return (function () { return eval(c); }).call(self); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  return { api, nodes, alerts, calls, html: () => nodes.view.innerHTML };
}
function unescapeHtml(s) {
  return String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
/* The onclick of the first <button> whose text matches. */
function onclickFor(html, textRe) {
  const tags = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) || [];
  for (const t of tags) {
    const text = t.replace(/<[^>]+>/g, '');
    if (textRe.test(text)) { const m = t.match(/onclick="([^"]*)"/); return m ? unescapeHtml(m[1]) : ''; }
  }
  return null;
}

const MSG = {
  BOOK_TRASHED: 'The tracker spreadsheet "SCEMS Field Training Tracker" is in the Google Drive trash, so nothing it holds is current and nothing is shown.',
  BOOK_UNAVAILABLE: 'The tracker spreadsheet cannot be opened (You do not have access to the requested document.). Nothing is shown rather than an empty programme.',
  NOT_CONFIGURED: 'This portal is not pointed at a spreadsheet yet, so there is nothing it can show.'
};
/* What the server sends when the book cannot be read: no role, no payload. */
function failed(code, extra) {
  return Object.assign({ version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'chief@example.org', role: 'NONE', name: '', ok: false, why: MSG[code] },
    data: {}, error: MSG[code], errorCode: code }, extra || {});
}
const EMPTY_DESK = /Division desk|Queue clear|in training|Tonight|My Line|Clinical review|My shift|not set up yet|No role/;

// ---------------------------------------------------------------- //
section('Each failure names the problem and the fix, and blocks the desk');
// ---------------------------------------------------------------- //
const expect = {
  BOOK_TRASHED: { title: /tracker is in the (Google )?Drive trash/i, fix: /Trash[\s\S]*Restore/ },
  BOOK_UNAVAILABLE: { title: /tracker cannot be opened/i, fix: /deleted|sharing/i },
  NOT_CONFIGURED: { title: /not connected to a tracker/i, fix: /Apps Script editor/i }
};
Object.keys(expect).forEach(function (code) {
  const p = boot(failed(code));
  const html = p.html();
  const hero = (html.match(/<div class="hero">[\s\S]*?<\/h1>/) || [''])[0];
  ok(expect[code].title.test(hero), code + ': the hero names the problem');
  ok(/class="note n-stop"/.test(html), code + ': as a stop note');
  ok(/How to fix it/.test(html) && expect[code].fix.test(html), code + ': and says how to fix it');
  const escaped = MSG[code].replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  ok(html.indexOf(escaped.slice(0, 60)) >= 0, code + ': the server\'s own words are on the page too');
  ok(!EMPTY_DESK.test(html), code + ': no empty desk, zero count or "not set up" is painted');
  ok(onclickFor(html, /Try again/) === 'startLine()', code + ': Try again re-asks the server');
});

// ---------------------------------------------------------------- //
section('It reaches the page however the error arrives');
// ---------------------------------------------------------------- //
{
  // Deferred first paint: doGet hands a shell, refreshV1 says the book is trashed.
  const p = boot({ version: 'portal-test', mode: 'LIVE', deferred: true,
    viewer: { email: 'chief@example.org', role: 'NONE', name: '', ok: false, why: '' },
    data: {}, error: '', errorCode: '' });
  const call = p.calls.find(c => c.fn === 'refreshV1');
  ok(!!call, 'the deferred shell asks refreshV1');
  call.ok({ viewer: { email: 'chief@example.org', role: 'NONE', name: '', ok: false, why: MSG.BOOK_TRASHED },
            data: {}, mode: 'LIVE', portalUrl: '', error: MSG.BOOK_TRASHED, errorCode: 'BOOK_TRASHED' });
  ok(/Drive trash/.test(p.html()) && /Restore/.test(p.html()), 'the trashed-tracker screen follows');
  ok(!p.calls.some(c => c.fn === 'divisionInboxV1'), 'and nothing goes on to read the inbox of a book that is not there');
}
{
  // A Division desk was up; a refresh after a write finds the book gone.
  const p = boot({ version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 3, closedCount: 0, queue: [], queueCount: 0, people: [],
            incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false, inboxLoaded: true,
            formWaiting: { waiting: 0, list: [] }, duplicateSubs: [] },
    error: '', errorCode: '' });
  ok(/Division desk/.test(p.html()), 'the desk is up first');
  p.api.run('reload()');
  const call = p.calls.filter(c => c.fn === 'refreshV1').pop();
  call.ok({ viewer: { email: 'chief@example.org', role: 'NONE', name: '', ok: false, why: MSG.BOOK_UNAVAILABLE },
            data: {}, mode: 'LIVE', portalUrl: '', error: MSG.BOOK_UNAVAILABLE, errorCode: 'BOOK_UNAVAILABLE' });
  const html = p.html();
  ok(/tracker cannot be opened/i.test(html), 'after a refresh the desk gives way to the unavailable-tracker screen');
  ok(!/Division desk|in training/.test(html), 'not a desk of zeros');
  ok(p.api.BOOT.errorCode === 'BOOK_UNAVAILABLE', 'the code is kept for the next paint');
}
{
  // And once the owner restores it, Try again brings the desk back.
  const p = boot(failed('BOOK_TRASHED'));
  p.api.run(onclickFor(p.html(), /Try again/));
  const call = p.calls.filter(c => c.fn === 'refreshV1').pop();
  ok(!!call, 'Try again calls refreshV1');
  call.ok({ viewer: { email: 'md@example.org', role: 'MEDICAL_DIRECTOR', name: 'Dr', ok: true, why: '' },
            data: { cases: [], total: 0, warnings: [], decisions: [], decisionsTotal: 0 },
            mode: 'LIVE', portalUrl: '', error: '', errorCode: '' });
  ok(/Clinical review/.test(p.html()) && !/Drive trash/.test(p.html()), 'and the role screen returns when the book is back');
}

// ---------------------------------------------------------------- //
section('An older server with no code is still blocked, not emptied');
// ---------------------------------------------------------------- //
{
  const p = boot(failed('BOOK_TRASHED', { errorCode: undefined }));
  ok(/Drive trash/.test(p.html()) && /Restore/.test(p.html()),
     'a message that says the book is in the trash is read as BOOK_TRASHED');
  const q = boot(failed('BOOK_UNAVAILABLE', { errorCode: '', error: 'Exception: something else broke' }));
  ok(/Something went wrong/.test(q.html()) && /something else broke/.test(q.html()),
     'any other error is still shown, with its message');
  ok(!EMPTY_DESK.test(q.html()), 'and still no desk');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
