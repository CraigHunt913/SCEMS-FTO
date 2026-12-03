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
//   I6  (verifier v4) A plain approval of a READY FOR VALIDATION skill whose
//       reason carries the bracketed [THRESHOLD OVERRIDE] marker (any case,
//       full-width brackets, spaced) is refused, nothing written: stored as
//       typed it read like an override that never happened. The page says
//       the same before it sends. Bare words stay ordinary text; 'override'
//       and an older page (no gate) are unchanged.
//   P11+ round 2 (the review of 54f36cc..33a18db):
//   S2  a repeat Accept on a skill already SIGNED OFF on the matrix (a second
//       tab, or after the desk approved it) is answered "That skill is
//       already SIGNED OFF on the matrix. Nothing was written." before the
//       R1 refusal, whose reading of the matrix would only imply it.
//   S3  for the I6 refusal only, the reason is also read with every format
//       character (\p{Cf}), non-spacing mark (\p{Mn}) and the reason
//       normaliser's set removed: a marker with U+2063, U+200E, U+034F or
//       U+180E inside displays as the marker and is refused. The override
//       recogniser and the stored canonical text are unchanged.
//   PJ6 (joint review S3-LOOKALIKE-MARKER) for the same I6 refusal only, the
//       blank-looking letters U+3164, U+115F, U+1160, U+FFA0 and U+2800 are
//       read as nothing, and the Cyrillic and Greek capitals that look like
//       Latin letters as those letters: "[THR<Cyrillic E>SHOLD OVERRIDE]"
//       displays as the marker and is refused. A reason that is not refused
//       is stored exactly as typed; the override recogniser is unchanged.
//   S4  a plain approval on a queue row that now holds another request is the
//       full rule V refusal ("... Row N on 20 SKILL VALIDATION QUEUE now holds
//       a different ..."), before the reason, as R1 is.
//   I6R1-a  the page no longer refuses a marked reason itself: it sends, and
//       shows the server's answer - I6 while the skill is still READY, the
//       rule V refusal (and the desk read again) once it is not. The page's
//       own alert said "This skill is ready for validation" even after the
//       matrix had stopped saying so.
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

/* ================================================================ */
section('I6  a plain approval of a READY skill whose reason carries the bracketed marker');
const PLAIN_MARKED = 'This skill is ready for validation, so this is not an override. Remove ' + MARK +
  ' from the reason and try again. Nothing was written.';
function logRows(rt) {
  const g = sheet(rt, '21 SKILL SIGN-OFF LOG').grid, h = (g[3] || []).map(String);
  return g.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).map(r => ({ skill: r[h.indexOf('SKILL')], why: r[h.indexOf('RATIONALE')] }));
}
const MARKED = [
  ['marker at the start', MARK + ' observed on two separate shifts'],
  ['marker inside', 'Observed on two shifts; ' + MARK + ' not needed here.'],
  ['lower case', '[threshold override] observed on two separate shifts'],
  ['full-width brackets', U(0xFF3B) + 'THRESHOLD OVERRIDE' + U(0xFF3D) + ' observed on two separate shifts'],
  ['spaced inside', '[ Threshold  Override ] observed on two separate shifts']
];
MARKED.forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const before = snapshot(rt);
    const r = approve(rt, c, why, 'ready', true);
    ok(!r.ok && r.error.message === PLAIN_MARKED && snapshot(rt) === before,
       'I6 desk, ' + label + ': refused, nothing written (' + msg(r).slice(0, 80) + ')');
  });
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', why, { gate: 'ready' }]);
    ok(!r.ok && r.error.message === PLAIN_MARKED && snapshot(rt) === before,
       'I6 person screen, ' + label + ': refused, no queue row, nothing written (' + msg(r).slice(0, 80) + ')');
  });
});
section('I6  controls: bare words, an override, and an older page');
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  const why = 'Not a threshold override: observed on two separate shifts.';
  const r = approve(rt, c, why, 'ready', true);
  const l = logRows(rt).pop() || {};
  ok(r.ok && l.why === why, 'I6 control: the bare words with gate ready are stored as typed (' + show(l.why) + ')');
});
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  const r = approve(rt, c, MARK + ' observed on two separate shifts', 'override', true);
  const l = logRows(rt).pop() || {};
  ok(r.ok && l.why === MARK + ' observed on two separate shifts', 'I6 control: gate override stores one canonical marker (' + show(l.why) + ')');
});
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  const r = approve(rt, c, MARK + ' observed on two separate shifts', undefined, false);
  ok(r.ok, 'I6 control: an older page (no gate) with the marker is an override, as before (' + msg(r).slice(0, 60) + ')');
});

