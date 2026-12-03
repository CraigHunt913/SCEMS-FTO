const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
// The portal's script zone (appsscript.json), so staging dates are checked where they are read.
process.env.TZ = 'America/New_York';
// SCEMS Portal - portal-2.12.0 decisions, clinical review and calculations.
// Synthetic data only (invented people on example.invalid).
//
//   B-09  the Medical Director sees what is routed to that role on 12 DECISION QUEUE
//   D8    an urgent concern with no trainee named still reaches the Medical Director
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
FakeSheet.prototype.clear = function () { this.g = []; return this; };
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
  create: n => { const b = new Book('NEW-BOOK', n); b.deleteSheet = function (sh) { delete this.sheets[sh.name]; }; BOOKS['NEW-BOOK'] = b; return b; },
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
let LOCK_BUSY = false;
global.LockService = { getScriptLock: () => ({
  tryLock: () => { LOCKS.push('try'); return !LOCK_BUSY; },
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
    // A second Paramedic in Phase 4, whose release is waiting on the Medical
    // Director (owner decision D-2: the two keys are for Paramedic only).
    B.sheets[PORTAL.TAB.MASTER].g.push(
      ['Mia Medic', 'E5', 'Paramedic', 'A', 'Dana Fto', daysAgo(150), 'Phase 4', 'Active', 'mia@example.invalid', daysAgo(15), 'A']);
    tab(B, PORTAL.TAB.EVAL, ['Timestamp', 'FTO', 'Trainee', 'Shift Date', 'Strength', 'Improve', 'Advancement Review', 'Clinical Disagreement'],
      [[hoursFromNow(-30), 'Dana Fto', 'Pat Medic', hoursFromNow(-30), 'synthetic strength text', 'synthetic improve text', 'No', 'Yes'],
       [hoursFromNow(-200), 'Dana Fto', 'Pat Medic', hoursFromNow(-200), 'older synthetic', 'older synthetic', 'No', 'No'],
       [daysAgo(2), 'Dana Fto', 'Ada Emt', daysAgo(2), 'x', 'y', 'No', 'No'],
       [daysAgo(2), 'Dana Fto', 'Ben Early', daysAgo(2), 'x', 'y', 'No', 'No'],
       [hoursFromNow(-100), 'Dana Fto', 'Mia Medic', hoursFromNow(-100), 'adv strength', 'adv improve', 'Yes', 'No'],
       [hoursFromNow(-120), 'Dana Fto', 'Ann Aemt', hoursFromNow(-120), 'adv strength', 'adv improve', 'Yes', 'No']]);
    tab(B, PORTAL.TAB.DECISION_QUEUE, DQ_LIVE_HEADER, [
      // open, routed to the MD (clinical), raised 30h ago -> 42h left
      [hoursFromNow(-30), 'Pat Medic', 'Clinical disagreement : Medical Director review', 'Division Chief of Training', hoursFromNow(42), '', '', '', ''],
      // open advancement awaiting the MD (a Paramedic, two keys), overdue
      [hoursFromNow(-100), 'Mia Medic', 'Advancement review', 'Division Chief of Training', hoursFromNow(-28), '', 'AWAITING MEDICAL DIRECTOR', '', ''],
      // an Advanced EMT's advancement marked AWAITING MEDICAL DIRECTOR before D-2: not the MD's any more
      [hoursFromNow(-120), 'Ann Aemt', 'Advancement review', 'Division Chief of Training', hoursFromNow(-48), '', 'AWAITING MEDICAL DIRECTOR', '', ''],
      // open NRT item: not the MD's
      [hoursFromNow(-10), 'Ben Early', 'NRT outcome : extend / reassign / release', 'Division Chief of Training', hoursFromNow(62), '', '', '', ''],
      // closed clinical item: not shown
      [hoursFromNow(-400), 'Ada Emt', 'Clinical disagreement : Medical Director review', 'Division Chief of Training', hoursFromNow(-328), 'Reviewed : No Action', 'Medical Director', hoursFromNow(-300), 'CLOSED'],
      // seeded empty row (formula only)
      ['', '', '', '', '', '', '', '', '']]);
  });
  BOOKS['PROD-BOOK'].sheets['16 DECISIONS RAW'].g.push(
    [hoursFromNow(-90), 'Chief One', 'Division Chief of Training', 'Mia Medic', 'Advancement review', 'Released', 'synthetic rationale', '', 'Phase 4'],
    [hoursFromNow(-110), 'Chief One', 'Division Chief of Training', 'Ann Aemt', 'Advancement review', 'Released', 'synthetic rationale', '', 'Phase 4']);
  reset();
}

