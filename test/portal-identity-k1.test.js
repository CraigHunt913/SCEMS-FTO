// Field Training (portal) - Phase 3b addendum, verifier v2 on 54f36cc (I1, I2, I3).
//
//   I1  rule K1 everywhere a name picks ONE 01 TRAINEE MASTER row:
//       - exactly one ACTIVE row of the name: that row, whatever cleared or
//         closed rows of the name sit above or below it;
//       - no active row: as before;
//       - MORE THAN ONE active row: fail closed. Every write keyed by the
//         trainee's name refuses with exactly "More than one active trainee
//         row matches this name. The Training Division must correct 01
//         TRAINEE MASTER first. Nothing was written." and writes nothing.
//         The trainee, an FTO and a supervisor get a notice and nothing of
//         either row, and no name-joined record. The Training Division and
//         the Medical Director get the record with a caution.
//   I2  an FTO opens a record only through the row K1 picks: with one active
//       row, a cleared or closed row naming the FTO grants nothing.
//   I3  a 19 SKILL EVIDENCE LOG row belongs to the person the tracker counts
//       it for (computeSkillMatrixV20_8_): the registry TRAINEE whose PERSON
//       ID it carries, else the TRAINEE cell; the record, history and report
//       views use the same rule.
//
// The world: the staging seed, plus a re-enrolled trainee (Alex Bramble: a
// cleared row ABOVE the active row, with another FTO and shift), a second
// re-enrolment with the old row BELOW (Priya Okafor), two ACTIVE rows of one
// name (Kai Fern: two people, two FTOs, two shifts), and PERSON IDs on 19.
// Invented people only (@staging.invalid). Runs on the modular sources AND on
// portal/SCEMS_PORTAL_ONE_FILE.gs (a child process per build).
//
//   node test/portal-identity-k1.test.js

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

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));
const PAGE = BUILD === 'onefile'
  ? new Function(fs.readFileSync(ONE, 'utf8') + '\nreturn PORTAL_PAGE_HTML;')()
  : fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8');

const T0 = '2026-08-19T10:00:00-04:00';
const DOM = '@' + PR.DOMAIN;
const DIV = PR.identityByKey('division').email;
const MD = PR.identityByKey('medical').email;
const SUPA = PR.identityByKey('supervisor').email;
const SUPB = PR.identityByKey('supervisorb').email;
const DANA = PR.identityByKey('fto').email;
const MARCUS = PR.identityByKey('fto2').email;
const JAMIE = PR.identityByKey('trainee').email;
const ALEX = PR.identityByKey('trainee2').email;
const KAI1 = 'kai.fern.one' + DOM, KAI2 = 'kai.fern.two' + DOM;
const REASON = 'Synthetic probe: program requirements reviewed with the officer.';
const K1 = 'More than one active trainee row matches this name. The Training Division must correct 01 TRAINEE MASTER first. Nothing was written.';
const NOTICE_RE = /shares its name with another active enrolment/;
const CAUTION_RE = /active enrolments on 01 TRAINEE MASTER share this name/;
const KAI_MARKS = ['ZQKAI02X', 'ZQKAI02BX', 'ZQKAI03X', 'ZQKAI04X', 'ZQKAI19X', 'ZQKAICOX'];
let wid = 0;
const writeId = () => 'wk1-' + (++wid) + '-' + BUILD;

/* ---------------- the staging book ---------------- */
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function tab(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function hdr(sh) { return (sh.grid[3] || []).map(h => String(h == null ? '' : h).trim().toUpperCase()); }
function rowFor(sh, obj) { return hdr(sh).map(k => (obj[k] === undefined ? '' : obj[k])); }
function addRow(sh, obj) { sh.grid.push(rowFor(sh, obj)); return sh.grid.length; }
function rowsOf(rt, name) {
  const sh = tab(rt, name); const h = hdr(sh);
  return sh.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null))
    .map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; });
}
function bookSnap(rt) { return JSON.stringify(book(rt).sheets.map(s => [s.name, s.grid])); }
function propSnap(rt) { return JSON.stringify(rt.state().scriptProperties); }
const D = s => new Date(s + 'T16:00:00Z');