/* ================================================================ */
section('S3  I6 reads the reason with \\p{Cf}, \\p{Mn} and the invisible set removed');
const HIDDEN_MARKED = [
  ['U+2063 inside the marker', '[THRESHOLD' + U(0x2063) + ' OVERRIDE] observed on two separate shifts'],
  ['U+200E inside the marker', '[THRESHOLD ' + U(0x200E) + 'OVERRIDE] observed on two separate shifts'],
  ['U+034F inside the marker', '[THRESHOLD ' + U(0x034F) + 'OVERRIDE] observed on two separate shifts'],
  ['U+180E inside the marker', '[THRESHOLD ' + U(0x180E) + 'OVERRIDE] observed on two separate shifts'],
  ['U+2063 and U+034F inside, at the end', 'Observed on two separate shifts [threshold' + U(0x2063) + U(0x034F) + ' override]']
];
HIDDEN_MARKED.forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const before = snapshot(rt);
    const r = approve(rt, c, why, 'ready', true);
    ok(!r.ok && r.error.message === PLAIN_MARKED && snapshot(rt) === before,
       'S3 desk, ' + label + ': the I6 refusal, nothing written (' + msg(r).slice(0, 80) + ')');
  });
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', why, { gate: 'ready' }]);
    ok(!r.ok && r.error.message === PLAIN_MARKED && snapshot(rt) === before,
       'S3 person screen, ' + label + ': the I6 refusal, no queue row, nothing written (' + msg(r).slice(0, 80) + ')');
  });
});
[['bare words', 'THRESHOLD OVERRIDE not needed; observed on two separate shifts'],
 ['parentheses', '(THRESHOLD OVERRIDE) observed on two separate shifts'],
 ['bare words with U+2063', 'THRESHOLD' + U(0x2063) + ' OVERRIDE not needed; observed on two separate shifts']].forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const r = approve(rt, c, why, 'ready', true);
    const l = logRows(rt).pop() || {};
    ok(r.ok && l.why === why, 'S3 control, ' + label + ' with gate ready: stored as typed (' + show(l.why).slice(0, 80) + ')');
  });
});
guard(function () {
  // The override recogniser and the stored canonical text are as they were:
  // the hidden marker is not a marker to it, so it stays in the typed words.
  const rt = fresh();
  const c = card(rt, 'Intubation');
  const why = HIDDEN_MARKED[0][1];
  const r = approve(rt, c, why, 'override', true);
  const l = logRows(rt).pop() || {};
  ok(r.ok && l.why === MARK + ' ' + why, 'S3 control, gate override: one canonical marker, then the words as typed, as before (' + show(l.why).slice(0, 90) + ')');
});

