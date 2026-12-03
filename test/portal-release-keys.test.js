// SCEMS Portal - the two-key release rule (rule B', owner decision D-2).
//
// test/fixtures/release-key-vectors.json is normative and shared with the
// tracker. For every vector this builds 01 TRAINEE MASTER, 12 DECISION QUEUE
// and 16 DECISIONS RAW in the production layout and asserts the vector's
// `expect` through dualReleaseRequiredV1_ / dualAuthForV1_ (division and
// medical are not asserted when the vector says null). Then it walks
// releaseTraineeV1 end to end for V01 (released), V02 (refused, the master
// unchanged) and V10 (an Advanced EMT released on the Division key alone).
// All people are synthetic. Timestamps are America/New_York.
//
//   node test/portal-release-keys.test.js

process.env.TZ = 'America/New_York';
const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
const fs = require('fs');
const path = require('path');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function threw(fn) { try { fn(); return ''; } catch (e) { return String(e.message || e); } }
/** JSON text with every character outside printable ASCII escaped, for test labels. */
function show(x) { return JSON.stringify(x).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); }

let PROPS = {}, BOOKS = {}, ACTIVE = '', EFFECTIVE = 'owner@example.invalid';

function FakeSheet(name, grid) { this.name = name; this.g = grid; }
FakeSheet.prototype.getName = function () { return this.name; };
FakeSheet.prototype.getLastRow = function () {
  for (let i = this.g.length - 1; i >= 0; i--) if ((this.g[i] || []).some(v => v !== '' && v != null)) return i + 1;
  return 0;
};
FakeSheet.prototype.getLastColumn = function () { return this.g.reduce((w, r) => Math.max(w, (r || []).length), 1); };
FakeSheet.prototype.getMaxRows = function () { return Math.max(this.g.length, 1000); };
FakeSheet.prototype.appendRow = function (r) { this.g[this.getLastRow()] = r.slice(); return this; };
['setFrozenRows', 'setColumnWidth', 'hideSheet', 'showSheet'].forEach(m => FakeSheet.prototype[m] = function () { return this; });
FakeSheet.prototype.getRange = function (r, c, nr, nc) {
  const sh = this, R = r, C = c, NR = nr || 1, NC = nc || 1;
  const api = {
    getValues: () => { const o = []; for (let i = 0; i < NR; i++) { const row = sh.g[R - 1 + i] || [], s = [];
      for (let j = 0; j < NC; j++) s.push(row[C - 1 + j] === undefined ? '' : row[C - 1 + j]); o.push(s); } return o; },
    getDisplayValues: () => api.getValues().map(x => x.map(String)),
    getValue: () => { const v = (sh.g[R - 1] || [])[C - 1]; return v === undefined ? '' : v; },
    setValue: v => { (sh.g[R - 1] = sh.g[R - 1] || [])[C - 1] = v; return api; },
    setValues: vs => { vs.forEach((row, i) => { sh.g[R - 1 + i] = sh.g[R - 1 + i] || [];
      row.forEach((v, j) => { sh.g[R - 1 + i][C - 1 + j] = v; }); }); return api; },
    getDataValidation: () => null
  };
  ['setFontWeight', 'setFontColor', 'setBackground', 'setWrap', 'setNumberFormat', 'setDataValidation',
   'clearDataValidations', 'setHorizontalAlignment'].forEach(m => api[m] = () => api);
  return api;
};
function Book(id, name) { this.id = id; this.name = name; this.sheets = {}; }
Book.prototype.getSheetByName = function (n) { return this.sheets[n] || null; };
Book.prototype.getId = function () { return this.id; };
Book.prototype.getName = function () { return this.name; };
Book.prototype.getUrl = function () { return 'https://example.invalid/' + this.id; };
Book.prototype.getSheets = function () { return Object.keys(this.sheets).map(n => this.sheets[n]); };
Book.prototype.insertSheet = function (n) { return (this.sheets[n] = new FakeSheet(n, [])); };

global.SpreadsheetApp = {
  openById: id => { if (!BOOKS[id]) throw new Error('No item with the given ID could be found: ' + id); return BOOKS[id]; },
  getUi: () => { throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); },
  newDataValidation: () => ({ requireValueInList: () => ({ setAllowInvalid: () => ({ setHelpText: () => ({ build: () => ({}) }) }) }) })
};
global.DriveApp = { getFileById: id => ({ isTrashed: () => false, getName: () => (BOOKS[id] ? BOOKS[id].name : id) }) };
global.Session = {
  getActiveUser: () => ({ getEmail: () => ACTIVE }),
  getEffectiveUser: () => ({ getEmail: () => EFFECTIVE }),
  getScriptTimeZone: () => 'America/New_York'
};
global.PropertiesService = { getScriptProperties: () => ({
  getProperty: k => (PROPS[k] === undefined ? null : PROPS[k]),
  setProperty: (k, v) => { PROPS[k] = String(v); },
  deleteProperty: k => { delete PROPS[k]; } }) };
global.LockService = { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {}, hasLock: () => true }) };
global.Utilities = { formatDate: () => '2026-12-02 12:00:00' };
global.Logger = { log: () => {} };
global.ScriptApp = { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/DEPLOYMENT/exec' }) };
global.FormApp = { ItemType: { LIST: 'LIST' }, openById: id => { throw new Error('no form ' + id); } };

const PORTAL_DIR = path.join(SCEMS_REPO_ROOT_, 'portal');
eval(fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
  .map(f => fs.readFileSync(path.join(PORTAL_DIR, f), 'utf8')).join('\n'));

const V = JSON.parse(fs.readFileSync(path.join(SCEMS_REPO_ROOT_, 'test', 'fixtures', 'release-key-vectors.json'), 'utf8'));
const HR = PORTAL.HEADER_ROW;

/** '2026-11-12T10:00:00' or '2026-10-01', read as local (America/New_York) time. '' -> ''.
 *  An empty Raised cell (a queue row with "raised": "") stays ''. */
function local(s) {
  if (!s) return '';
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) throw new Error('vector date not understood: ' + s);
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}
function tab(book, name, headers, rows) {
  const g = []; for (let i = 0; i < HR - 1; i++) g.push([]); g.push(headers.slice()); rows.forEach(r => g.push(r.slice()));
  book.sheets[name] = new FakeSheet(name, g); return book.sheets[name];
}
function reset() { PEOPLE_CACHE_V1 = null; TAB_CACHE_V1 = {}; ALL_CACHE_V1 = {}; }
function as(email) { ACTIVE = email; EFFECTIVE = 'owner@example.invalid'; reset(); }
function rowsOf(name) { const sh = BOOKS['PROD-BOOK'].sheets[name]; return sh ? sh.g.slice(HR).filter(r => r && r.some(v => v !== '' && v != null)) : []; }

// The production header rows (header names only).
const MASTER_HEADERS = ['Trainee', 'Employee ID', 'Level', 'How they came in', 'Training officer', 'Started',
  'Current Phase', 'Program status', 'Email address', 'Phase started', 'Not-responding-to-training date',
  'ENTRY PROFILE KEY', 'Cleared date', 'Notes'];
const DQ_HEADERS = ['Raised', 'TRAINEE', 'What it is', 'OWNER', 'Due', 'DECISION', 'DECIDED BY', 'Decided on', 'STATUS'];
const DEC_HEADERS = ['TIMESTAMP', 'FILED BY', 'ROLE', 'TRAINEE', 'ITEM TYPE', 'DECISION', 'RATIONALE', 'EFFECTIVE DATE',
  'PHASE AT DECISION'];

