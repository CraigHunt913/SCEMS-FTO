// Field Training (portal) - Phase 3b addendum I4 and I5.
//
//   I4  settleDuplicateV1 (87_Settle.gs), reviewFormResponseV1 (95_Unprocessed.gs)
//       and ackCoachingV1 (30_WebApp.gs) take the portal lock. When it is busy
//       they refuse with the same "Someone else is saving" words as every other
//       write and write nothing; their "already done?" check runs under the lock
//       (a second call that arrives while the first is writing cannot write a
//       second row), and a call for something already done writes nothing
//       (rule W).
//   I5  (verifier v6, N2) formUrlV1_ and formFieldsV1_ do not write a failed or
//       empty lookup to script properties. A successful lookup is still cached.
//
// The staging emulator always grants LockService, so GE.createServices is
// wrapped: while BUSY is set the lock is held by "someone else"; with SHARED a
// second execution cannot take the lock the first holds, and a hook on
// appendRow runs a second, identical call at the moment the first writes.
// Invented people only (@staging.invalid). Runs on the modular sources AND on
// portal/SCEMS_PORTAL_ONE_FILE.gs.
//
//   node test/portal-locks-post3b.test.js

process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const BUILD = (process.argv.find(a => /^--build=/.test(a)) || '').slice(8);
if (!BUILD) {
  let failed = 0;
  ['modular', 'onefile'].forEach(function (b) {
    const r = spawnSync(process.execPath, [__filename, '--build=' + b], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    process.stdout.write(r.stdout || '');
    if (r.stderr) process.stdout.write(r.stderr);
    if (r.status !== 0) failed++;
    console.log('[' + b + '] ' + (r.status === 0 ? 'passed' : 'FAILED'));
  });
  process.exit(failed ? 1 : 0);
}

const PR = require(path.join(ROOT, 'staging/core/portal-runtime.js'));
const GE = require(path.join(ROOT, 'staging/core/gas-emulator.js'));
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  [' + BUILD + '] ' + w); } else { FAIL++; console.log('  FAIL  [' + BUILD + '] ' + w); } }
function section(t) { console.log('\n' + t); }

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));

const T0 = '2026-08-19T10:00:00-04:00';
const DIV = PR.identityByKey('division').email;
const JAMIE = PR.identityByKey('trainee').email;
const REASON = 'Synthetic lock check: reason typed for the record.';
const BUSY_RE = /^Someone else is saving a change in Field Training right now, so nothing was written\. Try again in a moment\.$/;
const J = x => JSON.stringify(x);

/* ---------------- the lock and FormApp the emulator is given ---------------- */
let MODE = 'free';            // 'free' | 'busy' | 'shared'
let holder = null, execSeq = 0, lockAsks = 0, hook = null, FAKE_FORMS = null;
const realCreate = GE.createServices;
function wrapSheetish(o) {
  if (!o || typeof o !== 'object') return o;
  if (Array.isArray(o)) return o.map(wrapSheetish);
  if (typeof o.appendRow !== 'function' && typeof o.getSheetByName !== 'function' && typeof o.openById !== 'function') return o;
  return new Proxy(o, { get(t, k) {
    const v = t[k]; if (typeof v !== 'function') return v;
    return function (...a) {
      if (k === 'appendRow' && hook && typeof t.getName === 'function') hook(t.getName(), a);
      const r = v.apply(t, a); return r === t ? this : wrapSheetish(r);
    };
  } });
}
GE.createServices = function () {
  const built = realCreate.apply(this, arguments);
  const svc = built.services, me = ++execSeq, real = svc.LockService;
  const busy = () => ({ tryLock: () => { lockAsks++; return false; },
    waitLock: () => { lockAsks++; throw new Error('Lock timeout: another process was holding the lock for too long.'); },
    hasLock: () => false, releaseLock: () => {} });
  const shared = () => ({ tryLock: () => { lockAsks++; if (holder && holder !== me) return false; holder = me; return true; },
    waitLock: () => { lockAsks++; if (holder && holder !== me) throw new Error('Lock timeout'); holder = me; },
    hasLock: () => holder === me, releaseLock: () => { if (holder === me) holder = null; } });
  const counted = l => Object.assign({}, l, { tryLock: function () { lockAsks++; return l.tryLock.apply(l, arguments); },
    waitLock: function () { lockAsks++; return l.waitLock.apply(l, arguments); },
    hasLock: function () { return l.hasLock.apply(l, arguments); }, releaseLock: function () { return l.releaseLock.apply(l, arguments); } });
  const pick = which => () => MODE === 'busy' ? busy() : MODE === 'shared' ? shared() : counted(real[which]());
  svc.LockService = { getScriptLock: pick('getScriptLock'), getUserLock: pick('getUserLock'), getDocumentLock: pick('getDocumentLock') };
  if (MODE === 'shared') svc.SpreadsheetApp = wrapSheetish(svc.SpreadsheetApp);
  if (FAKE_FORMS) svc.FormApp = FAKE_FORMS;
  return built;
};