/* ================================================================ */
section('PJ6  I6 also reads blank-looking letters as nothing and look-alike capitals as Latin');
const LOOKALIKE_MARKED = [
  ['U+3164 between the words', '[THRESHOLD' + U(0x3164) + 'OVERRIDE] observed on two separate shifts'],
  ['U+2800 between the words', '[THRESHOLD' + U(0x2800) + 'OVERRIDE] observed on two separate shifts'],
  ['U+115F after THRESHOLD', '[THRESHOLD' + U(0x115F) + ' OVERRIDE] observed on two separate shifts'],
  ['U+1160 between the words', '[THRESHOLD' + U(0x1160) + 'OVERRIDE] observed on two separate shifts'],
  ['U+FFA0 between the words', '[THRESHOLD' + U(0xFFA0) + 'OVERRIDE] observed on two separate shifts'],
  ['Cyrillic E in THRESHOLD', '[THR' + U(0x0415) + 'SHOLD OVERRIDE] observed on two separate shifts'],
  ['Cyrillic O in THRESHOLD', '[THRESH' + U(0x041E) + 'LD OVERRIDE] observed on two separate shifts'],
  ['Greek E and O', '[THR' + U(0x0395) + 'SHOLD ' + U(0x039F) + 'VERRIDE] observed on two separate shifts'],
  ['Cyrillic T, H, E and O, Greek I', '[' + U(0x0422) + U(0x041D) + 'R' + U(0x0415) + 'S' + U(0x041D) + U(0x041E) + 'LD OVERR' +
                                         U(0x0399) + 'DE] observed on two separate shifts'],
  ['Greek T, H, E, O and I, lower case after', 'Observed on two separate shifts [' + U(0x03A4) + U(0x0397) + 'r' + U(0x0395) +
                                         'shold ' + U(0x039F) + 'verr' + U(0x0399) + 'de]']
];
LOOKALIKE_MARKED.forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const before = snapshot(rt);
    const r = approve(rt, c, why, 'ready', true);
    ok(!r.ok && r.error.message === PLAIN_MARKED && snapshot(rt) === before,
       'PJ6 desk, ' + label + ': the I6 refusal, nothing written (' + msg(r).slice(0, 80) + ')');
  });
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', why, { gate: 'ready' }]);
    ok(!r.ok && r.error.message === PLAIN_MARKED && snapshot(rt) === before,
       'PJ6 person screen, ' + label + ': the I6 refusal, no queue row, nothing written (' + msg(r).slice(0, 80) + ')');
  });
});
[['Greek capitals in brackets that spell no marker', '[' + U(0x03A4) + U(0x0395) + 'ST] observed on two separate shifts'],
 ['a blank-looking letter outside any marker', 'Observed on two' + U(0x3164) + 'separate shifts, calm throughout'],
 ['Cyrillic capitals in bare words', 'THR' + U(0x0415) + 'SHOLD OVERRIDE not needed; observed on two separate shifts']].forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const r = approve(rt, c, why, 'ready', true);
    const l = logRows(rt).pop() || {};
    ok(r.ok && l.why === why, 'PJ6 control, ' + label + ' with gate ready: stored exactly as typed (' + show(l.why).slice(0, 80) + ')');
  });
});
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  const why = LOOKALIKE_MARKED[5][1];
  const r = approve(rt, c, why, 'override', true);
  const l = logRows(rt).pop() || {};
  ok(r.ok && l.why === MARK + ' ' + why, 'PJ6 control, gate override: one canonical marker, then the words as typed, as before (' +
     show(l.why).slice(0, 90) + ')');
});

/* ================================================================ */
section('S2  a repeat Accept on a skill already SIGNED OFF: its own words, before the R1 refusal');
const ALREADY = 'That skill is already SIGNED OFF on the matrix. Nothing was written.';
[['a good reason', GOOD[0][1]], ['a short reason', 'ok fine'], ['blank', '']].forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const first = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', GOOD[0][1], { gate: 'ready' }]);
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', why, { gate: 'ready' }]);
    ok(first.ok && !r.ok && r.error.message === ALREADY && snapshot(rt) === before,
       'S2 accepted in another tab, Accept again with ' + label + ': "' + ALREADY + '" (' + msg(r).slice(0, 90) + ')');
  });
});
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  const first = approve(rt, c, GOOD[0][1], 'ready', true);
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', GOOD[0][1], { gate: 'ready' }]);
  ok(first.ok && !r.ok && r.error.message === ALREADY && snapshot(rt) === before,
     'S2 approved on the desk, then Accept on the person screen: "' + ALREADY + '" (' + msg(r).slice(0, 90) + ')');
});
guard(function () {
  // Control: a skill the matrix no longer calls READY, not signed off, is still the R1 refusal.
  const rt = fresh();
  setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', 'ok fine', { gate: 'ready' }]);
  ok(!r.ok && r.error.message.indexOf(CHANGED) === 0, 'S2 control, not signed off and no longer READY: still the R1 refusal (' + msg(r).slice(0, 70) + ')');
});