/** A LIVE, production-shaped synthetic book holding exactly one vector. */
function vectorWorld(v) {
  PROPS = {}; BOOKS = {}; reset();
  const B = BOOKS['PROD-BOOK'] = new Book('PROD-BOOK', 'Prod-shaped (synthetic)');
  PROPS[PORTAL.PROPERTY_TARGET] = 'PROD-BOOK';
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;
  PROPS['PORTAL_PRODUCTION_SPREADSHEET_ID'] = 'PROD-BOOK';
  PROPS['PORTAL_DIVISION_EMAILS'] = 'chief@example.invalid';
  PROPS['PORTAL_MEDICAL_EMAILS'] = 'md@example.invalid';
  PROPS['PORTAL_FORM_LINKS'] = 'OFF';
  // Fixture notes in the vectors file: "phaseStartAsText" stores PHASE START
  // DATE as the plain text given (what a pasted or imported cell holds), not a
  // Date; otherwise it is a Date for local midnight of that day, or for the
  // given local date-time ("2026-10-01T15:00:00").
  // v5: the vector's "masterRows" in order (PROGRAM STATUS as given), else one row with PROGRAM STATUS 'Active'.
  const psCell = m => (m.phaseStartAsText ? String(m.phaseStart) : local(m.phaseStart));
  const masterRows = v.masterRows
    ? v.masterRows.map(m => Object.assign({}, m, { status: m.status == null ? '' : m.status }))
    : [{ name: v.trainee, level: v.level, phase: v.phase, phaseStart: v.phaseStart, phaseStartAsText: v.phaseStartAsText,
         status: 'Active' }];
  tab(B, PORTAL.TAB.MASTER, MASTER_HEADERS, masterRows.map((m, i) =>
    [m.name, 'SYN-' + (i + 1), m.level, 'A', 'Syn Fto', local('2026-01-05'), m.phase, m.status, 'syn' + (i || '') + '@example.invalid',
      psCell(m), '', '', '', '']));
  // v5: 90 PERSON REGISTRY from the top-level "registry" (or the vector's own; no tab with noRegistryTab).
  // Round 8b: a vector's own "registryHeaders" are the header texts written (same columns, same order).
  if (!v.noRegistryTab) {
    tab(B, '90 PERSON REGISTRY', v.registryHeaders || V.registryHeaders, (v.registry || V.registry).map((p, i) => {
      const o = { 'PERSON ID': 'SYN-R' + (i + 1), 'TYPE': 'LEADER', 'DISPLAY NAME': p.name,
        'NORMALIZED NAME': p.normalizedName == null ? '' : p.normalizedName, 'EMAIL': p.email == null ? '' : p.email,
        'ROLE': p.role == null ? '' : p.role, 'ACTIVE': p.active == null ? '' : p.active };
      return V.registryHeaders.map(h => (o[h] === undefined ? '' : o[h]));
    }));
  }
  // A queue row with "raisedAsText" stores Raised as the plain text given
  // ('11/10', or ISO text), and one with "raisedAsNumber" as that plain number
  // (a column reformatted as Number); otherwise Raised is a local Date, or
  // empty for "raised": "".
  tab(B, PORTAL.TAB.DECISION_QUEUE, DQ_HEADERS, v.queue.map(q => {
    const raised = q.raisedAsText ? String(q.raised) : (q.raisedAsNumber ? Number(q.raised) : local(q.raised));
    return [raised, q.trainee, q.item, 'Division Chief of Training',
      raised instanceof Date ? new Date(raised.getTime() + 72 * 3600000) : '', q.decision, '', '', q.status];
  }));
  // v5: "decisionsEmailHeader" adds that column after PHASE AT DECISION, holding each filing's "email".
  // Round 8b: "decisionsHeaders" are the header texts written in place of the nine production ones.
  const eh = v.decisionsEmailHeader;
  tab(B, '16 DECISIONS RAW', (v.decisionsHeaders || DEC_HEADERS).concat(eh ? [eh] : []), v.filings.map(f =>
    [local(f.ts), f.filedBy, f.role, f.trainee, f.itemType, f.decision, 'synthetic', '', f.phaseAtDecision]
      .concat(eh ? [f.email == null ? '' : f.email] : [])));
  // What releaseTraineeV1 also reads: a matrix with every skill signed off, an
  // empty skill queue, one evaluation, and the logs it writes to.
  tab(B, PORTAL.TAB.ROSTER, ['FTO NAME', 'SHIFT', 'EMAIL', 'ACTIVE'], [['Syn Fto', 'A', 'fto@example.invalid', 'Y']]);
  tab(B, PORTAL.TAB.SKILLS, ['TRAINEE', 'SKILL', 'STAGE', 'LAST DATE', 'LAST FTO', 'LEVEL', 'READINESS', 'SIGN-OFF',
    'DOMAIN', 'SKILL ID', 'SUCCESSFUL REPS', 'INDEPENDENT REPS', 'DISTINCT DATES', 'DISTINCT FTOS'],
    [[v.trainee, 'Skill A', 'I', local('2026-11-01'), 'Syn Fto', v.level, 'SIGNED OFF', 'SIGNED OFF', 'D', 'SK-1', 3, 2, 2, 2]]);
  tab(B, PORTAL.TAB.QUEUE, ['READY DATE', 'TRAINEE', 'SKILL ID', 'DOMAIN', 'SKILL', 'EVIDENCE SUMMARY', 'DECISION',
    'DECIDED BY', 'DECISION DATE', 'EXPIRATION', 'RATIONALE', 'RECORD STATUS', 'LAST EVIDENCE DATE', 'REQUEST ID'], []);
  tab(B, PORTAL.TAB.EVAL, ['Timestamp', 'FTO name', 'Trainee', 'Shift date'],
    [[local('2026-11-20T18:00:00'), 'Syn Fto', v.trainee, local('2026-11-20')]]);
  tab(B, PORTAL.TAB.URGENT, ['Timestamp', 'TRAINING OFFICER CONTACTED', 'Reporter', 'Role', 'Trainee', 'Date', 'Shift',
    'Category', 'What Happened', 'Action Taken', 'RESOLUTION (TCO)', 'DATE CLOSED', 'STATUS', 'OWNER'], []);
  tab(B, PORTAL.TAB.SIGNOFF, ['DECISION ID', 'TIMESTAMP', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION', 'DECIDED BY'], []);
  tab(B, PORTAL.TAB.AUDIT, ['WHEN', 'WHAT', 'WHO', 'DETAIL', 'VERSION'], []);
  tab(B, '92 ASSIGNMENT HISTORY', ['ASSIGNMENT ID', 'PERSON ID', 'TRAINEE', 'LEVEL', 'ENTRY PROFILE', 'FTO', 'FTO PERSON ID',
    'PHASE', 'PHASE START', 'STATUS', 'OPENED', 'CLOSED', 'SOURCE', 'NOTES'], []);
  as('chief@example.invalid');
}
function traineeOf(v) { return traineesV1_().filter(t => t.name === v.trainee)[0]; }

/* ================================================================== */
section('Rule B\' vectors (test/fixtures/release-key-vectors.json)');
/* ================================================================== */
ok(Array.isArray(V.vectors) && V.vectors.length >= 20, 'the shared vectors load (' + V.vectors.length + ')');
V.vectors.forEach(v => {
  vectorWorld(v);
  // v5 (R8): every 01 TRAINEE MASTER row of the name is a way in (the Division home lists each), and
  // findTraineeOnMasterV1_ is the release path's; each must give the vector's answer.
  const want = releaseNormV1_(v.trainee);
  const ways = traineesV1_().filter(t => releaseNormV1_(t.name) === want)
    .map(t => ({ t: t, label: v.masterRows ? ' [master row ' + t.row + ']' : '' }));
  const found = findTraineeOnMasterV1_(v.trainee);
  if (v.masterRows && found) ways.push({ t: found, label: ' [findTraineeOnMasterV1_]' });
  // Integration (round 8b, portal-views H1): a name that cleans to '' is no name, so such a master row is not a
  // trainee anywhere in the portal: there must be no way in at all, and the rule is checked on the bare record.
  if (!want) {
    ok(!ways.length && found === null, v.id + ': a name that cleans to \'\' is listed nowhere and the release path finds nobody');
    ways.push({ t: { name: v.trainee, norm: '', level: v.level, phase: v.phase, row: 0, phaseStart: local(v.phaseStart) },
      label: ' [bare record]' });
  }
  if (!ways.length) { ok(false, v.id + ' ' + v.title + ': the trainee is on the master'); return; }
  ways.forEach(w => {
    const t = w.t;
    const req = dualReleaseRequiredV1_(t);
    const got = dualAuthForV1_(t);
    const e = v.expect;
    const bad = [];
    if (req !== e.required) bad.push('dualReleaseRequiredV1_=' + req);
    if (got.required !== e.required) bad.push('required=' + got.required);
    if (e.division !== null && got.division !== e.division) bad.push('division=' + got.division);
    if (e.medical !== null && got.medical !== e.medical) bad.push('medical=' + got.medical);
    if (got.complete !== e.complete) bad.push('complete=' + got.complete);
    ok(!bad.length, v.id + ' ' + v.title + w.label + (bad.length ? '  [got ' + bad.join(', ') + '; why: ' + got.why + ']' : ''));
    if (e.required && !e.complete) {
      ok(typeof got.why === 'string' && got.why.length > 0, v.id + w.label + ' the refusal says why (' + String(got.why).slice(0, 100) + ')');
    }
    // v5 (R8, R9): the reason carries the rule's words
    (v.whyIncludes || []).forEach(p => ok(String(got.why).indexOf(p) >= 0,
      v.id + w.label + ' the reason says "' + p + '"' + (String(got.why).indexOf(p) >= 0 ? '' : '  [why: ' + got.why + ']')));
  });
});
ok(V.version === 5 && V.vectors.length === 91 && Array.isArray(V.registry) && V.registry.length >= 1,
   'the vectors file is v5 (round 8b): 91 vectors and the 90 PERSON REGISTRY fixture stated once at the top');

/* ================================================================== */
section('releaseTraineeV1 end to end');
/* ================================================================== */
const byId = id => V.vectors.filter(v => v.id === id)[0];
const REASON = 'synthetic: program complete, every skill signed off';

let v = byId('V01');
vectorWorld(v);
let r = null, msg = threw(() => { r = releaseTraineeV1(v.trainee, REASON); });
ok(!msg && r && r.ok, 'V01: both keys on file -> the Paramedic is released (' + (msg || r.message).slice(0, 90) + ')');
ok(/Cleared/.test(rowsOf(PORTAL.TAB.MASTER)[0][7]), 'V01: the master now says Cleared');

v = byId('V02');
vectorWorld(v);
const before = JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g);
msg = threw(() => releaseTraineeV1(v.trainee, REASON));
ok(/two authorisations/.test(msg) && /Nothing was written/.test(msg), 'V02: the release is refused');
ok(/Medical Director/.test(msg) && /Reviewed : No Action/.test(msg),
   'V02: the refusal names the missing key and why (' + msg.replace(/\n/g, ' ').slice(0, 160) + ')');
ok(/Paramedic/.test(msg) && !/Advanced EMT|AEMT|Paramedic\/AEMT/.test(msg), 'V02: the message says Paramedic, never AEMT');
ok(JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g) === before, 'V02: the master is unchanged');
ok(rowsOf(PORTAL.TAB.AUDIT).every(a => a[1] !== 'TRAINEE CLEARED'), 'V02: no clearance is audited');

v = byId('V10');
vectorWorld(v);
const c10 = clearanceAssessmentV1_(traineeOf(v));
ok(c10.canClear === true && c10.dualAuth.required === false, 'V10: an Advanced EMT in Phase 4 can clear and needs no second key');
r = null; msg = threw(() => { r = releaseTraineeV1(v.trainee, REASON); });
ok(!msg && r && r.ok, 'V10: the Advanced EMT is released on the Division key alone, with no Medical Director filing (' +
   (msg || r.message).slice(0, 80) + ')');
ok(/Cleared/.test(rowsOf(PORTAL.TAB.MASTER)[0][7]), 'V10: the master now says Cleared');

