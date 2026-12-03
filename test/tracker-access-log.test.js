// SCEMS v20.8 — an editor-only refusal is on 93 ACCESS LOG too (D13, R2).
//
// R2: every grant and every denial goes to 93 ACCESS LOG. The role gate
// (requireActorV20_2_) always did that. editorOnlyV20_8_ — the guard on every
// admin runner a web-app visitor could otherwise reach through
// google.script.run — wrote its refusal only to 18 SYSTEM LOG. It now also
// appends one denial row to 93 ACCESS LOG, in the same shape as the role
// gate's denials, and keeps its 18 SYSTEM LOG row.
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

F.done();
