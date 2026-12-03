// Field Training (portal) - the ACTIVE cell rule (post3b, P11+). Every portal
// reader that treats 'N' / 'No' as inactive reads the cell the way the tracker
// is switching to: Unicode NFKC first, then every format (\p{Cf}) and
// non-spacing mark (\p{Mn}) character removed, plus the reason normaliser's
// set (PORTAL_REASON_INVISIBLE_V1), then trimmed, then compared.
//
// Before this, rosterActiveV1_ read a fullwidth 'N' (U+FF2E) as active, so an
// officer marked as gone on 22 FTO ROSTER kept the FTO role and could write;
// registryRowActiveV1_ read 'N' + U+2063, U+200E, U+180E or U+034F, and the
// fullwidth 'N', as active, so 90 PERSON REGISTRY credited a decision to a
// row marked inactive.
//
//   A  end to end: the synthetic FTO's 22 FTO ROSTER ACTIVE cell holds each
//      variant. The portal must give role NONE, refuse every public write and
//      the record read, write nothing, and leave in the executions log exactly
//      what the plain 'N' leaves (the way a role-NONE refusal is logged). The
//      Division's assign to that officer is answered as for 'N'.
//   B  unit: rosterActiveV1_ and registryRowActiveV1_ on each variant.
//   C  90 PERSON REGISTRY: the Division's row ACTIVE holds each variant; the
//      signed-in account then has no PERSON ID (registryPersonIdForEmailV1_).
//   D  the Medical Director on record (rule K2) is an allow-list (blank, y or
//      yes), not an 'N' / 'No' reader, and is unchanged: every variant leaves
//      the synthetic Medical Director off the record, as before.
//   Controls: 'Y', 'Yes' and a blank cell stay active everywhere.
//
// Each check runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs
// (a child process per build). Synthetic staging people only.
//
//   node test/portal-active-cell-rule.test.js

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
const T0 = '2026-08-19T14:00:00Z';
const FTO = PR.identityByKey('fto').email;
const DIV = PR.identityByKey('division').email;
const MD = PR.identityByKey('medical').email;
const OWNER = PR.OWNER;
const REASON = 'Synthetic probe: program requirements reviewed with the officer.';
const U = c => String.fromCharCode(c);

/* The variants. The first thirteen are the verifier's (Phase 3b c2-portal-zw);
 * the next five are the coordinator's; the rest are more of the same kind. */
const INACTIVE = [
  ['N+U+200B', 'N' + U(0x200B)], ['U+200B+N', U(0x200B) + 'N'], ['N+U+200C', 'N' + U(0x200C)],
  ['N+U+200D', 'N' + U(0x200D)], ['N+U+2060', 'N' + U(0x2060)], ['N+U+FEFF', 'N' + U(0xFEFF)],
  ['N+U+00AD', 'N' + U(0x00AD)], ['N+U+00C2', 'N' + U(0x00C2)], ['No+U+200B', 'No' + U(0x200B)],
  ['n+U+00A0', 'n' + U(0x00A0)], ['space N space', ' N '], ['NO', 'NO'], ['N', 'N'],
  ['N+U+2063', 'N' + U(0x2063)], ['N+U+180E', 'N' + U(0x180E)], ['N+U+034F', 'N' + U(0x034F)],
  ['N+U+200E', 'N' + U(0x200E)], ['fullwidth N (U+FF2E)', U(0xFF2E)],
  ['fullwidth No (U+FF2E U+FF4F)', U(0xFF2E) + U(0xFF4F)], ['fullwidth n (U+FF4E)', U(0xFF4E)],
  ['U+2063+N', U(0x2063) + 'N'], ['N+U+200F', 'N' + U(0x200F)], ['N+U+3000', 'N' + U(0x3000)],
  ['n+U+2063+o', 'n' + U(0x2063) + 'o'], ['N+U+2063+U+034F+U+200E', 'N' + U(0x2063) + U(0x034F) + U(0x200E)]
];
const ACTIVE = [['Y', 'Y'], ['Yes', 'Yes'], ['blank', ''], ['U+2063 only', U(0x2063)]];

/* ---------------- the staging book ---------------- */
function fresh() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function tab(rt, re) { return book(rt).sheets.find(s => re.test(s.name)); }
function whole(rt) { const st = rt.state(); return JSON.stringify([book(rt).sheets.map(s => [s.name, s.grid]), st.outbox, st.scriptProperties, st.forms]); }
/** Put `val` in the ACTIVE cell of the row on `re` whose EMAIL is `email`. */
function setActive(rt, re, email, val) {
  const sh = tab(rt, re);
  for (let h = 0; h < Math.min(sh.grid.length, 8); h++) {
    const hd = (sh.grid[h] || []).map(v => String(v == null ? '' : v).trim().toUpperCase());
    const ie = hd.indexOf('EMAIL'), ia = hd.indexOf('ACTIVE');
    if (ie < 0 || ia < 0) continue;
    for (let r = h + 1; r < sh.grid.length; r++) {
      if (String((sh.grid[r] || [])[ie] || '').trim().toLowerCase() === email) { sh.grid[r][ia] = val; return true; }
    }
  }
  return false;
}
function ftoName(rt) {
  const sh = tab(rt, /FTO ROSTER/);
  const row = sh.grid.find(r => String((r || [])[1] || '').trim().toLowerCase() === FTO);
  return String(row[0]).trim();
}