/* ================================================================== */
section('12 DECISION QUEUE cannot be read: the wider window is named (review2 finding 6)');
/* ================================================================== */
// Keys filed for an earlier Phase 4 review, a new review open since. In the
// tracker's layout the release is refused; with no queue tab, or a queue tab
// not in the tracker's layout, the portal falls back to the PHASE START DATE
// window and must say so.
const WIDE = JSON.parse(JSON.stringify(byId('V08')));
WIDE.id = 'W1';
WIDE.filings = [
  { ts: '2026-10-20T10:00:00', filedBy: 'Staging Division Chief', role: 'Division Chief of Training', trainee: 'Syn Medic',
    itemType: 'Advancement review', decision: 'Approved', phaseAtDecision: 'Phase 4' },
  { ts: '2026-10-21T10:00:00', filedBy: 'Staging Medical Director', role: 'Medical Director', trainee: 'Syn Medic',
    itemType: 'Advancement review', decision: 'Released', phaseAtDecision: 'Phase 4' }];
vectorWorld(WIDE);
let d = dualAuthForV1_(traineeOf(WIDE));
ok(d.complete === false, 'baseline: with the queue readable, keys filed before the open review do not count');

vectorWorld(WIDE);
delete BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE];
reset();
d = dualAuthForV1_(traineeOf(WIDE));
ok(d.division && d.medical && d.complete, 'with no 12 DECISION QUEUE the PHASE START DATE window is used');
ok(/12 DECISION QUEUE/.test(d.why) && /Phase 4 start|PHASE START DATE/i.test(d.why) && /wider/.test(d.why),
   'and dualAuth.why names the wider window even though both keys are on file (' + d.why.slice(0, 140) + ')');
let cl = clearanceAssessmentV1_(traineeOf(WIDE));
ok(cl.warnings.some(w => /12 DECISION QUEUE/.test(w) && /wider/.test(w)),
   'the same note is a release caution, so the screen shows it before anyone clears');

vectorWorld(WIDE);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g[HR - 1] =
  ['Raised', 'Who', 'Item', 'OWNER', 'Due', 'DECISION', 'DECIDED BY', 'Decided on', 'STATUS'];
reset();
d = dualAuthForV1_(traineeOf(WIDE));
ok(d.complete && /12 DECISION QUEUE/.test(d.why) && /wider/.test(d.why),
   'a queue tab not in the tracker\'s layout is treated the same way, and said');

vectorWorld(byId('V01'));
d = dualAuthForV1_(traineeOf(byId('V01')));
ok(d.complete && !/wider/.test(d.why), 'with the queue readable and no open review, nothing about a wider window is said');

/* ================================================================== */
section('R2 dates: text is the local calendar day; a time of day still starts at local midnight (review3 4, 5a)');
/* ================================================================== */
const t0 = asDateV1_('2026-10-01');
ok(t0 instanceof Date && t0.getFullYear() === 2026 && t0.getMonth() === 9 && t0.getDate() === 1 &&
   t0.getHours() === 0 && t0.getMinutes() === 0, 'asDateV1_ reads date-only text as local midnight of that day, not UTC');
ok(asDateV1_(' 2026-10-01 ').getTime() === t0.getTime(), 'surrounding spaces do not change the day');
ok(asDateV1_('2026-10-01T15:00:00').getHours() === 15, 'text with a time of day keeps its time');
ok(asDateV1_('') === null && asDateV1_('not a date') === null, 'blank and unreadable text are still null');

// A 16 TIMESTAMP held as date-only text is that local day: a filing dated the
// Phase 4 start day is at the window start (inclusive), so it counts.
const textStamp = JSON.parse(JSON.stringify(byId('V01')));
vectorWorld(textStamp);
BOOKS['PROD-BOOK'].sheets['16 DECISIONS RAW'].g[HR][0] = '2026-10-01';
reset();
d = dualAuthForV1_(traineeOf(textStamp));
ok(d.division === true && d.complete === true,
   'a 16 TIMESTAMP typed as "2026-10-01" is the Phase 4 start day, inside the window (' + d.why.slice(0, 80) + ')');

// PHASE START DATE with a time of day (what a hand-typed or imported cell can
// hold): the window still opens at local midnight of that day. A key filed
// earlier that day counts; one filed the evening before does not.
const timeOfDay = JSON.parse(JSON.stringify(byId('V01')));
timeOfDay.phaseStart = '2026-10-01T15:00:00';
timeOfDay.filings[0].ts = '2026-10-01T09:00:00';
vectorWorld(timeOfDay);
d = dualAuthForV1_(traineeOf(timeOfDay));
ok(d.division === true && d.complete === true, 'phase start at 15:00: a Division key filed at 09:00 that day counts');
r = null; msg = threw(() => { r = releaseTraineeV1(timeOfDay.trainee, REASON); });
ok(!msg && r && r.ok, 'and the Paramedic is released end to end (' + (msg || r.message).slice(0, 60) + ')');
const eveBefore = JSON.parse(JSON.stringify(timeOfDay));
eveBefore.filings[0].ts = '2026-09-30T23:00:00';
vectorWorld(eveBefore);
d = dualAuthForV1_(traineeOf(eveBefore));
ok(d.division === false && d.complete === false && /Phase 4 began on Thu Oct 01 2026/.test(d.why),
   'a Division key filed at 23:00 the evening before does not count, and the window is named');
const textStart = JSON.parse(JSON.stringify(eveBefore));
textStart.phaseStart = '2026-10-01';
textStart.phaseStartAsText = true;
vectorWorld(textStart);
msg = threw(() => releaseTraineeV1(textStart.trainee, REASON));
ok(/two authorisations/.test(msg) && /Division Chief of Training key/.test(msg) && /Nothing was written/.test(msg),
   'a text PHASE START DATE no longer releases on a key from the evening before (review3 4: it used to)');
ok(rowsOf(PORTAL.TAB.AUDIT).every(a => a[1] !== 'TRAINEE CLEARED'), 'and nothing is audited as cleared');

/* ================================================================== */
section('Edges the vectors do not pin (fail closed)');
/* ================================================================== */
const V01 = byId('V01');
const blankFiler = JSON.parse(JSON.stringify(V01));
blankFiler.filings[1].filedBy = '';
vectorWorld(blankFiler);
d = dualAuthForV1_(traineeOf(blankFiler));
ok(d.division === true && d.medical === false && /FILED BY/.test(d.why),
   'a Medical Director filing with no FILED BY cannot be shown to be a second person: not a key, and said');

const unreadRaised = JSON.parse(JSON.stringify(byId('V09')));
unreadRaised.queue[0].raised = '';
vectorWorld(unreadRaised);
d = dualAuthForV1_(traineeOf(unreadRaised));
ok(d.complete === false && /Raised/.test(d.why), 'an open review whose Raised time cannot be read: nothing counts, and said');

const oddLevel = JSON.parse(JSON.stringify(byId('V10')));
oddLevel.level = 'EMT-P (bridge)';
vectorWorld(oddLevel);
ok(dualReleaseRequiredV1_(traineeOf(oddLevel)) === true, 'a LEVEL that is not EMT, Advanced EMT or Paramedic needs two keys');
msg = threw(() => releaseTraineeV1(oddLevel.trainee, REASON));
ok(/two authorisations/.test(msg) && /EMT-P \(bridge\)/.test(msg), 'and the refusal shows the level it could not read');

const shortPhase = JSON.parse(JSON.stringify(V01));
shortPhase.phase = '4';
shortPhase.filings = [shortPhase.filings[0]];
vectorWorld(shortPhase);
ok(clearanceAssessmentV1_(traineeOf(shortPhase)).phase4 === true && dualReleaseRequiredV1_(traineeOf(shortPhase)) === true,
   'CURRENT PHASE "4" reads as Phase 4 under R1 (V21), for the release screen and the two keys alike');

/* ================================================================== */
section('R1 phase reading: the rule\'s regex on the normalised CURRENT PHASE (review3 1; v3 regex below)');
/* ================================================================== */
// The two-key requirement reads the phase exactly as the rule (and the
// tracker) does, not as phaseIndexV1_ does (any first number 4). The release
// screen's own Phase 4 gate keeps phaseIndexV1_.
[['Phase 4', true], ['phase4', true], ['  PHASE   4 ', true], ['4', true], ['Phase 4 (extended)', true], ['Phase 4.', true],
 ['Phase 14', false], ['14', false], ['Phase 40', false], ['Phase 3', false], ['', false],
 ['Phase-4', false], ['Step 4', false], ['Phase 4b', false], ['Phase: 4', false]].forEach(([ph, want]) => {
  ok(dualReleasePhaseV1_(ph) === want, 'CURRENT PHASE ' + JSON.stringify(ph) + (want ? ' reads' : ' does not read') + ' as Phase 4 for the two keys');
});
const offRule = JSON.parse(JSON.stringify(V01));
offRule.phase = 'Phase-4';
offRule.filings = [offRule.filings[0]];
vectorWorld(offRule);
const offClear = clearanceAssessmentV1_(traineeOf(offRule));
ok(dualReleaseRequiredV1_(traineeOf(offRule)) === false && offClear.dualAuth.required === false,
   'a Paramedic whose CURRENT PHASE reads "Phase-4" needs one key under R1 as written');
ok(offClear.phase4 === true,
   'while the release screen\'s own Phase 4 gate still reads "Phase-4" as Phase 4 (unchanged; listed as a policy question)');

