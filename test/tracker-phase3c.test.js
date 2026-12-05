// SCEMS v20.8.1 — tracker defects found by the Phase 3c verification.
// Production-shaped headers; synthetic people (invented names, *.invalid
// addresses); mail captured through the TEST-mode helpers, never sent.
//
//   T1  a skills submission that cannot get the script lock leaves a trace,
//       and skills responses with no ledger row are named (read-only)
//   T3  the TRAINEES Release tick releases the ticked trainee only
//   T4  one reason standard on 21 SKILL SIGN-OFF LOG (the portal's rule)
//   T5  an object triggerUid is refused and logged, never thrown
//   T6  the handover handler writes 91 and 93 under the script lock
//   T7  one row to a tab the portal also appends to cannot overwrite its row
//   T8  an unreadable 01 TRAINEE MASTER is an error, never 0 trainees
//   T9  Recent activity says why ' ACCEPTED' is not counted
//   (T2 is in test/console-and-file.test.js.)
//   Fix round 9b (the integration check of 4e4823a):
//   XV-1  the stranded migration's own [migrated v20.1] tag is never counted
//         as the decider's words, and a refused row is left untagged
//   LD-1  the skills NOT IN LEDGER check says what it could not check
//   Fix round 9b-2 (review of round 9b): RV9B-1 to RV9B-6
//
//   node test/tracker-phase3c.test.js
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); return true; };

const nonblank = t => (S.SHEETS[t] ? S.SHEETS[t].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null)) : []);
const intended = m => (String(m.to) + ' ' + (String(m.body).match(/^Would have gone to: (.*)$/m) || ['', ''])[1]).toLowerCase();

// ---------------------------------------------------------------- //
section('T1  a skills submission that cannot get the script lock');
// ---------------------------------------------------------------- //
const skItem = (t, type, v, rows) => ({ getItem: () => ({ getTitle: () => t, getType: () => type,
  asGridItem: () => ({ getRows: () => rows }) }), getResponse: () => v });
function skillsResponse(id, day) {
  return { getId: () => id, getRespondentEmail: () => '', getTimestamp: () => new Date(Date.now() - 3600e3),
    getItemResponses: () => [skItem('FTO name', 'TEXT', 'Syn Fto Quill'), skItem('Trainee', 'TEXT', 'Syn Trainee Larch'),
      skItem('Shift date', 'DATE', day), skItem('Airway', 'GRID', ['Performed with coaching'], ['Synthetic skill']),
      skItem('Attestation', 'CHECKBOX', ['yes'])] };
}
function skillsWorld() {
  F.reset();
  prodTab(TAB.LEDGER, []);
  tab(TAB.SKILL_EVIDENCE, SKILL_EVIDENCE_HEADERS_V19.concat(SKILL_EVIDENCE_V20_1_EXTRA), []);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Larch', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active',
    'Training officer': 'Syn Fto Quill' }]);
  prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto Quill', 'TRAINS EMT': 'Y', 'TRAINS AEMT': 'Y', 'TRAINS PARAMEDIC': 'Y', 'ACTIVE': 'Y' }]);
  const r1 = skillsResponse('R-SYN-T1-A', '2026-08-18');
  const form = { getId: () => 'SKF-T1', getTitle: () => FORM_TITLES.SKILLS_EMT, getResponses: () => [r1],
    getResponse: id => (id === 'R-SYN-T1-A' ? r1 : null) };
  S.FORMS['SKF-T1'] = form; S.PROPS.FORM_IDS = JSON.stringify(['SKF-T1']);
  return { form, r1 };
}
const LC = h => F.PROD_HEADERS[TAB.LEDGER].indexOf(h);

let w = skillsWorld();
S.LOCK_FREE = false;
let threw = '';
try { onSkillsGridSubmitV20({ response: w.r1, source: w.form }); } catch (e) { threw = e.message; }
S.LOCK_FREE = true;
ok(/Could not obtain the script lock for "onSkillsGridSubmitV20"/.test(threw),
   'the handler still reports the failure (the execution is marked failed)');
ok(nonblank(TAB.SKILL_EVIDENCE).length === 0, 'nothing was written to 19 SKILL EVIDENCE LOG');
let lr = nonblank(TAB.LEDGER);
ok(lr.length === 1 && lr[0][LC('STATE')] === 'FAILED', 'a FAILED row on 91 INGESTION LEDGER records the submission');
ok(lr.length === 1 && lr[0][LC('RESPONSE ID')] === 'R-SYN-T1-A' && lr[0][LC('FORM ID')] === 'SKF-T1' &&
   lr[0][LC('LEDGER KEY')] === 'FORM-SKF-T1-R-SYN-T1-A' && lr[0][LC('KIND')] === 'skills',
   'with its form, response ID, ledger key and kind');
ok(lr.length === 1 && /LOCK BUSY/.test(lr[0][LC('DETAIL')]) && /replayResponseV20_1\("SKF-T1","R-SYN-T1-A"\)/.test(lr[0][LC('DETAIL')]),
   'its DETAIL says LOCK BUSY and names the replay call');
ok(S.SYSLOG.some(l => l.lvl === 'ERROR' && l.kind === 'FORM NOT PROCESSED : LOCK BUSY' && /R-SYN-T1-A/.test(l.detail)),
   "18 SYSTEM LOG gets the ERROR 'FORM NOT PROCESSED : LOCK BUSY' naming the response");
const am = S.SENT.filter(m => /ACTION REQUIRED : Form Submission Not Processed/.test(m.subject));
ok(am.length === 1 && intended(am[0]).indexOf(String(CONFIG.TCO_EMAIL).toLowerCase()) >= 0 &&
   /replayResponseV20_1\("SKF-T1","R-SYN-T1-A"\)/.test(am[0].body),
   'the ACTION REQUIRED mail goes to the Division Chief of Training (through sendMail_) with the replay call');
ok(S.SENT.every(m => /^\[TEST MODE\] /.test(m.subject)), 'in TEST mode it is routed to the test inbox like every other mail');

let xr = String(ingestionExceptionReportV20_1());
ok(/FAILED : 1/.test(xr) && /response R-SYN-T1-A/.test(xr), 'the exception report lists the FAILED row by its response ID');
let hc = String(healthCheckV20_2());
ok(/never reached a terminal state \(FAILED 1\)/.test(hc), 'the health check counts it, with its state');

// A repeat delivery once processed is a duplicate, not a second loss.
S.SYSLOG = []; S.SENT = [];
let replayed = String(replayResponseV20_1('SKF-T1', 'R-SYN-T1-A'));
ok(/Replayed through the skills handler/.test(replayed) && nonblank(TAB.SKILL_EVIDENCE).length === 1,
   'the replay named in the mail writes the evidence once');
lr = nonblank(TAB.LEDGER);
ok(lr.length === 1 && lr[0][LC('STATE')] === 'PROCESSED', 'reusing the FAILED ledger row (one row per response)');
S.LOCK_FREE = false; S.SYSLOG = []; S.SENT = [];
try { onSkillsGridSubmitV20({ response: w.r1, source: w.form }); } catch (e) { /* busy again */ }
S.LOCK_FREE = true;
ok(nonblank(TAB.LEDGER).length === 1 && S.SENT.length === 0 &&
   S.SYSLOG.some(l => l.kind === 'DUPLICATE FORM EVENT : LOCK BUSY'),
   'a busy-lock redelivery of a processed response adds no row and no mail, only a WARN');
// Fix-up (review nit): a busy lock on a response whose ID cannot be read keys
// no ledger row and names no replay call that cannot work.
w = skillsWorld();
S.LOCK_FREE = false;
try { onSkillsGridSubmitV20({ response: { getId: () => { throw new Error('synthetic: no id'); }, getItemResponses: () => [] }, source: w.form }); }
catch (e) { /* busy */ }
S.LOCK_FREE = true;
const amNoId = S.SENT.filter(m => /ACTION REQUIRED : Form Submission Not Processed/.test(m.subject));
ok(nonblank(TAB.LEDGER).length === 0 && amNoId.length === 1 && !/replayResponseV20_1\("SKF-T1",""\)/.test(amNoId[0].body) &&
   /\(none: no response ID\)/.test(amNoId[0].body) && /its ID could not be read/.test(amNoId[0].body) &&
   S.SYSLOG.some(l => l.kind === 'FORM NOT PROCESSED : LOCK BUSY'),
   "no response ID: no 'FORM-SKF-T1-' ledger row and no empty replay call; the ERROR and the mail still record the loss");

// ---------------------------------------------------------------- //
section('T1  a skills response with no ledger row is named, read-only');
// ---------------------------------------------------------------- //
// Before v20.8.1 a busy lock left no row at all; the same if the FAILED append above is lost.
w = skillsWorld();
const evBefore = nonblank(TAB.SKILL_EVIDENCE).length;
xr = String(ingestionExceptionReportV20_1());
ok(/NOT IN LEDGER/.test(xr) && /R-SYN-T1-A/.test(xr) && /replayResponseV20_1\("SKF-T1","R-SYN-T1-A"\)/.test(xr),
   'ingestionExceptionReportV20_1 names the response and the replay call');
ok(!/^None\. Every received response/m.test(xr), 'and no longer says every response reached a terminal state');
hc = String(healthCheckV20_2());
ok(/skills form response\(s\) have no row on 91 INGESTION LEDGER/.test(hc) && /R-SYN-T1-A/.test(hc),
   "the health check ('What needs attention?') names it");
const rec = String(reconcileIngestionV20_1());
ok(/1 NOT IN LEDGER/.test(rec) && /missing downstream: R-SYN-T1-A/.test(rec),
   'reconcileIngestionV20_1 still lists it exactly as before (the same logic)');
const lost = typeof skillsResponsesNotInLedgerV20_8_ === 'function' ? skillsResponsesNotInLedgerV20_8_() : { total: 0, items: [] };
ok(lost.total === 1 && lost.items[0] && lost.items[0].rid === 'R-SYN-T1-A' && lost.items[0].formId === 'SKF-T1', 'one response, by ID');
ok(nonblank(TAB.SKILL_EVIDENCE).length === evBefore && nonblank(TAB.LEDGER).length === 0,
   'reporting writes nothing: no evidence, no ledger row');

// The daily job: one WARN with the count, nothing re-ingested.
S.SYSLOG = []; S.SENT = [];
const ctl = tab(TAB.CONTROL, null, [], 1); ctl.g[4] = ['', 14];
prodTab(TAB.EVAL, []); tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []); prodTab(TAB.URGENT, []);
prodTab(TAB.DECISIONS, []); tab('13 AUDIT - EXCEPTION LOG', ['TRAINEE'], []);
const ownerUid = 'TRIG-T1-DAILY';
global.ScriptApp.getProjectTriggers = () => [{ getUniqueId: () => ownerUid, getHandlerFunction: () => 'dailyChecks',
  getTriggerSourceId: () => '', getEventType: () => 'CLOCK' }];
try { dailyChecks({ triggerUid: ownerUid }); } catch (e) { /* the stub book lacks tabs the later steps read */ }
global.ScriptApp.getProjectTriggers = () => [];
const warn = S.SYSLOG.filter(l => l.kind === 'SKILLS RESPONSES NOT PROCESSED');
ok(warn.length === 1 && warn[0].lvl === 'WARN' && /^1 skills form response\(s\)/.test(warn[0].detail),
   'dailyChecks logs one WARN with the count');
ok(nonblank(TAB.SKILL_EVIDENCE).length === evBefore && nonblank(TAB.LEDGER).length === 0,
   'and never re-ingests on its own');

