const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
// SCEMS Portal - every public server function is either a web action the page
// calls, or an editor tool only the owner can run (B-01).
//
// Apps Script lets a browser call every top-level function whose name does not
// end in "_" through google.script.run, and this web app executes as its owner.
// The web actions are exactly the ones portal/Index.html calls (plus doGet); each
// re-checks the visitor's role. Every OTHER public function must refuse a web
// visitor before it does anything.
//
//   node test/portal-owner-gate.test.js

const fs = require('fs');
const path = require('path');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const PORTAL_DIR = path.join(SCEMS_REPO_ROOT_, 'portal');
const SOURCE_FILES = fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort();

/* ---------------- the web-action set, derived from the page ---------------- */
function webActionsFrom(html) {
  const out = new Set();
  let i = 0;
  while ((i = html.indexOf('google.script.run', i)) >= 0) {
    let p = i + 'google.script.run'.length;
    for (;;) {
      while (/\s/.test(html[p])) p++;
      if (html[p] !== '.') break;
      p++;
      while (/\s/.test(html[p])) p++;
      const m = /^[A-Za-z_$][\w$]*/.exec(html.slice(p));
      if (!m) break;
      p += m[0].length;
      while (/\s/.test(html[p])) p++;
      if (html[p] !== '(') break;
      if (/^with(SuccessHandler|FailureHandler|UserObject)$/.test(m[0])) {
        let d = 0;
        do { if (html[p] === '(') d++; else if (html[p] === ')') d--; p++; } while (d > 0 && p < html.length);
        continue;
      }
      out.add(m[0]);
      break;
    }
    i = p;
  }
  return out;
}
const WEB = webActionsFrom(fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8'));
WEB.add('doGet');

/* ---------------- every public function, from the sources ---------------- */
function publicFunctions(src) {
  const out = [];
  // The next line is looked at, not consumed: one-liners sit on consecutive lines.
  const re = /^function\s+([A-Za-z0-9$][A-Za-z0-9_$]*)\s*\(([^)]*)\)\s*\{([^\n]*)(?=\n?([^\n]*))/mg;
  let m;
  while ((m = re.exec(src))) {
    if (/_$/.test(m[1])) continue;
    out.push({ name: m[1], sameLine: m[3], nextLine: m[4] });
  }
  return out;
}
const PUBLIC = [];
SOURCE_FILES.forEach(f => {
  publicFunctions(fs.readFileSync(path.join(PORTAL_DIR, f), 'utf8'))
    .forEach(p => PUBLIC.push(Object.assign({ file: f }, p)));
});
const EDITOR = PUBLIC.filter(p => !WEB.has(p.name));

section('The page defines the web surface');
ok(WEB.size >= 20, 'Index.html calls ' + WEB.size + ' server functions (doGet included)');
ok(WEB.has('refreshV1') && WEB.has('approveSignoffV1') && WEB.has('releaseTraineeV1'),
   'the everyday actions are among them');
['setUpStaging', 'switchRoleForTestingV1', 'goLive', 'pointAtStaging', 'pointAtProductionReadOnly',
 'setPortalShortAddress', 'undoRename', 'applyRosterEmails', 'authorizePortalNow'].forEach(n => {
  ok(!WEB.has(n), n + ' is not something the page calls');
});
const missingFromServer = [...WEB].filter(n => !PUBLIC.some(p => p.name === n));
ok(missingFromServer.length === 0,
   'every function the page calls exists on the server' + (missingFromServer.length ? ' (missing ' + missingFromServer.join(', ') + ')' : ''));

section('Statically: every other public function starts with requireOwnerRunV1_');
ok(EDITOR.length >= 60, EDITOR.length + ' editor tools found');
const ungated = EDITOR.filter(p => {
  const first = /^\s*$/.test(p.sameLine) ? p.nextLine : p.sameLine;
  return !/^\s*requireOwnerRunV1_\(/.test(first);
});
ok(ungated.length === 0, 'none skips the owner check' +
   (ungated.length ? ' (ungated: ' + ungated.map(p => p.file + ':' + p.name).join(', ') + ')' : ''));
const webGated = PUBLIC.filter(p => WEB.has(p.name) && /requireOwnerRunV1_/.test(p.sameLine + p.nextLine));
ok(webGated.length === 0, 'and no web action is locked to the owner (the page would break)');

/* ---------------- dynamically: call each one as a web visitor ---------------- */
let PROPS = {}, BOOKS = {}, ACTIVE = '', EFFECTIVE = '', FORM_OPENS = 0;
function FakeSheet(name, grid) { this.name = name; this.g = grid; }
FakeSheet.prototype.getName = function () { return this.name; };
FakeSheet.prototype.getLastRow = function () {
  for (let i = this.g.length - 1; i >= 0; i--) if ((this.g[i] || []).some(v => v !== '' && v != null)) return i + 1;
  return 0;
};
FakeSheet.prototype.getLastColumn = function () { return this.g.reduce((w, r) => Math.max(w, (r || []).length), 1); };
FakeSheet.prototype.getMaxRows = function () { return Math.max(this.g.length, 1000); };
FakeSheet.prototype.appendRow = function (r) { this.g[this.getLastRow()] = r.slice(); return this; };
['setFrozenRows', 'setColumnWidth', 'hideSheet', 'showSheet', 'clear', 'deleteRow'].forEach(m => FakeSheet.prototype[m] = function () { return this; });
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
   'clearDataValidations', 'setHorizontalAlignment', 'insertCheckboxes', 'merge'].forEach(m => api[m] = () => api);
  return api;
};
function Book(id, name) { this.id = id; this.name = name; this.sheets = {}; }
Book.prototype.getSheetByName = function (n) { return this.sheets[n] || null; };
Book.prototype.getId = function () { return this.id; };
Book.prototype.getName = function () { return this.name; };
Book.prototype.getUrl = function () { return 'https://example.invalid/' + this.id; };
Book.prototype.getSheets = function () { return Object.keys(this.sheets).map(n => this.sheets[n]); };
Book.prototype.insertSheet = function (n) { return (this.sheets[n] = new FakeSheet(n, [])); };
Book.prototype.deleteSheet = function (s) { delete this.sheets[s.name]; };

