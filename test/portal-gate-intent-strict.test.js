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

section('I6  the page says the same before it sends');
const PAGE = BUILD === 'onefile'
  ? new Function(fs.readFileSync(ONE, 'utf8') + '\nreturn PORTAL_PAGE_HTML;')()
  : fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8');
const BODY = PAGE.slice(PAGE.lastIndexOf('<script>') + 8, PAGE.lastIndexOf('</script>'));
function mk(id) { return { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }; }
/** The page booted as the Division, its google.script.run calls recorded. */
function pageOn(rt) {
  const nodes = {}, alerts = [], calls = [], view = mk('view');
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
  function chain() {
    return new Proxy({}, { get(_, prop) {
      if (/^with/.test(String(prop))) return () => chain();
      return function () { calls.push({ fn: String(prop), args: [].slice.call(arguments) }); };
    } });
  }
  const google = { script: { get run() { return chain(); } } };
  const r = rt.rpc(DIV, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  return { api, nodes, alerts, calls };
}
MARKED.concat([['bare words (control)', 'Not a threshold override: observed on two separate shifts.']]).forEach(function ([label, why]) {
  const control = /control/.test(label);
  guard(function () {
    const rt = fresh();
    const p = pageOn(rt);
    const q = p.api.run('BOOT.data.queue').find(x => x.skill === 'Intubation');
    p.api.run('openSignoff(' + [q.row, q.trainee, q.skill, q.evidence || '', q.requestId || ''].map(v => JSON.stringify(v)).join(',') + ')');
    p.nodes.why.value = why;
    p.api.run('approve()');
    const sent = p.calls.filter(c => c.fn === 'approveSignoffV1');
    if (control) ok(sent.length === 1 && sent[0].args[1] === why && sent[0].args[3].gate === 'ready', 'I6 page control, decision screen: the bare words are sent as typed with gate ready');
    else ok(sent.length === 0 && p.alerts.indexOf(PLAIN_MARKED) >= 0,
            'I6 page, decision screen, ' + label + ': nothing sent, the page says why (' + show(p.alerts.slice(-1)[0] || '').slice(0, 80) + ')');
  });
  guard(function () {
    const rt = fresh();
    const p = pageOn(rt);
    p.api.run('openAcceptSkill("Jamie Rivers","SK-2","Intubation")');
    const ov = p.api.run('S.ctx.acceptOverride');
    p.nodes.acceptWhy.value = why;
    p.api.run('submitAcceptSkill()');
    const sent = p.calls.filter(c => c.fn === 'acceptSkillV1');
    if (control) ok(!ov && sent.length === 1 && sent[0].args[3] === why && sent[0].args[4].gate === 'ready', 'I6 page control, person screen: the bare words are sent as typed with gate ready');
    else ok(!ov && sent.length === 0 && p.alerts.indexOf(PLAIN_MARKED) >= 0,
            'I6 page, person screen (Accept on tracker), ' + label + ': nothing sent, the page says why (' + show(p.alerts.slice(-1)[0] || '').slice(0, 80) + ')');
  });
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
