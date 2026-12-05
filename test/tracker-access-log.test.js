// SCEMS v20.8 — an editor-only refusal is on 93 ACCESS LOG too (D13, R2).
//
// R2: every grant and every denial goes to 93 ACCESS LOG. The role gate
// (requireActorV20_2_) always did that. editorOnlyV20_8_ — the guard on every
// admin runner a web-app visitor could otherwise reach through
// google.script.run — wrote its refusal only to 18 SYSTEM LOG. It now also
// appends one denial row to 93 ACCESS LOG, in the same shape as the role
// gate's denials, and keeps its 18 SYSTEM LOG row.
//
// Phase 3b A1: the decision-recording authority check behind the RECORD
// checkbox (deciderAuthorityV20_1_) writes one 93 row for each grant and each
// denial, KIND RECORD SIGN-OFF DECISION. Who may record is unchanged.
//
// Phase 3b A2: an allowed editor-only call writes one AUTHORIZED YES row in
// the refusal's shape, and no scheduled job or trigger path reaches an
// editor-only entry point, so none writes such a row per run.
//
// Synthetic accounts only (@example.invalid). Nothing is sent.
//   node test/tracker-access-log.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, prodTab } = F;
F.install();
eval(F.code());

const OWNER = 'owner@example.invalid', VISITOR = 'visitor@example.invalid';
function world(withAccessTab) {
  F.reset();
  prodTab(TAB.LOG, []);
  if (withAccessTab) F.tab(TAB.ACCESS, ACCESS_HEADERS_V20_1, []);
  prodTab('90 PERSON REGISTRY', []);
  prodTab('22 FTO ROSTER', []);
}
const SYS = () => S.SHEETS[TAB.LOG].g.slice(4).filter(r => r && r[2]);
const ACC = () => (S.SHEETS[TAB.ACCESS] ? S.SHEETS[TAB.ACCESS].g.slice(4).filter(r => r && r[0]) : []);
const H = ACCESS_HEADERS_V20_1;
const cell = (row, h) => row[H.indexOf(h)];

// ---------------------------------------------------------------- //
section('A named web-app visitor calls an editor-only runner');
// ---------------------------------------------------------------- //
world(true);
S.ACTIVE = VISITOR; S.EFFECTIVE = OWNER; S.UI = false;     // web app executing as the owner
let out = String(setOperatorAccountV20_2('attacker@example.invalid'));
ok(/^REFUSED : setOperatorAccountV20_2/.test(out) && S.PROPS[OPERATOR_PROP_V20_2] === undefined,
   'refused, and nothing is stored');
ok(SYS().filter(r => r[2] === 'EDITOR-ONLY ACTION REFUSED' && /setOperatorAccountV20_2/.test(r[3])).length === 1,
   'the 18 SYSTEM LOG row is kept (EDITOR-ONLY ACTION REFUSED, naming the function)');
let acc = ACC();
ok(acc.length === 1, 'one row on 93 ACCESS LOG (got ' + acc.length + ')');
ok(acc.length === 1 && /^AC/.test(String(cell(acc[0], 'ACCESS ID'))) && cell(acc[0], 'TIMESTAMP') instanceof Date &&
   cell(acc[0], 'AUTHORIZED') === 'NO' && cell(acc[0], 'REQUESTED BY') === VISITOR &&
   cell(acc[0], 'VERIFIED EMAIL') === VISITOR,
   'the row has the shape of every other denial there: an AC id, a timestamp, AUTHORIZED NO, who asked');
ok(acc.length === 1 && cell(acc[0], 'KIND') === 'EDITOR-ONLY ACTION' &&
   /^setOperatorAccountV20_2 \| /.test(String(cell(acc[0], 'DETAIL'))) &&
   /no spreadsheet UI, no trigger/.test(String(cell(acc[0], 'DETAIL'))),
   'KIND names the refusal and DETAIL names the function and why');

// ---------------------------------------------------------------- //
section('An unnamed visitor (consumer account, or not signed in)');
// ---------------------------------------------------------------- //
world(true);
S.ACTIVE = ''; S.EFFECTIVE = OWNER; S.UI = false;
out = String(goLive());
acc = ACC();
ok(/^REFUSED : goLive/.test(out) && S.PROPS[LIVE_FLAG_KEY] === undefined, 'goLive refused; delivery mode unchanged');
ok(acc.length === 1 && cell(acc[0], 'REQUESTED BY') === '(unidentified)' && cell(acc[0], 'VERIFIED EMAIL') === '(none)' &&
   cell(acc[0], 'AUTHORIZED') === 'NO' && /^goLive \| /.test(String(cell(acc[0], 'DETAIL'))),
   'logged on 93 as (unidentified) / (none), exactly as the role gate logs an unnamed caller');
