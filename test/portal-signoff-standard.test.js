// Field Training (portal) - Phase 3b PR5: the standard on a portal sign-off.
//
// The tracker stamps CONFIG.SKILL_STANDARD in "Standard used" (STANDARD /
// CATALOG VERSION) on every 21 SKILL SIGN-OFF LOG row it writes; the portal
// left that cell blank (appendSignoffLogV1_, portal/91_Record.gs). The portal
// has no copy of the tracker's config and the value is nowhere else in the
// workbook (on the production export it is on the tracker's 21 rows only: 15
// SKILL CATALOG's STANDARD / SOURCE is another value, the control tab does not
// hold it). So a portal row now carries the standard of the newest row the
// tracker wrote (WRITER VERSION "SCEMS ...") that has one, and stays blank -
// never a guess - when there is none. 21 uses the production header names
// (from the snapshot schema); every standard, person and id here is invented.
// Runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs.
//
//   node test/portal-signoff-standard.test.js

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
const J = x => JSON.stringify(x);

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));

const T0 = Date.parse('2026-08-19T10:00:00-04:00');
const DIV = PR.identityByKey('division').email;
const WHY = 'Observed directly on two separate shifts.';
const STD_OLD = 'STAGING (invented): Field Training Protocols, first edition';
const STD_NEW = 'STAGING (invented): Field Training Protocols, 2026 edition';
const STD_LEGACY = 'STAGING (invented): paper skills sheet standard';

/* 21 SKILL SIGN-OFF LOG, production header names (header names only). */
const H21 = ['DECISION ID', 'TIMESTAMP', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION', 'DECIDED BY', 'DECISION DATE',
  'EXPIRATION', 'Reason given', 'SOURCE QUEUE ROW', 'Standard used', 'REQUEST ID', 'SUPERSEDES', 'DECIDED BY PERSON ID',
  'WRITER VERSION'];

function fresh() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: new Date(T0).toISOString(), fixtures: [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
let n = 0;
function signoff(std, writer, header) {
  n++;
  const o = { 'DECISION ID': 'STG-PR5-SD-' + n, 'TIMESTAMP': new Date(T0 - (40 - n) * 86400000), 'TRAINEE': 'Theo Marsh',
    'SKILL ID': 'SK-6', 'SKILL': 'Tourniquet', 'DECISION': 'Approved', 'DECIDED BY': 'Staging Division Chief',
    'DECISION DATE': new Date(T0 - (40 - n) * 86400000), 'Reason given': 'STAGING (invented): signed off ' + n + '.',
    'REQUEST ID': 'STG-PR5-QR-' + n, 'WRITER VERSION': writer };
  o[header || 'Standard used'] = std;
  return o;
}
function setLog(rt, rows, header) {
  const h = header ? H21.map(x => (x === 'Standard used' ? header : x)) : H21;
  sheet(rt, '21 SKILL SIGN-OFF LOG').grid = [['STAGING — invented data. Not a personnel record.'], [], [], h.slice()]
    .concat(rows.map(o => h.map(k => (o[k] === undefined ? '' : o[k]))));
}
function logRows(rt) {
  const g = sheet(rt, '21 SKILL SIGN-OFF LOG').grid, h = (g[3] || []).map(String);
  return g.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).map(r => {
    const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; });
}
const lastLog = rt => { const l = logRows(rt); return l[l.length - 1] || {}; };
function approveIntubation(rt) {
  const c = rt.rpc(DIV, 'refreshV1', []).value.data.queue.find(q => q.skill === 'Intubation');
  return rt.rpc(DIV, 'approveSignoffV1', [c.row, WHY, c.requestId,
    { trainee: c.trainee, skill: c.skill, skillId: c.skillId || '', requestId: c.requestId || '', requested: c.since || '', gate: 'ready' }]);
}
function stdOf(row, header) { return String(row[header || 'Standard used'] == null ? '' : row[header || 'Standard used']); }