/* ================================================================== */
section('B-09  The Medical Director sees what is routed to that role, read only');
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
const ann = md.decisions[0], pat = md.decisions[1];   // `ann` is now Mia Medic's advancement (D-2)
ok(ann.trainee === 'Mia Medic' && pat.trainee === 'Pat Medic', 'oldest deadline first (the overdue one leads)');
ok(!/Ann Aemt/.test(JSON.stringify(md.decisions)),
   'an Advanced EMT\'s advancement is not routed to the Medical Director, even marked AWAITING MEDICAL DIRECTOR (D-2)');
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

section('B-09  The Medical Director\'s record scope widens only where an item is routed to that role');
clinicalWorld(PORTAL.MODE_LIVE);
as('md@example.invalid');
const recPat = recordV1('Pat Medic');
ok(recPat.sections.some(s => s.key === 'EVAL'), 'with an open MD item, the Medical Director can open the trainee\'s shift evaluations');
ok(recPat.sections.every(s => s.key === 'EVAL' || s.key === 'URGENT'), 'and nothing else of routine training detail');
const recBen = recordV1('Ben Early');
ok(!recBen.sections.some(s => s.key === 'EVAL'), 'a trainee with no item routed to the Medical Director stays urgent-only');
const recAda = recordV1('Ada Emt');
ok(!recAda.sections.some(s => s.key === 'EVAL'), 'a CLOSED clinical item does not widen it');
const recPatSpaced = recordV1('  pat   MEDIC ');
ok(recPatSpaced.sections.some(s => s.key === 'EVAL'), 'the join tolerates case and spacing in the name');

section('B-09  No new Medical Director write action');
clinicalWorld(PORTAL.MODE_LIVE);
as('md@example.invalid');
ok(/Only the Training Division/.test(threw(() => approveSignoffV1(5, 'synthetic reason', 'QR-1'))), 'approveSignoffV1 still refuses the Medical Director');
ok(/Only the Training Division/.test(threw(() => releaseTraineeV1('Pat Medic', 'synthetic reason'))), 'releaseTraineeV1 still refuses the Medical Director');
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

