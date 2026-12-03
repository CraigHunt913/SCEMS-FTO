const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
// SCEMS Portal - portal-2.12.0 safety fixes. Synthetic data only.
//
//   B-11  an unset PORTAL_MODE is read only; STAGING writes only to the sandbox
//   D1    STAGING never rewrites the production forms' dropdowns
//   B-03  an unopenable / trashed / unconfigured tracker is an error, not zeros
//   B-02  a Paramedic in Phase 4 needs both keys on 16 DECISIONS RAW to be
//         cleared (owner decision D-2: Paramedic only; rule B' is pinned by
//         test/portal-release-keys.test.js)
//   6.x   a failed required write is never reported as success
//
//   node test/portal-safety.test.js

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
    // Rule K2 (round 8): the Medical Director on record, for the Medical Director key.
    tab(B, '90 PERSON REGISTRY', ['PERSON ID', 'TYPE', 'DISPLAY NAME', 'NORMALIZED NAME', 'EMAIL', 'ROLE', 'ACTIVE'],
      [['SYN-R1', 'LEADER', 'Doctor Two', '', 'md@example.invalid', 'Medical Director', 'Y']]);
  });
  FORMS = {};
  PORTAL_FORMS.filter(f => !f.retired).forEach(f => {
    FORMS[f.id] = { getItems: () => [new FakeItem('Trainee', ['Pat Medic']), new FakeItem('FTO name', ['Dana Fto'])] };
    const items = FORMS[f.id].getItems();
    FORMS[f.id].getItems = () => items;
  });
  return P;
}

/* ================================================================== */
section('B-11  An unset PORTAL_MODE is read only, whatever the target');
/* ================================================================== */
world(null);
ok(modeV1_() === PORTAL.MODE_PRODUCTION, 'modeV1_() answers PRODUCTION when the property is unset');
ok(!mayWriteV1_() && !isPracticeV1_(), 'so nothing may write and nothing is practice');
asOwner();
ok(/STAGING|practice/i.test(threw(() => switchRoleForTestingV1('DIVISION'))),
   'switchRoleForTestingV1 is refused against the tracker even for the owner');
ok(!PROPS['PORTAL_DIVISION_EMAILS'] || PROPS['PORTAL_DIVISION_EMAILS'] === 'chief@example.invalid',
   'and the role lists are untouched');
as('ada@example.invalid');
ok(/read only/i.test(threw(() => ackCoachingV1(5))), 'an everyday web write refuses as read only');
asOwner();
ok(/not set|pointAtProductionReadOnly/i.test(threw(() => goLive())), 'goLive refuses until the mode was set deliberately');
ok(!PROPS[PORTAL.PROPERTY_MODE], 'and leaves the mode unset');

world(PORTAL.MODE_STAGING, { target: 'PROD-BOOK' });
ok(!isPracticeV1_() && !mayWriteV1_(), 'STAGING pointed at a book that is not the remembered sandbox is read only');
asOwner();
const tmBefore = JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g);
ok(/remembered sandbox|practice/i.test(threw(() => switchRoleForTestingV1('TRAINEE'))),
   'role switching is refused there');
ok(JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g) === tmBefore, 'and no email cell was overwritten');
as('ben@example.invalid');
ok(/read only/i.test(threw(() => submitReflectionV1({ wentWell: 'synthetic' }))) ||
   /practice/i.test(threw(() => submitReflectionV1({ wentWell: 'synthetic' }))), 'a reflection is refused there too');

world(PORTAL.MODE_STAGING, { target: 'STG-BOOK' });
ok(isPracticeV1_() && mayWriteV1_(), 'STAGING pointed at the remembered sandbox still practises');
asOwner();
ok(/viewing as DIVISION/.test(switchRoleForTestingV1('DIVISION')), 'and role switching works there');

world(PORTAL.MODE_LIVE, { target: 'STG-BOOK' });
asOwner();
ok(/practice spreadsheet/i.test(threw(() => { PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_PRODUCTION; goLive(); })),
   'goLive refuses to switch the sandbox to LIVE');

/* ================================================================== */
section('B-11 (2b)  refreshV1 and the BOOT object say whether a write would be accepted (mayWrite)');
/* ================================================================== */
function bootOf() { return JSON.parse(doGet({}).t.boot); }
[[PORTAL.MODE_LIVE, 'PROD-BOOK', true], [PORTAL.MODE_PRODUCTION, 'PROD-BOOK', false], [null, 'PROD-BOOK', false],
 [PORTAL.MODE_STAGING, 'STG-BOOK', true], [PORTAL.MODE_STAGING, 'PROD-BOOK', false]].forEach(([mode, target, want]) => {
  world(mode, { target: target });
  as('chief@example.invalid');
  const r = refreshV1(), b = bootOf();
  // Round 8 (D17): the doGet BOOT object has no resolved role yet (refreshV1
  // resolves it), so BOOT.mayWrite is false until refreshV1 answers.
  ok(r.mayWrite === want && b.mayWrite === false && typeof r.mayWrite === 'boolean',
     (mode || 'unset') + ' -> ' + target + ': refreshV1.mayWrite is ' + want +
     ' and BOOT.mayWrite is false before the role is resolved (mode reads ' + r.mode + ')');
  ok(r.mayWrite === mayWriteV1_(), '  and match mayWriteV1_(), which every write checks');
});
world(PORTAL.MODE_LIVE);
TRASHED['PROD-BOOK'] = true;
as('chief@example.invalid');
let rTr = refreshV1();
ok(rTr.errorCode === 'BOOK_TRASHED' && rTr.mayWrite === false, 'with the tracker in error, mayWrite is false');
world(PORTAL.MODE_LIVE);
delete PROPS[PORTAL.PROPERTY_TARGET];
as('chief@example.invalid');
ok(bootOf().errorCode === 'NOT_CONFIGURED' && bootOf().mayWrite === false && refreshV1().mayWrite === false,
   'with no target configured, BOOT.mayWrite and refreshV1.mayWrite are false');

world(PORTAL.MODE_STAGING, { target: 'PROD-BOOK' });
asOwner();
const roNote = String(goReadOnly());
ok(!/practice spreadsheet/i.test(roNote) && PROPS[PORTAL.PROPERTY_MODE] === PORTAL.MODE_PRODUCTION,
   'goReadOnly on STAGING pointed at a non-sandbox book does not claim "practice spreadsheet": it sets PRODUCTION');
world(PORTAL.MODE_STAGING, { target: 'STG-BOOK' });
asOwner();
ok(/practice spreadsheet/i.test(String(goReadOnly())) && PROPS[PORTAL.PROPERTY_MODE] === PORTAL.MODE_STAGING,
   'goReadOnly on the remembered sandbox still says it is the practice spreadsheet and changes nothing');

/* ================================================================== */
section('D1  STAGING never opens the production forms');
/* ================================================================== */
world(PORTAL.MODE_STAGING, { target: 'STG-BOOK' });
as('chief@example.invalid');
FORM_OPENS = 0;
const addT = addTraineeV1({ name: 'Casey Holt', email: 'casey@example.invalid', level: 'EMT', fto: 'Dana Fto', shift: 'A' });
ok(addT && addT.ok, 'addTraineeV1 works in the sandbox');
const addF = addFtoV1({ name: 'Robin Ashe', email: 'robin@example.invalid', level: 'EMT', shift: 'A' });
ok(addF && addF.ok, 'addFtoV1 works in the sandbox');
const closed = closeTraineeV1('Ben Early', 'synthetic: closing in the sandbox');
ok(closed && closed.ok, 'closeTraineeV1 works in the sandbox');
const rel = releaseTraineeV1('Ada Emt', 'synthetic: completed program in the sandbox');
ok(rel && rel.ok, 'releaseTraineeV1 (EMT) works in the sandbox');
ok(FORM_OPENS === 0, 'and FormApp.openById was called ' + FORM_OPENS + ' times (must be 0)');
ok(!/on the existing forms/.test(addT.message) && !/on the existing forms/.test(addF.message),
   'D2: neither message claims the person is on the existing forms');
