// SCEMS Portal - round 8 view fixes (Phase 3 defects D9, D10, D11, D14, D17,
// acceptance check 3). Synthetic people only (@example.invalid).
//
//   V1 (D9)  shared rule U: an urgent concern is resolved only when its
//            RESOLUTION (TCO) cell, after Normalise, is non-blank. STATUS and
//            DATE CLOSED never close it; they add 'Marked closed, but no
//            resolution is recorded'. MD screen, release cautions and the
//            Division payload all use the one predicate.
//   V2 (D10) shared rule S: a trainee's shift is 01 SHIFT, else the assigned
//            FTO's SHIFT on 22 FTO ROSTER, else unknown. A supervisor sees the
//            count of unknown-shift trainees (no names); the Division gets the
//            names as 'shift not recorded'.
//   V3 (D11) a secondary book (PORTAL_OTHER_SPREADSHEET_IDS) that is trashed or
//            cannot be opened is left out, and every role screen says so
//            (without the file id). Never swallowed.
//   V4 (D14) normNameV1_ equals the tracker's normalizeNameV20_1_ on a
//            generated set of strings.
//   V5 (D17) mayWrite is false whenever error is non-empty or the viewer has
//            no named role (refreshV1 and the doGet BOOT object).
//   V6 (check 3) the Training Division desk lists 17 TRAINEE ARCHIVE read
//            only; each entry opens the existing read-only record view.
//
//   node test/portal-views-round8.test.js

process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function threw(fn) { try { fn(); return ''; } catch (e) { return String(e.message || e); } }
function show(x) { return String(JSON.stringify(x)).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); }

let PROPS = {}, BOOKS = {}, ACTIVE = '', EFFECTIVE = 'owner@example.invalid';
let TRASHED = {}, UNOPENABLE = {}, DRIVE_DOWN = {}, WRITES = 0;