section('B-09  The list closes a row by the tracker\'s exact rule: DECISION filled, or STATUS reads CLOSED (review3 5c)');
// The tracker's decisionQueueRowClosedV20_8_: a row is closed when DECISION
// is filled or STATUS, trimmed, is exactly CLOSED (any case). Since round 3
// the portal uses the same test (it used a prefix match, /^CLOSED/i).
// Production STATUS is a formula giving OPEN, BREACHED or CLOSED.
clinicalWorld(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g.push(
  [hoursFromNow(-50), 'Ben Early', 'Clinical disagreement : Medical Director review', 'Division Chief of Training', hoursFromNow(22), '', '', '', 'CLOSED'],
  [hoursFromNow(-60), 'Ada Emt', 'Clinical disagreement : Medical Director review', 'Division Chief of Training', hoursFromNow(12), '', '', '', ' closed ']);
as('md@example.invalid');
r = refreshV1();
ok(r.data.decisionsTotal === 2 && !/Ben Early|Ada Emt/.test(JSON.stringify(r.data.decisions)),
   'a clinical row with a blank DECISION and STATUS CLOSED (any case, spaced) is not routed (got ' + r.data.decisionsTotal + ')');
ok(!recordV1('Ben Early').sections.some(s => s.key === 'EVAL'), 'and does not widen the Medical Director\'s record scope');
clinicalWorld(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g.push(
  [hoursFromNow(-80), 'Ben Early', 'Clinical disagreement : Medical Director review', 'Division Chief of Training', hoursFromNow(-8), '', '', '', 'BREACHED']);
as('md@example.invalid');
r = refreshV1();
ok(r.data.decisionsTotal === 3 && r.data.decisions.some(x => x.trainee === 'Ben Early' && x.overdue === true),
   'a BREACHED row with a blank DECISION is still open and routed');
clinicalWorld(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE].g.push(
  [hoursFromNow(-80), 'Ben Early', 'Clinical disagreement : Medical Director review', 'Division Chief of Training', hoursFromNow(-8), '', '', '', 'CLOSED - see notes']);
as('md@example.invalid');
r = refreshV1();
ok(r.data.decisionsTotal === 3 && r.data.decisions.some(x => x.trainee === 'Ben Early'),
   'STATUS that only starts with CLOSED does not close a row with a blank DECISION, as in the tracker (not a prefix match)');

/* ================================================================== */
section('D8  An open urgent concern with no trainee named still reaches the Medical Director');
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

let msg = '';
function q1(bookId) { return rowsOf(bookId, PORTAL.TAB.QUEUE)[0]; }
// Interface D (shared rule V): every approve / return says which desk row it
// means. Row 5 is Ben Early / Skill B, QR-1.
const BEN = { trainee: 'Ben Early', skill: 'Skill B', requestId: 'QR-1', requested: '1 day ago' };

/* ================================================================== */
section('B-06  Sign-off writers map the live headers: the typed reason is kept');
/* ================================================================== */
world(PORTAL.MODE_LIVE);
as('chief@example.invalid');
approveSignoffV1(5, 'Directly observed and verified (synthetic)', 'QR-1', BEN);
const so = BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.SIGNOFF];
const soHdr = so.g[HR - 1], soRow = so.g[HR];
ok(/Directly observed/.test(String(soRow[soHdr.indexOf('Reason given')])), 'the permanent row carries the reason under "Reason given"');
ok(soRow[soHdr.indexOf('WRITER VERSION')] === PORTAL.VERSION && soRow[soHdr.indexOf('REQUEST ID')] === 'QR-1',
   'and the writer version and request id');

world(PORTAL.MODE_LIVE);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.SKILLS].g.push(
  ['Ben Early', 'Skill C', 'I', daysAgo(2), 'Dana Fto', 'EMT', 'READY FOR VALIDATION', '', 'D', 'SK-3', 2, 1, 2, 1]);
as('chief@example.invalid');
acceptSkillV1('Ben Early', 'SK-3', 'Skill C', 'synthetic: watched it myself');
const qsh = BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.QUEUE];
const qHdr = qsh.g[HR - 1], qNew = rowsOf('PROD-BOOK', PORTAL.TAB.QUEUE).filter(r => r[2] === 'SK-3')[0];
ok(qNew && qNew[qHdr.indexOf('Ready since')] instanceof Date, 'a portal-added queue row fills "Ready since"');
ok(qNew && /2 successful/.test(String(qNew[qHdr.indexOf('Evidence so far')])), 'and "Evidence so far"');
ok(qNew && qNew[qHdr.indexOf('Last evidence')] instanceof Date, 'and "Last evidence"');
ok(qNew && /watched it myself/.test(String(qNew[qHdr.indexOf('Reason for the decision')])), 'and the reason under "Reason for the decision"');

/* ================================================================== */
section('B-07 / D13  One request, one permanent sign-off; writers hold the lock');
/* ================================================================== */
world(PORTAL.MODE_LIVE);
as('chief@example.invalid');
readTabV1_(PORTAL.TAB.QUEUE);
const staleQueue = TAB_CACHE_V1[PORTAL.TAB.QUEUE];
const snapRows = JSON.parse(JSON.stringify(staleQueue.rows));
LOCKS = [];
approveSignoffV1(5, 'first execution reason', 'QR-1', BEN);
ok(LOCKS[0] === 'try' && LOCKS[LOCKS.length - 1] === 'release', 'the decision ran under the script lock (' + LOCKS.join(',') + ')');
TAB_CACHE_V1 = {}; TAB_CACHE_V1[PORTAL.TAB.QUEUE] = Object.assign({}, staleQueue, { rows: snapRows });
msg = threw(() => approveSignoffV1(5, 'second execution reason', 'QR-1', BEN));
ok(/not OPEN|already has a permanent sign-off/.test(msg), 'an execution that read before the first wrote is refused');
ok(rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF).length === 1, 'exactly one permanent sign-off row for the request');