ok(/not refreshed|NOT refreshed/i.test(addT.message), 'D2: the trainee message says the form dropdowns were not refreshed');

world(PORTAL.MODE_LIVE, { target: 'PROD-BOOK' });
as('chief@example.invalid');
FORM_OPENS = 0;
const liveAdd = addTraineeV1({ name: 'Casey Holt', email: 'casey@example.invalid', level: 'EMT', fto: 'Dana Fto', shift: 'A' });
ok(FORM_OPENS > 0, 'in LIVE the registered forms are refreshed');
ok(/on the existing forms/.test(liveAdd.message), 'and then (only then) the message says so');

world(PORTAL.MODE_LIVE, { target: 'PROD-BOOK' });
as('chief@example.invalid');
global.FormApp = { ItemType: { LIST: 'LIST' }, openById: () => { FORM_OPENS++; throw new Error('Forms scope not granted'); } };
const liveFail = addTraineeV1({ name: 'Casey Holt', email: 'casey@example.invalid', level: 'EMT', fto: 'Dana Fto', shift: 'A' });
const liveFtoFail = addFtoV1({ name: 'Robin Ashe', email: 'robin@example.invalid', level: 'EMT', shift: 'A' });
ok(!/on the existing forms/.test(liveFail.message) && !/on the existing forms/.test(liveFtoFail.message),
   'D2: when every form is unreadable, neither add claims the forms were updated');
ok(/refreshDropdowns/.test(liveFail.message) && /refreshDropdowns/.test(liveFtoFail.message),
   'D2: and both say what to run instead');
global.FormApp = { ItemType: { LIST: 'LIST' }, openById: id => { FORM_OPENS++; if (!FORMS[id]) throw new Error('no form ' + id); return FORMS[id]; } };

/* ================================================================== */
section('B-03  An unreadable tracker is an error, never an empty programme');
/* ================================================================== */
function load(email) { as(email); return refreshV1(); }
world(PORTAL.MODE_PRODUCTION);
OPEN_THROWS = 'Document PROD-BOOK is missing (perhaps it was deleted, or you do not have read access?)';
[['Division', 'chief@example.invalid'], ['Medical Director', 'md@example.invalid'],
 ['FTO', 'dana@example.invalid'], ['Trainee', 'pat@example.invalid']].forEach(([who, email]) => {
  const r = load(email);
  ok(!!r.error && r.errorCode === 'BOOK_UNAVAILABLE',
     who + ': refreshV1 error names the unopenable tracker (errorCode ' + r.errorCode + ')');
  ok(JSON.stringify(r.data) === '{}', who + ': and carries no payload (no zeros, no "no open concerns")');
  ok(!/not on the roster/.test(r.viewer.why), who + ': and is not told they are "not on the roster"');
  ok(r.viewer.email === email, who + ': the page still knows who is asking');
});
as('chief@example.invalid');
ok(/cannot be opened/.test(threw(() => recordV1('Pat Medic'))), 'recordV1 refuses with the same reason');
ok(/cannot be opened/.test(threw(() => personDetailV1('Pat Medic'))), 'personDetailV1 too');

world(PORTAL.MODE_PRODUCTION);
TRASHED['PROD-BOOK'] = true;
let tr = load('chief@example.invalid');
ok(tr.errorCode === 'BOOK_TRASHED' && /trash/i.test(tr.error),
   'a tracker in the Drive trash is BOOK_TRASHED even though it still opens');
ok(JSON.stringify(tr.data) === '{}', 'and its frozen contents are not shown as current');
tr = load('md@example.invalid');
ok(tr.errorCode === 'BOOK_TRASHED', 'the Medical Director gets the same answer');

// B-03 (2b): when Drive cannot answer, the trash state is unknown. The book
// still opens (as a trashed one does), so the screen is shown, but it says so.
const TRASH_UNKNOWN = /could not confirm the tracker is not in the Drive trash/;
const realDrive = global.DriveApp;
world(PORTAL.MODE_PRODUCTION);
TRASHED['PROD-BOOK'] = true;
global.DriveApp = { getFileById: () => { throw new Error('Service error: Drive (synthetic)'); } };
[['Division', 'chief@example.invalid'], ['Medical Director', 'md@example.invalid'],
 ['FTO', 'dana@example.invalid'], ['Trainee', 'pat@example.invalid']].forEach(([who, email]) => {
  const r = load(email);
  ok(r.error === '' && r.errorCode === '' && (r.data.warnings || []).some(w => TRASH_UNKNOWN.test(w)),
     who + ': Drive not answering adds the non-blocking warning "could not confirm the tracker is not in the Drive trash"');
});
global.DriveApp = realDrive;
world(PORTAL.MODE_PRODUCTION);
const drOk = load('chief@example.invalid');
ok(drOk.error === '' && !(drOk.data.warnings || []).some(w => TRASH_UNKNOWN.test(w)),
   'when Drive answers "not trashed", there is no such warning');
TRASHED['PROD-BOOK'] = true;
ok(load('chief@example.invalid').errorCode === 'BOOK_TRASHED', 'and a trashed answer is still BOOK_TRASHED');

world(PORTAL.MODE_PRODUCTION);
delete PROPS[PORTAL.PROPERTY_TARGET];
const nc = load('chief@example.invalid');
ok(nc.errorCode === 'NOT_CONFIGURED' && !!nc.error, 'no configured target is NOT_CONFIGURED with a message');
ok(nc.data.activeCount === undefined, 'and not "0 active"');
as('chief@example.invalid');
const page = doGet({});
const bootJson = JSON.parse(page.t.boot);
ok(bootJson.errorCode === 'NOT_CONFIGURED' && !!bootJson.error, 'the doGet BOOT object carries the same error/errorCode');

world(PORTAL.MODE_PRODUCTION);
as('chief@example.invalid');
const okBoot = JSON.parse(doGet({}).t.boot);
ok(okBoot.errorCode === '' && okBoot.error === '', 'a configured target boots with no error (doGet opens no spreadsheet)');
delete BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.EVAL];
const mt = load('chief@example.invalid');
ok(mt.error === '' && mt.errorCode === '', 'a missing TAB is not an error');
ok(mt.data.activeCount > 0 && (mt.data.warnings || []).some(w => /02 FTO SHIFT EVAL RAW/.test(w)),
   'it is a warning on a working screen');
world(PORTAL.MODE_PRODUCTION);
delete BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.URGENT];
const mm = load('md@example.invalid');
ok(mm.error === '' && (mm.data.warnings || []).some(w => /04 URGENT CONCERNS RAW is not in this spreadsheet/.test(w)),
   'the Medical Director keeps the existing wording for a genuinely missing tab');

/* ================================================================== */
section('B-02  A Paramedic release in Phase 4 needs both keys on 16 DECISIONS RAW (D-2)');
/* ================================================================== */
function dec(bookId, rows) {
  const sh = BOOKS[bookId].sheets['16 DECISIONS RAW'];
  rows.forEach(r => sh.g.push(r));
  reset();
}
function patClear() { return clearanceAssessmentV1_(traineesV1_().filter(t => t.name === 'Pat Medic')[0]); }
const REASON = 'synthetic: program complete';

world(PORTAL.MODE_LIVE);
as('chief@example.invalid');
let c = patClear();
ok(c.canClear === true, 'clearance criteria are unchanged: Pat (Paramedic, Phase 4, all signed) still canClear');
ok(c.dualAuth.required === true && c.dualAuth.division === false && c.dualAuth.medical === false,
   'clearance.dualAuth says two keys are required and neither is on file');
let msg = threw(() => releaseTraineeV1('Pat Medic', REASON));
ok(/two authorisations/.test(msg) && /Nothing was written/.test(msg), 'release is refused with no keys');
ok(/Active/.test(rowsOf('PROD-BOOK', PORTAL.TAB.MASTER)[0][7]), 'and the master still says Active');

dec('PROD-BOOK', [[daysAgo(5), 'Chief One', 'Division Chief of Training', 'Pat Medic', 'Advancement review', 'Released', 'synthetic', '', 'Phase 4']]);
as('chief@example.invalid');
c = patClear();
ok(c.dualAuth.division === true && c.dualAuth.medical === false, 'with the Division key alone: division true, medical false');
ok(/two authorisations/.test(threw(() => releaseTraineeV1('Pat Medic', REASON))), 'and release is still refused');