/* ---------------- the staging book ---------------- */
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function tab(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function hdr(sh) { return (sh.grid[3] || []).map(h => String(h == null ? '' : h).trim().toUpperCase()); }
function dataRows(rt, name) {
  const sh = tab(rt, name); if (!sh) return [];
  return sh.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
}
function snap(rt) {
  const st = rt.state();
  return { book: J(book(rt).sheets.map(s => [s.name, s.grid])), props: J(st.scriptProperties),
           cache: J(st.cache || null), outbox: (st.outbox || []).length };
}
function world() {
  MODE = 'free'; holder = null; hook = null;
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: [] });
  // A waiting form response the Division can clear from the desk (synthetic).
  book(rt).sheets.push({ sheetId: 424242, name: 'Form Responses 9',
    grid: [['Timestamp', 'Email Address', 'Trainee', 'Shift date', 'Skill', 'Stage', 'Outcome'],
           [new GE.RealDate('2026-08-18T20:00:00Z'), PR.identityByKey('fto').email, 'Jamie Rivers',
            new GE.RealDate('2026-08-18T04:00:00Z'), 'Intubation', 'A', 'Successful']],
    maxRows: 1000, maxCols: 26, frozenRows: 1, frozenCols: 0, hidden: false, validations: {}, protections: [],
    conditionalFormats: [], filter: null, notes: {}, formulas: {} });
  return rt;
}
function call(rt, who, fn, args) { return rt.rpc(who, fn, JSON.parse(JSON.stringify(args || []))); }
function coachRow(rt) {
  const sh = tab(rt, 'PORTAL COACHING'), h = hdr(sh);
  const i = sh.grid.findIndex((r, n) => n > 3 && r && r[h.indexOf('TRAINEE')] === 'Jamie Rivers' && !String(r[h.indexOf('ACKNOWLEDGED')] || '').trim());
  return i + 1;
}
const ackCell = (rt, row) => { const sh = tab(rt, 'PORTAL COACHING'); return String(sh.grid[row - 1][hdr(sh).indexOf('ACKNOWLEDGED')] || ''); };
const audits = (rt, what) => dataRows(rt, 'PORTAL AUDIT').filter(r => r.some(v => v === what)).length;

const CASES = [
  { fn: 'settleDuplicateV1', who: DIV, log: 'PORTAL SETTLEMENTS',
    args: () => ['Alex Bramble', '02 FTO SHIFT EVAL RAW', 'DAY:|2026-8-16', 'BOTH_STAND', REASON, '', 'Shift evaluation'],
    done: rt => dataRows(rt, 'PORTAL SETTLEMENTS').length },
  { fn: 'reviewFormResponseV1', who: DIV, log: 'PORTAL FORM REVIEWS',
    args: () => ['Form Responses 9', 2, REASON],
    done: rt => dataRows(rt, 'PORTAL FORM REVIEWS').length },
  { fn: 'ackCoachingV1', who: JAMIE, log: 'PORTAL AUDIT',
    args: rt => [coachRow(rt)],
    done: rt => audits(rt, 'COACHING ACKNOWLEDGED') }
];

