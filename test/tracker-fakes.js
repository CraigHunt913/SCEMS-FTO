// Shared Apps Script fakes for the v20.8 tracker regression tests
// (test/tracker-*.test.js). Not a test itself. Synthetic data only.
//
// FakeSheet follows Google Sheets where it matters to these tests:
// getLastRow() is the last row holding ANY value, and an unticked checkbox
// holds FALSE, so checkbox padding counts as "used" exactly as it does live.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const S = {
  SHEETS: {}, SENT: [], SYSLOG: [], PROPS: {}, ACTIVE: 'chief@example.org', EFFECTIVE: 'chief@example.org',
  UI: true, LOCK_FREE: true, FORMS: {}, TZ: 'America/New_York'
};

/** What Sheets shows for a value (dates as M/d/yyyy H:mm:ss, like a form timestamp). */
function displayV(v) {
  if (v instanceof Date) return (v.getMonth() + 1) + '/' + v.getDate() + '/' + v.getFullYear() + ' ' +
    v.getHours() + ':' + String(v.getMinutes()).padStart(2, '0') + ':' + String(v.getSeconds()).padStart(2, '0');
  return String(v == null ? '' : v);
}

function FakeSheet(name, grid) { this.name = name; this.g = grid; this.maxRows = Math.max(grid.length, 50); this.hidden = false; }
FakeSheet.prototype.getName = function () { return this.name; };
FakeSheet.prototype.getSheetId = function () { return 777; };
FakeSheet.prototype.getFormUrl = function () { return ''; };
FakeSheet.prototype.isSheetHidden = function () { return this.hidden; };
FakeSheet.prototype.hideSheet = function () { this.hidden = true; return this; };
FakeSheet.prototype.showSheet = function () { this.hidden = false; return this; };
FakeSheet.prototype.getLastRow = function () {
  for (let i = this.g.length - 1; i >= 0; i--) if ((this.g[i] || []).some(v => v !== '' && v !== null && v !== undefined)) return i + 1;
  return 0;
};
FakeSheet.prototype.getLastColumn = function () { return this.g.reduce((w, r) => Math.max(w, (r || []).length), 1); };
FakeSheet.prototype.getMaxRows = function () { return Math.max(this.maxRows, this.g.length); };
FakeSheet.prototype.getMaxColumns = function () { return Math.max(30, this.getLastColumn()); };
FakeSheet.prototype.insertRowsAfter = function (a, n) { this.maxRows = this.getMaxRows() + n; return this; };
FakeSheet.prototype.insertColumnsAfter = function () { return this; };
FakeSheet.prototype.getConditionalFormatRules = function () { return []; };
FakeSheet.prototype.appendRow = function (r) { this.g[this.getLastRow()] = r.slice(); return this; };
FakeSheet.prototype.getDataRange = function () { return this.getRange(1, 1, Math.max(this.getLastRow(), 1), this.getLastColumn()); };
FakeSheet.prototype.setFrozenRows = function () { return this; };
FakeSheet.prototype.getRange = function (r, c, nr, nc) {
  const sh = this; let R = r, C = c, NR = nr || 1, NC = nc || 1;
  if (typeof r === 'string') {
    const m = r.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
    const col = s => s.split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
    C = col(m[1]); R = Number(m[2]);
    if (m[3]) { NC = col(m[3]) - C + 1; NR = Number(m[4]) - R + 1; }
  }
  const api = {
    getRow: () => R, getColumn: () => C, getNumRows: () => NR, getNumColumns: () => NC, getSheet: () => sh,
    getValues: () => { const o = []; for (let i = 0; i < NR; i++) { const row = sh.g[R - 1 + i] || [], s = [];
      for (let j = 0; j < NC; j++) s.push(row[C - 1 + j] === undefined ? '' : row[C - 1 + j]); o.push(s); } return o; },
    getDisplayValues: () => api.getValues().map(x => x.map(displayV)),
    getValue: () => { const v = (sh.g[R - 1] || [])[C - 1]; return v === undefined ? '' : v; },
    getDisplayValue: () => String(api.getValue()),
    setValue: v => { (sh.g[R - 1] = sh.g[R - 1] || [])[C - 1] = v; return api; },
    setValues: vs => { vs.forEach((row, i) => { sh.g[R - 1 + i] = sh.g[R - 1 + i] || [];
      row.forEach((v, j) => { sh.g[R - 1 + i][C - 1 + j] = v; }); }); return api; },
    setFormula: f => { (sh.g[R - 1] = sh.g[R - 1] || [])[C - 1] = f; return api; },
    getFormula: () => { const v = (sh.g[R - 1] || [])[C - 1]; return typeof v === 'string' && v[0] === '=' ? v : ''; },
    getFormulas: () => api.getValues().map(x => x.map(v => (typeof v === 'string' && v[0] === '=' ? v : ''))),
    insertCheckboxes: () => { for (let i = 0; i < NR; i++) { sh.g[R - 1 + i] = sh.g[R - 1 + i] || [];
      for (let j = 0; j < NC; j++) if (sh.g[R - 1 + i][C - 1 + j] === undefined || sh.g[R - 1 + i][C - 1 + j] === '') sh.g[R - 1 + i][C - 1 + j] = false; }
      sh.checkboxes = (sh.checkboxes || 0) + NR; return api; },
    clearContent: () => { for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) if (sh.g[R - 1 + i]) sh.g[R - 1 + i][C - 1 + j] = ''; return api; }
  };
  ['setDataValidation', 'setNumberFormat', 'clearDataValidations', 'setFontWeight', 'setBackground', 'setFontColor',
   'setWrap', 'setFontSize', 'setFontFamily', 'setVerticalAlignment', 'setHorizontalAlignment', 'merge', 'setNote',
   'setFontStyle', 'createFilter', 'setBorder', 'removeCheckboxes', 'clearFormat'].forEach(m => { if (!api[m]) api[m] = () => api; });
  api.getMergedRanges = () => [];
  return api;
};