// ---------------------------------------------------------------- //
section('T3  the TRAINEES Release tick releases the ticked trainee only');
// ---------------------------------------------------------------- //
const realGetUi = SpreadsheetApp.getUi;
/** A spreadsheet UI: Yes/No answered `yes`, any prompt answered `typed`; records what was shown. */
function consoleUi(yes, typed) {
  const log = { alerts: [], prompts: [] };
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 'BS_YES_NO', OK_CANCEL: 'BS_OK_CANCEL', OK: 'BS_OK' }, Button: { YES: 'YES', NO: 'NO', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { const a = Array.prototype.slice.call(arguments);
      log.alerts.push(a.filter(x => typeof x === 'string' && !/^BS_/.test(x)).join(' :: '));
      return a.indexOf('BS_YES_NO') >= 0 ? (yes ? 'YES' : 'NO') : 'OK'; },
    prompt: function (t) { log.prompts.push(String(t)); return { getSelectedButton: () => 'OK', getResponseText: () => typed || '' }; }
  });
  return log;
}
function consoleWorld() {
  F.reset(); S.UI = true;
  S.ACTIVE = S.EFFECTIVE = String(CONFIG.TCO_EMAIL);       // the Division Chief of Training (by reference)
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' },
                       { 'Trainee': 'Syn Trainee Bravo', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  prodTab(TAB.ARCHIVE, []); prodTab(TAB.SKILL_VALIDATION, []); prodTab(TAB.LOG, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
  const rows = [['Syn Trainee Alpha'], ['Syn Trainee Bravo']].map(r => {
    const x = new Array(CONSOLE_HEADERS_V20_3.length).fill(''); x[0] = r[0];
    x[CONSOLE_COL_V20_3.OPEN - 1] = false; x[CONSOLE_COL_V20_3.RELEASE - 1] = false; return x; });
  const g = []; for (let i = 1; i < CONSOLE_FIRST_ROW_V20_3 - 1; i++) g.push([]);
  g.push(CONSOLE_HEADERS_V20_3.slice()); rows.forEach(r => g.push(r));
  S.SHEETS[TAB_CONSOLE_V20_3] = new F.FakeSheet(TAB_CONSOLE_V20_3, g);
  return S.SHEETS[TAB_CONSOLE_V20_3];
}
function tickRelease(sh, row) {
  sh.getRange(row, CONSOLE_COL_V20_3.RELEASE).setValue(true);
  return consoleEditV20_3_({ range: sh.getRange(row, CONSOLE_COL_V20_3.RELEASE) }, sh);
}
const masterNames = () => nonblank(TAB.MASTER).map(r => r[0]);
const archived = () => nonblank(TAB.ARCHIVE).map(r => r[1]);
const released = () => S.SYSLOG.filter(l => l.kind === 'TRAINEE RELEASED VIA CONSOLE');
const notDone = () => S.SYSLOG.filter(l => l.kind === 'CONSOLE RELEASE NOT DONE');
const boxOf = (sh, row) => sh.g[row - 1][CONSOLE_COL_V20_3.RELEASE - 1];
const ROW_A = CONSOLE_FIRST_ROW_V20_3;   // Syn Trainee Alpha

// Yes: the ticked trainee is closed, with no second name prompt.
let csh = consoleWorld();
let cui = consoleUi(true, 'Syn Trainee Bravo');           // a typed answer would name Bravo: it must never be asked
let owned = tickRelease(csh, ROW_A);
SpreadsheetApp.getUi = realGetUi;
ok(owned === true && boxOf(csh, ROW_A) === false, 'the console owns the tick and unticks the box');
ok(cui.prompts.length === 0, 'no name is asked for again: the tick acts on the ticked row');
ok(/^Release Syn Trainee Alpha\?/.test(cui.alerts[0] || '') && /Release Syn Trainee Alpha\?$/.test(cui.alerts[0] || ''),
   'the Yes/No confirmation names the ticked trainee');
ok(JSON.stringify(archived()) === '["Syn Trainee Alpha"]' && JSON.stringify(masterNames()) === '["Syn Trainee Bravo"]',
   'the ticked trainee (Alpha) is archived and cleared; Bravo is untouched');
ok(released().length === 1 && /^Syn Trainee Alpha \| Closed Syn Trainee Alpha\./.test(released()[0].detail) && notDone().length === 0,
   "'TRAINEE RELEASED VIA CONSOLE' is logged once, after the close, with the name actually closed");
ok(cui.alerts.some(a => /^Released — Syn Trainee Alpha :: Closed Syn Trainee Alpha\./.test(a)), 'and the result is shown');

// No: nothing closed, nothing logged as released, and the person is told.
csh = consoleWorld();
cui = consoleUi(false, 'Syn Trainee Bravo');
tickRelease(csh, ROW_A);
SpreadsheetApp.getUi = realGetUi;
ok(archived().length === 0 && masterNames().length === 2 && boxOf(csh, ROW_A) === false,
   'No: nothing is archived or cleared, and the box is unticked');
ok(released().length === 0 && notDone().length === 1 && /^Syn Trainee Alpha \| /.test(notDone()[0].detail),
   "No: no RELEASED event; one WARN 'CONSOLE RELEASE NOT DONE' names the ticked trainee");
ok(cui.prompts.length === 0 && cui.alerts.some(a => /^Not released — Syn Trainee Alpha/.test(a)), 'No: the person is told nothing was closed');

// No spreadsheet UI (the installable edit trigger without one): no confirmation, no release.
csh = consoleWorld();
S.UI = false;
tickRelease(csh, ROW_A);
S.UI = true;
ok(archived().length === 0 && masterNames().length === 2 && released().length === 0 && notDone().length === 1 &&
   /no confirmation could be shown/.test(notDone()[0].detail) && boxOf(csh, ROW_A) === false,
   'no UI: nothing closed, no RELEASED event, the reason logged, the box unticked');

// The close itself refuses (the console row names someone no longer on the master).
csh = consoleWorld();
csh.g[ROW_A - 1][0] = 'Syn Trainee Charlie';
cui = consoleUi(true, '');
tickRelease(csh, ROW_A);
SpreadsheetApp.getUi = realGetUi;
ok(archived().length === 0 && masterNames().length === 2 && released().length === 0 && notDone().length === 1 &&
   cui.alerts.some(a => /^Not released — Syn Trainee Charlie/.test(a) && /Could not resolve "Syn Trainee Charlie"/.test(a)),
   'a close that refuses: no RELEASED event, and the refusal is shown');

// The close fails (the script lock is busy).
csh = consoleWorld();
cui = consoleUi(true, '');
S.LOCK_FREE = false;
tickRelease(csh, ROW_A);
S.LOCK_FREE = true;
SpreadsheetApp.getUi = realGetUi;
ok(archived().length === 0 && masterNames().length === 2 && released().length === 0 && notDone().length === 1 &&
   /Could not obtain the script lock/.test(notDone()[0].detail),
   'a close that fails: no RELEASED event; the failure is logged and shown');

// Fix-up (review of T3): the close fails AFTER the archive row was added. The
// tick says what was done, never "Nothing was closed", and logs no RELEASED.
const incomplete = () => S.SYSLOG.filter(l => l.kind === 'CONSOLE RELEASE INCOMPLETE');
const closeIncomplete = () => S.SYSLOG.filter(l => l.kind === 'TRAINEE CLOSE INCOMPLETE');
/** Makes `setValue(v)` (or `clearContent()` when v is null) throw on sheet `name`, as a protected cell does. */
function protectCells(name, v) {
  const sh = S.SHEETS[name], real = sh.getRange.bind(sh);
  sh.getRange = function () { const r = real.apply(null, arguments);
    if (v === null) r.clearContent = () => { throw new Error('You are trying to edit a protected cell or object.'); };
    else { const sv = r.setValue; r.setValue = x => { if (x === v) throw new Error('You are trying to edit a protected cell or object.'); return sv(x); }; }
    return r; };
}
// (a) archived and cleared, then cancelling an open request on 20 fails
csh = consoleWorld();
prodTab(TAB.SKILL_VALIDATION, [{ 'TRAINEE': 'Syn Trainee Alpha', 'SKILL': 'Synthetic skill', 'SKILL ID': 'SYN-T3', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'QR-SYN-T3' }]);
protectCells(TAB.SKILL_VALIDATION, 'CANCELLED : TRAINEE CLOSED');
cui = consoleUi(true, '');
tickRelease(csh, ROW_A);
SpreadsheetApp.getUi = realGetUi;
ok(JSON.stringify(archived()) === '["Syn Trainee Alpha"]' && JSON.stringify(masterNames()) === '["Syn Trainee Bravo"]',
   'partial close (setup): Alpha was archived and cleared before the 20 write failed');
ok(released().length === 0 && notDone().length === 0 && incomplete().length === 1 && incomplete()[0].lvl === 'ERROR' &&
   /^Syn Trainee Alpha \| /.test(incomplete()[0].detail) &&
   /was archived to 17 TRAINEE ARCHIVE and cleared from 01 TRAINEE MASTER/.test(incomplete()[0].detail) &&
   /protected cell/.test(incomplete()[0].detail),
   "partial close: no RELEASED event; one ERROR 'CONSOLE RELEASE INCOMPLETE' says Alpha was archived and cleared, and what failed");
ok(closeIncomplete().length === 1 && closeIncomplete()[0].lvl === 'ERROR' &&
   !S.SYSLOG.some(l => l.kind === 'TRAINEE CLOSED') && !S.SYSLOG.some(l => /Nothing was closed/.test(l.detail)),
   "partial close: the close logs ERROR 'TRAINEE CLOSE INCOMPLETE', no 'TRAINEE CLOSED', and nothing on 18 says nothing was closed");
ok(cui.alerts.some(a => /^Release incomplete — Syn Trainee Alpha :: /.test(a) && /archived to 17 TRAINEE ARCHIVE and cleared/.test(a) &&
   /buildTraineeFileV20_3\("Syn Trainee Alpha"\)/.test(a)) && !cui.alerts.some(a => /Nothing was closed/.test(a)) &&
   boxOf(csh, ROW_A) === false,
   'partial close: the person is told what was done and how to build the file later; the box is unticked');
// (b) archived, then clearing the 01 row fails: still on the master
csh = consoleWorld();
protectCells(TAB.MASTER, null);
cui = consoleUi(true, '');
tickRelease(csh, ROW_A);
SpreadsheetApp.getUi = realGetUi;
ok(JSON.stringify(archived()) === '["Syn Trainee Alpha"]' && masterNames().length === 2 && released().length === 0 &&
   incomplete().length === 1 && /They are still on 01 TRAINEE MASTER/.test(incomplete()[0].detail) &&
   !cui.alerts.some(a => /Nothing was closed/.test(a)),
   'archived but not cleared: no RELEASED event, and the log and the dialog say the trainee is still on 01 TRAINEE MASTER');
// (c) the menu path: the same truthful message, not a thrown error
csh = consoleWorld();
prodTab(TAB.SKILL_VALIDATION, [{ 'TRAINEE': 'Syn Trainee Bravo', 'SKILL': 'Synthetic skill', 'SKILL ID': 'SYN-T3', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'QR-SYN-T3B' }]);
protectCells(TAB.SKILL_VALIDATION, 'CANCELLED : TRAINEE CLOSED');
cui = consoleUi(true, 'Syn Trainee Bravo');
let menuThrew = '', menuRet;
try { menuRet = closeTraineeV20_1(); } catch (e) { menuThrew = e.message; }
SpreadsheetApp.getUi = realGetUi;
ok(!menuThrew && menuRet === undefined && cui.alerts.some(a => /^Not closed in full: Syn Trainee Bravo was archived/.test(a)) &&
   closeIncomplete().length === 1,
   'the menu path shows the same account of a partial close' + (menuThrew ? ' -- threw ' + menuThrew : ''));

// The menu path keeps its own name prompt.
csh = consoleWorld();
cui = consoleUi(true, 'Syn Trainee Bravo');
const menuOut = String(closeTraineeV20_1());
SpreadsheetApp.getUi = realGetUi;
ok(cui.prompts.length === 1 && /^Closed Syn Trainee Bravo\./.test(menuOut) &&
   JSON.stringify(archived()) === '["Syn Trainee Bravo"]' && released().length === 0,
   'the menu (Close / release a trainee) still asks for the name and closes the one typed');

// ---------------------------------------------------------------- //
section('T4  one reason standard on 21 SKILL SIGN-OFF LOG: the portal\'s rule, ported');
// ---------------------------------------------------------------- //
// The portal's own functions, loaded from portal/91_Record.gs in a separate
// context (its file holds only declarations at the top level).
const vm = require('vm');
const PORTAL_CTX = {};
vm.createContext(PORTAL_CTX);
vm.runInContext(require('fs').readFileSync(require('path').join(F.ROOT, 'portal', '91_Record.gs'), 'utf8'), PORTAL_CTX);
const portalProblem = why => PORTAL_CTX.signoffReasonProblemV1_(why, 'TYPE WHY');
const portalKind = m => !m ? 'ok' : /only the \[THRESHOLD OVERRIDE\] marker/.test(m) ? 'marker'
  : m === 'TYPE WHY' ? 'blank' : /only spaces or invisible/.test(m) ? 'invisible'
  : /only punctuation, symbols/.test(m) ? 'punctuation' : /At least 8 letters or digits/.test(m) ? 'short' : 'other: ' + m;
const trackerProblem = why => (typeof signoffReasonProblemV20_8_ === 'function' ? signoffReasonProblemV20_8_(why) : 'MISSING');
const trackerKind = m => !m ? 'ok' : /only the \[THRESHOLD OVERRIDE\] marker/.test(m) ? 'marker'
  : /^RATIONALE is empty/.test(m) ? 'blank' : /only spaces or invisible/.test(m) ? 'invisible'
  : /only punctuation, symbols/.test(m) ? 'punctuation' : /at least 8 letters or digits/.test(m) ? 'short' : 'other: ' + m;
const ZW = '​';
const REASON_VECTORS = [
  '', '   ', '\t', ZW.repeat(8), '­­', 'Â⁠﻿',
  '[THRESHOLD OVERRIDE]', ' [THRESHOLD OVERRIDE] ', '[threshold override]', '[ Threshold  Override ]',
  '［THRESHOLD OVERRIDE］', '[THRESHOLD' + ZW + 'OVERRIDE]', '[THRESHOLD OVERRIDE][THRESHOLD OVERRIDE]',
  '[THRESHOLD OVERRIDE] x', '[THRESHOLD OVERRIDE] seen it', '[THRESHOLD OVERRIDE] Observed on two calls',
  'THRESHOLD OVERRIDE', 'x', 'ok', 'seen it!', '!!!!!!!!', '........', '1234567', '12345678', 'abc' + ZW + 'defg', 'abcdefgh',
  'éééééééé', '①②③④⑤⑥⑦⑧',
  'ⅠⅡⅢⅣⅤⅥⅦⅧ', '日本語の理由です',
  'ＡＢＣＤＥＦＧＨ', 'Observed directly on two calls.', '  Observed twice ',
  '𝐀𝐁𝐂𝐃 abcd', 'ab cd ef g', 'ab cd ef gh'];
let parity = 0;
const parityMiss = [];
REASON_VECTORS.forEach(v => {
  const pk = portalKind(portalProblem(v)), tk = trackerKind(trackerProblem(v));
  if (pk === tk) parity++; else parityMiss.push(JSON.stringify(v) + ' portal ' + pk + ' / tracker ' + tk);
});
ok(parity === REASON_VECTORS.length,
   'on ' + REASON_VECTORS.length + ' vectors the tracker refuses exactly what the portal refuses, for the same reason' +
   (parityMiss.length ? ' -- differ: ' + parityMiss.join('; ') : ''));
ok(REASON_VECTORS.filter(v => portalKind(portalProblem(v)) === 'ok').length >= 8 &&
   REASON_VECTORS.filter(v => portalKind(portalProblem(v)) !== 'ok').length >= 20, 'the vectors cover both sides');
ok(/in your own words/.test(trackerProblem('[THRESHOLD OVERRIDE]')) && /in your own words/.test(trackerProblem('x')),
   'the refusal asks for the reason in the decider\'s own words');
// Fix-up (review of T4): the tracker is released by copy and paste, and its
// build stamp does not change if a paste drops an invisible character. The
// rule's invisible characters are written as \u escapes, as the portal writes
// them, never as the characters themselves.
{
  const fsT4 = require('fs'), pathT4 = require('path');
  const INVISIBLE_LITERAL = /[​-‍⁠﻿­ ]/;
  const srcFiles = fsT4.readdirSync(pathT4.join(F.ROOT, 'tracker')).filter(f => /\.gs$/.test(f)).map(f => 'tracker/' + f).concat(['Code.gs']);
  const withLiteral = srcFiles.filter(f => INVISIBLE_LITERAL.test(fsT4.readFileSync(pathT4.join(F.ROOT, f), 'utf8')));
  ok(withLiteral.length === 0, 'no tracker source holds a literal zero-width, word-joiner, BOM, soft-hyphen or no-break-space character' +
     (withLiteral.length ? ' -- in ' + withLiteral.join(', ') : ''));
  const portalSrc = fsT4.readFileSync(pathT4.join(F.ROOT, 'portal', '91_Record.gs'), 'utf8');
  const trackerSrc = fsT4.readFileSync(pathT4.join(F.ROOT, 'tracker', '05_governance.gs'), 'utf8');
  const lit = (src, name) => ((src.match(new RegExp('var ' + name + ' = (/.*/[gu]*);')) || [])[1] || 'MISSING ' + name);
  ok(lit(trackerSrc, 'SIGNOFF_REASON_INVISIBLE_V20_8') === lit(portalSrc, 'PORTAL_REASON_INVISIBLE_V1') &&
     lit(trackerSrc, 'SIGNOFF_REASON_INVISIBLE_ONE_V20_8') === lit(portalSrc, 'PORTAL_REASON_INVISIBLE_ONE_V1'),
     "the tracker's invisible-character classes are the portal's, written the same way: " +
     lit(trackerSrc, 'SIGNOFF_REASON_INVISIBLE_V20_8') + ' / ' + lit(portalSrc, 'PORTAL_REASON_INVISIBLE_V1'));
}

// The single writer to 21: every tracker path (RECORD tick, recordPending, guided queue, tab 23, witnessed skill).
const ACTOR = String(CONFIG.MD_EMAIL).trim().toLowerCase();
function signWorld(decision, reason, readiness) {
  F.reset();
  S.ACTIVE = ACTOR; S.EFFECTIVE = ACTOR;
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Medic Rowan', 'Level': 'Paramedic', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  tab(TAB.SKILLS, ['TRAINEE', 'SKILL ID', 'SKILL', 'READINESS'], [['Syn Medic Rowan', 'SYN-04', 'Synthetic skill', readiness]]);
  const yest = F.daysAgo(1);
  prodTab(TAB.SKILL_VALIDATION, [{ 'Ready since': yest, 'TRAINEE': 'Syn Medic Rowan', 'SKILL ID': 'SYN-04', 'DOMAIN': 'Synthetic',
    'SKILL': 'Synthetic skill', 'DECISION': decision, 'DECIDED BY': decision ? 'Staging Medical Director' : '',
    'DECISION DATE': decision ? yest : '',
    'Reason for the decision': reason, 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-T4' }]);
  prodTab(TAB.SKILL_SIGNOFF, []);
}
const signed = () => nonblank(TAB.SKILL_SIGNOFF);
const RC = h => F.PROD_HEADERS[TAB.SKILL_SIGNOFF].indexOf(h);
signWorld('Approve sign-off', '[THRESHOLD OVERRIDE]', 'IN PROGRESS');
let msgT4 = String(recordDecisionForRowV20_1_(5));
ok(/NOT recorded/.test(msgT4) && /only the \[THRESHOLD OVERRIDE\] marker/.test(msgT4) && signed().length === 0,
   'an override whose reason is only the marker is refused, and nothing is written to 21');
ok(S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && /marker/.test(l.detail)), 'the refusal is logged');
signWorld('Approve sign-off', 'x', 'READY FOR VALIDATION');
msgT4 = String(recordDecisionForRowV20_1_(5));
ok(/NOT recorded/.test(msgT4) && /at least 8 letters or digits/.test(msgT4) && signed().length === 0,
   'a one-letter reason is refused');
signWorld('Return for more evidence', ZW.repeat(8), 'IN PROGRESS');
msgT4 = String(recordDecisionForRowV20_1_(5));
ok(/NOT recorded/.test(msgT4) && signed().length === 0, 'a return whose reason is only invisible characters is refused');
signWorld('Approve sign-off', 'x [direct entry]', 'READY FOR VALIDATION');
msgT4 = String(recordDecisionForRowV20_1_(5));
ok(/NOT recorded/.test(msgT4) && signed().length === 0, "the tracker's own [direct entry] tag is not counted as the decider's words");
signWorld('Approve sign-off', '[THRESHOLD OVERRIDE] Observed on two calls', 'IN PROGRESS');
msgT4 = String(recordDecisionForRowV20_1_(5));
ok(/^Recorded /.test(msgT4) && signed().length === 1 &&
   signed()[0][RC('Reason given')] === '[THRESHOLD OVERRIDE] (matrix read "IN PROGRESS") Observed on two calls',
   'an override with the decider\'s own words is recorded as before, stamped with what the matrix read');
signWorld('Approve sign-off', 'Directly observed and verified.', 'READY FOR VALIDATION');
msgT4 = String(recordDecisionForRowV20_1_(5));
ok(/^Recorded /.test(msgT4) && signed().length === 1 && signed()[0][RC('Reason given')] === 'Directly observed and verified.',
   'a plain approval with a reason is recorded unchanged');

// The guided queue's approval prompt refuses before anything is drafted.
function promptUi(answer) {
  const log = { alerts: [] };
  return { log, ui: { ButtonSet: { YES_NO: 'BS_YES_NO', OK_CANCEL: 'BS_OK_CANCEL', OK: 'BS_OK' }, Button: { YES: 'YES', OK: 'OK' },
    alert: function () { log.alerts.push(Array.prototype.slice.call(arguments).filter(x => typeof x === 'string' && !/^BS_/.test(x)).join(' :: '));
      return 'YES'; },
    prompt: () => ({ getSelectedButton: () => 'OK', getResponseText: () => answer }) } };
}
signWorld('', '', 'IN PROGRESS');
let pu = promptUi('[THRESHOLD OVERRIDE]');
ok(approvalRationalePromptV20_2_(pu.ui, 'Syn Medic Rowan — Synthetic skill', 'Syn Medic Rowan', 'SYN-04') === '' &&
   pu.log.alerts.some(a => /Not recorded/.test(a) && /in your own words/.test(a)),
   'the approval prompt refuses a marker-only reason and says why (the item is skipped, nothing drafted)');
pu = promptUi('Observed on two calls');
ok(approvalRationalePromptV20_2_(pu.ui, 'Syn Medic Rowan — Synthetic skill', 'Syn Medic Rowan', 'SYN-04') ===
   '[THRESHOLD OVERRIDE] Observed on two calls', 'a real reason is still marked as an override, as before');
ok(/in your own words/.test(evidenceGateProblemV20_2_('Approve sign-off', 'Syn Medic Rowan', 'SYN-04', 'looks fine to me')),
   'the evidence gate refusal asks for the reason in the decider\'s own words');

// The guided queue's Return reason: refused before any draft is written to the queue row.
function seqUi(answers) {
  const log = { alerts: [], prompts: [] }; let i = 0;
  SpreadsheetApp.getUi = () => ({ ButtonSet: { YES_NO: 'BS_YES_NO', OK_CANCEL: 'BS_OK_CANCEL', OK: 'BS_OK' },
    Button: { YES: 'YES', NO: 'NO', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { log.alerts.push(Array.prototype.slice.call(arguments).filter(x => typeof x === 'string' && !/^BS_/.test(x)).join(' :: '));
      return 'YES'; },
    prompt: function (t) { log.prompts.push(String(t)); const a = answers[i++];
      return { getSelectedButton: () => (a === undefined ? 'CANCEL' : 'OK'), getResponseText: () => a || '' }; } });
  return log;
}
signWorld('', '', 'IN PROGRESS');
const QV = h => S.SHEETS[TAB.SKILL_VALIDATION].g[4][F.PROD_HEADERS[TAB.SKILL_VALIDATION].indexOf(h)];
let qlog = seqUi(['R', 'x']);
workMyQueueV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(signed().length === 0 && !String(QV('DECISION') || '') && !String(QV('DECIDED BY') || '') && QV('RECORD STATUS') === 'OPEN' &&
   qlog.alerts.some(a => /SKIPPED: the reason needs at least 8 letters or digits/.test(a)),
   '"Work my queue": a one-letter Return reason is skipped with the reason; no draft, no 21 row');
signWorld('', '', 'IN PROGRESS');
qlog = seqUi(['R', 'Needs two more supervised attempts on the road.']);
workMyQueueV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(signed().length === 1 && signed()[0][RC('DECISION')] === 'Return for more evidence',
   'control: a Return with a real reason is recorded');

// ---------------------------------------------------------------- //
section('T5  an object triggerUid is refused and logged, never thrown');
// ---------------------------------------------------------------- //
const ENTRY_POINTS = ['dailyChecks', 'weeklyRollup', 'traineeStatusCards', 'supervisorDigest', 'systemHeartbeat',
  'monthlySnapshot', 'onHubFormSubmit', 'onSheetEdit', 'onSkillsGridSubmitV20', 'onHandoverSubmitV19'];
const SYS93 = () => (S.SHEETS[TAB.ACCESS] ? S.SHEETS[TAB.ACCESS].g.slice(4).filter(r => r && r[0]) : []);
const SYS18 = () => S.SHEETS[TAB.LOG].g.slice(4).filter(r => r && r[2]);
const realSystemLog = systemLog_;
let t5ok = 0;
const t5bad = [];
ENTRY_POINTS.forEach(fn => {
  [{ toString: 'x' }, { valueOf: 'x', toString: 'y' }, ['7001']].forEach(uid => {
    F.reset();
    systemLog_ = function (lvl, kind, detail) {                 // the real writer, onto a real 18 tab
      const sh = S.SHEETS[TAB.LOG]; sh.g.push([new Date(), lvl, kind, String(detail), '']); return true; };
    prodTab(TAB.LOG, []); F.tab(TAB.ACCESS, ACCESS_HEADERS_V20_1, []);
    S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid'; S.UI = false;   // a google.script.run call, no one named
    let out = '', threw = '';
    try { out = String(eval(fn)({ triggerUid: uid })); } catch (e) { threw = e.message; }
    const a = SYS93(), l = SYS18().filter(r => /REFUSED/.test(String(r[2])));
    if (!threw && /^REFUSED : /.test(out) && a.length === 1 && a[0][ACCESS_HEADERS_V20_1.indexOf('AUTHORIZED')] === 'NO' && l.length === 1) t5ok++;
    else t5bad.push(fn + ' ' + JSON.stringify(uid) + ': ' + (threw ? 'threw ' + threw : out.slice(0, 40) + ' 93+' + a.length + ' 18+' + l.length));
  });
});
systemLog_ = realSystemLog;
ok(t5ok === ENTRY_POINTS.length * 3,
   'all ' + ENTRY_POINTS.length + ' trigger entry points refuse an object triggerUid like any other bad uid: REFUSED, one 93 row ' +
   '(AUTHORIZED NO) and one 18 refusal row' + (t5bad.length ? ' -- ' + t5bad.join('; ') : ''));
let verdictT5 = null;
try { verdictT5 = triggerEventVerdictV20_8_('dailyChecks', { triggerUid: { toString: 'x' } }); } catch (e) { verdictT5 = { threw: e.message }; }
ok(verdictT5.genuine === false && /could not be read as text/.test(verdictT5.why),
   'triggerEventVerdictV20_8_ never throws: it says the uid could not be read' + (verdictT5.threw ? ' -- threw ' + verdictT5.threw : ''));

// ---------------------------------------------------------------- //
section('T6  the handover handler writes 91 and 93 under the script lock');
// ---------------------------------------------------------------- //
const saved6 = { actor: resolveAuthorizedActorV20_1_, may: actorMayViewTraineeV20_1_, res: resolveTraineeV20_1_,
  html: handoverHtmlV19_, badge: badgeBlobV19_, append: appendRowsHeaderMappedV20_1_, set: ledgerSetV20_1_ };
resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['FTO'], person: { name: 'Syn Fto Quill', email: 'fto.quill@example.invalid' } });
actorMayViewTraineeV20_1_ = () => true;
resolveTraineeV20_1_ = () => ({ ok: true, record: { name: 'Syn Trainee Larch' }, personId: '', ambiguous: [], reason: '' });
handoverHtmlV19_ = () => '<p>synthetic card</p>';
badgeBlobV19_ = () => null;
const writesOutsideLock = [];
appendRowsHeaderMappedV20_1_ = function (name) {
  if (!LOCK_HELD_V20_1_.held) writesOutsideLock.push('append ' + name);
  return saved6.append.apply(this, arguments);
};
ledgerSetV20_1_ = function () {
  if (!LOCK_HELD_V20_1_.held) writesOutsideLock.push('ledgerSet');
  return saved6.set.apply(this, arguments);
};
function handoverWorld6() {
  F.reset();
  prodTab(TAB.LEDGER, []); prodTab(TAB.LOG, []);
  F.tab(TAB.ACCESS, ACCESS_HEADERS_V20_1, []);
  const items = [['Your name', 'Syn Fto Quill'], ['Trainee you are covering', 'Syn Trainee Larch'], ['Reason', 'coverage']].map(([t, v]) =>
    ({ getItem: () => ({ getTitle: () => t }), getResponse: () => v }));
  const resp = { getId: () => 'R-SYN-HO-1', getItemResponses: () => items, getRespondentEmail: () => 'fto.quill@example.invalid',
    getTimestamp: () => new Date() };
  const form = { getId: () => 'HO-FORM-T6', getTitle: () => FORM_TITLES.HANDOVER, getResponses: () => [resp],
    getResponse: id => (id === 'R-SYN-HO-1' ? resp : null) };
  S.FORMS['HO-FORM-T6'] = form; S.PROPS.FORM_IDS = JSON.stringify(['HO-FORM-T6']);
  return { resp, form };
}
const cards = () => S.SENT.filter(m => /Handover Card :/.test(m.subject || ''));
let h6 = handoverWorld6();
writesOutsideLock.length = 0;
onHandoverSubmitV19({ response: h6.resp, source: h6.form });
lr = nonblank(TAB.LEDGER);
ok(cards().length === 1 && lr.length === 1 && lr[0][LC('STATE')] === 'PROCESSED' && nonblank(TAB.ACCESS).length === 1,
   'a handover is processed as before: one card, its ledger row PROCESSED, one 93 row');
ok(writesOutsideLock.length === 0,
   'every 91 INGESTION LEDGER and 93 ACCESS LOG write of the handler happens while it holds the script lock' +
   (writesOutsideLock.length ? ' -- outside: ' + writesOutsideLock.join(', ') : ''));

// While another execution holds the lock (a skills or hub submission), the handover does not race it for a ledger row.
h6 = handoverWorld6();
S.LOCK_FREE = false;
threw = '';
try { onHandoverSubmitV19({ response: h6.resp, source: h6.form }); } catch (e) { threw = e.message; }
S.LOCK_FREE = true;
lr = nonblank(TAB.LEDGER);
ok(/Could not obtain the script lock for "onHandoverSubmitV19"/.test(threw), 'a busy lock is reported (the execution is marked failed)');
ok(cards().length === 0 && nonblank(TAB.ACCESS).length === 0, 'no card is sent and nothing is written to 93 ACCESS LOG');
ok(lr.length === 1 && lr[0][LC('STATE')] === 'FAILED' && lr[0][LC('KIND')] === 'handover' &&
   lr[0][LC('LEDGER KEY')] === 'FORM-HO-FORM-T6-R-SYN-HO-1' && /replayResponseV20_1\("HO-FORM-T6","R-SYN-HO-1"\)/.test(lr[0][LC('DETAIL')]),
   'the same trace as a skills submission: a FAILED ledger row (one atomic append) naming the replay call');
ok(S.SYSLOG.some(l => l.lvl === 'ERROR' && l.kind === 'FORM NOT PROCESSED : LOCK BUSY' && /^handover \| /.test(l.detail)) &&
   S.SENT.filter(m => /ACTION REQUIRED : Form Submission Not Processed/.test(m.subject)).length === 1,
   "the ERROR 'FORM NOT PROCESSED : LOCK BUSY' and the ACTION REQUIRED mail");
// Fix-up (review of T6): the requester is not left with nothing. The handler's
// own neutral 'request received' notice, to the roster address, naming no one.
const busyNotices = () => S.SENT.filter(m => /Handover Card request received/.test(m.subject || ''));
ok(busyNotices().length === 1 && /(^| )fto\.quill@example\.invalid$/.test(intended(busyNotices()[0])) &&
   /routed to the Training Division/.test(busyNotices()[0].body) && !/Syn Trainee Larch/.test(busyNotices()[0].body) &&
   S.SENT.length === 2,
   "busy lock: the requester gets the neutral 'request received' notice at the roster address, naming no trainee; no one else is mailed");
S.SENT = []; S.SYSLOG = [];
replayResponseV20_1('HO-FORM-T6', 'R-SYN-HO-1');
lr = nonblank(TAB.LEDGER);
ok(cards().length === 1 && lr.length === 1 && lr[0][LC('STATE')] === 'PROCESSED', 'the replay sends the card once and reuses the row');
// A repeat delivery of the processed response meets a busy lock: nothing lost, so no notice and no ACTION REQUIRED.
S.SENT = []; S.SYSLOG = [];
S.LOCK_FREE = false;
try { onHandoverSubmitV19({ response: h6.resp, source: h6.form }); } catch (e) {}
S.LOCK_FREE = true;
ok(S.SENT.length === 0 && S.SYSLOG.some(l => l.kind === 'DUPLICATE FORM EVENT : LOCK BUSY'),
   'a repeat delivery of a processed handover that meets a busy lock mails no one');
// A requester the allowlist does not name (rule 2), or no verified email: no notice.
resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: [], person: null });
h6 = handoverWorld6();
S.LOCK_FREE = false;
try { onHandoverSubmitV19({ response: h6.resp, source: h6.form }); } catch (e) {}
S.LOCK_FREE = true;
ok(busyNotices().length === 0 && S.SENT.filter(m => /ACTION REQUIRED/.test(m.subject)).length === 1,
   'busy lock, requester not on the allowlist: only the Training Division is told');
resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['FTO'], person: { name: 'Syn Fto Quill', email: 'fto.quill@example.invalid' } });
h6 = handoverWorld6();
h6.resp.getRespondentEmail = () => '';
S.LOCK_FREE = false;
try { onHandoverSubmitV19({ response: h6.resp, source: h6.form }); } catch (e) {}
S.LOCK_FREE = true;
ok(busyNotices().length === 0 && S.SENT.filter(m => /ACTION REQUIRED/.test(m.subject)).length === 1,
   'busy lock, no verified respondent email: only the Training Division is told');
