// SCEMS Portal - cleanup P9 (Phase 3 finding P3-O1) and P10. The portal's
// evidence count (evidenceCountsForSkillV1_, used by "Sync matrix from
// evidence") is the tracker's: the matrix rebuild (computeSkillMatrixV20_8_,
// tracker/40_skills.gs) reads 19 SKILL EVIDENCE LOG this way. Synthetic
// people only.
//
//   E1  P9: a row counts only when VALIDATION RESULT is exactly 'ACCEPTED':
//       a blank result, 'LEGACY IMPORT ...', 'REJECTED : ...', 'accepted',
//       'ACCEPTED (late)' and ' ACCEPTED ' count toward nothing. Without a
//       column the count reads (TRAINEE, SKILL ID, SHIFT DATE, FTO, STAGE,
//       OUTCOME, VALIDATION RESULT) the counts are unknown (null). A LEGACY
//       IMPORT row gives the STAGE only when no accepted successful row does;
//       it never raises a count.
//   E2  P10: successful needs OUTCOME exactly 'Successful' and STAGE exactly
//       'P' or 'I' (a blank OUTCOME or STAGE does not count); rows are keyed
//       on the cleaned trainee name (or the registry name for a PERSON ID)
//       and the SKILL ID, never on the skill name; distinct dates are SHIFT
//       DATE days, distinct FTOs the FTO cells as written; LAST DATE is the
//       latest accepted row's SHIFT DATE (any outcome), else the latest LEGACY
//       IMPORT row's.
//   E3  "Sync matrix from evidence": a missing column writes nothing (no
//       counts, no queue rows) and says why; ACCEPTED rows recount a row; a
//       row whose counts rest only on rows the tracker does not count is left
//       as it is and the sync says so.
//   E4  parity with the tracker's rebuild on the staging fixture plus rows
//       for every difference above: for every (trainee, skill) row
//       computeSkillMatrixV20_8_ writes, the portal's successful,
//       independent, dates, FTOs, stage and last date are the tracker's. The
//       tracker runs in a child process (test/tracker-fakes.js + Code.gs).
//       Review F4 (review8c): LAST DATE is picked as the tracker's
//       latestByTimestampV19_ picks it, so the fixture also holds SHIFT DATEs
//       before 1970 and a time of day (Sheets reads it back as 1899-12-30).
//
// Runs the real portal sources in the staging emulator (staging/core).
//
//   node test/portal-clean-evidence-count.test.js

process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

/* ---------------- child: the tracker's rebuild on a given book ---------------- */
if (process.argv.includes('--tracker')) {
  const F = require('./tracker-fakes.js');
  F.install();
  eval(F.code());
  const revive = (k, v) => (v && typeof v === 'object' && typeof v.d === 'string' && Object.keys(v).length === 1 ? new Date(v.d) : v);
  const input = JSON.parse(fs.readFileSync(0, 'utf8'), revive);
  F.reset();
  F.prodTab(TAB.MASTER, input.master);
  F.prodTab('15 SKILL CATALOG', input.catalog);
  F.prodTab('19 SKILL EVIDENCE LOG', input.evidence);
  F.prodTab('90 PERSON REGISTRY', input.registry);
  F.prodTab('21 SKILL SIGN-OFF LOG', []);
  F.prodTab('20 SKILL VALIDATION QUEUE', []);
  const m = F.tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
  m.g[1] = []; m.g[1][22] = '';
  const out = computeSkillMatrixV20_8_().output.map(r => ({ trainee: String(r[0]), skill: String(r[1]), stage: String(r[2]),
    lastDate: r[3], skillId: String(r[9]), successful: r[10], independent: r[11], distinctDates: r[12], distinctFtos: r[13] }));
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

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

function fresh() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: at(0), fixtures: [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function snapshot(rt) { return JSON.stringify(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid])); }
function run(rt, fn, args) { return rt.editorRun(DIV, fn, args).result; }
function tryRun(rt, fn, args) {
  const r = rt.editorRun(DIV, fn, args);
  return { value: r.error ? null : r.result, error: r.error ? String(r.error.message || r.error) : '' };
}
const day = n => new Date(T0 - n * 86400000);
const iso = v => (v === '' || v == null ? '' : (isNaN(new Date(v).getTime()) ? String(v) : new Date(v).toISOString()));

/* The live log's columns, as the staging fixture lays them out. */
const H = ['TIMESTAMP', 'SHIFT DATE', 'TRAINEE', 'FTO', 'SKILL', 'SKILL ID', 'STAGE', 'OUTCOME', 'NOTE', 'SOURCE RESPONSE ID',
  'VALIDATION RESULT'];