global.SpreadsheetApp = {
  openById: id => { if (!BOOKS[id]) throw new Error('No item with the given ID could be found: ' + id); return BOOKS[id]; },
  create: n => (BOOKS['NEW'] = new Book('NEW', n)),
  getUi: () => { throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); },
  newDataValidation: () => ({ requireValueInList: () => ({ setAllowInvalid: () => ({ setHelpText: () => ({ build: () => ({}) }) }) }) })
};
global.Session = {
  getActiveUser: () => ({ getEmail: () => ACTIVE }),
  getEffectiveUser: () => ({ getEmail: () => EFFECTIVE }),
  getScriptTimeZone: () => 'America/New_York'
};
global.PropertiesService = { getScriptProperties: () => ({
  getProperty: k => (PROPS[k] === undefined ? null : PROPS[k]),
  setProperty: (k, v) => { PROPS[k] = String(v); },
  deleteProperty: k => { delete PROPS[k]; },
  getProperties: () => Object.assign({}, PROPS) }) };
global.Utilities = { formatDate: () => '2026-12-02 12:00:00' };
global.Logger = { log: () => {} };
global.ScriptApp = { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/DEPLOYMENT/exec' }) };
global.HtmlService = {
  createTemplate: () => ({ evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }) }),
  createTemplateFromFile: () => ({ evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }) }),
  XFrameOptionsMode: { DEFAULT: 'DEFAULT' }
};
global.FormApp = { openById: () => { FORM_OPENS++; throw new Error('forms not reachable from a test'); } };
global.DriveApp = { getFileById: () => { throw new Error('no drive in a test'); },
                    getRootFolder: () => ({ getName: () => 'root' }) };

