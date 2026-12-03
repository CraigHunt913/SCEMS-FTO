// Field Training (portal) - sign-off writes, round 8b. Synthetic people only
// (the staging sandbox: invented names, @example.org).
//
//   F1  rule G on the screen: the Division desk cards and the person-screen
//       skill rows carry what the server's own gate reads - the matrix
//       READINESS (STATUS), the SIGN-OFF cell, whether there is a matrix row -
//       and gateReady, true exactly when portalEvidenceGateV1_ opens with no
//       override. The page offers a plain Approve / Accept only on gateReady.
//   F2  R8 (a typed reason, no canned rationale): the minimum is counted on
//       the person's own words. The [THRESHOLD OVERRIDE] marker, invisible
//       characters (U+200B-U+200D, U+2060, U+FEFF, U+00C2, soft hyphen) and
//       whitespace do not count; a reason that is only the marker, only
//       punctuation or only invisible characters is refused. Approve, return
//       and the override (desk and Accept). The minimum stays 8.
//   F3  rule V: the desk card carries the SKILL ID, so a decision sent with it
//       is refused when the live row is the same skill name under another id.
//   F4  every portal write flushes its sheet changes before the lock is
//       released; the coaching repeat check (rule W b) reads PORTAL COACHING
//       itself, not only the PORTAL AUDIT row.
//   F5  the gate reads the matrix row with the exact SKILL ID first, and a
//       row whose SIGN-OFF cell already reads SIGNED OFF needs the override,
//       as plain SIGNED OFF does.
//
// Runs the real portal sources in the staging emulator (staging/core), every
// call marshalled as google.script.run marshals it.
//
//   node test/portal-writes-gate-state.test.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const GE = require(path.join(ROOT, 'staging/core/gas-emulator.js'));
const PR = require(path.join(ROOT, 'staging/core/portal-runtime.js'));
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const ORDER = ['00_Config', '01_Start', '10_Identity', '20_Data', '30_WebApp', '40_Forms', '50_Production',
  '60_History', '70_Backfill', '80_Import', '85_Merge', '87_Settle', '88_Report', '90_Staging', '91_Record',
  '92_Lifecycle', '93_Acknowledge', '94_Assign', '95_Unprocessed', '96_Roster', '97_Rename', '98_Retire',
  '99_AddFto', '99_AddTrainee'];
const SOURCES = ORDER.map(n => ({ name: n, code: fs.readFileSync(path.join(ROOT, 'portal', n + '.gs'), 'utf8') }));
const T0 = Date.parse('2026-08-19T10:00:00-04:00');
const at = min => new Date(T0 + min * 60000).toISOString();
const DIV = PR.identityByKey('division').email;
const FTO = PR.identityByKey('fto').email;
const TRAINEE = PR.identityByKey('trainee').email;
const MARK = '[THRESHOLD OVERRIDE]';
const WHY = 'Synthetic: observed directly on two separate shifts.';

function fresh() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: at(0) });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function dataRows(rt, name) {
  const sd = sheet(rt, name);
  return sd ? sd.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null)) : [];
}
function snapshot(rt) { return JSON.stringify(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid])); }
function desk(rt) { const r = rt.rpc(DIV, 'refreshV1', []); return r.value.data.queue; }
function card(rt, trainee, skill) { return desk(rt).find(q => q.trainee === trainee && (!skill || q.skill === skill)); }
/* As the page builds it (signoffExpect_ in Index.html): from the card shown. */
function expectOf(c) {
  return { trainee: c.trainee, skill: c.skill, skillId: c.skillId || '', requestId: c.requestId || '', requested: c.since || '' };
}
function skillsOf(rt, trainee) {
  const r = rt.rpc(DIV, 'personDetailV1', [trainee]);
  return r.ok ? r.value.skills : null;
}
/* Matrix row of a trainee + SKILL ID (05: TRAINEE, SKILL, STAGE, LAST DATE, LAST FTO, LEVEL, READINESS,
   SIGN-OFF, DOMAIN, SKILL ID, SUCCESSFUL REPS, INDEPENDENT REPS, DISTINCT DATES, DISTINCT FTOS). */