/* ---------------------------------------------------------------- */
section('A portal sign-off carries the standard the tracker stamps');
/* ---------------------------------------------------------------- */
{
  const rt = fresh();
  setLog(rt, [signoff(STD_LEGACY, ''), signoff(STD_OLD, 'SCEMS v20.1.0'), signoff(STD_NEW, 'SCEMS v20.5.0'),
              signoff('', 'portal-2.10.1')]);
  const r = approveIntubation(rt);
  const last = lastLog(rt);
  ok(r.ok && last['SKILL'] === 'Intubation' && /^portal-/.test(String(last['WRITER VERSION'])),
     'the approval is written by the portal' + (r.ok ? '' : ' (' + J(r.error) + ')'));
  ok(stdOf(last) === STD_NEW, 'its "Standard used" is the standard of the newest tracker row (' + J(stdOf(last)) + ')');
  // A second portal approval reads the tracker's row again, not its own.
  const c2 = rt.rpc(DIV, 'refreshV1', []).value.data.queue.find(q => q.skill !== 'Intubation');
  const r2 = c2 ? rt.rpc(DIV, 'approveSignoffV1', [c2.row, WHY, c2.requestId, { trainee: c2.trainee, skill: c2.skill,
    skillId: c2.skillId || '', requestId: c2.requestId || '', requested: c2.since || '', gate: c2.gate || 'ready' }]) : { ok: false };
  ok(r2.ok && stdOf(lastLog(rt)) === STD_NEW && lastLog(rt)['SKILL'] === c2.skill,
     'a second portal sign-off carries the same standard' + (r2.ok ? '' : ' (' + J(r2.error || 'no second request') + ')'));
}
{
  // The newest tracker row has no standard: the newest one that does.
  const rt = fresh();
  setLog(rt, [signoff(STD_OLD, 'SCEMS v20.5.0'), signoff('', 'SCEMS v20.8.0')]);
  ok(approveIntubation(rt).ok && stdOf(lastLog(rt)) === STD_OLD,
     'the newest tracker row with a standard is used when the newest has none');
}
{
  // The code header name, as tracker/99_config.gs spells it, works the same.
  const rt = fresh();
  setLog(rt, [signoff(STD_NEW, 'SCEMS v20.8.0', 'STANDARD / CATALOG VERSION')], 'STANDARD / CATALOG VERSION');
  ok(approveIntubation(rt).ok && stdOf(lastLog(rt), 'STANDARD / CATALOG VERSION') === STD_NEW,
     'under the header STANDARD / CATALOG VERSION too');
}
{
  // A typed cell that would read back as a formula is written as text.
  const rt = fresh();
  setLog(rt, [signoff('=HYPERLINK("x","y")', 'SCEMS v20.8.0')]);
  // The writer prefixes an apostrophe; Sheets (and the emulator) keep the
  // text without it and record no formula for the cell.
  const rf = approveIntubation(rt);
  ok(rf.ok && stdOf(lastLog(rt)) === '=HYPERLINK("x","y")' &&
     Object.keys(sheet(rt, '21 SKILL SIGN-OFF LOG').formulas || {}).length === 0,
     'a standard that starts like a formula is written as text, never as a formula');
}

/* ---------------------------------------------------------------- */
section('Never a guessed standard');
/* ---------------------------------------------------------------- */
{
  const rt = fresh();
  setLog(rt, [signoff(STD_LEGACY, ''), signoff('', 'portal-2.10.1'), signoff('STAGING (invented): typed by hand', 'portal-2.12.0')]);
  ok(approveIntubation(rt).ok && stdOf(lastLog(rt)) === '',
     'no tracker-written row with a standard: blank (not the unversioned legacy value, not a portal row\'s)');
}
{
  const rt = fresh();
  setLog(rt, []);
  ok(approveIntubation(rt).ok && stdOf(lastLog(rt)) === '', 'an empty sign-off log: blank');
}
{
  // The staging seed's own short header has no standard column: nothing changes.
  const rt = fresh();
  const before = logRows(rt).length;
  const r = approveIntubation(rt);
  ok(r.ok && logRows(rt).length === before + 1 && !('Standard used' in lastLog(rt)),
     'a sign-off log without the column: the approval is written as before');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
