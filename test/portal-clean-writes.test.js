// Field Training (portal) - cleanup round: sign-off writes and the report.
// Synthetic people only (the staging sandbox: invented names, @staging.invalid).
//
//   P1   a trainee name that cleans to '' (only spaces or invisible
//        characters) is no trainee on the write paths: it is refused, or it
//        matches nothing - never the matrix, queue or evidence rows whose
//        TRAINEE cell is blank.
//   P3 / P8b  DECIDED BY PERSON ID: the registry PERSON ID when exactly one
//        ACTIVE 90 PERSON REGISTRY row has the account's email and its PERSON
//        ID is non-blank, else the email. ACTIVE 'N' / 'No' (any case,
//        trimmed, invisible characters removed) is inactive; blank is active;
//        rows are counted, not distinct ids. The cases are the shared table
//        scratchpad p8/personid-table.json (copied into this file). A roster
//        ACTIVE cell is read the same way: invisible characters removed first,
//        so 'N' + U+200B is inactive (fail closed).
//   P6a  the [THRESHOLD OVERRIDE] marker is recognised in any case and
//        spacing, with ASCII or full-width brackets; every occurrence is
//        removed and the stored reason carries exactly one canonical
//        '[THRESHOLD OVERRIDE] ' in front. Review F1 (review8c): the brackets
//        are required. The words with no brackets used to count as the marker
//        (and were deleted from the stored reason); they are the person's own
//        words now, so the two assertions that encoded that are changed to
//        the corrected behaviour (marked "review F1" below).
//   P6b  the reason minimum counts letters and digits in any script (8).
//   P6d  any non-blank SIGN-OFF counts as signed off for the gate, and two
//        matrix rows of one trainee and one SKILL ID count as signed off if
//        either is.
//   P7b  the printable report: a caution that the Drive trash state of the
//        other book could not be confirmed is a neutral "Note:", not the red
//        "Not in this report:" (nothing is left out).
//
// Runs the real portal sources in the staging emulator (staging/core).
//
//   node test/portal-clean-writes.test.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PR = require(path.join(ROOT, 'staging/core/portal-runtime.js'));
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function show(x) { return String(JSON.stringify(x)).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); }

const ORDER = fs.readdirSync(path.join(ROOT, 'portal')).filter(f => /^\d\d_.*\.gs$/.test(f)).sort();
const SOURCES = ORDER.map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(ROOT, 'portal', n), 'utf8') }));
const T0 = Date.parse('2026-08-19T10:00:00-04:00');
const at = min => new Date(T0 + min * 60000).toISOString();
const DIV = PR.identityByKey('division').email;
const MARK = '[THRESHOLD OVERRIDE]';
const WHY = 'Synthetic: observed directly on two separate shifts.';

function fresh(fixtures) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: at(0), fixtures: fixtures || [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function snapshot(rt) { return JSON.stringify(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid])); }
function run(rt, fn, args) { const r = rt.editorRun(DIV, fn, args); return r.result; }
function desk(rt) { return rt.rpc(DIV, 'refreshV1', []).value.data.queue; }
function expectOf(c) {
  return { trainee: c.trainee, skill: c.skill, skillId: c.skillId || '', requestId: c.requestId || '', requested: c.since || '' };
}
function addQueueRow(rt, trainee, sid, skill, rid) {
  sheet(rt, '20 SKILL VALIDATION QUEUE').grid.push([new Date(T0 - 3600000), trainee, sid, 'Trauma', skill, '9 successful',
    '', '', '', '', '', 'OPEN', '', rid || '']);
}
/* Matrix (05): TRAINEE, SKILL, STAGE, LAST DATE, LAST FTO, LEVEL, READINESS, SIGN-OFF, DOMAIN, SKILL ID, 4 counts. */
function mrow(rt, trainee, sid) { return sheet(rt, '05 SKILLS PROGRESS').grid.find(r => r && r[0] === trainee && r[9] === sid); }
const lastLog = rt => { const g = sheet(rt, '21 SKILL SIGN-OFF LOG').grid; return g[g.length - 1]; };