function mrow(rt, trainee, sid) { return sheet(rt, '05 SKILLS PROGRESS').grid.find(r => r && r[0] === trainee && r[9] === sid); }
function addMatrixRow(rt, cells, before) {
  const g = sheet(rt, '05 SKILLS PROGRESS').grid;
  if (before) g.splice(4, 0, cells); else g.push(cells);
}
function addQueueRow(rt, trainee, sid, skill, rid) {
  const q = sheet(rt, '20 SKILL VALIDATION QUEUE');
  q.grid.push([new Date(T0 - 3600000), trainee, sid, 'Trauma', skill, '9 successful', '', '', '', '', '', 'OPEN', '', rid || '']);
  return q.grid.length;
}
function gateOf(rt, trainee, skill, sid, why) {
  return rt.editorRun(DIV, 'portalEvidenceGateV1_', ['Approve sign-off', trainee, skill, sid, why || WHY]).result;
}

/* ================================================================== */
section('F1  The desk card says what the gate reads, and gateReady is the gate opening without an override');
/* ================================================================== */
{
  const rt = fresh();
  // Jamie / Needle decompression: NOT STARTED with stale counts that meet the catalog (1/1/1/1).
  const nd = mrow(rt, 'Jamie Rivers', 'SK-4'); nd[10] = 9; nd[11] = 9; nd[12] = 9; nd[13] = 9;
  addQueueRow(rt, 'Jamie Rivers', 'SK-4', 'Needle decompression', 'QR-SYN-4');
  // Alex / Bag-valve-mask: plain SIGNED OFF on the matrix, an OPEN request anyway.
  addQueueRow(rt, 'Alex Bramble', 'SK-5', 'Bag-valve-mask', 'QR-SYN-5');
  // Sam Ledger / a skill with no matrix row at all.
  addQueueRow(rt, 'Sam Ledger', 'SK-9', 'Skill Nine', 'QR-SYN-9');
  const q = desk(rt);
  const ready = q.find(c => c.skill === 'Intubation');
  const notStarted = q.find(c => c.skill === 'Needle decompression');
  const signedOff = q.find(c => c.skill === 'Bag-valve-mask');
  const noRow = q.find(c => c.skill === 'Skill Nine');
  ok(ready && ready.gateReady === true && ready.readiness === 'READY FOR VALIDATION' && ready.matrixRow === true &&
     ready.signoff === '' && ready.skillId === 'SK-2',
     'READY FOR VALIDATION: gateReady true, READINESS, SIGN-OFF and SKILL ID on the card (' + JSON.stringify(ready && { g: ready.gateReady, r: ready.readiness, s: ready.signoff, id: ready.skillId }) + ')');
  ok(notStarted && notStarted.gateReady === false && notStarted.readiness === 'NOT STARTED' && notStarted.matrixRow === true,
     'NOT STARTED with stale counts that meet the catalog: gateReady false, READINESS NOT STARTED');
  ok(signedOff && signedOff.gateReady === false && signedOff.readiness === 'SIGNED OFF' && signedOff.signoff === 'SIGNED OFF',
     'plain SIGNED OFF: gateReady false, READINESS and SIGN-OFF on the card');
  ok(noRow && noRow.gateReady === false && noRow.matrixRow === false && noRow.readiness === '',
     'no matrix row: gateReady false, matrixRow false');
  // The card and the server agree on every card: gateReady exactly when the gate opens with no marker.
  const agree = q.every(c => (gateOf(rt, c.trainee, c.skill, c.skillId) === '') === (c.gateReady === true));
  ok(agree && q.length === 5, 'on every desk card, gateReady === (the server gate opens without the override) [' + q.length + ' cards]');
  // And the plain approve the page offers only on gateReady really is refused on the others.
  [notStarted, signedOff, noRow].forEach(c => {
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'approveSignoffV1', [c.row, WHY, c.requestId, expectOf(c)]);
    ok(!r.ok && /THRESHOLD OVERRIDE/.test(r.error.message) && snapshot(rt) === before,
       c.skill + ': a plain approve (no marker) is refused and nothing is written');
  });
  // The override the page offers instead: the typed reason with the marker in front.
  const before21 = dataRows(rt, '21 SKILL SIGN-OFF LOG').length;
  const r = rt.rpc(DIV, 'approveSignoffV1', [notStarted.row, MARK + ' ' + WHY, notStarted.requestId, expectOf(notStarted)]);
  const last = dataRows(rt, '21 SKILL SIGN-OFF LOG').pop();
  ok(r.ok && dataRows(rt, '21 SKILL SIGN-OFF LOG').length === before21 + 1 && String(last[5]).indexOf(MARK) === 0,
     'the override path records it, [THRESHOLD OVERRIDE] stamped on the permanent row');
}