/* ================================================================ */
section('S4  a plain approval on a row that now holds another request: the full rule V refusal, before the reason');
function rowNowHolds(rt, c, col, v) {
  const g = sheet(rt, '20 SKILL VALIDATION QUEUE').grid, h = g[3].map(String);
  g[c.row - 1][h.indexOf(col)] = v;
}
[['blank', ''], ['a short reason', 'ok fine'], ['a good reason', GOOD[0][1]]].forEach(function ([label, why]) {
  [['another REQUEST ID, gate closed', 'REQUEST ID', 'OTHER-REQ-1', true, 'a different request'],
   ['another REQUEST ID, gate open', 'REQUEST ID', 'OTHER-REQ-1', false, 'a different request'],
   ['another trainee, gate closed', 'TRAINEE', 'Alex Bramble', true, 'a different trainee']].forEach(function ([what, col, v, close, holds]) {
    guard(function () {
      const rt = fresh();
      const c = card(rt, 'Intubation');
      if (close) setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
      rowNowHolds(rt, c, col, v);
      const before = snapshot(rt);
      const r = approve(rt, c, why, 'ready', true);
      const want = CHANGED + ' Row ' + c.row + ' on 20 SKILL VALIDATION QUEUE now holds ' + holds + '.';
      ok(!r.ok && r.error.message === want && snapshot(rt) === before,
         'S4 ' + what + ', ' + label + ': "... now holds ' + holds + '.", nothing written (' + msg(r).slice(0, 110) + ')');
    });
  });
});

/* ================================================================ */
section('I6R1-a  the page sends a marked reason and shows the server\'s answer');
const PAGE = BUILD === 'onefile'
  ? new Function(fs.readFileSync(ONE, 'utf8') + '\nreturn PORTAL_PAGE_HTML;')()
  : fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8');
const BODY = PAGE.slice(PAGE.lastIndexOf('<script>') + 8, PAGE.lastIndexOf('</script>'));
function mk(id) { return { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }; }
/** The page booted as the Division. Its google.script.run calls go to the
 *  staging server (rt.rpc); each answer reaches the page's own success or
 *  failure handler when flush() runs, as a reply would. */