resolveAuthorizedActorV20_1_ = saved6.actor; actorMayViewTraineeV20_1_ = saved6.may; resolveTraineeV20_1_ = saved6.res;
handoverHtmlV19_ = saved6.html; badgeBlobV19_ = saved6.badge; appendRowsHeaderMappedV20_1_ = saved6.append; ledgerSetV20_1_ = saved6.set;

// ---------------------------------------------------------------- //
section('T7  one row to a tab the portal also appends to cannot overwrite a portal row');
// ---------------------------------------------------------------- //
/** Injects the portal's own appendRow (another project, another lock) at the latest moment the
 *  tracker's write allows: when it asks for its write range after reading getLastRow (a
 *  getLastRow-then-setValues write), or just before its own appendRow. */
function injectPortalAppend(sh, portalRow, atAnyWriteRange) {
  const st = { injected: false, landedAt: 0 };
  const realLast = sh.getLastRow.bind(sh), realRange = sh.getRange.bind(sh), realAppend = sh.appendRow.bind(sh);
  let seen = null;
  sh.getLastRow = function () { seen = realLast(); return seen; };
  sh.getRange = function (r, c, nr, nc) {
    if (!st.injected && typeof r === 'number' && seen !== null && nr === 1 && c === 1 &&
        (r === seen + 1 || (atAnyWriteRange && r > 4))) {
      st.injected = true; realAppend(portalRow); st.landedAt = realLast();
    }
    return realRange(r, c, nr, nc);
  };
  sh.appendRow = function (row) {
    if (!st.injected) { st.injected = true; realAppend(portalRow); st.landedAt = realLast(); }
    return realAppend(row);
  };
  return st;
}
const keyCol = (name, h) => S.SHEETS[name].g[3].map(x => String(x).toUpperCase()).indexOf(h);
const T7_CASES = [
  [TAB.SKILL_SIGNOFF, () => prodTab(TAB.SKILL_SIGNOFF, [{ 'DECISION ID': 'SD-OLD-1', 'TRAINEE': 'Syn Trainee Alder', 'DECISION': 'Approve sign-off', 'REQUEST ID': 'QR-OLD-1' }]),
    'DECISION ID', { 'DECISION ID': 'SD-T-1', 'TRAINEE': 'Syn Trainee Alder', 'DECISION': 'Approve sign-off', 'REQUEST ID': 'QR-T-1' },
    ['DECISION ID', 'TRAINEE', 'DECISION', 'REQUEST ID'], 'SD-P-1'],
  [TAB.ARCHIVE, () => prodTab(TAB.ARCHIVE, [{ 'DATE ARCHIVED': F.daysAgo(30), 'TRAINEE': 'Syn Trainee Old' }]),
    'TRAINEE', { 'DATE ARCHIVED': new Date(), 'TRAINEE': 'Syn Trainee Alder', 'FINAL STATUS': 'Closed / Released' },
    ['DATE ARCHIVED', 'TRAINEE'], 'Syn Trainee Portal'],
  [TAB.ASSIGNMENTS, () => tab(TAB.ASSIGNMENTS, ASSIGNMENT_HEADERS_V20_1, [ASSIGNMENT_HEADERS_V20_1.map(h => (h === 'ASSIGNMENT ID' ? 'AS-OLD-1' : h === 'TRAINEE' ? 'Syn Trainee Old' : ''))]),
    'ASSIGNMENT ID', { 'ASSIGNMENT ID': 'AS-T-1', 'TRAINEE': 'Syn Trainee Alder', 'PHASE': 'Phase 3', 'STATUS': 'ACTIVE' },
    ['ASSIGNMENT ID', 'TRAINEE'], 'AS-P-1'],
  [TAB.SKILL_VALIDATION, () => prodTab(TAB.SKILL_VALIDATION, [{ 'TRAINEE': 'Syn Trainee Old', 'SKILL': 'Synthetic skill', 'SKILL ID': 'SYN-01',
      'RECORD STATUS': 'RECORDED', 'REQUEST ID': 'QR-OLD-1' }]),
    'REQUEST ID', { 'TRAINEE': 'Syn Trainee Alder', 'SKILL': 'Synthetic skill', 'SKILL ID': 'SYN-02', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'QR-T-1' },
    ['TRAINEE', 'SKILL', 'SKILL ID', 'RECORD STATUS', 'REQUEST ID'], 'QR-P-1']
];
T7_CASES.forEach(([name, build, key, obj, req, portalKey]) => {
  F.reset(); build();
  const sh = S.SHEETS[name], kc = keyCol(name, key);
  const portalRow = sh.g[3].map((h, i) => (i === kc ? portalKey : String(h).toUpperCase() === 'TRAINEE' ? 'Syn Trainee Portal' : ''));
  const st = injectPortalAppend(sh, portalRow);
  let res = null, threwA = '';
  try { res = appendRowsHeaderMappedV20_1_(name, 4, [obj], req); } catch (e) { threwA = e.message; }
  const keys = sh.g.slice(4).filter(r => r && r.some(v => v !== '' && v != null && v !== false)).map(r => r[kc]);
  ok(!threwA && st.injected && keys.indexOf(portalKey) >= 0 && keys.indexOf(obj[key]) >= 0 && keys.length === 3 &&
     res && sh.g[res.firstRow - 1][kc] === obj[key],
     name + ': a portal append landing between the tracker\'s read and its write is kept, the tracker\'s row is added after it, ' +
     'and the row number it reports is its own' + (threwA ? ' -- threw ' + threwA : ' -- keys ' + JSON.stringify(keys)));
});
// 20: the tracker's appended request gets its RECORD box armed on its own row.
F.reset(); T7_CASES[3][1]();
let q7 = S.SHEETS[TAB.SKILL_VALIDATION];
const recCol = keyCol(TAB.SKILL_VALIDATION, 'RECORD'), ridCol7 = keyCol(TAB.SKILL_VALIDATION, 'REQUEST ID');
let r7 = appendRowsHeaderMappedV20_1_(TAB.SKILL_VALIDATION, 4, [T7_CASES[3][3]], T7_CASES[3][4]);
ok(r7.firstRow === 6 && q7.g[5][ridCol7] === 'QR-T-1' && q7.g[5][recCol] === false, '20: the appended request is on row 6 with its RECORD box armed');
// 20 with checkbox padding below the last real row: the request still goes directly under the last real row (B-15),
// where the portal's appendRow (below the padding) never lands.
F.reset(); T7_CASES[3][1]();
q7 = S.SHEETS[TAB.SKILL_VALIDATION];
for (let i = 0; i < 3; i++) { const pad = new Array(q7.g[3].length).fill(''); pad[recCol] = false; q7.g.push(pad); }   // rows 6-8: unticked boxes
const st7 = injectPortalAppend(q7, q7.g[3].map((h, i) => (i === ridCol7 ? 'QR-P-1' : String(h).toUpperCase() === 'TRAINEE' ? 'Syn Trainee Portal' : '')), true);
r7 = appendRowsHeaderMappedV20_1_(TAB.SKILL_VALIDATION, 4, [T7_CASES[3][3]], T7_CASES[3][4]);
ok(r7.firstRow === 6 && q7.g[5][ridCol7] === 'QR-T-1' && st7.landedAt === 9 && q7.g[8][ridCol7] === 'QR-P-1',
   '20 with padding: the request goes under the last real row (row 6, B-15) and the portal row (row 9, below the padding) is kept');