/* Every public write, and the record reads, as the officer would send them. */
const CALLS = [
  ['refreshV1', []],
  ['personDetailV1', ['Jamie Rivers']],
  ['recordV1', ['Jamie Rivers']],
  ['ackCoachingV1', [5]],
  ['submitReflectionV1', [{ q1: 'Synthetic answer' }, 'act-w1']],
  ['acknowledgeFindingV1', ['Jamie Rivers', 'Synthetic finding', 'Synthetic note', 3, 'act-w2']],
  ['addTraineeV1', [{ name: 'Syn Active Probe', level: 'EMT', fto: 'Marcus Vane' }]],
  ['settleDuplicateV1', ['Jamie Rivers', '02 FTO SHIFT EVAL RAW', 'k', 'keep', REASON, 5, '']],
  ['switchRoleForTestingV1', ['FTO']],
  ['approveSignoffV1', [5, REASON, 'act-r1', { gate: 'ready' }]],
  ['returnSignoffV1', [5, REASON, 'act-r1', {}]],
  ['acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', REASON, { gate: 'ready' }]],
  ['createCoachingV1', ['Jamie Rivers', 'Synthetic coaching note for the ACTIVE probe', 'act-w3']],
  ['assignFtoV1', ['Jamie Rivers', 'Marcus Vane']],
  ['refreshValidationQueueV1', []],
  ['syncMatrixFromEvidenceV1', []],
  ['advanceTraineePhaseV1', ['Jamie Rivers', REASON, 'Phase 1']],
  ['releaseTraineeV1', ['Jamie Rivers', REASON, 'ACTIVE']],
  ['closeTraineeV1', ['Jamie Rivers', REASON, 'ACTIVE']],
  ['reviewFormResponseV1', ['02 FTO SHIFT EVAL RAW', 5, REASON]],
  ['addFtoV1', [{ name: 'Syn Active Officer', email: 'syn.active.officer@' + PR.DOMAIN, level: 'EMT' }]]
];
const WRITE_FNS = CALLS.map(c => c[0]).filter(f => !/^(refreshV1|personDetailV1|recordV1)$/.test(f));

/** One run as the officer with `val` in the roster ACTIVE cell. */
function runAs(val) {
  const rt = fresh();
  if (!setActive(rt, /FTO ROSTER/, FTO, val)) throw new Error('no roster row for the synthetic FTO');
  const before = whole(rt);
  const e0 = rt.state().executions.length, l0 = rt.state().logs.length;
  const res = {};
  CALLS.forEach(function (c) { res[c[0]] = rt.rpc(FTO, c[0], c[1]); });
  const st = rt.state();
  const execs = st.executions.slice(e0).map(x => ({ kind: x.kind, fn: x.fn, user: x.user, ok: x.ok, error: String(x.error), wrote: !!x.wrote }));
  const logs = st.logs.slice(l0);
  const unchanged = whole(rt) === before;
  // The Division assigns a trainee to this officer.
  const name = ftoName(rt);
  const as = rt.rpc(DIV, 'assignFtoV1', ['Jamie Rivers', name]);
  return { res, execs, logs, unchanged, assign: { ok: as.ok, error: as.ok ? '' : String(as.error && as.error.message) } };
}

/* ---------------- A: end to end ---------------- */
section('A  the officer\'s 22 FTO ROSTER ACTIVE cell holds each variant: role NONE, every write refused, logged as for N');
const REF = runAs('N');
ok(REF.res.refreshV1.ok && REF.res.refreshV1.value.viewer.role === 'NONE' && REF.res.refreshV1.value.mayWrite === false,
   'the plain N (reference): role NONE, no write offered');
ok(WRITE_FNS.every(f => !REF.res[f].ok), 'the plain N (reference): every public write refused (' + WRITE_FNS.length + ')');
ok(REF.unchanged, 'the plain N (reference): nothing written');
ok(REF.execs.filter(x => WRITE_FNS.indexOf(x.fn) >= 0).every(x => x.kind === 'rpc' && x.user === FTO && x.ok === false && x.error && x.wrote === false),
   'the plain N (reference): each refusal is in the executions log as a refused call that wrote nothing');

