// Field Training (portal) - Phase 3b PR1: a spreadsheet that opens is not yet
// the tracker.
//
// When the target book opened but had no 01 TRAINEE MASTER (or no 22 FTO
// ROSTER), or PORTAL_TARGET_SPREADSHEET_ID pointed at some other readable
// spreadsheet, every reader treated the missing tab as an empty one: every
// role got an empty programme ("0 in training", "you are not set up yet ...
// nothing is broken") with no error, and pointAtProductionReadOnly accepted
// any spreadsheet that opened. Now:
//   - targetBookV1_ refuses such a book with errorCode NOT_A_TRACKER, so
//     refreshV1 carries the error and NO payload for every role, mayWrite is
//     false, and every write refuses and writes nothing;
//   - the page paints a blocking "not pointed at the tracker" screen (like
//     BOOK_UNAVAILABLE) with what is wrong and how to fix it, never zeros;
//   - pointAtProductionReadOnly refuses a target without the core tabs and
//     changes nothing; START and productionReadinessCheck say so plainly;
//   - the staging harness has book states 'no-master' and 'not-tracker' for
//     the walkthrough, and 'available' undoes them.
// The cases are built here directly on the emulator's state (the master
// renamed, the roster renamed, the target pointed at an invented spreadsheet)
// as well as through the harness states. Invented people only. Runs on the
// modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs.
//
//   node test/portal-not-a-tracker.test.js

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
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  [' + BUILD + '] ' + w); } else { FAIL++; console.log('  FAIL  [' + BUILD + '] ' + w); } }
function section(t) { console.log('\n' + t); }
function attempt(fn) { try { return { v: fn(), e: null }; } catch (e) { return { v: null, e: e }; } }

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));

const T0 = '2026-08-19T10:00:00-04:00';
const ROLES = ['trainee', 'trainee2', 'trainee3', 'fto', 'fto2', 'division', 'supervisor', 'supervisorb', 'medical', 'stranger'];
const EMAIL = k => PR.identityByKey(k).email;
const REASON = 'Synthetic PR1 check: a reason typed for the record.';
const OTHER_ID = 'STG-TEST-OTHER-SHEET';

/* ---------------- the staging book ---------------- */
function targetId(rt) { return rt.state().scriptProperties.PORTAL_TARGET_SPREADSHEET_ID || ''; }
function sandbox(rt) { return rt.state().books[rt.__sandboxId]; }
function tabNames(b) { return b.sheets.map(s => s.name); }
function renameTab(b, from, to) { const s = b.sheets.find(x => x.name === from); if (s) s.name = to; return !!s; }
function booksSnap(rt) { return JSON.stringify(rt.state().books, (k, v) => (v instanceof Date ? v.toISOString() : v)); }
function propSnap(rt) { return JSON.stringify(rt.state().scriptProperties); }
/* An invented spreadsheet that opens but is not the tracker. */
function addOtherBook(rt) {
  const st = rt.state();
  st.books[OTHER_ID] = { id: OTHER_ID, name: 'STG invented budget sheet', tz: 'America/New_York', trashed: false,
    created: new Date(), sheets: [{ sheetId: 9101, name: 'Sheet1',
      grid: [['STAGING (invented): not the tracker.'], ['ITEM', 'QTY'], ['Gloves', 4]], maxRows: 1000, maxCols: 26,
      frozenRows: 0, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} }] };
  st.drive.files[OTHER_ID] = { id: OTHER_ID, name: 'STG invented budget sheet',
    mimeType: 'application/vnd.google-apps.spreadsheet', parents: ['root'], trashed: false };
}
function world() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: [] });
  rt.__sandboxId = targetId(rt);
  addOtherBook(rt);
  return rt;
}

/* The three ways the portal can be pointed at something that is not the tracker. */
const CASES = {
  'no-master': { missing: /no 01 TRAINEE MASTER tab/, make: rt => renameTab(sandbox(rt), '01 TRAINEE MASTER', '01 TRAINEE MASTER (old)') },
  'no-roster': { missing: /no 22 FTO ROSTER tab/, make: rt => renameTab(sandbox(rt), '22 FTO ROSTER', 'FTO ROSTER') },
  'wrong-book': { missing: /no 01 TRAINEE MASTER or 22 FTO ROSTER tab/,
                  make: rt => { rt.state().scriptProperties.PORTAL_TARGET_SPREADSHEET_ID = OTHER_ID; return true; } }
};
const NOT_TRACKER_RE = /opened, but it has no [\s\S]*tab, so it is not the Field Training tracker/;

function refresh(rt, who) { return rt.rpc(EMAIL(who), 'refreshV1', []); }