// The appended row is found again even when the sheet does not keep a Date's milliseconds.
F.reset(); prodTab(TAB.ARCHIVE, []);
const a17 = S.SHEETS[TAB.ARCHIVE], ra17 = a17.appendRow.bind(a17);
a17.appendRow = function (r) { return ra17(r.map(v => (v instanceof Date ? new Date(Math.floor(v.getTime() / 1000) * 1000) : v))); };
const when17 = new Date(Math.floor(Date.now() / 1000) * 1000 + 789);
r7 = appendRowsHeaderMappedV20_1_(TAB.ARCHIVE, 4, [{ 'DATE ARCHIVED': when17, 'TRAINEE': 'Syn Trainee Alder' }], ['DATE ARCHIVED', 'TRAINEE']);
ok(r7.firstRow === 5 && typeof appendedRowV20_8_ === 'function' &&
   appendedRowV20_8_(a17, 4, a17.g[4].map((v, i) => (i === 0 ? when17 : v)), [0, 1]) === 5,
   '17: the archived row is found again when the sheet drops the milliseconds of DATE ARCHIVED');
// Several rows at once, and tabs the portal does not write, keep the one-setValues write.
F.reset(); prodTab(TAB.SKILL_SIGNOFF, []);
let appendCalls = 0; const s21 = S.SHEETS[TAB.SKILL_SIGNOFF], ra21 = s21.appendRow.bind(s21);
s21.appendRow = function (r) { appendCalls++; return ra21(r); };
appendRowsHeaderMappedV20_1_(TAB.SKILL_SIGNOFF, 4, [{ 'DECISION ID': 'SD-A', 'TRAINEE': 'x', 'DECISION': 'd', 'REQUEST ID': 'a' },
  { 'DECISION ID': 'SD-B', 'TRAINEE': 'x', 'DECISION': 'd', 'REQUEST ID': 'b' }], ['DECISION ID']);
