// SCEMS Portal - round 8b view fixes (review of fix8/portal-views).
// Synthetic people only (@example.invalid).
//
//   H1  a name that normalises to '' (blank, spaces, or only invisible
//       characters) is NO name: it matches nothing, not even another blank.
//       A master row named that way is no trainee, a roster row named that way
//       is no officer, and no record, person sheet or report opens for it.
//   H2  rule S: a SHIFT cell that normalises to '' is unknown, on 01 and on
//       22 FTO ROSTER, so the trainee is counted (and named to the Division).
//   H3  a supervisor whose configured shift normalises to '' sees no trainees
//       and is told their shift setting could not be read (fail closed; the
//       old 'All shifts' was never documented).
//   H5  runMergeForReal says when a listed book is trashed or cannot be opened.
//   H6  record view, person sheet and printable report carry the other-book
//       warning (no file id).
//   H7  rule U note wording: begins-with list on the normalised STATUS, whole
//       word negations, n't with either apostrophe, DATE CLOSED non-blank.
//   H8  the staging seed's 04 URGENT CONCERNS RAW has the production columns
//       RESOLUTION (TCO), DATE CLOSED, STATUS and OWNER.
//
//   node test/portal-views-round8b.test.js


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

const H_EVAL_MD = ['Timestamp', 'FTO', 'Trainee', 'Level', 'Phase', 'Shift Date', 'Strength', 'Improve',
  'Clinical Disagreement', 'Advancement Review'];
const H_DQ = ['Raised', 'TRAINEE', 'What it is', 'OWNER', '', 'Due', 'DECISION', 'DECIDED BY', 'Decided on', 'STATUS'];

/* A production-shaped synthetic book, as in portal-views-round8.test.js, with
   room for extra rows: opts.master / opts.roster replace those tabs' rows;
   opts.eval / opts.reflect / opts.coaching / opts.skills / opts.queue are
   appended. */