/* ---------------------------------------------------------------- */
section('Control: the sandbox tracker, as seeded, is read for every role');
/* ---------------------------------------------------------------- */
let OK_MESSAGE = '';
{
  const rt = world();
  ROLES.filter(k => k !== 'stranger').forEach(function (who) {
    const r = refresh(rt, who);
    const v = r.ok ? r.value : {};
    ok(r.ok && !v.error && !v.errorCode && v.viewer.ok && Object.keys(v.data || {}).length > 0,
       who + ': a role and a payload, no error' + (r.ok ? '' : ' (' + JSON.stringify(r.error) + ')'));
  });
  const d = refresh(rt, 'division').value;
  ok(d.mayWrite === true, 'the Division may write on the sandbox (so the refusals below are the book, not the mode)');
  OK_MESSAGE = String(d.error || '');
}

/* ---------------------------------------------------------------- */
section('Every role: NOT_A_TRACKER, no payload, no writing - never an empty programme');
/* ---------------------------------------------------------------- */
const SEEN_MESSAGES = {};
Object.keys(CASES).forEach(function (name) {
  const C = CASES[name];
  const rt = world();
  ok(C.make(rt), name + ': the case is set up on the sandbox');
  ROLES.forEach(function (who) {
    const r = refresh(rt, who);
    const v = r.ok ? r.value : {};
    ok(r.ok, name + ' / ' + who + ': refreshV1 answers (it does not crash)');
    ok(v.errorCode === 'NOT_A_TRACKER', name + ' / ' + who + ': errorCode NOT_A_TRACKER (got ' + JSON.stringify(v.errorCode) + ')');
    ok(NOT_TRACKER_RE.test(String(v.error || '')) && C.missing.test(String(v.error || '')),
       name + ' / ' + who + ': the error names the missing tab');
    ok(v.data && typeof v.data === 'object' && Object.keys(v.data).length === 0,
       name + ' / ' + who + ': no payload at all (no zeros, no empty desk, no "not set up")');
    ok(v.mayWrite === false, name + ' / ' + who + ': mayWrite is false');
    ok(v.viewer && v.viewer.ok === false && v.viewer.role === 'NONE',
       name + ' / ' + who + ': no role is claimed from a book that is not the tracker');
    SEEN_MESSAGES[name] = String(v.error || '');
  });
  // The other screens the page asks for answer the same way, never with zeros.
  [['division', 'divisionInboxV1', []], ['division', 'personDetailV1', ['Jamie Rivers']],
   ['fto', 'recordV1', ['Jamie Rivers']], ['division', 'formResponseDetailV1', ['Form Responses 1', 2]],
   ['trainee', 'traineeReportHtmlV1', ['Jamie Rivers']]].forEach(function (c) {
    const r = rt.rpc(EMAIL(c[0]), c[1], c[2]);
    const msg = r.ok ? JSON.stringify(r.value) : String(r.error && r.error.message);
    ok(!r.ok && NOT_TRACKER_RE.test(msg), name + ' / ' + c[1] + ': refuses with the not-the-tracker reason' +
       (r.ok ? ' (it answered ' + msg.slice(0, 120) + ')' : ''));
  });
});