function world() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: [] });
  const M = tab(rt, '01 TRAINEE MASTER'), H = hdr(M);
  const at = n => M.grid.findIndex((r, i) => i > 3 && r && r[H.indexOf('TRAINEE')] === n);
  // Re-enrolled, the old row ABOVE: Alex Bramble, cleared, another FTO and shift.
  M.grid.splice(at('Alex Bramble'), 0, rowFor(M, { 'TRAINEE': 'Alex Bramble', 'EMPLOYEE ID': 'STG-02-OLD', 'LEVEL': 'EMT',
    'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Marcus Vane', 'START DATE': D('2025-01-06'), 'CURRENT PHASE': 'Phase 4',
    'SET STATUS': 'Cleared / Independent', 'TRAINEE EMAIL': ALEX, 'PHASE START DATE': D('2025-03-01'), 'SHIFT': 'B' }));
  // Re-enrolled, the old row BELOW: Priya Okafor, closed, Dana and shift A.
  M.grid.splice(at('Priya Okafor') + 1, 0, rowFor(M, { 'TRAINEE': 'Priya Okafor', 'EMPLOYEE ID': 'STG-03-OLD', 'LEVEL': 'EMT',
    'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Dana Whitlock', 'START DATE': D('2024-02-05'), 'CURRENT PHASE': 'Phase 2',
    'SET STATUS': 'Closed / Released', 'TRAINEE EMAIL': 'priya.okafor' + DOM, 'PHASE START DATE': D('2024-03-01'), 'SHIFT': 'A' }));
  // Two ACTIVE rows, one name, two people.
  addRow(M, { 'TRAINEE': 'Kai Fern', 'EMPLOYEE ID': 'STG-09', 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Dana Whitlock',
    'START DATE': D('2026-07-01'), 'CURRENT PHASE': 'Phase 2', 'SET STATUS': 'Active', 'TRAINEE EMAIL': KAI1,
    'PHASE START DATE': D('2026-08-01'), 'SHIFT': 'A' });
  addRow(M, { 'TRAINEE': 'Kai Fern', 'EMPLOYEE ID': 'STG-10', 'LEVEL': 'Paramedic', 'ENTRY PROFILE': 'B', 'ASSIGNED FTO': 'Marcus Vane',
    'START DATE': D('2026-06-01'), 'CURRENT PHASE': 'Phase 3', 'SET STATUS': 'Active', 'TRAINEE EMAIL': KAI2,
    'PHASE START DATE': D('2026-07-15'), 'SHIFT': 'B' });
  // Kai Fern's name-joined records (each carries a marker).
  addRow(tab(rt, '02 FTO SHIFT EVAL RAW'), { 'TIMESTAMP': D('2026-08-17'), 'FTO': 'Dana Whitlock', 'TRAINEE': 'Kai Fern',
    'LEVEL': 'EMT', 'PHASE': 'Phase 2', 'SHIFT DATE': D('2026-08-17'), 'STRENGTH': 'ZQKAI02X', 'IMPROVE': 'Slow down.' });
  addRow(tab(rt, '02 FTO SHIFT EVAL RAW'), { 'TIMESTAMP': D('2026-08-17'), 'FTO': 'Marcus Vane', 'TRAINEE': 'Kai Fern',
    'LEVEL': 'Paramedic', 'PHASE': 'Phase 3', 'SHIFT DATE': D('2026-08-17'), 'STRENGTH': 'ZQKAI02BX', 'IMPROVE': 'Talk it out.' });
  addRow(tab(rt, '03 SELF-REFLECTION RAW'), { 'TIMESTAMP': D('2026-08-16'), 'TRAINEE': 'Kai Fern', 'WHAT WENT WELL': 'ZQKAI03X' });
  addRow(tab(rt, '04 URGENT CONCERNS RAW'), { 'TIMESTAMP': D('2026-08-18'), 'CALLED?': 'Yes', 'YOUR NAME': 'Dana Whitlock',
    'TRAINEE INVOLVED': 'Kai Fern', 'WHAT HAPPENED': 'ZQKAI04X synthetic concern.', 'OWNER': 'Division Chief of Training' });
  const coachRow = addRow(tab(rt, 'PORTAL COACHING'), { 'DATE': D('2026-08-18'), 'TRAINEE': 'Kai Fern', 'FROM': 'Dana Whitlock',
    'NOTE': 'ZQKAICOX synthetic coaching.', 'ACKNOWLEDGED': '' });
  addRow(tab(rt, '05 SKILLS PROGRESS'), { 'TRAINEE': 'Kai Fern', 'SKILL': 'Bag-valve-mask', 'STAGE': 'P', 'LAST DATE': D('2026-08-15'),
    'LAST FTO': 'Dana Whitlock', 'LEVEL': 'EMT', 'READINESS': 'READY FOR VALIDATION', 'SIGN-OFF': '', 'DOMAIN': 'Airway',
    'SKILL ID': 'SK-5', 'SUCCESSFUL REPS': 2, 'INDEPENDENT REPS': 1, 'DISTINCT DATES': 1, 'DISTINCT FTOS': 1 });
  addRow(tab(rt, '20 SKILL VALIDATION QUEUE'), { 'READY DATE': D('2026-08-15'), 'TRAINEE': 'Kai Fern', 'SKILL ID': 'SK-5',
    'DOMAIN': 'Airway', 'SKILL': 'Bag-valve-mask', 'EVIDENCE SUMMARY': 'synthetic', 'RECORD STATUS': 'OPEN',
    'LAST EVIDENCE DATE': D('2026-08-15'), 'REQUEST ID': 'STG-QR-K' });
  // PERSON ID on 19 (I3), and the registry TRAINEE rows it points at.
  const EV = tab(rt, '19 SKILL EVIDENCE LOG');
  EV.grid[3].push('PERSON ID');
  const RG = tab(rt, '90 PERSON REGISTRY');
  addRow(RG, { 'PERSON ID': 'STG-T1', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Jamie Rivers', 'NORMALIZED NAME': 'jamie rivers',
    'EMAIL': JAMIE, 'ACTIVE': 'Y' });
  addRow(RG, { 'PERSON ID': 'STG-T3', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Theo Marsh', 'NORMALIZED NAME': '',
    'EMAIL': 'theo.marsh' + DOM, 'ACTIVE': 'N' });            // inactive and no NORMALIZED NAME: still the tracker's owner
  addRow(RG, { 'PERSON ID': 'STG-T9', 'TYPE': 'TRAINEE', 'DISPLAY NAME': '​', 'NORMALIZED NAME': '', 'ACTIVE': 'Y' });   // no name
  const ev = (o) => addRow(EV, Object.assign({ 'TIMESTAMP': D('2026-08-15'), 'SHIFT DATE': D('2026-08-15'), 'FTO': 'Marcus Vane',
    'SKILL': '12-lead acquisition', 'SKILL ID': 'SK-3', 'STAGE': 'P', 'OUTCOME': 'Successful', 'VALIDATION RESULT': 'ACCEPTED' }, o));
  ev({ 'TRAINEE': 'Jamey Rivers', 'NOTE': 'ZQPID1X', 'SOURCE RESPONSE ID': 'STG-R-P1', 'PERSON ID': 'STG-T1' });   // Jamie's ID, misspelt name
  ev({ 'TRAINEE': 'Jamie Rivers', 'NOTE': 'ZQPID2X', 'SOURCE RESPONSE ID': 'STG-R-P2', 'PERSON ID': 'STG-T3' });   // Jamie's name, Theo's ID
  ev({ 'TRAINEE': 'Priya Okafor', 'NOTE': 'ZQPID3X', 'SOURCE RESPONSE ID': 'STG-R-P3', 'PERSON ID': 'STG-P1' });   // a LEADER's ID: the name
  ev({ 'TRAINEE': 'Theo Marsh', 'NOTE': 'ZQPID4X', 'SOURCE RESPONSE ID': 'STG-R-P4', 'PERSON ID': 'STG-T9' });     // a nameless TRAINEE row: the name
  ev({ 'TRAINEE': 'Kai Fern', 'NOTE': 'ZQKAI19X', 'SOURCE RESPONSE ID': 'STG-R-K1', 'SKILL': 'Bag-valve-mask', 'SKILL ID': 'SK-5' });
  return { rt, coachRow };
}
function call(rt, who, fn, args) { return rt.rpc(who, fn, args || []); }
function val(r, what) { if (!r.ok) throw new Error(what + ': ' + r.error.message); return r.value; }
const J = x => JSON.stringify(x);
const leaks = (x, marks) => marks.filter(m => J(x).indexOf(m) >= 0);
const masterOf = (rt, n) => rowsOf(rt, '01 TRAINEE MASTER').filter(r => r['TRAINEE'] === n)
  .map(r => [r['ASSIGNED FTO'], r['CURRENT PHASE'], r['SET STATUS']].join(':'));

