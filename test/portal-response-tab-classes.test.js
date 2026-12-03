// Field Training (portal) - PR6, review ID-2: which form-response tabs the
// portal reads, in the tracker's order.
//
// test/fixtures/response-tab-classes.json lists row-1 headers and the class
// the tracker gives each (classifySheetEventV20_1_ with the TR12 decision
// rule): skills-shaped first, then the column-B titles of the shift
// evaluation, self-reflection and urgent-concern forms, then the Decision
// Record ('Filed by' at B, or at C when B is 'Email Address'). The portal's
// responseTabClassV1_ must give the same class for every vector, and
// formResponseTabsV1_ must skip exactly the Decision Record: a skills tab
// that asks "Filed by" is still listed and still counted as waiting.
// Header names only; every value is invented. Runs on the modular sources
// AND on portal/SCEMS_PORTAL_ONE_FILE.gs.
//
//   node test/portal-response-tab-classes.test.js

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
const J = x => JSON.stringify(x);

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));

const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/response-tab-classes.json'), 'utf8'));
const T0 = '2026-08-19T10:00:00-04:00';
const DOM = '@' + PR.DOMAIN;
const DIV = PR.identityByKey('division').email;
const TAB = 'Form Responses 90';
const at = (d, hh, mm) => new GE.RealDate(+GE.zonedToUtc(2026, 8, d, hh, mm || 0, 0, GE.DEFAULT_TZ));

function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function responseTab(rt, name, headers, rows) {
  const b = book(rt);
  b.sheets.push({ sheetId: 9300 + b.sheets.length, name: name, grid: [headers.slice()].concat(rows.map(r => r.slice())),
                  maxRows: 1000, maxCols: Math.max(26, headers.length), frozenRows: 1, frozenCols: 0, hidden: false,
                  validations: {}, formulas: {}, notes: {} });
}
/** One invented response laid out under the given header. Nobody has
 *  evidence for this trainee, so a listed response is a waiting one. */
function probeRow(headers) {
  return headers.map(h => {
    const k = String(h).trim();
    if (k === 'Timestamp') return at(14, 9, 30);
    if (k === 'Email Address') return 'probe.filer' + DOM;
    if (/^Trainee/.test(k)) return 'Probe Trainee';
    if (k === 'FTO name') return 'Probe Officer';
    if (k === 'Shift date') return at(14, 0);
    if (k === 'Attestation') return 'I attest';
    return 'STAGING (invented)';
  });
}
function world() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: [] });
  return rt;
}
function run(rt, fn, args) {
  const r = rt.editorRun(PR.OWNER, fn, args || []);
  if (r.error) throw new Error(fn + ': ' + (r.error.message || r.error));
  return r.result;
}
function val(r, what) { if (!r.ok) throw new Error(what + ': ' + r.error.message); return r.value; }
const tabsSeen = rt => run(rt, 'formResponseTabsV1_').map(t => t.name);
const inboxWaiting = rt => val(rt.rpc(DIV, 'divisionInboxV1', []), 'inbox').formWaiting;

/* ================================================================== */
section('The vectors file');
/* ================================================================== */
ok(Array.isArray(V.vectors) && V.vectors.length >= 10, V.vectors.length + ' header rows');
ok(V.vectors.every(v => Array.isArray(v.headers) && V.classes.indexOf(v['class']) >= 0 && v.name),
   'each has a name, a header row and a class from ' + J(V.classes));
ok(V.classes.every(c => V.vectors.some(v => v['class'] === c)), 'every class has at least one vector');
const must = [
  ['a skills tab with Filed by', v => v['class'] === 'skill-combined' && v.headers.some(h => /^filed by$/i.test(h.trim()))],
  ['an eval tab with Filed by', v => v['class'] === 'eval' && v.headers.some(h => /^filed by$/i.test(h.trim()))],
  ['the production Decision Record', v => v['class'] === 'decision' && v.headers[1] === 'Filed by'],
  ['the Decision Record with Email Address at B', v => v['class'] === 'decision' && v.headers[1] === 'Email Address' && v.headers[2] === 'Filed by']
];
must.forEach(([what, f]) => ok(V.vectors.some(f), 'control row present: ' + what));

/* ================================================================== */
section('responseTabClassV1_ gives the tracker\'s class for every vector');
/* ================================================================== */
{
  const rt = world();
  V.vectors.forEach(v => {
    let got;
    try { got = run(rt, 'responseTabClassV1_', [v.headers.slice()]); } catch (e) { got = 'THREW ' + e.message.slice(0, 80); }
    ok(got === v['class'], v.name + ': ' + J(v['class']) + (got === v['class'] ? '' : ' (got ' + J(got) + ')'));
  });
}

/* ================================================================== */
section('formResponseTabsV1_ skips exactly the Decision Record');
/* ================================================================== */
{
  const base = world();
  const w0 = inboxWaiting(base);
  V.vectors.forEach(v => {
    const rt = world();
    responseTab(rt, TAB, v.headers, [probeRow(v.headers)]);
    const listed = tabsSeen(rt).indexOf(TAB) >= 0;
    const hasEmail = v.headers.some(h => String(h).trim() === 'Email Address');
    if (v['class'] === 'decision') {
      ok(!listed, v.name + ': not listed (the Decision Record\'s answers go to 16)');
    } else if (v['class'] === 'skill-combined') {
      const w = inboxWaiting(rt);
      ok(listed, v.name + ': listed');
      ok(w.waiting === w0.waiting + 1 && w.skillsWaiting === w0.skillsWaiting + 1 && w.total === w0.total + 1,
         v.name + ': its response waits on the Division Inbox as a skills response (' + J([w0.waiting, w0.skillsWaiting, w0.total]) +
         ' -> ' + J([w.waiting, w.skillsWaiting, w.total]) + ')');
      ok(String(run(rt, 'unprocessedResponses')).indexOf(TAB + '  (skills log)') >= 0,
         v.name + ': unprocessedResponses() names it as a skills log');
    } else if (hasEmail) {
      ok(listed, v.name + ': listed (an Email Address tab that is not the Decision Record)');
    } else {
      // A hub form without Email Address: not listed, as before (A-R13 scope).
      ok(!listed, v.name + ': not listed (a hub form without Email Address)');
    }
  });
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