world(PORTAL.MODE_LIVE);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.SIGNOFF].g.push(['SD-T-1', daysAgo(1), 'Ben Early', 'SK-2', 'Skill B', 'Approve sign-off',
  'tracker@example.invalid', daysAgo(1), '', 'tracker reason', 5, '', 'QR-1', '', '', 'v20.7.1']);
as('chief@example.invalid');
msg = threw(() => approveSignoffV1(5, 'synthetic reason text', 'QR-1', BEN));
ok(/already has a permanent sign-off/.test(msg) && /SD-T-1/.test(msg),
   'a REQUEST ID already on 21 SKILL SIGN-OFF LOG is refused even while the queue row still reads OPEN');
ok(rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF).length === 1 && q1('PROD-BOOK')[11] === 'OPEN', 'and nothing was written');

world(PORTAL.MODE_LIVE);
LOCK_BUSY = true;
as('chief@example.invalid');
msg = threw(() => approveSignoffV1(5, 'synthetic reason text', 'QR-1', BEN));
ok(/Someone else is saving/.test(msg) && rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF).length === 0,
   'when the lock is busy the decision is refused and nothing is written');
['advanceTraineePhaseV1', 'releaseTraineeV1', 'closeTraineeV1'].forEach(fn => {
  ok(/Someone else is saving/.test(threw(() => eval(fn)('Ben Early', 'synthetic reason text'))), fn + ' takes the same lock');
});
ok(/Someone else is saving/.test(threw(() => addTraineeV1({ name: 'Casey Holt', email: 'casey@example.invalid', level: 'EMT' }))),
   'addTraineeV1 takes the same lock');
ok(/Someone else is saving/.test(threw(() => refreshValidationQueueV1())), 'refreshValidationQueueV1 takes the same lock');
LOCK_BUSY = false;

/* ================================================================== */
section('B-05  The portal never writes READINESS');
/* ================================================================== */
['NEEDS REVIEW', 'MORE EVIDENCE REQUIRED', 'REVALIDATION REQUIRED'].forEach(state => {
  world(PORTAL.MODE_LIVE);
  const PB = BOOKS['PROD-BOOK'];
  PB.sheets[PORTAL.TAB.SKILLS].g[HR + 3][6] = state;                    // Ben Early / Skill B
  PB.sheets[PORTAL.TAB.QUEUE].g.length = HR;
  tab(PB, PORTAL.TAB.EVIDENCE, ['EVENT ID', 'TIMESTAMP', 'SHIFT DATE', 'TRAINEE', 'Level then', 'PHASE', 'FTO', 'SKILL ID', 'DOMAIN',
    'SKILL', 'CONTEXT', 'STAGE', 'OUTCOME', 'Prompting needed', 'Call number', 'What the FTO wrote', 'SOURCE FORM', 'SOURCE ROW', 'Accepted?'],
    [['E1', daysAgo(9), daysAgo(9), 'Ben Early', 'EMT', 'Phase 2', 'Fto One', 'SK-2', 'D', 'Skill B', 'Patient care', 'P', 'Successful', '', '', '', '', '', 'ACCEPTED'],
     ['E2', daysAgo(8), daysAgo(8), 'Ben Early', 'EMT', 'Phase 2', 'Fto Two', 'SK-2', 'D', 'Skill B', 'Patient care', 'I', 'Successful', '', '', '', '', '', 'ACCEPTED'],
     ['E3', daysAgo(7), daysAgo(7), 'Ben Early', 'EMT', 'Phase 2', 'Fto One', 'SK-2', 'D', 'Skill B', 'Patient care', 'I', 'Successful', '', '', '', '', '', 'ACCEPTED'],
     ['E4', daysAgo(1), daysAgo(1), 'Ben Early', 'EMT', 'Phase 2', 'Fto Two', 'SK-2', 'D', 'Skill B', 'Patient care', 'I', 'Unsuccessful / unsafe', '', '', '', '', '', 'ACCEPTED']]);
  as('chief@example.invalid');
  const out = syncMatrixFromEvidenceV1();
  ok(PB.sheets[PORTAL.TAB.SKILLS].g[HR + 3][6] === state && out.markedReady === 0,
     state + ' survives a portal sync (readiness untouched)');
  ok(rowsOf('PROD-BOOK', PORTAL.TAB.QUEUE).length === 0, state + ': and no OPEN queue row is created for it');
});

