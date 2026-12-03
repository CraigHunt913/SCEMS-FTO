// Field Training (portal) - Phase 3b addendum I7 (verifier v3, new defect 4).
//
// The Division Inbox Settle list (duplicateSubmissionsV1_, keyed by dupKeyV1_)
// called the rows of ONE combined skills-log response "the SAME form response,
// written twice". The tracker (40_skills.gs writeSkillEventsBatchV20_1_) writes
// one 19 SKILL EVIDENCE LOG row per skill tapped, per grid (Skills lab and
// Patient care), times the reps typed ("IV access 3" is three rows), all in one
// batch: every row has its own EVENT ID and TIMESTAMP and the SAME SOURCE
// RESPONSE ID. Rows that differ only because they are different skills, or
// different grids, or reps of one response are not duplicates. A true double
// write of the same skill from the same response (a second write of the
// response, or a row copied with its EVENT ID) still is.
//
// The 19 rows here have the tracker's own header (SKILL_EVIDENCE_HEADERS_V19
// plus SKILL_EVIDENCE_V20_1_EXTRA). Invented people only (@staging.invalid).
// Runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs.
//
//   node test/portal-settle-combined.test.js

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

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));

const T0 = '2026-08-19T10:00:00-04:00';
const DIV = PR.identityByKey('division').email;
const REASON = 'Synthetic settle check: both rows reviewed with the officer.';
const EV_TAB = '19 SKILL EVIDENCE LOG';
// The tracker's 19 header: SKILL_EVIDENCE_HEADERS_V19 + SKILL_EVIDENCE_V20_1_EXTRA (tracker/99_config.gs).
const TRACKER_19 = ['EVENT ID', 'TIMESTAMP', 'SHIFT DATE', 'TRAINEE', 'LEVEL AT EVENT', 'PHASE', 'FTO',
  'SKILL ID', 'DOMAIN', 'SKILL', 'CONTEXT', 'STAGE', 'OUTCOME', 'PROMPTING',
  'CALL / SCENARIO REF', 'EVIDENCE NOTE', 'SOURCE FORM', 'SOURCE ROW',
  'VALIDATION RESULT', 'ATTESTATION', 'SOURCE FORM ID', 'SOURCE RESPONSE ID', 'WRITER VERSION', 'PERSON ID', 'ASSIGNMENT ID'];
const J = x => JSON.stringify(x);

function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function tab(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function hdr(sh) { return (sh.grid[3] || []).map(h => String(h == null ? '' : h).trim().toUpperCase()); }
function rowFor(sh, obj) { return hdr(sh).map(k => (obj[k] === undefined ? '' : obj[k])); }
// An instant on 17 Aug 2026 (New York), plus ms.
const AT = (hh, mm, ss, ms) => new GE.RealDate(+GE.zonedToUtc(2026, 8, 17, hh, mm, ss || 0, GE.DEFAULT_TZ) + (ms || 0));
const SHIFT = new GE.RealDate(GE.zonedToUtc(2026, 8, 17, 0, 0, 0, GE.DEFAULT_TZ));
let seq = 0;

/** The staging seed with 19 re-headed to the tracker's shape (the seed rows kept, mapped by header). */
function world() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: [] });
  const ev = tab(rt, EV_TAB), old = hdr(ev);
  const rows = ev.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).map(r => {
    const o = {}; old.forEach((k, i) => { o[k] = r[i]; });
    o['EVENT ID'] = 'SE-SEED-' + (++seq); o['EVIDENCE NOTE'] = o['NOTE']; o['WRITER VERSION'] = 'v20.9';
    return o;
  });
  ev.grid = ev.grid.slice(0, 3).concat([TRACKER_19.slice()]);
  rows.forEach(o => ev.grid.push(rowFor(ev, o)));
  return rt;
}
/** One 19 row as the tracker writes it for a skills-log response. */
function write(rt, o) {
  const ev = tab(rt, EV_TAB);
  ev.grid.push(rowFor(ev, Object.assign({
    'EVENT ID': 'SE-' + (++seq).toString(16).padStart(8, '0'), 'SHIFT DATE': SHIFT, 'TRAINEE': 'Alex Bramble',
    'LEVEL AT EVENT': 'EMT', 'PHASE': 'Phase 3', 'FTO': 'Dana Whitlock', 'DOMAIN': 'Airway', 'CONTEXT': 'Skills lab',
    'STAGE': 'P', 'OUTCOME': 'Successful', 'PROMPTING': 'None', 'SOURCE FORM': 'Skills Log', 'VALIDATION RESULT': 'ACCEPTED',
    'ATTESTATION': 'Attested', 'SOURCE FORM ID': 'STG-FORM-SKILLS', 'WRITER VERSION': 'v20.9'
  }, o)));
  return ev.grid.length;                     // the sheet row
}
function call(rt, who, fn, args) { return rt.rpc(who, fn, args || []); }
function val(r, what) { if (!r.ok) throw new Error(what + ': ' + r.error.message); return r.value; }
const inbox = rt => val(call(rt, DIV, 'divisionInboxV1'), 'inbox').duplicateSubs || [];
const evItems = rt => inbox(rt).filter(d => d.tab === EV_TAB);
// A response's items: per skill ('ID:<rid>|<item>') or, for a response that
// doubled more than one skill, the one grouped item ('RESP:<rid>', PR6 N1).
const ofResponse = (items, rid) => items.filter(d => String(d.dupKey).indexOf('ID:' + rid) === 0 ||
  String(d.dupKey) === 'RESP:' + rid);