/* ---------------------------------------------------------------- */
section('Every write refuses and writes nothing, even where the mode allows writing');
/* ---------------------------------------------------------------- */
const WRITES = [
  ['trainee', 'ackCoachingV1', [5]],
  ['trainee', 'submitReflectionV1', [{ shiftDate: '2026-08-18', went: 'Synthetic.', next: 'Synthetic.' }, 'pr1-w1']],
  ['trainee', 'acknowledgeFindingV1', ['Jamie Rivers', 'Documentation', 'Synthetic note.', 7, 'pr1-w2']],
  ['fto', 'createCoachingV1', ['Jamie Rivers', 'Synthetic coaching note.', 'pr1-w3']],
  ['division', 'approveSignoffV1', [5, REASON, 'pr1-r1', {}]],
  ['division', 'returnSignoffV1', [5, REASON, 'pr1-r2', {}]],
  ['division', 'acceptSkillV1', ['Jamie Rivers', 'SK-1', 'Intubation', REASON, {}]],
  ['division', 'assignFtoV1', ['Jamie Rivers', 'Marcus Vane']],
  ['division', 'addTraineeV1', [{ name: 'Rowan Test', level: 'EMT', fto: 'Dana Whitlock', email: 'rowan.test@' + PR.DOMAIN }]],
  ['division', 'addFtoV1', [{ name: 'Quinn Test', email: 'quinn.test@' + PR.DOMAIN, shift: 'A' }]],
  ['division', 'closeTraineeV1', ['Jamie Rivers', REASON, 'Active']],
  ['division', 'releaseTraineeV1', ['Jamie Rivers', REASON, 'Active']],
  ['division', 'advanceTraineePhaseV1', ['Jamie Rivers', REASON, 'Phase 2']],
  ['division', 'settleDuplicateV1', ['Jamie Rivers', '02 FTO SHIFT EVAL RAW', 'k', 'keep', REASON, 5, '']],
  ['division', 'reviewFormResponseV1', ['Form Responses 1', 2, REASON]],
  ['division', 'syncMatrixFromEvidenceV1', []],
  ['division', 'refreshValidationQueueV1', []]
];
['no-master', 'no-roster'].forEach(function (name) {
  const rt = world();
  CASES[name].make(rt);
  const before = booksSnap(rt), props = propSnap(rt);
  let named = 0;
  WRITES.forEach(function (w) {
    const r = rt.rpc(EMAIL(w[0]), w[1], w[2]);
    const msg = r.ok ? JSON.stringify(r.value) : String(r.error && r.error.message);
    const refused = !r.ok || (r.value && (r.value.ok === false || !!r.value.error));
    ok(refused, name + ' / ' + w[1] + ': refused' + (refused ? '' : ' (it answered ' + msg.slice(0, 120) + ')'));
    if (NOT_TRACKER_RE.test(msg)) named++;
  });
  ok(booksSnap(rt) === before, name + ': no cell in any spreadsheet changed');
  ok(propSnap(rt) === props, name + ': no script property changed');
  ok(named === WRITES.length, name + ': every refusal gives the not-the-tracker reason (' + named + ' of ' + WRITES.length + ')');
});

/* ---------------------------------------------------------------- */
section('pointAtProductionReadOnly refuses a spreadsheet without the core tabs');
/* ---------------------------------------------------------------- */
{
  const rt = world();
  const st = rt.state();
  st.scriptProperties.PORTAL_PRODUCTION_SPREADSHEET_ID = OTHER_ID;
  let props = propSnap(rt);
  let r = rt.editorRun(PR.OWNER, 'pointAtProductionReadOnly', []);
  const m = String((r.error && (r.error.message || r.error)) || '');
  ok(!!r.error && /not the Field Training tracker/.test(m) && /no 01 TRAINEE MASTER or 22 FTO ROSTER tab/.test(m),
     'another spreadsheet: refused, naming the missing tabs' + (r.error ? '' : ' (it pointed the portal there)'));
  ok(/Nothing was changed/.test(m), 'and it says nothing was changed');
  ok(propSnap(rt) === props, 'and no script property changed (target, mode, form links)');

  // The tracker with its master renamed: also refused.
  renameTab(sandbox(rt), '01 TRAINEE MASTER', '01 TRAINEE MASTER (old)');
  st.scriptProperties.PORTAL_PRODUCTION_SPREADSHEET_ID = rt.__sandboxId;
  props = propSnap(rt);
  r = rt.editorRun(PR.OWNER, 'pointAtProductionReadOnly', []);
  ok(!!r.error && /no 01 TRAINEE MASTER tab/.test(String(r.error.message || r.error)) && propSnap(rt) === props,
     'the tracker with 01 TRAINEE MASTER renamed: refused, nothing changed');

  // START and the readiness check say it plainly rather than list "missing tabs".
  st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID = OTHER_ID;
  const s = rt.editorRun(PR.OWNER, 'START', []);
  ok(!s.error && /THIS IS NOT THE TRACKER/.test(String(s.result)) && NOT_TRACKER_RE.test(String(s.result)),
     'START says this is not the tracker, and why' + (s.error ? ' (threw: ' + String(s.error.message || s.error).slice(0, 100) + ')' : ''));
  const c = rt.editorRun(PR.OWNER, 'productionReadinessCheck', []);
  ok(!c.error && /NOT THE TRACKER/.test(String(c.result)) && /MISSING\s+01 TRAINEE MASTER/.test(String(c.result)),
     'productionReadinessCheck says it is not the tracker and lists the tabs' + (c.error ? ' (threw: ' + String(c.error.message || c.error).slice(0, 100) + ')' : ''));
}
{
  // Control: the real (sandbox) tracker, with its tabs, is accepted.
  const rt = world();
  rt.state().scriptProperties.PORTAL_PRODUCTION_SPREADSHEET_ID = rt.__sandboxId;
  const r = rt.editorRun(PR.OWNER, 'pointAtProductionReadOnly', []);
  ok(!r.error && /POINTED AT PRODUCTION, READ ONLY/.test(String(r.result)) &&
     rt.state().scriptProperties.PORTAL_MODE === 'PRODUCTION',
     'control: a spreadsheet with 01 TRAINEE MASTER and 22 FTO ROSTER is accepted' + (r.error ? ' (' + String(r.error.message || r.error).slice(0, 120) + ')' : ''));
}