/* ================================================================== */
section('B-12  Progress bars use 15 SKILL CATALOG minimums, or show no "need"');
/* ================================================================== */
const CAT_HDR = ['SKILL ID', 'DOMAIN', 'SKILL', 'EMT REQUIRED', 'AEMT REQUIRED', 'PARAMEDIC REQUIRED', 'ACTIVE',
  'ALLOWED CONTEXT', 'MIN SUCCESSFUL REPS', 'MIN INDEPENDENT REPS', 'MIN DISTINCT DATES', 'MIN DISTINCT FTOS'];
world(PORTAL.MODE_PRODUCTION);
tab(BOOKS['PROD-BOOK'], '15 SKILL CATALOG', CAT_HDR, [['SK-2', 'D', 'Skill B', 'Yes', 'Yes', 'Yes', 'Yes', 'Patient care', 1, 1, 1, 1]]);
as('ben@example.invalid');
let sk = skillsForV1_(normNameV1_('Ben Early'))[0];
ok(sk.bars.map(b => b.need).join('/') === '1/1/1/1' && sk.thresholds === 'catalog',
   'a 1/1/1/1 catalog skill shows 1/1/1/1, not 3/2/2/2 (' + sk.bars.map(b => b.label + ' ' + b.have + '/' + b.need).join(', ') + ')');
const tp = refreshV1().data;
ok(tp.skills[0].bars[0].need === 1, 'the trainee screen carries the catalog minimum');
world(PORTAL.MODE_PRODUCTION);
as('ben@example.invalid');
sk = skillsForV1_(normNameV1_('Ben Early'))[0];
ok(sk.bars.every(b => b.need === null) && sk.thresholds === '' && sk.bars[0].have === 3,
   'with no readable catalog the counts are shown and need is null, not invented');
world(PORTAL.MODE_PRODUCTION);
tab(BOOKS['PROD-BOOK'], '15 SKILL CATALOG', CAT_HDR, [['SK-2', 'D', 'Skill B', 'Yes', 'Yes', 'Yes', 'Yes', 'Patient care', 1, 1, 1, 1]]);
const msk = BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.SKILLS];
msk.g[HR - 1].push('NEED SUCCESSFUL'); msk.g[HR + 3][14] = 4;
as('ben@example.invalid');
sk = skillsForV1_(normNameV1_('Ben Early'))[0];
ok(sk.bars[0].need === 4 && sk.bars[1].need === 1, 'a matrix NEED column, where present, wins over the catalog');

