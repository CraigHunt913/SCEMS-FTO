const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
// SCEMS v20.8 — the tracker's web app is not a back door (TRK-SEC).
//
// The tracker is deployed as a web app (doGet). Every HtmlService page a web
// app serves carries google.script.run, which can call any project function
// whose name does not end in "_". When the deployment executes as its owner,
// a visitor Google does not name has an empty active user and the owner as
// the effective user. Before v20.8 identityV20_2_ fell through to the
// EFFECTIVE tier — the owner — so every role gate passed, and the ungated
// admin runners (setOperatorAccountV20_2, the apply/repair/step runners,
// freshStartClean ...) had no gate at all.
//
// Synthetic accounts only (example.org). Nothing is sent anywhere.
//   node test/tracker-web-surface.test.js

const fs = require('fs');

let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const OWNER = 'owner@example.org', VISITOR = 'td-member@example.org';
let ACTIVE = '', EFFECTIVE = '', UI = false, PROPS = {}, SYSLOG = [], TOUCH = [];
const noteTouch = what => () => { TOUCH.push(what); throw new Error('touched ' + what); };

global.SpreadsheetApp = {
  getActiveSpreadsheet: () => { TOUCH.push('spreadsheet'); return { getSheetByName: () => null, getSheets: () => [], getId: () => 'SS', toast: () => {} }; },
  openById: noteTouch('openById'),
  getUi: () => { if (!UI) throw new Error('Cannot call SpreadsheetApp.getUi() from this context.');
    return { alert: () => 'YES', ButtonSet: { YES_NO: 1, OK_CANCEL: 2 }, Button: { YES: 'YES', OK: 'OK' },
      prompt: () => ({ getSelectedButton: () => 'OK', getResponseText: () => '' }) }; },
  flush: () => {}, ProtectionType: { SHEET: 'SHEET', RANGE: 'RANGE' }
};
global.Session = {
  getActiveUser: () => ({ getEmail: () => ACTIVE }),
  getEffectiveUser: () => ({ getEmail: () => EFFECTIVE }),
  getScriptTimeZone: () => 'America/New_York'
};
global.PropertiesService = { getScriptProperties: () => ({
  getProperty: k => (PROPS[k] === undefined ? null : PROPS[k]),
  setProperty: (k, v) => { TOUCH.push('setProperty ' + k); PROPS[k] = String(v); },
  deleteProperty: k => { TOUCH.push('deleteProperty ' + k); delete PROPS[k]; },
  getProperties: () => PROPS }) };
global.Utilities = { getUuid: () => 'u-stub', formatDate: d => String(d), sleep: () => {} };
global.Logger = { log: () => {} };
global.MailApp = { sendEmail: noteTouch('mail'), getRemainingDailyQuota: () => 100 };
global.GmailApp = { sendEmail: noteTouch('gmail') };
global.FormApp = { openById: noteTouch('form'), openByUrl: noteTouch('form'), create: noteTouch('form') };
global.DriveApp = { getFileById: noteTouch('drive'), getFoldersByName: noteTouch('drive'), createFolder: noteTouch('drive') };
global.ScriptApp = { getProjectTriggers: () => { TOUCH.push('triggers'); return []; }, newTrigger: noteTouch('newTrigger'),
  deleteTrigger: noteTouch('deleteTrigger'), getService: () => ({ getUrl: () => '' }) };
global.LockService = { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) };
global.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
global.HtmlService = { createHtmlOutput: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }),
  createHtmlOutputFromFile: noteTouch('html'), XFrameOptionsMode: { ALLOWALL: 1 } };

