// SCEMS Portal - cleanup P8a (CONTRACT "Master STATUS", lead, revised): a
// WRITE GUARD on advance, release and close. Rule K1 and the release keys keep
// reading PROGRAM STATUS as the cell reads; the actions refuse, writing
// nothing, when the row they would write, or another master row with the same
// cleaned name, has a STATUS holding an invisible character that reads closed
// once it is removed ('Clo' + U+200B + 'sed'). The reason names the row and
// says to retype it (the tracker's words). Synthetic people only.
//
//   R1  an older 'Closed / Released' row and a current Paramedic Phase 4
//       'Clo'+U+200B+'sed' row of one name, both keys filed: the release is
//       refused and the master is unchanged (it went through before).
//   R2  the same as EMT with no filings (a one-key level): refused.
//   R3  one 'Clo'+U+200B+'sed' row with both keys: refused; close and advance
//       on such a row: refused; every invisible character of the set.
//   R4  another row of the name hides 'Closed': advancing or closing the row
//       the lookup finds is refused, naming the other row.
//   R5  the active-trainee definition (rule K1) and the keys are unchanged:
//       the lookup still finds the same row; a clean old 'Closed / Released'
//       row and a clean active row still release; a name with two candidate
//       rows still gets the two-key reason (more than one trainee row matches
//       this name); vectors V60, V84 and V86 keep their outcomes.
//   R6  the tracker's final scope (masterStatusWriteHoldV20_8_ at a539466):
//       the refusal is the tracker's text (hiddenStatusReasonV20_8_) plus
//       "Nothing was written.", opening 'ambiguous: ...' only when the name
//       is on more than one master row; ONE audit row per refusal; the
//       single-row case for Paramedic and EMT (release, close, advance); the
//       two-row shapes of the KEYS re-review (F4a, F4b, F4c, F4e) with the
//       old row above and below; clean controls write no hold row.
//   R7  review F8: the guard runs BEFORE the "already closed" check. For a
//       name on [Closed / Released, hidden-closed, Active] rows the lookup
//       finds the old closed row; advance, release and close used to refuse
//       it as "already cleared / closed" with no audit row. They are held with
//       the tracker's reason and exactly one HELD audit row, as the tracker
//       holds (masterStatusWriteHoldV20_8_), for every hidden word and
//       invisible character of the set.
//
// Each check runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs
// (a child process per build).
//
//   node test/portal-clean-release-hidden.test.js

process.env.TZ = 'America/New_York';
const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function threw(fn) { try { fn(); return ''; } catch (e) { return String(e.message || e); } }