ok(appendCalls === 0 && nonblank(TAB.SKILL_SIGNOFF).length === 2, 'several rows at once: one setValues, as before');
F.reset(); prodTab(TAB.LEDGER, []);
const s91 = S.SHEETS[TAB.LEDGER], ra91 = s91.appendRow.bind(s91); appendCalls = 0;
s91.appendRow = function (r) { appendCalls++; return ra91(r); };
ok(ledgerOpenV20_1_('FORM-X-R-1', 'X', 'R-1', 'Synthetic form', 'skills') === 5 && appendCalls === 0,
   'a tab the portal does not write (91, under the tracker lock) keeps its write');

// ---------------------------------------------------------------- //
section('T8  an unreadable 01 TRAINEE MASTER is an error, never ACTIVE TRAINEES 0');
// ---------------------------------------------------------------- //
const PEOPLE8 = [['Syn Alpha Reed', 'EMT', 'Phase 1', ''], ['Syn Bravo Reed', 'Paramedic', 'Phase 1', ''],
  ['Syn Charlie Reed', 'EMT', 'Phase 4', 'Cleared to Independent Practice']];
function book8() {
  F.reset();
  const c = tab(TAB.CONTROL, null, [], 1); c.g[4] = ['', 14];
  prodTab(TAB.MASTER, PEOPLE8.map(p => ({ 'Trainee': p[0], 'Level': p[1], 'Current Phase': p[2], 'Program status': p[3],
    'Training officer': 'Syn Fto Reed', 'Phase started': F.daysAgo(30) })));
  prodTab(TAB.ENGINE, PEOPLE8.map(p => ({ 'Trainee': p[0], 'Level': p[1], 'Phase': p[2], 'Human-Set Status': p[3], 'Computed Status': 'On Track' })));
  prodTab(TAB.EVAL, []); tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []); prodTab(TAB.URGENT, []);
  prodTab(TAB.SKILL_VALIDATION, []); prodTab(TAB.DECISIONS, []); prodTab(TAB.LOG, []);
  tab('13 AUDIT - EXCEPTION LOG', ['TRAINEE'], []); tab('HOME', null, [], 1);
  S.SHEETS.HOME.getRange('B7').setValue(7);                    // what HOME showed before
}
const B7 = () => S.SHEETS.HOME.g[6] ? S.SHEETS.HOME.g[6][1] : '';
const BREAKS8 = [['01 renamed', () => { S.SHEETS[TAB.MASTER + ' (old)'] = S.SHEETS[TAB.MASTER]; delete S.SHEETS[TAB.MASTER]; },
  /01 TRAINEE MASTER is missing/],
  ['01 header row blank', () => { const g = S.SHEETS[TAB.MASTER].g; g[3] = g[3].map(() => ''); }, /01 TRAINEE MASTER has no Trainee column/]];
book8();
let a8 = computeAnalyticsV20_1_(), h8 = String(homeCountersV20_1_());
ok(a8.ok && a8.activeCount === 2 && B7() === 2 && S.SYSLOG.some(l => l.kind === 'HOME COUNTERS RECONCILED'),
   'control: 2 active trainees, HOME B7 2, HOME COUNTERS RECONCILED');
BREAKS8.forEach(([label, breakIt, re]) => {
  book8(); breakIt();
  a8 = computeAnalyticsV20_1_();
  ok(!a8.ok && a8.problems.some(p => re.test(p)) && a8.activeCount !== 0,
     label + ': the analytics are not ok, the problem names the tab, and the active count is not 0');
  h8 = String(homeCountersV20_1_());
  ok(B7() === 7 && !S.SYSLOG.some(l => l.kind === 'HOME COUNTERS RECONCILED') &&
     S.SYSLOG.some(l => l.lvl === 'ERROR' && /01 TRAINEE MASTER/.test(l.kind + ' ' + l.detail) && re.test(l.detail)) &&
     /NOT set/.test(h8),
     label + ': HOME B7 keeps 7 (not written as 0), no RECONCILED row, and an ERROR names the tab');
  const hc8 = String(healthCheckV20_2()).split('\n').filter(x => /^(BLOCKER|WARN|INFO) /.test(x));
  ok(hc8.length && re.test(hc8[0]) && /^BLOCKER /.test(hc8[0]), label + ': the health check reports it first, as a BLOCKER');
});
// The daily job: a renamed master no longer stops it, and it does not write 0.
book8(); BREAKS8[0][1]();
let daily8 = '';
global.ScriptApp.getProjectTriggers = () => [{ getUniqueId: () => 'TRIG-T8', getHandlerFunction: () => 'dailyChecks',
  getTriggerSourceId: () => '', getEventType: () => 'CLOCK' }];
try { dailyChecks({ triggerUid: 'TRIG-T8' }); } catch (e) { daily8 = e.message; }
global.ScriptApp.getProjectTriggers = () => [];
ok(!/getRange|null/.test(daily8) && B7() === 7 && S.SYSLOG.some(l => l.lvl === 'ERROR' && /01 TRAINEE MASTER/.test(l.kind)) &&
   !S.SYSLOG.some(l => l.kind === 'HOME COUNTERS RECONCILED'),
   'dailyChecks with a renamed master runs on, leaves HOME B7 as it was and logs the ERROR' + (daily8 ? ' -- threw ' + daily8 : ''));
// Fix-up (review of T8): what the daily job then says. With no master no FTO and
// no phase is known: the overdue mail says so (never 'FTO: unassigned'), and the
// approved-advancement check is skipped with a WARN instead of run on nothing.
function daily8With(breakIt) {
  book8();
  S.SHEETS[TAB.ENGINE].g.slice(4).forEach(r => { if (r && r[0]) r[8] = 30; });     // 30 days since the last evaluation
  prodTab(TAB.DECISIONS, [{ 'TIMESTAMP': F.daysAgo(5), 'FILED BY': 'Syn Leader Reed', 'TRAINEE': 'Syn Alpha Reed',
    'ITEM TYPE': 'Advancement review', 'DECISION': 'Approved', 'RATIONALE': 'Synthetic thresholds met.', 'PHASE AT DECISION': 'Phase 1' }]);
  if (breakIt) breakIt();
  global.ScriptApp.getProjectTriggers = () => [{ getUniqueId: () => 'TRIG-T8', getHandlerFunction: () => 'dailyChecks',
    getTriggerSourceId: () => '', getEventType: () => 'CLOCK' }];
  let threw8 = ''; try { dailyChecks({ triggerUid: 'TRIG-T8' }); } catch (e) { threw8 = e.message; }
  global.ScriptApp.getProjectTriggers = () => [];
  const overdue = S.SENT.filter(m => /Overdue : No Evaluation/.test(m.subject))[0];
  return { threw8, overdue: overdue ? String(overdue.body) : '',
           stuck: S.SENT.filter(m => /Advancement Approved but Phase Not Updated/.test(m.subject)).length,
           skipped: S.SYSLOG.filter(l => l.kind === 'DAILY CHECK SKIPPED : ADVANCEMENT NOT REFLECTED') };
}
let d8 = daily8With(null);
ok(!d8.threw8 && /Syn Alpha Reed : last evaluation 30 days ago \(FTO: Syn Fto Reed\)/.test(d8.overdue) && d8.stuck === 1 &&
   d8.skipped.length === 0, 'control: the overdue mail names the FTO, and the stale advancement is mailed');
BREAKS8.forEach(([label, breakIt, re]) => {
  d8 = daily8With(breakIt);
  ok(!d8.threw8 && /Syn Alpha Reed : last evaluation 30 days ago \(FTO: not known\)/.test(d8.overdue) &&
     !/unassigned/.test(d8.overdue) && /The FTO of each is not known: /.test(d8.overdue) && re.test(d8.overdue),
     label + ": the overdue mail still goes, says each FTO is not known and why, and never says 'unassigned'" +
     (d8.threw8 ? ' -- threw ' + d8.threw8 : ''));
  ok(d8.stuck === 0 && d8.skipped.length === 1 && d8.skipped[0].lvl === 'WARN' && re.test(d8.skipped[0].detail),
     label + ': the approved-advancement check is skipped with a WARN naming the master, not run on an empty map');
});

// ---------------------------------------------------------------- //
section("T9  Recent activity no longer labels a row 'NOT COUNTED : ACCEPTED'");
// ---------------------------------------------------------------- //
F.reset();
prodTab(TAB.SKILL_EVIDENCE, [' ACCEPTED', 'ACCEPTED ', 'ACCEPTED', 'Accepted', ''].map((v, i) => ({ 'EVENT ID': 'EV-T9-' + i,
  'SHIFT DATE': F.daysAgo(10 - i), 'TRAINEE': 'Syn Trainee Wren', 'SKILL ID': 'SYN-09', 'SKILL': 'Synthetic skill', 'Accepted?': v })));
const ev9 = traineeEventsV19_('Syn Trainee Wren');
const res9 = ev9.map(traineeEventResultV20_8_);
ok(ev9.length === 5 && ev9.filter(e => e.accepted).length === 1, 'counting is unchanged: only the exact ACCEPTED row counts');
ok(res9.every(r => r !== 'NOT COUNTED : ACCEPTED') &&
   res9.filter(r => /^NOT COUNTED : the result reads ACCEPTED with extra spaces; only exactly ACCEPTED counts$/.test(r)).length === 2,
   'the two rows with spaces around ACCEPTED say why they are not counted');
ok(res9.indexOf('ACCEPTED') >= 0 && res9.indexOf('NOT COUNTED : Accepted') >= 0 && res9.indexOf('NOT COUNTED : no validation result') >= 0,
   'every other label is unchanged');

// ---------------------------------------------------------------- //
section("XV-1  the stranded migration's own [migrated v20.1] tag is never counted as the decider's words");
// ---------------------------------------------------------------- //
// On 4e4823a applyStrandedDecisionsV20_1 appended '  [migrated v20.1]' to the
// 20 reason before calling the single writer, whose reason standard took out
// only [direct entry]: 'migratedv201' (12) met the minimum of 8, so a reason of
// 'x' or only the override marker was written to 21, and a row tagged once
// passed a later RECORD tick. signWorld (T4) is the single writer's world.
const q20 = h => S.SHEETS[TAB.SKILL_VALIDATION].g[4][F.PROD_HEADERS[TAB.SKILL_VALIDATION].indexOf(h)];
function strandedRun9b(decision, reason, readiness) {
  signWorld(decision, reason, readiness);
  S.SYSLOG = [];
  return String(applyStrandedDecisionsV20_1('RECORD STRANDED'));
}
let out9b = strandedRun9b('Revoke sign-off', 'x', 'READY FOR VALIDATION');
ok(signed().length === 0 && out9b.indexOf('Row 5 NOT recorded: ' + signoffReasonProblemV20_8_('x') + '.') >= 0,
   'stranded migration: a Revoke whose own reason is "x" is refused with the reason standard\'s words, and nothing is written to 21');
ok(q20('Reason for the decision') === 'x' && q20('RECORD STATUS') === 'OPEN' && /not tagged \[migrated v20\.1\]\./.test(out9b),
   'its 20 reason is left exactly as the decider wrote it (not tagged, still OPEN), and the run says so for that row');
ok(S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && l.lvl === 'WARN' && /^REQ-SYN-T4 \| Row 5 NOT recorded: /.test(l.detail)) &&
   S.SYSLOG.some(l => l.kind === 'STRANDED DECISIONS MIGRATED' && l.detail === '1 processed, 0 skipped') &&
   /^STRANDED DECISION MIGRATION\n\nRecorded\/attempted:\nRow 5 NOT recorded: /.test(out9b),
   'the refusal is logged as the single writer logs one, under the run\'s per-row results and its 18 summary row');
out9b = strandedRun9b('Return for more evidence', 'x', 'IN PROGRESS');
ok(signed().length === 0 && /Row 5 NOT recorded: the reason needs at least 8 letters or digits/.test(out9b) &&
   q20('Reason for the decision') === 'x', 'a Return whose own reason is "x" is refused the same way, untagged');
out9b = strandedRun9b('Approve sign-off', '[THRESHOLD OVERRIDE]', 'IN PROGRESS');
ok(signed().length === 0 && /Row 5 NOT recorded: the reason is only the \[THRESHOLD OVERRIDE\] marker/.test(out9b) &&
   q20('Reason for the decision') === '[THRESHOLD OVERRIDE]' && q20('RECORD STATUS') === 'OPEN',
   'an Approve whose reason is only the override marker is refused, untagged');
// A row tagged by an earlier run (on 4e4823a, or by a refusal for another reason) gains nothing from its tag.
signWorld('Revoke sign-off', 'x  [migrated v20.1]', 'READY FOR VALIDATION');
let tick9b = String(recordDecisionForRowV20_1_(5));
ok(signed().length === 0 && /^Row 5 NOT recorded: the reason needs at least 8 letters or digits/.test(tick9b),
   'a later RECORD tick (the single writer) on a row already tagged [migrated v20.1] is refused: the tag is not counted');
out9b = strandedRun9b('Revoke sign-off', 'x  [migrated v20.1]', 'READY FOR VALIDATION');
ok(signed().length === 0 && /Row 5 NOT recorded: /.test(out9b) && q20('Reason for the decision') === 'x  [migrated v20.1]' &&
   /was left as it was\.\n/.test(out9b) && !/not tagged/.test(out9b),
   'and a second migration run refuses it too, leaving the cell as it was (no second tag, and no claim that it is untagged)');