function book() {
  return {
    getSheetByName: n => S.SHEETS[n] || null,
    getSheets: () => Object.values(S.SHEETS),
    getId: () => 'SYNTHETIC-BOOK', getName: () => 'SYNTHETIC tracker', toast: () => {},
    insertSheet: n => (S.SHEETS[n] = new FakeSheet(n, []))
  };
}

function install() {
  global.SpreadsheetApp = {
    getActiveSpreadsheet: book, openById: book,
    getUi: () => { if (!S.UI) throw new Error('Cannot call SpreadsheetApp.getUi() from this context.');
      return { alert: () => 'YES', ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK' } }; },
    flush: () => {}, ProtectionType: { SHEET: 'SHEET', RANGE: 'RANGE' },
    newDataValidation: () => { const v = { requireValueInList: () => v, setAllowInvalid: () => v, setHelpText: () => v,
      requireCheckbox: () => v, build: () => ({}) }; return v; }
  };
  global.Session = { getActiveUser: () => ({ getEmail: () => S.ACTIVE }), getEffectiveUser: () => ({ getEmail: () => S.EFFECTIVE }),
    getScriptTimeZone: () => S.TZ };
  global.Utilities = { getUuid: () => 'u' + Math.random().toString(16).slice(2, 10),
    formatDate: (d, tz, f) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d)),
    computeDigest: () => [1, 2, 3], base64Encode: () => 'ZGlnZXN0', DigestAlgorithm: { MD5: 'MD5', SHA_256: 'SHA_256' },
    Charset: { UTF_8: 'UTF8' }, sleep: () => {} };
  global.Logger = { log: () => {} };
  global.PropertiesService = { getScriptProperties: () => ({ getProperty: k => (S.PROPS[k] === undefined ? null : S.PROPS[k]),
    setProperty: (k, v) => { S.PROPS[k] = String(v); }, deleteProperty: k => { delete S.PROPS[k]; }, getProperties: () => S.PROPS }) };
  global.MailApp = { sendEmail: function (to, subj, body) { S.SENT.push(typeof to === 'object' ? to : { to: String(to), subject: String(subj), body: String(body || '') }); },
    getRemainingDailyQuota: () => 100 };
  global.LockService = { getScriptLock: () => ({ tryLock: () => S.LOCK_FREE, waitLock: () => { if (!S.LOCK_FREE) throw new Error('lock busy'); }, releaseLock: () => {} }) };
  global.FormApp = { openById: id => { if (S.FORMS[id]) return S.FORMS[id]; throw new Error('no form'); }, openByUrl: () => { throw new Error('no form'); } };
  global.ScriptApp = { getProjectTriggers: () => [], getService: () => ({ getUrl: () => '' }) };
  global.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
  global.DriveApp = {};
}