/* ================================================================== */
section('R1 v3: one-key levels and the phase reading /^(p|phase)?\\s*0*4\\b/');
/* ================================================================== */
[['Phase 4', true], ['4', true], ['phase4', true], ['P4', true], ['p 4', true], ['Phase 04', true], ['004', true],
 ['Phase 4 (extended)', true], ['Phase\u00a04', true], ['\u200bPhase 4', true], ['Phase\u200b 4', true],
 ['\ufeffPhase 4', true], ['Phase 14', false], ['Phase 3', false], ['4th', false], ['Phase 40', false],
 ['Phase #4', false], ['Ph. 4', false], ['Pre 4', false]].forEach(([ph, want]) => {
  ok(dualReleasePhaseV1_(ph) === want, 'R1: CURRENT PHASE ' + JSON.stringify(ph) + (want ? ' reads' : ' does not read') + ' as Phase 4');
});
[['EMT', false], ['Advanced EMT', false], ['AEMT', false], [' aemt ', false], [' emt ', false], ['Paramedic', true],
 ['', true], ['EMT-P', true], ['Paramedic\u00c2\u00a0', true], ['\ufeffAEMT', false], ['Advanced\u00a0EMT', false]]
  .forEach(([lv, want]) => {
    ok(dualReleaseLevelV1_(lv) === want, 'R1: LEVEL ' + JSON.stringify(lv) + (want ? ' needs two keys' : ' is a one-key level'));
  });

/* ================================================================== */
section('Normalise: U+00C2, zero-width characters and U+00A0 (the release path\'s normaliser)');
/* ================================================================== */
ok(releaseNormV1_('Paramedic\u00c2\u00a0') === 'paramedic', 'a stray U+00C2 and a no-break space are dropped');
ok(releaseNormV1_('\u200b Syn\u200c \u200dMEDIC\ufeff ') === 'syn medic', 'zero-width characters are removed, spacing collapsed');
ok(releaseNormV1_('Syn\u00a0\u00a0Medic') === 'syn medic', 'no-break spaces are spaces');
ok(releaseNormV1_(null) === '' && releaseNormV1_(undefined) === '', 'nothing normalises to blank');
// Round 8 (D14): normNameV1_ now matches the tracker's normalizeNameV20_1_, which
// is this same Normalise, so names everywhere in the portal use it too.
ok(normNameV1_('\u200bSyn Medic') === 'syn medic' &&
   normNameV1_('Syn\u00a0\u00c2Medic\ufeff') === releaseNormV1_('Syn\u00a0\u00c2Medic\ufeff'),
   'normNameV1_ (names everywhere else in the portal) uses the same Normalise as the release path (D14)');
const zwFiler = JSON.parse(JSON.stringify(byId('V01')));
zwFiler.filings[1].filedBy = '\u200b';
vectorWorld(zwFiler);
d = dualAuthForV1_(traineeOf(zwFiler));
ok(d.division === true && d.medical === false && /FILED BY/.test(d.why),
   'a FILED BY holding only a zero-width space is blank: not a key, and said');

/* ================================================================== */
section('R6 readable dates: valid Date, or ISO text naming a real local date and time (review4 3, 4)');
/* ================================================================== */
const r6 = releaseDateV1_('2026-10-01');
ok(r6 instanceof Date && r6.getFullYear() === 2026 && r6.getMonth() === 9 && r6.getDate() === 1 && r6.getHours() === 0,
   'R6: "2026-10-01" is local midnight of that day');
ok(releaseDateV1_('2026-10-01T15:07').getHours() === 15 && releaseDateV1_('2026-10-01T15:07').getMinutes() === 7,
   'R6: "yyyy-mm-ddThh:mm" is read as local time');
ok(releaseDateV1_('2026-10-01T15:07:09').getSeconds() === 9, 'R6: "yyyy-mm-ddThh:mm:ss" is read as local time');
// R6 (vectors V46, V47; review5 1): ISO text with anything before or after
// it is unreadable, exactly as the tracker's readableDateV20_8_ reads it.
// This assertion used to say that surrounding spaces do not matter.
ok(releaseDateV1_(' 2026-10-01 ') === null, 'R6: " 2026-10-01 " (surrounding spaces) is unreadable');
[' 2026-10-01', '2026-10-01 ', '\t2026-10-01', '﻿2026-10-01', '2026-10-01 ', '2026-10-01\n',
 '2026-11-13T10:00 ', '\t2026-11-10T09:00:00', '2026-11-10T09:00 '].forEach(x => {
  ok(releaseDateV1_(x) === null, 'R6: padded text ' + show(x) + ' is unreadable');
});
const realDate = new Date(2026, 9, 1, 8, 30);
ok(releaseDateV1_(realDate) === realDate, 'R6: a valid Date is itself');
['2026-13-01', '2026-10-00', '2026-00-15', '2026-02-30', '2026-10-32', '2026-10-01T24:00', '2026-10-01T12:60',
 '2026-10-01T12:00:60', '2026-10-01 15:00', '2026-10-01T15', '11/10', '10/01/2026', 'Oct 1 2026', '46000',
 '2026-10-01Z', '', '   '].forEach(x => {
  ok(releaseDateV1_(x) === null, 'R6: text ' + JSON.stringify(x) + ' is unreadable');
});
[46000, 0, 1767225600000, true, null, undefined, new Date('nonsense')].forEach(x => {
  ok(releaseDateV1_(x) === null, 'R6: ' + (x instanceof Date ? 'an invalid Date' : typeof x + ' ' + String(x)) + ' is unreadable');
});
// The general reader (display and evidence dates elsewhere in the portal)
// keeps reading what it read before, except that it no longer rolls an
// impossible ISO date over into the next month (review4 3).
ok(asDateV1_('2026-10-00') === null && asDateV1_('2026-13-01') === null && asDateV1_('2026-00-15') === null &&
   asDateV1_('2026-02-30') === null, 'asDateV1_: an impossible ISO date is null, never rolled over');
ok(asDateV1_('10/01/2026') instanceof Date && asDateV1_('10/01/2026').getDate() === 1,
   'asDateV1_: other callers still read "10/01/2026" for display (the release path does not)');

// Review4 3 (Y25): PHASE START DATE text '2026-10-00' with both keys filed
// on 2026-09-30 used to open the window early and release.
const rollOver = JSON.parse(JSON.stringify(byId('V01')));
rollOver.phaseStart = '2026-10-00';
rollOver.phaseStartAsText = true;
rollOver.filings[0].ts = '2026-09-30T10:00:00';
rollOver.filings[1].ts = '2026-09-30T11:00:00';
vectorWorld(rollOver);
d = dualAuthForV1_(traineeOf(rollOver));
ok(d.complete === false && d.division === false && d.medical === false,
   'R6: PHASE START DATE text "2026-10-00" is unreadable, so no key counts (it used to read as 2026-09-30)');
ok(/PHASE START DATE/.test(d.why) && /2026-10-00/.test(d.why) && /cannot read|can read/.test(d.why) && !/is blank/.test(d.why),
   'and the reason says the start date cannot be read, not that it is blank (' + d.why.slice(0, 150) + ')');
let beforeRoll = JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g);
msg = threw(() => releaseTraineeV1(rollOver.trainee, REASON));
ok(/two authorisations/.test(msg) && /Nothing was written/.test(msg) &&
   JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g) === beforeRoll,
   'releaseTraineeV1 refuses and writes nothing (review4 3)');

// Review4 4 (Y07): an open review whose Raised is a plain number (a column
// reformatted as Number) used to read as 1970 and count every Phase 4 key.
const numRaised = JSON.parse(JSON.stringify(byId('V45')));
vectorWorld(numRaised);
d = dualAuthForV1_(traineeOf(numRaised));
ok(d.complete === false && /Raised/.test(d.why), 'R6: a numeric Raised is unreadable; nothing counts, and said');
beforeRoll = JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g);
msg = threw(() => releaseTraineeV1(numRaised.trainee, REASON));
ok(/two authorisations/.test(msg) && /Nothing was written/.test(msg) &&
   JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g) === beforeRoll,
   'releaseTraineeV1 refuses and writes nothing (review4 4)');

// A filing whose TIMESTAMP is unreadable text is ignored (R6), so the role's
// older filing is its newest readable one.
const textTs = JSON.parse(JSON.stringify(byId('V01')));
textTs.filings.push({ ts: '2026-11-14T10:00:00', filedBy: 'Staging Medical Director', role: 'Medical Director',
  trainee: 'Syn Medic', itemType: 'Advancement review', decision: 'Reviewed : No Action', phaseAtDecision: 'Phase 4' });
vectorWorld(textTs);
BOOKS['PROD-BOOK'].sheets['16 DECISIONS RAW'].g[HR + 2][0] = '11/14/2026 10:00';
reset();
d = dualAuthForV1_(traineeOf(textTs));
ok(d.medical === true && d.complete === true,
   'R6: a filing with an unreadable TIMESTAMP ("11/14/2026 10:00") is ignored, so the earlier Released stands');

/* ================================================================== */
section('R6 padded ISO text is unreadable, as the tracker reads it (review5 1, parity5 1)');
/* ================================================================== */
// Each of these used to be read after a trim: the portal counted a key the
// tracker does not, and released a Paramedic on what the tracker counts as
// one key. A padded Raised or 16 TIMESTAMP is typed into a cell here as text.
function paddedRefused(w, label) {
  const before = JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g);
  const m = threw(() => releaseTraineeV1(w.trainee, REASON));
  ok(/two authorisations/.test(m) && /Nothing was written/.test(m) &&
     JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g) === before &&
     rowsOf(PORTAL.TAB.AUDIT).every(a => a[1] !== 'TRAINEE CLEARED'),
     label + ': releaseTraineeV1 refuses and writes nothing (' + m.replace(/\n/g, ' ').slice(0, 90) + ')');
}
// A01/A02: the Medical Director's Released TIMESTAMP is padded text; the
// Division key is a Date. The padded filing is ignored: no Medical Director key.
['2026-11-13T10:00 ', '﻿2026-11-13T10:00'].forEach(ts => {
  const w = JSON.parse(JSON.stringify(byId('V01')));
  vectorWorld(w);
  BOOKS['PROD-BOOK'].sheets['16 DECISIONS RAW'].g[HR + 1][0] = ts;
  reset();
  d = dualAuthForV1_(traineeOf(w));
  ok(d.division === true && d.medical === false && d.complete === false && /Medical Director/.test(d.why),
     'R6: a Medical Director TIMESTAMP of ' + show(ts) + ' is ignored; no Medical Director key, and said');
  paddedRefused(w, 'TIMESTAMP ' + show(ts));
});
// A04: the open review's Raised is ISO text ending in a no-break space.
const padRaised = JSON.parse(JSON.stringify(byId('V01')));
padRaised.queue = [{ raised: '2026-11-10T09:00 ', raisedAsText: true, trainee: 'Syn Medic',
  item: 'Advancement review', decision: '', status: '' }];
