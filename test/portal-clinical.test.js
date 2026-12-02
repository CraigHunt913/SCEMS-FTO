const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
// SCEMS Portal - portal-2.12.0 decisions, clinical review and calculations.
// Synthetic data only (invented people on example.invalid).
//
//   B-09  the Medical Director sees what is routed to her on 12 DECISION QUEUE
//   D8    an urgent concern with no trainee named still reaches her
//   B-06  sign-off writers map live headers (the typed reason is kept)
//   B-07  one REQUEST ID, one permanent sign-off; writers take the script lock
//   B-05  the portal never writes READINESS
//   B-12  progress bars use 15 SKILL CATALOG minimums, or show no "need"
//   D5 D10 D11 D12 A-R13 and name normalisation at the join boundaries
//
//   node test/portal-clinical.test.js

const fs = require('fs');
const path = require('path');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function threw(fn) { try { fn(); return ''; } catch (e) { return String(e.message || e); } }

let PROPS = {}, BOOKS = {}, ACTIVE = '', EFFECTIVE = 'owner@example.invalid';
let OPEN_THROWS = '', TRASHED = {}, FORM_OPENS = 0, FAIL_WRITES_ON = {}, LOCKS = [];

function FakeSheet(name, grid) { this.name = name; this.g = grid; }
FakeSheet.prototype.getName = function () { return this.name; };
FakeSheet.prototype.getLastRow = function () {
  for (let i = this.g.length - 1; i >= 0; i--) if ((this.g[i] || []).some(v => v !== '' && v != null)) return i + 1;
  return 0;
};
FakeSheet.prototype.getLastColumn = function () { return this.g.reduce((w, r) => Math.max(w, (r || []).length), 1); };
FakeSheet.prototype.getMaxRows = function () { return Math.max(this.g.length, 1000); };
FakeSheet.prototype.appendRow = function (r) {
  if (FAIL_WRITES_ON[this.name]) throw new Error('Service error: Spreadsheets (synthetic failure on ' + this.name + ')');
  this.g[this.getLastRow()] = r.slice(); return this;
};
['setFrozenRows', 'setColumnWidth', 'hideSheet', 'showSheet'].forEach(m => FakeSheet.prototype[m] = function () { return this; });
FakeSheet.prototype.getRange = function (r, c, nr, nc) {
  const sh = this, R = r, C = c, NR = nr || 1, NC = nc || 1;
  function guard() { if (FAIL_WRITES_ON[sh.name]) throw new Error('Service error: Spreadsheets (synthetic failure on ' + sh.name + ')'); }
  const api = {
    getValues: () => { const o = []; for (let i = 0; i < NR; i++) { const row = sh.g[R - 1 + i] || [], s = [];
      for (let j = 0; j < NC; j++) s.push(row[C - 1 + j] === undefined ? '' : row[C - 1 + j]); o.push(s); } return o; },
    getDisplayValues: () => api.getValues().map(x => x.map(String)),
    getValue: () => { const v = (sh.g[R - 1] || [])[C - 1]; return v === undefined ? '' : v; },
    setValue: v => { guard(); (sh.g[R - 1] = sh.g[R - 1] || [])[C - 1] = v; return api; },
    setValues: vs => { guard(); vs.forEach((row, i) => { sh.g[R - 1 + i] = sh.g[R - 1 + i] || [];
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
  openById: id => {
    if (OPEN_THROWS) throw new Error(OPEN_THROWS);
    if (!BOOKS[id]) throw new Error('No item with the given ID could be found: ' + id);
    return BOOKS[id];
  },
  getUi: () => { throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); },
  newDataValidation: () => ({ requireValueInList: () => ({ setAllowInvalid: () => ({ setHelpText: () => ({ build: () => ({}) }) }) }) })
};
global.DriveApp = {
  getFileById: id => ({ isTrashed: () => !!TRASHED[id], getName: () => (BOOKS[id] ? BOOKS[id].name : id) })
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
global.LockService = { getScriptLock: () => ({
  tryLock: () => { LOCKS.push('try'); return true; },
  waitLock: () => { LOCKS.push('wait'); },
  releaseLock: () => { LOCKS.push('release'); },
  hasLock: () => true }) };
global.Utilities = { formatDate: () => '2026-12-02 12:00:00' };
global.Logger = { log: () => {} };
global.ScriptApp = { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/DEPLOYMENT/exec' }) };
global.HtmlService = {
  createTemplate: () => { const t = {}; t.evaluate = () => ({ t, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }); return t; },
  createTemplateFromFile: () => { const t = {}; t.evaluate = () => ({ t, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }); return t; },
  XFrameOptionsMode: { DEFAULT: 'DEFAULT' }
};
let FORMS = {};
function FakeItem(title, choices) { this.title = title; this.choices = choices; }
FakeItem.prototype.getTitle = function () { return this.title; };
FakeItem.prototype.getType = function () { return 'LIST'; };
FakeItem.prototype.asListItem = function () { const it = this; return {
  getChoices: () => it.choices.map(c => ({ getValue: () => c })),
  setChoiceValues: function (v) { it.choices = v.slice(); return this; } }; };
global.FormApp = {
  ItemType: { LIST: 'LIST' },
  openById: id => { FORM_OPENS++; if (!FORMS[id]) throw new Error('no form ' + id); return FORMS[id]; }
};

const PORTAL_DIR = path.join(SCEMS_REPO_ROOT_, 'portal');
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
function asOwner() { ACTIVE = EFFECTIVE = 'owner@example.invalid'; reset(); }
function rowsOf(bookId, name) { const sh = BOOKS[bookId].sheets[name]; return sh ? sh.g.slice(HR).filter(r => r && r.some(v => v !== '' && v != null)) : []; }

/** A production-shaped book (live header spellings) and a sandbox, both synthetic. */
function world(mode, opts) {
  opts = opts || {};
  PROPS = {}; BOOKS = {}; OPEN_THROWS = ''; TRASHED = {}; FORM_OPENS = 0; FAIL_WRITES_ON = {}; LOCKS = []; reset();
  const P = BOOKS['PROD-BOOK'] = new Book('PROD-BOOK', 'Prod-shaped (synthetic)');
  const S = BOOKS['STG-BOOK'] = new Book('STG-BOOK', 'Sandbox (synthetic)');
  PROPS[PORTAL.PROPERTY_TARGET] = opts.target || 'PROD-BOOK';
  if (mode) PROPS[PORTAL.PROPERTY_MODE] = mode;
  PROPS['PORTAL_PRODUCTION_SPREADSHEET_ID'] = 'PROD-BOOK';
  PROPS['PORTAL_STAGING_SPREADSHEET_ID'] = 'STG-BOOK';
  PROPS['PORTAL_DIVISION_EMAILS'] = 'chief@example.invalid';
  PROPS['PORTAL_MEDICAL_EMAILS'] = 'md@example.invalid';
  PROPS['PORTAL_FORM_LINKS'] = 'OFF';
  [P, S].forEach(B => {
    tab(B, PORTAL.TAB.MASTER, ['Trainee', 'Employee ID', 'Level', 'How they came in', 'Training officer', 'Started',
      'Current Phase', 'Program status', 'Email address', 'Phase started', 'SHIFT'],
      [['Pat Medic', 'E1', 'Paramedic', 'A', 'Dana Fto', daysAgo(200), 'Phase 4', 'Active', 'pat@example.invalid', daysAgo(30), 'A'],
       ['Ada Emt', 'E2', 'EMT', 'A', 'Dana Fto', daysAgo(90), 'Phase 4', 'Active', 'ada@example.invalid', daysAgo(20), 'A'],
       ['Ann Aemt', 'E3', 'Advanced EMT', 'A', 'Dana Fto', daysAgo(120), 'Phase 4', 'Active', 'ann@example.invalid', daysAgo(25), 'A'],
       ['Ben Early', 'E4', 'EMT', 'A', 'Dana Fto', daysAgo(30), 'Phase 2', 'Active', 'ben@example.invalid', daysAgo(10), 'A']]);
    tab(B, PORTAL.TAB.ROSTER, ['FTO NAME', 'SHIFT', 'EMAIL', 'ACTIVE'], [['Dana Fto', 'A', 'dana@example.invalid', 'Y']]);
    tab(B, PORTAL.TAB.SKILLS, ['TRAINEE', 'SKILL', 'STAGE', 'LAST DATE', 'LAST FTO', 'LEVEL', 'Where this skill stands',
      'Signed off?', 'DOMAIN', 'SKILL ID', 'Successful', 'Independent', 'Separate days', 'Different FTOs'],
      [['Pat Medic', 'Skill A', 'I', daysAgo(3), 'Dana Fto', 'Paramedic', 'SIGNED OFF', 'SIGNED OFF', 'D', 'SK-1', 3, 2, 2, 2],
       ['Ada Emt', 'Skill A', 'I', daysAgo(3), 'Dana Fto', 'EMT', 'SIGNED OFF', 'SIGNED OFF', 'D', 'SK-1', 3, 2, 2, 2],
       ['Ann Aemt', 'Skill A', 'I', daysAgo(3), 'Dana Fto', 'Advanced EMT', 'SIGNED OFF', 'SIGNED OFF', 'D', 'SK-1', 3, 2, 2, 2],
       ['Ben Early', 'Skill B', 'I', daysAgo(3), 'Dana Fto', 'EMT', 'READY FOR VALIDATION', '', 'D', 'SK-2', 3, 2, 2, 2]]);
    tab(B, PORTAL.TAB.QUEUE, ['Ready since', 'TRAINEE', 'SKILL ID', 'DOMAIN', 'SKILL', 'Evidence so far', 'DECISION', 'DECIDED BY',
      'DECISION DATE', 'EXPIRATION', 'Reason for the decision', 'RECORD STATUS', 'Last evidence', 'REVIEW', 'REQUEST ID', 'RECORD'],
      [[daysAgo(1), 'Ben Early', 'SK-2', 'D', 'Skill B', '3 / 2 / 2 / 2', '', '', '', '', '', 'OPEN', daysAgo(3), '', 'QR-1', false]]);
    tab(B, PORTAL.TAB.SIGNOFF, ['DECISION ID', 'TIMESTAMP', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION', 'DECIDED BY',
      'DECISION DATE', 'EXPIRATION', 'Reason given', 'SOURCE QUEUE ROW', 'Standard used', 'REQUEST ID', 'SUPERSEDES',
      'DECIDED BY PERSON ID', 'WRITER VERSION'], []);
    tab(B, PORTAL.TAB.EVAL, ['Timestamp', 'FTO name', 'Trainee', 'Shift date'],
      [[daysAgo(2), 'Dana Fto', 'Pat Medic', daysAgo(2)], [daysAgo(2), 'Dana Fto', 'Ada Emt', daysAgo(2)],
       [daysAgo(2), 'Dana Fto', 'Ben Early', daysAgo(2)]]);
    tab(B, PORTAL.TAB.REFLECT, ['Timestamp', 'Trainee', 'What went well', 'What was hard', 'What I want to work on'], []);
    tab(B, PORTAL.TAB.URGENT, ['Timestamp', 'TRAINING OFFICER CONTACTED', 'Reporter', 'Role', 'Trainee', 'Date', 'Shift',
      'Category', 'What Happened', 'Action Taken', 'RESOLUTION (TCO)', 'DATE CLOSED', 'STATUS', 'OWNER'], []);
    tab(B, PORTAL.TAB.EVIDENCE, ['EVENT ID', 'TRAINEE', 'SKILL ID', 'SKILL', 'Accepted?'], []);
    tab(B, PORTAL.TAB.COACHING, ['DATE', 'TRAINEE', 'FROM', 'NOTE', 'ACKNOWLEDGED'], []);
    tab(B, PORTAL.TAB.AUDIT, ['WHEN', 'WHAT', 'WHO', 'DETAIL', 'VERSION'], []);
    tab(B, PORTAL.TAB.ACKS, ['WHEN', 'TRAINEE', 'FINDING', 'WHO', 'NOTE', 'HOLDS UNTIL'], []);
    tab(B, '92 ASSIGNMENT HISTORY', ['ASSIGNMENT ID', 'PERSON ID', 'TRAINEE', 'LEVEL', 'ENTRY PROFILE', 'FTO', 'FTO PERSON ID',
      'PHASE', 'PHASE START', 'STATUS', 'OPENED', 'CLOSED', 'SOURCE', 'NOTES'], []);
    tab(B, '16 DECISIONS RAW', ['TIMESTAMP', 'FILED BY', 'ROLE', 'TRAINEE', 'ITEM TYPE', 'DECISION', 'RATIONALE',
      'EFFECTIVE DATE', 'PHASE AT DECISION'], []);
  });
  FORMS = {};
  PORTAL_FORMS.filter(f => !f.retired).forEach(f => {
    FORMS[f.id] = { getItems: () => [new FakeItem('Trainee', ['Pat Medic']), new FakeItem('FTO name', ['Dana Fto'])] };
    const items = FORMS[f.id].getItems();
    FORMS[f.id].getItems = () => items;
  });
  return P;
}

/* The live 12 DECISION QUEUE: header misaligned one column from E (A-D04);
   data in the positions the tracker writes. */
const DQ_LIVE_HEADER = ['Raised', 'TRAINEE', 'What it is', 'OWNER', '', 'Due', 'DECISION', 'DECIDED BY', 'Decided on', 'STATUS'];
function hoursFromNow(h) { return new Date(Date.now() + h * 3600000); }
function clinicalWorld(mode) {
  world(mode || PORTAL.MODE_PRODUCTION);
  ['PROD-BOOK', 'STG-BOOK'].forEach(id => {
    const B = BOOKS[id];
    tab(B, PORTAL.TAB.EVAL, ['Timestamp', 'FTO', 'Trainee', 'Shift Date', 'Strength', 'Improve', 'Advancement Review', 'Clinical Disagreement'],
      [[hoursFromNow(-30), 'Dana Fto', 'Pat Medic', hoursFromNow(-30), 'synthetic strength text', 'synthetic improve text', 'No', 'Yes'],
       [hoursFromNow(-200), 'Dana Fto', 'Pat Medic', hoursFromNow(-200), 'older synthetic', 'older synthetic', 'No', 'No'],
       [daysAgo(2), 'Dana Fto', 'Ada Emt', daysAgo(2), 'x', 'y', 'No', 'No'],
       [daysAgo(2), 'Dana Fto', 'Ben Early', daysAgo(2), 'x', 'y', 'No', 'No'],
       [hoursFromNow(-100), 'Dana Fto', 'Ann Aemt', hoursFromNow(-100), 'adv strength', 'adv improve', 'Yes', 'No']]);
    tab(B, PORTAL.TAB.DECISION_QUEUE, DQ_LIVE_HEADER, [
      // open, routed to the MD (clinical), raised 30h ago -> 42h left
      [hoursFromNow(-30), 'Pat Medic', 'Clinical disagreement : Medical Director review', 'Division Chief of Training', hoursFromNow(42), '', '', '', ''],
      // open advancement awaiting the MD (dual), overdue
      [hoursFromNow(-100), 'Ann Aemt', 'Advancement review', 'Division Chief of Training', hoursFromNow(-28), '', 'AWAITING MEDICAL DIRECTOR', '', ''],
      // open NRT item: not the MD's
      [hoursFromNow(-10), 'Ben Early', 'NRT outcome : extend / reassign / release', 'Division Chief of Training', hoursFromNow(62), '', '', '', ''],
      // closed clinical item: not shown
      [hoursFromNow(-400), 'Ada Emt', 'Clinical disagreement : Medical Director review', 'Division Chief of Training', hoursFromNow(-328), 'Reviewed : No Action', 'Medical Director', hoursFromNow(-300), 'CLOSED'],
      // seeded empty row (formula only)
      ['', '', '', '', '', '', '', '', '']]);
  });
  BOOKS['PROD-BOOK'].sheets['16 DECISIONS RAW'].g.push(
    [hoursFromNow(-90), 'Chief One', 'Division Chief of Training', 'Ann Aemt', 'Advancement review', 'Released', 'synthetic rationale', '', 'Phase 4']);
  reset();
}

/* ================================================================== */
section('B-09  The Medical Director sees what is routed to her, read only');
/* ================================================================== */
clinicalWorld(PORTAL.MODE_LIVE);
PROPS['PORTAL_FORM_LINKS'] = 'ON';
PROPS['PORTAL_FORM_URL_DECISION_RECORD'] = 'https://docs.google.com/forms/d/e/DECISION/viewform';
PROPS['PORTAL_FORM_FIELDS_DECISION_RECORD'] = JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null } });
as('md@example.invalid');
let r = refreshV1();
const md = r.data;
ok(r.error === '' && Array.isArray(md.decisions), 'the medical payload has decisions');
ok(Array.isArray(md.cases) && typeof md.total === 'number' && Array.isArray(md.warnings), 'and keeps cases, total and warnings');
ok(md.decisionsTotal === 2 && md.decisions.length === 2, 'exactly the two open MD-routed items (got ' + md.decisionsTotal + ')');
const ann = md.decisions[0], pat = md.decisions[1];
ok(ann.trainee === 'Ann Aemt' && pat.trainee === 'Pat Medic', 'oldest deadline first (the overdue one leads)');
ok(pat.item === 'Clinical disagreement : Medical Director review', 'the item text is the queue text');
ok(typeof pat.raised === 'string' && typeof pat.due === 'string' && pat.due === hoursFromNow(42).toDateString(),
   'raised and due are display strings, and due is the queue\'s 72-hour date');
ok(pat.hoursLeft >= 40 && pat.hoursLeft <= 42 && pat.overdue === false, 'hoursLeft counts down (' + pat.hoursLeft + 'h)');
ok(ann.overdue === true && ann.hoursLeft < 0, 'an overdue item says so (' + ann.hoursLeft + 'h)');
ok(/AWAITING MEDICAL DIRECTOR/.test(ann.status), 'the awaiting status is shown');
ok(pat.owner === 'Division Chief of Training', 'owner is the queue\'s OWNER cell');
ok(pat.evidence.length === 1 && /Shift evaluation by Dana Fto/.test(pat.evidence[0].label) &&
   /Clinical disagreement marked Yes/.test(pat.evidence[0].summary) && /synthetic strength/.test(pat.evidence[0].summary),
   'the evaluation that raised the clinical item is the evidence');
ok(ann.evidence.some(e => /Division Chief of Training/.test(e.label) && /Released/.test(e.summary)) &&
   ann.evidence.some(e => /Shift evaluation/.test(e.label) && /Advancement review marked Yes/.test(e.summary)),
   'the awaiting advancement carries the Division Chief\'s record and the evaluation that asked for it');
ok(/DECISION\/viewform\?usp=pp_url&entry\.111=Pat(%20|\+)Medic/.test(pat.decisionFormUrl),
   'decisionFormUrl is the Training Decision Record, prefilled with the trainee');
ok(!/Ben Early/.test(JSON.stringify(md.decisions)) && !/Ada Emt/.test(JSON.stringify(md.decisions)),
   'an NRT item and a closed item are not shown');
ok(md.decisions.every(d => !(d.raised instanceof Date) && !(d.due instanceof Date)), 'no Date objects reach the page');

PROPS['PORTAL_FORM_LINKS'] = 'OFF'; reset(); as('md@example.invalid');
ok(refreshV1().data.decisions.every(d => d.decisionFormUrl === ''), 'with form links off, decisionFormUrl is empty');

section('B-09  The Medical Director\'s record scope widens only where an item is routed to her');
clinicalWorld(PORTAL.MODE_LIVE);
as('md@example.invalid');
const recPat = recordV1('Pat Medic');
ok(recPat.sections.some(s => s.key === 'EVAL'), 'with an open MD item, she can open the trainee\'s shift evaluations');
ok(recPat.sections.every(s => s.key === 'EVAL' || s.key === 'URGENT'), 'and nothing else of routine training detail');
const recBen = recordV1('Ben Early');
ok(!recBen.sections.some(s => s.key === 'EVAL'), 'a trainee with no item routed to her stays urgent-only');
const recAda = recordV1('Ada Emt');
ok(!recAda.sections.some(s => s.key === 'EVAL'), 'a CLOSED clinical item does not widen it');
const recPatSpaced = recordV1('  pat   MEDIC ');
ok(recPatSpaced.sections.some(s => s.key === 'EVAL'), 'the join tolerates case and spacing in the name');

section('B-09  No new Medical Director write action');
clinicalWorld(PORTAL.MODE_LIVE);
as('md@example.invalid');
ok(/Only the Training Division/.test(threw(() => approveSignoffV1(5, 'synthetic reason', 'QR-1'))), 'approveSignoffV1 still refuses her');
ok(/Only the Training Division/.test(threw(() => releaseTraineeV1('Pat Medic', 'synthetic reason'))), 'releaseTraineeV1 still refuses her');
const dqBefore = JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g);
refreshV1(); recordV1('Pat Medic');
ok(JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g) === dqBefore, '12 DECISION QUEUE is never written');

