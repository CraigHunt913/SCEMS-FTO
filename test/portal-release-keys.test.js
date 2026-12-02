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
  const phaseStartCell = v.phaseStartAsText ? String(v.phaseStart) : local(v.phaseStart);
  tab(B, PORTAL.TAB.MASTER, MASTER_HEADERS,
    [[v.trainee, 'SYN-1', v.level, 'A', 'Syn Fto', local('2026-01-05'), v.phase, 'Active', 'syn@example.invalid',
      phaseStartCell, '', '', '', '']]);
  tab(B, PORTAL.TAB.DECISION_QUEUE, DQ_HEADERS, v.queue.map(q => {
    const raised = local(q.raised);
    return [raised, q.trainee, q.item, 'Division Chief of Training', raised ? new Date(raised.getTime() + 72 * 3600000) : '',
      q.decision, '', '', q.status];
  }));
  tab(B, '16 DECISIONS RAW', DEC_HEADERS, v.filings.map(f =>
    [local(f.ts), f.filedBy, f.role, f.trainee, f.itemType, f.decision, 'synthetic', '', f.phaseAtDecision]));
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
  const t = traineeOf(v);
  if (!t) { ok(false, v.id + ' ' + v.title + ': the trainee is on the master'); return; }
  const req = dualReleaseRequiredV1_(t);
  const got = dualAuthForV1_(t);
  const e = v.expect;
  const bad = [];
  if (req !== e.required) bad.push('dualReleaseRequiredV1_=' + req);
  if (got.required !== e.required) bad.push('required=' + got.required);
  if (e.division !== null && got.division !== e.division) bad.push('division=' + got.division);
  if (e.medical !== null && got.medical !== e.medical) bad.push('medical=' + got.medical);
  if (got.complete !== e.complete) bad.push('complete=' + got.complete);
  ok(!bad.length, v.id + ' ' + v.title + (bad.length ? '  [got ' + bad.join(', ') + '; why: ' + got.why + ']' : ''));
  if (e.required && !e.complete) {
    ok(typeof got.why === 'string' && got.why.length > 0, v.id + ' the refusal says why (' + String(got.why).slice(0, 100) + ')');
  }
});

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
section('R1 phase reading: the rule\'s /^(phase\\s*)?4\\b/ on the normalised CURRENT PHASE (review3 1)');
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

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;