let seq = 0;
/** One evidence row by header: Jamie Rivers / Intubation / SK-2 unless `o` says otherwise. */
function row(headers, d, fto, stage, outcome, result, o) {
  const v = Object.assign({ 'TIMESTAMP': day(d), 'SHIFT DATE': day(d), 'TRAINEE': 'Jamie Rivers', 'FTO': fto, 'SKILL': 'Intubation',
    'SKILL ID': 'SK-2', 'STAGE': stage, 'OUTCOME': outcome, 'NOTE': 'Synthetic.', 'SOURCE RESPONSE ID': 'R-' + (++seq),
    'VALIDATION RESULT': result }, o || {});
  return headers.map(h => (v[h] === undefined ? '' : v[h]));
}
/** Replaces 19 SKILL EVIDENCE LOG (header on row 4) with these headers and rows. */
function evidence(rt, headers, rows) {
  const g = sheet(rt, '19 SKILL EVIDENCE LOG').grid;
  g.length = 3;
  g.push(headers.slice());
  rows.forEach(r => g.push(r.slice()));
}
const ev = (d, fto, stage, outcome, result, o) => row(H, d, fto, stage, outcome, result, o);
const counts = (rt, who, id) => run(rt, 'evidenceCountsForSkillV1_', [who || 'Jamie Rivers', 'Intubation', id === undefined ? 'SK-2' : id]);
const four = c => c ? [c.successful, c.independent, c.distinctDates, c.distinctFtos].join('/') : String(c);