signWorld('Revoke sign-off', 'x [migrated v20.1] [direct entry] [migrated v20.1]', 'READY FOR VALIDATION');
tick9b = String(recordDecisionForRowV20_1_(5));
ok(signed().length === 0 && /^Row 5 NOT recorded: /.test(tick9b),
   'every occurrence of either tracker tag is taken out before the reason is counted');
// Controls: a reason in the decider's own words is recorded, with the tag exactly as before.
out9b = strandedRun9b('Approve sign-off', 'Observed directly on two calls.', 'READY FOR VALIDATION');
ok(signed().length === 1 && signed()[0][RC('Reason given')] === 'Observed directly on two calls.  [migrated v20.1]' &&
   q20('Reason for the decision') === 'Observed directly on two calls.  [migrated v20.1]' && q20('RECORD STATUS') === 'RECORDED' &&
   /Recorded SD-/.test(out9b), 'control: a real reason is migrated and written to 21 carrying the tag exactly as before');
out9b = strandedRun9b('Approve sign-off', '[THRESHOLD OVERRIDE] Observed on two calls', 'IN PROGRESS');
ok(signed().length === 1 &&
   signed()[0][RC('Reason given')] === '[THRESHOLD OVERRIDE] (matrix read "IN PROGRESS") Observed on two calls  [migrated v20.1]',
   'control: an override with the decider\'s own words is migrated exactly as before');
// The read-only preview flags what the apply step will refuse.
signWorld('Revoke sign-off', 'x', 'READY FOR VALIDATION');
let prev9b = String(previewStrandedDecisionsV20_1());
ok(/FLAG: REASON REFUSED : the reason needs at least 8 letters or digits.*Apply does not record or tag this row\./.test(prev9b) &&
   q20('Reason for the decision') === 'x' && signed().length === 0,
   'previewStrandedDecisionsV20_1 flags a reason the apply step refuses, and writes nothing');
signWorld('Revoke sign-off', 'Observed directly on two calls.', 'READY FOR VALIDATION');
prev9b = String(previewStrandedDecisionsV20_1());
ok(!/REASON REFUSED/.test(prev9b) && /1 stranded decision\(s\)/.test(prev9b), 'control: no such flag on a real reason');
// Fix round 9b-2 (RV9B-1): the tag is written by the single writer, from the constant, only after its checks.
const codeOnly9b = fn => String(fn).replace(/\/\/.*$/gm, '');   // the source without its line comments
ok(typeof MIGRATION_TAG_V20_8 !== 'undefined' && MIGRATION_TAG_V20_8 === '[migrated v20.1]' &&
   codeOnly9b(applyStrandedDecisionsV20_1).indexOf('[migrated v20.1]') < 0 && !/setValue/.test(codeOnly9b(applyStrandedDecisionsV20_1)) &&
   codeOnly9b(recordDecisionForRowV20_1_).indexOf('[migrated v20.1]') < 0 &&
   /migrateRaw \+= '  ' \+ MIGRATION_TAG_V20_8;/.test(codeOnly9b(recordDecisionForRowV20_1_)),
   'the tag is one constant next to DIRECT_ENTRY_TAG_V20_8, and it is written from there (by the single writer, for the migration)');

// ---------------------------------------------------------------- //
section('LD-1  the skills NOT IN LEDGER check says what it could not check');
// ---------------------------------------------------------------- //
// On 4e4823a skillsResponsesNotInLedgerV20_8_ dropped a form it could not
// read, and returned { total: 0 } when 91 could not be read or no skills form
// was configured; its three callers then said nothing (the exception report
// closed with 'None. Every received response reached a terminal success state.').
const ldResp = skillsResponse('R-SYN-LD1-A', '2026-08-18');
const ldForm = (id, title, resps, responsesThrow) => ({ getId: () => id, getTitle: () => title,
  getResponses: () => { if (responsesThrow) throw new Error('synthetic: responses unreadable'); return resps; },
  getResponse: rid => resps.find(r => r.getId() === rid) || null });
const ldLedger = (fid, rid, title, state) => ({ 'LEDGER KEY': 'FORM-' + fid + '-' + rid, 'FORM ID': fid, 'RESPONSE ID': rid,
  'FORM TITLE': title, 'KIND': 'skills', 'STATE': state || 'PROCESSED' });
function ldWorld(forms, ledgerRows) {
  F.reset();
  if (ledgerRows) prodTab(TAB.LEDGER, ledgerRows);
  tab(TAB.SKILL_EVIDENCE, SKILL_EVIDENCE_HEADERS_V19.concat(SKILL_EVIDENCE_V20_1_EXTRA), []);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Larch', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active',
    'Training officer': 'Syn Fto Quill' }]);
  prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto Quill', 'TRAINS EMT': 'Y', 'TRAINS AEMT': 'Y', 'TRAINS PARAMEDIC': 'Y', 'ACTIVE': 'Y' }]);
  const ctl9 = tab(TAB.CONTROL, null, [], 1); ctl9.g[4] = ['', 14];
  prodTab(TAB.EVAL, []); tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []); prodTab(TAB.URGENT, []);
  prodTab(TAB.DECISIONS, []); tab('13 AUDIT - EXCEPTION LOG', ['TRAINEE'], []);
  S.PROPS.FORM_IDS = JSON.stringify(forms.map(f => f.id));
  forms.forEach(f => { if (f.form) S.FORMS[f.id] = f.form; });
}
/** Every surface, each on a fresh copy of the world `build` makes. */
function ldRun(build) {
  const r = {};
  build(); r.lost = skillsResponsesNotInLedgerV20_8_();
  build(); r.hc = String(healthCheckV20_2());
  build(); r.xr = String(ingestionExceptionReportV20_1());
  build(); r.rec = String(reconcileIngestionV20_1());
  build(); S.SYSLOG = []; S.SENT = [];
  global.ScriptApp.getProjectTriggers = () => [{ getUniqueId: () => 'TRIG-LD1-DAILY', getHandlerFunction: () => 'dailyChecks',
    getTriggerSourceId: () => '', getEventType: () => 'CLOCK' }];
  r.dailyThrew = '';
  try { dailyChecks({ triggerUid: 'TRIG-LD1-DAILY' }); } catch (e) { r.dailyThrew = String(e); }
  global.ScriptApp.getProjectTriggers = () => [];
  r.notMade = S.SYSLOG.filter(l => l.kind === 'SKILLS LEDGER CHECK NOT MADE');
  r.skillsRows = S.SYSLOG.filter(l => /SKILLS/.test(l.kind)).map(l => l.lvl + ' | ' + l.kind + ' | ' + l.detail);
  r.mail = S.SENT.filter(m => /NOT CHECKED|could not be checked|SKILLS LEDGER/i.test(String(m.subject) + ' ' + String(m.body)));
  r.hcLines = r.hc.split('\n').filter(l => /NOT CHECKED/.test(l));
  return r;
}
const NONE_LINE = 'None. Every received response reached a terminal success state.';
const XR_HEAD = 'NOT IN LEDGER (skills form responses never processed; their evidence is not on ' + TAB.SKILL_EVIDENCE + ')';

// A skills form that cannot be opened, title unknown to the form and to 91.
let ld = ldRun(() => ldWorld([{ id: 'SKF-GONE' }], []));
ok(ld.lost.notChecked && ld.lost.notChecked.length === 1 && ld.lost.notChecked[0].formId === 'SKF-GONE' &&
   /could not be read \(Error: no form\)/.test(ld.lost.notChecked[0].why) && ld.lost.total === 0,
   'skillsResponsesNotInLedgerV20_8_ returns the form it could not read, with the reason');
// Fix round 9b-2 (RV9B-3): a form with no title on record is counted as a stored form that may be a skills form.
ok(ld.hcLines.length === 1 && /^WARN  Skills form responses NOT CHECKED: 1 stored form\(s\) could not be read and have no title on record/.test(ld.hcLines[0]) &&
   /so it may be one of those skills forms, whose responses were then not checked for a row on 91 INGESTION LEDGER: form SKF-GONE — the form could not be read \(Error: no form\)/.test(ld.hcLines[0]),
   'health check: one WARN line with how many forms were not checked and why');
ok(ld.notMade.length === 1 && ld.notMade[0].lvl === 'WARN' && /^1 stored form\(s\) could not be read and have no title on record/.test(ld.notMade[0].detail) &&
   /could not be read \(Error: no form\)/.test(ld.notMade[0].detail) && ld.mail.length === 0 && ld.dailyThrew === '',
   "dailyChecks: one WARN row on 18, 'SKILLS LEDGER CHECK NOT MADE', with the count and the reason, and no mail");
ok(ld.xr.indexOf(XR_HEAD + ' : none found in what was checked\n   NOT CHECKED : 1 stored form(s) could not be read and have no title on record') >= 0 &&
   ld.xr.indexOf(NONE_LINE) < 0 && /\nNone found in what was checked: every ledger row reached a terminal success state\. Not every received response was checked: see NOT CHECKED above\.$/.test(ld.xr),
   "exception report: a NOT CHECKED line under NOT IN LEDGER, and no unqualified '" + NONE_LINE + "'");
ok(ld.rec === 'INGESTION RECONCILIATION — READ ONLY\n\nLedger states: \n\n  UNREADABLE form SKF-GONE : Error: no form\n\nNo missing downstream responses detected.',
   'reconcileIngestionV20_1 is unchanged (it already listed the UNREADABLE form)');

// The same form, named by the title 91 holds for it from an earlier response.
ld = ldRun(() => ldWorld([{ id: 'SKF-OLD' }], [ldLedger('SKF-OLD', 'R-OLD', FORM_TITLES.SKILLS_EMT)]));
ok(ld.hcLines.length === 1 && ld.hcLines[0].indexOf(': ' + FORM_TITLES.SKILLS_EMT + ' — the form could not be read (Error: no form)') >= 0 &&
   ld.notMade.length === 1 && ld.notMade[0].detail.indexOf(FORM_TITLES.SKILLS_EMT + ' — the form could not be read') >= 0 &&
   /NOT CHECKED : 1 skills form\(s\)/.test(ld.xr) && ld.xr.indexOf(NONE_LINE) < 0,
   'a form that cannot be opened is named by its title when 91 holds it (from an earlier response)');
// A skills form that opens but whose responses cannot be read.
ld = ldRun(() => ldWorld([{ id: 'SKF-T1', form: ldForm('SKF-T1', FORM_TITLES.SKILLS_EMT, [ldResp], true) }], []));
ok(ld.hcLines.length === 1 && ld.hcLines[0].indexOf(FORM_TITLES.SKILLS_EMT + ' — the form could not be read (Error: synthetic: responses unreadable)') >= 0 &&
   ld.notMade.length === 1 && /NOT CHECKED : /.test(ld.xr) && ld.xr.indexOf(NONE_LINE) < 0,
   'a skills form whose responses cannot be read is not checked, and every surface says so, by title');
// 91 INGESTION LEDGER cannot be read.
ld = ldRun(() => ldWorld([{ id: 'SKF-T1', form: ldForm('SKF-T1', FORM_TITLES.SKILLS_EMT, [ldResp]) }], null));
ok(ld.lost.ledgerOk === false && ld.hcLines.length === 1 &&
   ld.hcLines[0].indexOf('1 skills form(s) could not be checked for responses with no row on ' + TAB.LEDGER + ': ' +
     FORM_TITLES.SKILLS_EMT + ' — ' + TAB.LEDGER + ' could not be read (missing sheet)') >= 0 &&
   ld.notMade.length === 1 && /could not be read \(missing sheet\)/.test(ld.notMade[0].detail),
   '91 unreadable: the health check and dailyChecks say the skills forms could not be checked, and why');
// No skills form configured.
ld = ldRun(() => ldWorld([{ id: 'HOF-1', form: ldForm('HOF-1', FORM_TITLES.HANDOVER, []) }], []));
ok(ld.lost.notConfigured === true && ld.hcLines.length === 1 && /NOT CHECKED: no skills form is configured/.test(ld.hcLines[0]) &&
   ld.notMade.length === 1 && /^no skills form is configured/.test(ld.notMade[0].detail) &&
   /NOT CHECKED : no skills form is configured/.test(ld.xr) && ld.xr.indexOf(NONE_LINE) < 0,
   'no skills form configured: said on all three surfaces, never read as nothing missing');
// A lost response on one form and another form not checked: both are said.
ld = ldRun(() => ldWorld([{ id: 'SKF-T1', form: ldForm('SKF-T1', FORM_TITLES.SKILLS_EMT, [ldResp]) }, { id: 'SKF-GONE' }], []));
ok(ld.lost.total === 1 && ld.hcLines.length === 1 && /1 skills form response\(s\) have no row on 91 INGESTION LEDGER/.test(ld.hc) &&
   ld.skillsRows.length === 2 && ld.notMade.length === 1 &&
   ld.xr.indexOf(XR_HEAD + ' : 1\n   ' + FORM_TITLES.SKILLS_EMT + ' | response R-SYN-LD1-A') >= 0 &&
   /replayResponseV20_1\("SKF-T1","R-SYN-LD1-A"\)\n   NOT CHECKED : 1 stored form\(s\) could not be read and have no title on record/.test(ld.xr),
   'a response found missing and a form not checked are both reported (one NOT PROCESSED row, one NOT MADE row)');

// Controls: every skills form readable. The output is the 4e4823a output, byte for byte.
ld = ldRun(() => ldWorld([{ id: 'SKF-T1', form: ldForm('SKF-T1', FORM_TITLES.SKILLS_EMT, [ldResp]) }],
  [ldLedger('SKF-T1', 'R-SYN-LD1-A', FORM_TITLES.SKILLS_EMT)]));
ok(ld.xr === 'INGESTION EXCEPTIONS\n\n' + NONE_LINE && ld.hcLines.length === 0 && ld.skillsRows.length === 0,
   'control: a readable skills form with its response processed: the report still closes with the same line, nothing else is said');
ok(Array.isArray(ld.lost.notChecked) && ld.lost.notChecked.length === 0 && ld.lost.notConfigured === false &&
   typeof skillsLedgerNotCheckedV20_8_ === 'function' && skillsLedgerNotCheckedV20_8_(ld.lost) === '',
   'and the check itself reports every skills form checked (nothing NOT CHECKED, a skills form configured)');