eval(SOURCE_FILES.map(f => fs.readFileSync(path.join(PORTAL_DIR, f), 'utf8')).join('\n'));

const HR = PORTAL.HEADER_ROW;
function tab(book, name, headers, rows) {
  const g = []; for (let i = 0; i < HR - 1; i++) g.push([]); g.push(headers.slice()); rows.forEach(r => g.push(r.slice()));
  book.sheets[name] = new FakeSheet(name, g);
}
function reset() { PEOPLE_CACHE_V1 = null; TAB_CACHE_V1 = {}; ALL_CACHE_V1 = {}; }
function world(mode) {
  PROPS = {}; BOOKS = {}; reset();
  const P = BOOKS['PROD-BOOK'] = new Book('PROD-BOOK', 'Prod-shaped (synthetic)');
  const S = BOOKS['STG-BOOK'] = new Book('STG-BOOK', 'Staging (synthetic)');
  PROPS[PORTAL.PROPERTY_TARGET] = 'PROD-BOOK';
  PROPS[PORTAL.PROPERTY_MODE] = mode;
  PROPS['PORTAL_PRODUCTION_SPREADSHEET_ID'] = 'PROD-BOOK';
  PROPS['PORTAL_STAGING_SPREADSHEET_ID'] = 'STG-BOOK';
  PROPS['PORTAL_DIVISION_EMAILS'] = 'chief@example.invalid';
  PROPS['PORTAL_MEDICAL_EMAILS'] = 'md@example.invalid';
  PROPS['PORTAL_RENAME'] = 'Old Fto Name -> Dana Fto';
  PROPS['PORTAL_ASSIGN'] = 'Ada Emt -> Dana Fto';
  [P, S].forEach(B => {
    tab(B, PORTAL.TAB.MASTER, ['TRAINEE', 'LEVEL', 'ASSIGNED FTO', 'START DATE', 'CURRENT PHASE', 'SET STATUS', 'TRAINEE EMAIL', 'SHIFT'],
      [['Ada Emt', 'EMT', 'Dana Fto', new Date(2026, 5, 1, 12), 'Phase 2', 'Active', 'ada@example.invalid', 'A']]);
    tab(B, PORTAL.TAB.ROSTER, ['FTO NAME', 'EMAIL', 'ACTIVE'], [['Dana Fto', 'dana@example.invalid', 'Y']]);
    tab(B, PORTAL.TAB.AUDIT, ['WHEN', 'WHAT', 'WHO', 'DETAIL', 'VERSION'], []);
  });
  tab(P, PORTAL_RENAME_LOG, ['RUN', 'TAB', 'ROW', 'COL', 'HEADER', 'WAS', 'NOW', 'BY', 'VERSION'],
    [['2026-09-01 10:00:00', PORTAL.TAB.MASTER, 5, 3, 'ASSIGNED FTO', 'Old Fto Name', 'Dana Fto', 'owner', 'x']]);
}
function snapshot() { return JSON.stringify({ PROPS, BOOKS: Object.keys(BOOKS).map(k => [k, BOOKS[k].sheets]) }); }

