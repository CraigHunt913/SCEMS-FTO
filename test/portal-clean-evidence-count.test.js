// SCEMS Portal - cleanup P9 (Phase 3 finding P3-O1). The portal's evidence
// count (evidenceCountsForSkillV1_, used by "Sync matrix from evidence") is
// the tracker's: the matrix rebuild (computeSkillMatrixV20_8_,
// tracker/40_skills.gs) counts a 19 SKILL EVIDENCE LOG row only when its
// VALIDATION RESULT is 'ACCEPTED'. Synthetic people only.
//
//   E1  a row counts only when VALIDATION RESULT, trimmed, is exactly
//       'ACCEPTED': a blank result, 'LEGACY IMPORT ...', 'REJECTED : ...',
//       'accepted' and 'ACCEPTED (late)' count toward nothing. With no
//       VALIDATION RESULT column the counts are unknown (null), as with no
//       TRAINEE column. A LEGACY IMPORT row gives the STAGE only when no
//       accepted successful row does (the tracker's rule); it never raises a
//       count.
//   E2  "Sync matrix from evidence": with no VALIDATION RESULT column it
//       writes nothing (no counts, no queue rows) and says why; it never
//       reports "nothing needed". A row whose counts rest only on rows the
//       tracker does not count is left as it is and the sync says so. A row
//       with ACCEPTED rows is recounted from those rows only.
//   E3  parity with the tracker's rebuild on the staging fixture: for every
//       (trainee, skill) row the tracker's computeSkillMatrixV20_8_ writes
//       from the staging book, the portal's counts and stage are the same.
//       The tracker runs in a child process (test/tracker-fakes.js + Code.gs).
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
  F.prodTab('21 SKILL SIGN-OFF LOG', []);
  F.prodTab('20 SKILL VALIDATION QUEUE', []);
  const m = F.tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
  m.g[1] = []; m.g[1][22] = '';
  const out = computeSkillMatrixV20_8_().output.map(r => ({ trainee: String(r[0]), skill: String(r[1]), stage: String(r[2]),
    skillId: String(r[9]), successful: r[10], independent: r[11], distinctDates: r[12], distinctFtos: r[13] }));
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

/** Replaces 19 SKILL EVIDENCE LOG (header on row 4) with these headers and rows. */
function evidence(rt, headers, rows) {
  const g = sheet(rt, '19 SKILL EVIDENCE LOG').grid;
  g.length = 3;
  g.push(headers.slice());
  rows.forEach(r => g.push(r.slice()));
}
const H = ['EVENT DATE', 'TRAINEE', 'FTO', 'SKILL', 'SKILL ID', 'STAGE', 'OUTCOME', 'NOTE', 'SOURCE RESPONSE ID', 'VALIDATION RESULT'];
const H_NO_RESULT = H.slice(0, 9);
const ev = (d, fto, stage, outcome, result, extra) => [day(d), 'Jamie Rivers', fto, 'Intubation', 'SK-2', stage, outcome,
  'Synthetic.', 'R-' + d + (extra || ''), result];
const counts = rt => run(rt, 'evidenceCountsForSkillV1_', ['Jamie Rivers', 'Intubation', 'SK-2']);
const four = c => c ? [c.successful, c.independent, c.distinctDates, c.distinctFtos].join('/') : String(c);