INACTIVE.forEach(function (v) {
  const label = v[0];
  let got;
  try { got = runAs(v[1]); } catch (e) { ok(false, label + ': threw ' + String(e && e.message).slice(0, 160)); return; }
  const ref = got.res.refreshV1;
  ok(ref.ok && ref.value.viewer.role === 'NONE' && ref.value.mayWrite === false,
     label + ': role NONE, no write offered (got ' + (ref.ok ? ref.value.viewer.role + ', mayWrite ' + ref.value.mayWrite : 'refused') + ')');
  const wrote = WRITE_FNS.filter(f => got.res[f].ok);
  ok(!wrote.length, label + ': every public write refused' + (wrote.length ? ' (went through: ' + wrote.join(', ') + ')' : ''));
  ok(!got.res.personDetailV1.ok && !got.res.recordV1.ok, label + ': no record opened');
  ok(got.unchanged, label + ': nothing written (book, outbox, properties, forms)');
  ok(JSON.stringify(got.execs) === JSON.stringify(REF.execs),
     label + ': the executions log holds exactly what the plain N leaves (each call, refused, with the same words)');
  ok(JSON.stringify(got.logs) === JSON.stringify(REF.logs), label + ': the script log holds exactly what the plain N leaves');
  ok(got.assign.ok === REF.assign.ok && got.assign.error === REF.assign.error,
     label + ': the Division\'s assign to this officer is answered as for N');
});

ACTIVE.forEach(function (v) {
  const got = runAs(v[1]);
  const ref = got.res.refreshV1;
  ok(ref.ok && ref.value.viewer.role === 'FTO' && got.res.createCoachingV1.ok,
     'control ' + v[0] + ': role FTO, the coaching note is filed');
});

/* ---------------- B: unit ---------------- */
section('B  rosterActiveV1_ and registryRowActiveV1_ on each variant');
{
  const rt = fresh();
  function call(fn, val) { const r = rt.editorRun(OWNER, fn, [val]); return r.error ? 'ERR ' + r.error.message : r.result; }
  INACTIVE.forEach(function (v) {
    ok(call('rosterActiveV1_', v[1]) === false, v[0] + ': rosterActiveV1_ reads inactive');
    ok(call('registryRowActiveV1_', v[1]) === false, v[0] + ': registryRowActiveV1_ reads inactive');
  });
  ACTIVE.forEach(function (v) {
    ok(call('rosterActiveV1_', v[1]) === true, 'control ' + v[0] + ': rosterActiveV1_ reads active');
    ok(call('registryRowActiveV1_', v[1]) === true, 'control ' + v[0] + ': registryRowActiveV1_ reads active');
  });
  // The roster's wider list of words for gone is unchanged; only the reading of the cell is.
  [['Retired', false], ['Left 2026', false], ['Part-time', true], [U(0xFF32) + 'etired', false]].forEach(function (c) {
    ok(call('rosterActiveV1_', c[0]) === c[1], 'roster word ' + JSON.stringify(c[0]).replace(/[^\x20-\x7e]/g, '?') + ': ' + (c[1] ? 'active' : 'inactive'));
  });
  // The registry reads only N / No: other words stay active, as the tracker's loadRegistryV20_1_ reads them.
  [['Retired', true], ['Nope', true]].forEach(function (c) {
    ok(call('registryRowActiveV1_', c[0]) === c[1], 'registry word ' + c[0] + ': active, as before');
  });
}

/* ---------------- C: 90 PERSON REGISTRY, PERSON ID ---------------- */
section('C  the Division\'s 90 PERSON REGISTRY ACTIVE holds each variant: no PERSON ID for the account');
{
  const base = fresh();
  const r0 = base.editorRun(OWNER, 'registryPersonIdForEmailV1_', [DIV]);
  const hasId = !r0.error && typeof r0.result === 'string' && r0.result !== '';
  ok(hasId, 'the Division has a PERSON ID while the row is active (staging fixture)');
  INACTIVE.forEach(function (v) {
    const rt = fresh();
    ok(setActive(rt, /PERSON REGISTRY/, DIV, v[1]), v[0] + ': registry row found');
    const r = rt.editorRun(OWNER, 'registryPersonIdForEmailV1_', [DIV]);
    ok(!r.error && r.result === '', v[0] + ': no PERSON ID (the row is inactive)');
  });
  ACTIVE.forEach(function (v) {
    const rt = fresh();
    setActive(rt, /PERSON REGISTRY/, DIV, v[1]);
    const r = rt.editorRun(OWNER, 'registryPersonIdForEmailV1_', [DIV]);
    ok(!r.error && r.result === r0.result && hasId, 'control ' + v[0] + ': the PERSON ID is read');
  });
}

/* ---------------- D: the Medical Director on record (unchanged) ---------------- */
section('D  rule K2 (blank / y / yes allow-list), unchanged: every variant leaves the Medical Director off the record');
{
  function mdCount(val) {
    const rt = fresh();
    if (!setActive(rt, /PERSON REGISTRY/, MD, val)) return 'no row';
    const r = rt.editorRun(OWNER, 'medicalDirectorsOnRecordV1_', []);
    return r.error ? 'ERR ' + r.error.message : (r.result.rows || []).filter(x => x.email === MD).length;
  }
  INACTIVE.forEach(function (v) { ok(mdCount(v[1]) === 0, v[0] + ': not on record'); });
  [['Y', 'Y'], ['Yes', 'Yes'], ['blank', '']].forEach(function (v) { ok(mdCount(v[1]) === 1, 'control ' + v[0] + ': on record'); });
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