section('Dynamically: a web visitor calling any editor tool is refused and nothing changes');
const VISITORS = [
  ['the Training Division, signed in', 'chief@example.invalid'],
  ['a visitor with no role', 'stranger@example.invalid'],
  ['a visitor Google will not name', '']
];
VISITORS.forEach(([who, email]) => {
  const refusedAll = [], ranAny = [], changed = [];
  EDITOR.forEach(p => {
    world(PORTAL.MODE_STAGING);
    ACTIVE = email; EFFECTIVE = 'owner@example.invalid'; reset();
    const before = snapshot();
    FORM_OPENS = 0;
    let msg = '';
    try { global[p.name] ? global[p.name]('NEW') : eval(p.name + '("NEW")'); ranAny.push(p.name); }
    catch (e) { msg = String(e.message || e); }
    if (/editor tool/.test(msg)) refusedAll.push(p.name);
    else if (msg) ranAny.push(p.name + ' [' + msg.slice(0, 50) + ']');
    if (snapshot() !== before || FORM_OPENS) changed.push(p.name);
  });
  ok(refusedAll.length === EDITOR.length, who + ': all ' + EDITOR.length + ' editor tools refuse as editor tools' +
     (ranAny.length ? ' (not refused: ' + ranAny.join(', ') + ')' : ''));
  ok(changed.length === 0, who + ': and nothing in any book, property or form changed' +
     (changed.length ? ' (changed: ' + changed.join(', ') + ')' : ''));
});

section('The escalation chain from B-01 no longer works');
world(PORTAL.MODE_PRODUCTION);
ACTIVE = 'stranger@example.invalid'; EFFECTIVE = 'owner@example.invalid'; reset();
const steps = [];
[['pointAtStaging', () => pointAtStaging()],
 ['switchRoleForTestingV1', () => switchRoleForTestingV1('DIVISION')],
 ['pointAtProductionReadOnly', () => pointAtProductionReadOnly()],
 ['goLive', () => goLive()],
 ['setPortalShortAddress', () => setPortalShortAddress('https://phish.example.invalid/login')]
].forEach(([n, f]) => { try { f(); steps.push(n + ':ran'); } catch (e) { steps.push(n + ':refused'); } reset(); });
ok(steps.every(s => /refused$/.test(s)), 'every step is refused (' + steps.join(' ') + ')');
ok(PROPS[PORTAL.PROPERTY_MODE] === PORTAL.MODE_PRODUCTION && PROPS[PORTAL.PROPERTY_TARGET] === 'PROD-BOOK',
   'mode and target are unchanged');
ok(resolveViewerV1_(whoIsVisitingV1_()).role === PORTAL.ROLE.NONE, 'and the visitor still holds no role');
let wrote = false;
try { approveSignoffV1(5, 'synthetic reason text', 'QR-1'); wrote = true; } catch (e) {}
ok(!wrote, 'so they cannot write a sign-off either');

world(PORTAL.MODE_PRODUCTION);
ACTIVE = 'stranger@example.invalid'; EFFECTIVE = 'owner@example.invalid'; reset();
try { undoRename(); } catch (e) {}
ok(BOOKS['PROD-BOOK'].sheets[PORTAL.TAB.MASTER].g[HR][2] === 'Dana Fto',
   'undoRename() from the browser writes nothing to the tracker');

section('The owner, in the editor, still runs them');
world(PORTAL.MODE_STAGING);
ACTIVE = 'owner@example.invalid'; EFFECTIVE = 'owner@example.invalid'; reset();
let st = '';
try { st = whereAmI(); } catch (e) { st = 'threw: ' + e.message; }
ok(/PORTAL STATUS/.test(st), 'whereAmI() reports when the owner runs it');
let sa = '';
try { sa = setPortalShortAddress('https://example.invalid/fieldtraining'); } catch (e) { sa = 'threw: ' + e.message; }
ok(!/threw/.test(sa) && PROPS[PORTAL.PROPERTY_PUBLIC_URL] === 'https://example.invalid/fieldtraining',
   'setPortalShortAddress() works for the owner');

section('The web actions still work for the people they are for');
world(PORTAL.MODE_STAGING);
ACTIVE = 'chief@example.invalid'; EFFECTIVE = 'owner@example.invalid'; reset();
const r = refreshV1();
ok(r.viewer.role === PORTAL.ROLE.DIVISION && r.viewer.ok, 'refreshV1 resolves the Division visitor');
let page = null;
try { page = doGet({}); } catch (e) { page = null; }
ok(!!page, 'doGet serves the page to a visitor');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;