dec('PROD-BOOK', [[daysAgo(4), 'Chief One', 'Medical Director', 'Pat Medic', 'Advancement review', 'Released', 'synthetic', '', 'Phase 4']]);
as('chief@example.invalid');
c = patClear();
ok(c.dualAuth.medical === false, 'the same filer answering as Medical Director does not turn the second key');
ok(/two authorisations/.test(threw(() => releaseTraineeV1('Pat Medic', REASON))), 'release refused for one person filing twice');

dec('PROD-BOOK', [[daysAgo(45), 'Doctor Two', 'Medical Director', 'Pat Medic', 'Advancement review', 'Released', 'synthetic', '', 'Phase 3']]);
as('chief@example.invalid');
ok(patClear().dualAuth.medical === false, 'a Medical Director row from before the Phase 4 start does not count');
dec('PROD-BOOK', [[daysAgo(3), 'Doctor Two', 'Medical Director', 'Pat Medic', 'Clinical disagreement', 'Upheld', 'synthetic', '', 'Phase 4']]);
as('chief@example.invalid');
ok(patClear().dualAuth.medical === false, 'nor does a Medical Director row about a different item');

dec('PROD-BOOK', [[daysAgo(2), ' doctor   two ', 'medical director', '  pat   MEDIC ', 'advancement review', 'Released', 'synthetic', '', 'Phase 4']]);
as('chief@example.invalid');
c = patClear();
ok(c.dualAuth.division && c.dualAuth.medical, 'two different filers after the Phase 4 start: both keys (names matched case/space-insensitively)');
const okRel = releaseTraineeV1('Pat Medic', REASON);
ok(okRel && okRel.ok, 'and the release goes through');
ok(/Cleared/.test(rowsOf('PROD-BOOK', PORTAL.TAB.MASTER)[0][7]), 'master now says Cleared');

world(PORTAL.MODE_LIVE);
delete BOOKS['PROD-BOOK'].sheets['16 DECISIONS RAW'];
as('chief@example.invalid');
msg = threw(() => releaseTraineeV1('Pat Medic', REASON));
ok(/16 DECISIONS RAW is not in this spreadsheet/.test(msg), 'without 16 DECISIONS RAW the release fails closed, and says why');

world(PORTAL.MODE_LIVE);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g[HR][9] = '';
dec('PROD-BOOK', [[daysAgo(5), 'Chief One', 'Division Chief of Training', 'Pat Medic', 'Advancement review', 'Released', 'synthetic', '', 'Phase 4'],
                  [daysAgo(4), 'Doctor Two', 'Medical Director', 'Pat Medic', 'Advancement review', 'Released', 'synthetic', '', 'Phase 4']]);
as('chief@example.invalid');
ok(/Phase 4 start date is blank/.test(threw(() => releaseTraineeV1('Pat Medic', REASON))),
   'with no Phase 4 start date the keys cannot be placed in Phase 4, so it fails closed');

world(PORTAL.MODE_LIVE);
as('chief@example.invalid');
// Owner decision D-2 (2026-12-02): an Advanced EMT is released on the Training
// Division key alone. This assertion used to say the opposite.
const annC = clearanceAssessmentV1_(traineesV1_().filter(t => t.name === 'Ann Aemt')[0]);
ok(annC.canClear === true && annC.dualAuth.required === false, 'an Advanced EMT in Phase 4 does not need the second key (D-2)');
ok(releaseTraineeV1('Ann Aemt', REASON).ok && /Cleared/.test(rowsOf('PROD-BOOK', PORTAL.TAB.MASTER)[2][7]),
   'and is released on the Division key alone, with no Medical Director filing (D-2)');
const ada = clearanceAssessmentV1_(traineesV1_().filter(t => t.name === 'Ada Emt')[0]);
ok(ada.dualAuth.required === false, 'an EMT does not');
ok(releaseTraineeV1('Ada Emt', REASON).ok, 'and an EMT release is unaffected');

/* ================================================================== */
section('B-02 (2b)  Only an affirmative DECISION is a key (shared rule B)');
/* ================================================================== */
const DIV = 'Division Chief of Training', MDR = 'Medical Director', ADV = 'Advancement review';
function keysWorld(rows) {
  world(PORTAL.MODE_LIVE);
  dec('PROD-BOOK', rows);
  as('chief@example.invalid');
}
function refusedFor(why) {
  const m = threw(() => releaseTraineeV1('Pat Medic', REASON));
  return /two authorisations/.test(m) && /Nothing was written/.test(m) && why.test(m) &&
    /Active/.test(rowsOf('PROD-BOOK', PORTAL.TAB.MASTER)[0][7]);
}