eval(fs.readFileSync(SCEMS_REPO_ROOT_ + '/Code.gs', 'utf8'));
systemLog_ = function (l, k, d) { SYSLOG.push({ l, k, d: String(d) }); };
appendRowsHeaderMappedV20_1_ = function () { return { firstRow: 5, count: 1 }; };   // 93 ACCESS LOG write
// The owner holds every role. If anything resolves to the owner, the gate opens.
resolveAuthorizedActorV20_1_ = function (e) {
  return e === OWNER ? { ok: true, roles: ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION'], person: null }
                     : { ok: true, roles: [], person: null };
};

function ctx(active, effective, ui) { ACTIVE = active; EFFECTIVE = effective; UI = !!ui; SYSLOG = []; TOUCH = []; PROPS = {}; }

// ---------------------------------------------------------------- //
section('A web request (deployment executes as the owner, visitor not named)');
// ---------------------------------------------------------------- //
ctx('', OWNER, false);
let id = identityV20_2_();
ok(id.email === '' && id.tier === '', 'identity does NOT resolve to the owner (EFFECTIVE tier) for an unnamed web visitor');
PROPS.SCEMS_OPERATOR_EMAIL = OWNER;
id = identityV20_2_();
ok(id.email === '' && id.tier === '', 'nor to the configured OPERATOR account');
let g = requireActorV20_2_('CHANGE DELIVERY MODE');
ok(g.ok === false, 'so the role gate refuses (CHANGE DELIVERY MODE)');
ctx('', OWNER, false);
let r = goLive();
ok(/REFUSED/.test(String(r)) && PROPS.SCEMS_LIVE !== 'LIVE' && !TOUCH.some(t => /setProperty/.test(t)),
   'goLive() called through google.script.run changes nothing');
ctx('', OWNER, false);
r = setOperatorAccountV20_2('attacker@example.org');
ok(/REFUSED/.test(r) && PROPS.SCEMS_OPERATOR_EMAIL === undefined, 'setOperatorAccountV20_2 refuses and stores nothing');
ok(SYSLOG.some(e => e.k === 'EDITOR-ONLY ACTION REFUSED' && /setOperatorAccountV20_2/.test(e.d)),
   'and the refusal is logged');

// ---------------------------------------------------------------- //
section('Every editor-only / destructive entry point refuses a web request and touches nothing');
// ---------------------------------------------------------------- //
const SRC = fs.readFileSync(SCEMS_REPO_ROOT_ + '/Code.gs', 'utf8');
const guarded = [];
SRC.replace(/^function ([A-Za-z0-9_]+)\([^)]*\) \{\n  var deny8 = editorOnlyV20_8_\('([A-Za-z0-9_]+)'\)/mg,
  (m, fn, label) => { if (fn === label) guarded.push(fn); return m; });
const MUST = ['setOperatorAccountV20_2', 'goLive', 'backToTestMode', 'purgeTestRows', 'freshStartClean',
  'archiveFormCopies', 'applyEngineRepairV20_6', 'applyMigrationV20_1', 'applyLinkDecisionsV20_1',
  'applyStrandedDecisionsV20_1', 'applyBackfillCleanupV20_1', 'applyAdvancementV20_1', 'removeMigrationSheetsV20_1',
  'repairAllTriggersNow', 'installTriggers', 'rebuildFormIdsNow', 'fixPhantomsNowV20_1', 'fixAllFlagsNowV20_1',
  'replayResponseV20_1', 'backfillHubTabV20_1', 'catchUpUnprocessed', 'recordPendingDecisionsV20_1',
  'START_HERE', 'goLiveChecklistV20_2', 'deploymentPreflight', 'FINISH_TRACKER', 'SIMPLIFY_EVERYTHING',
  'stepA_linkLegacy', 'stepL_acknowledgeHistorical', 'applyDecisionQueueHeaderRepairV20_8',
  'previewDecisionQueueHeaderV20_8', 'skillShiftDateReportV20_8', 'reconciliationPreviewV20_8'];
const missing = MUST.filter(n => guarded.indexOf(n) < 0);
ok(missing.length === 0, 'the guard is the first statement of every listed entry point (' + guarded.length +
   ' guarded)' + (missing.length ? ' — missing: ' + missing.join(', ') : ''));

// A new admin runner must not slip through: anything public whose name says it
// applies, repairs, purges, installs, replays or backfills must be guarded,
// role-gated, or a retired stub that writes nothing.
const fnBodies = {};
{ const re = /^function ([A-Za-z0-9_$]+)\s*\(/mg; let m; const pos = [];
  while ((m = re.exec(SRC))) pos.push([m[1], m.index]);
  pos.forEach((p, i) => { fnBodies[p[0]] = SRC.slice(p[1], i + 1 < pos.length ? pos[i + 1][1] : SRC.length); }); }
const RISKY = /^(apply|repair|fix|purge|freshStart|step[A-L]_|install|harden|remove|backfill|replay|recordPending|setOperator|goLive|backToTestMode|FINISH_|START_HERE|SIMPLIFY_|archiveFormCopies)/;
const ungated = Object.keys(fnBodies).filter(n => !/_$/.test(n) && RISKY.test(n)).filter(n => {
  const b = fnBodies[n];
  if (/editorOnlyV20_8_\(|gateV20_2_\(|denyV20_2_\(|requireActorV20_2_\(/.test(b)) return false;
  if (/RETIRED/.test(b) && !/setValue|appendRow|deleteRow|setProperty|insertSheet/.test(b)) return false;  // retired stub
  if (/Report$|Preview$/.test(n) && /return [A-Za-z0-9_]+\(''\)/.test(b)) return false;      // read-only report wrapper
  const w = b.trim().match(/^function [^\n]*\{\s*return ([A-Za-z0-9_]+)\(\);?\s*\}\s*(\n|$)/);         // one-line delegate
  if (w && fnBodies[w[1]] && /editorOnlyV20_8_\(|gateV20_2_\(|denyV20_2_\(/.test(fnBodies[w[1]])) return false;
  return true;
});
ok(ungated.length === 0, 'no public apply/repair/purge/install/replay/step runner is left without a guard' +
   (ungated.length ? ': ' + ungated.join(', ') : ''));

const ARGS = { applyMigrationV20_1: ['APPLY V20_1'], applyLinkDecisionsV20_1: ['LINK LEGACY'],
  applyStrandedDecisionsV20_1: ['RECORD STRANDED', 'INCLUDE CLOSED'], fixPhantomsNowV20_1: ['FIX PHANTOMS'],
  freshStartClean: ['CLEAN SCEMS Tracker COPY'], applyEngineRepairV20_6: ['REPAIR THE ENGINE KEY COLUMN'],
  setOperatorAccountV20_2: ['attacker@example.org'], replayResponseV20_1: ['FORM', 'RESP'],
  backfillHubTabV20_1: ['Form Responses 1'], goLiveChecklistV20_2: ['attacker@example.org'],
  applyDecisionQueueHeaderRepairV20_8: ['REPAIR 12 DECISION QUEUE HEADER ROW ONLY'] };
[['an unnamed visitor', ''], ['a named visitor who is not the account the app runs as', VISITOR]].forEach(([who, active]) => {
  const leaked = [];
  guarded.forEach(fn => {
    ctx(active, OWNER, false);
    let out;
    try { out = global[fn] ? global[fn].apply(null, ARGS[fn] || []) : eval(fn).apply(null, ARGS[fn] || []); }
    catch (e) { out = 'THREW ' + e.message; }
    if (!/REFUSED/.test(String(out)) || TOUCH.length) leaked.push(fn + (TOUCH.length ? ' touched ' + TOUCH.join('/') : ' returned ' + String(out).slice(0, 40)));
  });
  ok(leaked.length === 0, 'for ' + who + ', all ' + guarded.length + ' refuse before touching the book, properties, forms, triggers or mail' +
     (leaked.length ? ' — leaked: ' + leaked.join('; ') : ''));
});

// ---------------------------------------------------------------- //
section('Legitimate callers still work');
// ---------------------------------------------------------------- //
ctx(OWNER, OWNER, false);   // the owner in the script editor
ok(editorOnlyV20_8_('x') === '', 'the owner in the script editor (active = effective) passes the guard');
r = setOperatorAccountV20_2('operator@example.org');
ok(PROPS.SCEMS_OPERATOR_EMAIL === 'operator@example.org', 'and can still set the operator account');
id = identityV20_2_();
ok(id.tier === 'ACTIVE' && id.email === OWNER, 'with a verified ACTIVE identity');

ctx('', 'menu-user@example.org', true);   // a menu click inside the spreadsheet, consumer account
id = identityV20_2_();
ok(id.tier === 'EFFECTIVE' && id.email === 'menu-user@example.org',
   'a menu click inside the spreadsheet still resolves the EFFECTIVE tier (consumer accounts keep working)');
ok(editorOnlyV20_8_('x') === '', 'and passes the editor-only guard');

ctx('', OWNER, false);      // an installable edit trigger: real Range, no UI, owner effective
let seen = null;
const realConsole = consoleEditV20_3_;
consoleEditV20_3_ = function () { seen = identityV20_2_(); return true; };
const realRange = { getSheet: () => ({ getName: () => 'TRAINEES' }), getRow: () => 5, getColumn: () => 1 };
onSheetEdit({ range: realRange, value: 'TRUE' });
ok(seen && seen.tier === 'EFFECTIVE' && seen.email === OWNER,
   'inside a genuine edit trigger the trigger owner is still the attested actor (unchanged behaviour)');
ok(TRIGGER_CONTEXT_V20_8_ === '', 'and the trigger context ends with the trigger');
seen = null;
onSheetEdit({ range: { getSheet: 'not a function' }, value: 'TRUE' });   // google.script.run can only send plain data
ok(seen === null && identityV20_2_().email === '', 'a forged event object from the web does not open the trigger context');
consoleEditV20_3_ = realConsole;

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