ld = ldRun(() => ldWorld([{ id: 'SKF-T1', form: ldForm('SKF-T1', FORM_TITLES.SKILLS_EMT, [ldResp]) }], []));
ok(ld.xr === 'INGESTION EXCEPTIONS\n\n' + XR_HEAD + ' : 1\n   ' + FORM_TITLES.SKILLS_EMT +
     ' | response R-SYN-LD1-A  → replayResponseV20_1("SKF-T1","R-SYN-LD1-A")' &&
   ld.hcLines.length === 0 && ld.skillsRows.length === 1 && /^WARN \| SKILLS RESPONSES NOT PROCESSED \| 1 skills form response/.test(ld.skillsRows[0]),
   'control: a readable skills form with a lost response is reported exactly as on 4e4823a');
ld = ldRun(() => ldWorld([{ id: 'SKF-C', form: ldForm('SKF-C', FORM_TITLES.SKILLS_COMBINED, []) },
  { id: 'SKF-E', form: ldForm('SKF-E', FORM_TITLES.SKILLS_EMT, []) }, { id: 'SKF-A', form: ldForm('SKF-A', FORM_TITLES.SKILLS_AEMT, []) },
  { id: 'SKF-P', form: ldForm('SKF-P', FORM_TITLES.SKILLS_PMD, []) }, { id: 'HOF-1', form: ldForm('HOF-1', FORM_TITLES.HANDOVER, []) },
  { id: 'HUB-GONE' }], []));
ok(ld.xr === 'INGESTION EXCEPTIONS\n\n' + NONE_LINE && ld.hcLines.length === 0 && ld.skillsRows.length === 0 &&
   /UNREADABLE form HUB-GONE/.test(ld.rec),
   'control: every skills title has a readable form, so a form that cannot be opened is not taken for a skills form (output unchanged)');

// ---------------------------------------------------------------- //
section('9b-2 RV9B-1  the migration tags a row only when the single writer records it, whatever the refusal');
// ---------------------------------------------------------------- //
// On 4e4823a (and on round 9b) applyStrandedDecisionsV20_1 wrote '  [migrated v20.1]' to the 20 reason
// before the single writer ran its other checks (authority, evidence gate, dates), so a row refused for any
// of them kept a tag that read as migrated when it was not. The tag is now written by the single writer,
// under its lock, once every check has passed, and only while the row still holds the request read.
const Q20 = h => F.PROD_HEADERS[TAB.SKILL_VALIDATION].indexOf(h);
const NOT_TAGGED_9B2 = ' Nothing written; its reason on ' + TAB.SKILL_VALIDATION + ' was left as it was, not tagged [migrated v20.1].';
function refusedUntagged9b2(label, decision, reason, readiness, change, expectRe) {
  signWorld(decision, reason, readiness);
  if (change) change(S.SHEETS[TAB.SKILL_VALIDATION].g[4]);
  S.SYSLOG = [];
  const out = String(applyStrandedDecisionsV20_1('RECORD STRANDED'));
  const row5 = out.split('\n').filter(l => /^Row 5 /.test(l))[0] || '';
  ok(signed().length === 0 && q20('Reason for the decision') === reason && q20('RECORD STATUS') === 'OPEN' &&
     expectRe.test(row5) && row5.slice(-NOT_TAGGED_9B2.length) === NOT_TAGGED_9B2 &&
     S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && l.detail === 'REQ-SYN-T4 | ' + row5),
     'stranded migration, ' + label + ': nothing written to 21, the 20 reason left exactly as typed (no tag, still OPEN), ' +
     'and the run says so for that row' + (row5 ? '' : ' -- ' + out.slice(0, 300)));
}
refusedUntagged9b2('evidence gate (an Approve on an IN PROGRESS skill with no override marker)', 'Approve sign-off',
  'Observed directly on two calls.', 'IN PROGRESS', null, /^Row 5 NOT recorded: evidence gate: this skill reads "IN PROGRESS"/);
refusedUntagged9b2('authority (the acting account is not a decision-maker)', 'Approve sign-off', 'Observed directly on two calls.',
  'READY FOR VALIDATION', () => { S.ACTIVE = S.EFFECTIVE = 'syn.nobody@example.invalid'; }, /^Row 5 NOT recorded: authority check failed: /);
refusedUntagged9b2('a DECISION DATE in the future', 'Approve sign-off', 'Observed directly on two calls.', 'READY FOR VALIDATION',
  r => { r[Q20('DECISION DATE')] = new Date(Date.now() + 5 * 86400e3); }, /^Row 5 NOT recorded: DECISION DATE is in the future\./);
refusedUntagged9b2('an unreadable DECISION DATE', 'Revoke sign-off', 'Re-checked on a ride-along; still unsafe.', 'READY FOR VALIDATION',
  r => { r[Q20('DECISION DATE')] = 'not a date'; }, /^Row 5 NOT recorded: DECISION DATE is empty or unreadable\./);
refusedUntagged9b2('EXPIRATION before DECISION DATE', 'Approve sign-off', 'Observed directly on two calls.', 'READY FOR VALIDATION',
  r => { r[Q20('EXPIRATION')] = F.daysAgo(5); }, /^Row 5 NOT recorded: EXPIRATION is before DECISION DATE\./);
// RV9B-6: the refusal names every problem the single writer finds, the reason among them, in one run.
refusedUntagged9b2('a one-letter reason and an unauthorized account together', 'Revoke sign-off', 'x', 'READY FOR VALIDATION',
  () => { S.ACTIVE = S.EFFECTIVE = 'syn.nobody@example.invalid'; },
  /^Row 5 NOT recorded: the reason needs at least 8 letters or digits.*; authority check failed: /);
// A busy single-writer lock: the row fails, and it is left untagged (on 4e4823a the tag was already written).
{
  signWorld('Revoke sign-off', 'Re-checked on a ride-along; still unsafe.', 'READY FOR VALIDATION');
  const w9 = withScriptLockV20_1_;
  withScriptLockV20_1_ = function (l, ms, fn) {
    if (l === 'recordDecision') throw new Error('Could not obtain the script lock for "recordDecision" within 30000 ms.');
    return w9(l, ms, fn);
  };
  let out = '';
  try { out = String(applyStrandedDecisionsV20_1('RECORD STRANDED')); } finally { withScriptLockV20_1_ = w9; }
  ok(signed().length === 0 && q20('Reason for the decision') === 'Re-checked on a ride-along; still unsafe.' && q20('RECORD STATUS') === 'OPEN' &&
     out.indexOf('row 5 FAILED: Error: Could not obtain the script lock for "recordDecision" within 30000 ms.') >= 0,
     'a busy record lock fails the row and leaves its reason untagged');
}
// TR34 for the tag in its new place: the queue moves between the migration's read and the single writer's lock.
{
  signWorld('Revoke sign-off', 'Re-checked on a ride-along; still unsafe.', 'READY FOR VALIDATION');
  const w9 = withScriptLockV20_1_;
  let moved = false;
  withScriptLockV20_1_ = function (l, ms, fn) {
    if (l === 'recordDecision' && !moved) { moved = true; S.SHEETS[TAB.SKILL_VALIDATION].g[4][Q20('REQUEST ID')] = 'REQ-SYN-OTHER'; }
    return w9(l, ms, fn);
  };
  let out = '';
  try { out = String(applyStrandedDecisionsV20_1('RECORD STRANDED')); } finally { withScriptLockV20_1_ = w9; }
  ok(moved && signed().length === 0 && q20('Reason for the decision') === 'Re-checked on a ride-along; still unsafe.' &&
     out.indexOf('Row 5 NOT recorded: request REQ-SYN-T4 is no longer on that row.' + NOT_TAGGED_9B2 + ' Run this again.') >= 0,
     'a request that moves off its row before the record is neither recorded nor tagged (the row now holds another request)');
}
// Controls, the same on 4e4823a: a recorded row carries the tag exactly as before; an exact duplicate is tagged and corrected.
signWorld('Revoke sign-off', '  Re-checked on a ride-along; still unsafe.  ', 'READY FOR VALIDATION');
let out9b2 = String(applyStrandedDecisionsV20_1('RECORD STRANDED'));
ok(signed().length === 1 && signed()[0][RC('Reason given')] === 'Re-checked on a ride-along; still unsafe.    [migrated v20.1]' &&
   q20('Reason for the decision') === '  Re-checked on a ride-along; still unsafe.    [migrated v20.1]' && q20('RECORD STATUS') === 'REVOKED' &&
   /Recorded SD-/.test(out9b2), 'control: a recorded row\'s 20 cell and 21 reason carry the tag exactly as the migration wrote them before');
signWorld('Revoke sign-off', 'Re-checked on a ride-along; still unsafe.', 'READY FOR VALIDATION');
prodTab(TAB.SKILL_SIGNOFF, [{ 'DECISION ID': 'SD-SYN-DUP', 'TIMESTAMP': F.daysAgo(1), 'TRAINEE': 'Syn Medic Rowan', 'SKILL ID': 'SYN-04',
  'SKILL': 'Synthetic skill', 'DECISION': 'Revoke sign-off', 'DECIDED BY': 'Staging Medical Director', 'DECISION DATE': F.daysAgo(1),
  'Reason given': 'Re-checked on a ride-along; still unsafe.  [migrated v20.1]', 'REQUEST ID': 'REQ-SYN-T4' }]);
out9b2 = String(applyStrandedDecisionsV20_1('RECORD STRANDED'));
ok(signed().length === 1 && /this exact decision is already recorded \(SD-SYN-DUP\)\. Status corrected; no duplicate written\./.test(out9b2) &&
   q20('Reason for the decision') === 'Re-checked on a ride-along; still unsafe.  [migrated v20.1]' && q20('RECORD STATUS') === 'REVOKED',
   'control: a row whose exact decision is already on 21 is tagged and its status corrected, as before');
ok(String(recordDecisionForRowV20_1_).indexOf('migrate') > 0 && recordDecisionForRowV20_1_.length === 3,
   'the single writer takes the migration\'s request as a third argument; its other callers pass none and are unchanged');

// ---------------------------------------------------------------- //
section('9b-2 RV9B-6  a reason that is only a tracker tag is refused with words that say the tag is not counted');
// ---------------------------------------------------------------- //
out9b2 = strandedRun9b('Revoke sign-off', '   [migrated v20.1]', 'READY FOR VALIDATION');
ok(signed().length === 0 && q20('Reason for the decision') === '   [migrated v20.1]' &&
   out9b2.indexOf('Row 5 NOT recorded: ' + signoffReasonProblemV20_8_('') + '; the tracker\'s own tag [migrated v20.1] is not the ' +
     'decider\'s words and is not counted. Nothing written; its reason on ' + TAB.SKILL_VALIDATION + ' was left as it was.') >= 0,
   'stranded migration: a reason of spaces and the tag is refused, the refusal says the tag is not counted, the cell is unchanged');
signWorld('Revoke sign-off', '[migrated v20.1]', 'READY FOR VALIDATION');
let tick9b2 = String(recordDecisionForRowV20_1_(5));
ok(signed().length === 0 && /^Row 5 NOT recorded: RATIONALE is empty: .*; the tracker's own tag \[migrated v20\.1\] is not the decider's words and is not counted\.$/.test(tick9b2),
   'a RECORD tick on a reason that is only the tag: refused, and the refusal names the tag');
signWorld('Revoke sign-off', 'x [direct entry]', 'READY FOR VALIDATION');
tick9b2 = String(recordDecisionForRowV20_1_(5));
ok(signed().length === 0 && /the tracker's own tag \[direct entry\] is not the decider's words and is not counted\.$/.test(tick9b2),
   'and the same for the [direct entry] tag');
ok(typeof trackerReasonProblemV20_8_ === 'function' && trackerReasonProblemV20_8_('x') === signoffReasonProblemV20_8_('x') &&
   trackerReasonProblemV20_8_('Observed directly on two calls.') === '' &&
   trackerReasonProblemV20_8_('Observed directly on two calls. [direct entry]') === '',
   'trackerReasonProblemV20_8_: without a tag the refusal is the reason standard\'s own words; a real reason with a tag passes');