ok(SYS().some(r => r[2] === 'EDITOR-ONLY ACTION REFUSED'), 'and on 18 SYSTEM LOG');

// ---------------------------------------------------------------- //
section('The access log is not there yet (before migration)');
// ---------------------------------------------------------------- //
world(false);
S.ACTIVE = VISITOR; S.EFFECTIVE = OWNER; S.UI = false;
let threw = '';
try { out = String(versionReportV20_1()); } catch (e) { threw = String(e); }
ok(!threw && /^REFUSED : versionReportV20_1/.test(out), 'the refusal is still returned, nothing throws');
ok(SYS().some(r => r[2] === 'EDITOR-ONLY ACTION REFUSED'), 'and 18 SYSTEM LOG still holds it');
ok(!S.SHEETS[TAB.ACCESS], 'the access log tab is not created by a refusal');

// ---------------------------------------------------------------- //
section('A2  an allowed editor-only call writes one AUTHORIZED YES row, in the refusal\'s shape');
// ---------------------------------------------------------------- //
// Phase 3b verifier v1: allowed editor-only runs wrote no 93 row (0 of 121). R2 asks for every grant.
const EO_ROWS = () => ACC().filter(r => cell(r, 'KIND') === 'EDITOR-ONLY ACTION');
world(true);
S.ACTIVE = OWNER; S.EFFECTIVE = OWNER; S.UI = false;           // the owner in the script editor
let eo = editorOnlyV20_8_('versionReportV20_1');
acc = ACC();
ok(eo === '' && acc.length === 1 && cell(acc[0], 'KIND') === 'EDITOR-ONLY ACTION' && cell(acc[0], 'AUTHORIZED') === 'YES' &&
   cell(acc[0], 'REQUESTED BY') === OWNER && cell(acc[0], 'VERIFIED EMAIL') === OWNER &&
   /^AC/.test(String(cell(acc[0], 'ACCESS ID'))) && cell(acc[0], 'TIMESTAMP') instanceof Date,
   'the owner in the editor: allowed, and exactly one 93 row, KIND EDITOR-ONLY ACTION, AUTHORIZED YES (got ' + acc.length + ')');
ok(acc.length === 1 && String(cell(acc[0], 'DETAIL')) === 'versionReportV20_1 | active ' + OWNER +
   ' | effective set | allowed: the account the script runs as (the owner in the script editor)',
   'DETAIL names the function, who was active, and why it was allowed (as a refusal names why not)');
ok(SYS().length === 0, 'and no 18 SYSTEM LOG row (a grant is a 93 row only; refusals keep their 18 row)');
world(true);
S.ACTIVE = ''; S.EFFECTIVE = OWNER; S.UI = true;               // a menu click in the spreadsheet, consumer account
eo = editorOnlyV20_8_('versionReportV20_1');
acc = ACC();
ok(eo === '' && acc.length === 1 && cell(acc[0], 'AUTHORIZED') === 'YES' && cell(acc[0], 'REQUESTED BY') === '(unidentified)' &&
   cell(acc[0], 'VERIFIED EMAIL') === '(none)' &&
   String(cell(acc[0], 'DETAIL')) === 'versionReportV20_1 | active (none) | effective set | allowed: spreadsheet menu or dialog',
   'a spreadsheet menu click (no active user): one YES row, (unidentified) / (none), allowed by the spreadsheet UI');
world(true);
S.ACTIVE = ''; S.EFFECTIVE = OWNER; S.UI = false;
TRIGGER_CONTEXT_V20_8_ = 'onSheetEdit';
try { eo = editorOnlyV20_8_('versionReportV20_1'); } finally { TRIGGER_CONTEXT_V20_8_ = ''; }
acc = ACC();
ok(eo === '' && acc.length === 1 && cell(acc[0], 'AUTHORIZED') === 'YES' && / \| allowed: trigger onSheetEdit$/.test(String(cell(acc[0], 'DETAIL'))),
   'inside a genuine trigger execution (if a trigger path ever reached one): one YES row saying so');