section('F1  The person-screen skill rows carry SIGN-OFF and gateReady from the same gate');
{
  const rt = fresh();
  const nd = mrow(rt, 'Jamie Rivers', 'SK-4'); nd[10] = 9; nd[11] = 9; nd[12] = 9; nd[13] = 9;
  const skills = skillsOf(rt, 'Jamie Rivers');
  const by = n => skills.find(s => s.skill === n);
  ok(by('Intubation') && by('Intubation').gateReady === true && by('Intubation').signoff === '',
     'Intubation (READY FOR VALIDATION): gateReady true');
  ok(by('Needle decompression') && by('Needle decompression').gateReady === false &&
     by('Needle decompression').readiness === 'NOT STARTED' && by('Needle decompression').bars.every(b => b.have >= b.need),
     'Needle decompression (NOT STARTED, counts meet every bar): gateReady false');
  ok(by('IV access') && by('IV access').gateReady === false && by('IV access').signoff === 'SIGNED OFF',
     'IV access (SIGNED OFF): gateReady false, SIGN-OFF cell sent');
  const agree = skills.every(s => (gateOf(rt, 'Jamie Rivers', s.skill, s.skillId) === '') === (s.gateReady === true));
  ok(agree, 'on every skill row, gateReady === (the server gate opens without the override)');
  // Accept from the person screen without the marker is refused exactly where gateReady is false.
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-4', 'Needle decompression', WHY]);
  ok(!r.ok && /READY FOR VALIDATION/.test(r.error.message), 'Accept on the NOT STARTED skill without the marker: refused');
  const r2 = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-4', 'Needle decompression', MARK + ' ' + WHY]);
  ok(r2.ok, 'with the marker the override is accepted (' + (r2.ok ? r2.value.slice(0, 40) : r2.error.message) + ')');
}