vectorWorld(padRaised);
d = dualAuthForV1_(traineeOf(padRaised));
ok(d.division === false && d.medical === false && d.complete === false && /Raised/.test(d.why),
   'R6: an open review whose Raised is "2026-11-10T09:00" + U+00A0 counts nothing, and says the Raised time is unreadable');
paddedRefused(padRaised, 'Raised + U+00A0');
// V46 shape end to end: the PHASE START DATE text has spaces around it.
const padStart = byId('V46');
vectorWorld(padStart);
d = dualAuthForV1_(traineeOf(padStart));
ok(d.complete === false && /PHASE START DATE/.test(d.why) && /before or after/.test(d.why) && !/is blank/.test(d.why),
   'R6: a padded PHASE START DATE is unreadable, and the reason says what is around the date (' + d.why.slice(0, 160) + ')');
paddedRefused(padStart, 'PHASE START DATE " 2026-10-01 "');
// A18, the other direction: a padded-text Medical Director 'Reviewed : No
// Action' is ignored like any unreadable TIMESTAMP, so the earlier Released
// (a Date) stands, as the tracker counts it.
const padNoAction = JSON.parse(JSON.stringify(byId('V01')));
padNoAction.filings.push({ ts: '2026-11-14T10:00:00', filedBy: 'Staging Medical Director', role: 'Medical Director',
  trainee: 'Syn Medic', itemType: 'Advancement review', decision: 'Reviewed : No Action', phaseAtDecision: 'Phase 4' });
vectorWorld(padNoAction);
BOOKS['PROD-BOOK'].sheets['16 DECISIONS RAW'].g[HR + 2][0] = ' 2026-11-14T10:00:00 ';
reset();
d = dualAuthForV1_(traineeOf(padNoAction));
ok(d.medical === true && d.complete === true,
   'R6: a padded-text "Reviewed : No Action" TIMESTAMP is ignored, so the earlier Released stands');

/* ================================================================== */
section('R7: the release screen reads Phase 4 but R1 does not -> refused until CURRENT PHASE is corrected (review4 1)');
/* ================================================================== */
// One Division key on file, no Medical Director key. Before rule v3 and R7,
// these Paramedics passed the release screen's Phase 4 gate (phaseIndexV1_)
// while the two-key rule did not read Phase 4, and were released on the
// Division key alone.
function oneKeyParamedic(phase, level) {
  const w = JSON.parse(JSON.stringify(byId('V01')));
  w.phase = phase;
  if (level !== undefined) w.level = level;
  w.filings = [w.filings[0]];
  vectorWorld(w);
  return w;
}
function refusedUnchanged(w) {
  const before = JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g);
  const m = threw(() => releaseTraineeV1(w.trainee, REASON));
  return { msg: m, unchanged: JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g) === before &&
    rowsOf(PORTAL.TAB.AUDIT).every(a => a[1] !== 'TRAINEE CLEARED') };
}
// A zero-width space looks exactly like 'Phase 4' on screen and in the sheet
// (review4 Z01, Z08). Under Normalise it is 'Phase 4': two keys are needed.
['\u200bPhase 4', 'Phase\u200b 4', '\ufeffPhase 4', 'Phase\u00a04', 'Phase 04', 'P4'].forEach(ph => {
  const w = oneKeyParamedic(ph);
  const c = clearanceAssessmentV1_(traineeOf(w));
  ok(c.phase4 === true && c.dualAuth.required === true && c.dualAuth.medical === false,
     'CURRENT PHASE ' + JSON.stringify(ph) + ': the release screen and the two-key rule both read Phase 4');
  const r7 = refusedUnchanged(w);
  ok(/two authorisations/.test(r7.msg) && /Medical Director key/.test(r7.msg) && /Nothing was written/.test(r7.msg) && r7.unchanged,
     'CURRENT PHASE ' + JSON.stringify(ph) + ': a Paramedic with only the Division key is refused and nothing is written');
});
// Spellings the release screen takes as Phase 4 that R1 does not read
// (review4 Z04, Z06, and the earlier policy-question list), and an invisible
// character outside Normalise (U+2060 WORD JOINER).
['Phase-4', 'Phase #4', 'Ph. 4', 'Phase: 4', 'Step 4', 'Phase 4b', '4th', '\u2060Phase 4'].forEach(ph => {
  const w = oneKeyParamedic(ph);
  const t = traineeOf(w);
  const c = clearanceAssessmentV1_(t);
  ok(c.phase4 === true && dualReleaseRequiredV1_(t) === false,
     'CURRENT PHASE ' + JSON.stringify(ph) + ': the release screen reads Phase 4, R1 does not');
  const why = c.warnings.filter(x => /CURRENT PHASE/.test(x))[0] || '';
  ok(/01 TRAINEE MASTER/.test(why) && /correct/i.test(why) && /"Phase 4"/.test(why),
     'CURRENT PHASE ' + JSON.stringify(ph) + ': the release screen shows the reason as a caution (' + why.slice(0, 120) + ')');
  const r7 = refusedUnchanged(w);
  ok(/CURRENT PHASE/.test(r7.msg) && /01 TRAINEE MASTER/.test(r7.msg) && /Nothing was written/.test(r7.msg) && r7.unchanged,
     'CURRENT PHASE ' + JSON.stringify(ph) + ': releaseTraineeV1 refuses and writes nothing (' +
     r7.msg.replace(/\n/g, ' ').slice(0, 110) + ')');
  ok(!!why && r7.msg.indexOf(why) >= 0, 'CURRENT PHASE ' + JSON.stringify(ph) + ': the refusal gives the same reason the screen shows');
});
let w7 = oneKeyParamedic('\u2060Phase 4');
ok(/may not show on screen/.test(clearanceAssessmentV1_(traineeOf(w7)).warnings.join(' ')),
   'an invisible character in CURRENT PHASE is called out, since the cell looks like "Phase 4"');
// R7 is about the phase, not the level: an Advanced EMT whose CURRENT PHASE
// the rule cannot read is refused the same way (conservative, as R7 says).
w7 = oneKeyParamedic('Phase-4', 'Advanced EMT');
let r7a = refusedUnchanged(w7);
ok(/CURRENT PHASE/.test(r7a.msg) && /Nothing was written/.test(r7a.msg) && r7a.unchanged,
   'an Advanced EMT whose CURRENT PHASE reads "Phase-4" is refused too, and nothing is written');
// The reason is accurate per level (review5 PORTAL-SERVER 2). A one-key
// level never needs a Medical Director authorisation, whatever the phase, so
// its caution and refusal say only that the release screen and the release
// rule read the phase differently and CURRENT PHASE must be corrected.
['EMT', 'Advanced EMT', 'AEMT'].forEach(level => {
  ['Phase-4', 'Ph. 4'].forEach(ph => {
    const w = oneKeyParamedic(ph, level);
    const c = clearanceAssessmentV1_(traineeOf(w));
    const why = c.warnings.filter(x => /CURRENT PHASE/.test(x))[0] || '';
    const label = level + ' with CURRENT PHASE ' + show(ph);
    ok(!!why && !/Medical Director/.test(why) && /read the phase differently/.test(why) &&
       /01 TRAINEE MASTER/.test(why) && /correct/i.test(why) && /"Phase 4"/.test(why),
       label + ': the caution says the two readings differ and CURRENT PHASE must read "Phase 4", ' +
       'with no Medical Director authorisation (' + why.slice(0, 140) + ')');
    const r = refusedUnchanged(w);
    ok(/CURRENT PHASE/.test(r.msg) && !/Medical Director/.test(r.msg) && /read the phase differently/.test(r.msg) &&
       /"Phase 4"/.test(r.msg) && /Nothing was written/.test(r.msg) && r.unchanged && r.msg.indexOf(why) >= 0,
       label + ': releaseTraineeV1 refuses with the same reason and writes nothing');
  });
});
// A Paramedic, an unrecognised level and a blank level need two keys in
// Phase 4 (fail closed), so for them the Medical Director key is in doubt.
['Paramedic', 'EMT-P', ''].forEach(level => {
  const w = oneKeyParamedic('Phase-4', level);
  const why = clearanceAssessmentV1_(traineeOf(w)).warnings.filter(x => /CURRENT PHASE/.test(x))[0] || '';
  ok(/cannot tell whether a Medical Director authorisation is needed/.test(why) && /"Phase 4"/.test(why),
     'level ' + show(level) + ' with CURRENT PHASE "Phase-4": the caution says the Medical Director key is in doubt');
});
// Once CURRENT PHASE is corrected, the usual rules apply.
w7 = oneKeyParamedic('Phase 4', 'Advanced EMT');
r7a = null; msg = threw(() => { r7a = releaseTraineeV1(w7.trainee, REASON); });
ok(!msg && r7a && r7a.ok, 'with CURRENT PHASE "Phase 4" the Advanced EMT is released on the Division key alone');
vectorWorld(byId('V01'));
let c7 = clearanceAssessmentV1_(traineeOf(byId('V01')));
ok(!c7.warnings.some(x => /CURRENT PHASE/.test(x)), 'a standard "Phase 4" raises no CURRENT PHASE caution');
// The Division home carries the caution on the release card.
w7 = oneKeyParamedic('Phase-4');
const home7 = divisionPayloadV1_();
const card7 = (home7.releaseReady || []).filter(x => x.name === w7.trainee)[0];
ok(card7 && card7.warnings.some(x => /CURRENT PHASE/.test(x) && /01 TRAINEE MASTER/.test(x)),
   'the Division home\'s release card carries the same caution');
