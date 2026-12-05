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

F.done();