/* ================================================================== */
section('P1  A name that cleans to \'\' is no trainee on the write paths');
/* ================================================================== */
const BLANKS = ['\u200B', '\uFEFF', '\u200C\u200D', ' \u00C2 ', '   '];
function nameless(rt) {
  // Rows whose TRAINEE cell is blank: what a '' join key would find.
  sheet(rt, '05 SKILLS PROGRESS').grid.push(['', 'Intubation', 'I', '', '', 'Paramedic', 'READY FOR VALIDATION', '', 'Airway', 'SK-2', 4, 2, 2, 2]);
  addQueueRow(rt, '', 'SK-2', 'Intubation', 'QR-NONAME');
  // Laid out by the tab's own header row; ACCEPTED, so it is a row the count would take under a '' key.
  const evg = sheet(rt, '19 SKILL EVIDENCE LOG').grid, when = new Date(T0 - 9 * 86400000);
  const cells = { 'TIMESTAMP': when, 'SHIFT DATE': when, 'EVENT DATE': when, 'TRAINEE': '', 'FTO': 'Dana Whitlock',
    'SKILL': 'Intubation', 'SKILL ID': 'SK-2', 'STAGE': 'I', 'OUTCOME': 'Successful', 'SOURCE RESPONSE ID': 'R-NONAME',
    'VALIDATION RESULT': 'ACCEPTED' };
  evg.push(evg[3].map(h => (cells[h] === undefined ? '' : cells[h])));
}
BLANKS.forEach(function (nm) {
  const label = show(nm);
  {
    const rt = fresh(); nameless(rt);
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', [nm, 'SK-2', 'Intubation', WHY]);
    const r2 = rt.rpc(DIV, 'acceptSkillV1', [nm, 'SK-2', 'Intubation', MARK + ' ' + WHY]);
    ok(!r.ok && !r2.ok && /Missing trainee/.test(r.error.message) && /Missing trainee/.test(r2.error.message) && snapshot(rt) === before,
       'acceptSkillV1(' + label + '): refused as no trainee, with or without the override; nothing written (' +
       (r.ok ? 'WROTE' : r.error.message.slice(0, 50)) + ')');
    const c = rt.rpc(DIV, 'createCoachingV1', [nm, 'Synthetic coaching note text.', 'w-' + label]);
    ok(!c.ok && /Pick a trainee/.test(c.error.message) && snapshot(rt) === before,
       'createCoachingV1(' + label + '): "Pick a trainee", nothing written');
    ok(run(rt, 'evidenceCountsForSkillV1_', [nm, 'Intubation', 'SK-2']) === null,
       'evidenceCountsForSkillV1_(' + label + '): no counts (not the blank-name evidence rows)');
    let msg = '';
    try { run(rt, 'ensureOpenQueueRowForSkillV1_', [nm, 'Intubation', 'SK-2', null]); } catch (e) { msg = String(e.message || e); }
    const ens = rt.editorRun(DIV, 'ensureOpenQueueRowForSkillV1_', [nm, 'Intubation', 'SK-2', null]);
    ok(!ens.result && snapshot(rt) === before,
       'ensureOpenQueueRowForSkillV1_(' + label + '): finds no queue row and appends none (' + show(ens.result || '').slice(0, 40) + ')');
    ok(run(rt, 'touchMatrixAfterSignoffV1_', [nm, 'Intubation', 'SK-2', 'Approve sign-off', DIV, new Date(T0), WHY]) === 0 &&
       snapshot(rt) === before,
       'touchMatrixAfterSignoffV1_(' + label + '): touches no row (the blank-name matrix row stays as it was)');
    const seeded = run(rt, 'seedSkillMatrixForTraineeV1_', [nm, 'Paramedic']);
    ok(seeded && seeded.ok === false && seeded.added === 0 && snapshot(rt) === before,
       'seedSkillMatrixForTraineeV1_(' + label + '): seeds nothing (' + show(seeded) + ')');
  }
});
{
  // A matrix row whose TRAINEE cleans to '' does not get a queue row.
  const rt = fresh();
  sheet(rt, '05 SKILLS PROGRESS').grid.push(['\u200B', 'Intubation', 'I', '', '', 'Paramedic', 'READY FOR VALIDATION', '', 'Airway', 'SK-2', 4, 2, 2, 2]);
  const q = sheet(rt, '20 SKILL VALIDATION QUEUE');
  const n = q.grid.length;
  const r = rt.rpc(DIV, 'refreshValidationQueueV1', []);
  ok(r.ok && q.grid.length === n, 'refreshValidationQueueV1: a READY matrix row with an invisible-only TRAINEE adds no queue row (' +
     (r.ok ? r.value.added : r.error.message) + ' added)');
}
{
  // sameNameV1_: two names that both clean to '' are not the same person (the createCoachingV1 FTO check).
  const rt = fresh();
  ok(run(rt, 'sameNameV1_', ['', '\u200B']) === false && run(rt, 'sameNameV1_', [' ', '']) === false &&
     run(rt, 'sameNameV1_', ['Dana  Whitlock', 'dana whitlock']) === true,
     'sameNameV1_: blank never equals blank; real names still match after cleaning');
}