/** Loads Code.gs into the CALLER's scope: `eval(F.code())`. */
function code() { return fs.readFileSync(path.join(ROOT, 'Code.gs'), 'utf8'); }

function reset() {
  S.SHEETS = {}; S.SENT = []; S.SYSLOG = []; S.PROPS = {}; S.FORMS = {};
  S.ACTIVE = 'chief@example.org'; S.EFFECTIVE = 'chief@example.org'; S.UI = true; S.LOCK_FREE = true;
}

/** A tab with its header on row `hr` (default 4), data from the next row. */
function tab(name, headers, rows, hr) {
  const g = []; for (let i = 0; i < (hr || 4) - 1; i++) g.push([]);
  if (headers) g.push(headers.slice());
  (rows || []).forEach(r => g.push(r.slice()));
  S.SHEETS[name] = new FakeSheet(name, g);
  return S.SHEETS[name];
}

/** Production header rows (header names only) from the Phase-1 staging schema
 *  when it is available; the copy embedded here is used otherwise. */
const PROD_HEADERS = {
  '01 TRAINEE MASTER': ['Trainee', 'Employee ID', 'Level', 'How they came in', 'Training officer', 'Started', 'Current Phase',
    'Program status', 'Email address', 'Phase started', 'Not-responding-to-training date', 'ENTRY PROFILE KEY', 'Cleared date', 'Notes'],
  '12 DECISION QUEUE': ['Raised', 'TRAINEE', 'What it is', 'OWNER', '', 'Due', 'DECISION', 'DECIDED BY', 'Decided on', 'STATUS'],
  '16 DECISIONS RAW': ['TIMESTAMP', 'FILED BY', 'ROLE', 'TRAINEE', 'ITEM TYPE', 'DECISION', 'RATIONALE', 'EFFECTIVE DATE', 'PHASE AT DECISION'],
  '04 URGENT CONCERNS RAW': ['Timestamp', 'TRAINING OFFICER CONTACTED', 'Reporter', 'Role', 'Trainee', 'Date', 'Shift', 'Category',
    'What Happened', 'Action Taken', 'RESOLUTION (TCO)', 'DATE CLOSED', 'STATUS', 'OWNER'],
  '20 SKILL VALIDATION QUEUE': ['Ready since', 'TRAINEE', 'SKILL ID', 'DOMAIN', 'SKILL', 'Evidence so far', 'DECISION', 'DECIDED BY',
    'DECISION DATE', 'EXPIRATION', 'Reason for the decision', 'RECORD STATUS', 'Last evidence', 'REVIEW', 'REQUEST ID', 'RECORD'],
  '19 SKILL EVIDENCE LOG': ['EVENT ID', 'TIMESTAMP', 'SHIFT DATE', 'TRAINEE', 'Level then', 'PHASE', 'FTO', 'SKILL ID', 'DOMAIN', 'SKILL',
    'CONTEXT', 'STAGE', 'OUTCOME', 'Prompting needed', 'Call number', 'What the FTO wrote', 'SOURCE FORM', 'SOURCE ROW', 'Accepted?',
    'ATTESTATION', 'SOURCE FORM ID', 'SOURCE RESPONSE ID', 'WRITER VERSION', 'PERSON ID', 'ASSIGNMENT ID'],
  '21 SKILL SIGN-OFF LOG': ['DECISION ID', 'TIMESTAMP', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION', 'DECIDED BY', 'DECISION DATE',
    'EXPIRATION', 'Reason given', 'SOURCE QUEUE ROW', 'Standard used', 'REQUEST ID', 'SUPERSEDES', 'DECIDED BY PERSON ID', 'WRITER VERSION'],
  '91 INGESTION LEDGER': ['LEDGER KEY', 'FORM ID', 'RESPONSE ID', 'FORM TITLE', 'KIND', 'RECEIVED AT', 'STATE', 'DETAIL', 'EVENTS WRITTEN',
    'PROCESSED AT', 'WRITER VERSION'],
  '02 FTO SHIFT EVAL RAW': ['Timestamp', 'FTO', 'Trainee', 'Level', 'Entry Profile', 'Phase', 'Shift Date', 'Shift', 'Unit / Station',
    'Calls Run', 'Trainee Role', 'Focus Area', 'Assessment', 'Treatment', 'Communication', 'Documentation', 'Scene Leadership',
    'Professionalism', 'Scored 1 or 5', 'Documented Situation', 'Call Numbers', 'Strength', 'Improve', 'Next Shift Focus',
    'Skills Progressed', 'Red Flag', 'Red Flag Detail', 'CS Issue', 'Documentation Issue', 'NRT', 'Prior Coaching',
    'Still Not Improving', 'Advancement Review', 'TO Review', 'Clinical Disagreement'],
  '03 SELF-REFLECTION RAW': ['Timestamp', 'Trainee', 'Shift Date', 'Phase', 'Went Well', 'Was Hard', 'Work On', 'Progressing',
    'Confidence', 'Feedback', 'Concern Flag', 'Concern Detail'],
  '17 TRAINEE ARCHIVE': ['DATE ARCHIVED', 'TRAINEE', 'LEVEL', 'ENTRY PROFILE', 'FTO', 'PHASE AT EXIT', 'FINAL STATUS', 'EVALS LOGGED', 'NOTES'],
  '90 PERSON REGISTRY': ['PERSON ID', 'TYPE', 'DISPLAY NAME', 'NORMALIZED NAME', 'EMPLOYEE ID', 'EMAIL', 'CERT LEVEL', 'SHIFT',
    'TRAINS EMT', 'TRAINS AEMT', 'TRAINS PARAMEDIC', 'ROLE', 'ACTIVE', 'SOURCE', 'CREATED', 'NOTES'],
  '22 FTO ROSTER': ['FTO NAME', 'SHIFT', 'CERT LEVEL', 'TRAINS EMT', 'TRAINS AEMT', 'TRAINS PARAMEDIC', 'ACTIVE', 'NOTES', 'EMAIL', 'EMPLOYEE ID'],
  '06 PHASE - STATUS ENGINE': ['Trainee', 'Level', 'Entry Profile', 'Assigned FTO', 'Phase', 'Human-Set Status', 'Shifts Logged',
    'Last Eval Date', 'Days Since Eval', 'Avg (Window)', 'Avg (Prior Window)', 'Trend', 'Open Red Flags', 'SKILLS READY FOR VALIDATION',
    'Advancement Requested', 'NRT Filed', 'Clinical Disagreement', 'Computed Status', 'Next Decision Due', 'MIN SHIFTS', 'DAYS IN PHASE',
    'SNOOZE', 'reminder (auto)'],
  '15 SKILL CATALOG': ['SKILL ID', 'DOMAIN', 'SKILL', 'EMT REQUIRED', 'AEMT REQUIRED', 'PARAMEDIC REQUIRED', 'ACTIVE', 'ALLOWED CONTEXT',
    'MIN SUCCESSFUL REPS', 'MIN INDEPENDENT REPS', 'MIN DISTINCT DATES', 'MIN DISTINCT FTOS', 'SIGN-OFF AUTHORITY', 'STANDARD / SOURCE',
    'EFFECTIVE DATE', 'RETIRE DATE', 'APPROVAL STATUS'],
  '18 SYSTEM LOG': ['TIMESTAMP', 'SEVERITY', 'EVENT', 'DETAIL', 'EXECUTED BY']
};
(function loadSchema() {
  const p = process.env.SCEMS_STAGING_SCHEMA;
  if (!p || !fs.existsSync(p)) return;
  try {
    JSON.parse(fs.readFileSync(p, 'utf8')).tabs.forEach(t => {
      if (PROD_HEADERS[t.tab] && Array.isArray(t.headers)) PROD_HEADERS[t.tab] = t.headers.map(h => (h == null ? '' : h));
    });
  } catch (e) { /* embedded copy stands */ }
})();

/** Builds a row for a production-shaped tab from { header: value }. */
function prodRow(tabName, obj) { return PROD_HEADERS[tabName].map(h => (obj[h] !== undefined ? obj[h] : '')); }
function prodTab(tabName, objs) { return tab(tabName, PROD_HEADERS[tabName], (objs || []).map(o => prodRow(tabName, o))); }

const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function done() { console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0); }

module.exports = { S, FakeSheet, install, code, reset, tab, prodTab, prodRow, PROD_HEADERS, daysAgo, ok, section, done, ROOT };