// A phase that neither reads as Phase 4 is simply not ready (unchanged).
w7 = oneKeyParamedic('Phase 14');
c7 = clearanceAssessmentV1_(traineeOf(w7));
ok(c7.phase4 === false && !c7.warnings.some(x => /CURRENT PHASE/.test(x)) && /Phase 4 comes first/.test(c7.gaps.join(' ')),
   '"Phase 14" is not Phase 4 for either check; the release screen says Phase 4 comes first');

/* ================================================================== */
section('Rule K1: which 01 TRAINEE MASTER row is the trainee (Phase 3 D5)');
/* ================================================================== */
const DUP = 'more than one trainee row matches this name';
const MDP = 'Medical Director filing could not be matched to the Medical Director on record';
const masterGrid = () => JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g);
vectorWorld(byId('V50'));
let f50 = findTraineeOnMasterV1_('Syn Medic');
ok(f50 && f50.row === HR + 2 && f50.level === 'Paramedic' && !f50.closed,
   'V50: findTraineeOnMasterV1_ is the one active row, not the cleared EMT row above it (got row ' + (f50 && f50.row) + ')');
let c50 = clearanceAssessmentV1_(f50);
ok(c50.dualAuth.required && c50.dualAuth.division && !c50.dualAuth.medical && c50.dualAuth.why.indexOf(DUP) >= 0,
   'V50: the release screen\'s two keys are read from the active row, and the reason says ' + JSON.stringify(DUP));
ok(c50.warnings.some(w => w.indexOf(DUP) >= 0 && /01 TRAINEE MASTER/.test(w) && /rows 5, 6/.test(w)),
   'V50: the release cautions name the rows (' + (c50.warnings.filter(w => w.indexOf(DUP) >= 0)[0] || '').slice(0, 140) + ')');
let before50 = masterGrid();
msg = threw(() => releaseTraineeV1('Syn Medic', REASON));
ok(/two authorisations/.test(msg) && /Medical Director key/.test(msg) && msg.indexOf(DUP) >= 0 && /Nothing was written/.test(msg) &&
   masterGrid() === before50, 'V50: releaseTraineeV1 refuses on the Division key alone and writes nothing (' +
   msg.replace(/\n/g, ' ').slice(0, 120) + ')');
vectorWorld(byId('V51'));
r = null; msg = threw(() => { r = releaseTraineeV1('Syn Medic', REASON); });
const m51 = rowsOf(PORTAL.TAB.MASTER);
ok(!msg && r && r.ok && /Cleared/.test(m51[1][7]) && m51[0][7] === byId('V51').masterRows[0].status,
   'V51: with both keys the active row (row 6) is cleared and the old row is untouched (' + (msg || r.message).slice(0, 60) + ')');
vectorWorld(byId('V53'));
before50 = masterGrid();
msg = threw(() => releaseTraineeV1('Syn Medic', REASON));
ok(/two authorisations/.test(msg) && msg.indexOf(DUP) >= 0 && /Nothing was written/.test(msg) && masterGrid() === before50 &&
   rowsOf(PORTAL.TAB.AUDIT).every(a => a[1] !== 'TRAINEE CLEARED'),
   'V53: two active rows: releaseTraineeV1 refuses, says why, and writes nothing');
vectorWorld(byId('V56'));
msg = threw(() => releaseTraineeV1('Syn Medic', REASON));
ok(/two authorisations/.test(msg) && /LEVEL/.test(msg) && !/not one the portal recognises/.test(msg),
   'V56: the refusal says the LEVEL differs between the rows, not that "EMT" is unrecognised (' + msg.slice(0, 120) + ')');

/* ================================================================== */
section('Rule K2: the Medical Director key is the Medical Director on record (Phase 3 D6)');
/* ================================================================== */
vectorWorld(byId('V61'));
const reg61 = JSON.stringify(BOOKS['PROD-BOOK'].sheets['90 PERSON REGISTRY'].g);
let c61 = clearanceAssessmentV1_(traineeOf(byId('V61')));
ok(c61.dualAuth.division && !c61.dualAuth.medical && c61.dualAuth.why.indexOf(MDP) >= 0 && /Syn Deputy/.test(c61.dualAuth.why) &&
   /90 PERSON REGISTRY/.test(c61.dualAuth.why), 'V61: not a key, and the reason says who filed and why: ' + c61.dualAuth.why.slice(0, 200));
ok(c61.warnings.some(w => w.indexOf(MDP) >= 0), 'V61: the release cautions say it too');
msg = threw(() => releaseTraineeV1('Syn Medic', REASON));
ok(/two authorisations/.test(msg) && msg.indexOf(MDP) >= 0 && /Nothing was written/.test(msg), 'V61: releaseTraineeV1 refuses and says why');
ok(JSON.stringify(BOOKS['PROD-BOOK'].sheets['90 PERSON REGISTRY'].g) === reg61, 'V61: 90 PERSON REGISTRY is only read');
vectorWorld(byId('V76'));
d = dualAuthForV1_(traineeOf(byId('V76')));
ok(!d.medical && d.why.indexOf(MDP) >= 0 && /no 90 PERSON REGISTRY/.test(d.why), 'V76: no registry tab: not a key, and said');
vectorWorld(byId('V73'));
d = dualAuthForV1_(traineeOf(byId('V73')));
ok(!d.medical && d.why.indexOf(MDP) >= 0 && /no active Medical Director on 90 PERSON REGISTRY/.test(d.why), 'V73: no registry Medical Director: said');
vectorWorld(byId('V27'));
d = dualAuthForV1_(traineeOf(byId('V27')));
ok(d.why.indexOf(MDP) < 0 && /FILED BY/.test(d.why), 'V27: a blank FILED BY keeps its own reason (no registry match is attempted)');

/* ================================================================== */
section('The Medical Director\'s decisions screen shows the K1 / K2 reasons, and FILED BY is prefilled');
/* ================================================================== */
function mdWorld(v) {
  const w = JSON.parse(JSON.stringify(v));
  w.queue = [{ raised: '2026-11-11T09:00:00', trainee: 'Syn Medic', item: 'Advancement review', decision: '', status: '' }];
  vectorWorld(w);
  BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g[HR][6] = 'AWAITING MEDICAL DIRECTOR';
  as('md@example.invalid');
  return w;
}
const evText = x => (x.evidence || []).map(e => e.label + ': ' + e.summary).join(' | ');
// Round 8b (F2): FILED BY is prefilled only for the viewer whose email is the registry Medical Director's EMAIL.
// (the registry Medical Director's EMAIL is read from the vectors fixture: only reserved domains are written here)
const MD_ON_RECORD_EMAIL = V.registry.filter(p => p.role === 'Medical Director' && p.active === 'Y')[0].email;
const MDV = { email: MD_ON_RECORD_EMAIL, role: 'MEDICAL' };
mdWorld(byId('V61'));
let md = medicalDecisionsV1_();
ok(md.decisions.length === 1 && evText(md.decisions[0]).indexOf(MDP) >= 0,
   'V61: the item shows why the filing on file is not a key (' + (md.decisions[0] ? evText(md.decisions[0]).slice(-160) : 'no item') + ')');
mdWorld(byId('V50'));
md = medicalDecisionsV1_();
ok(md.decisions.length === 1 && evText(md.decisions[0]).indexOf(DUP) >= 0,
   'V50: the Paramedic\'s review is routed to the Medical Director (the cleared EMT row above no longer hides it) and says ' +
   JSON.stringify(DUP));
mdWorld(byId('V51'));
md = medicalDecisionsV1_();
ok(md.decisions.length === 1 && !/not complete|cannot count/i.test(evText(md.decisions[0])),
   'V51: with both keys on file nothing claims the release is incomplete');

mdWorld(byId('V61'));
PROPS['PORTAL_FORM_LINKS'] = 'ON';
PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null },
  filedBy: { id: 'entry.222', type: 'TEXT', choices: null } });
md = medicalDecisionsV1_(MDV);
let url = md.decisions[0] ? md.decisions[0].decisionFormUrl : '';
ok(/entry\.111=Syn%20Medic/.test(url) && /entry\.222=Staging%20Medical%20Director/.test(url),
   'the Decision Record link prefills TRAINEE and FILED BY (the registry\'s Medical Director): ' + url);
const twoMd = JSON.parse(JSON.stringify(byId('V61')));
twoMd.registry = byId('V78').registry;
mdWorld(twoMd);
PROPS['PORTAL_FORM_LINKS'] = 'ON';
PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null },
  filedBy: { id: 'entry.222', type: 'TEXT', choices: null } });
url = medicalDecisionsV1_(MDV).decisions[0].decisionFormUrl;
ok(/entry\.111=/.test(url) && !/entry\.222=/.test(url), 'two active Medical Director rows: FILED BY is not prefilled (nobody is guessed)');
// A field cache written before FILED BY was prefilled: the field is looked for once, the cached ids are kept.
mdWorld(byId('V61'));
PROPS['PORTAL_FORM_LINKS'] = 'ON';
PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null } });
let opened = 0;
const realFormApp = global.FormApp;
global.FormApp = { ItemType: { LIST: 'LIST' }, openById: () => { opened++; return {
  getItems: () => [{ getTitle: () => 'Trainee', getType: () => 'TEXT', asTextItem: () => ({ createResponse: v => ({ id: 'entry.111', v }) }) },
                   { getTitle: () => 'Filed by', getType: () => 'TEXT', asTextItem: () => ({ createResponse: v => ({ id: 'entry.222', v }) }) }],
  createResponse: () => ({ withItemResponse: x => ({ toPrefilledUrl: () => 'https://docs.google.com/forms/d/e/DECISION/viewform?usp=pp_url&' + x.id + '=' + x.v }) }) }; } };