/* ================================================================== */
section('P3 / P8b  DECIDED BY PERSON ID from the registry (the shared table)');
/* ================================================================== */
// From scratchpad p8/personid-table.json (written by the tracker cleanup), copied here so the suite stands alone.
const ACTOR = 'actor@example.invalid';
const TABLE_HEADERS = ['PERSON ID', 'TYPE', 'DISPLAY NAME', 'NORMALIZED NAME', 'EMPLOYEE ID', 'EMAIL', 'CERT LEVEL', 'SHIFT',
  'TRAINS EMT', 'TRAINS AEMT', 'TRAINS PARAMEDIC', 'ROLE', 'ACTIVE', 'SOURCE', 'CREATED', 'NOTES'];
const A = ACTOR, O = 'other@example.invalid';
const PID_CASES = [
  { id: 'P01', title: 'no 90 PERSON REGISTRY tab', noRegistry: true, rows: [], expect: 'EMAIL' },
  { id: 'P02', title: '0 rows have the email', rows: [{ 'PERSON ID': 'SYN-P2', EMAIL: O, ACTIVE: 'Y' }], expect: 'EMAIL' },
  { id: 'P03', title: '1 active row (Y) with a PERSON ID', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }, { 'PERSON ID': 'SYN-P2', EMAIL: O, ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P04', title: '1 active row (ACTIVE blank) with a PERSON ID', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: '' }], expect: 'SYN-P1' },
  { id: 'P05', title: '1 active row with a blank PERSON ID', rows: [{ 'PERSON ID': '', EMAIL: A, ACTIVE: 'Y' }], expect: 'EMAIL' },
  { id: 'P06', title: '1 active row whose PERSON ID is only spaces', rows: [{ 'PERSON ID': '   ', EMAIL: A, ACTIVE: 'Y' }], expect: 'EMAIL' },
  { id: 'P07', title: '2 active rows, different PERSON IDs', rows: [{ 'PERSON ID': 'SYN-P1', TYPE: 'LEADER', EMAIL: A, ACTIVE: 'Y' }, { 'PERSON ID': 'SYN-P2', TYPE: 'FTO', EMAIL: A, ACTIVE: 'Y' }], expect: 'EMAIL' },
  { id: 'P08', title: '2 active rows, the same PERSON ID', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }, { 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: '' }], expect: 'EMAIL' },
  { id: 'P09', title: '2 active rows, one PERSON ID and one blank', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }, { 'PERSON ID': '', EMAIL: A, ACTIVE: 'Y' }], expect: 'EMAIL' },
  { id: 'P10', title: '1 active + 1 inactive (N)', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }, { 'PERSON ID': 'SYN-P2', EMAIL: A, ACTIVE: 'N' }], expect: 'SYN-P1' },
  { id: 'P11', title: '1 inactive (N) above 1 active', rows: [{ 'PERSON ID': 'SYN-P2', EMAIL: A, ACTIVE: 'N' }, { 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P12', title: 'only an inactive (N) row has the email', rows: [{ 'PERSON ID': 'SYN-P2', EMAIL: A, ACTIVE: 'N' }], expect: 'EMAIL' },
  { id: 'P13', title: 'inactive written n (lower case) + 1 active', rows: [{ 'PERSON ID': 'SYN-P2', EMAIL: A, ACTIVE: 'n' }, { 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P14', title: "inactive written ' No ' + 1 active", rows: [{ 'PERSON ID': 'SYN-P2', EMAIL: A, ACTIVE: ' No ' }, { 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P15', title: 'only an inactive (NO) row has the email', rows: [{ 'PERSON ID': 'SYN-P2', EMAIL: A, ACTIVE: 'NO' }], expect: 'EMAIL' },
  { id: 'P16', title: 'inactive written N + U+200B + 1 active', rows: [{ 'PERSON ID': 'SYN-P2', EMAIL: A, ACTIVE: 'N\u200B' }, { 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P17', title: 'inactive written U+FEFF + No + U+00A0 + 1 active', rows: [{ 'PERSON ID': 'SYN-P2', EMAIL: A, ACTIVE: '\uFEFFNo\u00A0' }, { 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P18', title: "ACTIVE 'Yes' is active", rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Yes' }], expect: 'SYN-P1' },
  { id: 'P19', title: 'registry EMAIL in another case', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: 'ACTOR@Example.INVALID', ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P20', title: 'registry EMAIL with surrounding spaces', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: '  actor@example.invalid ', ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P21', title: 'the acting email in another case and with spaces', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A, ACTIVE: 'Y' }], actor: ' Actor@Example.Invalid ', expect: 'SYN-P1' },
  { id: 'P22', title: 'PERSON ID with surrounding spaces is written trimmed', rows: [{ 'PERSON ID': ' SYN-P1 ', EMAIL: A, ACTIVE: 'Y' }], expect: 'SYN-P1' },
  { id: 'P23', title: 'no ACTIVE column: 1 row with the email', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A }], headers: ['PERSON ID', 'TYPE', 'DISPLAY NAME', 'EMAIL', 'ROLE'], expect: 'SYN-P1' },
  { id: 'P24', title: 'no ACTIVE column: 2 rows with the email', rows: [{ 'PERSON ID': 'SYN-P1', EMAIL: A }, { 'PERSON ID': 'SYN-P2', EMAIL: A }], headers: ['PERSON ID', 'TYPE', 'DISPLAY NAME', 'EMAIL', 'ROLE'], expect: 'EMAIL' },
  { id: 'P25', title: 'no PERSON ID column', rows: [{ EMAIL: A, ACTIVE: 'Y' }], headers: ['TYPE', 'DISPLAY NAME', 'EMAIL', 'ROLE', 'ACTIVE'], expect: 'EMAIL' },
  { id: 'P26', title: 'no EMAIL column', rows: [{ 'PERSON ID': 'SYN-P1', ACTIVE: 'Y' }], headers: ['PERSON ID', 'TYPE', 'DISPLAY NAME', 'ROLE', 'ACTIVE'], expect: 'EMAIL' }
];
// When the tracker cleanup's own copy of the table is beside this run, it must be this table.
const SHARED = path.join(ROOT, '..', 'p8', 'personid-table.json');
if (fs.existsSync(SHARED)) {
  const t = JSON.parse(fs.readFileSync(SHARED, 'utf8'));
  ok(JSON.stringify(t.cases.map(c => [c.id, c.rows, c.expect, c.actor || '', c.headers || '', !!c.noRegistry])) ===
     JSON.stringify(PID_CASES.map(c => [c.id, c.rows, c.expect, c.actor || '', c.headers || '', !!c.noRegistry])) &&
     JSON.stringify(t.headers) === JSON.stringify(TABLE_HEADERS) && t.actor === ACTOR,
     'the shared table (p8/personid-table.json) is the table this file holds (' + t.cases.length + ' cases)');
}
/* Replace 90 PERSON REGISTRY with a case's rows; actorEmail stands in for actor@example.invalid. */
function registryCase(rt, c, actorEmail) {
  const b = book(rt);
  const i = b.sheets.findIndex(s => s.name === '90 PERSON REGISTRY');
  if (c.noRegistry) { if (i >= 0) b.sheets.splice(i, 1); return; }
  const H = c.headers || TABLE_HEADERS;
  const swap = e => (/^\s*actor@example\.invalid\s*$/i.test(e)
    ? e.replace(/actor@example\.invalid/i, m => (m === m.toUpperCase() ? actorEmail.toUpperCase()
      : (m === 'actor@example.invalid' ? actorEmail : actorEmail.toUpperCase().slice(0, 1) + actorEmail.slice(1))))
    : e);
  const grid = b.sheets[i].grid.slice(0, 3).concat([H.slice()]);
  c.rows.forEach(r => grid.push(H.map(h => (h === 'EMAIL' && r[h] != null ? swap(r[h]) : (r[h] === undefined ? '' : r[h])))));
  b.sheets[i].grid = grid;
}
PID_CASES.forEach(function (c) {
  const rt = fresh();
  registryCase(rt, c, ACTOR);
  const got = run(rt, 'registryPersonIdForEmailV1_', [c.actor || ACTOR]);
  const want = c.expect === 'EMAIL' ? '' : c.expect;
  ok(got === want, c.id + ' ' + c.title + ': ' + (want ? want : 'the email') + ' (got ' + show(got || 'the email') + ')');
});
// End to end: an approval writes DECIDED BY PERSON ID on 21 SKILL SIGN-OFF LOG.
['P03', 'P08', 'P09', 'P14', 'P15', 'P17', 'P19', 'P20', 'P07'].forEach(function (id) {
  const c = PID_CASES.find(x => x.id === id);
  const rt = fresh();
  registryCase(rt, c, DIV);
  const log = sheet(rt, '21 SKILL SIGN-OFF LOG');
  log.grid[3].push('DECIDED BY PERSON ID');
  const card = desk(rt).find(q => q.skill === 'Intubation');
  const r = rt.rpc(DIV, 'approveSignoffV1', [card.row, WHY, card.requestId, expectOf(card)]);
  const H = log.grid[3];
  const cell = r.ok ? lastLog(rt)[H.indexOf('DECIDED BY PERSON ID')] : '(refused)';
  const want = c.expect === 'EMAIL' ? DIV : c.expect;
  ok(r.ok && cell === want, id + ' end to end: DECIDED BY PERSON ID = ' + (c.expect === 'EMAIL' ? 'the email' : c.expect) +
     (cell === want ? '' : ' (got ' + show(cell === DIV ? 'the email' : cell) + ')'));
});

// CONTRACT "Registry ACTIVE for roles" (lead): an ACTIVE cell that only N / No (or a word list) makes
// inactive is read with invisible characters removed, so 'N' + U+200B, or U+200B + 'N', is inactive.
{
  const FTO = PR.identityByKey('fto').email;
  [['\u200BN', true], ['\uFEFFNo', true], ['Re\u200Btired', true], ['N\u200B', true], ['\u200B', false], ['Yes', false]].forEach(function (c) {
    const rt = fresh();
    const ro = sheet(rt, '22 FTO ROSTER');
    const H = ro.grid[3];
    const row = ro.grid.find((r, i) => i > 3 && r && r[H.indexOf('EMAIL')] === FTO);
    row[H.indexOf('ACTIVE')] = c[0];
    const r = rt.rpc(FTO, 'refreshV1', []);
    const role = r.ok && r.value.viewer ? r.value.viewer.role : '(error)';
    ok(c[1] ? role !== 'FTO' : role === 'FTO',
       '22 FTO ROSTER ACTIVE ' + show(c[0]) + ': ' + (c[1] ? 'inactive, no FTO screen' : 'still active') + ' (role ' + role + ')');
  });
}

/* ================================================================== */
section('P6a  The override marker: recognised in any bracketed form, stored once, canonical, in front');
/* ================================================================== */
const LOOKALIKES = [
  ['[threshold override] ' + WHY, 'lower case'],
  ['[Threshold  Override] ' + WHY, 'two spaces'],
  ['[THRESHOLD\u00A0OVERRIDE] ' + WHY, 'NBSP'],
  ['\uFF3BTHRESHOLD OVERRIDE\uFF3D ' + WHY, 'full-width brackets'],
  [WHY + ' [threshold override]', 'at the end'],
  ['Synthetic: obse[THRESHOLD OVERRIDE]rved directly on two separate shifts.', 'inside a word'],
  [MARK + ' ' + WHY + ' ' + MARK, 'twice'],
  ['[THRE\u200BSHOLD OVERRIDE] ' + WHY, 'a zero-width space inside']
];
LOOKALIKES.forEach(function (m) {
  const rt = fresh();
  // Needle decompression (SK-4): NOT STARTED, so only an override opens it.
  addQueueRow(rt, 'Jamie Rivers', 'SK-4', 'Needle decompression', 'QR-SYN-4');
  const card = desk(rt).find(q => q.skill === 'Needle decompression');
  const r = rt.rpc(DIV, 'approveSignoffV1', [card.row, m[0], card.requestId, expectOf(card)]);
  const logged = r.ok ? lastLog(rt)[5] : '';
  const queued = r.ok ? sheet(rt, '20 SKILL VALIDATION QUEUE').grid[card.row - 1][10] : '';
  ok(r.ok && logged === MARK + ' ' + WHY && queued === MARK + ' ' + WHY,
     'approve with the marker ' + m[1] + ': accepted as an override; the log and the queue hold one canonical marker in front (' +
     (r.ok ? show(logged).slice(0, 70) : r.error.message.slice(0, 70)) + ')');
});
// Review F1: 'THRESHOLD OVERRIDE ' with no brackets used to be accepted here as
// the marker (and taken out of the stored reason). The words alone are the
// person's own words: no override, so the gate refuses it on a NOT STARTED
// skill and nothing is written.
{
  const rt = fresh();
  addQueueRow(rt, 'Jamie Rivers', 'SK-4', 'Needle decompression', 'QR-SYN-4');
  const before = snapshot(rt);
  const card = desk(rt).find(q => q.skill === 'Needle decompression');
  const r = rt.rpc(DIV, 'approveSignoffV1', [card.row, 'THRESHOLD OVERRIDE ' + WHY, card.requestId, expectOf(card)]);
  ok(!r.ok && /does not call this READY FOR VALIDATION/.test(r.error.message) && snapshot(rt) === before,
     'approve with the words and no brackets (review F1): not the marker, so no override; refused by the gate, nothing written');
}
{
  const rt = fresh();
  addQueueRow(rt, 'Jamie Rivers', 'SK-4', 'Needle decompression', 'QR-SYN-4');
  const before = snapshot(rt);
  // Review F1: 'threshold  override' (no brackets) was in this list as a
  // marker-only reason; it is 17 letters of the person's own words now, and
  // is checked below the list instead.
  ['[threshold override]', '\uFF3BTHRESHOLD OVERRIDE\uFF3D', '[THRESHOLD OVERRIDE] [threshold override]'].forEach(function (w) {
    const card = desk(rt).find(q => q.skill === 'Needle decompression');
    const r = rt.rpc(DIV, 'approveSignoffV1', [card.row, w, card.requestId, expectOf(card)]);
    ok(!r.ok && /only the \[THRESHOLD OVERRIDE\] marker|no words in it|own words/.test(r.error.message) && snapshot(rt) === before,
       'a reason that is only a look-alike marker (' + show(w) + '): refused, nothing written');
  });
  const card = desk(rt).find(q => q.skill === 'Needle decompression');
  const r = rt.rpc(DIV, 'approveSignoffV1', [card.row, 'threshold  override', card.requestId, expectOf(card)]);
  ok(!r.ok && /does not call this READY FOR VALIDATION/.test(r.error.message) && snapshot(rt) === before,
     'a reason of the words "threshold  override" with no brackets (review F1): the person\'s words, not the marker; ' +
     'no override, so refused by the gate, nothing written');
}

/* ================================================================== */
section('P6b  The reason minimum counts letters and digits in any script');
/* ================================================================== */
const REASONS = [
  ['a.......', false, '"a" and seven dots'],
  ['a😀😀😀😀😀😀😀', false, 'one letter and seven emoji'],
  ['́'.repeat(12), false, 'combining marks only'],
  ['1234567', false, 'seven digits'],
  ['ab cd ef g', false, 'seven letters with spaces'],
  ['12345678', true, 'eight digits'],
  ['تمت ملاحظته مباشرة في ورديتين', true, 'Arabic'],
  ['נצפה ישירות בשתי משמרות', true, 'Hebrew'],
  ['दो पालियों में सीधे देखा गया', true, 'Devanagari'],
  ['สังเกตโดยตรงสองกะ', true, 'Thai']
];
REASONS.forEach(function (c) {
  const rt = fresh();
  const card = desk(rt).find(q => q.skill === 'Intubation');
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'approveSignoffV1', [card.row, c[0], card.requestId, expectOf(card)]);
  if (c[1]) {
    ok(r.ok && String(lastLog(rt)[5]) === c[0], 'a reason in ' + c[2] + ': accepted and stored as typed');
  } else {
    ok(!r.ok && /At least 8 letters or digits|no words in it/.test(r.error.message) && snapshot(rt) === before,
       'a reason of ' + c[2] + ': refused, nothing written (' + (r.ok ? 'WROTE' : r.error.message.slice(0, 60)) + ')');
  }
});

/* ================================================================== */
section('P6d  Any non-blank SIGN-OFF is signed off for the gate; a second row of one SKILL ID counts');
/* ================================================================== */
['YES', 'Signed Off 2026-01-02', 'x', 'SIGNED OFF', 'Signed\u200B Off'].forEach(function (cell) {
  const rt = fresh();
  mrow(rt, 'Jamie Rivers', 'SK-2')[7] = cell;     // Intubation stays READY FOR VALIDATION
  const card = desk(rt).find(q => q.skill === 'Intubation');
  ok(card && card.gateReady === false && card.gateSigned === true, 'SIGN-OFF ' + show(cell) + ': the desk card is not gateReady and says signed off');
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'approveSignoffV1', [card.row, WHY, card.requestId, expectOf(card)]);
  ok(!r.ok && /already shows this skill SIGNED OFF/.test(r.error.message) && snapshot(rt) === before,
     'SIGN-OFF ' + show(cell) + ': a plain approval is refused (an override is needed), nothing written');
  const r2 = rt.rpc(DIV, 'approveSignoffV1', [card.row, MARK + ' ' + WHY, card.requestId, expectOf(card)]);
  ok(r2.ok, 'SIGN-OFF ' + show(cell) + ': the override is accepted');
});
{
  // Two matrix rows for Jamie / SK-2: the first READY with a blank SIGN-OFF, a second SIGNED OFF.
  const rt = fresh();
  const g = sheet(rt, '05 SKILLS PROGRESS').grid;
  const twin = mrow(rt, 'Jamie Rivers', 'SK-2').slice();
  twin[6] = 'SIGNED OFF'; twin[7] = 'SIGNED OFF';
  g.push(twin);
  const card = desk(rt).find(q => q.skill === 'Intubation');
  ok(card && card.gateReady === false && card.gateSigned === true && /another row for SKILL ID SK-2/.test(card.gateSignedWhy || ''),
     'a second row of the SKILL ID is signed off: the card is not gateReady, and says why (' + show(card && card.gateSignedWhy) + ')');
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'approveSignoffV1', [card.row, WHY, card.requestId, expectOf(card)]);
  ok(!r.ok && /already shows this skill SIGNED OFF/.test(r.error.message) && snapshot(rt) === before,
     'a plain approval is refused, nothing written');
  const skills = rt.rpc(DIV, 'personDetailV1', ['Jamie Rivers']).value.skills.filter(s => s.skillId === 'SK-2');
  ok(skills.length >= 1 && skills.every(s => s.gateReady === false), 'the person screen offers no plain Accept on either row');
  const r2 = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', WHY]);
  ok(!r2.ok && snapshot(rt) === before, 'acceptSkillV1 without the marker: refused, nothing written');
}
{
  // A second row with READINESS SIGNED OFF and a blank SIGN-OFF counts too.
  const rt = fresh();
  const twin = mrow(rt, 'Jamie Rivers', 'SK-2').slice();
  twin[6] = 'SIGNED OFF'; twin[7] = '';
  sheet(rt, '05 SKILLS PROGRESS').grid.push(twin);
  const g = run(rt, 'portalEvidenceGateV1_', ['Approve sign-off', 'Jamie Rivers', 'Intubation', 'SK-2', WHY]);
  ok(/already shows this skill SIGNED OFF/.test(g), 'a second row reading SIGNED OFF in READINESS: the gate holds');
}