/* ---------------------------------------------------------------- */
section('The staging harness: --book no-master and not-tracker, and back');
/* ---------------------------------------------------------------- */
{
  const rt = world();
  const tabsBefore = JSON.stringify(tabNames(sandbox(rt)));
  ['no-master', 'not-tracker'].forEach(function (s) {
    const a = attempt(() => rt.setBookState(s));
    ok(!a.e, 'setBookState(' + s + ') is a state' + (a.e ? ' (' + a.e.message + ')' : ''));
    if (a.e) return;
    ok(rt.bookState() === s, s + ': reported as the book state');
    ROLES.forEach(function (who) {
      const v = refresh(rt, who).value || {};
      ok(v.errorCode === 'NOT_A_TRACKER' && Object.keys(v.data || {}).length === 0 && v.mayWrite === false,
         s + ' / ' + who + ': NOT_A_TRACKER, no payload, mayWrite false');
    });
    const back = attempt(() => rt.setBookState('available'));
    ok(!back.e && targetId(rt) === rt.__sandboxId && JSON.stringify(tabNames(sandbox(rt))) === tabsBefore,
       s + ': available puts the target and the tab names back exactly');
    const v = refresh(rt, 'division').value || {};
    ok(!v.errorCode && v.viewer && v.viewer.ok && v.mayWrite === true, s + ': and the Division desk is back');
  });
}

/* ---------------------------------------------------------------- */
section('The page: a blocking "not pointed at the tracker" screen');
/* ---------------------------------------------------------------- */
const page = fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8');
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
    '\nreturn { S: S, BOOT: BOOT, run: function (c, self) { return (function () { return eval(c); }).call(self); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  return { api, nodes, alerts, calls, html: () => nodes.view.innerHTML };
}
const EMPTY_DESK = /Division desk|Queue clear|in training|Tonight|My Line|Clinical review|My shift|not set up yet|No role/;
Object.keys(CASES).forEach(function (name) {
  const msg = SEEN_MESSAGES[name] || ('The spreadsheet the portal points at opened, but it has no 01 TRAINEE MASTER tab, so it is not the Field Training tracker.');
  [true, false].forEach(function (withCode) {
    const label = name + (withCode ? '' : ' (message only, an older server)');
    const p = boot({ version: 'portal-test', mode: 'STAGING',
      viewer: { email: EMAIL('division'), role: 'NONE', name: '', ok: false, why: msg },
      data: {}, error: msg, errorCode: withCode ? 'NOT_A_TRACKER' : '' });
    const html = p.html();
    const hero = (html.match(/<div class="hero">[\s\S]*?<\/h1>/) || [''])[0];
    ok(/not pointed at the tracker/i.test(hero), label + ': the hero names the problem');
    ok(/class="note n-stop"/.test(html) && /What is wrong/.test(html) && /01 TRAINEE MASTER/.test(html),
       label + ': a stop note says what is wrong');
    ok(/How to fix it/.test(html) && /Version history/.test(html) && /point the portal at the tracker/.test(html),
       label + ': and how to fix it');
    ok(html.indexOf(msg.replace(/&/g, '&amp;').replace(/"/g, '&quot;').slice(0, 50)) >= 0, label + ': the server\'s own words are there');
    ok(!EMPTY_DESK.test(html), label + ': no empty desk, zero count or "not set up"');
    ok(/onclick="startLine\(\)"[^>]*>Try again/.test(html), label + ': Try again re-asks the server');
  });
});
{
  const p = boot({ version: 'portal-test', mode: 'STAGING', deferred: true,
    viewer: { email: EMAIL('fto'), role: 'NONE', name: '', ok: false, why: '' }, data: {}, error: '', errorCode: '' });
  const call = p.calls.find(c => c.fn === 'refreshV1');
  ok(!!call, 'the deferred shell asks refreshV1');
  if (call) call.ok({ viewer: { email: EMAIL('fto'), role: 'NONE', name: '', ok: false, why: SEEN_MESSAGES['no-master'] },
    data: {}, mode: 'STAGING', portalUrl: '', mayWrite: false, error: SEEN_MESSAGES['no-master'], errorCode: 'NOT_A_TRACKER' });
  ok(/not pointed at the tracker/i.test(p.html()) && !EMPTY_DESK.test(p.html()), 'and the not-the-tracker screen follows it');
}
ok(OK_MESSAGE === '', 'control: the seeded sandbox carries no book error');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