world(true);
S.ACTIVE = OWNER; S.EFFECTIVE = OWNER; S.UI = false;
out = String(versionReportV20_1());
acc = ACC();
ok(!/^REFUSED/.test(out) && acc.length === 1 && EO_ROWS().length === 1 && /^versionReportV20_1 \| /.test(String(cell(acc[0], 'DETAIL'))),
   'end to end: versionReportV20_1 run by the owner writes exactly one 93 row, naming it');
world(false);
S.ACTIVE = OWNER; S.EFFECTIVE = OWNER; S.UI = false;
threw = '';
try { eo = editorOnlyV20_8_('versionReportV20_1'); } catch (e) { threw = String(e); }
ok(!threw && eo === '' && !S.SHEETS[TAB.ACCESS], 'with no access log yet (before migration): still allowed, nothing throws, no tab is created');

// ---------------------------------------------------------------- //
section('A2  no scheduled job and no trigger path writes an editor-only row per run');
// ---------------------------------------------------------------- //
// Static: from every installable-trigger handler, onOpen and doGet, no function that calls editorOnlyV20_8_ is
// reachable except the two trigger checks (which call it only for an event that is not genuine). The edit trigger
// calls the private bodies refreshDropdownsV20_8_, tidyForOperationsV20_8_, buildTraineeConsoleV20_8_ and
// buildTraineeFileV20_8_. String-stripped call graph, as tracker-web-surface.test.js builds it.
{
  const SRC = F.code();
  const stripped = SRC.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/mg, '$1')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''").replace(/"(?:\\.|[^"\\\n])*"/g, '""');
  const bodies = {};
  { const re = /^function ([A-Za-z0-9_$]+)\s*\(/mg; let m; const pos = [];
    while ((m = re.exec(stripped))) pos.push([m[1], m.index]);
    pos.forEach((p, i) => { bodies[p[0]] = stripped.slice(p[1], i + 1 < pos.length ? pos[i + 1][1] : stripped.length).replace(/^function [^(]*/, ''); }); }
  const names = Object.keys(bodies);
  const memo = {};
  const callees = n => memo[n] || (memo[n] = names.filter(k => k !== n && new RegExp('\\b' + k.replace(/\$/g, '\\$') + '\\b').test(bodies[n])));
  const roots = [...new Set(MANAGED_TRIGGER_HANDLERS.concat(formBoundTriggerPlanV20_2_().map(p => p.handler), ['onOpen', 'doGet']))];
  const GUARDS = ['clockTriggerOnlyV20_8_', 'eventTriggerOnlyV20_8_'];
  const reach = new Set(), stack = roots.slice();
  while (stack.length) { const n = stack.pop(); if (reach.has(n) || GUARDS.indexOf(n) >= 0) continue; reach.add(n); callees(n).forEach(c => stack.push(c)); }
  const eoReached = [...reach].filter(n => n !== 'editorOnlyV20_8_' && /editorOnlyV20_8_\(/.test(bodies[n]));
  ok(roots.length === 12 && roots.indexOf('onSheetEdit') >= 0 && roots.indexOf('dailyChecks') >= 0 && roots.indexOf('onHandoverSubmitV19') >= 0,
     'roots: the ' + (roots.length - 2) + ' installable-trigger handlers, onOpen and doGet');
  ok(eoReached.length === 0 && !reach.has('editorOnlyV20_8_'),
     'no editor-only function is reachable from them past their own trigger check (' + reach.size + ' functions reached)' +
     (eoReached.length ? ' -- reached: ' + eoReached.join(', ') : ''));
}
// Dynamic: the edit trigger's ticks that used to run an editor-only entry point.
function tickWorld() {
  world(true);
  S.ACTIVE = String(CONFIG.TCO_EMAIL).trim().toLowerCase(); S.EFFECTIVE = OWNER; S.UI = false;   // an editor, edit trigger
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Medic', 'Level': 'Paramedic', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  F.tab(TAB_CONSOLE_V20_3, CONSOLE_HEADERS_V20_3, [['Syn Medic', 'Paramedic', 'Phase 2']], CONSOLE_FIRST_ROW_V20_3 - 1);
}
function consoleTick(col) {
  const sh = S.SHEETS[TAB_CONSOLE_V20_3];
  const rg = sh.getRange(CONSOLE_FIRST_ROW_V20_3, col); rg.setValue(true);
  return onSheetEdit({ range: rg, value: 'TRUE', oldValue: 'FALSE' });
}
tickWorld();
consoleTick(CONSOLE_COL_V20_3.OPEN);
ok(SYS().some(r => r[2] === 'TRAINEE FILE FAILED') && EO_ROWS().length === 0 && ACC().length === 0,
   'TRAINEES "open file" tick: the file build runs (it fails here: no DocumentApp in this test) and writes no 93 row');
tickWorld();
prodTab(TAB.ARCHIVE, []);
const realGetUi = SpreadsheetApp.getUi;
SpreadsheetApp.getUi = () => ({ alert: () => 'YES', prompt: () => ({ getSelectedButton: () => 'OK', getResponseText: () => 'Syn Medic' }),
  ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK' } });
try { consoleTick(CONSOLE_COL_V20_3.RELEASE); } finally { SpreadsheetApp.getUi = realGetUi; }
acc = ACC();
// v20.8.1 (Phase 3c T3): the tick no longer calls the menu's closeTraineeV20_1
// (which gated a second time and asked for the name again); it closes the
// ticked trainee through closeNamedTraineeV20_8_ after its one CLOSE TRAINEE gate.
ok(SYS().some(r => r[2] === 'TRAINEE CLOSED') && EO_ROWS().length === 0 && acc.length === 1 &&
   acc.every(r => cell(r, 'KIND') === 'CLOSE TRAINEE' && cell(r, 'AUTHORIZED') === 'YES'),
   'TRAINEES "release" tick: the trainee is closed (forms re-scoped through refreshDropdownsV20_8_); 93 holds exactly the one ' +
   'CLOSE TRAINEE role-gate grant and no editor-only row (got ' + acc.length + ')');
tickWorld();
F.tab('HOME', [], []);
S.SHEETS.HOME.getRange(26, 2).setValue(true);
S.PROPS.HOME_NAV = JSON.stringify([['Tidy the tabs', '@TIDY']]);
onSheetEdit({ range: S.SHEETS.HOME.getRange(26, 2), value: 'TRUE' });
ok(SYS().some(r => r[2] === 'OPERATIONAL TAB SET') && ACC().length === 0,
   'HOME "@TIDY" tick: the tabs are tidied and no 93 row is written');
tickWorld();
S.SHEETS[TAB.MASTER].getRange(6, 1).setValue('Syn New');
onSheetEdit({ range: S.SHEETS[TAB.MASTER].getRange(6, 1), value: 'Syn New' });
ok(S.PROPS.ROSTER_SYNC_AT !== undefined && ACC().length === 0,
   'a new name on 01 TRAINEE MASTER: the roster sync runs (dropdowns through refreshDropdownsV20_8_) and no 93 row is written');
// Every scheduled job fired by its own clock trigger, and each form handler given a platform event.
const realTriggers = ScriptApp.getProjectTriggers;
const CLOCK_JOBS = MANAGED_TRIGGER_HANDLERS.filter(h => ['onHubFormSubmit', 'onSheetEdit'].indexOf(h) < 0);
const clockRows = [], byHand = [];
CLOCK_JOBS.forEach(fn => {
  world(true);
  S.ACTIVE = ''; S.EFFECTIVE = OWNER; S.UI = false;
  ScriptApp.getProjectTriggers = () => [{ getUniqueId: () => 'T-' + fn, getHandlerFunction: () => fn }];
  let res;
  try { res = eval(fn)({ triggerUid: 'T-' + fn, authMode: 'FULL' }); } catch (e) { res = 'THREW ' + e.message; }
  if (/^REFUSED/.test(String(res)) || ACC().length || SYS().some(r => /REFUSED/.test(String(r[2])))) clockRows.push(fn + ' ' + ACC().length);
  world(true);
  S.ACTIVE = OWNER; S.EFFECTIVE = OWNER; S.UI = false;              // the owner runs the job by hand in the editor
  ScriptApp.getProjectTriggers = () => [];
  try { eval(fn)(); } catch (e) {}
  const rows = EO_ROWS();
  if (rows.length !== 1 || cell(rows[0], 'AUTHORIZED') !== 'YES' || String(cell(rows[0], 'DETAIL')).indexOf(fn + ' | ') !== 0) byHand.push(fn + ' ' + rows.length);
});
ScriptApp.getProjectTriggers = realTriggers;
ok(CLOCK_JOBS.length === 6 && clockRows.length === 0,
   'each of the 6 scheduled jobs fired by its own clock trigger writes no 93 row' + (clockRows.length ? ' -- wrote: ' + clockRows.join(', ') : ''));
ok(byHand.length === 0, 'and run by hand by the owner, each writes exactly one EDITOR-ONLY ACTION YES row, naming the job' +
   (byHand.length ? ' -- ' + byHand.join(', ') : ''));
const formRows = [];
const fakeResp = { getItemResponses: () => [], getId: () => 'R-SYN', getRespondentEmail: () => '', getTimestamp: () => new Date() };
[['onHubFormSubmit', () => ({ range: F.tab('Form Responses 1', ['Timestamp'], [[new Date()]], 1).getRange(2, 1), values: ['x'] })],
 ['onSkillsGridSubmitV20', () => ({ response: fakeResp, source: {} })],
 ['onHandoverSubmitV19', () => ({ response: fakeResp, source: {} })]].forEach(([fn, evt]) => {
  world(true);
  S.ACTIVE = ''; S.EFFECTIVE = OWNER; S.UI = false;
  try { eval(fn)(evt()); } catch (e) {}
  if (EO_ROWS().length || SYS().some(r => r[2] === 'EDITOR-ONLY ACTION REFUSED')) formRows.push(fn);
});
ok(formRows.length === 0, 'each form handler given a platform event writes no editor-only row' + (formRows.length ? ' -- ' + formRows.join(', ') : ''));

// ---------------------------------------------------------------- //
section('A1  the RECORD checkbox: every grant and every denial of decision-recording authority is on 93');
// ---------------------------------------------------------------- //
// Phase 3b verifier v1: ticking RECORD on 20 SKILL VALIDATION QUEUE (onSheetEdit -> recordDecisionForRowV20_1_ ->
// deciderAuthorityV20_1_) wrote no 93 ACCESS LOG row for a grant or a denial; denials went to 18 SYSTEM LOG only.
// Who may record is NOT changed here: COMMAND (the Chief and the Assistant Chief) still records, as on the deployed
// line. The configured leader addresses are used by reference and never printed.
const FTO_A1 = 'syn.fto@example.invalid', TRAINEE_A1 = 'syn.trainee@example.invalid', STRANGER_A1 = 'stranger@example.invalid';
function recordWorld() {
  world(true);
  prodTab('90 PERSON REGISTRY', [
    { 'PERSON ID': 'SYN-A1-F', 'TYPE': 'FTO', 'DISPLAY NAME': 'Syn Fto', 'NORMALIZED NAME': 'syn fto', EMAIL: FTO_A1, ACTIVE: 'Y' },
    { 'PERSON ID': 'SYN-A1-T', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Medic', 'NORMALIZED NAME': 'syn medic', EMAIL: TRAINEE_A1, ACTIVE: 'Y' }]);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Medic', 'Level': 'Paramedic', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  const yest = F.daysAgo(1);
  prodTab(TAB.SKILL_VALIDATION, [{ 'Ready since': yest, 'TRAINEE': 'Syn Medic', 'SKILL ID': 'SYN-01', 'DOMAIN': 'Synthetic',
    'SKILL': 'Synthetic skill', 'DECISION': 'Return for more evidence', 'DECIDED BY': 'typed name', 'DECISION DATE': yest,
    'Reason for the decision': 'synthetic rationale', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-A1', 'RECORD': false }]);
  prodTab(TAB.SKILL_SIGNOFF, []);
}
const SIGNED = () => S.SHEETS[TAB.SKILL_SIGNOFF].g.slice(4).filter(r => r && r[0]);
function tickRecord() {
  const rg = S.SHEETS[TAB.SKILL_VALIDATION].getRange(5, QUEUE_RECORD_COL_V20_1);
  rg.setValue(true);
  return onSheetEdit({ range: rg, value: 'TRUE', oldValue: 'FALSE' });     // a real edit event carries a Range
}
const A1_CASES = [
  ['the Chief (COMMAND)', () => CONFIG.CHIEF_EMAIL, true, 'COMMAND'],
  ['the Assistant Chief (COMMAND)', () => CONFIG.ACHIEF_EMAIL, true, 'COMMAND'],
  ['the Medical Director', () => CONFIG.MD_EMAIL, true, 'MEDICAL_DIRECTOR'],
  ['the Training Division', () => CONFIG.TCO_EMAIL, true, 'TRAINING_DIVISION'],
  ['a stranger', () => STRANGER_A1, false, ''],
  ['an FTO', () => FTO_A1, false, 'FTO'],
  ['a trainee', () => TRAINEE_A1, false, 'TRAINEE']];
A1_CASES.forEach(([who, email, allowed, roles]) => {
  recordWorld();
  const em = String(email()).trim().toLowerCase();
  S.ACTIVE = em; S.EFFECTIVE = OWNER; S.UI = false;
  tickRecord();
  const a = ACC();
  ok(SIGNED().length === (allowed ? 1 : 0),
     who + ': ' + (allowed ? 'records the decision (who may record is unchanged)' : 'records nothing'));
  ok(a.length === 1 && cell(a[0], 'KIND') === 'RECORD SIGN-OFF DECISION' && cell(a[0], 'AUTHORIZED') === (allowed ? 'YES' : 'NO') &&
     cell(a[0], 'REQUESTED BY') === em && cell(a[0], 'VERIFIED EMAIL') === em && /^AC/.test(String(cell(a[0], 'ACCESS ID'))) &&
     cell(a[0], 'TIMESTAMP') instanceof Date,
     who + ': exactly one 93 ACCESS LOG row, KIND RECORD SIGN-OFF DECISION, AUTHORIZED ' + (allowed ? 'YES' : 'NO') + ' (got ' + a.length + ')');
  ok(a.length === 1 && /^queue row 5 \| REQ-SYN-A1 \| /.test(String(cell(a[0], 'DETAIL'))) &&
     String(cell(a[0], 'DETAIL')).endsWith(' | ' + (allowed ? 'roles' : 'held') + ' [' + roles + '] | identity ACTIVE (verified)'),
     who + ': DETAIL names the queue row and request, the roles ' + (allowed ? '' : 'held ') + '([' + roles + ']) and the identity tier');
  if (!allowed) ok(SYS().some(r => r[2] === 'SKILL DECISION BLOCKED' && /authority check failed/.test(r[3])),
     who + ': the 18 SYSTEM LOG SKILL DECISION BLOCKED row is kept');
});
// The attested tier: a consumer account in the edit trigger (no active user), the script running as the Training Division.
recordWorld();
S.ACTIVE = ''; S.EFFECTIVE = String(CONFIG.TCO_EMAIL).trim().toLowerCase(); S.UI = false;
tickRecord();
let a1 = ACC();
ok(SIGNED().length === 1 && a1.length === 1 && cell(a1[0], 'AUTHORIZED') === 'YES' &&
   / \| identity EFFECTIVE \(attested: /.test(String(cell(a1[0], 'DETAIL'))),
   'an attested identity (EFFECTIVE) that may record: one YES row whose DETAIL says the tier is attested');
// Nothing identifies the caller at all (no active user, no UI, no trigger, no operator).
recordWorld();
S.ACTIVE = ''; S.EFFECTIVE = ''; S.UI = false;
const a1msg = String(recordDecisionForRowV20_1_(5));
a1 = ACC();
ok(SIGNED().length === 0 && /NOT recorded: .*authority check failed/.test(a1msg) && a1.length === 1 &&
   cell(a1[0], 'AUTHORIZED') === 'NO' && cell(a1[0], 'REQUESTED BY') === '(unidentified)' && cell(a1[0], 'VERIFIED EMAIL') === '(none)' &&
   /^queue row 5 \| REQ-SYN-A1 \| no identity at any tier/.test(String(cell(a1[0], 'DETAIL'))),
   'nobody identified: nothing recorded, one NO row logged as (unidentified) / (none), "no identity at any tier"');
// Control: an edit that is not a RECORD tick consults no authority and writes nothing to 93.
recordWorld();
S.ACTIVE = String(CONFIG.TCO_EMAIL).trim().toLowerCase(); S.EFFECTIVE = OWNER; S.UI = false;
onSheetEdit({ range: S.SHEETS[TAB.SKILL_VALIDATION].getRange(5, 11), value: 'x' });
ok(ACC().length === 0 && SIGNED().length === 0, 'control: an edit to another queue cell records nothing and writes no 93 row');

F.done();
