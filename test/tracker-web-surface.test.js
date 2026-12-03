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
// Round 6 TR39 (declared, setup only): the stub stands for a row that reached 18 SYSTEM LOG, so it returns true as
// systemLog_ then does (TR33); the clock-refusal de-dup and its HOME refresh now act only on a written row.
systemLog_ = (logged39 => function (l, k, d) { logged39(l, k, d); return true; })(systemLog_);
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

// v20.8 (TRK-SEC residual): a WHITELIST, not a name pattern. A regex over
// names (apply|repair|...) cannot see sendMail, mirror, decisionAlerts or
// getList, and those were all still callable by an unnamed web visitor. Every
// public function (google.script.run can call any name that does not end in
// "_") must be in exactly one of these classes, or this test fails:
//   CLOCK     a time-driven trigger handler; first statement clockTriggerOnlyV20_8_
//   EVENT     a form-submit / edit trigger handler; first statement eventTriggerOnlyV20_8_
//   SIMPLE    the onOpen simple trigger (builds the menu; TR13: also arms
//             scheduled-job liveness, one start row per build (rarely two;
//             the earliest counts), and refreshes
//             the HOME status line at most every 10 minutes, both computed
//             from the log alone; this stub book has no sheets, so those are
//             tested with sheets in tracker-clock-refusal.test.js)
//   WEB       the tracker web app entry (doGet) and the functions its page calls
//   EDITOR    first statement editorOnlyV20_8_('<own name>')
//   ROLE      first statement a role gate (gateV20_2_ / denyV20_2_)
//   HARMLESS  listed by name: pure, writes nothing, sends nothing, returns no personnel data
const fnBodies = {};
{ const re = /^function ([A-Za-z0-9_$]+)\s*\(/mg; let m; const pos = [];
  while ((m = re.exec(SRC))) pos.push([m[1], m.index]);
  pos.forEach((p, i) => { fnBodies[p[0]] = SRC.slice(p[1], i + 1 < pos.length ? pos[i + 1][1] : SRC.length); }); }
const PUBLIC = Object.keys(fnBodies).filter(n => !/_$/.test(n));
const firstStmt = n => fnBodies[n].replace(/^function [^{]*\{\s*/, '');
const startsWith = (n, guard) => new RegExp('^var deny8 = ' + guard + "\\('" + n + "'(, e)?\\); if \\(deny8\\) return deny8;").test(firstStmt(n));
const CLOCK = ['dailyChecks', 'weeklyRollup', 'traineeStatusCards', 'supervisorDigest', 'systemHeartbeat', 'monthlySnapshot'];
const EVENT = ['onHubFormSubmit', 'onSkillsGridSubmitV20', 'onHandoverSubmitV19', 'onSheetEdit'];
const SIMPLE = ['onOpen'];
// The tracker web app serves the static v19 form-link page (doGet only swaps
// each card's href for the form's live URL). Its HTML file is not in this
// repository (BLOCKED); doGet shows it needs no server call, so WEB_ACTIONS is
// empty. Anything added here must be a deliberate decision.
const WEB = ['doGet'];
const WEB_ACTIONS = [];
const HARMLESS = {
  ss: 'returns the bound Spreadsheet handle; google.script.run cannot serialise it and it reads nothing',
  scemsFixSelfTest: 'returns a fixed version string',
  fullSystemReviewV20_1: 'returns fixed instructions naming the two review runners',
  migrationRollbackNotesV20_1: 'returns fixed rollback instructions'
};
const cls = {};
PUBLIC.forEach(n => {
  const c = [];
  if (CLOCK.indexOf(n) >= 0 && startsWith(n, 'clockTriggerOnlyV20_8_')) c.push('CLOCK');
  if (EVENT.indexOf(n) >= 0 && startsWith(n, 'eventTriggerOnlyV20_8_')) c.push('EVENT');
  if (SIMPLE.indexOf(n) >= 0) c.push('SIMPLE');
  if (WEB.indexOf(n) >= 0 || WEB_ACTIONS.indexOf(n) >= 0) c.push('WEB');
  if (HARMLESS[n]) c.push('HARMLESS');
  if (startsWith(n, 'editorOnlyV20_8_')) c.push('EDITOR');
  if (/^(if \(!gateV20_2_\('[A-Z ]+'\)\) return;|var denyV20_2 = denyV20_2_\('[A-Z ]+'\);\s*if \(denyV20_2\) return denyV20_2;)/.test(firstStmt(n))) c.push('ROLE');
  cls[n] = c;
});
const unclassified = PUBLIC.filter(n => !cls[n].length);
ok(unclassified.length === 0, 'every one of the ' + PUBLIC.length + ' public functions is a verified trigger, editor-only, role-gated, ' +
   'web entry or listed harmless' + (unclassified.length ? ' — UNCLASSIFIED: ' + unclassified.join(', ') : ''));
const wrongShape = CLOCK.concat(EVENT).filter(n => !cls[n] || (cls[n].indexOf('CLOCK') < 0 && cls[n].indexOf('EVENT') < 0));
ok(wrongShape.length === 0, 'every trigger handler starts with its trigger check' + (wrongShape.length ? ' — not: ' + wrongShape.join(', ') : ''));
const count = k => PUBLIC.filter(n => cls[n].indexOf(k) >= 0).length;
console.log('        (' + ['CLOCK', 'EVENT', 'SIMPLE', 'WEB', 'EDITOR', 'ROLE', 'HARMLESS'].map(k => k + ' ' + count(k)).join(', ') + ')');

// The internal helpers the reviewer could drive from the web are private now.
const NOW_PRIVATE = ['sendMail', 'sendHtmlMail', 'mirror', 'decisionAlerts', 'evalAlerts', 'reflectAlerts', 'urgentAlerts',
  'queueAdd', 'getList', 'traineeList', 'ftoList', 'engineRows', 'remindOverdue'];
const stillPublic = NOW_PRIVATE.filter(n => fnBodies[n]);
ok(stillPublic.length === 0 && NOW_PRIVATE.every(n => fnBodies[n + '_']),
   'sendMail, mirror, decisionAlerts, queueAdd, getList, engineRows ... exist only as private name_ functions' +
   (stillPublic.length ? ' — still public: ' + stillPublic.join(', ') : ''));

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

// ---------------------------------------------------------------- //
section('Role-gated, harmless, simple-trigger and web-entry functions, called from the web');
// ---------------------------------------------------------------- //
// A write-type touch is anything beyond reading: properties, mail, forms,
// Drive, triggers, the HtmlService file. Reading the spreadsheet handle is
// not a write (the stub book is empty, so nothing past the handle is read).
const WRITES = t => t.filter(x => /setProperty|deleteProperty|mail|gmail|form|drive|newTrigger|deleteTrigger|openById/.test(x));
const callAs = (fn, args) => { let out; try { out = (global[fn] || eval(fn)).apply(null, args || []); } catch (e) { out = 'THREW ' + e.message; } return out; };
const roleLeaks = [];
PUBLIC.filter(n => cls[n].indexOf('ROLE') >= 0).forEach(fn => {
  ctx('', OWNER, false);
  callAs(fn, []);
  const refused = SYSLOG.some(e => e.k === 'ACCESS REFUSED');
  if (!refused || TOUCH.length) roleLeaks.push(fn + (TOUCH.length ? ' touched ' + TOUCH.join('/') : ' not refused'));
});
ok(roleLeaks.length === 0, 'all ' + count('ROLE') + ' role-gated functions refuse an unnamed visitor before touching anything' +
   (roleLeaks.length ? ' — leaked: ' + roleLeaks.join('; ') : ''));
const quietLeaks = [];
PUBLIC.filter(n => /HARMLESS|SIMPLE|WEB/.test(cls[n].join())).forEach(fn => {
  ctx('', OWNER, false);
  const out = callAs(fn, []);
  // review8 F5: this stub's page file cannot be read, and doGet now records
  // that, with the error text, as one 18 SYSTEM LOG row. That row and nothing
  // else is allowed; a readable page file logs nothing (checked below).
  const logs = fn === 'doGet'
    ? SYSLOG.filter((e, i) => !(i === 0 && e.l === 'ERROR' && e.k === 'PORTAL PAGE FILE COULD NOT BE LOADED'))
    : SYSLOG;
  if (WRITES(TOUCH).length || logs.length || /@/.test(typeof out === 'string' ? out : ''))
    quietLeaks.push(fn + ' ' + WRITES(TOUCH).join('/') + (logs.length ? ' logged' : ''));
});
ok(quietLeaks.length === 0, 'the harmless functions, onOpen and doGet write nothing, send nothing, log nothing and return no address' +
   ' (doGet: only its one PORTAL PAGE FILE COULD NOT BE LOADED row, as this stub page file cannot be read)' +
   (quietLeaks.length ? ' — ' + quietLeaks.join('; ') : ''));
{
  ctx('', OWNER, false);
  const realFromFile = HtmlService.createHtmlOutputFromFile;
  HtmlService.createHtmlOutputFromFile = () => { TOUCH.push('html');
    return { getContent: () => '<html><head><style>:root{--badge:none; --badge-size:0px;}</style></head><body>page</body></html>' }; };
  const out = callAs('doGet', []);
  HtmlService.createHtmlOutputFromFile = realFromFile;
  ok(SYSLOG.length === 0 && WRITES(TOUCH).length === 0 && !/^THREW/.test(String(out)),
     'doGet with a readable page file writes nothing, sends nothing and logs nothing' +
     (SYSLOG.length ? ' — logged ' + SYSLOG.map(e => e.k).join(', ') : ''));
}

// ---------------------------------------------------------------- //
section('Trigger handlers: the platform can fire them, a web visitor cannot');
// ---------------------------------------------------------------- //
let PROJECT_TRIGGERS = [];
ScriptApp.getProjectTriggers = () => { TOUCH.push('triggers'); return PROJECT_TRIGGERS; };
// TR13 (round 3, declared): every call to a clock job now first arms
// scheduled-job liveness for the build (armLivenessStartV20_8_: reads
// 18 SYSTEM LOG, writes its one start row per build), and a refusal that
// writes its 18 row refreshes the HOME status line. Those two are recorded
// here, checked to be the only additions, and exercised with sheets in
// tracker-clock-refusal.test.js. Everything else must stay untouched.
const realArm13 = armLivenessStartV20_8_, realHome13 = homeStatusLineV20_8_;
let ARMED = [], HOMED = 0;
armLivenessStartV20_8_ = src => { ARMED.push(src); return false; };
homeStatusLineV20_8_ = () => { HOMED++; return ''; };
// Round 6 TR38 (declared, setup only): before that HOME refresh the refusal path also asks
// triggersRunAnotherBuildV20_8_ (it reads 18 SYSTEM LOG); recorded the same way and checked below.
const realGuard38 = triggersRunAnotherBuildV20_8_;
let GUARDED38 = 0;
triggersRunAnotherBuildV20_8_ = () => { GUARDED38++; return false; };
const armLeaks = [];
const trig = (uid, handler) => ({ getUniqueId: () => uid, getHandlerFunction: () => handler });
const forged = { triggerUid: '7001', authMode: 'FULL', range: { getSheet: 'x' }, response: { getId: 'x' }, values: ['x'] };
const trigLeaks = [];
CLOCK.concat(EVENT).forEach(fn => {
  [undefined, {}, forged].forEach((evt, k) => {
    ctx('', OWNER, false); PROJECT_TRIGGERS = [trig('7002', fn)]; ARMED = []; HOMED = 0;
    const out = callAs(fn, [evt]);
    const bad = TOUCH.filter(t => t !== 'triggers');
    const isClock = CLOCK.indexOf(fn) >= 0, logged = SYSLOG.some(e => e.k === 'CLOCK JOB CALL REFUSED');
    if (isClock ? !(ARMED.length === 1 && ARMED[0] === 'a call to ' + fn && HOMED === (logged ? 1 : 0)) : (ARMED.length || HOMED))
      armLeaks.push(fn + ' (event ' + k + ') armed ' + ARMED.length + ', HOME ' + HOMED);
    if (!/REFUSED/.test(String(out)) || bad.length) trigLeaks.push(fn + ' (event ' + k + ')' + (bad.length ? ' touched ' + bad.join('/') : ' returned ' + String(out).slice(0, 40)));
  });
});
ok(trigLeaks.length === 0, 'called with no event, an empty event or a forged one (made-up triggerUid, plain-data "range"), each of the ' +
   CLOCK.concat(EVENT).length + ' handlers refuses and touches nothing' + (trigLeaks.length ? ' — leaked: ' + trigLeaks.join('; ') : ''));
ok(armLeaks.length === 0, 'TR13: besides that, each clock job arms liveness once ("a call to <job>") and refreshes HOME once ' +
   'when it writes its refusal row; the form and edit handlers do neither' + (armLeaks.length ? ' — ' + armLeaks.join('; ') : ''));
const clockRuns = [];
CLOCK.forEach(fn => {
  ctx('', OWNER, false); PROJECT_TRIGGERS = [trig('7001', fn)];
  const out = callAs(fn, [{ triggerUid: '7001', authMode: 'FULL' }]);
  const ran = !/REFUSED/.test(String(out)) && TOUCH.indexOf('spreadsheet') >= 0 && !SYSLOG.some(e => e.k === 'EDITOR-ONLY ACTION REFUSED');
  ctx('', OWNER, false); PROJECT_TRIGGERS = [trig('7001', CLOCK[(CLOCK.indexOf(fn) + 1) % CLOCK.length])];
  const borrowed = callAs(fn, [{ triggerUid: '7001', authMode: 'FULL' }]);
  if (!ran || !/REFUSED/.test(String(borrowed))) clockRuns.push(fn + (ran ? ' accepted another job\'s trigger id' : ' did not run'));
});
ok(clockRuns.length === 0, 'fired by its own time-driven trigger (verified triggerUid, no user, no UI) each clock job runs; ' +
   'a trigger id that belongs to a different job is refused' + (clockRuns.length ? ' — ' + clockRuns.join('; ') : ''));
{
  const guardLeaks38 = [];
  CLOCK.forEach(fn => {
    [undefined, {}, forged].forEach((evt, k) => {
      ctx('', OWNER, false); PROJECT_TRIGGERS = [trig('7002', fn)]; ARMED = []; HOMED = 0; GUARDED38 = 0;
      callAs(fn, [evt]);
      const logged = SYSLOG.some(e => e.k === 'CLOCK JOB CALL REFUSED');
      if (GUARDED38 !== (logged ? 1 : 0) || HOMED !== GUARDED38) guardLeaks38.push(fn + ' (event ' + k + ') asked ' + GUARDED38 + ', HOME ' + HOMED);
    });
  });
  ok(guardLeaks38.length === 0, 'TR38: a refused clock call asks whether the triggers run another build only when it wrote its refusal row, ' +
     'right before the HOME refresh' + (guardLeaks38.length ? ' — ' + guardLeaks38.join('; ') : ''));
}
armLivenessStartV20_8_ = realArm13; homeStatusLineV20_8_ = realHome13;
triggersRunAnotherBuildV20_8_ = realGuard38;
ctx(OWNER, OWNER, false); PROJECT_TRIGGERS = [];
ok(!/REFUSED/.test(String(callAs('dailyChecks', [])).slice(0, 7)) && !SYSLOG.some(e => e.k === 'EDITOR-ONLY ACTION REFUSED'),
   'and the owner can still run a clock job by hand from the script editor');
const evRuns = [];
const fakeRange = { getSheet: () => ({ getName: () => 'Form Responses 1', getSheetId: () => 1 }), getRow: () => 2, getColumn: () => 1 };
const fakeResp = { getItemResponses: () => [], getId: () => 'R-1', getRespondentEmail: () => '', getTimestamp: () => new Date() };
[['onHubFormSubmit', { range: fakeRange, values: ['x'] }], ['onSheetEdit', { range: fakeRange, value: 'x' }],
 ['onSkillsGridSubmitV20', { response: fakeResp, source: {} }], ['onHandoverSubmitV19', { response: fakeResp, source: {} }]].forEach(([fn, evt]) => {
  ctx('', OWNER, false);
  const out = callAs(fn, [evt]);
  if (/^REFUSED/.test(String(out)) || SYSLOG.some(e => e.k === 'EDITOR-ONLY ACTION REFUSED')) evRuns.push(fn);
});
ok(evRuns.length === 0, 'an event carrying a platform object (a Range, a FormResponse) still reaches each form/edit handler' +
   (evRuns.length ? ' — refused: ' + evRuns.join(', ') : ''));
ScriptApp.getProjectTriggers = () => { TOUCH.push('triggers'); return []; };

// ---------------------------------------------------------------- //
section('Nothing a clock or form trigger runs is behind a guard it cannot pass');
// ---------------------------------------------------------------- //
// The clock and form handlers do not set the trigger context, so a guarded or
// role-gated function reached from them would refuse in production whenever
// the platform names no user. String-stripped call graph from those roots.
const stripped = SRC.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/mg, '$1')
  .replace(/'(?:\\.|[^'\\\n])*'/g, "''").replace(/"(?:\\.|[^"\\\n])*"/g, '""');
const sBodies = {};
{ const re = /^function ([A-Za-z0-9_$]+)\s*\(/mg; let m; const pos = [];
  while ((m = re.exec(stripped))) pos.push([m[1], m.index]);
  pos.forEach((p, i) => { sBodies[p[0]] = stripped.slice(p[1], i + 1 < pos.length ? pos[i + 1][1] : stripped.length).replace(/^function [^(]*/, ''); }); }
const ALL = Object.keys(sBodies);
const callees = n => ALL.filter(k => k !== n && new RegExp('\\b' + k.replace(/\$/g, '\\$') + '\\b').test(sBodies[n]));
const roots = CLOCK.concat(['onHubFormSubmit', 'onSkillsGridSubmitV20', 'onHandoverSubmitV19']);
const reach = new Set(); const stack = roots.slice();
while (stack.length) { const n = stack.pop(); if (reach.has(n)) continue; reach.add(n); callees(n).forEach(c => stack.push(c)); }
const GATED = /editorOnlyV20_8_\(|gateV20_2_\(|denyV20_2_\(|requireActorV20_2_\(/;
const gatedReached = [...reach].filter(n => roots.indexOf(n) < 0 && n !== 'clockTriggerOnlyV20_8_' && n !== 'eventTriggerOnlyV20_8_' &&
  n !== 'editorOnlyV20_8_' && GATED.test(sBodies[n]));
ok(gatedReached.length === 0, 'no editor-only or role-gated function is reachable from a clock or form trigger (' + reach.size + ' functions reached)' +
   (gatedReached.length ? ' — reached: ' + gatedReached.join(', ') : ''));
const pubReached = [...reach].filter(n => !/_$/.test(n) && roots.indexOf(n) < 0 && n !== 'ss');
ok(pubReached.length === 0, 'and everything they reach is private (only ss() is public)' + (pubReached.length ? ' — public: ' + pubReached.join(', ') : ''));

// ---------------------------------------------------------------- //
section('Every function named by a string still exists, public, and works for an authorised user');
// ---------------------------------------------------------------- //
const menuNames = []; (fnBodies.onOpen.match(/addItem\('[^']*', '([A-Za-z0-9_]+)'\)/g) || []).forEach(x => menuNames.push(x.match(/'([A-Za-z0-9_]+)'\)$/)[1]));
const trigNames = []; (SRC.match(/newTrigger\('([A-Za-z0-9_]+)'\)/g) || []).forEach(x => trigNames.push(x.match(/'([A-Za-z0-9_]+)'/)[1]));
formBoundTriggerPlanV20_2_().forEach(p => trigNames.push(p.handler));
MANAGED_TRIGGER_HANDLERS.forEach(h => trigNames.push(h));
ok(menuNames.length >= 40 && menuNames.every(n => fnBodies[n] && PUBLIC.indexOf(n) >= 0),
   'all ' + menuNames.length + ' SCEMS menu items name a public function that exists');
const tset = [...new Set(trigNames)];
ok(tset.length === 10 && tset.every(n => cls[n] && /CLOCK|EVENT/.test(cls[n].join())),
   'every installable-trigger handler named in code (' + tset.join(', ') + ') exists under its production name and is a verified trigger entry');
const blockedMenu = [];
menuNames.forEach(fn => {
  ctx('', OWNER, true);      // a click inside the spreadsheet: UI present, consumer account (no active user)
  const out = callAs(fn, []);
  if (/^REFUSED/.test(String(out)) || SYSLOG.some(e => e.k === 'EDITOR-ONLY ACTION REFUSED' || e.k === 'ACCESS REFUSED')) blockedMenu.push(fn);
});
ok(blockedMenu.length === 0, 'each menu item gets past every v20.8 guard for an authorised user clicking it in the spreadsheet' +
   (blockedMenu.length ? ' — blocked: ' + blockedMenu.join(', ') : ''));

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