keysWorld([[daysAgo(5), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
           [daysAgo(4), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Reviewed : No Action', 'synthetic', '', 'Phase 4']]);
c = patClear();
ok(c.dualAuth.division === true && c.dualAuth.medical === false && c.dualAuth.complete === false,
   'Division "Released" + Medical Director "Reviewed : No Action": the medical key is NOT on file');
ok(/Reviewed : No Action/.test(c.dualAuth.why) && /Medical Director/.test(c.dualAuth.why),
   'dualAuth.why names the non-qualifying filing (' + c.dualAuth.why.slice(0, 110) + ')');
ok(refusedFor(/Reviewed : No Action/), 'and the release is refused, says why, and the master still says Active');

keysWorld([[daysAgo(5), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
           [daysAgo(4), 'Doctor Two', MDR, 'Pat Medic', ADV, '', 'synthetic', '', 'Phase 4']]);
c = patClear();
ok(c.dualAuth.medical === false && /blank/.test(c.dualAuth.why), 'a Medical Director filing with a blank DECISION is not a key');
ok(refusedFor(/blank/), 'and the release is refused');

keysWorld([[daysAgo(5), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
           [daysAgo(4), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Not approved', 'synthetic', '', 'Phase 4']]);
ok(patClear().dualAuth.medical === false && refusedFor(/Not approved/), 'an unknown value ("Not approved") is not a key either');

keysWorld([[daysAgo(5), 'Chief One', DIV, 'Pat Medic', ADV, 'Approved with conditions', 'synthetic', '', 'Phase 4'],
           [daysAgo(4), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved.', 'synthetic', '', 'Phase 4']]);
c = patClear();
ok(c.dualAuth.division === false && c.dualAuth.medical === false, 'only an exact match counts: "Approved with conditions" and "Approved." are not keys');

keysWorld([[daysAgo(5), 'Chief One', DIV, 'Pat Medic', ADV, 'Reviewed : No Action', 'synthetic', '', 'Phase 4'],
           [daysAgo(4), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Reviewed : No Action', 'synthetic', '', 'Phase 4']]);
c = patClear();
ok(c.dualAuth.division === false && c.dualAuth.medical === false, 'both filings "Reviewed : No Action": neither key is on file');
ok(refusedFor(/Division Chief of Training/), 'and the release is refused');

keysWorld([[daysAgo(5), 'Chief One', DIV, 'Pat Medic', ADV, '  approved ', 'synthetic', '', 'Phase 4'],
           [daysAgo(4), 'Doctor Two', MDR, 'Pat Medic', ADV, 'RELEASED', 'synthetic', '', 'Phase 4']]);
c = patClear();
ok(c.dualAuth.division && c.dualAuth.medical && c.dualAuth.complete, '"Approved" and "Released" count whatever the case and spacing');
ok(releaseTraineeV1('Pat Medic', REASON).ok && /Cleared/.test(rowsOf('PROD-BOOK', PORTAL.TAB.MASTER)[0][7]),
   'and with two affirmative keys from two people the release goes through');

keysWorld([[daysAgo(6), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
           [daysAgo(5), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved', 'synthetic', '', 'Phase 4'],
           [daysAgo(3), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Reviewed : No Action', 'synthetic', '', 'Phase 4']]);
c = patClear();
ok(c.dualAuth.medical === false && /Reviewed : No Action/.test(c.dualAuth.why),
   'a later non-qualifying filing from the same role is that role\'s newest word: the earlier approval no longer counts');
ok(refusedFor(/Reviewed : No Action/), 'and the release is refused');

keysWorld([[daysAgo(6), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
           [daysAgo(5), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Reviewed : No Action', 'synthetic', '', 'Phase 4'],
           [daysAgo(3), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved', 'synthetic', '', 'Phase 4']]);
ok(patClear().dualAuth.medical === true, 'an approval filed after a no-action filing is the newest word, and counts');

world(PORTAL.MODE_LIVE);
BOOKS['PROD-BOOK'].sheets['16 DECISIONS RAW'].g[HR - 1] =
  ['TIMESTAMP', 'FILED BY', 'ROLE', 'TRAINEE', 'ITEM TYPE', 'OUTCOME', 'RATIONALE', 'EFFECTIVE DATE', 'PHASE AT DECISION'];
dec('PROD-BOOK', [[daysAgo(5), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
                  [daysAgo(4), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4']]);
as('chief@example.invalid');
ok(refusedFor(/DECISION/), 'with no DECISION column the keys cannot be read, so the release fails closed and says why');

/* ================================================================== */
section('B-02 (2b)  Keys count from the first open Advancement review, else the Phase 4 start (rule B\' R2)');
/* ================================================================== */
// 12 DECISION QUEUE as the tracker writes it; the live header is one column out from E (A-D04).
const DQ_HEADER = ['Raised', 'TRAINEE', 'What it is', 'OWNER', '', 'Due', 'DECISION', 'DECIDED BY', 'Decided on', 'STATUS'];
function queueWorld(queueRows, keyRows) {
  world(PORTAL.MODE_LIVE);
  tab(BOOKS['PROD-BOOK'], PORTAL.TAB.DECISION_QUEUE, DQ_HEADER, queueRows);
  dec('PROD-BOOK', keyRows);
  as('chief@example.invalid');
}
const EARLY_KEYS = [[daysAgo(20), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
                    [daysAgo(19), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved', 'synthetic', '', 'Phase 4']];

// Pat's Phase 4 began 30 days ago. An Advancement review was raised 10 days ago and is open.
queueWorld([[daysAgo(10), 'Pat Medic', ADV, DIV, daysAgo(7), '', '', '', '']], EARLY_KEYS);
c = patClear();
ok(c.dualAuth.division === false && c.dualAuth.medical === false,
   'keys filed in Phase 4 but before the open Advancement review was raised do not count for it');
ok(/Advancement review was raised/.test(c.dualAuth.why), 'and dualAuth.why says which window it used (' + c.dualAuth.why.slice(0, 120) + ')');
ok(refusedFor(/Advancement review was raised/), 'the release is refused');
dec('PROD-BOOK', [[daysAgo(2), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
                  [daysAgo(1), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved', 'synthetic', '', 'Phase 4']]);
as('chief@example.invalid');
c = patClear();
ok(c.dualAuth.division && c.dualAuth.medical, 'two affirmative keys filed after that review was raised: both on file');
ok(releaseTraineeV1('Pat Medic', REASON).ok, 'and the release goes through');

// R2: a closed review (DECISION filled, or STATUS CLOSED) does not move the window.
queueWorld([[daysAgo(10), 'Pat Medic', ADV, DIV, daysAgo(7), 'Approved', DIV, daysAgo(9), 'CLOSED']], EARLY_KEYS);
c = patClear();
ok(c.dualAuth.division && c.dualAuth.medical && !/wider/.test(c.dualAuth.why),
   'a closed Advancement review is ignored: the window is the Phase 4 start, and the keys filed in it count');
queueWorld([[daysAgo(12), 'Pat Medic', ADV, DIV, daysAgo(9), '', '', '', ''],
            [daysAgo(10), 'Pat Medic', ADV, DIV, daysAgo(7), '', '', '', '']],
           [[daysAgo(11), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
            [daysAgo(11), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved', 'synthetic', '', 'Phase 4']]);
ok(patClear().dualAuth.complete === true,
   'with two open reviews the FIRST one from the top sets the window, as the tracker\'s openQueueRowV19_ does');
queueWorld([[daysAgo(10), 'Pat Medic', ADV, DIV, daysAgo(7), '', '', '', ''],
            [daysAgo(12), 'Pat Medic', ADV, DIV, daysAgo(9), '', '', '', '']],
           [[daysAgo(11), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
            [daysAgo(11), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved', 'synthetic', '', 'Phase 4']]);
ok(patClear().dualAuth.complete === false, 'the first from the top, not the earliest raised');

queueWorld([[daysAgo(10), 'Pat Medic', ADV, DIV, daysAgo(7), '', '', '', '']],
           [[daysAgo(10), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
            [daysAgo(1), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved', 'synthetic', '', 'Phase 4']]);
// the Division key is stamped noon 10 days ago, the queue row too: on/after counts
ok(patClear().dualAuth.division === true, 'a key filed at the very moment the review was raised counts (on/after)');

queueWorld([[daysAgo(45), 'Pat Medic', ADV, DIV, daysAgo(42), 'Approved', DIV, daysAgo(44), 'CLOSED']], EARLY_KEYS);
c = patClear();
ok(c.dualAuth.division && c.dualAuth.medical, 'a closed Advancement review raised before the Phase 4 start is ignored: the window is the Phase 4 start');

queueWorld([[daysAgo(10), 'Pat Medic', 'NRT outcome : extend / reassign / release', DIV, daysAgo(7), '', '', '', ''],
            [daysAgo(9), 'Ann Aemt', ADV, DIV, daysAgo(6), '', '', '', '']], EARLY_KEYS);
ok(patClear().dualAuth.complete === true, 'another item type, or another trainee\'s Advancement review, does not move Pat\'s window');

// R2: the open review's Raised time is the window whether or not the Phase 4
// start is filled in; only with neither does nothing count.
queueWorld([[daysAgo(10), 'Pat Medic', ADV, DIV, daysAgo(7), '', '', '', '']], EARLY_KEYS);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g[HR][9] = '';
reset();
msg = threw(() => releaseTraineeV1('Pat Medic', REASON));
ok(/two authorisations/.test(msg) && /Advancement review was raised/.test(msg),
   'with no Phase 4 start but an open review, keys filed before the review was raised still do not count');
dec('PROD-BOOK', [[daysAgo(2), 'Chief One', DIV, 'Pat Medic', ADV, 'Released', 'synthetic', '', 'Phase 4'],
                  [daysAgo(1), 'Doctor Two', MDR, 'Pat Medic', ADV, 'Approved', 'synthetic', '', 'Phase 4']]);
as('chief@example.invalid');
ok(patClear().dualAuth.complete === true, 'and keys filed after it count (the window is the open review)');
queueWorld([[daysAgo(10), 'Pat Medic', ADV, DIV, daysAgo(7), 'Approved', DIV, daysAgo(9), 'CLOSED']], EARLY_KEYS);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g[HR][9] = '';
reset();
ok(/Phase 4 start date is blank/.test(threw(() => releaseTraineeV1('Pat Medic', REASON))),
   'with no open review and no Phase 4 start, neither window is known, so it fails closed');

/* ================================================================== */
section('D9  Release cautions are shown, not hidden (clearance.warnings)');
/* ================================================================== */
world(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.URGENT].g.push(
  [daysAgo(1), 'Yes', 'Dana Fto', 'FTO', 'Pat Medic', daysAgo(1), 'A', 'Airway', 'synthetic', 'synthetic', '', '', '', 'Division Chief of Training'],
  [daysAgo(9), 'Yes', 'Dana Fto', 'FTO', 'Ada Emt', daysAgo(9), 'A', 'Airway', 'synthetic', 'synthetic', 'done', daysAgo(2), 'CLOSED', '']);
as('chief@example.invalid');
const div = refreshV1().data;
const pp = n => div.people.filter(p => p.name === n)[0];
ok(pp('Ann Aemt').clearance.warnings.indexOf('Never evaluated') >= 0, 'a trainee never evaluated carries "Never evaluated"');
ok(pp('Pat Medic').clearance.warnings.indexOf('Open urgent concern') >= 0, 'an open urgent concern is a caution');
ok(pp('Ada Emt').clearance.warnings.length === 0, 'a closed concern and a recent evaluation raise nothing');
ok(pp('Pat Medic').releaseReady === true, 'cautions do not change who is release-ready (criteria unchanged)');
const rr = div.releaseReady.filter(r => r.name === 'Pat Medic')[0];
ok(rr && rr.dualAuth && rr.dualAuth.required === true && Array.isArray(rr.warnings), 'the Ready-for-the-truck list carries dualAuth and warnings');
ok(pp('Ben Early').clearance.dualAuth && Array.isArray(pp('Ben Early').clearance.warnings),
   'every person has the same clearance shape, Phase 4 or not');
world(PORTAL.MODE_PRODUCTION);
delete BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.URGENT];
as('chief@example.invalid');
ok(refreshV1().data.people.filter(p => p.name === 'Pat Medic')[0].clearance.warnings.some(w => /Urgent concerns cannot be read/.test(w)),
   'an unreadable urgent-concern tab is itself a caution, not silence');
world(PORTAL.MODE_PRODUCTION);
BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.URGENT].g.push(
  [daysAgo(1), 'Yes', 'Dana Fto', 'FTO', 'Pat Medic', daysAgo(1), 'A', 'Airway', 'synthetic', 'synthetic', '', '', '', '']);
as('chief@example.invalid');
const det = personDetailV1('Pat Medic');
ok(det.clearance && det.clearance.dualAuth.required === true && det.clearance.warnings.length > 0,
   'personDetailV1 returns the same clearance object for the release screen');

/* ================================================================== */
section('6.a-6.c  A failed required write is never reported as success');
/* ================================================================== */
const WHY = 'synthetic reason text for the record';
// Interface D (shared rule V): row 5 is Ben Early / Skill B, QR-1.
const BEN = { trainee: 'Ben Early', skill: 'Skill B', requestId: 'QR-1', requested: '' };
function q1(bookId) { return rowsOf(bookId, PORTAL.TAB.QUEUE)[0]; }

world(PORTAL.MODE_LIVE);
as('chief@example.invalid');
const good = approveSignoffV1(5, WHY, 'QR-1', BEN);
ok(/matrix SIGNED OFF/.test(good), 'baseline: a clean approval says matrix SIGNED OFF (' + good + ')');
ok(rowsOf('PROD-BOOK', PORTAL.TAB.AUDIT).some(r => r[1] === 'SIGN-OFF RECORDED'), 'and the audit row is there');

world(PORTAL.MODE_LIVE);
FAIL_WRITES_ON['05 SKILLS PROGRESS'] = true;
as('chief@example.invalid');
let res = '';
msg = threw(() => { res = approveSignoffV1(5, WHY, 'QR-1', BEN); });
ok(!msg && !/matrix SIGNED OFF/.test(res) && /NOT updated/.test(res),
   '6.a: a failed matrix write is reported as not updated, never "matrix SIGNED OFF" (' + (res || msg).slice(0, 90) + ')');
ok(rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF).length === 1 && q1('PROD-BOOK')[11] === 'RECORDED',
   '6.a: the required writes (sign-off log, queue) did land');

world(PORTAL.MODE_LIVE);
FAIL_WRITES_ON[PORTAL.TAB.AUDIT] = true;
as('chief@example.invalid');
msg = threw(() => approveSignoffV1(5, WHY, 'QR-1', BEN));
ok(/audit entry/.test(msg) && /WAS made/.test(msg) && /do not repeat/.test(msg),
   '6.b: a failed audit write is surfaced, saying the decision was made and not to repeat it');
ok(rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF).length === 1, '6.b: exactly one sign-off row exists');
FAIL_WRITES_ON = {};
as('chief@example.invalid');
ok(/not OPEN/.test(threw(() => approveSignoffV1(5, WHY, 'QR-1', BEN))), '6.b: and repeating it is refused');

world(PORTAL.MODE_LIVE);
FAIL_WRITES_ON[PORTAL.TAB.SIGNOFF] = true;
as('chief@example.invalid');
msg = threw(() => approveSignoffV1(5, WHY, 'QR-1', BEN));
ok(/Nothing was written/.test(msg) && q1('PROD-BOOK')[11] === 'OPEN' && q1('PROD-BOOK')[6] === '',
   'when the permanent log cannot be written, the queue row is left OPEN and the user is told');

world(PORTAL.MODE_LIVE);
FAIL_WRITES_ON['92 ASSIGNMENT HISTORY'] = true;
as('chief@example.invalid');
msg = threw(() => advanceTraineePhaseV1('Ben Early', WHY));
ok(/Nothing was changed/.test(msg), '6.c: a failed assignment-history write stops the advance and says so');
ok(rowsOf('PROD-BOOK', PORTAL.TAB.MASTER)[3][6] === 'Phase 2', '6.c: and the phase did not move, so trying again is safe');
FAIL_WRITES_ON = {};
as('chief@example.invalid');
const adv = advanceTraineePhaseV1('Ben Early', WHY);
ok(adv.ok && rowsOf('PROD-BOOK', PORTAL.TAB.MASTER)[3][6] === 'Phase 3' &&
   rowsOf('PROD-BOOK', '92 ASSIGNMENT HISTORY').length === 1, 'with the history tab writable, the advance writes both');

world(PORTAL.MODE_LIVE);
FAIL_WRITES_ON[PORTAL.TAB.AUDIT] = true;
as('chief@example.invalid');
msg = threw(() => advanceTraineePhaseV1('Ben Early', WHY));
ok(/is now in Phase 3/.test(msg) && /audit entry/.test(msg), 'an advance whose audit failed says it happened and that the audit did not');

world(PORTAL.MODE_LIVE);
delete BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.AUDIT];
as('chief@example.invalid');
approveSignoffV1(5, WHY, 'QR-1', BEN);
ok(rowsOf('PROD-BOOK', PORTAL.TAB.AUDIT).some(r => r[1] === 'SIGN-OFF RECORDED'),
   'a missing audit tab is recreated (as goLive does) rather than the entry silently dropped');

world(PORTAL.MODE_PRODUCTION);
as('chief@example.invalid');
ok(auditV1_('X', 'chief@example.invalid', 'd') === '' && rowsOf('PROD-BOOK', PORTAL.TAB.AUDIT).length === 0,
   'in PRODUCTION nothing is written and nothing is reported as failed');

/* ================================================================== */
section('PJ31  The queue row is found again before it is closed (RVTR6-LOCKS-3)');
/* ================================================================== */
// Joint review PJ31 (RVTR6-LOCKS-3). The tracker sorts 20 SKILL VALIDATION QUEUE under its own lock after every
// recorded decision and every skills submission. LockService locks are per project, so nothing excludes that sort
// from the portal's window between its verified read of the row and its writes to it. Each case below lets the
// tracker act right after the portal's 21 append (the hook), as the reviewer's race probe does. Synthetic people only.
{
  const QH = () => BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.QUEUE].g[HR - 1];
  const ci = h => QH().indexOf(h);
  const G = () => BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.QUEUE].g;
  const OTHER = 'syn.other@example.invalid', OTHER_WHY = 'Synthetic: the other decider reason';
  const BEN6 = { trainee: 'Ben Early', skill: 'Skill B', requestId: 'QR-1', requested: '' };
  const BEN6_NOID = { trainee: 'Ben Early', skill: 'Skill B', requestId: '', requested: '' };
  // Row 5: Aaa Synthetic (QR-0), OPEN, with another decider's draft on it; row 6: Ben Early (QR-1), OPEN. The
  // tracker's sorted order (RECORD STATUS, trainee, skill). ids false: neither row has a REQUEST ID yet.
  function twoRows(ids) {
    world(PORTAL.MODE_LIVE);
    const g = G(), ben = g[HR].slice(), aaa = ben.slice();
    aaa[1] = 'Aaa Synthetic'; aaa[ci('REQUEST ID')] = ids ? 'QR-0' : '';
    aaa[ci('DECISION')] = 'Approve sign-off'; aaa[ci('DECIDED BY')] = OTHER; aaa[ci('Reason for the decision')] = OTHER_WHY;
    if (!ids) ben[ci('REQUEST ID')] = '';
    g[HR] = aaa; g[HR + 1] = ben;
    return { aaa: aaa.slice(), ben: ben.slice() };
  }
  // The tracker, right after the portal's 21 append: what = 'sort' (its single writer records the other decider's
  // draft, RECORDED, and its rebuild re-sorts 20, so Ben moves up to row 5), 'delete' (Ben's row is removed),
  // 'draft' (another decider drafts a DECISION on Ben's row in the tracker).
  const realAppend = appendSignoffLogV1_;
  function tracker(what) {
    appendSignoffLogV1_ = function () {
      const out = realAppend.apply(this, arguments);
      const g = G(), i = g.findIndex((r, k) => k >= HR && r && r[1] === 'Ben Early');
      if (what === 'sort') {
        g[HR][ci('RECORD STATUS')] = 'RECORDED';
        const body = g.slice(HR, HR + 2);
        body.sort((a, b) => { for (const c of [ci('RECORD STATUS'), 1, ci('SKILL')]) { const x = String(a[c]), y = String(b[c]); if (x !== y) return x < y ? -1 : 1; } return 0; });
        g[HR] = body[0]; g[HR + 1] = body[1];
      } else if (what === 'delete') {
        g.splice(i, 1);
      } else if (what === 'draft') {
        g[i][ci('DECISION')] = 'Return for more evidence'; g[i][ci('DECIDED BY')] = OTHER; g[i][ci('Reason for the decision')] = OTHER_WHY;
      }
      return out;
    };
  }
  const untrack = () => { appendSignoffLogV1_ = realAppend; };
  const rowOf = who => G().slice(HR).find(r => r && r[1] === who) || [];
  const five = r => [r[ci('DECISION')], r[ci('DECIDED BY')], r[ci('Reason for the decision')], r[ci('RECORD STATUS')]];
  const log21 = () => rowsOf('PROD-BOOK', PORTAL.TAB.SIGNOFF);
  const run = fn => { let out = ''; try { out = fn(); } catch (e) { out = 'THREW ' + e.message; } untrack(); return String(out); };

  // 1. The reviewer's race: the sort lands between the portal's read and its writes.
  let before = twoRows(true);
  as('chief@example.invalid');
  tracker('sort');
  let out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
  ok(JSON.stringify(five(rowOf('Aaa Synthetic'))) === JSON.stringify(['Approve sign-off', OTHER, OTHER_WHY, 'RECORDED']),
     'PJ31 race: the other request\'s row keeps its own decider and reason (' + JSON.stringify(five(rowOf('Aaa Synthetic'))) + ')');
  ok(JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['Approve sign-off', 'chief@example.invalid', WHY, 'RECORDED']) &&
     rowOf('Ben Early')[ci('REQUEST ID')] === 'QR-1',
     'PJ31 race: the decided request\'s own row (QR-1, moved up to row 5) is the one closed (' + JSON.stringify(five(rowOf('Ben Early'))) + ')');
  ok(/^Accepted on the tracker: queue closed/.test(out) && log21().length === 1 && log21()[0][12] === 'QR-1',
     'PJ31 race: one permanent sign-off for QR-1, and the answer says the queue was closed, which it was (' + out.slice(0, 90) + ')');

  // 1b. The same on the return path.
  twoRows(true);
  as('chief@example.invalid');
  tracker('sort');
  out = run(() => returnSignoffV1(6, WHY, 'QR-1', BEN6));
  ok(JSON.stringify(five(rowOf('Aaa Synthetic'))) === JSON.stringify(['Approve sign-off', OTHER, OTHER_WHY, 'RECORDED']) &&
     JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['Return for more evidence', 'chief@example.invalid', WHY, 'RETURNED']) &&
     /^Returned on the tracker: queue RETURNED/.test(out),
     'PJ31 race, return: QR-1\'s own row is marked RETURNED, the other request\'s row is untouched (' + out.slice(0, 80) + ')');

  // 2. No REQUEST ID on either row: row 6 is used only while it still names Ben Early, SK-2 and Skill B. After the
  //    sort it names the other request, so no queue row is written, and the answer says so.
  twoRows(false);
  as('chief@example.invalid');
  tracker('sort');
  out = run(() => approveSignoffV1(6, WHY, '', BEN6_NOID));
  ok(JSON.stringify(five(rowOf('Aaa Synthetic'))) === JSON.stringify(['Approve sign-off', OTHER, OTHER_WHY, 'RECORDED']) &&
     JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['', '', '', 'OPEN']),
     'PJ31 no REQUEST ID: row 6 now holds another request, so neither row is written (Ben ' + JSON.stringify(five(rowOf('Ben Early'))) +
     ', other ' + JSON.stringify(five(rowOf('Aaa Synthetic'))) + ')');
  ok(log21().length === 1 && !/queue closed/.test(out) && /permanent sign-off log written/.test(out) && /NOT closed/.test(out) &&
     /Do not decide it again/.test(out) && /Training Division should check/.test(out),
     'PJ31 no REQUEST ID: the answer says the permanent sign-off was written and the queue row was not closed, and what to ' +
     'do (' + out.slice(0, 400) + ')');
  // Its control: with no sort, row 6 still names the request and is closed as before.
  twoRows(false);
  as('chief@example.invalid');
  out = run(() => approveSignoffV1(6, WHY, '', BEN6_NOID));
  ok(JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['Approve sign-off', 'chief@example.invalid', WHY, 'RECORDED']) &&
     /^Accepted on the tracker: queue closed/.test(out),
     'PJ31 control, no REQUEST ID and no sort: row 6 is closed as before (' + out.slice(0, 60) + ')');

  // 3. The row is deleted after the append (row 7 was Cee Synthetic's open request, QR-2, and moves up to row 6).
  twoRows(true);
  const cee = G()[HR + 1].slice(); cee[1] = 'Cee Synthetic'; cee[ci('REQUEST ID')] = 'QR-2'; G()[HR + 2] = cee;
  as('chief@example.invalid');
  tracker('delete');
  out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
  ok(JSON.stringify(five(rowOf('Cee Synthetic'))) === JSON.stringify(['', '', '', 'OPEN']) &&
     JSON.stringify(five(rowOf('Aaa Synthetic'))) === JSON.stringify(['Approve sign-off', OTHER, OTHER_WHY, 'OPEN']) &&
     G().slice(HR).filter(r => r && r.some(v => v !== '' && v != null)).length === 2,
     'PJ31 row deleted: QR-1 is on no row, so nothing is written to 20, and the row that moved into its place is untouched (' +
     JSON.stringify(five(rowOf('Cee Synthetic'))) + ')');
  ok(log21().length === 1 && !/queue closed/.test(out) && /NOT closed/.test(out) && /QR-1/.test(out),
     'PJ31 row deleted: the answer says the queue row was not closed, and names the request (' + out.slice(0, 400) + ')');

  // 4. Another decider drafts a DECISION on the row in the tracker after the append: it is no longer OPEN with a
  //    blank DECISION, so it is left as that decider left it.
  twoRows(true);
  as('chief@example.invalid');
  tracker('draft');
  out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
  ok(JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['Return for more evidence', OTHER, OTHER_WHY, 'OPEN']) &&
     !/queue closed/.test(out) && /NOT closed/.test(out),
     'PJ31 drafted meanwhile: the row keeps the other decider\'s draft, and the answer says the queue row was not closed (' +
     out.slice(0, 120) + ')');

  // 5. The queue moves after the portal writes the row and before it reads it back (a skills submission adds an
  //    OPEN request for Abe Synthetic, which the tracker's sort puts at row 6, above Ben Early). Joint review PJ34
  //    (RVPJ31-5): the request is found again by its REQUEST ID to decide whether it was closed, so the answer says
  //    the queue was closed, which it was (QR-1, now row 7), and no other row is written.
  twoRows(true);
  as('chief@example.invalid');
  let g5 = null;
  global.SpreadsheetApp.flush = () => {
    if (g5) return; g5 = true;
    const abe = G()[HR].slice(); abe[1] = 'Abe Synthetic'; abe[ci('REQUEST ID')] = 'QR-3';
    abe[ci('DECISION')] = ''; abe[ci('DECIDED BY')] = ''; abe[ci('Reason for the decision')] = ''; abe[ci('RECORD STATUS')] = 'OPEN';
    G().splice(HR + 1, 0, abe);
  };
  out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
  delete global.SpreadsheetApp.flush;
  ok(out === 'Accepted on the tracker: queue closed, permanent sign-off log written, matrix SIGNED OFF.' &&
     JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['Approve sign-off', 'chief@example.invalid', WHY, 'RECORDED']) &&
     G()[HR + 2] === rowOf('Ben Early') &&
     JSON.stringify(five(rowOf('Aaa Synthetic'))) === JSON.stringify(['Approve sign-off', OTHER, OTHER_WHY, 'OPEN']) &&
     JSON.stringify(five(rowOf('Abe Synthetic'))) === JSON.stringify(['', '', '', 'OPEN']),
     'PJ31 moved after the write (PJ34): QR-1 is found again on row 7 with the decision on it, so the answer says the ' +
     'queue was closed, and nothing else is written (' + out.slice(0, 300) + ')');

  // 6. Control: the normal path is unchanged (one OPEN row, nothing moves).
  world(PORTAL.MODE_LIVE);
  as('chief@example.invalid');
  out = run(() => approveSignoffV1(5, WHY, 'QR-1', BEN));
  const r6 = q1('PROD-BOOK');
  ok(out === 'Accepted on the tracker: queue closed, permanent sign-off log written, matrix SIGNED OFF.' &&
     JSON.stringify(five(r6)) === JSON.stringify(['Approve sign-off', 'chief@example.invalid', WHY, 'RECORDED']) &&
     r6[ci('DECISION DATE')] instanceof Date && r6[ci('EXPIRATION')] === '' && log21().length === 1 &&
     rowsOf('PROD-BOOK', PORTAL.TAB.AUDIT).some(r => r[1] === 'SIGN-OFF RECORDED'),
     'PJ31 control: the normal path closes the row with the same five cells (EXPIRATION untouched) and the same answer (' + out + ')');

  // Joint review PJ32 (RVPJ31-1, RVPJ31-2). What the not-closed answer asks of the Training Division. (a) The request's
  // row is still OPEN: the decision cells as on the SD-P- row of 21, then RECORD STATUS, no RECORD tick, and for an
  // Approve before the tracker's next matrix rebuild, whose queue sweep would otherwise cancel the row or mail a
  // refusal. (b) The row was decided or cancelled meanwhile: 21 now also holds this decision, the Division decides which
  // one stands, and nothing tells them to mark it RECORDED.
  section('PJ32  The not-closed answer says what to enter, or that the request was decided or cancelled meanwhile');
  const QT = PORTAL.TAB.QUEUE, ST = PORTAL.TAB.SIGNOFF;
  const sdp = () => { const h = BOOKS['PROD-BOOK'].sheets[ST].g[HR - 1]; return String((log21()[0] || [])[h.indexOf('DECISION ID')]); };
  const after21 = fn => { appendSignoffLogV1_ = function () { const o = realAppend.apply(this, arguments); fn(); return o; }; };
  // (a) Approve, no REQUEST ID, the sort of case 2: the request's row (now row 5) is still OPEN with a blank DECISION.
  twoRows(false);
  as('chief@example.invalid');
  tracker('sort');
  out = run(() => approveSignoffV1(6, WHY, '', BEN6_NOID));
  let id32 = sdp();
  ok(/^SD-P-\d+$/.test(id32) && out === 'Accepted on the tracker: permanent sign-off log written (' + id32 + '), but queue row ' +
     'NOT closed, matrix SIGNED OFF. The queue row was not closed: row 6 no longer holds that trainee and skill (the queue has ' +
     'moved). Do not decide it again. The Training Division should check the OPEN row of this trainee and skill (row 6 when it ' +
     'was read) on ' + QT + '. While its row is OPEN, set DECISION there to Approve sign-off, and DECIDED BY, DECISION DATE and ' +
     'the reason to match ' + id32 + ' on ' + ST + ', then set RECORD STATUS to RECORDED. Do not tick RECORD. Do this before the ' +
     'tracker\'s next matrix rebuild, which may otherwise mark the row CANCELLED : CRITERIA CHANGED or send a \'queue sweep ' +
     'refused\' alert.',
     'PJ32 (a) approve, row still OPEN: the answer says what to enter, not to tick RECORD, and to do it before the next matrix ' +
     'rebuild (' + out + ')');
  // (a) The same on the return path: RETURNED, and no matrix-rebuild sentence (the skill is not signed off).
  twoRows(false);
  as('chief@example.invalid');
  tracker('sort');
  out = run(() => returnSignoffV1(6, WHY, '', BEN6_NOID));
  id32 = sdp();
  ok(/^SD-P-\d+$/.test(id32) && /^Returned on the tracker: sign-off log written \(SD-P-\d+\), but queue NOT marked RETURNED/.test(out) &&
     out.endsWith(' The queue row was not closed: row 6 no longer holds that trainee and skill (the queue has moved). Do not ' +
     'decide it again. The Training Division should check the OPEN row of this trainee and skill (row 6 when it was read) on ' +
     QT + '. While its row is OPEN, set DECISION there to Return for more evidence, and DECIDED BY, DECISION DATE and the ' +
     'reason to match ' + id32 + ' on ' + ST + ', then set RECORD STATUS to RETURNED. Do not tick RECORD.'),
     'PJ32 (a) return, row still OPEN: the same instruction with RETURNED, and no matrix-rebuild sentence (' + out + ')');
  // (b) The request's row is cancelled after the 21 append (the reviewer's C1).
  twoRows(true);
  as('chief@example.invalid');
  after21(() => { rowOf('Ben Early')[ci('RECORD STATUS')] = 'CANCELLED : CRITERIA CHANGED'; });
  out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
  id32 = sdp();
  ok(out === 'Accepted on the tracker: permanent sign-off log written (' + id32 + '), but queue row NOT closed, matrix SIGNED ' +
     'OFF. The queue row was not closed: row 6 is no longer OPEN with a blank DECISION (CANCELLED : CRITERIA CHANGED). Do not ' +
     'decide it again. Request QR-1 was decided or cancelled on ' + QT + ' meanwhile, so ' + ST + ' now also holds this decision (' +
     id32 + '). The Training Division should check request QR-1 (row 6 when it was read) on ' + QT + ' and decide which one ' +
     'stands.' && JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['', '', '', 'CANCELLED : CRITERIA CHANGED']),
     'PJ32 (b) cancelled meanwhile: the answer says so and that the Division decides which one stands; the row is left as it is (' +
     out + ')');
  // (b) Another decider returns the request in the tracker after the 21 append (the reviewer's C2).
  twoRows(true);
  as('chief@example.invalid');
  after21(() => { const b = rowOf('Ben Early'); b[ci('DECISION')] = 'Return for more evidence'; b[ci('DECIDED BY')] = OTHER;
    b[ci('Reason for the decision')] = OTHER_WHY; b[ci('RECORD STATUS')] = 'RETURNED'; });
  out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
  id32 = sdp();
  ok(out === 'Accepted on the tracker: permanent sign-off log written (' + id32 + '), but queue row NOT closed, matrix SIGNED ' +
     'OFF. The queue row was not closed: row 6 is no longer OPEN with a blank DECISION (RETURNED, DECISION Return for more ' +
     'evidence). Do not decide it again. Request QR-1 was decided or cancelled on ' + QT + ' meanwhile, so ' + ST + ' now also ' +
     'holds this decision (' + id32 + '). The Training Division should check request QR-1 (row 6 when it was read) on ' + QT +
     ' and decide which one stands.' && !/RECORD STATUS to|mark the request|RECORDED there/.test(out) &&
     JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['Return for more evidence', OTHER, OTHER_WHY, 'RETURNED']),
     'PJ32 (b) returned by another decider meanwhile: no instruction to mark it RECORDED over that decision (' + out + ')');
  untrack();

  // Joint review PJ33 (RVPJ31-3). A REQUEST ID already on two rows when the portal first reads the queue (a hand
  // copy; the reviewer's D1: row 5 another trainee, row 6 Ben Early, both OPEN with QR-1) is refused before anything
  // is written, in the tracker's words (round 6 TR36, queueRequestDuplicateV20_8_), on both paths.
  section('PJ33  A REQUEST ID on two rows is refused before the permanent log is written');
  for (const [label, call] of [['approve', () => approveSignoffV1(6, WHY, 'QR-1', BEN6)], ['return', () => returnSignoffV1(6, WHY, 'QR-1', BEN6)]]) {
    twoRows(true);
    const g33 = G();
    g33[HR][ci('REQUEST ID')] = 'QR-1'; g33[HR][ci('DECISION')] = ''; g33[HR][ci('DECIDED BY')] = ''; g33[HR][ci('Reason for the decision')] = '';
    const rows33 = JSON.stringify(g33.slice(HR, HR + 2));
    as('chief@example.invalid');
    out = run(call);
    ok(out === 'THREW REQUEST ID QR-1 is on two rows of ' + QT + ' (rows 5, 6); nothing recorded. Fix the duplicate there first.' &&
       log21().length === 0 && JSON.stringify(G().slice(HR, HR + 2)) === rows33 &&
       !rowsOf('PROD-BOOK', PORTAL.TAB.AUDIT).some(r => r[1] === 'SIGN-OFF RECORDED'),
       'PJ33 ' + label + ', QR-1 on rows 5 and 6: refused in the tracker\'s words, nothing on 21, both rows as they were, no ' +
       'SIGN-OFF RECORDED audit (' + out.slice(0, 160) + ', 21 rows ' + log21().length + ')');
  }

  // Joint review PJ34 (RVPJ31-5; the reviewer's W1). The tracker sorts 20 between the re-find's fresh read and the
  // write: QR-0 (row 5) was just recorded by its decider, and the sort puts Ben Early's OPEN QR-1 on row 5, so the
  // cells land on row 6, now QR-0's. Found again by its REQUEST ID, QR-1 is still OPEN, so the answer says the queue
  // row was not closed; the read-back of row 6 is used only to name the request that row now holds.
  section('PJ34  Whether the request was closed is decided by finding it again by its REQUEST ID');
  {
    twoRows(true);
    const g34 = G();
    g34[HR][ci('RECORD STATUS')] = 'RECORDED';
    as('chief@example.invalid');
    const realUnc = readTabUncachedV1_;
    readTabUncachedV1_ = function (name) {
      const o = realUnc.apply(this, arguments);
      if (name === QT && log21().length) { readTabUncachedV1_ = realUnc; const x = g34[HR]; g34[HR] = g34[HR + 1]; g34[HR + 1] = x; }
      return o;
    };
    out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
    readTabUncachedV1_ = realUnc;
    ok(/NOT closed/.test(out) && !/queue closed/.test(out) &&
       out.includes(' The queue row was not closed: it was written to row 6, but read back request QR-1 (row 5) does not show ' +
       'this decision (the queue may have moved as it was written). ') &&
       out.includes(' The Training Division should check request QR-1 and row 6 (written; it now holds request QR-0) on ' + QT + '.') &&
       G()[HR] === rowOf('Ben Early') && JSON.stringify(five(rowOf('Ben Early'))) === JSON.stringify(['', '', '', 'OPEN']),
       'PJ34 sort between the re-find and the write: QR-1, found again on row 5, is still OPEN, so the answer says the queue ' +
       'row was not closed and names QR-0 as the request row 6 now holds (' + out.slice(0, 600) + ')');
  }

  // Joint review PJ35 (RVPJ31-4). The SIGN-OFF RECORDED audit detail says what happened on 20: nothing written to it,
  // written to a row whose read-back shows another REQUEST ID (the reviewer's W1), or closed on the row the request
  // was found on. It used to read 'row 6 | QR-1 | queue row NOT closed' both when nothing was written and when another
  // request's row was.
  section('PJ35  The sign-off audit detail says whether 20 was written, and on which row the request was closed');
  {
    const detail = () => String((rowsOf('PROD-BOOK', PORTAL.TAB.AUDIT).filter(r => r[1] === 'SIGN-OFF RECORDED').pop() || [])[3]);
    const realUnc = readTabUncachedV1_;
    // Nothing written: the request is cancelled after the 21 append.
    twoRows(true);
    as('chief@example.invalid');
    after21(() => { rowOf('Ben Early')[ci('RECORD STATUS')] = 'CANCELLED : CRITERIA CHANGED'; });
    out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
    let d35 = detail();
    ok(d35 === 'Approve sign-off | ' + sdp() + ' | row 6 | QR-1 | queue row NOT closed: nothing written to ' + QT +
       ' | identity ACTIVE | ' + WHY,
       'PJ35 nothing written to 20: the audit detail says so (' + d35 + ')');
    // Written to row 6, which reads back as QR-0's (the W1 sort between the re-find and the write).
    twoRows(true);
    const g35 = G();
    g35[HR][ci('RECORD STATUS')] = 'RECORDED';
    as('chief@example.invalid');
    readTabUncachedV1_ = function (name) {
      const o = realUnc.apply(this, arguments);
      if (name === QT && log21().length) { readTabUncachedV1_ = realUnc; const x = g35[HR]; g35[HR] = g35[HR + 1]; g35[HR + 1] = x; }
      return o;
    };
    out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
    readTabUncachedV1_ = realUnc;
    d35 = detail();
    ok(d35 === 'Approve sign-off | ' + sdp() + ' | row 6 | QR-1 | queue row NOT closed: written to row 6, read back shows ' +
       'QR-0 there | identity ACTIVE | ' + WHY,
       'PJ35 written to another request\'s row: the audit detail names the row and the REQUEST ID read back there (' + d35 + ')');
    // Closed on row 7: written on row 6, then moved down by a new OPEN request sorted in above it (case 5).
    twoRows(true);
    as('chief@example.invalid');
    let moved35 = false;
    global.SpreadsheetApp.flush = () => {
      if (moved35) return; moved35 = true;
      const abe = G()[HR].slice(); abe[1] = 'Abe Synthetic'; abe[ci('REQUEST ID')] = 'QR-3';
      abe[ci('DECISION')] = ''; abe[ci('DECIDED BY')] = ''; abe[ci('Reason for the decision')] = ''; abe[ci('RECORD STATUS')] = 'OPEN';
      G().splice(HR + 1, 0, abe);
    };
    out = run(() => approveSignoffV1(6, WHY, 'QR-1', BEN6));
    delete global.SpreadsheetApp.flush;
    d35 = detail();
    ok(d35 === 'Approve sign-off | ' + sdp() + ' | row 6 | QR-1 | queue closed on row 7 | identity ACTIVE | ' + WHY,
       'PJ35 closed after the queue moved: the audit detail names the row the request was closed on (' + d35 + ')');
    // The normal path, approve and return, with and without a REQUEST ID.
    for (const [label, call, want] of [
      ['approve', () => approveSignoffV1(5, WHY, 'QR-1', BEN), 'Approve sign-off | ID | row 5 | QR-1 | queue closed on row 5'],
      ['return', () => returnSignoffV1(5, WHY, 'QR-1', BEN), 'Return for more evidence | ID | row 5 | QR-1 | queue closed on row 5'],
      ['no REQUEST ID', () => approveSignoffV1(5, WHY, '', Object.assign({}, BEN, { requestId: '' })), 'Approve sign-off | ID | row 5 | queue closed on row 5']]) {
      world(PORTAL.MODE_LIVE);
      if (label === 'no REQUEST ID') G()[HR][ci('REQUEST ID')] = '';
      as('chief@example.invalid');
      out = run(call);
      d35 = detail();
      ok(d35 === want.replace('ID', sdp()) + ' | identity ACTIVE | ' + WHY,
         'PJ35 normal path, ' + label + ': the audit detail says the queue was closed and on which row (' + d35 + ')');
    }
  }
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;