/* ================================================================== */
section('F2  The minimum reason counts only the person\'s own words (approve, return, override)');
/* ================================================================== */
const BAD = [
  [MARK, /only the \[THRESHOLD OVERRIDE\] marker/, 'only the marker'],
  ['  ' + MARK + '  ', /only the \[THRESHOLD OVERRIDE\] marker/, 'only the marker, padded'],
  ['ok ' + MARK, /own words/, '"ok" and the marker'],
  [MARK + ' ' + MARK, /only the \[THRESHOLD OVERRIDE\] marker/, 'the marker twice'],
  ['\u200B'.repeat(9), /no words in it/, 'nine U+200B'],
  ['\u200C\u200D\u2060\u2060\u200B\u200C\u200D\u2060\u200B', /no words in it/, 'U+200C / U+200D / U+2060'],
  ['\uFEFF'.repeat(9), /Type why|no words in it/, 'nine U+FEFF'],
  ['\u00C2'.repeat(9), /no words in it/, 'nine U+00C2'],
  ['\u00AD'.repeat(9), /no words in it/, 'nine soft hyphens'],
  ['\u00A0'.repeat(9), /Type why/, 'nine NBSP (whitespace)'],
  ['.........', /no words in it, only punctuation/, 'only punctuation'],
  ['!!! ??? ... --- ***', /only punctuation/, 'punctuation with spaces'],
  [MARK + ' ..........', /only punctuation/, 'the marker and punctuation'],
  ['o\u200Bk\u200B \u200Bf\u200Bi\u200Bn\u200Be', /own words/, 'six letters padded with U+200B to 13 characters'],
  ['ok  fine', /own words/, '"ok  fine" (6 own characters, 8 with spaces)'],
  ['\u200B\u200B\u200B\u200B\u200B\u200B\u200B\u200Bab', /own words/, 'two letters and eight U+200B']
];
function deskWorld(state) {
  const rt = fresh();
  if (state) mrow(rt, 'Jamie Rivers', 'SK-2')[6] = state;
  return { rt, c: card(rt, 'Jamie Rivers', 'Intubation') };
}
['approveSignoffV1', 'returnSignoffV1'].forEach(fn => {
  BAD.forEach(([why, re, label]) => {
    const w = deskWorld();
    const before = snapshot(w.rt), n21 = dataRows(w.rt, '21 SKILL SIGN-OFF LOG').length;
    const r = w.rt.rpc(DIV, fn, [w.c.row, why, w.c.requestId, expectOf(w.c)]);
    ok(!r.ok && re.test(r.error.message) && /Nothing was written|Type why/.test(r.error.message) &&
       snapshot(w.rt) === before && dataRows(w.rt, '21 SKILL SIGN-OFF LOG').length === n21,
       fn + ' (READY skill) with ' + label + ': refused, nothing written (' + (r.ok ? 'WROTE' : r.error.message.slice(0, 60)) + ')');
  });
});
BAD.slice(0, 6).forEach(([why, re, label]) => {
  const w = deskWorld('NOT STARTED');
  const before = snapshot(w.rt);
  const r = w.rt.rpc(DIV, 'approveSignoffV1', [w.c.row, why, w.c.requestId, expectOf(w.c)]);
  ok(!r.ok && re.test(r.error.message) && snapshot(w.rt) === before,
     'override on a NOT STARTED skill with ' + label + ': refused, nothing written');
});
BAD.slice(0, 6).concat(BAD.slice(10, 12)).forEach(([why, re, label]) => {
  const rt = fresh();
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-4', 'Needle decompression', why]);
  ok(!r.ok && re.test(r.error.message) && snapshot(rt) === before, 'acceptSkillV1 (override path) with ' + label + ': refused, nothing written');
});
{
  // The minimum is unchanged: exactly 8 characters of own words pass, with the marker or without.
  let w = deskWorld();
  let r = w.rt.rpc(DIV, 'approveSignoffV1', [w.c.row, 'Observed', w.c.requestId, expectOf(w.c)]);
  ok(r.ok, 'exactly 8 own characters ("Observed") still pass on a READY skill');
  w = deskWorld();
  r = w.rt.rpc(DIV, 'returnSignoffV1', [w.c.row, 'One  more rep', w.c.requestId, expectOf(w.c)]);
  ok(r.ok, 'a return with 10 own characters is recorded');
  w = deskWorld('IN PROGRESS');
  r = w.rt.rpc(DIV, 'approveSignoffV1', [w.c.row, MARK + ' Observed', w.c.requestId, expectOf(w.c)]);
  const last = dataRows(w.rt, '21 SKILL SIGN-OFF LOG').pop();
  ok(r.ok && String(last[5]) === MARK + ' Observed', 'an override with 8 own characters is recorded, the reason kept as typed');
  w = deskWorld();
  r = w.rt.rpc(DIV, 'approveSignoffV1', [w.c.row, 'Été vérifié', w.c.requestId, expectOf(w.c)]);
  ok(r.ok, 'accented letters are words');
}