/** A write keyed by the name refuses with the K1 words and changes nothing. */
function refusesK1(rt, who, fn, args, prefixOnly) {
  const b0 = bookSnap(rt), p0 = propSnap(rt), out0 = (rt.state().outbox || []).length;
  const r = call(rt, who, fn, args);
  const msg = r.ok ? 'WROTE ' + J(r.value).slice(0, 120) : r.error.message;
  const words = prefixOnly ? msg.indexOf(K1) === 0 : msg === K1;
  const same = bookSnap(rt) === b0 && propSnap(rt) === p0 && (rt.state().outbox || []).length === out0;
  ok(!r.ok && words && same, fn + ' by ' + who.split('@')[0] + ' for a name on two ACTIVE rows: refused with the K1 words' +
     (prefixOnly ? ' (first)' : ' (exactly)') + ', nothing written' + (r.ok || !words || !same
       ? '   [' + msg.replace(/\n/g, ' ').slice(0, 160) + (same ? '' : ' | the book, properties or mail CHANGED') + ']' : ''));
}

/* ================================================================== */
section('I1  exactly one active row: that row, whatever closed rows of the name sit beside it');
/* ================================================================== */
{
  const { rt } = world();
  const home = val(call(rt, ALEX, 'refreshV1'), 'Alex home').data;
  ok(home.phase === 'Phase 3' && home.fto === 'Dana Whitlock' && home.level === 'EMT' && !home.ambiguous,
     'the re-enrolled trainee\'s own home shows the ACTIVE row, not the cleared row above it (' +
     [home.level, home.phase, home.fto].join(' / ') + ')');
  const pd = val(call(rt, DIV, 'personDetailV1', ['Priya Okafor']), 'Priya detail');
  ok(pd.phase4 === true && !pd.caution, 'Division person detail reads the ACTIVE row (Phase 4), not the closed row below it ' +
     '(phase4 ' + pd.phase4 + ')');
  const rep = val(call(rt, DIV, 'traineeReportHtmlV1', ['Alex Bramble']), 'Alex report');
  const html = typeof rep === 'string' ? rep : rep.html;
  ok(/Phase 3/.test(html) && !/Cleared \/ Independent/.test(html) && !CAUTION_RE.test(html),
     'the printable report reads the ACTIVE row (Phase 3, Active), not the cleared row');
  const supA = val(call(rt, SUPA, 'refreshV1'), 'supervisor A').data, supB = val(call(rt, SUPB, 'refreshV1'), 'supervisor B').data;
  ok(supA.trainees.some(t => t.name === 'Alex Bramble') && !supB.trainees.some(t => t.name === 'Alex Bramble'),
     'supervisor shift (rule S) goes through the active row: A shift lists Alex, B shift (the cleared row\'s) does not');
  // Writes go to the one active row.
  let b = masterOf(rt, 'Alex Bramble');
  const adv = call(rt, DIV, 'advanceTraineePhaseV1', ['Alex Bramble', REASON, 'Phase 3']);
  ok(adv.ok && J(masterOf(rt, 'Alex Bramble')) === J([b[0], 'Dana Whitlock:Phase 4:Active']),
     'advance writes the active row and leaves the cleared row alone (' + J(b) + ' -> ' + J(masterOf(rt, 'Alex Bramble')) + ')');
  b = masterOf(rt, 'Alex Bramble');
  const asg = call(rt, DIV, 'assignFtoV1', ['Alex Bramble', 'Marcus Vane']);
  ok(asg.ok && J(masterOf(rt, 'Alex Bramble')) === J([b[0], 'Marcus Vane:Phase 4:Active']),
     'assigning an FTO writes the active row (it used to refuse any name on two rows) (' +
     (asg.ok ? J(masterOf(rt, 'Alex Bramble')) : asg.error.message.slice(0, 100)) + ')');
  const co = call(rt, DANA, 'createCoachingV1', ['Priya Okafor', 'Synthetic coaching note for a closed-row FTO.', writeId()]);
  ok(!co.ok && /not on your line/.test(co.error.message),
     'coaching: the FTO named only on the closed row is not Priya\'s officer (' + (co.ok ? 'WROTE' : co.error.message.slice(0, 80)) + ')');
  const rosa = call(rt, DIV, 'personDetailV1', ['Rosa Quill']);
  ok(rosa.ok && rosa.value.name === 'Rosa Quill', 'a name with no active row opens as before (Rosa Quill, cleared)');
}