/* ================================================================== */
section('B-05/B-12 (2b)  A tracker hold is not cleared by counts that meet the catalog minimums');
/* ================================================================== */
// Ben Early / Skill B (SK-2): catalog 1/1/1/1, matrix counts 1/1/1/1, an OPEN queue row QR-1 at row 5.
function holdWorld(readiness) {
  world(PORTAL.MODE_LIVE);
  const PB = BOOKS['PROD-BOOK'];
  tab(PB, '15 SKILL CATALOG', CAT_HDR, [['SK-2', 'D', 'Skill B', 'Yes', 'Yes', 'Yes', 'Yes', 'Patient care', 1, 1, 1, 1]]);
  const row = PB.sheets[PORTAL.TAB.SKILLS].g[HR + 3];
  row[6] = readiness; row[10] = 1; row[11] = 1; row[12] = 1; row[13] = 1;
  as('chief@example.invalid');
}
const signoffs = () => rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF).length;
['NEEDS REVIEW', 'MORE EVIDENCE REQUIRED', 'REVALIDATION REQUIRED', 'SIGNED OFF - REVIEW REQUIRED',
 'CATALOG APPROVAL REQUIRED', 'LEGACY REVIEW REQUIRED', 'A STATE NOBODY LISTED'].forEach(state => {
  holdWorld(state);
  ok(skillBarsMetV1_(skillsForV1_(normNameV1_('Ben Early'))[0]), state + ': (the counts do meet the 1/1/1/1 catalog minimums)');
  msg = threw(() => approveSignoffV1(5, 'synthetic reason text', 'QR-1', BEN));
  ok(new RegExp(state).test(msg) && /\[THRESHOLD OVERRIDE\]/.test(msg) && /Nothing was written/.test(msg) && signoffs() === 0,
     state + ': approve without the override marker is refused and nothing is written');
  as('chief@example.invalid');
  msg = threw(() => acceptSkillV1('Ben Early', 'SK-2', 'Skill B', 'synthetic reason text'));
  ok(new RegExp(state).test(msg) && signoffs() === 0, state + ': accept is refused the same way');
  as('chief@example.invalid');
  const done = approveSignoffV1(5, 'synthetic reason text ' + PORTAL_OVERRIDE_MARKER, 'QR-1', BEN);
  ok(/matrix SIGNED OFF/.test(done) && signoffs() === 1, state + ': with the override marker typed the approval is recorded');
});
// Shared rule G (Phase 3 D3, R8): counts never open the gate. These used to
// approve without the marker because the counts met the minimums; on the
// production matrix that opened 36 rows with no accepted evidence behind them.
['NOT STARTED', 'IN PROGRESS', ''].forEach(state => {
  holdWorld(state);
  msg = threw(() => approveSignoffV1(5, 'synthetic reason text', 'QR-1', BEN));
  ok(/READY FOR VALIDATION/.test(msg) && /\[THRESHOLD OVERRIDE\]/.test(msg) && signoffs() === 0,
     (state || 'blank') + ': a stale matrix whose counts meet the minimums is refused without the marker (rule G)');
  as('chief@example.invalid');
  const done = approveSignoffV1(5, 'synthetic reason text ' + PORTAL_OVERRIDE_MARKER, 'QR-1', BEN);
  ok(/matrix SIGNED OFF/.test(done) && signoffs() === 1,
     (state || 'blank') + ': with the override marker typed the approval is recorded');
});
holdWorld('READY FOR VALIDATION');
ok(/matrix SIGNED OFF/.test(approveSignoffV1(5, 'synthetic reason text', 'QR-1', BEN)), 'READY FOR VALIDATION approves as before');
// review2 finding 5: plain SIGNED OFF is not a tracker hold, so it is not
// given the hold message. Shared rule G (R8): it is not READY FOR VALIDATION
// either, so approving it again - a second permanent sign-off - needs the
// override marker, as in the tracker's own gate (evidenceGateProblemV20_2_).
// These assertions used to let it through without the marker.
holdWorld('SIGNED OFF');
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.SKILLS].g[HR + 3][7] = 'SIGNED OFF';
reset(); as('chief@example.invalid');
msg = portalEvidenceGateV1_('Approve sign-off', 'Ben Early', 'Skill B', 'SK-2', 'synthetic reason text');
ok(/READY FOR VALIDATION/.test(msg) && /THRESHOLD OVERRIDE/.test(msg) && !/tracker state that evidence counts do not clear/.test(msg),
   'plain SIGNED OFF: the gate needs the marker, and does not call it a tracker hold');
msg = threw(() => approveSignoffV1(5, 'synthetic reason text', 'QR-1', BEN));
ok(!/tracker state that evidence counts do not clear/.test(msg) && /THRESHOLD OVERRIDE/.test(msg) && signoffs() === 0,
   'plain SIGNED OFF: approving the open queue row without the marker is refused, not as a hold');
as('chief@example.invalid');
ok(/matrix SIGNED OFF/.test(approveSignoffV1(5, 'synthetic reason text ' + PORTAL_OVERRIDE_MARKER, 'QR-1', BEN)) && signoffs() === 1,
   'plain SIGNED OFF: with the marker typed it is recorded');