/* ================================================================== */
section('E1  P9: only VALIDATION RESULT exactly ACCEPTED is counted; a missing column is unknown');
/* ================================================================== */
{
  const rt = fresh();
  [['', 'a blank result'], ['LEGACY IMPORT : paper skills sheet', 'a LEGACY IMPORT row'],
   ['REJECTED : FTO not on roster', 'a REJECTED row'], ['accepted', '"accepted" in lower case'],
   ['ACCEPTED (late)', '"ACCEPTED (late)"'], ['​ACCEPTED', 'ACCEPTED behind an invisible character'],
   // P10: the tracker compares the cell as written (String(r[18]) === 'ACCEPTED'); P9 had trimmed it.
   ['  ACCEPTED  ', 'ACCEPTED with spaces around it (the tracker does not trim)']].forEach(function (c) {
    evidence(rt, H, [ev(5, 'Dana Whitlock', 'I', 'Successful', c[0])]);
    const got = counts(rt);
    ok(got && got.successful === 0 && got.independent === 0 && got.distinctDates === 0 && got.distinctFtos === 0,
       c[1] + ': counted toward nothing (' + four(got) + ')');
  });
  evidence(rt, H, [ev(5, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED')]);
  ok(four(counts(rt)) === '1/1/1/1', 'one ACCEPTED independent row: 1/1/1/1 (' + four(counts(rt)) + ')');

  // Two ACCEPTED rows; a blank, a LEGACY IMPORT and a REJECTED row of the same skill on other days and FTOs.
  evidence(rt, H, [
    ev(9, 'Dana Whitlock', 'P', 'Successful', 'ACCEPTED'),
    ev(7, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED'),
    ev(6, 'Marcus Vane', 'I', 'Successful', ''),
    ev(5, 'Lee Harbor', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet'),
    ev(4, 'Kim Ostrow', 'I', 'Successful', 'REJECTED : FTO not on roster')]);
  const mixed = counts(rt);
  ok(four(mixed) === '2/1/2/1', 'two ACCEPTED rows among blank, LEGACY IMPORT and REJECTED rows: 2/1/2/1 (' + four(mixed) + ')');
  ok(mixed && iso(mixed.lastDate) === day(7).toISOString(), 'LAST DATE is the latest ACCEPTED row\'s, not a later uncounted row\'s');

  // Every column the count reads: without it the counts are unknown (null), never zero, never everything.
  ['TRAINEE', 'SKILL ID', 'SHIFT DATE', 'FTO', 'STAGE', 'OUTCOME', 'VALIDATION RESULT'].forEach(function (h) {
    const hs = H.map(x => (x === h ? 'OTHER ' + x : x));
    evidence(rt, hs, [row(hs, 9, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED', { ['OTHER ' + h]: ev(9, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED')[H.indexOf(h)] })]);
    ok(counts(rt) === null, 'no ' + h + ' column: the counts are unknown (null), not ' + show(counts(rt)));
  });
  // The production header text 'Accepted?' is VALIDATION RESULT (the header alias).
  const HA = H.map(h => (h === 'VALIDATION RESULT' ? 'Accepted?' : h));
  evidence(rt, HA, [row(HA, 9, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED', { 'Accepted?': 'ACCEPTED' }),
                    row(HA, 8, 'Dana Whitlock', 'I', 'Successful', '', { 'Accepted?': 'LEGACY IMPORT : sheet' })]);
  ok(four(counts(rt)) === '1/1/1/1', 'the production header "Accepted?" is read as VALIDATION RESULT (' + four(counts(rt)) + ')');

  // STAGE: a LEGACY IMPORT row gives it only when no accepted successful row does; it never raises a count.
  evidence(rt, H, [ev(5, 'Dana Whitlock', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet')]);
  let c = counts(rt);
  ok(c && c.successful === 0 && c.stage === 'I', 'a LEGACY IMPORT row alone: no count, STAGE I from it (' + show(c && c.stage) + ')');
  evidence(rt, H, [ev(6, 'Dana Whitlock', 'P', 'Successful', 'ACCEPTED'),
                   ev(5, 'Dana Whitlock', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet')]);
  c = counts(rt);
  ok(c && c.successful === 1 && c.independent === 0 && c.stage === 'P',
     'an ACCEPTED P row and a LEGACY IMPORT I row: 1 successful, 0 independent, STAGE P (' + four(c) + ' ' + show(c && c.stage) + ')');
  evidence(rt, H, [ev(6, 'Dana Whitlock', 'A', 'Successful', 'ACCEPTED'),
                   ev(5, 'Dana Whitlock', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet')]);
  c = counts(rt);
  ok(c && c.successful === 0 && c.stage === 'A', 'an ACCEPTED assisted (A) row and a LEGACY IMPORT I row: STAGE A (' + show(c && c.stage) + ')');
  evidence(rt, H, [ev(6, 'Dana Whitlock', 'I', 'Unsuccessful / unsafe', 'ACCEPTED'),
                   ev(5, 'Dana Whitlock', 'P', 'Successful', 'LEGACY IMPORT : paper skills sheet')]);
  c = counts(rt);
  ok(c && c.successful === 0 && c.stage === 'P', 'only an unsuccessful ACCEPTED row: STAGE from the LEGACY IMPORT row (' + show(c && c.stage) + ')');
}

/* ================================================================== */
section('E2  P10: OUTCOME, STAGE, the SKILL ID key, PERSON ID, dates, FTOs and LAST DATE as the tracker reads them');
/* ================================================================== */
{
  const rt = fresh();
  const one = (rows, label, want, o) => {
    evidence(rt, (o && o.headers) || H, rows);
    const c = counts(rt, o && o.who, o && o.id);
    const got = c ? four(c) + (o && o.stage !== undefined ? ' ' + c.stage : '') : String(c);
    ok(got === want, label + ': ' + want + ' (' + got + ')');
    return c;
  };
  one([ev(5, 'Dana Whitlock', 'I', '', 'ACCEPTED')], 'a blank OUTCOME does not count', '0/0/0/0');
  one([ev(5, 'Dana Whitlock', '', 'Successful', 'ACCEPTED')], 'a blank STAGE does not count, and gives no STAGE', '0/0/0/0 ', { stage: true });
  one([ev(5, 'Dana Whitlock', 'I', 'Unsuccessful', 'ACCEPTED')], '\'Unsuccessful\' does not count', '0/0/0/0');
  one([ev(5, 'Dana Whitlock', 'I', 'successful', 'ACCEPTED')], '\'successful\' in lower case does not count', '0/0/0/0');
  one([ev(5, 'Dana Whitlock', 'A', 'Successful', 'ACCEPTED')], 'an assisted (A) row is not successful; STAGE A', '0/0/0/0 A', { stage: true });
  one([ev(5, 'Dana Whitlock', 'i', 'Successful', 'ACCEPTED')], 'STAGE \'i\' in lower case is not counted; STAGE reads i, as the tracker writes it',
      '0/0/0/0 i', { stage: true });
  one([ev(5, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED', { 'SKILL ID': 'SK-9' })],
      'the skill name matches but the SKILL ID does not: not counted (no name match)', '0/0/0/0');
  one([ev(5, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED', { 'SKILL ID': '' })],
      'the skill name matches and the SKILL ID is blank: not counted', '0/0/0/0');
  one([ev(5, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED', { 'SKILL ID': ' SK-2 ', 'SKILL': 'Something else' })],
      'the SKILL ID matches (trimmed) and the skill name does not: counted', '1/1/1/1');
  one([ev(5, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED')], 'a matrix row with no SKILL ID: unknown (null)', 'null', { id: '' });
  one([ev(5, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED'), ev(4, 'dana whitlock', 'I', 'Successful', 'ACCEPTED'),
       ev(3, ' Dana Whitlock ', 'P', 'Successful', 'ACCEPTED')],
      'distinct FTOs are the FTO cells as written, trimmed (case counts, as in the tracker)', '3/2/3/2');
  one([ev(5, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED', { 'SHIFT DATE': '' }), ev(4, 'Dana Whitlock', 'P', 'Successful', 'ACCEPTED',
       { 'SHIFT DATE': '' })], 'a blank SHIFT DATE: counted as successful, not as a date (TIMESTAMP is not read)', '2/1/0/1');
  one([ev(5, 'Dana Whitlock', 'P', 'Successful', 'ACCEPTED'), ev(5, 'Marcus Vane', 'I', 'Successful', 'ACCEPTED',
       { 'TIMESTAMP': day(1) })], 'two rows on one SHIFT DATE are one date, whatever TIMESTAMP says', '2/1/1/2');
  // LAST DATE: the latest accepted row of any outcome; else the latest LEGACY IMPORT row.
  let c = one([ev(9, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED'), ev(3, 'Dana Whitlock', 'I', 'Unsuccessful / unsafe', 'ACCEPTED'),
               ev(1, 'Dana Whitlock', 'I', 'Successful', 'LEGACY IMPORT : sheet')], 'mixed accepted and legacy rows', '1/1/1/1');
  ok(c && iso(c.lastDate) === day(3).toISOString(), 'LAST DATE is the latest ACCEPTED row\'s (an unsuccessful one), not the later LEGACY IMPORT row\'s');
  c = one([ev(9, 'Dana Whitlock', 'I', 'Successful', 'LEGACY IMPORT : sheet'), ev(4, 'Dana Whitlock', 'P', 'Successful', 'LEGACY IMPORT : sheet')],
          'LEGACY IMPORT rows only', '0/0/0/0 I', { stage: true });
  ok(c && iso(c.lastDate) === day(4).toISOString(), 'with no ACCEPTED row, LAST DATE is the latest LEGACY IMPORT row\'s');
  // PERSON ID: a row carrying a PERSON ID that 90 PERSON REGISTRY gives a TRAINEE name for is that trainee's.
  const reg = sheet(rt, '90 PERSON REGISTRY').grid, rh = reg[3];
  const regRow = o => rh.map(h => (o[h] === undefined ? '' : o[h]));
  reg.push(regRow({ 'PERSON ID': 'STG-T1', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Jamie Rivers', 'NORMALIZED NAME': 'jamie rivers', 'ACTIVE': 'Y' }));
  reg.push(regRow({ 'PERSON ID': 'STG-T2', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Alex Bramble', 'NORMALIZED NAME': '', 'ACTIVE': 'Y' }));
  reg.push(regRow({ 'PERSON ID': 'STG-L9', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Alex Bramble', 'NORMALIZED NAME': 'alex bramble', 'ACTIVE': 'Y' }));
  const HP = H.concat(['PERSON ID']);
  const evp = (d, who, pid) => row(HP, d, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED', { 'TRAINEE': who, 'PERSON ID': pid });
  const rows = [evp(6, 'J. Rivers (earlier name)', 'STG-T1'), evp(5, 'Jamie Rivers', 'STG-T2'), evp(4, 'Jamie Rivers', ''),
                evp(3, 'Jamie Rivers', 'STG-NOPE'), evp(2, 'Jamie Rivers', 'STG-L9')];
  one(rows, 'PERSON ID: the registry TRAINEE name wins over the TRAINEE cell; an unknown or non-TRAINEE PERSON ID falls back to the cell',
      '4/4/4/1', { headers: HP });
  one(rows, 'and the row whose PERSON ID names Alex Bramble (DISPLAY NAME, no NORMALIZED NAME) is Alex Bramble\'s', '1/1/1/1',
      { headers: HP, who: 'Alex Bramble' });
}

/* ================================================================== */
section('E3  Sync matrix from evidence');
/* ================================================================== */
const SYNC = 'syncMatrixFromEvidenceV1';
/* Matrix (05): TRAINEE, SKILL, STAGE, LAST DATE, LAST FTO, LEVEL, READINESS, SIGN-OFF, DOMAIN, SKILL ID, 4 counts. */
const mrow = (rt, trainee, sid) => sheet(rt, '05 SKILLS PROGRESS').grid.find(r => r && r[0] === trainee && r[9] === sid);
['VALIDATION RESULT', 'SHIFT DATE', 'OUTCOME'].forEach(function (h) {
  // A column the count reads is missing: nothing written, and said why.
  const rt = fresh();
  const hs = H.filter(x => x !== h);
  evidence(rt, hs, [row(hs, 9, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED'), row(hs, 7, 'Marcus Vane', 'I', 'Successful', 'ACCEPTED')]);
  mrow(rt, 'Jamie Rivers', 'SK-2')[6] = 'IN PROGRESS';
  const before = snapshot(rt);
  const r = tryRun(rt, SYNC, []);
  ok(new RegExp('19 SKILL EVIDENCE LOG has no ' + h + ' column').test(r.error) && /Nothing was written: no counts, no queue rows/.test(r.error),
     'no ' + h + ' column: the sync is refused and says why (' + (r.error || show(r.value && r.value.message)).slice(0, 100) + ')');
  ok(snapshot(rt) === before, 'and nothing was written (every tab but the audit log unchanged)');
});
{
  // Jamie Rivers / Intubation reads IN PROGRESS with counts 4/2/2/2; the log holds 2 ACCEPTED rows and others that do not count.
  const rt = fresh();
  mrow(rt, 'Jamie Rivers', 'SK-2')[6] = 'IN PROGRESS';
  evidence(rt, H, [
    ev(9, 'Dana Whitlock', 'P', 'Successful', 'ACCEPTED'),
    ev(7, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED'),
    ev(6, 'Marcus Vane', 'I', 'Successful', ''),
    ev(5, 'Lee Harbor', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet'),
    ev(4, 'Kim Ostrow', 'I', 'Successful', 'REJECTED : FTO not on roster'),
    ev(3, 'Kim Ostrow', 'I', '', 'ACCEPTED'),
    ev(2, 'Kim Ostrow', '', 'Successful', 'ACCEPTED'),
    ev(2, 'Kim Ostrow', 'I', 'Successful', 'ACCEPTED', { 'SKILL ID': 'SK-9' })]);
  const r = tryRun(rt, SYNC, []);
  const now = mrow(rt, 'Jamie Rivers', 'SK-2');
  ok(!r.error && [now[10], now[11], now[12], now[13]].join('/') === '2/1/2/1',
     'the row is recounted from the ACCEPTED successful P / I rows of its SKILL ID only: 2/1/2/1 (' + [now[10], now[11], now[12], now[13]].join('/') + ')');
  ok(iso(now[3]) === day(2).toISOString() && now[2] === 'I',
     'LAST DATE is the latest ACCEPTED row\'s SHIFT DATE (any outcome), STAGE I (' + iso(now[3]) + ' ' + now[2] + ')');
  ok(now[6] === 'IN PROGRESS', 'readiness untouched');
}
{
  // Only rows the tracker does not count behind counts the matrix shows: left as they are, and said.
  const rt = fresh();
  const m = mrow(rt, 'Jamie Rivers', 'SK-2');
  m[6] = 'IN PROGRESS';
  evidence(rt, H, [
    ev(6, 'Marcus Vane', 'I', 'Successful', ''),
    ev(5, 'Lee Harbor', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet'),
    ev(4, 'Kim Ostrow', 'P', 'Successful', 'REJECTED : FTO not on roster'),
    ev(3, 'Kim Ostrow', 'I', '', 'ACCEPTED'),
    ev(2, 'Kim Ostrow', 'I', 'Successful', 'ACCEPTED', { 'SKILL ID': 'SK-9' })]);
  const was = [m[10], m[11], m[12], m[13]].join('/');
  const before = snapshot(rt);
  const r = tryRun(rt, SYNC, []);
  const now = mrow(rt, 'Jamie Rivers', 'SK-2');
  ok(!r.error && [now[10], now[11], now[12], now[13]].join('/') === was && snapshot(rt) === before,
     'counts resting only on rows the tracker does not count: nothing written (' + was + ' kept)');
  // Jamie Rivers / Intubation, and the fixture's other unsigned rows with counts (12-lead acquisition, Tourniquet).
  ok(r.value && r.value.unsupported === 3 && /3 matrix rows show counts that no ACCEPTED row on the evidence log supports; they were left as they are for the tracker's matrix rebuild/.test(r.value.message),
     'and the sync says so (' + show(r.value && r.value.message).slice(0, 120) + ')');
  ok(!(r.value && /^No matrix rows needed a recount/.test(r.value.message)), 'it does not say "No matrix rows needed a recount"');
}

/* ================================================================== */
section('E4  Parity with the tracker\'s matrix rebuild on the staging fixture, with a row for every difference');
/* ================================================================== */
{
  const rt = fresh();
  // Rows for each difference, added to the staging book's log (laid out by its header) and registry.
  const g = sheet(rt, '19 SKILL EVIDENCE LOG').grid;
  g[3].push('PERSON ID');
  const add = (d, who, fto, skill, id, stage, outcome, result, o) =>
    g.push(row(g[3], d, fto, stage, outcome, result, Object.assign({ 'TRAINEE': who, 'SKILL': skill, 'SKILL ID': id }, o || {})));
  // Priya Okafor / Vascular access (SK-7): blank OUTCOME, blank STAGE, 'Unsuccessful' (the latest: LAST DATE).
  add(9, 'Priya Okafor', 'Marcus Vane', 'Vascular access', 'SK-7', 'I', '', 'ACCEPTED');
  add(8, 'Priya Okafor', 'Marcus Vane', 'Vascular access', 'SK-7', '', 'Successful', 'ACCEPTED');
  add(7, 'Priya Okafor', 'Marcus Vane', 'Vascular access', 'SK-7', 'I', 'Successful', 'ACCEPTED');
  add(2, 'Priya Okafor', 'Marcus Vane', 'Vascular access', 'SK-7', 'I', 'Unsuccessful', 'ACCEPTED');
  // Priya Okafor / 12-lead acquisition (SK-3): the skill name matches, the SKILL ID does not (or is blank).
  add(6, 'Priya Okafor', 'Marcus Vane', '12-lead acquisition', 'SK-99', 'I', 'Successful', 'ACCEPTED');
  add(5, 'Priya Okafor', 'Marcus Vane', '12-lead acquisition', '', 'P', 'Successful', 'ACCEPTED');
  // Sam Ledger / Bag-valve-mask (SK-5): LEGACY IMPORT rows only.
  add(30, 'Sam Ledger', 'Dana Whitlock', 'Bag-valve-mask', 'SK-5', 'P', 'Successful', 'LEGACY IMPORT : paper skills sheet');
  add(20, 'Sam Ledger', 'Dana Whitlock', 'Bag-valve-mask', 'SK-5', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet');
  // Rosa Quill / IV access (SK-1): mixed - an ACCEPTED P row, a later LEGACY IMPORT I row, a blank-result row.
  add(12, 'Rosa Quill', 'Marcus Vane', 'IV access', 'SK-1', 'P', 'Successful', 'ACCEPTED');
  add(4, 'Rosa Quill', 'Marcus Vane', 'IV access', 'SK-1', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet');
  add(3, 'Rosa Quill', 'Dana Whitlock', 'IV access', 'SK-1', 'I', 'Successful', '');
  // Theo Marsh / IV access (SK-1): STAGE 'i' and OUTCOME 'successful' in lower case.
  add(11, 'Theo Marsh', 'Dana Whitlock', 'IV access', 'SK-1', 'i', 'Successful', 'ACCEPTED');
  add(10, 'Theo Marsh', 'Dana Whitlock', 'IV access', 'SK-1', 'I', 'successful', 'ACCEPTED');
  // Jamie Rivers / Needle decompression (SK-4): one FTO written two ways; a row with a blank SHIFT DATE.
  add(9, 'Jamie Rivers', 'Marcus Vane', 'Needle decompression', 'SK-4', 'I', 'Successful', 'ACCEPTED');
  add(8, 'Jamie Rivers', 'marcus vane', 'Needle decompression', 'SK-4', 'I', 'Successful', 'ACCEPTED');
  add(7, 'Jamie Rivers', 'Dana Whitlock', 'Needle decompression', 'SK-4', 'P', 'Successful', 'ACCEPTED', { 'SHIFT DATE': '' });
  // Alex Bramble / Bag-valve-mask (SK-5): a row under an earlier name, joined by PERSON ID through the registry.
  add(6, 'A. Bramble (earlier name)', 'Dana Whitlock', 'Bag-valve-mask', 'SK-5', 'I', 'Successful', 'ACCEPTED', { 'PERSON ID': 'STG-T2' });
  // Review F4: SHIFT DATEs before 1970 (negative milliseconds) and a time of
  // day, which Sheets reads back as 1899-12-30. The tracker's stable sort by
  // date takes the first row holding the latest one; a cell that is not a
  // date reads as 0, so it is later than any date before 1970.
  const D1960 = new Date(1960, 0, 1, 12, 0), D1965 = new Date(1965, 2, 4, 12, 0), D1969 = new Date(1969, 11, 31, 12, 0);
  const TIME_ONLY = new Date(1899, 11, 30, 21, 0), D1950 = new Date(1950, 5, 1, 12, 0);
  // Priya Okafor / Bag-valve-mask (SK-5): every ACCEPTED row before 1970.
  add(9, 'Priya Okafor', 'Marcus Vane', 'Bag-valve-mask', 'SK-5', 'P', 'Successful', 'ACCEPTED', { 'SHIFT DATE': D1960 });
  add(8, 'Priya Okafor', 'Marcus Vane', 'Bag-valve-mask', 'SK-5', 'I', 'Successful', 'ACCEPTED', { 'SHIFT DATE': D1965 });
  add(7, 'Priya Okafor', 'Dana Whitlock', 'Bag-valve-mask', 'SK-5', 'I', 'Successful', 'ACCEPTED', { 'SHIFT DATE': D1960 });
  // Theo Marsh / Bag-valve-mask (SK-5): a time of day in SHIFT DATE.
  add(6, 'Theo Marsh', 'Dana Whitlock', 'Bag-valve-mask', 'SK-5', 'I', 'Successful', 'ACCEPTED', { 'SHIFT DATE': TIME_ONLY });
  // Sam Ledger / Tourniquet (SK-6): LEGACY IMPORT only, 1969-12-31.
  add(5, 'Sam Ledger', 'Dana Whitlock', 'Tourniquet', 'SK-6', 'P', 'Successful', 'LEGACY IMPORT : paper skills sheet', { 'SHIFT DATE': D1969 });
  // Jamie Rivers / Bag-valve-mask (SK-5): a 1950 row, then a row with no SHIFT DATE.
  add(4, 'Jamie Rivers', 'Dana Whitlock', 'Bag-valve-mask', 'SK-5', 'I', 'Successful', 'ACCEPTED', { 'SHIFT DATE': D1950 });
  add(3, 'Jamie Rivers', 'Marcus Vane', 'Bag-valve-mask', 'SK-5', 'I', 'Successful', 'ACCEPTED', { 'SHIFT DATE': '' });
  const reg = sheet(rt, '90 PERSON REGISTRY').grid, rh = reg[3];
  reg.push(rh.map(h => ({ 'PERSON ID': 'STG-T2', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Alex Bramble', 'NORMALIZED NAME': 'alex bramble',
    'ACTIVE': 'Y' })[h] || ''));

  const tabOf = name => {
    const gg = sheet(rt, name).grid, hd = (gg[3] || []).map(String);
    return gg.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).map(r => {
      const o = {}; hd.forEach((h, i) => { o[h] = r[i] === undefined ? '' : r[i]; }); return o;
    });
  };
  const M = tabOf('01 TRAINEE MASTER'), C = tabOf('15 SKILL CATALOG'), E = tabOf('19 SKILL EVIDENCE LOG'), R = tabOf('90 PERSON REGISTRY');
  ok(E.some(e => e['VALIDATION RESULT'] === 'ACCEPTED') && E.some(e => /^LEGACY IMPORT/.test(e['VALIDATION RESULT'])) &&
     E.some(e => /^REJECTED/.test(e['VALIDATION RESULT'])) && E.some(e => e['VALIDATION RESULT'] === ''),
     'the staging fixture holds ACCEPTED, LEGACY IMPORT, REJECTED and blank-result rows');
  // The book laid out as the tracker reads it (production header texts, the tracker's column positions).
  const input = {
    master: M.map(r => ({ 'Trainee': r['TRAINEE'], 'Employee ID': r['EMPLOYEE ID'], 'Level': r['LEVEL'],
      'Training officer': r['ASSIGNED FTO'], 'Current Phase': r['CURRENT PHASE'], 'Program status': r['SET STATUS'] })),
    catalog: C.map(r => Object.assign({}, r, { 'APPROVAL STATUS': 'APPROVED' })),
    evidence: E.map((r, i) => ({ 'EVENT ID': 'STG-E' + (i + 1), 'TIMESTAMP': r['TIMESTAMP'], 'SHIFT DATE': r['SHIFT DATE'],
      'TRAINEE': r['TRAINEE'], 'FTO': r['FTO'], 'SKILL ID': r['SKILL ID'], 'SKILL': r['SKILL'], 'STAGE': r['STAGE'],
      'OUTCOME': r['OUTCOME'], 'Accepted?': r['VALIDATION RESULT'], 'SOURCE RESPONSE ID': r['SOURCE RESPONSE ID'],
      'PERSON ID': r['PERSON ID'] })),
    registry: R
  };
  const enc = JSON.stringify(input, function (k, v) { const raw = this[k]; return raw instanceof Date ? { d: raw.toISOString() } : v; });
  const child = spawnSync(process.execPath, [__filename, '--tracker'], { input: enc, encoding: 'utf8' });
  let tracker = null;
  try { tracker = JSON.parse(child.stdout); } catch (e) { /* reported below */ }
  ok(Array.isArray(tracker) && tracker.length > 0, 'the tracker\'s computeSkillMatrixV20_8_ ran on the staging book (' +
     (tracker ? tracker.length + ' rows' : String(child.stderr || '').slice(0, 160)) + ')');
  if (Array.isArray(tracker)) {
    const pick = (who, id) => tracker.find(t => t.trainee === who && t.skillId === id) || {};
    const line = t => [t.successful, t.independent, t.distinctDates, t.distinctFtos, t.stage].join('/');
    const expect = [['Jamie Rivers', 'SK-2', '1/1/1/1/I'], ['Theo Marsh', 'SK-2', '0/0/0/0/I'], ['Alex Bramble', 'SK-6', '1/1/1/1/I'],
      ['Priya Okafor', 'SK-7', '1/1/1/1/I'], ['Priya Okafor', 'SK-3', '0/0/0/0/'], ['Sam Ledger', 'SK-5', '0/0/0/0/I'],
      ['Rosa Quill', 'SK-1', '1/0/1/1/P'], ['Theo Marsh', 'SK-1', '0/0/0/0/i'], ['Jamie Rivers', 'SK-4', '3/2/2/3/I'],
      ['Alex Bramble', 'SK-5', '1/1/1/1/I']];
    const off = expect.filter(([w, id, want]) => line(pick(w, id)) !== want);
    ok(off.length === 0, 'the fixture exercises every difference in the tracker (blank OUTCOME, blank STAGE, Unsuccessful, ' +
       'name-only match, LEGACY IMPORT only, mixed, lower case, FTO as written, blank SHIFT DATE, PERSON ID)' +
       (off.length ? ' (tracker: ' + off.map(([w, id]) => w.split(' ')[0] + ' ' + id + ' ' + line(pick(w, id))).join('; ') + ')' : ''));
    const lastOf = (w, id) => iso(pick(w, id).lastDate);
    const F4 = [['Priya Okafor', 'SK-5', D1965], ['Theo Marsh', 'SK-5', TIME_ONLY], ['Sam Ledger', 'SK-6', D1969], ['Jamie Rivers', 'SK-5', '']];
    const offF4 = F4.filter(([w, id, want]) => lastOf(w, id) !== iso(want));
    ok(offF4.length === 0, 'review F4: the tracker\'s LAST DATE is the 1965 date, the 1899-12-30 time of day, the 1969 LEGACY IMPORT ' +
       'date, and blank (the row with no SHIFT DATE) for the rows added for it' +
       (offF4.length ? ' (tracker: ' + offF4.map(([w, id]) => w.split(' ')[0] + ' ' + id + ' ' + lastOf(w, id)).join('; ') + ')' : ''));
    const differ = [];
    tracker.forEach(t => {
      const p = run(rt, 'evidenceCountsForSkillV1_', [t.trainee, t.skill, t.skillId]);
      const mine = p ? [p.successful, p.independent, p.distinctDates, p.distinctFtos, p.stage, iso(p.lastDate)].join('/') : String(p);
      const theirs = [t.successful, t.independent, t.distinctDates, t.distinctFtos, t.stage, iso(t.lastDate)].join('/');
      if (mine !== theirs) differ.push(t.trainee.split(' ')[0] + ' ' + t.skillId + ' portal ' + mine + ' tracker ' + theirs);
    });
    ok(differ.length === 0, 'every one of the tracker\'s ' + tracker.length + ' rows: the portal\'s successful / independent / ' +
       'dates / FTOs / stage / last date are the tracker\'s' + (differ.length ? ' (differ: ' + differ.join('; ') + ')' : ''));
  }
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