/* ================================================================== */
section('I2  an FTO opens a record only through the row K1 picks');
/* ================================================================== */
{
  const { rt } = world();
  const m1 = call(rt, MARCUS, 'recordV1', ['Alex Bramble']);
  ok(!m1.ok, 'the FTO of Alex\'s cleared row cannot open Alex\'s record (' + (m1.ok ? 'OPENED' : m1.error.message) + ')');
  const m2 = call(rt, MARCUS, 'personDetailV1', ['Alex Bramble']);
  ok(!m2.ok, 'nor Alex\'s detail');
  const d1 = call(rt, DANA, 'recordV1', ['Priya Okafor']);
  ok(!d1.ok, 'the FTO of Priya\'s closed row (below the active one) cannot open Priya\'s record (' + (d1.ok ? 'OPENED' : d1.error.message) + ')');
  const d2 = call(rt, DANA, 'personDetailV1', ['Priya Okafor']);
  ok(!d2.ok, 'nor Priya\'s detail (' + (d2.ok ? 'OPENED' : d2.error.message) + ')');
  ok(call(rt, DANA, 'recordV1', ['Alex Bramble']).ok && call(rt, MARCUS, 'recordV1', ['Priya Okafor']).ok,
     'the FTO on the active row opens it (Dana: Alex; Marcus: Priya)');
  ok(call(rt, MARCUS, 'recordV1', ['Rosa Quill']).ok, 'no active row: unchanged (Marcus still opens Rosa Quill\'s record)');
  const list = val(call(rt, MARCUS, 'refreshV1'), 'Marcus list').data.trainees.map(t => t.name);
  ok(list.indexOf('Alex Bramble') < 0 && list.indexOf('Rosa Quill') < 0 && list.indexOf('Priya Okafor') >= 0,
     'the FTO list still leaves out trainees whose only row naming the FTO is closed (' + J(list) + ')');
}