holdWorld('SIGNED OFF');
ok(portalEvidenceGateV1_('Approve sign-off', 'Ben Early', 'Skill B', 'SK-2', 'synthetic reason text ' + PORTAL_OVERRIDE_MARKER) === '',
   'plain SIGNED OFF in READINESS alone opens with the marker');
holdWorld('signed  off');
msg = portalEvidenceGateV1_('Approve sign-off', 'Ben Early', 'Skill B', 'SK-2', 'synthetic reason text');
ok(!/tracker state/.test(msg) && /READY FOR VALIDATION/.test(msg) && /THRESHOLD OVERRIDE/.test(msg),
   'plain SIGNED OFF is recognised whatever its case and spacing (not a hold), and the gate stays shut without the marker');

section('10.b  A skill with no matrix row is not a free pass');
world(PORTAL.MODE_LIVE);
as('chief@example.invalid');
msg = threw(() => acceptSkillV1('Ben Early', 'SK-9', 'Skill Nine', 'synthetic reason text'));
ok(/no row for this skill/.test(msg) && rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF).length === 0,
   'approving a skill with no matrix row and no evidence is refused, and nothing written');
as('chief@example.invalid');
const ovr = acceptSkillV1('Ben Early', 'SK-9', 'Skill Nine', 'synthetic reason text ' + PORTAL_OVERRIDE_MARKER);
ok(/Accepted on the tracker/.test(ovr) && /OVERRIDE/.test(String(rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF)[0][9])),
   'with the override marker typed it is accepted, and the marker is on the permanent row');

/* ================================================================== */
section('C defects D5, D10, D11, D12');
/* ================================================================== */
world(PORTAL.MODE_PRODUCTION);
as('ben@example.invalid');
const moves = refreshV1().data.nextMoves;
const qMove = moves.filter(m => m.kind === 'queue')[0];
ok(!!qMove && !/GMT[+-]\d{4}/.test(qMove.blurb) && /Ready (today|yesterday|\d+ days ago)/.test(qMove.blurb),
   'D5: the "with Training Division" move reads "Ready yesterday", not a raw Date (' + (qMove && qMove.blurb) + ')');
ok(moves.every(m => !/GMT[+-]\d{4}/.test(m.blurb || '')), 'D5: no move carries a raw Date string');

world(PORTAL.MODE_STAGING, { target: 'STG-BOOK' });
as('ben@example.invalid');
const before = rowsOf('STG-BOOK', PORTAL.TAB.REFLECT).length;
ok(/Write something/.test(threw(() => submitReflectionV1({}))), 'D10: an empty reflection is refused');
ok(/Write something/.test(threw(() => submitReflectionV1({ wentWell: '   ', wasHard: '', workOn: '\n' }))), 'D10: so is one of only spaces');
ok(rowsOf('STG-BOOK', PORTAL.TAB.REFLECT).length === before, 'D10: and nothing was appended');
as('ben@example.invalid');
ok(/^RF-/.test(submitReflectionV1({ wentWell: 'synthetic reflection' }).ref), 'D10: one box with text is filed');

world(PORTAL.MODE_PRODUCTION);
PROPS['PORTAL_SUPERVISORS'] = JSON.stringify({ 'sup@example.invalid': 'A' });
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g[HR + 3][4] = '';           // Ben Early: no training officer
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.EVAL].g = BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.EVAL].g.filter(r => r[2] !== 'Ben Early');
as('sup@example.invalid');
const sup = refreshV1().data;
const benS = sup.trainees.filter(t => t.name === 'Ben Early')[0];
ok(benS && benS.urgency === 'due', 'D11: precondition - Ben is never evaluated and has no officer');
ok(sup.hotCount === sup.trainees.filter(t => t.urgency === 'due' || t.urgency === 'soon').length,
   'D11: hotCount counts people (' + sup.hotCount + ' of ' + sup.trainees.length + ')');
ok(sup.hotCount === 2, 'D11: Ben (two findings) and Ann (never evaluated) are two people, not three findings');