const BUILD = (process.argv.find(a => /^--build=/.test(a)) || '').slice(8);
if (!BUILD) {
  let failed = 0;
  ['modular', 'onefile'].forEach(function (b) {
    const r = spawnSync(process.execPath, [__filename, '--build=' + b], { encoding: 'utf8' });
    process.stdout.write(r.stdout || '');
    if (r.stderr) process.stdout.write(r.stderr);
    if (r.status !== 0) failed++;
    console.log('[' + b + '] ' + (r.status === 0 ? 'passed' : 'FAILED'));
  });
  process.exit(failed ? 1 : 0);
}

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
if (BUILD === 'onefile') {
  eval(fs.readFileSync(path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs'), 'utf8'));
} else {
  eval(fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
    .map(f => fs.readFileSync(path.join(PORTAL_DIR, f), 'utf8')).join('\n'));
}
const V = JSON.parse(fs.readFileSync(path.join(SCEMS_REPO_ROOT_, 'test', 'fixtures', 'release-key-vectors.json'), 'utf8'));
const HR = PORTAL.HEADER_ROW;
console.log('\n=== build: ' + BUILD + ' ===');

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
const REASON = 'synthetic: program complete, every skill signed off';
const HIDDEN = 'Clo\u200Bsed';
const master = () => JSON.stringify(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g);
const KEYS = [
  { ts: '2026-11-12T10:00:00', filedBy: 'Staging Division Chief', role: 'Division Chief of Training', trainee: 'Syn Medic',
    itemType: 'Advancement review', decision: 'Approved', phaseAtDecision: 'Phase 4' },
  { ts: '2026-11-13T10:00:00', filedBy: 'Staging Medical Director', role: 'Medical Director', trainee: 'Syn Medic',
    itemType: 'Advancement review', decision: 'Released', phaseAtDecision: 'Phase 4' }];
function world(level, statuses, filings) {
  vectorWorld({ trainee: 'Syn Medic', level: level, phase: 'Phase 4', queue: [], filings: filings,
    masterRows: statuses.map((s, i) => ({ name: 'Syn Medic', level: level, phase: 'Phase 4', status: s,
      phaseStart: i === statuses.length - 1 ? '2026-10-01' : '2025-03-01' })) });
}
function refused(fnName, label) {
  const before = master();
  let r = null;
  const msg = threw(() => { r = global[fnName] ? global[fnName]('Syn Medic', REASON) : eval(fnName)('Syn Medic', REASON); });
  ok(msg && /Nothing was written|already/.test(msg) && !r && master() === before,
     label + ': refused, the master unchanged' + (msg ? ' (' + msg.slice(0, 110).replace(/[^\x20-\x7e]/g, '?') + ')' : ' (it went through)'));
  return msg;
}

/* ================================================================== */
section('R1  Paramedic: old stint closed + current row ' + 'Clo<U+200B>sed' + ', both keys filed');
/* ================================================================== */
world('Paramedic', ['Closed / Released', HIDDEN], KEYS);
{
  const found = findTraineeOnMasterV1_('Syn Medic');
  ok(found && found.row === HR + 2, 'K1 unchanged: the lookup still resolves the current row (row ' + (found && found.row) + ')');
  const msg = refused('releaseTraineeV1', 'R1 release');
  ok(/PROGRAM STATUS on 01 TRAINEE MASTER row 6 holds an invisible character inside a word that reads closed or cleared/.test(msg) &&
     /Retype that cell/.test(msg) && /Nothing was written/.test(msg),
     'R1: the refusal names the row and says to retype the status (the tracker\'s words)');
}

/* ================================================================== */
section('R2  EMT (one key): old stint closed + current row Clo<U+200B>sed, no filings');
/* ================================================================== */
world('EMT', ['Closed / Released', HIDDEN], []);
refused('releaseTraineeV1', 'R2 release');

/* ================================================================== */
section('R3  One Clo<U+200B>sed row: release, close and advance');
/* ================================================================== */
world('Paramedic', [HIDDEN], KEYS);
refused('releaseTraineeV1', 'R3 release with both keys');
world('Paramedic', [HIDDEN], KEYS);
refused('closeTraineeV1', 'R3 close');
world('EMT', [HIDDEN], []);
refused('releaseTraineeV1', 'R3 EMT release');
['C\u200Blosed', 'Clo\u2060sed', 'Clos\u00C2ed', 'Re\u200Cleased', 'Clea\u200Dred', 'Clo\uFEFFsed', 'Clo\u00ADsed',
 '\u00A0Clo\u200Bsed\u00A0', 'Inde\u200Bpendent'].forEach(function (s) {
  world('EMT', [s], []);
  refused('releaseTraineeV1', 'R3 EMT release, status ' + JSON.stringify(s).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));
});
{
  vectorWorld({ trainee: 'Syn Medic', level: 'EMT', phase: 'Phase 2', queue: [], filings: [],
    masterRows: [{ name: 'Syn Medic', level: 'EMT', phase: 'Phase 2', status: HIDDEN, phaseStart: '2026-10-01' }] });
  const before = master();
  let r = null;
  const msg = threw(() => { r = advanceTraineePhaseV1('Syn Medic', REASON, 'Phase 2'); });
  ok(msg && /Nothing was written/.test(msg) && !r && master() === before,
     'R3 advance: refused, the master unchanged' + (msg ? '' : ' (it went through)'));
}

/* ================================================================== */
section('R4  Another row of the name hides Closed: advance and close are refused');
/* ================================================================== */
{
  // Row 5 'Active' EMT Phase 2, row 6 'Clo'+U+200B+'sed': both read active, so the lookup gives row 5.
  const w = () => vectorWorld({ trainee: 'Syn Medic', level: 'EMT', phase: 'Phase 2', queue: [], filings: [],
    masterRows: [{ name: 'Syn Medic', level: 'EMT', phase: 'Phase 2', status: 'Active', phaseStart: '2026-10-01' },
                 { name: 'Syn\u00A0Medic', level: 'EMT', phase: 'Phase 2', status: HIDDEN, phaseStart: '2025-03-01' }] });
  w();
  ok(findTraineeOnMasterV1_('Syn Medic').row === HR + 1, 'the lookup finds row 5, as before');
  let before = master(), r = null;
  let msg = threw(() => { r = advanceTraineePhaseV1('Syn Medic', REASON, 'Phase 2'); });
  ok(/row 6 holds an invisible character inside a word/.test(msg) && !r && master() === before,
     'R4 advance of row 5: refused, naming row 6, the master unchanged' + (msg ? '' : ' (it went through)'));
  w(); before = master(); r = null;
  msg = threw(() => { r = closeTraineeV1('Syn Medic', REASON); });
  ok(/row 6 holds an invisible character inside a word/.test(msg) && !r && master() === before,
     'R4 close of row 5: refused, naming row 6, the master unchanged' + (msg ? '' : ' (it went through)'));
}

/* ================================================================== */
section('R5  The active-trainee definition and the two-key reasons are unchanged');
/* ================================================================== */
world('EMT', ['Closed / Released', 'Active'], []);
{
  let r = null;
  const msg = threw(() => { r = releaseTraineeV1('Syn Medic', REASON); });
  ok(!msg && r && r.ok, 'control: a clean old Closed / Released row and a clean active EMT Phase 4 row: still cleared (' + (msg || 'ok') + ')');
}
world('Paramedic', ['Closed / Released', 'Active'], KEYS);
{
  let r = null;
  const msg = threw(() => { r = releaseTraineeV1('Syn Medic', REASON); });
  ok(!msg && r && r.ok, 'control: the same, Paramedic with both keys: still cleared (' + (msg || 'ok') + ')');
}
world('Paramedic', ['Active', HIDDEN], KEYS);
{
  const msg = threw(() => releaseTraineeV1('Syn Medic', REASON));
  ok(/more than one trainee row matches this name/.test(msg),
     'two rows the K1 definition reads as active: still the two-key reason (' + msg.slice(0, 90) + ')');
}
// The vector shapes the review pinned are unchanged (V60, V84, V86: read through dualAuthForV1_).
['V60', 'V84', 'V86'].forEach(function (id) {
  const v = V.vectors.filter(x => x.id === id)[0];
  if (!v) { ok(false, id + ' is in the vectors file'); return; }
  vectorWorld(v);
  const t = findTraineeOnMasterV1_(v.trainee) || traineesV1_().filter(x => x.name === v.trainee)[0];
  const got = dualAuthForV1_(t);
  ok(got.required === v.expect.required && got.complete === v.expect.complete &&
     (v.expect.division === null || got.division === v.expect.division),
     id + ': the vector outcome is unchanged');
});

/* ================================================================== */
section('R6  The tracker\'s wording, one audit row per refusal, single-row and F4 shapes');
/* ================================================================== */
// The tracker's hiddenStatusReasonV20_8_ (tracker/10_identity.gs at a539466), written out.
function trackerReason(rows, single) {
  return (single ? '' : 'ambiguous: more than one trainee row matches this name, and ') +
    'PROGRAM STATUS on 01 TRAINEE MASTER row ' + rows.join(', ') + ' holds an invisible character inside a word that ' +
    'reads closed or cleared, so it cannot be told whether that row is active. Retype that cell, then try again.';
}
// When the tracker cleanup worktree sits beside this one, the text above is checked against its function.
{
  const trk = path.join(SCEMS_REPO_ROOT_, '..', 'wt8-ctrk', 'tracker', '10_identity.gs');
  if (fs.existsSync(trk)) {
    const m = fs.readFileSync(trk, 'utf8').match(/function hiddenStatusReasonV20_8_\(rows, single\) \{[\s\S]*?\n\}\n/);
    if (m) {
      const f = new Function('TAB', 'DUPLICATE_TRAINEE_PHRASE_V20_8', m[0] + '; return hiddenStatusReasonV20_8_;')(
        { MASTER: '01 TRAINEE MASTER' }, 'more than one trainee row matches this name');
      ok(f([{ row: 6 }], true) === trackerReason([6], true) && f([{ row: 5 }, { row: 7 }], false) === trackerReason([5, 7], false),
         'the written-out text is the tracker cleanup\'s hiddenStatusReasonV20_8_');
    }
  }
}
const HELD_RE = /^(ADVANCE|RELEASE|CLOSE) HELD : PROGRAM STATUS IN DOUBT$/;
const held = () => rowsOf(PORTAL.TAB.AUDIT).filter(r => HELD_RE.test(String(r[1])));
function worldAt(level, phase, rows, filings) {
  vectorWorld({ trainee: 'Syn Medic', level: level, phase: phase, queue: [], filings: filings,
    masterRows: rows.map(m => ({ name: 'Syn Medic', level: m.level || level, phase: phase, status: m.status,
      phaseStart: m.phaseStart || '2026-10-01' })) });
}
const CALL = {
  RELEASE: () => releaseTraineeV1('Syn Medic', REASON),
  CLOSE: () => closeTraineeV1('Syn Medic', REASON),
  ADVANCE: () => advanceTraineePhaseV1('Syn Medic', REASON)
};
function heldCase(label, action, build, rows, single) {
  build();
  const before = master();
  let r = null;
  const msg = threw(() => { r = CALL[action](); });
  const want = trackerReason(rows, single) + ' Nothing was written.';
  ok(msg === want && !r && master() === before,
     label + ': refused with the tracker\'s words' + (single ? ' (no "ambiguous" opening: one master row)' : ' (ambiguous: the name is on two rows)') +
     ', the master unchanged' + (msg === want ? '' : ' [got: ' + (msg ? msg.slice(0, 120).replace(/[^\x20-\x7e]/g, '?') : 'it went through') + ']'));
  const h = held();
  ok(h.length === 1 && h[0][1] === action + ' HELD : PROGRAM STATUS IN DOUBT' && h[0][2] === 'chief@example.invalid' &&
     String(h[0][3]).indexOf(trackerReason(rows, single)) >= 0,
     label + ': exactly one audit row, ' + action + ' HELD : PROGRAM STATUS IN DOUBT, holding the reason (' + h.length + ')');
}
// The single-row case, Paramedic and EMT: release (Phase 4, Paramedic with both keys), close, advance (Phase 2).
['Paramedic', 'EMT'].forEach(function (lvl) {
  const keys = lvl === 'Paramedic' ? KEYS : [];
  heldCase('single row, ' + lvl + ' release', 'RELEASE', () => worldAt(lvl, 'Phase 4', [{ status: HIDDEN }], keys), [5], true);
  heldCase('single row, ' + lvl + ' close', 'CLOSE', () => worldAt(lvl, 'Phase 4', [{ status: HIDDEN }], keys), [5], true);
  heldCase('single row, ' + lvl + ' advance', 'ADVANCE', () => worldAt(lvl, 'Phase 2', [{ status: HIDDEN }], []), [5], true);
});
// The KEYS re-review's two-row shapes (F4a, F4b, F4c, F4e), old row above (row 5) and below (row 6).
const OLD = '2025-03-01';
[
  { id: 'F4a', level: 'Paramedic', old: { status: 'Closed / Released' }, cur: { status: 'Clo\u200Bsed' }, filings: KEYS },
  { id: 'F4b', level: 'Paramedic', old: { status: 'Closed / Released' }, cur: { status: 'Clo\u200Bsed' }, filings: [] },
  { id: 'F4c', level: 'EMT', old: { status: 'Closed / Released' }, cur: { status: 'Clo\u200Bsed' }, filings: [] },
  { id: 'F4e', level: 'Paramedic', old: { status: 'Cleared to Independent Practice', level: 'EMT' }, cur: { status: 'C\u200Blosed' },
    filings: [KEYS[0]] }
].forEach(function (c) {
  const old = Object.assign({ phaseStart: OLD }, c.old);
  heldCase(c.id + ' (old row above) release', 'RELEASE', () => worldAt(c.level, 'Phase 4', [old, c.cur], c.filings), [6], false);
  heldCase(c.id + ' (old row below) release', 'RELEASE', () => worldAt(c.level, 'Phase 4', [c.cur, old], c.filings), [5], false);
});
// Clean controls: a clean old row and a clean current row still release, and no hold row is written.
[['EMT', []], ['Paramedic', KEYS]].forEach(function (c) {
  worldAt(c[0], 'Phase 4', [{ status: 'Closed / Released', phaseStart: OLD }, { status: 'Active' }], c[1]);
  let r = null;
  const msg = threw(() => { r = releaseTraineeV1('Syn Medic', REASON); });
  ok(!msg && r && r.ok && held().length === 0, 'clean control, ' + c[0] + ': cleared, no hold audit row (' + (msg || 'ok') + ')');
});
worldAt('EMT', 'Phase 2', [{ status: 'Active' }], []);
{
  let r = null;
  const msg = threw(() => { r = advanceTraineePhaseV1('Syn Medic', REASON); });
  ok(!msg && r && r.ok && held().length === 0, 'clean control: one clean row advances, no hold audit row (' + (msg || 'ok') + ')');
}

/* ================================================================== */
section('R7  Review F8: the guard runs before the "already closed" check');
/* ================================================================== */
// [Closed / Released, hidden-closed, Active]: rows 5, 6, 7; the hidden row is 6.
['Paramedic', 'EMT'].forEach(function (lvl) {
  const keys = lvl === 'Paramedic' ? KEYS : [];
  const three = phase => () => worldAt(lvl, phase,
    [{ status: 'Closed / Released', phaseStart: OLD }, { status: HIDDEN, phaseStart: OLD }, { status: 'Active' }], keys);
  heldCase('[Closed, hidden, Active], ' + lvl + ' release', 'RELEASE', three('Phase 4'), [6], false);
  heldCase('[Closed, hidden, Active], ' + lvl + ' close', 'CLOSE', three('Phase 4'), [6], false);
  heldCase('[Closed, hidden, Active], ' + lvl + ' advance', 'ADVANCE', three('Phase 2'), [6], false);
});
// Every hidden word and invisible character of the set, release, Paramedic with both keys.
[['Clo', 'sed'], ['Rel', 'eased'], ['Clea', 'red'], ['Inde', 'pendent'], ['With', 'drawn'], ['Arch', 'ived']].forEach(function (w) {
  ['\u200B', '\u200C', '\u200D', '\u2060', '\uFEFF', '\u00C2', '\u00AD'].forEach(function (z) {
    heldCase('[Closed, ' + w.join('<' + z.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '>') + ', Active] release',
      'RELEASE', () => worldAt('Paramedic', 'Phase 4',
        [{ status: 'Closed / Released', phaseStart: OLD }, { status: w[0] + z + w[1], phaseStart: OLD }, { status: 'Active' }], KEYS),
      [6], false);
  });
});
// A name whose only rows are closed (no hidden word) still says it is already closed, and writes no hold row.
{
  worldAt('EMT', 'Phase 4', [{ status: 'Closed / Released' }], []);
  const msg = threw(() => releaseTraineeV1('Syn Medic', REASON));
  ok(/already cleared \/ closed/.test(msg) && held().length === 0, 'a clean closed row: "already cleared / closed", no hold audit row (' + msg.slice(0, 60) + ')');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