/* ================================================================== */
section('I4  the lock is busy: refused with the shared words, nothing written; then written once');
/* ================================================================== */
CASES.forEach(function (c) {
  const rt = world();
  const args = c.args(rt);
  const s0 = snap(rt), n0 = c.done(rt);
  MODE = 'busy'; const a0 = lockAsks;
  const r = call(rt, c.who, c.fn, args);
  MODE = 'free';
  const s1 = snap(rt);
  ok(!r.ok && BUSY_RE.test(r.error.message) && lockAsks > a0,
     c.fn + ': refused with the "Someone else is saving" words (' + (r.ok ? 'WROTE ' + J(r.value).slice(0, 80) : r.error.message) +
     ' | lock asked ' + (lockAsks - a0) + 'x)');
  ok(J(s1) === J(s0), c.fn + ': nothing written while the lock was busy (book, properties, cache, mail)' +
     (J(s1) === J(s0) ? '' : '   [' + ['book', 'props', 'cache', 'outbox'].filter(k => s1[k] !== s0[k]).join(', ') + ' CHANGED]'));
  const r2 = call(rt, c.who, c.fn, args);
  ok(r2.ok && c.done(rt) === n0 + 1, c.fn + ': the same call once the lock is free is written once (' +
     (r2.ok ? J(r2.value).slice(0, 80) : r2.error.message) + ')');
  // Rule W: the same call again finds it done and writes nothing.
  const s2 = snap(rt);
  const r3 = call(rt, c.who, c.fn, args);
  ok(r3.ok && J(snap(rt)) === J(s2), c.fn + ': called again it is already done, and nothing is written (' +
     (r3.ok ? J(r3.value).slice(0, 100) : r3.error.message) + (J(snap(rt)) === J(s2) ? '' : ' | WROTE AGAIN') + ')');
});
{
  const rt = world();
  const row = coachRow(rt);
  call(rt, JAMIE, 'ackCoachingV1', [row]);
  ok(ackCell(rt, row) === 'YES', 'ackCoachingV1: the acknowledgement is written (ACKNOWLEDGED YES)');
}

/* ================================================================== */
section('I4  two identical calls at once: the "already done?" check runs under the lock');
/* ================================================================== */
CASES.forEach(function (c) {
  const rt = world();
  const args = c.args(rt);
  const n0 = c.done(rt);
  MODE = 'shared'; holder = null;
  let inner = null, fired = false;
  hook = function (sheetName) {
    if (fired || sheetName !== c.log) return;
    fired = true; inner = call(rt, c.who, c.fn, args);
  };
  const outer = call(rt, c.who, c.fn, args);
  hook = null; MODE = 'free';
  const n1 = c.done(rt);
  ok(fired && outer.ok && n1 - n0 === 1 && inner && !inner.ok && BUSY_RE.test(inner.error.message),
     c.fn + ': the second call, made while the first writes, is refused and one record lands (' + c.log + ' ' + n0 + ' -> ' + n1 +
     '; second: ' + (inner ? (inner.ok ? 'WROTE ' + J(inner.value).slice(0, 60) : inner.error.message.slice(0, 60)) : 'not made') + ')');
  const again = call(rt, c.who, c.fn, args);
  ok(again.ok && c.done(rt) === n1, c.fn + ': retried afterwards it is already done, still one (' +
     (again.ok ? J(again.value).slice(0, 80) : again.error.message) + ')');
});