world(PORTAL.MODE_STAGING, { target: 'STG-BOOK' });
delete PROPS['PORTAL_STAGING_SPREADSHEET_ID'];
asOwner();
setUpStaging();
const stgUrgent = BOOKS['NEW-BOOK'].sheets[PORTAL.TAB.URGENT].g[HR][0];
ok(stgUrgent instanceof Date && stgUrgent.toDateString() === 'Mon Aug 17 2026',
   'D12: a sandbox row dated 2026-08-17 reads Mon Aug 17 2026 in the script zone (' + (stgUrgent && stgUrgent.toDateString()) + ')');
ok(!!BOOKS['NEW-BOOK'].sheets[PORTAL.TAB.DECISION_QUEUE] && !!BOOKS['NEW-BOOK'].sheets[PORTAL.TAB.DECISIONS] &&
   !!BOOKS['NEW-BOOK'].sheets['15 SKILL CATALOG'], 'the sandbox now has 12, 16 and 15, so the review path can be exercised in staging');
PROPS['PORTAL_MEDICAL_EMAILS'] = 'md@example.invalid';
as('md@example.invalid');
const stgMd = refreshV1().data;
const stgJamie = stgMd.decisions.filter(x => x.trainee === 'Jamie Rivers')[0];
const stgTheo = stgMd.decisions.filter(x => x.trainee === 'Theo Marsh')[0];
ok(stgJamie && stgJamie.evidence.length === 1,
   'and in it the Medical Director sees the open clinical item with the evaluation that raised it');
// The sandbox's two-key demonstration is a Paramedic in Phase 4 (owner decision D-2).
ok(stgMd.decisionsTotal === 2 && stgTheo && /AWAITING MEDICAL DIRECTOR/.test(stgTheo.status) &&
   stgTheo.evidence.some(e => /Division Chief of Training/.test(e.label)) &&
   stgTheo.evidence.some(e => /Advancement review marked Yes/.test(e.summary)),
   'and the Paramedic release waiting on the Medical Director, with the Division Chief\'s record and the evaluation that asked for it');
ok(!/Priya Okafor/.test(JSON.stringify(stgMd.decisions)), 'the Advanced EMT is not routed to the Medical Director (D-2)');
asOwner();   // setUpStaging made the owner the Training Division in the sandbox
const stgTheoC = clearanceAssessmentV1_(traineesV1_().filter(t => t.name === 'Theo Marsh')[0]);
ok(stgTheoC.canClear && stgTheoC.dualAuth.required && stgTheoC.dualAuth.division && !stgTheoC.dualAuth.medical,
   'sandbox: the Paramedic in Phase 4 can clear, has the Division key and not the Medical Director\'s');
msg = threw(() => releaseTraineeV1('Theo Marsh', 'synthetic: staging two-key demonstration'));
ok(/two authorisations/.test(msg) && /Missing: the Medical Director key/.test(msg),
   'sandbox: so the release is refused, naming the missing key (' + msg.replace(/\n/g, ' ').slice(0, 90) + ')');
const stgPriyaC = clearanceAssessmentV1_(traineesV1_().filter(t => t.name === 'Priya Okafor')[0]);
ok(stgPriyaC.canClear && stgPriyaC.dualAuth.required === false, 'sandbox: the Advanced EMT in Phase 4 needs one key');
const stgRel = releaseTraineeV1('Priya Okafor', 'synthetic: staging one-key demonstration');
ok(stgRel && stgRel.ok, 'sandbox: and is released on the Division key alone (D-2)');

/* ================================================================== */
section('Names are normalised at the join boundaries');
/* ================================================================== */
world(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g[HR + 1][4] = '  dana   FTO ';      // Ada Emt's officer, messy
as('dana@example.invalid');
const ftoNames = refreshV1().data.trainees.map(t => t.name);
ok(ftoNames.indexOf('Ada Emt') >= 0, 'FTO scoping: an officer cell with odd case and spacing still reaches the officer');
ok(!/not assigned/.test(threw(() => personDetailV1('ada   EMT'))), 'FTO person detail: the requested name is normalised too');
ok(recordV1(' ADA emt ').sections.length > 0, 'FTO record scope: the same');
ok(/not able to open/.test(threw(() => recordV1('Somebody Else'))), 'and a name not on their line is still refused');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;