function evRows(rt, name) {
  const rec = val(call(rt, DIV, 'recordV1', [name || 'Alex Bramble']), 'record');
  const sec = rec.sections.filter(s => s.key === 'EVIDENCE')[0];
  return { rec, list: sec ? sec.current.concat(sec.earlier) : [] };
}
const ridOf = s => ((s.fields || []).filter(f => /response id/i.test(f.label))[0] || {}).value || '';
const flaggedOf = (rows, rid) => rows.filter(s => ridOf(s) === rid && s.possibleDuplicate);

/* ================================================================== */
section('I7  one combined response is not a duplicate of itself');
/* ================================================================== */
{
  const rt = world();
  const base = evItems(rt).length;
  // A combined skills log: three skills tapped on the Skills lab grid, written in one batch.
  write(rt, { 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'STG-RESP-CMB' });
  write(rt, { 'TIMESTAMP': AT(21, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'STG-RESP-CMB' });
  write(rt, { 'TIMESTAMP': AT(21, 0, 0, 9), 'SKILL ID': 'SK-3', 'SKILL': '12-lead acquisition', 'SOURCE RESPONSE ID': 'STG-RESP-CMB' });
  // The same skill on both grids of one response (Skills lab and Patient care).
  write(rt, { 'TIMESTAMP': AT(21, 5, 0, 0), 'SKILL ID': 'SK-4', 'SKILL': 'Splinting', 'CONTEXT': 'Skills lab', 'SOURCE RESPONSE ID': 'STG-RESP-CTX' });
  write(rt, { 'TIMESTAMP': AT(21, 5, 0, 6), 'SKILL ID': 'SK-4', 'SKILL': 'Splinting', 'CONTEXT': 'Patient care',
    'CALL / SCENARIO REF': 'Call 2', 'SOURCE RESPONSE ID': 'STG-RESP-CTX' });
  // Reps: "IV access 3" on one response is three identical rows with their own EVENT IDs, one batch.
  [0, 3, 7].forEach(ms => write(rt, { 'TIMESTAMP': AT(21, 10, 0, ms), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'STG-RESP-REP' }));
  // A batch that straddles a second boundary is still one write.
  write(rt, { 'TIMESTAMP': AT(21, 15, 0, 999), 'SKILL ID': 'SK-6', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'STG-RESP-EDGE' });
  write(rt, { 'TIMESTAMP': AT(21, 15, 1, 2), 'SKILL ID': 'SK-6', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'STG-RESP-EDGE' });

  const items = evItems(rt);
  ['STG-RESP-CMB', 'STG-RESP-CTX', 'STG-RESP-REP', 'STG-RESP-EDGE'].forEach(function (rid) {
    ok(ofResponse(items, rid).length === 0, rid + ': not on Settle (' + J(ofResponse(items, rid).map(d => [d.why, d.count])) + ')');
  });
  ok(items.length === base, 'Settle holds no new evidence item (' + base + ' before, ' + items.length + ' after)');
  const { rec, list } = evRows(rt);
  ['STG-RESP-CMB', 'STG-RESP-CTX', 'STG-RESP-REP', 'STG-RESP-EDGE'].forEach(function (rid) {
    ok(flaggedOf(list, rid).length === 0, rid + ': no row of it is flagged as a possible duplicate in the record (' +
       flaggedOf(list, rid).length + ')');
  });
  ok(list.filter(s => /^STG-RESP-/.test(ridOf(s))).length === 10, 'and all ten rows are in the record, nothing removed');
  ok(rec.duplicates === 2, 'the record counts only the seed\'s same-day evaluation pair (' + rec.duplicates + ')');
  // Settling a combined response is refused: it is not a flagged pair.
  const legacyTry = call(rt, DIV, 'settleDuplicateV1', ['Alex Bramble', EV_TAB, 'ID:STG-RESP-CMB', 'BOTH_STAND', REASON, '', 'Skill logged']);
  ok(!legacyTry.ok && /no longer flagged/.test(legacyTry.error.message) && !tab(rt, 'PORTAL SETTLEMENTS'),
     'settling the old key of a combined response is refused, nothing written (' + (legacyTry.ok ? 'WROTE' : legacyTry.error.message) + ')');
}

/* ================================================================== */
section('I7  a true double write of the same skill from the same response still is');
/* ================================================================== */
{
  const rt = world();
  // The response written once at 21:00 (two skills), and SK-2 written again ten minutes later.
  const a = write(rt, { 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'STG-RESP-DBL' });
  write(rt, { 'TIMESTAMP': AT(21, 0, 0, 5), 'SKILL ID': 'SK-3', 'SKILL': '12-lead acquisition', 'SOURCE RESPONSE ID': 'STG-RESP-DBL' });
  const b = write(rt, { 'TIMESTAMP': AT(21, 10, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'STG-RESP-DBL' });
  // A row copied with its EVENT ID (the same written row twice), same instant.
  const c = write(rt, { 'EVENT ID': 'SE-COPIED-1', 'TIMESTAMP': AT(22, 0, 0, 0), 'SKILL ID': 'SK-6', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'STG-RESP-PASTE' });
  const d = write(rt, { 'EVENT ID': 'SE-COPIED-1', 'TIMESTAMP': AT(22, 0, 0, 0), 'SKILL ID': 'SK-6', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'STG-RESP-PASTE' });
  // A whole response (two skills, reps of one) written twice, an hour apart.
  [[23, 0, 0], [23, 0, 3], [23, 0, 8]].forEach(([h, m, ms], i) => write(rt, { 'TIMESTAMP': AT(h, m, 0, ms),
    'SKILL ID': i ? 'SK-1' : 'SK-5', 'SKILL': i ? 'IV access' : 'Bag-valve-mask', 'SOURCE RESPONSE ID': 'STG-RESP-TWICE' }));
  [[23, 59, 0], [23, 59, 3], [23, 59, 8]].forEach(([h, m, ms], i) => write(rt, { 'TIMESTAMP': AT(h, m, 0, ms),
    'SKILL ID': i ? 'SK-1' : 'SK-5', 'SKILL': i ? 'IV access' : 'Bag-valve-mask', 'SOURCE RESPONSE ID': 'STG-RESP-TWICE' }));

  const items = evItems(rt);
  const dbl = ofResponse(items, 'STG-RESP-DBL');
  ok(dbl.length === 1 && dbl[0].count === 2 && J(dbl[0].rows.slice().sort()) === J([a, b].sort()) &&
     /the SAME form response, written twice/.test(dbl[0].why) && /Intubation/.test(dbl[0].group),
     'a skill written twice from one response, ten minutes apart: one Settle item, its two rows (' +
     J(dbl.map(x => [x.why, x.count, x.rows, x.group])) + ')');
  const paste = ofResponse(items, 'STG-RESP-PASTE');
  ok(paste.length === 1 && paste[0].count === 2 && J(paste[0].rows.slice().sort()) === J([c, d].sort()),
     'a row copied with its EVENT ID, same instant: one Settle item (' + J(paste.map(x => [x.why, x.count, x.rows])) + ')');
  // PR6 (review RV3BI-N1): one item for the response, listing both skills it
  // doubled (it was one item per skill, 2 and 4 rows).
  const twice = ofResponse(items, 'STG-RESP-TWICE');
  ok(twice.length === 1 && twice[0].dupKey === 'RESP:STG-RESP-TWICE' && twice[0].count === 6 &&
     (twice[0].keys || []).length === 2 && J((twice[0].skills || []).slice().sort()) === J(['Bag-valve-mask', 'IV access']),
     'a whole response written twice: one item listing both skills written twice (Bag-valve-mask 2 rows, IV access reps 4 rows) (' +
     J(twice.map(x => [x.dupKey, x.group, x.count])) + ')');
  const { rec, list } = evRows(rt);
  ok(flaggedOf(list, 'STG-RESP-DBL').length === 2 &&
     list.filter(s => ridOf(s) === 'STG-RESP-DBL' && /12-lead/.test(s.group))[0].possibleDuplicate === false,
     'the record flags the twice-written skill\'s two rows, not the other skill of that response');
  ok(rec.duplicates === 2 + 2 + 2 + 6, 'record duplicates: the seed pair + 2 + 2 + 6 (' + rec.duplicates + ')');

  // The pair opens and settles on its new key; Settle stops raising it.
  const det = call(rt, DIV, 'duplicatePairDetailV1', ['Alex Bramble', EV_TAB, dbl[0].dupKey]);
  ok(det.ok && det.value.sides.length === 2 && J(det.value.sides.map(s => s.row).sort()) === J([a, b].sort()),
     'the pair detail opens with its two rows (' + (det.ok ? J(det.value.sides.map(s => s.row)) : det.error.message) + ')');
  const st = call(rt, DIV, 'settleDuplicateV1', ['Alex Bramble', EV_TAB, dbl[0].dupKey, 'KEEP_ROW', REASON, String(a), 'Skill logged']);
  ok(st.ok && ofResponse(evItems(rt), 'STG-RESP-DBL').length === 0 && ofResponse(evItems(rt), 'STG-RESP-TWICE').length === 1,
     'settled: that item leaves Settle, the others stay (' + (st.ok ? st.value.message : st.error.message) + ')');
  ok(flaggedOf(evRows(rt).list, 'STG-RESP-DBL').length === 0, 'and the record no longer flags it');
}

/* ================================================================== */
section('I7  a settlement filed under the old key (ID:<response>) still quiets that response');
/* ================================================================== */
{
  const rt = world();
  write(rt, { 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'STG-RESP-OLD' });
  write(rt, { 'TIMESTAMP': AT(21, 30, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'STG-RESP-OLD' });
  ok(ofResponse(evItems(rt), 'STG-RESP-OLD').length === 1, 'before the settlement: on Settle');
  // A PORTAL SETTLEMENTS row as an earlier portal wrote it (DUP KEY 'ID:' + response id).
  const b = book(rt);
  b.sheets.push({ sheetId: 515151, name: 'PORTAL SETTLEMENTS', grid: [['Duplicate-submission judgments from Field Training.'], [], [],
    ['WHEN', 'TRAINEE', 'TRAINEE NORM', 'TAB', 'DUP KEY', 'DECISION', 'KEEP ROW', 'SOURCE', 'BY', 'REASON', 'VERSION'],
    [AT(23, 0, 0), 'Alex Bramble', 'alex bramble', EV_TAB, 'ID:STG-RESP-OLD', 'BOTH_STAND', '', 'Skill logged', DIV, REASON, 'portal-old']],
    maxRows: 1000, maxCols: 26, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, protections: [], conditionalFormats: [],
    filter: null, notes: {}, formulas: {} });
  ok(ofResponse(evItems(rt), 'STG-RESP-OLD').length === 0, 'after it: off Settle');
  const list = evRows(rt).list.filter(s => ridOf(s) === 'STG-RESP-OLD');
  ok(list.length === 2 && list.every(s => !s.possibleDuplicate && s.settledDuplicate),
     'and the record shows both rows as settled, not flagged (' + J(list.map(s => [s.possibleDuplicate, s.settledDuplicate])) + ')');
}

/* ================================================================== */
section('I7  the Division Inbox page: a combined response is not offered to settle');
/* ================================================================== */
{
  const rt = world();
  write(rt, { 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'STG-RESP-PAGE' });
  write(rt, { 'TIMESTAMP': AT(21, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'STG-RESP-PAGE' });
  const html = JSON.stringify(inbox(rt));
  ok(html.indexOf('STG-RESP-PAGE') < 0 && html.indexOf('written twice') < 0,
     'the inbox payload the page paints has no item for it (' + html.slice(0, 160) + ')');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