/* ================================================================== */
section('F3  The card carries the SKILL ID, and a decision sent with it is refused on another id');
/* ================================================================== */
{
  const rt = fresh();
  // A desk row with no REQUEST ID (the tracker appends READY rows without one).
  sheet(rt, '20 SKILL VALIDATION QUEUE').grid[4][13] = '';
  const c = card(rt, 'Jamie Rivers', 'Intubation');
  ok(c && c.skillId === 'SK-2' && c.requestId === '', 'the desk card for Jamie Rivers / Intubation carries SKILL ID SK-2');
  // The live row is replaced: the same trainee, the same skill NAME, another SKILL ID.
  sheet(rt, '20 SKILL VALIDATION QUEUE').grid[4][2] = 'SK-22';
  ['approveSignoffV1', 'returnSignoffV1'].forEach(fn => {
    const before = snapshot(rt);
    const r = rt.rpc(DIV, fn, [c.row, WHY, c.requestId, expectOf(c)]);
    ok(!r.ok && /This request has changed since you opened it\. Nothing was written\./.test(r.error.message) &&
       snapshot(rt) === before, fn + ': refused with the rule V words, nothing written for SK-22');
  });
}

/* ================================================================== */
section('F4  Every write flushes before the lock is released');
/* ================================================================== */
let EVENTS = [];
const realCreate = GE.createServices;
GE.createServices = function (o) {
  const built = realCreate.apply(this, arguments);
  const svc = built.services;
  const flush = svc.SpreadsheetApp.flush;
  svc.SpreadsheetApp.flush = function () { EVENTS.push('flush'); return flush.apply(this, arguments); };
  const getLock = svc.LockService.getScriptLock;
  svc.LockService.getScriptLock = function () {
    const l = getLock.apply(this, arguments);
    const tryLock = l.tryLock, release = l.releaseLock;
    l.tryLock = function () { EVENTS.push('lock'); return tryLock.apply(this, arguments); };
    l.releaseLock = function () { EVENTS.push('release'); return release.apply(this, arguments); };
    return l;
  };
  return built;
};
function flushedBeforeRelease(label, who, fn, args, wantOk) {
  const rt = fresh();
  const a = typeof args === 'function' ? args(rt) : args;
  EVENTS = [];
  const r = rt.rpc(who, fn, a);
  const iLock = EVENTS.indexOf('lock'), iRel = EVENTS.lastIndexOf('release'), iFlush = EVENTS.lastIndexOf('flush');
  ok(r.ok === wantOk && iLock >= 0 && iRel > iLock && iFlush > iLock && iFlush < iRel,
     label + ': ' + (r.ok ? 'written' : 'refused') + ', flushed under the lock before it is released [' + EVENTS.join(',') + ']');
}
flushedBeforeRelease('approveSignoffV1', DIV, 'approveSignoffV1', rt => { const c = card(rt, 'Jamie Rivers'); return [c.row, WHY, c.requestId, expectOf(c)]; }, true);
flushedBeforeRelease('returnSignoffV1', DIV, 'returnSignoffV1', rt => { const c = card(rt, 'Jamie Rivers'); return [c.row, WHY, c.requestId, expectOf(c)]; }, true);
flushedBeforeRelease('approveSignoffV1 (refused for the reason)', DIV, 'approveSignoffV1', rt => { const c = card(rt, 'Jamie Rivers'); return [c.row, MARK, c.requestId, expectOf(c)]; }, false);
flushedBeforeRelease('acceptSkillV1', DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', WHY], true);
flushedBeforeRelease('createCoachingV1', FTO, 'createCoachingV1', ['Jamie Rivers', 'Lead the radio report with the vitals.', 'wid-f4-c'], true);
flushedBeforeRelease('submitReflectionV1', TRAINEE, 'submitReflectionV1', [{ wentWell: 'The handover was calm.', wasHard: '', workOn: '' }, 'wid-f4-r'], true);
flushedBeforeRelease('acknowledgeFindingV1', DIV, 'acknowledgeFindingV1', ['Sam Ledger', 'record incomplete', 'Booked a records review on Friday.', 7, 'wid-f4-a'], true);
flushedBeforeRelease('assignFtoV1', DIV, 'assignFtoV1', ['Sam Ledger', 'Marcus Vane'], true);
flushedBeforeRelease('refreshValidationQueueV1', DIV, 'refreshValidationQueueV1', [], true);
flushedBeforeRelease('syncMatrixFromEvidenceV1', DIV, 'syncMatrixFromEvidenceV1', [], true);
flushedBeforeRelease('addTraineeV1', DIV, 'addTraineeV1', [{ name: 'Quinn Example', email: 'quinn.example@example.org', level: 'EMT', phase: 'Phase 1' }], true);
GE.createServices = realCreate;

section('F4  The coaching repeat check reads PORTAL COACHING itself');
function coachWorld() {
  const rt = fresh();
  const NOTE = 'Lead the radio report with the vitals.';
  const r1 = rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', NOTE, 'wid-1']);
  return { rt, NOTE, r1 };
}
function clearAudit(rt) { const a = sheet(rt, 'PORTAL AUDIT'); a.grid = a.grid.slice(0, 4); }
{
  const w = coachWorld();
  const n = dataRows(w.rt, 'PORTAL COACHING').length;
  ok(w.r1.ok && !w.r1.value.duplicate, 'a coaching note is filed');
  clearAudit(w.rt);
  w.rt.setClock(at(5));
  const r = w.rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', w.NOTE, 'wid-2']);
  ok(r.ok && r.value.duplicate === true && dataRows(w.rt, 'PORTAL COACHING').length === n,
     'its audit row gone and another writeId: the same note 5 minutes later is Already saved, from PORTAL COACHING alone');
}
{
  const w = coachWorld();
  const n = dataRows(w.rt, 'PORTAL COACHING').length;
  sheet(w.rt, 'PORTAL AUDIT').grid[3] = ['NOT', 'THE', 'AUDIT', 'HEADERS'];
  w.rt.setClock(at(3));
  const r = w.rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', w.NOTE, 'wid-3']);
  ok(r.ok && r.value.duplicate === true && dataRows(w.rt, 'PORTAL COACHING').length === n,
     'the audit unreadable: the identical note on PORTAL COACHING today is not written again');
}
{
  // Rule W's window is unchanged when the audit row is there.
  const w = coachWorld();
  const n = dataRows(w.rt, 'PORTAL COACHING').length;
  w.rt.setClock(at(14));
  let r = w.rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', w.NOTE, 'wid-4']);
  ok(r.ok && r.value.duplicate === true && dataRows(w.rt, 'PORTAL COACHING').length === n, '14 minutes later, audit present: Already saved');
  w.rt.setClock(at(20));
  r = w.rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', w.NOTE, 'wid-5']);
  ok(r.ok && !r.value.duplicate && dataRows(w.rt, 'PORTAL COACHING').length === n + 1, '20 minutes later, audit present: written (rule W window)');
  // That second filing's audit row is lost; a third try 5 minutes on is a repeat of it.
  const a = sheet(w.rt, 'PORTAL AUDIT');
  const lastCoach = a.grid.map((row, i) => [row, i]).filter(x => x[0] && x[0][1] === 'COACHING FILED').pop();
  a.grid.splice(lastCoach[1], 1);
  w.rt.setClock(at(25));
  r = w.rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', w.NOTE, 'wid-6']);
  ok(r.ok && r.value.duplicate === true && dataRows(w.rt, 'PORTAL COACHING').length === n + 1,
     'two identical notes today, only the first audited (09:00-ish), the second\'s audit lost: the third is Already saved');
  r = w.rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', 'A different note about the radio report.', 'wid-7']);
  ok(r.ok && !r.value.duplicate, 'different words are still written');
}

/* ================================================================== */
section('F5  The gate reads the exact SKILL ID first; a SIGN-OFF cell reading SIGNED OFF needs the override');
/* ================================================================== */
{
  const rt = fresh();
  // A READY row of the same name under another SKILL ID, listed BEFORE Jamie's NOT STARTED SK-4.
  addMatrixRow(rt, ['Jamie Rivers', 'Needle decompression', 'A', '', '', 'Paramedic', 'READY FOR VALIDATION', '', 'Trauma', 'SK-99', 9, 9, 9, 9], true);
  const qRow = addQueueRow(rt, 'Jamie Rivers', 'SK-4', 'Needle decompression', 'QR-SYN-4');
  const c = card(rt, 'Jamie Rivers', 'Needle decompression');
  ok(c && c.gateReady === false && c.readiness === 'NOT STARTED', 'the card reads SK-4\'s own row (NOT STARTED), not the earlier READY SK-99');
  ok(/READY FOR VALIDATION/.test(gateOf(rt, 'Jamie Rivers', 'Needle decompression', 'SK-4')), 'the gate for SK-4 is shut');
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'approveSignoffV1', [qRow, WHY, 'QR-SYN-4', expectOf(c)]);
  ok(!r.ok && /NOT STARTED/.test(r.error.message) && snapshot(rt) === before, 'approving SK-4 without the marker is refused, nothing written');
  const r2 = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-4', 'Needle decompression', WHY]);
  ok(!r2.ok && /NOT STARTED/.test(r2.error.message), 'Accept by SKILL ID reads SK-4\'s row too');
  ok(gateOf(rt, 'Jamie Rivers', 'Needle decompression', 'SK-99') === '', 'SK-99 itself still opens (its own READY row)');
}
{
  // The same name under another SKILL ID is not this skill's row: no row for SK-4 is no pass.
  const rt = fresh();
  const nd = mrow(rt, 'Jamie Rivers', 'SK-4');
  nd[9] = 'SK-98'; nd[6] = 'READY FOR VALIDATION';
  ok(/no row for this skill/.test(gateOf(rt, 'Jamie Rivers', 'Needle decompression', 'SK-4')),
     'only a READY row of the same name under SK-98: the gate for SK-4 finds no row and stays shut');
  ok(gateOf(rt, 'Jamie Rivers', 'Needle decompression', '') === '', 'a request with no SKILL ID still matches by name');
}
['SIGNED OFF', 'Signed Off', ' signed\u00A0off ', 'SIGNED\u200B OFF'].forEach(cellText => {
  const rt = fresh();
  mrow(rt, 'Jamie Rivers', 'SK-2')[7] = cellText;   // READINESS stays READY FOR VALIDATION
  const c = card(rt, 'Jamie Rivers', 'Intubation');
  ok(c && c.gateReady === false && c.signoff === cellText.trim(), JSON.stringify(cellText) + ' in SIGN-OFF, READY in READINESS: the card is not gateReady');
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'approveSignoffV1', [c.row, WHY, c.requestId, expectOf(c)]);
  ok(!r.ok && /SIGNED OFF/.test(r.error.message) && /THRESHOLD OVERRIDE/.test(r.error.message) &&
     /Nothing was written/.test(r.error.message) && snapshot(rt) === before,
     JSON.stringify(cellText) + ': a desk approve without the marker is refused (a second sign-off), nothing written');
  const r2 = rt.rpc(DIV, 'approveSignoffV1', [c.row, MARK + ' ' + WHY, c.requestId, expectOf(c)]);
  ok(r2.ok, JSON.stringify(cellText) + ': with the marker typed it is recorded');
});
{
  const rt = fresh();
  mrow(rt, 'Jamie Rivers', 'SK-2')[7] = 'signed off';
  const skills = skillsOf(rt, 'Jamie Rivers');
  const s = skills.find(x => x.skill === 'Intubation');
  ok(s && s.gateReady === false && s.signoff === 'signed off', 'the person-screen row says so too (gateReady false, SIGN-OFF sent)');
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', WHY]);
  ok(!r.ok && /SIGNED OFF/.test(r.error.message), 'Accept on it without the marker is refused');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