function pageOn(rt) {
  const nodes = {}, alerts = [], calls = [], pending = [], view = mk('view');
  let viewHtml = '';
  Object.defineProperty(view, 'innerHTML', { get() { return viewHtml; }, set(h) {
    viewHtml = String(h);
    const re = /<(textarea|input|button)\b([^>]*)>/g;
    let m;
    while ((m = re.exec(viewHtml))) { const idm = m[2].match(/\bid="([^"]*)"/); if (idm) nodes[idm[1]] = mk(idm[1]); }
  } });
  nodes.view = view;
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)) };
  const win = { scrollTo() {}, open() { return null; } };
  function chain(h) {
    return new Proxy({}, { get(_, prop) {
      prop = String(prop);
      if (prop === 'withSuccessHandler') return f => chain(Object.assign({}, h, { ok: f }));
      if (prop === 'withFailureHandler') return f => chain(Object.assign({}, h, { fail: f }));
      if (/^with/.test(prop)) return () => chain(h);
      return function () {
        const args = [].slice.call(arguments);
        calls.push({ fn: prop, args: args });
        const r = rt.rpc(DIV, prop, args);
        pending.push(function () { if (r.ok) { if (h.ok) h.ok(r.value); } else if (h.fail) h.fail(r.error); });
      };
    } });
  }
  const google = { script: { get run() { return chain({}); } } };
  const r = rt.rpc(DIV, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  function flush() { for (let n = 0; pending.length && n < 50; n++) pending.shift()(); }
  return { api, nodes, alerts, calls, flush };
}
const READY_CLAIM = /This skill is ready for validation/;
function deskOpen(p) {
  const q = p.api.run('BOOT.data.queue').find(x => x.skill === 'Intubation');
  p.api.run('openSignoff(' + [q.row, q.trainee, q.skill, q.evidence || '', q.requestId || ''].map(v => JSON.stringify(v)).join(',') + ')');
  return q;
}
MARKED.concat(HIDDEN_MARKED).forEach(function ([label, why]) {
  guard(function () {
    // The skill is still READY: the server's I6 answer, on the same screen, the reason kept.
    const rt = fresh();
    const p = pageOn(rt);
    deskOpen(p);
    const before = snapshot(rt);
    p.nodes.why.value = why;
    p.api.run('approve()');
    p.flush();
    const sent = p.calls.filter(c => c.fn === 'approveSignoffV1');
    ok(sent.length === 1 && sent[0].args[1] === why && sent[0].args[3].gate === 'ready' &&
       p.alerts.slice(-1)[0] === PLAIN_MARKED && p.api.run('S.screen') === 'signoff' && p.nodes.why.value === why && snapshot(rt) === before,
       'I6R1-a desk, still READY, ' + label + ': sent as typed, the server\'s I6 answer shown, screen and reason kept, nothing written (' +
       sent.length + ' sent; ' + show(p.alerts.slice(-1)[0] || '').slice(0, 70) + ')');
  });
  guard(function () {
    const rt = fresh();
    const p = pageOn(rt);
    p.api.run('openAcceptSkill("Jamie Rivers","SK-2","Intubation")');
    const ov = p.api.run('S.ctx.acceptOverride');
    const before = snapshot(rt);
    p.nodes.acceptWhy.value = why;
    p.api.run('submitAcceptSkill()');
    p.flush();
    const sent = p.calls.filter(c => c.fn === 'acceptSkillV1');
    ok(!ov && sent.length === 1 && sent[0].args[3] === why && sent[0].args[4].gate === 'ready' &&
       p.alerts.slice(-1)[0] === PLAIN_MARKED && p.nodes.acceptWhy.value === why && snapshot(rt) === before,
       'I6R1-a person screen, still READY, ' + label + ': sent as typed, the server\'s I6 answer shown, reason kept, nothing written (' +
       sent.length + ' sent; ' + show(p.alerts.slice(-1)[0] || '').slice(0, 70) + ')');
  });
});
[MARKED[0], HIDDEN_MARKED[0]].forEach(function ([label, why]) {
  guard(function () {
    // The matrix stops calling the skill READY under the open page: the
    // server's rule V answer, the desk read again, and no alert that says
    // the skill is ready for validation.
    const rt = fresh();
    const p = pageOn(rt);
    deskOpen(p);
    setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
    const before = snapshot(rt);
    p.nodes.why.value = why;
    p.api.run('approve()');
    p.flush();
    const sent = p.calls.filter(c => c.fn === 'approveSignoffV1');
    const said = p.alerts.join(' | ');
    ok(sent.length === 1 && p.alerts.length === 1 && p.alerts[0].indexOf(CHANGED) === 0 && /IN PROGRESS/.test(p.alerts[0]) &&
       !READY_CLAIM.test(said) && p.api.run('S.screen') === 'main' && p.calls.some(c => c.fn === 'refreshV1') && snapshot(rt) === before,
       'I6R1-a desk, no longer READY, ' + label + ': the server\'s rule V answer, the desk read again, never "ready for validation" (' +
       show(said).slice(0, 110) + ')');
  });
  guard(function () {
    const rt = fresh();
    const p = pageOn(rt);
    p.api.run('openAcceptSkill("Jamie Rivers","SK-2","Intubation")');
    setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
    const before = snapshot(rt);
    p.nodes.acceptWhy.value = why;
    p.api.run('submitAcceptSkill()');
    p.flush();
    const sent = p.calls.filter(c => c.fn === 'acceptSkillV1');
    const said = p.alerts.join(' | ');
    ok(sent.length === 1 && p.alerts.length === 1 && p.alerts[0].indexOf(CHANGED) === 0 && /IN PROGRESS/.test(p.alerts[0]) &&
       !READY_CLAIM.test(said) && p.calls.some(c => c.fn === 'refreshV1') && snapshot(rt) === before,
       'I6R1-a person screen, no longer READY, ' + label + ': the server\'s rule V answer, read again, never "ready for validation" (' +
       show(said).slice(0, 110) + ')');
  });
});
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  deskOpen(p);
  const why = 'Not a threshold override: observed on two separate shifts.';
  p.nodes.why.value = why;
  p.api.run('approve()');
  p.flush();
  const sent = p.calls.filter(c => c.fn === 'approveSignoffV1');
  ok(sent.length === 1 && sent[0].args[1] === why && sent[0].args[3].gate === 'ready' && (logRows(rt).pop() || {}).why === why,
     'I6R1-a page control, decision screen: the bare words are sent as typed with gate ready, and stored');
});
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  p.api.run('openAcceptSkill("Jamie Rivers","SK-2","Intubation")');
  const why = 'Not a threshold override: observed on two separate shifts.';
  p.nodes.acceptWhy.value = why;
  p.api.run('submitAcceptSkill()');
  p.flush();
  const sent = p.calls.filter(c => c.fn === 'acceptSkillV1');
  ok(sent.length === 1 && sent[0].args[3] === why && sent[0].args[4].gate === 'ready' && (logRows(rt).pop() || {}).why === why,
     'I6R1-a page control, person screen: the bare words are sent as typed with gate ready, and stored');
});
guard(function () {
  // The page holds no I6 wording of its own any more: the server's is the one shown.
  ok(!/This skill is ready for validation, so this is not an override/.test(BODY) && !/PLAIN_MARKED_/.test(BODY),
     'I6R1-a the page has no I6 alert of its own');
});