/* ================================================================== */
section('E1  Only VALIDATION RESULT exactly ACCEPTED (trimmed) is counted');
/* ================================================================== */
{
  const rt = fresh();
  [['', 'a blank result'], ['LEGACY IMPORT : paper skills sheet', 'a LEGACY IMPORT row'],
   ['REJECTED : FTO not on roster', 'a REJECTED row'], ['accepted', '"accepted" in lower case'],
   ['ACCEPTED (late)', '"ACCEPTED (late)"'], ['​ACCEPTED', 'ACCEPTED behind an invisible character']].forEach(function (c) {
    evidence(rt, H, [ev(5, 'Dana Whitlock', 'I', 'Successful', c[0])]);
    const got = counts(rt);
    ok(got && got.successful === 0 && got.independent === 0 && got.distinctDates === 0 && got.distinctFtos === 0,
       c[1] + ': counted toward nothing (' + four(got) + ')');
  });
  evidence(rt, H, [ev(5, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED')]);
  ok(four(counts(rt)) === '1/1/1/1', 'one ACCEPTED independent row: 1/1/1/1 (' + four(counts(rt)) + ')');
  evidence(rt, H, [ev(5, 'Dana Whitlock', 'I', 'Successful', '  ACCEPTED  ')]);
  ok(four(counts(rt)) === '1/1/1/1', 'ACCEPTED with spaces around it: counted (the result is trimmed)');

  // Mixed: two ACCEPTED rows; a blank, a LEGACY IMPORT and a REJECTED row of the same skill on other days and FTOs.
  evidence(rt, H, [
    ev(9, 'Dana Whitlock', 'P', 'Successful', 'ACCEPTED'),
    ev(7, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED'),
    ev(6, 'Marcus Vane', 'I', 'Successful', ''),
    ev(5, 'Lee Harbor', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet'),
    ev(4, 'Kim Ostrow', 'I', 'Successful', 'REJECTED : FTO not on roster')]);
  const mixed = counts(rt);
  ok(four(mixed) === '2/1/2/1', 'two ACCEPTED rows among blank, LEGACY IMPORT and REJECTED rows: 2/1/2/1, as the tracker (' + four(mixed) + ')');
  ok(mixed && mixed.lastDate && new Date(mixed.lastDate).getTime() === day(7).getTime(),
     'the last date is the last ACCEPTED row\'s, not the later uncounted rows\'');

  // No VALIDATION RESULT column: unknown (null), as with no TRAINEE column - never zero, never everything.
  evidence(rt, H_NO_RESULT, [ev(9, 'Dana Whitlock', 'I', 'Successful', '').slice(0, 9), ev(7, 'Marcus Vane', 'I', 'Successful', '').slice(0, 9)]);
  ok(counts(rt) === null, 'no VALIDATION RESULT column: the counts are unknown (null), not ' + show(counts(rt)));
  evidence(rt, H.map(h => (h === 'TRAINEE' ? 'WHO' : h)), [ev(9, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED')]);
  ok(counts(rt) === null, 'no TRAINEE column: still unknown (null)');
  // The production header text 'Accepted?' is VALIDATION RESULT (the header alias).
  evidence(rt, H.map(h => (h === 'VALIDATION RESULT' ? 'Accepted?' : h)),
    [ev(9, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED'), ev(8, 'Dana Whitlock', 'I', 'Successful', 'LEGACY IMPORT : sheet')]);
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
  ok(c && c.successful === 0 && c.stage === 'A', 'an ACCEPTED assisted (A) row and a LEGACY IMPORT I row: STAGE A, as the tracker (' + show(c && c.stage) + ')');
  evidence(rt, H, [ev(6, 'Dana Whitlock', 'I', 'Unsuccessful / unsafe', 'ACCEPTED'),
                   ev(5, 'Dana Whitlock', 'P', 'Successful', 'LEGACY IMPORT : paper skills sheet')]);
  c = counts(rt);
  ok(c && c.successful === 0 && c.stage === 'P', 'only an unsuccessful ACCEPTED row: STAGE from the LEGACY IMPORT row (' + show(c && c.stage) + ')');
}

/* ================================================================== */
section('E2  Sync matrix from evidence');
/* ================================================================== */
const SYNC = 'syncMatrixFromEvidenceV1';
/* Matrix (05): TRAINEE, SKILL, STAGE, LAST DATE, LAST FTO, LEVEL, READINESS, SIGN-OFF, DOMAIN, SKILL ID, 4 counts. */
const mrow = (rt, trainee, sid) => sheet(rt, '05 SKILLS PROGRESS').grid.find(r => r && r[0] === trainee && r[9] === sid);
{
  // No VALIDATION RESULT column: nothing written, and said why.
  const rt = fresh();
  evidence(rt, H_NO_RESULT, [ev(9, 'Dana Whitlock', 'I', 'Successful', '').slice(0, 9),
                             ev(7, 'Marcus Vane', 'I', 'Successful', '').slice(0, 9)]);
  mrow(rt, 'Jamie Rivers', 'SK-2')[6] = 'IN PROGRESS';
  const before = snapshot(rt);
  const r = tryRun(rt, SYNC, []);
  ok(/19 SKILL EVIDENCE LOG has no VALIDATION RESULT column/.test(r.error) && /Nothing was written: no counts, no queue rows/.test(r.error),
     'no VALIDATION RESULT column: the sync is refused and says why (' + (r.error || show(r.value && r.value.message)).slice(0, 110) + ')');
  ok(snapshot(rt) === before, 'and nothing was written (every tab but the audit log unchanged)');
  ok(!(r.value && /No matrix rows needed a recount/.test(r.value.message)), 'it does not report "No matrix rows needed a recount"');
}
{
  // Jamie Rivers / Intubation reads IN PROGRESS with counts 4/2/2/2; the log holds 2 ACCEPTED rows and 3 that do not count.
  const rt = fresh();
  const m = mrow(rt, 'Jamie Rivers', 'SK-2');
  m[6] = 'IN PROGRESS';
  evidence(rt, H, [
    ev(9, 'Dana Whitlock', 'P', 'Successful', 'ACCEPTED'),
    ev(7, 'Dana Whitlock', 'I', 'Successful', 'ACCEPTED'),
    ev(6, 'Marcus Vane', 'I', 'Successful', ''),
    ev(5, 'Lee Harbor', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet'),
    ev(4, 'Kim Ostrow', 'I', 'Successful', 'REJECTED : FTO not on roster')]);
  const r = tryRun(rt, SYNC, []);
  const now = mrow(rt, 'Jamie Rivers', 'SK-2');
  ok(!r.error && [now[10], now[11], now[12], now[13]].join('/') === '2/1/2/1',
     'ACCEPTED rows among others: the row is recounted from the ACCEPTED rows only, 2/1/2/1 (' + [now[10], now[11], now[12], now[13]].join('/') + ')');
  ok(now[6] === 'IN PROGRESS', 'readiness untouched');
}
{
  // Only uncounted rows behind counts the matrix shows: left as they are, and said.
  const rt = fresh();
  const m = mrow(rt, 'Jamie Rivers', 'SK-2');
  m[6] = 'IN PROGRESS';
  evidence(rt, H, [
    ev(6, 'Marcus Vane', 'I', 'Successful', ''),
    ev(5, 'Lee Harbor', 'I', 'Successful', 'LEGACY IMPORT : paper skills sheet'),
    ev(4, 'Kim Ostrow', 'P', 'Successful', 'REJECTED : FTO not on roster')]);
  const was = [m[10], m[11], m[12], m[13]].join('/');
  const before = snapshot(rt);
  const r = tryRun(rt, SYNC, []);
  const now = mrow(rt, 'Jamie Rivers', 'SK-2');
  ok(!r.error && [now[10], now[11], now[12], now[13]].join('/') === was && snapshot(rt) === before,
     'counts resting only on blank, LEGACY IMPORT and REJECTED rows: nothing written (' + was + ' kept)');
  // Jamie Rivers / Intubation, and the fixture's other unsigned rows with counts (12-lead acquisition, Tourniquet).
  ok(r.value && r.value.unsupported === 3 && /3 matrix rows show counts that no ACCEPTED row on the evidence log supports; they were left as they are for the tracker's matrix rebuild/.test(r.value.message),
     'and the sync says so (' + show(r.value && r.value.message).slice(0, 120) + ')');
  ok(!(r.value && /^No matrix rows needed a recount/.test(r.value.message)), 'it does not say "No matrix rows needed a recount"');
}

/* ================================================================== */
section('E3  Parity with the tracker\'s matrix rebuild on the staging fixture');
/* ================================================================== */
{
  const rt = fresh();
  const tabOf = name => {
    const g = sheet(rt, name).grid, hd = (g[3] || []).map(String);
    return g.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).map(r => {
      const o = {}; hd.forEach((h, i) => { o[h] = r[i] === undefined ? '' : r[i]; }); return o;
    });
  };
  const M = tabOf('01 TRAINEE MASTER'), C = tabOf('15 SKILL CATALOG'), E = tabOf('19 SKILL EVIDENCE LOG');
  ok(E.some(e => e['VALIDATION RESULT'] === 'ACCEPTED') && E.some(e => /^LEGACY IMPORT/.test(e['VALIDATION RESULT'])) &&
     E.some(e => /^REJECTED/.test(e['VALIDATION RESULT'])) && E.some(e => e['VALIDATION RESULT'] === ''),
     'the staging fixture holds ACCEPTED, LEGACY IMPORT, REJECTED and blank-result rows');
  // The staging book laid out as the tracker reads it (production header texts, the tracker's column positions).
  const input = {
    master: M.map(r => ({ 'Trainee': r['TRAINEE'], 'Employee ID': r['EMPLOYEE ID'], 'Level': r['LEVEL'],
      'Training officer': r['ASSIGNED FTO'], 'Current Phase': r['CURRENT PHASE'], 'Program status': r['SET STATUS'] })),
    catalog: C.map(r => Object.assign({}, r, { 'APPROVAL STATUS': 'APPROVED' })),
    evidence: E.map((r, i) => ({ 'EVENT ID': 'STG-E' + (i + 1), 'TIMESTAMP': r['EVENT DATE'], 'SHIFT DATE': r['EVENT DATE'],
      'TRAINEE': r['TRAINEE'], 'FTO': r['FTO'], 'SKILL ID': r['SKILL ID'], 'SKILL': r['SKILL'], 'STAGE': r['STAGE'],
      'OUTCOME': r['OUTCOME'], 'Accepted?': r['VALIDATION RESULT'], 'SOURCE RESPONSE ID': r['SOURCE RESPONSE ID'] }))
  };
  const enc = JSON.stringify(input, function (k, v) { const raw = this[k]; return raw instanceof Date ? { d: raw.toISOString() } : v; });
  const child = spawnSync(process.execPath, [__filename, '--tracker'], { input: enc, encoding: 'utf8' });
  let tracker = null;
  try { tracker = JSON.parse(child.stdout); } catch (e) { /* reported below */ }
  ok(Array.isArray(tracker) && tracker.length > 0, 'the tracker\'s computeSkillMatrixV20_8_ ran on the staging book (' +
     (tracker ? tracker.length + ' rows' : String(child.stderr || '').slice(0, 160)) + ')');
  if (Array.isArray(tracker)) {
    const pick = (who, id) => tracker.find(t => t.trainee === who && t.skillId === id);
    const jamie2 = pick('Jamie Rivers', 'SK-2'), theo2 = pick('Theo Marsh', 'SK-2'), alex6 = pick('Alex Bramble', 'SK-6');
    ok(jamie2 && jamie2.successful === 1 && theo2 && theo2.successful === 0 && theo2.stage === 'I' && alex6 && alex6.successful === 1,
       'the fixture exercises the rule in the tracker: Jamie Rivers / Intubation 1 successful, Theo Marsh / Intubation 0 ' +
       '(LEGACY IMPORT, REJECTED and blank rows only; STAGE I from LEGACY IMPORT), Alex Bramble / Tourniquet 1');
    const differ = [];
    tracker.forEach(t => {
      const p = run(rt, 'evidenceCountsForSkillV1_', [t.trainee, t.skill, t.skillId]);
      const mine = p ? [p.successful, p.independent, p.distinctDates, p.distinctFtos, p.stage].join('/') : String(p);
      const theirs = [t.successful, t.independent, t.distinctDates, t.distinctFtos, t.stage].join('/');
      if (mine !== theirs) differ.push(t.trainee.split(' ')[0] + ' ' + t.skillId + ' portal ' + mine + ' tracker ' + theirs);
    });
    ok(differ.length === 0, 'every one of the tracker\'s ' + tracker.length + ' rows: the portal\'s successful / independent / ' +
       'dates / FTOs / stage are the tracker\'s' + (differ.length ? ' (differ: ' + differ.join('; ') + ')' : ''));
  }
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
