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
section('Allowed callers write nothing to 93');
// ---------------------------------------------------------------- //
world(true);
S.ACTIVE = OWNER; S.EFFECTIVE = OWNER; S.UI = false;           // the owner in the script editor
ok(editorOnlyV20_8_('versionReportV20_1') === '' && ACC().length === 0, 'the owner in the editor: allowed, no 93 row');
S.ACTIVE = ''; S.EFFECTIVE = OWNER; S.UI = true;               // a menu click in the spreadsheet
ok(editorOnlyV20_8_('versionReportV20_1') === '' && ACC().length === 0, 'a spreadsheet menu click: allowed, no 93 row');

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