/* ================================================================== */
section('I5  a failed or empty form lookup is not written to script properties; a successful one is');
/* ================================================================== */
const OWNER = PR.OWNER;
const SYN = { key: 'SYN_LOOKUP', id: 'SYN-FORM-LOOKUP', prefill: { trainee: /^trainee/i, filedBy: /^filed by/i } };
const URL_KEY = 'PORTAL_FORM_URL_SYN_LOOKUP', FIELDS_KEY = 'PORTAL_FORM_FIELDS_SYN_LOOKUP';
let opens = 0;
function fakeForms(o) {
  return { ItemType: { LIST: 'LIST', TEXT: 'TEXT' }, openById: function () {
    opens++;
    if (o.unreadable) throw new Error('Synthetic: the form could not be opened.');
    return {
      getPublishedUrl: () => { if (o.urlThrows) throw new Error('Synthetic: no published URL.'); return o.url || ''; },
      getItems: () => (o.items || []).map(it => ({ getTitle: () => it.title, getType: () => 'TEXT',
        asTextItem: () => ({ createResponse: v => { if (it.broken) throw new Error('Synthetic: probe failed.'); return { id: it.id, v: v }; } }) })),
      createResponse: () => ({ withItemResponse: x => ({ toPrefilledUrl: () => 'https://forms.example.invalid/viewform?usp=pp_url&' + x.id + '=' + x.v }) })
    };
  } };
}
function lookup(rt, which, recheck) {
  const r = rt.editorRun(OWNER, which, which === 'formFieldsV1_' ? [SYN, !!recheck] : [SYN]);
  if (r.error) throw r.error;
  return r.result;
}
const props = rt => rt.state().scriptProperties;
// PR6 (review RV3BI-N3): a failed lookup is remembered in CacheService for ten
// minutes, so each new state of the form below is met eleven minutes later,
// when the portal looks at the form again.
let laterMin = 0;
function later(rt) { laterMin += 11; rt.setClock(new GE.RealDate(Date.parse(T0) + laterMin * 60000).toISOString()); }
{
  const rt = world();
  // The form cannot be opened at all.
  FAKE_FORMS = fakeForms({ unreadable: true });
  const u = lookup(rt, 'formUrlV1_');
  const f = lookup(rt, 'formFieldsV1_');
  ok(/docs\.google\.com\/forms\/d\/SYN-FORM-LOOKUP\/viewform/.test(u) && props(rt)[URL_KEY] === undefined,
     'the form cannot be opened: the link falls back to the form\'s own address, and that fallback is not cached (' + props(rt)[URL_KEY] + ')');
  ok(f && f.trainee == null && f.filedBy == null && props(rt)[FIELDS_KEY] === undefined,
     'and no prefill id is cached as "not found" (' + props(rt)[FIELDS_KEY] + ')');
  // It opens, but has no published URL and no item to prefill: an empty lookup.
  later(rt);
  FAKE_FORMS = fakeForms({ url: '', items: [] });
  lookup(rt, 'formUrlV1_'); lookup(rt, 'formFieldsV1_');
  ok(props(rt)[URL_KEY] === undefined && props(rt)[FIELDS_KEY] === undefined,
     'an empty lookup (no published URL, no field found) is not cached either (' + J([props(rt)[URL_KEY], props(rt)[FIELDS_KEY]]) + ')');
  // getPublishedUrl throws.
  later(rt);
  FAKE_FORMS = fakeForms({ urlThrows: true, items: [] });
  lookup(rt, 'formUrlV1_');
  ok(props(rt)[URL_KEY] === undefined, 'a published URL that cannot be read is not cached');
  // A title matches but the probe fails: that field is not cached as "not found".
  later(rt);
  FAKE_FORMS = fakeForms({ url: 'https://forms.example.invalid/d/e/SYN/viewform',
    items: [{ title: 'Trainee', id: 'entry.111' }, { title: 'Filed by', id: 'entry.222', broken: true }] });
  const f2 = lookup(rt, 'formFieldsV1_');
  const c2 = props(rt)[FIELDS_KEY] ? JSON.parse(props(rt)[FIELDS_KEY]) : null;
  ok(f2.trainee && f2.trainee.id === 'entry.111' && c2 && c2.trainee.id === 'entry.111' && !('filedBy' in c2),
     'a probe that fails on a matching item: the id found is cached, the failed field is left to be looked for again (' + J(c2) + ')');
  ok(props(rt)[URL_KEY] === undefined || props(rt)[URL_KEY] === 'https://forms.example.invalid/d/e/SYN/viewform',
     'nothing but a real published URL is ever cached');
}
{
  const rt = world();
  // A successful lookup is cached, and the next screen load does not open the form.
  FAKE_FORMS = fakeForms({ url: 'https://forms.example.invalid/d/e/SYN/viewform',
    items: [{ title: 'Trainee', id: 'entry.111' }] });
  opens = 0;
  const u = lookup(rt, 'formUrlV1_');
  const f = lookup(rt, 'formFieldsV1_');
  const c = props(rt)[FIELDS_KEY] ? JSON.parse(props(rt)[FIELDS_KEY]) : null;
  ok(u === 'https://forms.example.invalid/d/e/SYN/viewform' && props(rt)[URL_KEY] === u, 'a published URL read from the form is cached');
  ok(f.trainee.id === 'entry.111' && c && c.trainee.id === 'entry.111' && c.filedBy === null,
     'the ids found are cached, with the field the readable form does not have marked as not found (' + J(c) + ')');
  const n = opens;
  lookup(rt, 'formUrlV1_'); lookup(rt, 'formFieldsV1_');
  ok(opens === n, 'the next screen load reads both from the cache and does not open the form (' + (opens - n) + ' opens)');
  // warmFormCache-style recheck on a form that cannot be read now: the cache is left as it was.
  FAKE_FORMS = fakeForms({ unreadable: true });
  const before = props(rt)[FIELDS_KEY];
  lookup(rt, 'formFieldsV1_', true);
  ok(props(rt)[FIELDS_KEY] === before, 'a recheck that cannot read the form leaves the cache as it was');
  FAKE_FORMS = null;
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
