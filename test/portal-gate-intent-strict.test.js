// Field Training (portal) - two notes from the re-review of da83144 (the
// explicit approval kind, expect.gate). Synthetic people only.
//
//   R1  A plain approval (expect.gate 'ready') on a skill the gate no longer
//       opens is the rule V refusal, "This request has changed since you
//       opened it. Nothing was written.", BEFORE the reason is checked: it
//       fires whatever the reason says (blank, too short, only the marker,
//       only invisible characters or punctuation), on the desk
//       (approveSignoffV1) and on the person screen (acceptSkillV1). Where
//       the gate is still open, and for 'override' or no gate (an older page),
//       the reason rules come first as before.
//   R3  expect.gate is exactly the string 'ready' or 'override', or absent
//       (undefined or null: an older page). Anything else - other case,
//       padding, '', an array, an object, a number, a boolean - is the
//       unknown-gate refusal, and nothing is written.
//
// Each check runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs
// (a child process per build).
//
//   node test/portal-gate-intent-strict.test.js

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
function show(x) { return String(JSON.stringify(x)).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); }
function guard(f) { try { f(); } catch (e) { ok(false, 'threw: ' + (e && e.stack || e)); } }

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));
const T0 = Date.parse('2026-08-19T10:00:00-04:00');
const DIV = PR.identityByKey('division').email;
const MARK = '[THRESHOLD OVERRIDE]';
const CHANGED = 'This request has changed since you opened it. Nothing was written.';
const UNKNOWN = 'This screen sent an approval of a kind the portal does not know.';
const U = c => String.fromCharCode(c);

function fresh(fixtures) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: new Date(T0).toISOString(), fixtures: fixtures || [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function snapshot(rt) { return JSON.stringify(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid])); }
function setM(rt, trainee, sid, col, v) {
  const g = sheet(rt, '05 SKILLS PROGRESS').grid, h = g[3].map(String);
  const r = g.find((x, i) => i > 3 && x && x[h.indexOf('TRAINEE')] === trainee && x[h.indexOf('SKILL ID')] === sid);
  if (!r) throw new Error('no matrix row ' + sid);
  r[h.indexOf(col)] = v;
}
const card = (rt, skill) => rt.rpc(DIV, 'refreshV1', []).value.data.queue.find(q => q.skill === skill);
function expectOf(c, gate, withGate) {
  const e = { trainee: c.trainee, skill: c.skill, skillId: c.skillId || '', requestId: c.requestId || '', requested: c.since || '' };
  if (withGate) e.gate = gate;
  return e;
}
function approve(rt, c, why, gate, withGate) {
  return rt.rpc(DIV, 'approveSignoffV1', [c.row, why, c.requestId, expectOf(c, gate, withGate)]);
}
const msg = r => r.ok ? 'APPROVED' : r.error.message;

/* Reasons the reason rules refuse, and two they accept. */
const BAD = [
  ['blank', ''], ['spaces', '      '], ['too short', 'ok fine'], ['marker only', MARK],
  ['marker and two letters', MARK + ' ok'], ['invisible only', U(0x200B).repeat(12)],
  ['punctuation only', '!!!!!!!!!!!!'], ['digits too few', '1234567']
];
const GOOD = [['plain words', 'Observed on two separate shifts; bars met.'],
              ['words with the marker', MARK + ' observed on two separate shifts']];