/* ================================================================== */
section('I1  two ACTIVE rows: the trainee, an FTO and a supervisor get a notice and nothing else');
/* ================================================================== */
{
  const { rt } = world();
  [KAI1, KAI2].forEach(function (em, i) {
    const r = val(call(rt, em, 'refreshV1'), 'kai home');
    const d = r.data || {};
    ok(r.viewer.role === 'TRAINEE' && d.ambiguous === true && NOTICE_RE.test(d.notice || '') && /Training Division must correct/.test(d.notice || ''),
       'Kai Fern #' + (i + 1) + ' home: the notice (' + String(d.notice || d.error || J(d)).slice(0, 90) + ')');
    ok(!d.level && !d.phase && !d.fto && !(d.skills || []).length && !(d.coaching || []).length && !(d.forms || []).length &&
       !leaks(d, KAI_MARKS.concat(['Dana Whitlock', 'Marcus Vane', 'Paramedic', 'Phase 2', 'Phase 3'])).length,
       'Kai Fern #' + (i + 1) + ' home: nothing from either row, no name-joined record (' +
       J(leaks(d, KAI_MARKS.concat(['Dana Whitlock', 'Marcus Vane', 'Paramedic', 'Phase 2', 'Phase 3']))) + ')');
    const rec = call(rt, em, 'recordV1', ['Kai Fern']);
    ok(rec.ok && rec.value.ambiguous === true && NOTICE_RE.test(rec.value.notice || '') && !rec.value.sections.length &&
       !leaks(rec.value, KAI_MARKS).length,
       'Kai Fern #' + (i + 1) + ' own record: the notice, no sections, no markers (' +
       (rec.ok ? J(leaks(rec.value, KAI_MARKS)) + ' sections ' + rec.value.sections.length : rec.error.message) + ')');
  });
  [[DANA, 'Dana'], [MARCUS, 'Marcus']].forEach(function ([em, who]) {
    const d = val(call(rt, em, 'refreshV1'), who).data;
    const k = d.trainees.filter(t => t.name === 'Kai Fern');
    ok(k.length === 1 && k[0].ambiguous === true && NOTICE_RE.test(k[0].notice || '') && !k[0].phase && !k[0].level &&
       !(k[0].evalCount) && k[0].lastEval === undefined && !leaks(d, KAI_MARKS).length,
       'FTO ' + who + ': one notice entry for Kai Fern, no phase, level or evaluation data (' + J(k).slice(0, 160) + ')');
    ok(!['due', 'soon'].includes(k[0] && k[0].urgency), 'FTO ' + who + ': the notice is not counted as a file due');
    const rec = call(rt, em, 'recordV1', ['Kai Fern']);
    ok(rec.ok && rec.value.ambiguous === true && NOTICE_RE.test(rec.value.notice || '') && !rec.value.sections.length &&
       !leaks(rec.value, KAI_MARKS).length, 'FTO ' + who + ': Kai Fern\'s record is the notice only (' +
       (rec.ok ? J(leaks(rec.value, KAI_MARKS)) : rec.error.message) + ')');
    const pd = call(rt, em, 'personDetailV1', ['Kai Fern']);
    ok(pd.ok && pd.value.ambiguous === true && NOTICE_RE.test(pd.value.notice || '') && !(pd.value.skills || []).length &&
       !(pd.value.forms || []).length && !leaks(pd.value, KAI_MARKS).length,
       'FTO ' + who + ': Kai Fern\'s detail is the notice only (' + (pd.ok ? J(pd.value).slice(0, 120) : pd.error.message) + ')');
  });
  [[SUPA, 'A'], [SUPB, 'B']].forEach(function ([em, sh]) {
    const d = val(call(rt, em, 'refreshV1'), 'supervisor ' + sh).data;
    const k = d.trainees.filter(t => t.name === 'Kai Fern');
    ok(k.length === 1 && k[0].ambiguous === true && NOTICE_RE.test(k[0].notice || '') && !k[0].phase && !k[0].fto && !k[0].level &&
       !leaks(d, KAI_MARKS).length, 'supervisor ' + sh + ' shift: one notice entry for Kai Fern, nothing from either row (' + J(k).slice(0, 140) + ')');
    ok(!['due', 'soon'].includes(k[0] && k[0].urgency) && d.hotCount === d.trainees.filter(t => t.urgency === 'due' || t.urgency === 'soon').length,
       'supervisor ' + sh + ' shift: the notice is not counted hot');
    ok(!call(rt, em, 'recordV1', ['Kai Fern']).ok, 'supervisor ' + sh + ': still opens no record');
  });
}