url = medicalDecisionsV1_(MDV).decisions[0].decisionFormUrl;
ok(/entry\.111=Syn%20Medic/.test(url) && /entry\.222=Staging%20Medical%20Director/.test(url) && opened === 1,
   'an older field cache: FILED BY is found on the form once and prefilled (' + url + ')');
url = medicalDecisionsV1_(MDV).decisions[0].decisionFormUrl;
ok(opened === 1 && /entry\.222=/.test(url), 'and cached: the form is not read again');
global.FormApp = realFormApp;
mdWorld(byId('V61'));
PROPS['PORTAL_FORM_LINKS'] = 'ON';
PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null } });
url = medicalDecisionsV1_(MDV).decisions[0].decisionFormUrl;
ok(/entry\.111=Syn%20Medic/.test(url) && !/entry\.222/.test(url) &&
   JSON.parse(PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD']).trainee.id === 'entry.111',
   'a form that cannot be read: the cached TRAINEE id is kept and the link still opens');

/* ================================================================== */
section('Round 8b F4: K1 "active" is the portal\'s one active-trainee definition (traineeRowsV1_ `closed`)');
/* ================================================================== */
const K1_STATUSES = ['Active', '', 'Inactive', 'Formal remediation', 'Closed', 'CLOSED', ' closed ', 'Closed\u00A0',
  'Clo\u200Bsed', 'Re\u200Bleased', 'Arc\uFEFFhived', 'Clos\u00C2ed', 'Released', 'Cleared to Independent Practice',
  'Withdrawn', 'Archived'];
const twoRows = st => ({ id: 'F4', title: 'F4', trainee: 'Syn Medic', level: 'Paramedic', phase: 'Phase 4', phaseStart: '2026-10-01',
  masterRows: [{ name: 'Syn Medic', level: 'EMT', phase: 'Phase 4', phaseStart: '2025-03-01', status: 'Cleared to Independent Practice' },
               { name: 'Syn Medic', level: 'Paramedic', phase: 'Phase 4', phaseStart: '2026-10-01', status: st }],
  queue: [], filings: [] });
K1_STATUSES.forEach(st => {
  vectorWorld(twoRows(st));
  const row6 = traineeRowsV1_().filter(t => t.row === HR + 2)[0];
  const k = dualReleaseTraineeV1_({ name: 'Syn Medic' });
  const k1Active = !k.unresolved && k.rec && k.rec.row === HR + 2;
  ok(row6 && k1Active === !row6.closed, 'F4: PROGRAM STATUS ' + show(st) + ' is ' + (row6 && !row6.closed ? 'active' : 'not active') +
     ' for K1 and for traineeRowsV1_ alike' + (row6 && k1Active === !row6.closed ? '' : '   [K1 ' + k1Active + ']'));
});
vectorWorld(byId('V86'));
ok(dualReleaseTraineeV1_({ name: 'Syn Medic' }).unresolved === true && traineeRowsV1_().every(t => !t.closed),
   'F4 / V86: "Inactive" is active (no listed word in it), so two active rows leave the name unresolved');

/* ================================================================== */
section('Round 8b F1: a release clears exactly the row its two keys were read from');
/* ================================================================== */
// The reviewer's case WR1 and the four shapes behind the 49 end-to-end releases that cleared another row:
// in every one the row written had PROGRAM STATUS 'Clo\u200Bsed', active to the release path and inactive
// to the key check. Under one active-trainee definition both rows are active, so nothing can count.
const mm = (name, level, phase, status, phaseStart) => ({ name, level, phase, status, phaseStart: phaseStart || '2026-10-01' });
const divF = (o) => Object.assign({ ts: '2026-11-12T10:00:00', filedBy: 'Staging Division Chief', role: 'Division Chief of Training',
  trainee: 'Syn Medic', itemType: 'Advancement review', decision: 'Approved', phaseAtDecision: 'Phase 4' }, o || {});
const mdF = (o) => Object.assign({ ts: '2026-11-13T10:00:00', filedBy: 'Staging Medical Director', role: 'Medical Director',
  trainee: 'Syn Medic', itemType: 'Advancement review', decision: 'Released', phaseAtDecision: 'Phase 4' }, o || {});
const WRONG_ROW_CASES = [
  { id: 'WR1', masterRows: [mm('Syn Medic', 'Paramedic', 'Phase 4', 'Clo\u200Bsed'), mm('Syn\u00C2 Medic', 'EMT', 'Phase 3', 'Active')],
    filings: [] },
  { id: 'S1281 shape', masterRows: [mm('Syn Medic\u200B', 'EMT', 'Phase 3', 'Active', ''), mm('Syn\u00A0Medic', 'EMT', 'Phase 4', 'Clo\u200Bsed')],
    filings: [mdF()] },
  { id: 'S15 shape', masterRows: [mm('Syn\u00A0Medic', 'Paramedic', 'Phase 4', 'Clo\u200Bsed', ''), mm('Syn Medic\u200B', 'Paramedic', 'Phase 4', '')],
    filings: [divF(), mdF()] },
  { id: 'S149 shape', masterRows: [mm('Syn Medic', 'Paramedic', 'Phase 4', 'Clo\u200Bsed', ''), mm('Syn\u00C2 Medic', 'Paramedic', 'Phase 4', 'Formal Remediation')],
    filings: [divF(), mdF()] },
  { id: 'S177 shape', masterRows: [mm('Syn Medic', 'EMT', 'Phase 4', 'Clo\u200Bsed', ''), mm('Syn Medic\u200B', 'Paramedic', 'Phase 4', 'Active')],
    filings: [divF(), mdF()] },
  { id: 'V84', masterRows: byId('V84').masterRows, filings: byId('V84').filings }
];
WRONG_ROW_CASES.forEach(c => {
  const w = { id: c.id, title: c.id, trainee: 'Syn Medic', level: 'Paramedic', phase: 'Phase 4', phaseStart: '2026-10-01',
    masterRows: c.masterRows, queue: [], filings: c.filings };
  vectorWorld(w);
  const names = traineesV1_().filter(t => releaseNormV1_(t.name) === 'syn medic').map(t => t.name);
  names.forEach(n => {
    vectorWorld(w);
    const found = findTraineeOnMasterV1_(n);
    const d = dualAuthForV1_(found);
    const g0 = masterGrid();
    let rr = null; const m = threw(() => { rr = releaseTraineeV1(n, REASON); });
    const wrote = BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g.map((row, i) => JSON.stringify(row) !== JSON.stringify(JSON.parse(g0)[i]) ? i + 1 : 0).filter(Boolean);
    ok(found && (d.unresolved ? d.keyRow === 0 : d.keyRow === found.row) &&
       (rr && rr.ok ? wrote.length === 1 && wrote[0] === d.keyRow : (masterGrid() === g0 && m.length > 0)),
       'F1 / ' + c.id + ' via ' + show(n) + ': ' + (rr && rr.ok ? 'released row ' + wrote.join(',') + ', the row the keys were read from'
         : 'refused, nothing written') + (d.unresolved ? ' (both rows are active: ' + DUP + ')' : ''));
    if (c.id !== 'S1281 shape') {
      ok(!(rr && rr.ok) && m.indexOf(DUP) >= 0 && rowsOf(PORTAL.TAB.AUDIT).every(a => a[1] !== 'TRAINEE CLEARED'),
         'F1 / ' + c.id + ' via ' + show(n) + ': the release is refused and says ' + JSON.stringify(DUP));
    }
  });
});
// The hard guard: whatever row the release is handed, it writes only the row the keys were read from.
vectorWorld(byId('V51'));
const realFind = findTraineeOnMasterV1_;
const active51 = realFind('Syn Medic');
findTraineeOnMasterV1_ = function () { return Object.assign({}, active51, { row: HR + 1 }); };   // hand it the other row
let before51 = masterGrid();
msg = threw(() => releaseTraineeV1('Syn Medic', REASON));
findTraineeOnMasterV1_ = realFind;
ok(/A release clears only the row its keys were read from/.test(msg) && /row 6/.test(msg) && /would clear row 5/.test(msg) &&
   /Nothing was written/.test(msg) && masterGrid() === before51 && rowsOf(PORTAL.TAB.AUDIT).every(a => a[1] !== 'TRAINEE CLEARED'),
   'F1 hard guard: handed row 5 while both keys were read from row 6, the release refuses and writes nothing (' +
   msg.replace(/\n/g, ' ').slice(0, 120) + ')');
vectorWorld(byId('V51'));
r = null; msg = threw(() => { r = releaseTraineeV1('Syn Medic', REASON); });
ok(!msg && r && r.ok && /Cleared/.test(rowsOf(PORTAL.TAB.MASTER)[1][7]), 'F1 hard guard: the same release, handed the right row, goes through');
// The caution text is true.
vectorWorld(byId('V50'));
c50 = clearanceAssessmentV1_(findTraineeOnMasterV1_('Syn Medic'));
ok(c50.warnings.some(w => /Row 6, the one active row, is the trainee: the two keys are read from it, and the release clears that row and no other/.test(w)),
   'F1 caution (V50): row 6 is the trainee, its keys are read from it, and the release clears it and no other');
// a record the screen holds for row 5 (read before PROGRAM STATUS there was changed, say)
const row5of50 = traineeRowsV1_().filter(t => t.row === HR + 1)[0];
c50 = clearanceAssessmentV1_(Object.assign({}, row5of50, { phase: 'Phase 4', status: 'Active', closed: false }));
ok(c50.warnings.some(w => /Row 6 is the one active row, but this screen is showing row 5, so the release is refused/.test(w)),
   'F1 caution: a screen holding the other row says the release is refused');
vectorWorld(byId('V53'));
const c53 = clearanceAssessmentV1_(traineeRowsV1_()[0]);
ok(c53.warnings.some(w => w.indexOf(DUP) >= 0 && /the release is refused until only the current trainee's row is active/.test(w)),
   'F1 caution (V53): two active rows: the release is refused until only one is active');

/* ================================================================== */
section('Round 8b F2: FILED BY is prefilled only for the Medical Director on record');
/* ================================================================== */
function prefillWorld(extraMedical) {
  mdWorld(byId('V61'));
  PROPS['PORTAL_FORM_LINKS'] = 'ON';
  PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
  PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null },
    filedBy: { id: 'entry.222', type: 'TEXT', choices: null } });
  if (extraMedical) PROPS['PORTAL_MEDICAL_EMAILS'] = 'md@example.invalid,' + extraMedical;
  reset();
}
const urlFor = viewer => (medicalDecisionsV1_(viewer).decisions[0] || {}).decisionFormUrl || '';
prefillWorld();
ok(!/entry\.222=/.test(urlFor({ email: 'md@example.invalid' })) && /entry\.111=Syn%20Medic/.test(urlFor({ email: 'md@example.invalid' })),
   'F2: a deputy in PORTAL_MEDICAL_EMAILS (not the registry EMAIL) gets the link with TRAINEE and no FILED BY');