/* ================================================================ */
section('R1  gate ready on a skill the gate no longer opens: the stale refusal before the reason');
BAD.concat(GOOD).forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
    const before = snapshot(rt);
    const r = approve(rt, c, why, 'ready', true);
    ok(!r.ok && r.error.message.indexOf(CHANGED) === 0 && /READY FOR VALIDATION/.test(r.error.message) && snapshot(rt) === before,
       'R1 desk, reason ' + label + ': "' + CHANGED + '", nothing written (' + msg(r).slice(0, 90) + ')');
  });
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-3', '12-lead acquisition', why, { gate: 'ready' }]);
    ok(!r.ok && r.error.message.indexOf(CHANGED) === 0 && snapshot(rt) === before,
       'R1 person screen, reason ' + label + ': "' + CHANGED + '", no queue row, nothing written (' + msg(r).slice(0, 90) + ')');
  });
});
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  setM(rt, 'Jamie Rivers', 'SK-2', 'SIGN-OFF', 'SIGNED OFF');
  const before = snapshot(rt);
  const r = approve(rt, c, 'ok fine', 'ready', true);
  ok(!r.ok && r.error.message.indexOf(CHANGED) === 0 && /SIGNED OFF/.test(r.error.message) && snapshot(rt) === before,
     'R1 desk, the matrix now shows the skill signed off, a short reason: the stale refusal (' + msg(r).slice(0, 90) + ')');
});

section('R1  controls: where the gate is open, and for override or no gate, the reason rules come first');
BAD.forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const before = snapshot(rt);
    const r = approve(rt, c, why, 'ready', true);
    ok(!r.ok && r.error.message.indexOf(CHANGED) < 0 && snapshot(rt) === before,
       'R1 control, gate open, reason ' + label + ': the reason refusal (' + msg(r).slice(0, 70) + ')');
  });
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
    const before = snapshot(rt);
    const r = approve(rt, c, why, 'override', true);
    const s = approve(rt, c, why, undefined, false);
    ok(!r.ok && !s.ok && r.error.message.indexOf(CHANGED) < 0 && s.error.message.indexOf(CHANGED) < 0 && snapshot(rt) === before,
       'R1 control, gate closed, override or no gate, reason ' + label + ': the reason refusal (' + msg(r).slice(0, 50) + ' | ' + msg(s).slice(0, 50) + ')');
  });
});
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  const r = approve(rt, c, GOOD[0][1], 'ready', true);
  ok(r.ok, 'R1 control: gate ready on a skill the gate opens, a good reason: approved (' + msg(r).slice(0, 60) + ')');
});

/* ================================================================ */
section('R3  expect.gate is exactly ready or override, or absent');
const ODD_GATES = [['READY', 'READY'], ['Ready', 'Ready'], ['padded ready', ' ready'], ['ready padded', 'ready '],
  ['OVERRIDE', 'OVERRIDE'], ['padded override', ' override'], ['empty string', ''], ['other word', 'yes'],
  ['array', ['ready']], ['array override', ['override']], ['object', { gate: 'ready' }], ['number 1', 1], ['number 0', 0],
  ['true', true], ['false', false], ['tab ready', U(9) + 'ready'], ['zero-width ready', 'ready' + U(0x200B)]];
ODD_GATES.forEach(function ([label, gate]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const before = snapshot(rt);
    const r = approve(rt, c, GOOD[0][1], gate, true);
    ok(!r.ok && r.error.message.indexOf(UNKNOWN) === 0 && snapshot(rt) === before,
       'R3 desk, gate ' + label + ' ' + show(gate) + ': the unknown-gate refusal, nothing written (' + msg(r).slice(0, 70) + ')');
    const s = approve(rt, c, 'ok', gate, true);
    ok(!s.ok && s.error.message.indexOf(UNKNOWN) === 0 && snapshot(rt) === before,
       'R3 desk, gate ' + label + ', a short reason: still the unknown-gate refusal (' + msg(s).slice(0, 70) + ')');
  });
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', GOOD[0][1], { gate: gate }]);
    ok(!r.ok && r.error.message.indexOf(UNKNOWN) === 0 && snapshot(rt) === before,
       'R3 person screen, gate ' + label + ': the unknown-gate refusal, nothing written (' + msg(r).slice(0, 70) + ')');
  });
});
[['ready', 'ready', true], ['override', 'override', true], ['absent', undefined, false], ['null', null, true]].forEach(function ([label, gate, withGate]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const r = approve(rt, c, GOOD[0][1], gate, withGate);
    ok(r.ok, 'R3 control, gate ' + label + ': approved (' + msg(r).slice(0, 60) + ')');
  });
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