/* ================================================================== */
section('I1  two ACTIVE rows: the Training Division and the Medical Director see the record, with a caution');
/* ================================================================== */
{
  const { rt } = world();
  const d = val(call(rt, DIV, 'refreshV1'), 'division').data;
  const kp = d.people.filter(p => p.name === 'Kai Fern');
  ok(kp.length === 2 && kp.every(p => p.ambiguous === true && CAUTION_RE.test(p.caution || '')),
     'Division desk: both Kai Fern entries carry the caution (' + J(kp.map(p => p.caution || '')).slice(0, 160) + ')');
  ok(d.duplicates.indexOf('Kai Fern') >= 0, 'and the duplicate-name list still names it');
  const rec = val(call(rt, DIV, 'recordV1', ['Kai Fern']), 'division record');
  ok(rec.ambiguous === true && CAUTION_RE.test(rec.caution || '') && /cannot be told apart/.test(rec.caution || '') &&
     /rows \d+, \d+/.test(rec.caution || '') && leaks(rec, KAI_MARKS).length === KAI_MARKS.length,
     'Division record: every name-joined record, under the caution (' + String(rec.caution || '').slice(0, 140) + ')');
  const pd = val(call(rt, DIV, 'personDetailV1', ['Kai Fern']), 'division detail');
  ok(CAUTION_RE.test(pd.caution || ''), 'Division person detail carries the caution');
  const rep = val(call(rt, DIV, 'traineeReportHtmlV1', ['Kai Fern']), 'report');
  ok(CAUTION_RE.test(typeof rep === 'string' ? rep : rep.html), 'the printable report carries the caution');
  const inbox = val(call(rt, DIV, 'divisionInboxV1'), 'inbox');
  const kd = (inbox.duplicateSubs || []).filter(x => x.trainee === 'Kai Fern');
  ok(kd.length === 1, 'Settle lists Kai Fern\'s same-day evaluations once, not once per active row (' + kd.length + ')');
  const md = val(call(rt, MD, 'refreshV1'), 'MD').data;
  const kc = (md.cases || []).filter(c => c.trainee === 'Kai Fern');
  ok(kc.length === 1 && kc[0].ambiguous === true && CAUTION_RE.test(kc[0].caution || ''),
     'Medical Director: Kai Fern\'s urgent concern carries the caution (' + J(kc).slice(0, 140) + ')');
  const mrec = val(call(rt, MD, 'recordV1', ['Kai Fern']), 'MD record');
  ok(mrec.ambiguous === true && CAUTION_RE.test(mrec.caution || '') && J(mrec).indexOf('ZQKAI04X') >= 0 &&
     J(mrec).indexOf('ZQKAI03X') < 0, 'Medical Director record: the urgent concern under the caution, and still only that role\'s sources');
}