ok(!/entry\.222=/.test(urlFor()) && !/entry\.222=/.test(urlFor({ email: '' })), 'F2: no viewer, or a blank email: no FILED BY');
ok(/entry\.222=Staging%20Medical%20Director/.test(urlFor({ email: ' ' + MD_ON_RECORD_EMAIL.toUpperCase() + ' ' })),
   'F2: the registry Medical Director (email in any case, with spaces) gets FILED BY prefilled');
prefillWorld(MD_ON_RECORD_EMAIL);
let pv = resolveViewerV1_(MD_ON_RECORD_EMAIL);
let pay = payloadForV1_(pv);
ok(pv.role === PORTAL.ROLE.MEDICAL && /entry\.222=Staging%20Medical%20Director/.test(((pay.decisions || [])[0] || {}).decisionFormUrl || ''),
   'F2 through payloadForV1_: the Medical Director on record signed in sees FILED BY prefilled');
pv = resolveViewerV1_('md@example.invalid');
pay = payloadForV1_(pv);
ok(pv.role === PORTAL.ROLE.MEDICAL && (pay.decisions || []).length === 1 && !/entry\.222=/.test(pay.decisions[0].decisionFormUrl || ''),
   'F2 through payloadForV1_: the deputy signed in sees the item and a link without FILED BY');
// one registry Medical Director row with no EMAIL: nobody can be shown to hold that role, so no prefill
const noEmail = JSON.parse(JSON.stringify(byId('V61')));
noEmail.registry = V.registry.map(p => p.role === 'Medical Director' && p.active === 'Y' ? Object.assign({}, p, { email: '' }) : p);
mdWorld(noEmail);
PROPS['PORTAL_FORM_LINKS'] = 'ON';
PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null },
  filedBy: { id: 'entry.222', type: 'TEXT', choices: null } });
ok(!/entry\.222=/.test(urlFor(MDV)), 'F2: the registry Medical Director row has no EMAIL: FILED BY is not prefilled for anybody');

/* ================================================================== */
section('Round 8b F5: warmFormCache looks again for a field cached as not found');
/* ================================================================== */
mdWorld(byId('V61'));
PROPS['PORTAL_FORM_LINKS'] = 'ON';
PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null }, filedBy: null });
let opened5 = 0;
const realFormApp5 = global.FormApp;
global.FormApp = { ItemType: { LIST: 'LIST' }, openById: () => { opened5++; return {
  getPublishedUrl: () => 'https://docs.google.com/forms/d/e/SYN/viewform',
  getItems: () => [{ getTitle: () => 'Trainee', getType: () => 'TEXT', asTextItem: () => ({ createResponse: v => ({ id: 'entry.111', v }) }) },
                   { getTitle: () => 'Filed by', getType: () => 'TEXT', asTextItem: () => ({ createResponse: v => ({ id: 'entry.222', v }) }) }],
  createResponse: () => ({ withItemResponse: x => ({ toPrefilledUrl: () => 'https://docs.google.com/forms/d/e/DECISION/viewform?usp=pp_url&' + x.id + '=' + x.v }) }) }; } };
const decEntry = formByKeyV1_('DECISION_RECORD');
let ff = formFieldsV1_(decEntry);
ok(opened5 === 0 && ff.filedBy === null && !/entry\.222=/.test(urlFor(MDV)),
   'F5: a page load does not open the form again for a field cached as not found (FILED BY stays unprefilled)');
ACTIVE = 'owner@example.invalid'; EFFECTIVE = 'owner@example.invalid';
const warm = threw(() => warmFormCache());
ff = JSON.parse(PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD']);
ok(!warm && ff.filedBy && ff.filedBy.id === 'entry.222' && ff.trainee.id === 'entry.111',
   'F5: warmFormCache looks again, finds FILED BY, and keeps the TRAINEE id (' + (warm || JSON.stringify(ff)).slice(0, 120) + ')');
as('md@example.invalid');
const n5 = opened5;
ok(/entry\.222=Staging%20Medical%20Director/.test(urlFor(MDV)) && opened5 === n5,
   'F5: after the warm-up the Medical Director\'s link prefills FILED BY, from the cache');
global.FormApp = realFormApp5;

/* ================================================================== */
section('Round 8b F8: a name or FILED BY that cleans to \'\' matches nothing');
/* ================================================================== */
const BLANKS = ['', '   ', '\u200B', '\u00A0\u200C', '\uFEFF\u200D', '\u00C2'];
const blankWorld = { id: 'F8', title: 'F8', trainee: 'Syn Medic', level: 'Paramedic', phase: 'Phase 4', phaseStart: '2026-10-01',
  masterRows: [mm('\u200B', 'Paramedic', 'Phase 4', 'Active'), mm('Syn Medic', 'EMT', 'Phase 2', 'Active')],
  queue: [{ raised: '2026-11-11T09:00:00', trainee: '', item: 'Advancement review', decision: '', status: '' }],
  filings: [divF({ trainee: '' }), mdF({ trainee: '\u200B' })] };
vectorWorld(blankWorld);
const zw = traineeRowsV1_().filter(t => t.name === '\u200B')[0];
BLANKS.forEach(b => {
  const rec = b === '\u200B' && zw ? zw : { name: b, norm: '', level: 'Paramedic', phase: 'Phase 4', row: 0, phaseStart: local('2026-10-01') };
  const k = dualReleaseTraineeV1_(rec);
  const d = dualAuthForV1_(rec);
  ok(k.blankName && k.unresolved && !k.rec && findTraineeOnMasterV1_(b) === null && dualReleaseRequiredV1_(rec) === true &&
     d.required && !d.division && !d.medical && !d.complete && d.keyRow === 0 && /trainee name is blank/.test(d.why),
     'F8: the name ' + show(b) + ' matches no master row and no filing (blank TRAINEE cells included): two keys, nothing counts');
});
// Integration (round 8b, portal-views H1): the zero-width row is not listed as a trainee at all.
ok(!zw, 'F8: a master row whose name is only a zero-width character is not listed as a trainee');
const zwRec = zw || { name: '\u200B', norm: '', level: 'Paramedic', phase: 'Phase 4', row: 0, phaseStart: local('2026-10-01') };
ok(!/raised/.test(dualReleaseWindowV1_(zwRec, '').text), 'F8: the window for \'\' matches no 12 DECISION QUEUE row (not even a blank-named one)');
const g8 = masterGrid();
BLANKS.forEach(b => {
  const m8 = threw(() => releaseTraineeV1(b, REASON));
  ok(/No trainee named/.test(m8) && masterGrid() === g8, 'F8: releaseTraineeV1(' + show(b) + ') finds nobody and writes nothing');
});
vectorWorld(byId('V90'));
d = dualAuthForV1_(traineeOf(byId('V90')));
ok(!d.division && d.medical && /has no FILED BY \(it reads "Dr\.", a title with no name\)/.test(d.why),
   'F8 / V90: FILED BY "Dr." names nobody: not the Division key, and said');
vectorWorld(byId('V91'));
d = dualAuthForV1_(traineeOf(byId('V91')));
ok(d.division && !d.medical && d.why.indexOf('a title with no name') >= 0 && d.why.indexOf(MDP) < 0 && !d.medicalNotOnRecord,
   'F8 / V91: a Medical Director filing by "Dr. " is not a key even with the registry email');
// registry rows whose name and email clean to '' match no filer, and are never prefilled
const reg8 = JSON.parse(JSON.stringify(byId('V01')));
reg8.registry = [{ name: '\u200B', email: '\u200B', role: 'Medical Director', active: 'Y' }];
reg8.decisionsEmailHeader = 'Email Address';
reg8.filings = [divF({ email: '' }), mdF({ filedBy: 'Syn Somebody', email: '\uFEFF' })];
vectorWorld(reg8);
d = dualAuthForV1_(traineeOf(reg8));
ok(d.division && !d.medical && d.why.indexOf(MDP) >= 0,
   'F8: a registry Medical Director row whose name and email clean to \'\' matches no filer (a blank-once-cleaned email is no email)');
const reg8b = JSON.parse(JSON.stringify(byId('V61')));
reg8b.registry = [{ name: '\u200B', email: MD_ON_RECORD_EMAIL, role: 'Medical Director', active: 'Y' }];
mdWorld(reg8b);
PROPS['PORTAL_FORM_LINKS'] = 'ON';
PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null },
  filedBy: { id: 'entry.222', type: 'TEXT', choices: null } });
ok(!/entry\.222=/.test(urlFor(MDV)), 'F8: a registry Medical Director whose name cleans to \'\' is never prefilled as FILED BY');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;