section('B-09  12 DECISION QUEUE read tolerantly');
clinicalWorld(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g[HR - 1] =
  ['Raised', 'TRAINEE', 'What it is', 'OWNER', 'Due', 'DECISION', 'DECIDED BY', 'Decided on', 'STATUS'];
as('md@example.invalid');
ok(refreshV1().data.decisionsTotal === 2, 'a corrected header (B-13) reads the same items');
clinicalWorld(PORTAL.MODE_PRODUCTION);
delete BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE];
as('md@example.invalid');
r = refreshV1();
ok(r.error === '' && r.data.decisionsTotal === 0 && r.data.warnings.some(w => /12 DECISION QUEUE is not in this spreadsheet/.test(w)),
   'a missing 12 DECISION QUEUE is a warning, not an error');
clinicalWorld(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g[HR - 1] = ['When', 'Who', 'Thing'];
as('md@example.invalid');
r = refreshV1();
ok(r.data.decisionsTotal === 0 && r.data.warnings.some(w => /layout/.test(w)), 'an unknown layout is said out loud, not guessed at');

/* ================================================================== */
section('D8  An open urgent concern with no trainee named still reaches her');
/* ================================================================== */
clinicalWorld(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.URGENT].g.push(
  [daysAgo(1), 'Yes', 'Dana Fto', 'FTO', 'Pat Medic', daysAgo(1), 'A', 'Airway', 'synthetic', 'synthetic', '', '', '', ''],
  [daysAgo(2), 'Yes', 'Dana Fto', 'FTO', '', daysAgo(2), 'A', 'Medication', 'synthetic unnamed', 'synthetic', '', '', '', ''],
  [daysAgo(3), 'Yes', 'Dana Fto', 'FTO', 'Ada Emt', daysAgo(3), 'A', 'Airway', 'synthetic', 'synthetic', 'done', daysAgo(1), 'CLOSED', '']);
as('md@example.invalid');
const mdc = refreshV1().data;
ok(mdc.total === 2 && mdc.cases.length === 2, 'both open concerns are counted (got ' + mdc.total + ')');
const unnamed = mdc.cases.filter(c => c.trainee === '(nobody is named on this row)')[0];
ok(!!unnamed && unnamed.named === false && /synthetic unnamed/.test(unnamed.what), 'the unnamed one is shown, marked named:false');
ok(mdc.cases.filter(c => c.trainee === 'Pat Medic')[0].named === true, 'a named one is named:true');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;