/* ================================================================== */
section('I1  two ACTIVE rows: every write keyed by the name refuses and writes nothing');
/* ================================================================== */
{
  const { rt, coachRow } = world();
  const b0 = J(masterOf(rt, 'Kai Fern'));
  refusesK1(rt, DIV, 'advanceTraineePhaseV1', ['Kai Fern', REASON, 'Phase 2']);
  refusesK1(rt, DIV, 'advanceTraineePhaseV1', ['Kai Fern', REASON]);
  refusesK1(rt, DIV, 'closeTraineeV1', ['Kai Fern', REASON, 'Active']);
  refusesK1(rt, DIV, 'releaseTraineeV1', ['Kai Fern', REASON, 'Active'], true);
  refusesK1(rt, DIV, 'assignFtoV1', ['Kai Fern', 'Dana Whitlock']);
  refusesK1(rt, DANA, 'createCoachingV1', ['Kai Fern', 'Synthetic duplicate-name coaching probe.', writeId()]);
  refusesK1(rt, DIV, 'createCoachingV1', ['Kai Fern', 'Synthetic duplicate-name coaching probe.', writeId()]);
  refusesK1(rt, DIV, 'acknowledgeFindingV1', ['Kai Fern', 'never evaluated', 'Synthetic: evaluation booked.', 14, writeId()]);
  refusesK1(rt, DIV, 'settleDuplicateV1', ['Kai Fern', '02 FTO SHIFT EVAL RAW', 'DAY:|2026-8-17', 'BOTH_STAND', REASON, '', 'Shift evaluation']);
  refusesK1(rt, KAI1, 'ackCoachingV1', [coachRow]);
  refusesK1(rt, KAI2, 'submitReflectionV1', [{ wentWell: 'Synthetic', wasHard: 'b', workOn: 'c' }, writeId()]);
  refusesK1(rt, DIV, 'acceptSkillV1', ['Kai Fern', 'SK-5', 'Bag-valve-mask', '[THRESHOLD OVERRIDE] ' + REASON, { gate: 'override' }]);
  const q = val(call(rt, DIV, 'refreshV1'), 'desk').data.queue.filter(c => c.requestId === 'STG-QR-K')[0];
  ok(!!q, 'the desk lists Kai Fern\'s open sign-off request');
  if (q) {
    const ex = { trainee: q.trainee, skill: q.skill, skillId: q.skillId, requestId: q.requestId, requested: q.requested || '' };
    refusesK1(rt, DIV, 'approveSignoffV1', [q.row, '[THRESHOLD OVERRIDE] ' + REASON, q.requestId, Object.assign({ gate: 'override' }, ex)]);
    refusesK1(rt, DIV, 'returnSignoffV1', [q.row, REASON, q.requestId, ex]);
  }
  ok(J(masterOf(rt, 'Kai Fern')) === b0, 'both Kai Fern rows are exactly as they were (' + b0 + ')');
  // The same writes still work for a name on one active row (control).
  const co = call(rt, DANA, 'createCoachingV1', ['Jamie Rivers', 'Synthetic control coaching note.', writeId()]);
  ok(co.ok, 'control: coaching for a name on one active row is filed');
}