/* ================================================================== */
section('P7b  The report: "could not confirm ... not in the trash" is a Note, not "Not in this report"');
/* ================================================================== */
{
  const rt = fresh(['other-book']);
  rt.setOtherBookState('unconfirmed');
  const html = run(rt, 'traineeReportHtmlV1', ['Jamie Rivers']);
  const notes = (html.match(/<b>Note:<\/b>[^<]*/g) || []);
  const leftOut = (html.match(/<b>Not in this report:<\/b>[^<]*/g) || []);
  ok(notes.some(n => /could not confirm/i.test(n) && /trash/i.test(n)),
     'unconfirmed: the caution is under a neutral "Note:" (' + notes.length + ')');
  ok(!leftOut.some(n => /could not confirm/i.test(n)) && leftOut.length === 0,
     'unconfirmed: nothing is under the red "Not in this report:" (' + leftOut.length + ')');
  rt.setOtherBookState('trashed');
  const html2 = run(rt, 'traineeReportHtmlV1', ['Jamie Rivers']);
  ok(/<b>Not in this report:<\/b>[^<]*trash/i.test(html2) && !/<b>Note:<\/b>/.test(html2),
     'trashed: still "Not in this report:" (something really is left out)');
  rt.setOtherBookState('available');
  const html3 = run(rt, 'traineeReportHtmlV1', ['Jamie Rivers']);
  ok(!/<b>Not in this report:<\/b>/.test(html3) && !/<b>Note:<\/b>/.test(html3), 'available: neither line');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