function FakeSheet(name, grid) { this.name = name; this.g = grid; }
FakeSheet.prototype.getName = function () { return this.name; };
FakeSheet.prototype.getLastRow = function () {
  for (let i = this.g.length - 1; i >= 0; i--) if ((this.g[i] || []).some(v => v !== '' && v != null)) return i + 1;
  return 0;
};
FakeSheet.prototype.getLastColumn = function () { return this.g.reduce((w, r) => Math.max(w, (r || []).length), 1); };
FakeSheet.prototype.getMaxRows = function () { return Math.max(this.g.length, 1000); };
FakeSheet.prototype.appendRow = function (r) { WRITES++; this.g[this.getLastRow()] = r.slice(); return this; };
['setFrozenRows', 'setColumnWidth', 'hideSheet', 'showSheet'].forEach(m => FakeSheet.prototype[m] = function () { return this; });
FakeSheet.prototype.getRange = function (r, c, nr, nc) {
  const sh = this, R = r, C = c, NR = nr || 1, NC = nc || 1;
  const api = {
    getValues: () => { const o = []; for (let i = 0; i < NR; i++) { const row = sh.g[R - 1 + i] || [], s = [];
      for (let j = 0; j < NC; j++) s.push(row[C - 1 + j] === undefined ? '' : row[C - 1 + j]); o.push(s); } return o; },
    getDisplayValues: () => api.getValues().map(x => x.map(String)),
    getValue: () => { const v = (sh.g[R - 1] || [])[C - 1]; return v === undefined ? '' : v; },
    setValue: v => { WRITES++; (sh.g[R - 1] = sh.g[R - 1] || [])[C - 1] = v; return api; },
    setValues: vs => { WRITES++; vs.forEach((row, i) => { sh.g[R - 1 + i] = sh.g[R - 1 + i] || [];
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
Book.prototype.insertSheet = function (n) { WRITES++; return (this.sheets[n] = new FakeSheet(n, [])); };

global.SpreadsheetApp = {
  openById: id => {
    if (UNOPENABLE[id] || !BOOKS[id]) throw new Error('No item with the given ID could be found: ' + id);
    return BOOKS[id];
  },
  getUi: () => { throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); },
  newDataValidation: () => ({ requireValueInList: () => ({ setAllowInvalid: () => ({ setHelpText: () => ({ build: () => ({}) }) }) }) })
};
global.DriveApp = {
  getFileById: id => {
    if (DRIVE_DOWN[id]) throw new Error('Service error: Drive');
    if (UNOPENABLE[id] || !BOOKS[id]) throw new Error('No item with the given ID could be found: ' + id);
    return { isTrashed: () => !!TRASHED[id], getName: () => BOOKS[id].name };
  }
};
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
global.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) };
global.Utilities = { formatDate: () => '2026-12-03 12:00:00', getUuid: () => 'uuid-0000-0000' };
global.Logger = { log: () => {} };
global.ScriptApp = { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/DEPLOYMENT/exec' }) };
global.HtmlService = {
  createTemplate: () => { const t = {}; t.evaluate = () => ({ t, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }); return t; },
  createTemplateFromFile: () => { const t = {}; t.evaluate = () => ({ t, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }); return t; },
  XFrameOptionsMode: { DEFAULT: 'DEFAULT' }
};
global.FormApp = { ItemType: { LIST: 'LIST' }, openById: id => { throw new Error('no form ' + id); } };

const PORTAL_DIR = path.join(ROOT, 'portal');
eval(fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
  .map(f => fs.readFileSync(path.join(PORTAL_DIR, f), 'utf8')).join('\n'));

const HR = PORTAL.HEADER_ROW;
function tab(book, name, headers, rows) {
  const g = []; for (let i = 0; i < HR - 1; i++) g.push([]); g.push(headers.slice()); rows.forEach(r => g.push(r.slice()));
  book.sheets[name] = new FakeSheet(name, g); return book.sheets[name];
}
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(12, 0, 0, 0); return d; };
function reset() { PEOPLE_CACHE_V1 = null; TAB_CACHE_V1 = {}; ALL_CACHE_V1 = {}; }
function as(email) { ACTIVE = email; EFFECTIVE = 'owner@example.invalid'; reset(); }
function snapshot() { return JSON.stringify(Object.keys(BOOKS).map(k => Object.keys(BOOKS[k].sheets).map(n => BOOKS[k].sheets[n].g))); }

/* Production header names only (D/prod-headers.json); every row is invented. */
const H_MASTER = ['Trainee', 'Employee ID', 'Level', 'How they came in', 'Training officer', 'Started', 'Current Phase',
  'Program status', 'Email address', 'Phase started', 'Not-responding-to-training date', 'ENTRY PROFILE KEY',
  'Cleared date', 'Notes'];
const H_ROSTER = ['FTO NAME', 'SHIFT', 'CERT LEVEL', 'TRAINS EMT', 'TRAINS AEMT', 'TRAINS PARAMEDIC', 'ACTIVE', 'NOTES',
  'EMAIL', 'EMPLOYEE ID'];
const H_URGENT = ['Timestamp', 'TRAINING OFFICER CONTACTED', 'Reporter', 'Role', 'Trainee', 'Date', 'Shift', 'Category',
  'What Happened', 'Action Taken', 'RESOLUTION (TCO)', 'DATE CLOSED', 'STATUS', 'OWNER'];
const H_ARCHIVE = ['DATE ARCHIVED', 'TRAINEE', 'LEVEL', 'ENTRY PROFILE', 'FTO', 'PHASE AT EXIT', 'FINAL STATUS',
  'EVALS LOGGED', 'NOTES'];
const H_EVAL = ['Timestamp', 'FTO', 'Trainee', 'Level', 'Phase', 'Shift Date'];

function masterRow(name, level, fto, phase, status, email) {
  const r = H_MASTER.map(() => '');
  r[0] = name; r[2] = level; r[4] = fto; r[5] = daysAgo(120); r[6] = phase; r[7] = status; r[8] = email;
  r[9] = daysAgo(30); return r;
}
function rosterRow(name, shift, email, active) {
  const r = H_ROSTER.map(() => ''); r[0] = name; r[1] = shift; r[6] = active || 'Y'; r[8] = email; return r;
}
function urgentRow(trainee, resolution, closed, status, category, when) {
  return [when || daysAgo(5), 'Yes', 'Reporter Synthetic', 'FTO', trainee, when || daysAgo(5), 'A', category || 'Conduct',
    'SYNTHETIC concern for ' + (trainee || 'nobody'), 'SYNTHETIC action', resolution, closed, status, 'Division Chief of Training'];
}

/* A production-shaped synthetic book. 01 has NO SHIFT column (as in production);
   22 FTO ROSTER has one. */
function world(mode, opts) {
  opts = opts || {};
  PROPS = {}; BOOKS = {}; TRASHED = {}; UNOPENABLE = {}; DRIVE_DOWN = {}; WRITES = 0; reset();
  const B = BOOKS['TGT-BOOK-SYNTHETIC-000000001'] = new Book('TGT-BOOK-SYNTHETIC-000000001', 'Target (synthetic)');
  PROPS[PORTAL.PROPERTY_TARGET] = 'TGT-BOOK-SYNTHETIC-000000001';
  if (mode) PROPS[PORTAL.PROPERTY_MODE] = mode;
  PROPS['PORTAL_DIVISION_EMAILS'] = 'division@example.invalid';
  PROPS['PORTAL_MEDICAL_EMAILS'] = 'md@example.invalid';
  PROPS['PORTAL_SUPERVISORS'] = JSON.stringify({ 'sup.a@example.invalid': 'A', 'sup.b@example.invalid': 'B' });
  PROPS['PORTAL_FORM_LINKS'] = 'OFF';
  const masterHeaders = opts.masterShift ? H_MASTER.concat(['SHIFT']) : H_MASTER;
  const master = [
    masterRow('Avery Alpha', 'EMT', 'Fto Able', 'Phase 2', '', 'avery@example.invalid'),
    masterRow('Blake Bravo', 'Paramedic', 'Fto Baker', 'Phase 4', 'Formal Remediation', 'blake@example.invalid'),
    masterRow('Casey Charlie', 'EMT', 'Fto Nobody', 'Phase 1', '', 'casey@example.invalid'),
    masterRow('Drew Delta', 'EMT', '', 'Phase 1', '', 'drew@example.invalid'),
    masterRow('Ellis Echo', 'EMT', 'Fto Able', 'Phase 4', 'Closed / Released', 'ellis@example.invalid')
  ].map(r => opts.masterShift ? r.concat([opts.masterShift[r[0]] || '']) : r);
  tab(B, PORTAL.TAB.MASTER, masterHeaders, master);
  tab(B, PORTAL.TAB.ROSTER, H_ROSTER, opts.roster || [
    rosterRow('Fto Able', 'A', 'able@example.invalid'),
    rosterRow('Fto Baker', 'B', 'baker@example.invalid')
  ]);
  tab(B, PORTAL.TAB.SKILLS, ['TRAINEE', 'SKILL', 'Where this skill stands', 'Signed off?', 'SKILL ID'],
    [['Blake Bravo', 'Skill A', 'SIGNED OFF', 'SIGNED OFF', 'SK-1']]);
  tab(B, PORTAL.TAB.QUEUE, ['Ready since', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION', 'RECORD STATUS', 'REQUEST ID'], []);
  tab(B, PORTAL.TAB.SIGNOFF, ['TIMESTAMP', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION'], []);
  tab(B, PORTAL.TAB.EVAL, H_EVAL, [
    [daysAgo(2), 'Fto Able', 'Avery Alpha', 'EMT', 'Phase 2', daysAgo(2)],
    [daysAgo(40), 'Fto Able', 'Quinn Former', 'EMT', 'Phase 3', daysAgo(40)]
  ]);
  tab(B, PORTAL.TAB.REFLECT, ['Timestamp', 'Trainee', 'What went well'], []);
  tab(B, PORTAL.TAB.URGENT, opts.urgentHeaders || H_URGENT, opts.urgent || []);
  tab(B, PORTAL.TAB.COACHING, ['DATE', 'TRAINEE', 'FROM', 'NOTE', 'ACKNOWLEDGED'], []);
  tab(B, PORTAL.TAB.AUDIT, ['WHEN', 'WHAT', 'WHO', 'DETAIL', 'VERSION'], []);
  if (opts.archive !== false) tab(B, '17 TRAINEE ARCHIVE', H_ARCHIVE, opts.archive || []);
  return B;
}
function refreshAs(email) { as(email); return refreshV1(); }

/* ================================================================== */
section('V1 (D9)  rule U: only a recorded resolution closes an urgent concern');
/* ================================================================== */
const U_CASES = [
  // [trainee, RESOLUTION (TCO), DATE CLOSED, STATUS, expected open, expected note]
  ['Avery Alpha', '', '', '', true, false],
  ['Avery Alpha', 'Resolved with the FTO on shift.', '', '', false, false],
  ['Avery Alpha', '', daysAgo(1), '', true, true],
  ['Avery Alpha', '', '', 'Closed', true, true],
  ['Avery Alpha', '', '', 'Resolved', true, true],
  ['Avery Alpha', '', '', 'Complete', true, true],
  ['Avery Alpha', '', '', 'No action', true, true],
  ['Avery Alpha', '', '', 'Open', true, false],
  ['Avery Alpha', '​', '', '', true, false],
  ['Avery Alpha', ' ﻿Â ‌‍', '', 'Closed', true, true],
  ['Avery Alpha', 'Resolved.', daysAgo(1), 'Closed', false, false],
  ['Avery Alpha', ' ​resolved ', '', '', false, false]
];
U_CASES.forEach(([who, res, closed, status, open, noted], i) => {
  world(PORTAL.MODE_PRODUCTION, { urgent: [urgentRow(who, res, closed, status)] });
  as('md@example.invalid');
  const md = refreshV1().data;
  const label = 'resolution ' + show(res) + ', DATE CLOSED ' + (closed ? 'filled' : 'blank') + ', STATUS ' + show(status);
  ok((md.total === 1) === open && md.cases.length === md.total,
     'MD screen: ' + label + ' -> ' + (open ? 'OPEN' : 'resolved'));
  if (open) {
    const c0 = md.cases[0] || {};
    ok(noted ? c0.note === 'Marked closed, but no resolution is recorded' : (md.cases.length === 1 && !c0.note),
       '  ' + (noted ? 'and carries the note "Marked closed, but no resolution is recorded"' : 'with no "marked closed" note'));
  }
  // release cautions and the Division payload: Blake Bravo is a Phase 4 trainee
  world(PORTAL.MODE_PRODUCTION, { urgent: [urgentRow('Blake Bravo', res, closed, status)] });
  as('division@example.invalid');
  const dv = refreshV1().data;
  const blake = dv.people.find(p => p.name === 'Blake Bravo');
  const w = (blake && blake.clearance && blake.clearance.warnings) || [];
  const caution = w.filter(x => /open urgent concern/i.test(x));
  ok((caution.length === 1) === open, '  release caution (Division payload) agrees: ' + show(caution));
  if (open && noted) ok(/marked closed, but no resolution is recorded/i.test(caution[0]), '  and the caution says it was marked closed without a resolution');
});

world(PORTAL.MODE_PRODUCTION, { urgent: [urgentRow('', '', '', '')] });
as('md@example.invalid');
let mdU = refreshV1().data;
ok(mdU.total === 1 && (mdU.cases[0] || {}).named === false, 'a concern with no trainee named still reaches the MD screen');

world(PORTAL.MODE_PRODUCTION, { urgent: [urgentRow('Avery Alpha', 'Resolved.', '', '', 'Medication', daysAgo(3)),
                                          urgentRow('Blake Bravo', '', '', 'Closed', 'Airway', daysAgo(2)),
                                          urgentRow('Casey Charlie', '', '', '', 'Scene safety', daysAgo(1))] });
as('md@example.invalid');
mdU = refreshV1().data;
ok(mdU.total === 2 && mdU.cases.map(c => c.trainee).join('|') === 'Casey Charlie|Blake Bravo',
   'three concerns, one resolved: two open, newest first: ' + mdU.cases.map(c => c.trainee).join(', '));
ok(clearanceWarningsV1_({ norm: 'avery alpha' }).every(w => !/urgent/i.test(w)),
   'clearanceWarningsV1_: the trainee whose concern has a resolution has no urgent caution');
ok(clearanceWarningsV1_({ norm: 'blake bravo' }).some(w => /open urgent concern/i.test(w)),
   'clearanceWarningsV1_: the trainee whose concern only says Closed keeps the caution');

// A tab with no RESOLUTION column: nothing can be read as resolved; said out loud.
world(PORTAL.MODE_PRODUCTION, { urgentHeaders: ['TIMESTAMP', 'REPORTER', 'TRAINEE', 'WHAT HAPPENED', 'DATE CLOSED', 'STATUS'],
  urgent: [[daysAgo(3), 'Reporter Synthetic', 'Avery Alpha', 'SYNTHETIC', daysAgo(2), 'Closed']] });
as('md@example.invalid');
mdU = refreshV1().data;
ok(mdU.total === 1 && (mdU.cases[0] || {}).note === 'Marked closed, but no resolution is recorded',
   'no RESOLUTION column: the concern marked Closed stays open, with the note');
ok(mdU.warnings.some(w => /RESOLUTION/.test(w) && /open/.test(w)), 'and the screen says the tab has no RESOLUTION column: ' +
   show(mdU.warnings));
world(PORTAL.MODE_PRODUCTION, { urgentHeaders: ['TIMESTAMP', 'REPORTER', 'TRAINEE', 'WHAT HAPPENED', 'RESOLUTION'],
  urgent: [[daysAgo(3), 'Reporter Synthetic', 'Avery Alpha', 'SYNTHETIC', 'Talked it through.']] });
as('md@example.invalid');
mdU = refreshV1().data;
ok(mdU.total === 0 && !mdU.warnings.some(w => /RESOLUTION/.test(w)), 'the header alias RESOLUTION is read as the resolution column');

/* ================================================================== */
section('V2 (D10)  rule S: a supervisor sees their shift through the FTO roster');
/* ================================================================== */
world(PORTAL.MODE_PRODUCTION);
let sa = refreshAs('sup.a@example.invalid');
ok(sa.viewer.role === PORTAL.ROLE.SUPERVISOR && sa.error === '', 'supervisor A resolves');
ok(sa.data.trainees.map(t => t.name).join('|') === 'Avery Alpha',
   '01 has no SHIFT column: supervisor A sees the trainee whose FTO is on A shift: ' + sa.data.trainees.map(t => t.name).join(', '));
ok(sa.data.noShiftCount === 2, 'and is told 2 active trainees have no recorded shift (FTO not on the roster; no FTO): ' + sa.data.noShiftCount);
ok(!/Casey Charlie|Drew Delta/.test(JSON.stringify(sa.data)), 'by count only: no name of an unknown-shift trainee reaches a supervisor');
let sb = refreshAs('sup.b@example.invalid');
ok(sb.data.trainees.map(t => t.name).join('|') === 'Blake Bravo' && sb.data.noShiftCount === 2,
   'supervisor B sees the B-shift trainee, and the same count');
ok(!/Ellis Echo/.test(JSON.stringify(sa.data) + JSON.stringify(sb.data)), 'a closed trainee is on nobody\'s shift list');
as('sup.a@example.invalid');
ok(/not able to open/i.test(threw(() => recordV1('Avery Alpha'))), 'supervisors still open no records');

as('division@example.invalid');
let dvS = refreshV1().data;
ok(Array.isArray(dvS.noShift) && dvS.noShift.map(x => x.name).sort().join('|') === 'Casey Charlie|Drew Delta',
   'the Training Division is given the names: ' + show(dvS.noShift));
ok((dvS.noShift || [null]).every(x => x && x.why === 'shift not recorded'), 'each as "shift not recorded"');
ok((dvS.people.find(p => p.name === 'Avery Alpha') || {}).shift === 'A', 'the Division person card carries the shift read from the roster');

// 01 SHIFT, where it exists and is filled, wins; blank falls back to the roster.
world(PORTAL.MODE_PRODUCTION, { masterShift: { 'Avery Alpha': 'B', 'Casey Charlie': 'A', 'Blake Bravo': '' } });
sa = refreshAs('sup.a@example.invalid');
ok(sa.data.trainees.map(t => t.name).join('|') === 'Casey Charlie' && sa.data.noShiftCount === 1,
   '01 SHIFT filled wins over the roster; a blank 01 SHIFT falls back to the FTO\'s: ' + sa.data.trainees.map(t => t.name).join(', '));
sb = refreshAs('sup.b@example.invalid');
ok(sb.data.trainees.map(t => t.name).sort().join('|') === 'Avery Alpha|Blake Bravo', 'supervisor B: 01 SHIFT B, and B via the roster');

// Two roster rows for one FTO that disagree: not guessed at.
world(PORTAL.MODE_PRODUCTION, { roster: [rosterRow('Fto Able', 'A', 'able@example.invalid'),
  rosterRow('Fto  able', 'C', 'able2@example.invalid'), rosterRow('Fto Baker', 'B', 'baker@example.invalid')] });
sa = refreshAs('sup.a@example.invalid');
ok(sa.data.trainees.length === 0 && sa.data.noShiftCount === 3,
   'an FTO on two roster rows with different shifts gives an unknown shift, not a guess');

/* ================================================================== */
section('V3 (D11)  a secondary book that is trashed or cannot be opened');
/* ================================================================== */
const OTHER = 'OTHER-BOOK-SYNTHETIC-0000000002';
function withOther(state) {
  const B = world(PORTAL.MODE_PRODUCTION);
  const O = BOOKS[OTHER] = new Book(OTHER, 'Synthetic second tracker');
  tab(O, PORTAL.TAB.EVAL, H_EVAL, [[daysAgo(9), 'Fto Able', 'Avery Alpha', 'EMT', 'Phase 2', daysAgo(9)]]);
  PROPS['PORTAL_OTHER_SPREADSHEET_IDS'] = OTHER;
  if (state === 'trashed') TRASHED[OTHER] = true;
  if (state === 'unavailable') UNOPENABLE[OTHER] = true;
  if (state === 'unconfirmed') DRIVE_DOWN[OTHER] = true;
  return B;
}
function evalCount(email) {
  as(email); const r = recordV1('Avery Alpha');
  const s = r.sections.find(x => x.key === 'EVAL'); return s ? s.count : 0;
}
const ROLE_IDS = ['division@example.invalid', 'md@example.invalid', 'sup.a@example.invalid', 'avery@example.invalid',
                  'able@example.invalid'];
withOther('available');
ok(evalCount('division@example.invalid') === 2, 'available: the second book\'s evaluation is merged into the record');
ok(ROLE_IDS.every(e => !(refreshAs(e).data.warnings || []).some(w => /other spreadsheet|PORTAL_OTHER/i.test(w))),
   'available: no role is warned');
for (const state of ['trashed', 'unavailable']) {
  withOther(state);
  ok(evalCount('division@example.invalid') === 1, state + ': the second book\'s rows are left out of the record');
  ROLE_IDS.forEach(e => {
    const r = refreshAs(e);
    const w = (r.data.warnings || []).filter(x => /PORTAL_OTHER_SPREADSHEET_IDS/.test(x));
    ok(r.error === '' && w.length === 1 && (state === 'trashed' ? /trash/i.test(w[0]) : /cannot be opened/i.test(w[0])),
       '  ' + r.viewer.role + ' screen is warned: ' + show(w).slice(0, 160));
    ok(w.length === 1 && w[0].indexOf(OTHER) < 0, '  and the warning does not print the file id');
  });
  const src = readTabInV1_(OTHER, PORTAL.TAB.EVAL);
  ok(!src.ok && /trash|cannot be opened/i.test(src.problem || ''), state + ': readTabInV1_ says why, not "no such tab": ' + show(src.problem));
  reset();
  const plan = mergePlanV1_(OTHER, PORTAL.TAB.EVAL);
  ok(/trash|cannot be opened/i.test(plan.problem) && !/is not in the other spreadsheet/.test(plan.problem),
     state + ': the merge plan names the problem with the book: ' + show(plan.problem));
}
withOther('unconfirmed');
ok(evalCount('division@example.invalid') === 2, 'Drive not answering about the second book: it opens, so its rows are shown');
{
  const r = refreshAs('division@example.invalid');
  const w = (r.data.warnings || []).filter(x => /PORTAL_OTHER_SPREADSHEET_IDS/.test(x));
  ok(w.length === 1 && /could not confirm/i.test(w[0]) && w[0].indexOf(OTHER) < 0, '  with a caution that the trash could not be checked: ' + show(w).slice(0, 160));
}
// a tab that the second book simply does not have is not a problem
withOther('available');
ok(!(refreshAs('division@example.invalid').data.warnings || []).some(w => /PORTAL_OTHER/.test(w)),
   'a tab missing from the second book is not reported as a problem with the book');

/* ================================================================== */
section('V4 (D14)  normNameV1_ matches the tracker\'s normalizeNameV20_1_');
/* ================================================================== */
{
  const code = fs.readFileSync(path.join(ROOT, 'Code.gs'), 'utf8');
  function grab(name) {
    const at = code.indexOf('function ' + name + '(');
    if (at < 0) throw new Error('not in Code.gs: ' + name);
    let i = code.indexOf('{', at), depth = 0;
    for (; i < code.length; i++) { if (code[i] === '{') depth++; else if (code[i] === '}' && --depth === 0) break; }
    return code.slice(at, i + 1);
  }
  const stray = (code.match(/var STRAY_V19 = [^\n]*;/) || [])[0];
  const T = new Function(stray + '\n' + grab('stripStrayV19_') + '\n' + grab('cleanNameV20_1_') + '\n' +
    grab('normalizeNameV20_1_') + '\nreturn normalizeNameV20_1_;')();
  const ALPHA = ['a', 'B', 'z', 'Q', ' ', '  ', '\t', '\n', ' ', '​', '‌', '‍', '﻿', 'Â',
    'â', 'é', 'É', ' ', ' ', '　', ' ', '-', '\'', '.', '0', 'Dr', 'Mc', ' Â'];
  let seed = 20261203;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const strings = ['', null, undefined, 0, 'Avery Alpha', ' Avery Alpha ', 'Avery​Alpha', '﻿Avery Alpha',
    'Avery ÂAlpha', 'AVERY  ALPHA', 'Ave‌ry Al‍pha'];
  for (let n = 0; n < 4000; n++) {
    let s = ''; const len = 1 + Math.floor(rnd() * 12);
    for (let k = 0; k < len; k++) s += ALPHA[Math.floor(rnd() * ALPHA.length)];
    strings.push(s);
  }
  const bad = strings.filter(s => normNameV1_(s) !== T(s));
  ok(bad.length === 0, 'portal and tracker give the same key for all ' + strings.length + ' generated strings' +
     (bad.length ? '; first difference ' + show(bad[0]) + ': portal ' + show(normNameV1_(bad[0])) + ' tracker ' + show(T(bad[0])) : ''));
  ok(normNameV1_('Avery​Alpha') === normNameV1_('AveryAlpha') && normNameV1_('Avery ÂAlpha') === 'avery alpha',
     'a zero-width character or a stray U+00C2 does not change the key');
}
// and the record now finds a row whose name carries a zero-width character
world(PORTAL.MODE_PRODUCTION);
BOOKS['TGT-BOOK-SYNTHETIC-000000001'].sheets[PORTAL.TAB.EVAL].g.push(
  [daysAgo(1), 'Fto Able', 'Avery​ Alpha', 'EMT', 'Phase 2', daysAgo(1)]);
ok(evalCount('division@example.invalid') === 2, 'an evaluation filed as "Avery\\u200B Alpha" is in Avery Alpha\'s record');

/* ================================================================== */
section('V5 (D17)  mayWrite is false with an error or without a named role');
/* ================================================================== */
function bootOf() { return JSON.parse(doGet({}).t.boot); }
for (const state of ['healthy', 'trashed', 'unavailable', 'unconfigured']) {
  world(PORTAL.MODE_LIVE);
  if (state === 'trashed') TRASHED['TGT-BOOK-SYNTHETIC-000000001'] = true;
  if (state === 'unavailable') UNOPENABLE['TGT-BOOK-SYNTHETIC-000000001'] = true;
  if (state === 'unconfigured') delete PROPS[PORTAL.PROPERTY_TARGET];
  for (const who of ['', 'stranger@example.invalid']) {
    const r = refreshAs(who);
    ok(r.mayWrite === false, state + ', ' + (who ? 'an unrecognised account' : 'an unnamed visitor') +
       ': refreshV1.mayWrite is false (error ' + show(r.error).slice(0, 40) + ', role ' + r.viewer.role + ')');
  }
  const d = refreshAs('division@example.invalid');
  ok(d.mayWrite === (state === 'healthy'), state + ', the Training Division: mayWrite ' + d.mayWrite + ' (error ' +
     (d.error ? 'set' : 'none') + ')');
  as('division@example.invalid');
  ok(bootOf().mayWrite === false, state + ': the doGet BOOT object says false until refreshV1 has resolved the viewer');
}

/* ================================================================== */
section('V6 (check 3)  the Training Division desk lists 17 TRAINEE ARCHIVE');
/* ================================================================== */
const ARCH = [
  [daysAgo(300), 'Quinn Former', 'EMT', 'A', 'Fto Able', 'Phase 3', 'Closed / Released', 4, 'SYNTHETIC note'],
  [daysAgo(200), 'Quinn Former', 'EMT', 'A', 'Fto Able', 'Phase 3', 'Hold / Administrative', 4, ''],
  [daysAgo(100), 'Ellis Echo', 'EMT', 'A', 'Fto Able', 'Phase 4', 'Closed / Released', 9, ''],
  [daysAgo(50), 'Riley Gone', 'Paramedic', 'B', 'Fto Baker', 'Phase 2', 'Cleared to Independent Practice', 2, '']
];
world(PORTAL.MODE_PRODUCTION, { archive: ARCH });
let before = snapshot();
let dvA = refreshAs('division@example.invalid').data;
ok(Array.isArray(dvA.archived) && dvA.archived.length === 3, 'one entry per archived person (4 rows, 3 people): ' + (dvA.archived || []).length);
ok((dvA.archived || []).map(a => a.name).join('|') === 'Riley Gone|Ellis Echo|Quinn Former', 'newest archive date first');
const quinn = (dvA.archived || []).find(a => a.name === 'Quinn Former') || {};
ok(quinn.entries === 2 && quinn.finalStatus === 'Hold / Administrative', 'a person archived twice shows the newest row and says 2 entries');
ok(quinn.onMaster === false && ((dvA.archived || []).find(a => a.name === 'Ellis Echo') || {}).onMaster === true,
   'and says whether they are still on 01 TRAINEE MASTER');
ok(!('notes' in quinn) && !/SYNTHETIC note/.test(JSON.stringify(dvA.archived)), 'the archive NOTES free text is not sent');
as('division@example.invalid');
const qRec = recordV1('Quinn Former');
ok(qRec && qRec.name === 'Quinn Former' && qRec.sections.some(s => s.key === 'EVAL' && s.count === 1) && !qRec.partial,
   'the existing read-only record view opens for someone who is only on the archive');
ok(snapshot() === before && WRITES === 0, 'in PRODUCTION nothing is written by listing or opening it');
for (const e of ['md@example.invalid', 'sup.a@example.invalid', 'avery@example.invalid', 'able@example.invalid']) {
  const r = refreshAs(e);
  ok(!('archived' in r.data) && !/Quinn Former|Riley Gone/.test(JSON.stringify(r.data)), r.viewer.role + ' gets no archive list');
}
as('able@example.invalid');
ok(/not able to open/i.test(threw(() => recordV1('Quinn Former'))), 'an FTO cannot open an archived trainee\'s record');
as('avery@example.invalid');
ok(/not able to open/i.test(threw(() => recordV1('Quinn Former'))), 'a trainee cannot open an archived trainee\'s record');
world(PORTAL.MODE_LIVE, { archive: ARCH });
as('division@example.invalid');
recordV1('Quinn Former');
const audit = BOOKS['TGT-BOOK-SYNTHETIC-000000001'].sheets[PORTAL.TAB.AUDIT].g.slice(HR).filter(r => r && r[1]);
ok(audit.length === 1 && audit[0][1] === 'RECORD OPENED', 'in LIVE the only write is the existing RECORD OPENED audit line');
world(PORTAL.MODE_PRODUCTION, { archive: false });
dvA = refreshAs('division@example.invalid').data;
ok(Array.isArray(dvA.archived) && dvA.archived.length === 0 && /17 TRAINEE ARCHIVE/.test(dvA.archivedNote || '') &&
   !(dvA.warnings || []).some(w => /ARCHIVE/.test(w)),
   'no 17 TRAINEE ARCHIVE tab: an empty list with a note on the list, not a desk-wide warning');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