// ---------------------------------------------------------------- //
section('9b-2 RV9B-2  every pre-check that promises "nothing was written" leaves the tracker\'s tags out, as the single writer does');
// ---------------------------------------------------------------- //
// approvalRationalePromptV20_2_ (guided queue and tab 23 Approve)
signWorld('', '', 'READY FOR VALIDATION');
pu = promptUi('ok [migrated v20.1]');
ok(approvalRationalePromptV20_2_(pu.ui, 'Syn Medic Rowan — Synthetic skill', 'Syn Medic Rowan', 'SYN-04') === '' &&
   pu.log.alerts.some(a => /Not recorded: the reason needs at least 8 letters or digits/.test(a) && /\[migrated v20\.1\] is not the decider's words/.test(a)),
   'the approval prompt refuses "ok [migrated v20.1]" before anything is drafted, and says the tag is not counted');
pu = promptUi('Observed directly on two calls.');
ok(approvalRationalePromptV20_2_(pu.ui, 'Syn Medic Rowan — Synthetic skill', 'Syn Medic Rowan', 'SYN-04') === 'Observed directly on two calls.',
   'control: a real reason is returned unchanged');
// workMyQueueV20_1 Return
signWorld('', '', 'IN PROGRESS');
qlog = seqUi(['R', 'ok [direct entry]']);
workMyQueueV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(signed().length === 0 && !String(QV('DECISION') || '') && !String(QV('DECIDED BY') || '') && !String(QV('Reason for the decision') || '') &&
   QV('RECORD STATUS') === 'OPEN' && qlog.alerts.some(a => /SKIPPED: the reason needs at least 8 letters or digits/.test(a)),
   '"Work my queue": a Return reason "ok [direct entry]" is skipped before a draft is written (no draft left on the row)');
// approveTraineeOnViewV20_1 (tab 23) Return
signWorld('', '', 'IN PROGRESS');
tab(TAB.TRAINEE_SKILLS, [], []); S.SHEETS[TAB.TRAINEE_SKILLS].g[3] = ['', '', 'Syn Medic Rowan'];
qlog = seqUi(['R', 'ok [migrated v20.1]']);
approveTraineeOnViewV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(signed().length === 0 && !String(QV('DECISION') || '') && !String(QV('Reason for the decision') || '') && QV('RECORD STATUS') === 'OPEN' &&
   qlog.alerts.some(a => /SKIPPED: the reason needs at least 8 letters or digits/.test(a)),
   'tab 23: a Return reason "ok [migrated v20.1]" is skipped before a draft is written, and nothing reaches 21');
signWorld('', '', 'IN PROGRESS');
tab(TAB.TRAINEE_SKILLS, [], []); S.SHEETS[TAB.TRAINEE_SKILLS].g[3] = ['', '', 'Syn Medic Rowan'];
qlog = seqUi(['R', 'Needs two more supervised attempts on the road.']);
approveTraineeOnViewV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(signed().length === 1 && signed()[0][RC('DECISION')] === 'Return for more evidence', 'control: tab 23 still records a Return with a real reason');
// recordSkillDirectV20_1 (a witnessed skill)
const CAT_H9 = ['SKILL ID', 'DOMAIN', 'SKILL', 'EMT', 'AEMT', 'PARAMEDIC', 'ACTIVE', 'CONTEXT', 'MIN SUCCESS', 'MIN INDEPENDENT',
  'MIN DATES', 'MIN FTOS', 'AUTHORITY', 'STANDARD', 'EFFECTIVE', 'RETIRE', 'STATUS'];
const SKILLS_H9 = ['TRAINEE', 'SKILL', 'DOMAIN', 'LEVEL', 'EVENTS', 'SUCCESSFUL', 'READINESS', 'SIGN-OFF', 'EXPIRATION', 'SKILL ID',
  'I REPS', 'LAST EVENT', 'DISTINCT DATES', 'DISTINCT FTOS'];
function witnessed9b2(reason) {
  F.reset();
  S.ACTIVE = S.EFFECTIVE = String(CONFIG.TCO_EMAIL); S.UI = true;
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Ok', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active', 'Phase started': F.daysAgo(30) }]);
  tab(TAB.CATALOG, CAT_H9, [['SYN-A', 'Assessment', 'Synthetic Skill A', 'Y', 'Y', 'Y', 'Y', '', 3, 1, 2, 1, '', '', '', '', 'APPROVED']]);
  prodTab(TAB.SKILL_VALIDATION, []); prodTab(TAB.SKILL_SIGNOFF, []); prodTab(TAB.SKILL_EVIDENCE, []);
  tab(TAB.SKILLS, SKILLS_H9, [['Syn Trainee Ok', 'Synthetic Skill A', 'Assessment', 'EMT', 3, 3, 'READY FOR VALIDATION', '', '', 'SYN-A', 1, '', 3, 2]]);
  const proto = Object.getPrototypeOf(S.SHEETS[TAB.SKILLS]);
  ['setHiddenGridlines', 'setFrozenColumns', 'setColumnWidth', 'setColumnWidths', 'setRowHeight', 'setRowHeights', 'setTabColor']
    .forEach(m => { if (!proto[m]) proto[m] = function () { return this; }; });
  // every alert is answered OK (the confirm step asks OK / CANCEL); the four prompts answer in turn
  const log = { alerts: [] }, answers = ['Syn Trainee Ok', 'SYN-A', '', reason];
  SpreadsheetApp.getUi = () => ({ ButtonSet: { YES_NO: 'BS_YES_NO', OK_CANCEL: 'BS_OK_CANCEL', OK: 'BS_OK' },
    Button: { YES: 'YES', NO: 'NO', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { log.alerts.push(Array.prototype.slice.call(arguments).filter(x => typeof x === 'string' && !/^BS_/.test(x)).join(' :: '));
      return 'OK'; },
    prompt: function () { const a = answers.shift();
      return { getSelectedButton: () => (a === undefined ? 'CANCEL' : 'OK'), getResponseText: () => a || '' }; } });
  let threw = '';
  try { recordSkillDirectV20_1(); } catch (e) { threw = String(e); }
  SpreadsheetApp.getUi = realGetUi; S.UI = false;
  return { log, threw, v20: nonblank(TAB.SKILL_VALIDATION), s21: nonblank(TAB.SKILL_SIGNOFF) };
}
let w9b2 = witnessed9b2('ok [migrated v20.1]');
ok(w9b2.threw === '' && w9b2.v20.length === 0 && w9b2.s21.length === 0 &&
   w9b2.log.alerts.some(a => /^Not recorded: the reason needs at least 8 letters or digits.*\[migrated v20\.1\] is not the decider's words.*\n\nNothing was written\.$/.test(a)),
   'a witnessed skill with the reason "ok [migrated v20.1]": refused before anything is written (no OPEN row left on 20, nothing on 21)' +
   (w9b2.threw ? ' -- ' + w9b2.threw : ''));
w9b2 = witnessed9b2('ok [direct entry]');
ok(w9b2.threw === '' && w9b2.v20.length === 0 && w9b2.s21.length === 0 && w9b2.log.alerts.some(a => /^Not recorded: /.test(a)),
   'and with "ok [direct entry]": no OPEN row is left on 20');
w9b2 = witnessed9b2('Watched the whole assessment');
ok(w9b2.v20.length === 1 && w9b2.s21.length === 1 &&
   w9b2.s21[0][RC('Reason given')] === 'Watched the whole assessment [direct entry]', 'control: a witnessed skill with a real reason is recorded, tagged as before');

// ---------------------------------------------------------------- //
section('9b-2 RV9B-5  the stranded preview does not propose recording a row whose reason apply refuses');
// ---------------------------------------------------------------- //
signWorld('Revoke sign-off', 'x', 'READY FOR VALIDATION');
let prev9b2 = String(previewStrandedDecisionsV20_1());
ok(prev9b2.indexOf('   proposed: NONE — apply refuses this reason (FLAG below); the row is left as it is, not recorded\n   FLAG: REASON REFUSED : ') >= 0 &&
   prev9b2.indexOf('proposed: record with the ORIGINAL decider') < 0 &&
   prev9b2.indexOf('\n1 stranded decision(s), 1 of them with a reason apply refuses (REASON REFUSED above: apply does not record or tag those). ' +
     'Apply with applyStrandedDecisionsV20_1("RECORD STRANDED")') >= 0,
   'a refused reason: the proposed line says NONE, and the closing count says how many apply will refuse');
signWorld('Revoke sign-off', 'Re-checked on a ride-along; still unsafe.', 'READY FOR VALIDATION');
prev9b2 = String(previewStrandedDecisionsV20_1());
ok(prev9b2.indexOf('   proposed: record with the ORIGINAL decider, date, and rationale, annotated "migrated v20.1"') >= 0 &&
   /\n1 stranded decision\(s\)\. Apply with applyStrandedDecisionsV20_1\("RECORD STRANDED"\) — rows flagged for a closed trainee are SKIPPED unless the second argument is "INCLUDE CLOSED" after Division Chief confirmation\.$/.test(prev9b2),
   'control: a real reason is proposed and counted exactly as before');

// ---------------------------------------------------------------- //
section('9b-2 RV9B-3  a form with no title on record is never counted as a skills form');
// ---------------------------------------------------------------- //
// Round 9b took a form that cannot be read and has no title on record for a skills form, and counted it as one:
// "1 skills form(s) could not be checked: a stored form whose title could not be read (...; it may be a skills form)",
// and with the whole estate unreadable the count could pass the four skills forms. It is now counted as a stored
// form that may be one, named with the skills titles that have no other stored form.
const SK4 = [FORM_TITLES.SKILLS_COMBINED, FORM_TITLES.SKILLS_EMT, FORM_TITLES.SKILLS_AEMT, FORM_TITLES.SKILLS_PMD];
ld = ldRun(() => ldWorld([{ id: 'SKF-E', form: ldForm('SKF-E', FORM_TITLES.SKILLS_EMT, []) }, { id: 'SKF-A', form: ldForm('SKF-A', FORM_TITLES.SKILLS_AEMT, []) },
  { id: 'SKF-P', form: ldForm('SKF-P', FORM_TITLES.SKILLS_PMD, []) }, { id: 'HOF-1', form: ldForm('HOF-1', FORM_TITLES.HANDOVER, []) }, { id: 'F-GONE' }], []));
const MAYBE1 = '1 stored form(s) could not be read and have no title on record (from the form or on ' + TAB.LEDGER + '), and no other stored form has ' +
  'the title ' + FORM_TITLES.SKILLS_COMBINED + ', so it may be that skills form, whose responses were then not checked for a row on ' + TAB.LEDGER +
  ': form F-GONE — the form could not be read (Error: no form)';
ok(ld.hcLines.length === 1 && ld.hcLines[0] === 'WARN  Skills form responses NOT CHECKED: ' + MAYBE1 + '. So this check cannot say that no skills ' +
     'response is missing; reconcileIngestionV20_1 lists every stored form.' &&
   ld.notMade.length === 1 && ld.notMade[0].detail.indexOf(MAYBE1 + '. So this run cannot say') === 0 &&
   ld.xr.indexOf('   NOT CHECKED : ' + MAYBE1 + '. reconcileIngestionV20_1 lists every stored form.') >= 0 &&
   !/skills form\(s\) could not be checked/.test(ld.hc + ld.xr + ld.notMade[0].detail),
   'one skills title with no stored form and one form that cannot be read or named: said as a stored form that may be that skills form, never as a skills form');
ld = ldRun(() => ldWorld(['U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'U8', 'U9'].map(id => ({ id })), []));
ok(ld.hcLines.length === 1 && ld.hcLines[0].indexOf('NOT CHECKED: 9 stored form(s) could not be read and have no title on record') >= 0 &&
   ld.hcLines[0].indexOf('no other stored form has any of the titles ' + SK4.join(', ') + ', so one of them may be one of those skills forms') >= 0 &&
   ld.hcLines[0].indexOf('form U1, form U2, form U3, form U4, form U5, form U6, form U7, form U8, form U9 — the form could not be read (Error: no form)') >= 0 &&
   !/\d+ skills form\(s\)/.test(ld.hc + ld.xr) && ld.notMade.length === 1,
   'nine forms that cannot be read: nine stored forms, never "9 skills form(s)" (there are four skills titles)');
ld = ldRun(() => ldWorld([{ id: 'SKF-C', form: ldForm('SKF-C', FORM_TITLES.SKILLS_COMBINED, []) }, { id: 'SKF-OLD' },
  { id: 'SKF-A', form: ldForm('SKF-A', FORM_TITLES.SKILLS_AEMT, []) }, { id: 'SKF-P', form: ldForm('SKF-P', FORM_TITLES.SKILLS_PMD, []) },
  { id: 'F-GONE' }], [ldLedger('SKF-OLD', 'R-OLD', FORM_TITLES.SKILLS_EMT)]));
ok(ld.hcLines.length === 1 && ld.hcLines[0] === 'WARN  Skills form responses NOT CHECKED: 1 skills form(s) could not be checked for responses with no row on ' +
     TAB.LEDGER + ': ' + FORM_TITLES.SKILLS_EMT + ' — the form could not be read (Error: no form). So this check cannot say that no skills ' +
     'response is missing; reconcileIngestionV20_1 lists every stored form.' && ld.lost.notChecked.length === 1,
   'a skills title held by a form 91 names is accounted for: a form with no title on record is then not taken for a skills form');

// ---------------------------------------------------------------- //
section('9b-2 RV9B-4  an empty FORM_IDS is said as such, with where to look');
// ---------------------------------------------------------------- //
[['unset', () => { delete S.PROPS.FORM_IDS; }], ['not valid JSON', () => { S.PROPS.FORM_IDS = '[not json'; }], ['an empty list', () => { S.PROPS.FORM_IDS = '[]'; }]]
  .forEach(([how, set]) => {
    ld = ldRun(() => { ldWorld([], [ldLedger('SKF-E', 'R-OLD', FORM_TITLES.SKILLS_EMT)]); set(); });
    const NONE9 = 'FORM_IDS lists no stored form (it is unset, empty or not valid JSON), so no skills form is configured: no skills form ' +
      'response was checked for a row on ' + TAB.LEDGER;
    ok(ld.lost.formsStored === 0 && ld.hcLines.length === 1 &&
       ld.hc.indexOf('WARN  Skills form responses NOT CHECKED: ' + NONE9 + '. So this check cannot say that no skills response is missing; ' +
         'formEstateReport shows which of the expected forms FORM_IDS lists.\n        run: formEstateReport()') >= 0 &&
       ld.xr.indexOf('   NOT CHECKED : ' + NONE9 + '. formEstateReport shows which of the expected forms FORM_IDS lists.') >= 0 &&
       ld.xr.indexOf('reconcileIngestionV20_1 lists every stored form') < 0 &&
       ld.notMade.length === 1 && ld.notMade[0].detail.indexOf(NONE9 + '.') === 0,
       'FORM_IDS ' + how + ': the WARN line, the NOT CHECKED line and the 18 row say FORM_IDS lists no form, and point to formEstateReport');
  });
ld = ldRun(() => ldWorld([{ id: 'HOF-1', form: ldForm('HOF-1', FORM_TITLES.HANDOVER, []) }], []));
ok(ld.lost.formsStored === 1 && /NOT CHECKED: no skills form is configured \(none of the stored forms is a skills form\)/.test(ld.hcLines[0]) &&
   /reconcileIngestionV20_1 lists every stored form\.$/.test(ld.hcLines[0]),
   'stored forms, none of them a skills form: formsStored counts them, and the wording is round 9b\'s (reconcileIngestionV20_1 lists them)');

F.done();