/* ================================================================ */
section('R1 follow-up  a row decided since the page read it (a second tab): the row\'s own words, before the gate and the reason');
// The walkthrough's stale-tab step caught this: after R1 a second tab approving
// a request another tab had just approved was answered by the gate ("the matrix
// does not call this READY FOR VALIDATION now: it reads SIGNED OFF") instead of
// the row's own "That row is APPROVED, not OPEN", which says what happened.
[['a good reason', GOOD[0][1]], ['a short reason', 'ok fine'], ['blank', '']].forEach(function ([label, why]) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    const first = approve(rt, c, GOOD[0][1], 'ready', true);
    const before = snapshot(rt);
    const r = approve(rt, c, why, 'ready', true);
    ok(first.ok && !r.ok && /^That row is [A-Z ]+, not OPEN\. Nothing was written\.$/.test(r.error.message) && snapshot(rt) === before,
       'R1 follow-up, approved in another tab, approved again with ' + label + ': "That row is ..., not OPEN", nothing written (' + msg(r).slice(0, 80) + ')');
  });
});
guard(function () {
  // A DECISION on a row still OPEN (the tracker half-way through): its own words too.
  const rt = fresh();
  const c = card(rt, 'Intubation');
  const g = sheet(rt, '20 SKILL VALIDATION QUEUE').grid, h = g[3].map(String);
  g[c.row - 1][h.indexOf('DECISION')] = 'Approve sign-off';
  setM(rt, 'Jamie Rivers', 'SK-2', 'SIGN-OFF', 'SIGNED OFF');
  const before = snapshot(rt);
  const r = approve(rt, c, 'ok fine', 'ready', true);
  ok(!r.ok && /^A decision is already on that row \(Approve sign-off\)\. Nothing was written\./.test(r.error.message) && snapshot(rt) === before,
     'R1 follow-up, a DECISION already on the OPEN row: "A decision is already on that row", nothing written (' + msg(r).slice(0, 80) + ')');
});
guard(function () {
  // Control: an OPEN, undecided row whose gate closed is still the R1 refusal.
  const rt = fresh();
  const c = card(rt, 'Intubation');
  setM(rt, 'Jamie Rivers', 'SK-2', 'SIGN-OFF', 'SIGNED OFF');
  const r = approve(rt, c, 'ok fine', 'ready', true);
  ok(!r.ok && r.error.message.indexOf(CHANGED) === 0, 'R1 follow-up control, the row OPEN and undecided, the matrix signed off: still the R1 refusal');
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