/* ================================================================== */
section('I3  a 19 row belongs to the person the tracker counts it for (PERSON ID, else the name)');
/* ================================================================== */
{
  const { rt } = world();
  const has = (r, m) => J(r).indexOf(m) >= 0;
  const jr = val(call(rt, DIV, 'recordV1', ['Jamie Rivers']), 'Jamie record');
  const tr = val(call(rt, DIV, 'recordV1', ['Theo Marsh']), 'Theo record');
  const pr = val(call(rt, DIV, 'recordV1', ['Priya Okafor']), 'Priya record');
  ok(has(jr, 'ZQPID1X') && !has(jr, 'ZQPID2X'),
     'Jamie\'s record holds the row with Jamie\'s PERSON ID (misspelt name) and not the row with Theo\'s PERSON ID');
  ok(has(tr, 'ZQPID2X'), 'Theo\'s record holds the row carrying Theo\'s PERSON ID (an inactive registry row with no NORMALIZED NAME)');
  ok(has(pr, 'ZQPID3X') && has(tr, 'ZQPID4X'), 'a PERSON ID on a LEADER row, or on a TRAINEE row with no name, leaves the row with its TRAINEE cell');
  const own = val(call(rt, JAMIE, 'recordV1', ['Jamie Rivers']), 'Jamie own record');
  ok(has(own, 'ZQPID1X') && !has(own, 'ZQPID2X'), 'the trainee\'s own record follows the same rule');
  const rep = val(call(rt, DIV, 'traineeReportHtmlV1', ['Jamie Rivers']), 'Jamie report');
  const html = typeof rep === 'string' ? rep : rep.html;
  ok(html.indexOf('ZQPID1X') >= 0 && html.indexOf('ZQPID2X') < 0, 'and the printable report');
  // Independent count by the tracker's rule (computeSkillMatrixV20_8_), compared with the record's EVIDENCE section.
  const reg = {}; rowsOf(rt, '90 PERSON REGISTRY').forEach(r => {
    const id = String(r['PERSON ID'] || '').trim(); if (!id || String(r['TYPE'] || '').trim() !== 'TRAINEE') return;
    const n = String(r['NORMALIZED NAME'] || '').trim() || String(r['DISPLAY NAME'] || '').replace(/[​-‍﻿Â]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (n) reg[id] = n.toLowerCase();
  });
  const owner = r => (r['PERSON ID'] && reg[String(r['PERSON ID']).trim()]) || String(r['TRAINEE'] || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const ev = rowsOf(rt, '19 SKILL EVIDENCE LOG');
  ['Jamie Rivers', 'Theo Marsh', 'Priya Okafor', 'Alex Bramble'].forEach(function (n) {
    const want = ev.filter(r => owner(r) === n.toLowerCase()).length;
    const rec = val(call(rt, DIV, 'recordV1', [n]), n);
    const sec = rec.sections.filter(s => s.key === 'EVIDENCE')[0];
    const fresh = val(call(rt, DIV, 'personDetailV1', [n]), n).freshness.filter(f => f.key === 'EVIDENCE')[0];
    ok((sec ? sec.count : 0) === want && fresh && fresh.count === want,
       n + ': record and freshness count ' + (sec ? sec.count : 0) + ' / ' + (fresh && fresh.count) + ' evidence rows, the tracker\'s rule ' + want);
  });
}

/* ================================================================== */
section('I1  the page shows the notice and the caution');
/* ================================================================== */
const body = PAGE.slice(PAGE.lastIndexOf('<script>') + 8, PAGE.lastIndexOf('</script>'));
function page(bootObj) {
  const nodes = {}, calls = [];
  const doc = { getElementById: id => (nodes[id] = nodes[id] || { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }) };
  function chain(st) {
    return new Proxy({}, { get(_, prop) {
      if (prop === 'withSuccessHandler') return f => chain(Object.assign({}, st, { ok: f }));
      if (prop === 'withFailureHandler') return f => chain(Object.assign({}, st, { fail: f }));
      if (prop === 'withUserObject') return o => chain(Object.assign({}, st, { user: o }));
      return function () { calls.push({ fn: String(prop), args: [].slice.call(arguments), ok: st.ok, fail: st.fail }); };
    } });
  }
  const google = { script: { get run() { return chain({}); } } };
  const api = new Function('document', 'window', 'alert', 'confirm', 'google',
    body.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) +
    '\nreturn { S: S, render: render, run: function (c) { return eval(c); } };')(doc, { scrollTo() {}, open() { return null; } }, () => {}, () => true, google);
  return { api, html: () => nodes.view.innerHTML, last: n => calls.filter(c => c.fn === n).pop() };
}
const text = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
{
  const { rt } = world();
  const bootOf = em => { const r = val(call(rt, em, 'refreshV1'), em); return { version: 'test', mode: r.mode, viewer: r.viewer, data: r.data, error: '', errorCode: '', mayWrite: r.mayWrite }; };
  const kai = page(bootOf(KAI1));
  const kt = text(kai.html());
  ok(NOTICE_RE.test(kt) && /data-k1="notice"/.test(kai.html()) && !/ZQKAI/.test(kt) && !/Waiting on you/.test(kt),
     'trainee home: the notice is painted, and nothing else of the record (' + kt.slice(0, 140) + ')');
  const recK = val(call(rt, KAI1, 'recordV1', ['Kai Fern']), 'kai rec');
  kai.api.run("openRecord('Kai Fern')"); kai.last('recordV1').ok(recK);
  const rk = text(kai.html());
  ok(NOTICE_RE.test(rk) && !/Nothing on file/.test(rk) && !/submissions? on file/.test(rk),
     'trainee record: the notice, and no "Nothing on file" or submission count (' + rk.slice(0, 140) + ')');
  const fto = page(bootOf(DANA));
  const ft = text(fto.html());
  ok(NOTICE_RE.test(ft) && /Kai Fern/.test(ft) && /data-k1="notice"/.test(fto.html()) && !/openTrainee\(\d+\)[^>]*>[^<]*<span class="bd"><span class="hd"><span class="h">Kai Fern/.test(fto.html()),
     'FTO list: Kai Fern is a notice, not a card that opens the trainee');
  const sup = page(bootOf(SUPA));
  ok(NOTICE_RE.test(text(sup.html())) && /data-k1="notice"/.test(sup.html()), 'supervisor: the notice is painted');
  const md = page(bootOf(MD));
  ok(CAUTION_RE.test(text(md.html())) && /data-k1="caution"/.test(md.html()), 'Medical Director: the caution is on Kai Fern\'s concern');
  const recM = val(call(rt, MD, 'recordV1', ['Kai Fern']), 'md rec');
  md.api.run("openRecord('Kai Fern')"); md.last('recordV1').ok(recM);
  ok(CAUTION_RE.test(text(md.html())) && /data-k1="caution"/.test(md.html()) && /ZQKAI04X/.test(md.html()),
     'Medical Director record: the caution above the urgent concern');
  const div = page(bootOf(DIV));
  const i = val(call(rt, DIV, 'refreshV1'), 'div').data.people.findIndex(p => p.name === 'Kai Fern');
  div.api.run('openPerson(' + i + ')');
  ok(CAUTION_RE.test(text(div.html())) && /data-k1="caution"/.test(div.html()), 'Division person sheet: the caution is painted');
  const recD = val(call(rt, DIV, 'recordV1', ['Kai Fern']), 'div rec');
  div.api.run("openRecord('Kai Fern')"); div.last('recordV1').ok(recD);
  ok(CAUTION_RE.test(text(div.html())) && /data-k1="caution"/.test(div.html()) && /ZQKAI02X/.test(div.html()),
     'Division record: the caution above the records');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