function world(mode, opts) {
  opts = opts || {};
  PROPS = {}; BOOKS = {}; TRASHED = {}; UNOPENABLE = {}; DRIVE_DOWN = {}; WRITES = 0; reset();
  const B = BOOKS['TGT-BOOK-SYNTHETIC-000000001'] = new Book('TGT-BOOK-SYNTHETIC-000000001', 'Target (synthetic)');
  PROPS[PORTAL.PROPERTY_TARGET] = 'TGT-BOOK-SYNTHETIC-000000001';
  if (mode) PROPS[PORTAL.PROPERTY_MODE] = mode;
  PROPS['PORTAL_DIVISION_EMAILS'] = 'division@example.invalid';
  PROPS['PORTAL_MEDICAL_EMAILS'] = 'md@example.invalid';
  PROPS['PORTAL_SUPERVISORS'] = JSON.stringify(Object.assign({ 'sup.a@example.invalid': 'A', 'sup.b@example.invalid': 'B' },
                                                             opts.supervisors || {}));
  PROPS['PORTAL_FORM_LINKS'] = 'OFF';
  const masterHeaders = opts.masterShift ? H_MASTER.concat(['SHIFT']) : H_MASTER;
  const master = (opts.master || [
    masterRow('Avery Alpha', 'EMT', 'Fto Able', 'Phase 2', '', 'avery@example.invalid'),
    masterRow('Blake Bravo', 'Paramedic', 'Fto Baker', 'Phase 4', 'Formal Remediation', 'blake@example.invalid'),
    masterRow('Casey Charlie', 'EMT', 'Fto Nobody', 'Phase 1', '', 'casey@example.invalid'),
    masterRow('Drew Delta', 'EMT', '', 'Phase 1', '', 'drew@example.invalid'),
    masterRow('Ellis Echo', 'EMT', 'Fto Able', 'Phase 4', 'Closed / Released', 'ellis@example.invalid')
  ].concat(opts.moreMaster || [])).map(r => opts.masterShift ? r.concat([opts.masterShift[r[0]] || '']) : r);
  tab(B, PORTAL.TAB.MASTER, masterHeaders, master);
  tab(B, PORTAL.TAB.ROSTER, H_ROSTER, (opts.roster || [
    rosterRow('Fto Able', 'A', 'able@example.invalid'),
    rosterRow('Fto Baker', 'B', 'baker@example.invalid')
  ]).concat(opts.moreRoster || []));
  tab(B, PORTAL.TAB.SKILLS, ['TRAINEE', 'SKILL', 'Where this skill stands', 'Signed off?', 'SKILL ID'],
    [['Blake Bravo', 'Skill A', 'SIGNED OFF', 'SIGNED OFF', 'SK-1']].concat(opts.skills || []));
  tab(B, PORTAL.TAB.QUEUE, ['Ready since', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION', 'RECORD STATUS', 'REQUEST ID'],
    opts.queue || []);
  tab(B, PORTAL.TAB.SIGNOFF, ['TIMESTAMP', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION'], []);
  tab(B, PORTAL.TAB.EVAL, opts.evalHeaders || H_EVAL, opts.evalRows || [
    [daysAgo(2), 'Fto Able', 'Avery Alpha', 'EMT', 'Phase 2', daysAgo(2)],
    [daysAgo(40), 'Fto Able', 'Quinn Former', 'EMT', 'Phase 3', daysAgo(40)]
  ].concat(opts.eval || []));
  tab(B, PORTAL.TAB.REFLECT, ['Timestamp', 'Trainee', 'What went well'], opts.reflect || []);
  tab(B, PORTAL.TAB.URGENT, opts.urgentHeaders || H_URGENT, opts.urgent || []);
  tab(B, PORTAL.TAB.COACHING, ['DATE', 'TRAINEE', 'FROM', 'NOTE', 'ACKNOWLEDGED'], opts.coaching || []);
  tab(B, PORTAL.TAB.AUDIT, ['WHEN', 'WHAT', 'WHO', 'DETAIL', 'VERSION'], []);
  if (opts.dq) tab(B, PORTAL.TAB.DECISION_QUEUE, H_DQ, opts.dq);
  tab(B, '17 TRAINEE ARCHIVE', H_ARCHIVE, opts.archive || []);
  return B;
}
function refreshAs(email) { as(email); return refreshV1(); }
const MASTER_NAMES = ['Avery Alpha', 'Blake Bravo', 'Casey Charlie', 'Drew Delta', 'Ellis Echo'];

/* ================================================================== */
section('H1  a name that normalises to \'\' is no name and matches nothing');
/* ================================================================== */
ok(typeof sameNameV1_ === 'function' && sameNameV1_('Avery Alpha', '  avery  ALPHA​') &&
   !sameNameV1_('', '') && !sameNameV1_('​', '') && !sameNameV1_('Â', ' ﻿') && !sameNameV1_(null, undefined),
   'sameNameV1_: two names match only when both are names ("" never equals "")');

// Rows attributed to nobody (blank Trainee) and to an invisible-only Trainee, each with a marker.
function nobodyRows(cell, tag) {
  return {
    eval: [[daysAgo(3), 'Fto Able', cell, 'EMT', 'Phase 2', daysAgo(3)]],
    reflect: [[daysAgo(3), cell, 'ZQ' + tag + '-REFLECT']],
    urgent: [urgentRow(cell, '', '', '', 'ZQ' + tag + '-URGENT')],
    coaching: [[daysAgo(3), cell, 'Fto Able', 'ZQ' + tag + '-COACH', '']],
    skills: [[cell, 'ZQ' + tag + '-SKILL', 'IN PROGRESS', '', 'SK-9']]
  };
}
function joinWorld(nameCell) {
  const a = nobodyRows('', 'BLANK'), b = nobodyRows('​', 'INVIS');
  return world(PORTAL.MODE_PRODUCTION, {
    moreMaster: [masterRow(nameCell, 'EMT', 'Fto Able', 'Phase 2', '', 'ghost@example.invalid')],
    moreRoster: [rosterRow(nameCell, 'A', 'ghostfto@example.invalid')],
    eval: a.eval.concat(b.eval), reflect: a.reflect.concat(b.reflect), urgent: a.urgent.concat(b.urgent),
    coaching: a.coaching.concat(b.coaching), skills: a.skills.concat(b.skills) });
}
const markers = txt => (String(txt).match(/ZQ(BLANK|INVIS)-[A-Z]+/g) || []).filter((x, i, l) => l.indexOf(x) === i);
const NONAMES = ['​', 'Â', '  ‌﻿ ', '‍​', '   '];
NONAMES.forEach(cell => {
  const label = 'name cell ' + show(cell);
  joinWorld(cell);
  // the master row carries an email: it is not a trainee
  let r = refreshAs('ghost@example.invalid');
  ok(r.viewer.role === PORTAL.ROLE.NONE && markers(JSON.stringify(r)).length === 0,
     label + ': the master row\'s email does not sign in as a trainee (' + r.viewer.role + ') and sees no unattributed rows');
  // the roster row carries an email: it is not an officer
  r = refreshAs('ghostfto@example.invalid');
  ok(r.viewer.role === PORTAL.ROLE.NONE && !/Drew Delta/.test(JSON.stringify(r)),
     '  the roster row\'s email does not sign in as an FTO (' + r.viewer.role + ') and is not handed Drew Delta (blank ASSIGNED FTO)');
  // nobody opens a record, a person sheet or a report for it
  for (const who of ['division@example.invalid', 'able@example.invalid', 'avery@example.invalid', 'md@example.invalid']) {
    as(who);
    const e1 = threw(() => recordV1(cell));
    ok(/No name was given/.test(e1), '  recordV1(' + show(cell) + ') as ' + who.split('@')[0] + ' is refused: ' + show(e1).slice(0, 60));
  }
  for (const who of ['division@example.invalid', 'able@example.invalid']) {
    as(who);
    const e2 = threw(() => personDetailV1(cell));
    ok(/No name was given/.test(e2), '  personDetailV1 as ' + who.split('@')[0] + ' is refused: ' + show(e2).slice(0, 60));
  }
  as('division@example.invalid');
  const e3 = threw(() => traineeReportHtmlV1(cell));
  ok(/Pick a trainee/.test(e3), '  traineeReportHtmlV1 is refused: ' + show(e3).slice(0, 60));
  // the FTO assigned to it gets nothing extra, and nobody's screen lists it
  r = refreshAs('able@example.invalid');
  ok(r.data.trainees.every(t => normNameV1_(t.name)) && markers(JSON.stringify(r)).length === 0,
     '  Fto Able\'s list has no nameless trainee and no unattributed rows: ' + show(r.data.trainees.map(t => t.name)));
  r = refreshAs('division@example.invalid');
  ok(r.data.people.concat(r.data.closedPeople || []).every(p => normNameV1_(p.name)),
     '  the Division\'s people list has no nameless entry');
  r = refreshAs('avery@example.invalid');
  ok(r.viewer.role === PORTAL.ROLE.TRAINEE && markers(JSON.stringify(r)).length === 0,
     '  a named trainee still signs in and sees none of those rows');
  as('avery@example.invalid');
  ok(markers(JSON.stringify(recordV1('Avery Alpha'))).length === 0, '  nor in their own record');
});

// The per-name readers answer nothing for no name.
joinWorld('​');
ok(PORTAL_SOURCES.every(src => submissionsFromV1_(src, '').length === 0), 'submissionsFromV1_(source, "") is empty on every source');
ok(recordForV1_('​').total === 0 && recordForV1_('').total === 0, 'recordForV1_ of no name holds nothing');
ok(skillsForV1_('').length === 0, 'skillsForV1_("") is empty (a blank-trainee matrix row is nobody\'s)');
ok(evalHeatForV1_('').count === 0 && lastEvalForV1_('') === null, 'evalHeatForV1_ / lastEvalForV1_ of no name: nothing');
ok(coachingForV1_('').length === 0, 'coachingForV1_("") is empty');
ok(recordScopeV1_({ role: PORTAL.ROLE.DIVISION }, '​') === null &&
   recordScopeV1_({ role: PORTAL.ROLE.TRAINEE, traineeName: '' }, '') === null &&
   recordScopeV1_({ role: PORTAL.ROLE.FTO, name: 'Â' }, 'Drew Delta') === null,
   'recordScopeV1_: no scope for no name, for a trainee with no name, or for an FTO with no name');
ok(ftoProblemV1_({ fto: '​' }) === 'no training officer is named', 'an ASSIGNED FTO cell of invisible characters: "no training officer is named"');

// Medical Director: an urgent concern whose Trainee is invisible-only is unnamed; a queue item for no
// name keeps its place on the Medical Director's list but joins no evaluation and opens no record.
world(PORTAL.MODE_PRODUCTION, {
  urgent: [urgentRow('​ ', '', '', '', 'Conduct')],
  evalHeaders: H_EVAL_MD,
  evalRows: [[daysAgo(3), 'Fto Able', '', 'EMT', 'Phase 2', daysAgo(3), 'ZQBLANK-EVAL', '', 'Yes', ''],
             [daysAgo(3), 'Fto Able', '​', 'EMT', 'Phase 2', daysAgo(3), 'ZQINVIS-EVAL', '', 'Yes', '']],
  dq: [[daysAgo(1), '​', 'Clinical disagreement : Medical Director review', 'Division Chief of Training',
        new Date(Date.now() + 48 * 3600000), '', '', '', '']] });
as('md@example.invalid');
const mdH1 = refreshV1().data;
ok(mdH1.total === 1 && mdH1.cases[0].named === false && /nobody is named/.test(mdH1.cases[0].trainee),
   'MD: a concern whose Trainee holds only invisible characters is shown as "(nobody is named on this row)"');
ok(!('' in medicalOpenItemTraineesV1_()), 'medicalOpenItemTraineesV1_ has no entry for no name');
ok(markers(JSON.stringify(mdH1)).length === 0, 'MD: the queue item for no name carries no evaluation as its evidence: ' +
   show(markers(JSON.stringify(mdH1))));
ok(decisionEvidenceV1_({ trainee: '​', norm: '', item: 'Clinical disagreement : Medical Director review',
                         raisedAt: new Date() }).length === 0, 'decisionEvidenceV1_ for no name is empty');

// Owner tools: a name that normalises to '' is no name in every request they read.
world(PORTAL.MODE_STAGING);
PROPS[PORTAL_ASSIGN_PROPERTY] = '​ -> Fto Able; Drew Delta -> Â';
ok(assignRequestsV1_().length === 0, 'assignFto requests: an invisible-only trainee or officer is no request');
PROPS[PORTAL_RETIRE_PROPERTY] = '​‌: left';
ok(retireRequestsV1_().length === 0, 'retire requests: an invisible-only name is no request');
ok(whatIsAttachedV1_('​').activeTrainees.length === 0, 'whatIsAttachedV1_ of no name: nothing attached (not Drew Delta)');
PROPS[PORTAL_RENAME_PROPERTY] = '​ -> Someone Else; Fto Able -> ﻿';
ok(renamePairsV1_().length === 0, 'rename pairs: an invisible-only side is no pair');
ok(nameEmailPairsV1_('​​ ghost@example.invalid').length === 0, 'roster email lines: an invisible-only name is no line');
ok(parseAddTraineeRequestV1_('​​, ghost@example.invalid, EMT') === null &&
   parseAddTraineeRequestV1_({ name: '​ ', email: 'ghost@example.invalid', level: 'EMT' }).name === '',
   'add trainee: an invisible-only name is no name');
ok(parseAddFtoRequestV1_('​​, ghost@example.invalid, A') === null &&
   parseAddFtoRequestV1_({ name: 'Â', email: 'ghost@example.invalid' }).name === '',
   'add FTO: an invisible-only name is no name');
world(PORTAL.MODE_STAGING, { queue: [[daysAgo(1), '', 'SK-1', 'Skill A', '', 'OPEN', '']] });
const w0 = WRITES;
ok(cancelOpenSkillQueueForV1_('​') === 0 && WRITES === w0, 'closing "no name" cancels no blank-trainee queue row');

/* ================================================================== */
section('H2  rule S: a SHIFT that normalises to \'\' is unknown (01 and 22)');
/* ================================================================== */
for (const cell of ['​', 'Â', '  ﻿']) {
  world(PORTAL.MODE_PRODUCTION, { masterShift: { 'Avery Alpha': cell, 'Blake Bravo': 'B', 'Casey Charlie': 'A', 'Drew Delta': 'A' } });
  // 01 SHIFT that is no value is blank, so the assigned FTO's roster SHIFT (A) is used
  let s = refreshAs('sup.a@example.invalid').data;
  ok(s.trainees.some(t => t.name === 'Avery Alpha') && s.noShiftCount === 0,
     '01 SHIFT ' + show(cell) + ' is blank: Avery Alpha is read from Fto Able on the roster and is on the A list');
  ok(traineeShiftV1_({ shift: cell, fto: 'Fto Able' }, rosterShiftByNameV1_()).source === 'roster',
     '  traineeShiftV1_ falls through to the roster for that cell');
  let d = refreshAs('division@example.invalid').data;
  ok((d.people.find(p => p.name === 'Avery Alpha') || {}).shift === 'A' &&
     (d.people.find(p => p.name === 'Avery Alpha') || {}).shiftSource === 'roster', '  and the Division sees A, from the roster');
  world(PORTAL.MODE_PRODUCTION, { masterShift: { 'Avery Alpha': cell, 'Blake Bravo': 'B', 'Casey Charlie': 'A', 'Drew Delta': 'A' },
    roster: [rosterRow('Fto Able', '', 'able@example.invalid'), rosterRow('Fto Baker', 'B', 'baker@example.invalid')] });
  s = refreshAs('sup.a@example.invalid').data;
  d = refreshAs('division@example.invalid').data;
  ok(s.noShiftCount === 1 && !s.trainees.some(t => t.name === 'Avery Alpha') &&
     (d.noShift || []).map(x => x.name).join('|') === 'Avery Alpha',
     '  and with no roster shift either, the Division names Avery Alpha under shift not recorded: ' + show((d.noShift || []).map(x => x.name)));
  world(PORTAL.MODE_PRODUCTION, { roster: [rosterRow('Fto Able', cell, 'able@example.invalid'), rosterRow('Fto Baker', 'B', 'baker@example.invalid')] });
  ok(rosterShiftByNameV1_()['fto able'] === '', '22 SHIFT ' + show(cell) + ': rosterShiftByNameV1_ gives Fto Able no shift');
  s = refreshAs('sup.a@example.invalid').data;
  const sb = refreshAs('sup.b@example.invalid').data;
  d = refreshAs('division@example.invalid').data;
  const unknown = (d.noShift || []).map(x => x.name).sort().join('|');
  ok(!s.trainees.some(t => t.name === 'Avery Alpha') && !sb.trainees.some(t => t.name === 'Avery Alpha') &&
     s.noShiftCount === 3 && unknown === 'Avery Alpha|Casey Charlie|Drew Delta',
     '  Fto Able\'s trainee is counted (3 unknown) and named to the Division: ' + show(unknown));
}

/* ================================================================== */
section('H3  a supervisor whose shift setting normalises to \'\' sees nobody, and is told why');
/* ================================================================== */
{
  const SUPS = { 'sup.zw@example.invalid': '​', 'sup.sp@example.invalid': ' ', 'sup.nb@example.invalid': ' ',
                 'sup.ce@example.invalid': 'Â﻿', 'sup.empty@example.invalid': '' };
  world(PORTAL.MODE_PRODUCTION, { supervisors: SUPS, masterShift: { 'Avery Alpha': 'A', 'Blake Bravo': 'B', 'Casey Charlie': '' } });
  for (const e of ['sup.zw@example.invalid', 'sup.sp@example.invalid', 'sup.nb@example.invalid', 'sup.ce@example.invalid']) {
    const r = refreshAs(e);
    const txt = JSON.stringify(r.data);
    const named = MASTER_NAMES.filter(n => txt.indexOf(n) >= 0);
    ok(r.viewer.role === PORTAL.ROLE.SUPERVISOR && r.data.trainees.length === 0 && named.length === 0,
       'supervisor shift ' + show(SUPS[e]) + ': no trainees listed and no names in the payload ' + show(named));
    ok(r.data.shiftScoped === false && r.data.noShiftCount === 2,
       '  the count of trainees with no recorded shift is still given (' + r.data.noShiftCount + ')');
    const w = (r.data.warnings || []).filter(x => /shift setting could not be read/i.test(x));
    ok(w.length === 1 && /PORTAL_SUPERVISORS/.test(w[0]), '  and the screen says the shift setting could not be read: ' + show(w).slice(0, 120));
    ok(!/All shifts/.test(txt), '  it is not called "All shifts"');
    as(e);
    ok(/not able to open/i.test(threw(() => recordV1('Avery Alpha'))), '  and still opens no record');
  }
  const em = refreshAs('sup.empty@example.invalid');
  ok(em.viewer.role !== PORTAL.ROLE.SUPERVISOR && !MASTER_NAMES.some(n => JSON.stringify(em).indexOf(n) >= 0),
     'an empty configured value is no supervisor at all, and sees no names');
  const a = refreshAs('sup.a@example.invalid').data;
  ok(a.shiftScoped === true && a.trainees.map(t => t.name).join('|') === 'Avery Alpha' &&
     !(a.warnings || []).some(x => /shift setting/i.test(x)), 'the A supervisor is unchanged: Avery Alpha, no note');
}

/* ================================================================== */
section('H5 + H6  a listed other book that is trashed or cannot be opened');
/* ================================================================== */
const OTHER = 'OTHER-BOOK-SYNTHETIC-0000000002';
function withOther(state) {
  const B = world(PORTAL.MODE_PRODUCTION);
  const O = BOOKS[OTHER] = new Book(OTHER, 'Synthetic second tracker');
  tab(O, PORTAL.TAB.EVAL, H_EVAL, [[daysAgo(9), 'Fto Able', 'Avery Alpha', 'EMT', 'Phase 2', daysAgo(9)]]);
  PROPS['PORTAL_OTHER_SPREADSHEET_IDS'] = OTHER;
  if (state === 'trashed') TRASHED[OTHER] = true;
  if (state === 'unavailable') UNOPENABLE[OTHER] = true;
  return B;
}
function asOwner() { ACTIVE = 'owner@example.invalid'; EFFECTIVE = 'owner@example.invalid'; reset(); }
for (const state of ['trashed', 'unavailable']) {
  const want = state === 'trashed' ? /trash/i : /cannot be opened/i;
  withOther(state);
  asOwner();
  const note = runMergeForReal();
  ok(want.test(note) && !/Everything in the other spreadsheets is already here/.test(note),
     'H5 ' + state + ': runMergeForReal names the problem: ' + show(note.split('\n').slice(0, 3).join(' / ')).slice(0, 160));
  withOther(state);
  as('division@example.invalid');
  const rec = recordV1('Avery Alpha');
  ok(Array.isArray(rec.warnings) && rec.warnings.length === 1 && want.test(rec.warnings[0]) && rec.warnings[0].indexOf(OTHER) < 0,
     'H6 ' + state + ': the Division record view carries the warning, without the file id');
  as('avery@example.invalid');
  const own = recordV1('Avery Alpha');
  ok((own.warnings || []).some(w => want.test(w)), '  so does the trainee\'s own record');
  as('md@example.invalid');
  ok((recordV1('Avery Alpha').warnings || []).some(w => want.test(w)), '  and the Medical Director\'s urgent-only record');
  for (const who of ['division@example.invalid', 'able@example.invalid']) {
    as(who);
    const pd = personDetailV1('Avery Alpha');
    ok(Array.isArray(pd.warnings) && pd.warnings.some(w => want.test(w)) && JSON.stringify(pd).indexOf(OTHER) < 0,
       '  the person sheet detail (' + who.split('@')[0] + ') carries it');
  }
  as('division@example.invalid');
  const html = traineeReportHtmlV1('Avery Alpha');
  ok(want.test(html) && /left out/i.test(html) && html.indexOf(OTHER) < 0, '  and the printable report says so, without the file id');
}
withOther('available');
BOOKS[OTHER].sheets[PORTAL.TAB.EVAL].g = BOOKS['TGT-BOOK-SYNTHETIC-000000001'].sheets[PORTAL.TAB.EVAL].g.map(r => r.slice());
asOwner();
ok(runMergeForReal() === 'Nothing to bring across. Everything in the other spreadsheets is already here.',
   'H5 available, every row already here: the answer is unchanged');
withOther('available');
as('division@example.invalid');
ok((recordV1('Avery Alpha').warnings || []).length === 0 && (personDetailV1('Avery Alpha').warnings || []).length === 0 &&
   !/left out/i.test(traineeReportHtmlV1('Avery Alpha')), 'H6 available: no warning on the record, the sheet or the report');

/* ================================================================== */
section('H7  rule U note wording (the lead\'s list, matching detail)');
/* ================================================================== */
// [STATUS, note?] with RESOLUTION and DATE CLOSED blank. Expected values follow the lead's words:
// normalise, lower case, collapse spaces; begins with one of closed / resolved / complete / completed /
// done / case closed / no action (a whole word); and no whole-word negation (not, never, open, opened,
// reopen, reopened, re-opened, pending) and no word ending in n't / n’t.
const U_TABLE = [
  ['Closed', true], ['CLOSED', true], ['closed.', true], ['Closed?', true], ['Closed by TCO', true],
  ['Closed/Resolved', true], ['Closed-out', true], ['Case closed', true], ['Case Closed', true], ['Resolved', true],
  ['Complete', true], ['Completed by FTO', true], ['Done', true], ['Done?', true], ['No action', true],
  ['No action needed', true], ['No  action', true], ['Close', false], ['Close out', false], ['Closes', false],
  ['Closing', false], ['Closure', false], ['Closedown', false], ['Was closed', false], ['Already closed', false],
  ['Marked complete', false], ['Was resolved', false], ['Case resolved', false], ['Concern closed', false], ['TCO: closed', false],
  ['- Closed', false], ['1. Closed', false], ['"Closed"', false], ['Not closed', false], ['Closed, not resolved', false],
  ['Never closed', false], ['Open', false], ['Reopened', false], ['Re-opened', false], ['Closed (re-opened)', false],
  ['Closed - opened in error', false], ['Closed then reopened', false], ['Closed, reopen if needed', false], ['Pending closure', false],
  ['Resolved - pending review', false], ["Closed; can't confirm", false], ['Closed; can’t confirm', false],
  ['Closed; cannot confirm', true], ['Done - noted', true], ['Closed (notified TCO)', true], ['Completed - opening new case', true],
  ['Incomplete', false], ['Unresolved', false], ['Not complete', false], ['No further action', false],
  ['No action taken yet, pending', false], ['Handled', false], ['Finished', false], ['In progress', false],
  ['Opened and closed', false], ["Shouldn't be closed", false], ['Clos​ed', true], [' Closed', true],
  ['Closed﻿', true], ['ClÂosed', true]
];
ok(U_TABLE.length === 65, 'the table holds the 65 STATUS strings');
const COLS = [0, 1, 2];   // iRes, iStat, iShut
const uMiss = U_TABLE.filter(([st, want]) => {
  const s = urgentRowStateV1_(['', st, ''], COLS[0], COLS[1], COLS[2]);
  return !s.open || (s.note === URGENT_MARKED_CLOSED_NOTE_V1) !== want || (!want && s.note !== '');
});
ok(uMiss.length === 0, 'every STATUS gets the note exactly as the lead\'s list says (' + (65 - uMiss.length) + '/65)' +
   (uMiss.length ? ': ' + show(uMiss.map(x => x[0])) : ''));
U_TABLE.forEach(([st, want]) => {
  const s = urgentRowStateV1_(['', st, ''], 0, 1, 2);
  ok(s.open && (s.note !== '') === want, '  ' + show(st) + ' -> ' + (want ? 'note' : 'no note'));
});
ok(urgentRowStateV1_(['', 'Not closed', daysAgo(1)], 0, 1, 2).note === URGENT_MARKED_CLOSED_NOTE_V1 &&
   urgentRowStateV1_(['', 'Open', 'x'], 0, 1, 2).note === URGENT_MARKED_CLOSED_NOTE_V1,
   'a filled DATE CLOSED gives the note whatever STATUS says');
ok(urgentRowStateV1_(['', '', ' '], 0, 1, 2).note === '' && urgentRowStateV1_(['', '', '​ '], 0, 1, 2).note === '',
   'a DATE CLOSED of spaces or invisible characters is blank: no note');
ok(['Closed', 'Open', ''].every(st => { const s = urgentRowStateV1_(['Resolved on shift.', st, daysAgo(1)], 0, 1, 2);
     return !s.open && s.note === ''; }), 'a recorded resolution closes the row and never carries the note');
ok(urgentRowStateV1_(['', 'Closed', ''], -1, 1, -1).open === true && urgentRowStateV1_(['', 'Closed', ''], -1, 1, -1).note !== '',
   'no RESOLUTION column: open, with the note for a closing STATUS');
world(PORTAL.MODE_PRODUCTION, { urgent: [urgentRow('Avery Alpha', '', '', 'Closed; can’t confirm'),
                                          urgentRow('Blake Bravo', '', '', 'Case closed')] });
as('md@example.invalid');
const mdU = refreshV1().data;
ok(mdU.total === 2 && (mdU.cases.find(c => c.trainee === 'Avery Alpha') || {}).note === '' &&
   (mdU.cases.find(c => c.trainee === 'Blake Bravo') || {}).note === URGENT_MARKED_CLOSED_NOTE_V1,
   'MD screen: "Closed; can’t confirm" has no note, "Case closed" has it, both open');

/* ================================================================== */
section('H8  the staging seed\'s 04 URGENT CONCERNS RAW has the production columns');
/* ================================================================== */
{
  const GE = require(path.join(ROOT, 'staging/core/gas-emulator.js'));
  const PR = require(path.join(ROOT, 'staging/core/portal-runtime.js'));
  const pg = require(path.join(ROOT, 'staging/lib/page.js'));
  const portal = pg.loadPortal('sources');
  const rt = PR.createRuntime({ sources: portal.sources, files: portal.files, state: GE.emptyState(),
                                serviceUrl: 'http://127.0.0.1:1/exec' });
  PR.seedStaging(rt, { clock: '2026-08-19T10:00:00-04:00', fixtures: [] });
  const st = rt.state();
  const bk = st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID];
  const u = bk.sheets.find(s => s.name === '04 URGENT CONCERNS RAW');
  const hdr = (u.grid[3] || []).map(h => String(h == null ? '' : h).trim().toUpperCase());
  ok(['RESOLUTION (TCO)', 'DATE CLOSED', 'STATUS', 'OWNER'].every(h => hdr.indexOf(h) >= 0),
     'setUpStaging writes RESOLUTION (TCO), DATE CLOSED, STATUS and OWNER: ' + show(hdr));
  const row = u.grid[4] || [];
  ok(row[hdr.indexOf('RESOLUTION (TCO)')] === '' && row[hdr.indexOf('DATE CLOSED')] === '' && row[hdr.indexOf('STATUS')] === '' &&
     row[hdr.indexOf('OWNER')] === 'Division Chief of Training',
     'the seeded concern is open (no resolution), with OWNER stamped as the tracker stamps it');
  const md = PR.IDENTITIES.find(i => i.key === 'medical').email;
  const r = rt.rpc(md, 'refreshV1', []);
  const w = (r.ok && r.value.data.warnings) || [];
  ok(r.ok && r.value.data.total === 1 && !w.some(x => /has no RESOLUTION \(TCO\) column/.test(x)),
     'the sandbox Medical Director sees the open concern, with no "every one is treated as open" note: ' + show(w));
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
