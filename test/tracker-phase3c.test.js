// SCEMS v20.8.1 — tracker defects found by the Phase 3c verification.
// Production-shaped headers; synthetic people (invented names, *.invalid
// addresses); mail captured through the TEST-mode helpers, never sent.
//
//   T1  a skills submission that cannot get the script lock leaves a trace,
//       and skills responses with no ledger row are named (read-only)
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

// The menu path keeps its own name prompt.
csh = consoleWorld();
cui = consoleUi(true, 'Syn Trainee Bravo');
const menuOut = String(closeTraineeV20_1());
SpreadsheetApp.getUi = realGetUi;
ok(cui.prompts.length === 1 && /^Closed Syn Trainee Bravo\./.test(menuOut) &&
   JSON.stringify(archived()) === '["Syn Trainee Bravo"]' && released().length === 0,
   'the menu (Close / release a trainee) still asks for the name and closes the one typed');

F.done();
