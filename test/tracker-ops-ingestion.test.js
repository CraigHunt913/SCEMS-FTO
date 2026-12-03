// v20.8 round 8 (D4). The combined Skills Quick Log response tab is a skills
// tab, never a shift evaluation, and no ingestion path appends a row wider than
// its RAW tab's header.
//
// Header NAMES below are the shape of the production combined tab (Form
// Responses 30: 92 columns, column 2 'FTO name', 'Attestation', no 'Skill'
// column). Every value is synthetic.
//
//   node test/tracker-ops-ingestion.test.js

process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, tab, prodTab, ok, section, done } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

// ---- the production combined-tab shape (header names only) ----
const GRIDS = [
  ['Airway / Ventilation', ['BVM ventilation', 'CPAP application', 'Endotracheal intubation', 'OPA / NPA insertion',
    'Oxygen delivery devices', 'Suctioning', 'Supraglottic airway', 'Surgical airway : per protocol', 'Video laryngoscopy']],
  ['Assessment', ['ALS patient assessment', 'Advanced patient assessment', 'Blood glucose measurement',
    'Patient assessment : medical', 'Scene size-up and safety', 'Vital signs : manual']],
  ['Cardiology / Resuscitation', ['12-lead acquisition', '12-lead interpretation', 'CPR / AED operation',
    'Manual defibrillation', 'Synchronized cardioversion', 'Transcutaneous pacing']],
  ['Medication / Pharmacology', ['Controlled substance administration and documentation',
    'Controlled substance waste and witness procedure', 'Medication administration : AEMT scope',
    'Medication administration : full scope', 'Nitrous oxide administration']],
  ['Operations / Communication', ['OLMC consultation and orders', 'Radio report', 'Stretcher and stair chair operations',
    'ePCR documentation']],
  ['Trauma', ['Hemorrhage control / tourniquet', 'Needle decompression', 'Patient assessment : trauma',
    'Spinal motion restriction', 'Splinting']],
  ['Vascular Access', ['Fluid therapy', 'IO access', 'IV access']]
];
const FR30 = ['Timestamp', 'FTO name', 'Trainee', 'Shift date'];
GRIDS.forEach(g => { g[1].forEach(s => FR30.push(g[0] + ' [' + s + ']')); FR30.push(g[0] + ' : repetitions'); });
GRIDS.forEach(g => g[1].forEach(s => FR30.push('Classroom or skills lab [' + s + ']')));
FR30.push('Classroom or skills lab : repetitions', 'Reference call', 'Any skill above unsuccessful or unsafe',
  'Evidence note', 'Attestation');
const EVAL_FORM = ['Timestamp', 'FTO name', 'Trainee', 'Certification level', 'Entry profile', 'Current phase',
  'Shift date', 'Shift', 'Unit / station', 'Calls run this shift', 'Trainee role on calls', 'Focus area this shift',
  'Assessment', 'Treatment', 'Communication', 'Documentation', 'Scene Leadership', 'Professionalism',
  'Any domain scored 1 or 5?', 'Documented Situation narrative', 'Call number(s)', 'One clear strength',
  'One thing to improve', 'Next shift focus', 'Skill Quick Log reminder', 'Red flag this shift?', 'f27', 'f28',
  'f29', 'f30', 'f31', 'f32', 'f33', 'f34', 'f35'];
const URGENT_FORM = ['Timestamp', 'Have you called or texted the Division Chief of Training?', 'Your name', 'Your role',
  'Trainee', 'Date', 'Shift', 'Category', 'What happened', 'Action taken'];

function ledgerRows() {
  const LH = F.PROD_HEADERS[TAB.LEDGER];
  return S.SHEETS[TAB.LEDGER].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null))
    .map(r => ({ kind: r[LH.indexOf('KIND')], state: r[LH.indexOf('STATE')], detail: String(r[LH.indexOf('DETAIL')] || '') }));
}
function dataRows(name) {
  return S.SHEETS[name].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
}
function skillsRow(when, extra) {
  const v = FR30.map((h, i) => i === 0 ? when : i === 1 ? 'Syn Fto Alpha' : i === 2 ? 'Syn Trainee Alpha' :
    i === 3 ? when : h === 'Attestation' ? 'I attest' : '');
  v[4] = 'Performed independently';
  return Object.assign(v, extra || {});
}
function base() {
  F.reset();
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.URGENT, []);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
}

// ---------------------------------------------------------------- //
section('The production combined skills tab is classified as skills');
// ---------------------------------------------------------------- //
base();
ok(FR30.length === 92, 'synthetic header row has the production width (92)');
const fr30 = tab('Form Responses 30', FR30, [], 1);
ok(classifySheetEventV20_1_(fr30) === 'skill-combined',
  'Form Responses 30 shape (col 2 "FTO name", Attestation, no "Skill") is skill-combined, not eval');
ok(classifySheetEventV20_1_(tab('Form Responses 19', ['Timestamp', 'FTO name', 'Trainee', 'Shift date', 'Skill',
  'Stage', 'Evidence note', 'Attestation'], [], 1)) === 'skill-combined', 'the legacy single-skill shape still is too');
ok(classifySheetEventV20_1_(tab('Form Responses 32', ['Timestamp', 'Email Address', 'FTO name', 'Trainee',
  'Shift date', 'Trauma [Splinting]', 'Trauma : repetitions', 'Reference call', 'Evidence note', 'Attestation'], [], 1)) ===
  'skill-combined', 'a per-level skills tab is a skills tab');
ok(classifySheetEventV20_1_(tab('Form Responses 26', EVAL_FORM, [], 1)) === 'eval', 'the shift evaluation is still eval');
ok(classifySheetEventV20_1_(tab('Form Responses 27', ['Timestamp', 'Trainee', 'Shift date'], [], 1)) === 'reflect',
  'reflection unchanged');
ok(classifySheetEventV20_1_(tab('Form Responses 28', URGENT_FORM, [], 1)) === 'urgent', 'urgent unchanged');
ok(classifySheetEventV20_1_(tab('Form Responses 29', ['Timestamp', 'Filed by', 'Your role'], [], 1)) === 'decision',
  'decision unchanged');
ok(classifySheetEventV20_1_(tab('Form Responses 31', ['Timestamp', 'Email Address', 'Your name',
  'Trainee you are covering', 'Reason'], [], 1)) === '', 'the handover tab is not a hub kind');

// ---------------------------------------------------------------- //
section('A skills submission whose form link cannot be read is never an evaluation');
// ---------------------------------------------------------------- //
base();
const resp = tab('Form Responses 30', FR30, [], 1);
const vals = skillsRow(new Date());
resp.g.push(vals);
const row = resp.g.length;
let threw = '';
try { onHubFormSubmit({ range: resp.getRange(row, 1, 1, vals.length), values: resp.getRange(row, 1, 1, vals.length).getDisplayValues()[0] }); }
catch (e) { threw = e.message; }
ok(!threw, 'no throw');
ok(dataRows(TAB.EVAL).length === 0, '02 FTO SHIFT EVAL RAW gains no row');
ok(S.SHEETS[TAB.EVAL].getLastColumn() === 35, 'and its grid stays 35 wide');
const L1 = ledgerRows();
ok(L1.length === 1 && L1[0].state === 'SKIPPED_OWNED' && L1[0].kind === 'skill-combined',
  'ledger says SKIPPED_OWNED (skills are owned by onSkillsGridSubmitV20)');
ok(S.SENT.length === 0, 'no evaluation alert is mailed');

// ---------------------------------------------------------------- //
section('Linked: reconcile no longer reports skills responses as missing evaluations');
// ---------------------------------------------------------------- //
base();
const linked = tab('Form Responses 30', FR30, [], 1);
linked.getFormUrl = () => 'https://docs.google.com/forms/d/SYN-COMBINED/viewform';
FormApp.openByUrl = () => ({ getId: () => 'SYN-COMBINED', getTitle: () => FORM_TITLES.SKILLS_COMBINED });
[1, 2].forEach(k => linked.g.push(skillsRow(new Date(Date.now() - k * 86400e3))));
const rec = String(reconcileIngestionV20_1());
ok(!/Form Responses 30/.test(rec), 'reconcile does not list the skills tab against 02 FTO SHIFT EVAL RAW');
ok(/No missing downstream responses detected/.test(rec), 'and counts nothing to replay from it');
ok(/not a hub form tab/.test(String(backfillHubTabV20_1('Form Responses 30'))),
  'the evaluation backfill refuses the skills tab');
ok(dataRows(TAB.EVAL).length === 0, '02 still holds no skills row');
FormApp.openByUrl = () => { throw new Error('no form'); };

// ---------------------------------------------------------------- //
section('No ingestion path appends a row wider than the RAW header');
// ---------------------------------------------------------------- //
base();
const wide = tab('Form Responses 99', EVAL_FORM.concat(['Extra question A', 'Extra question B']), [], 1);
const wv = EVAL_FORM.map((h, i) => i === 0 ? new Date() : i === 1 ? 'Syn Fto Alpha' : i === 2 ? 'Syn Trainee Alpha' : '')
  .concat(['answer A', 'answer B']);
wide.g.push(wv);
let threwW = '';
try { onHubFormSubmit({ range: wide.getRange(wide.g.length, 1, 1, wv.length), values: wv.map(String) }); }
catch (e) { threwW = e.message; }
ok(/wider than/.test(threwW), 'the eval mirror refuses a 37-value row for a 35-column header (execution fails visibly)');
ok(dataRows(TAB.EVAL).length === 0, 'nothing is appended to 02');
const LW = ledgerRows();
ok(LW.length === 1 && LW[0].state === 'FAILED' && /37 values.*35/.test(LW[0].detail),
  'ledger FAILED with the reason (37 values, header 35)');
ok(S.SYSLOG.some(l => l.kind === 'RAW ROW WIDER THAN HEADER : REFUSED' && /02 FTO SHIFT EVAL RAW/.test(l.detail)),
  'and an 18 SYSTEM LOG row naming the RAW tab');

base();
const pad = tab('Form Responses 98', EVAL_FORM.concat(['', '']), [], 1);
const pv = EVAL_FORM.map((h, i) => i === 0 ? new Date() : i === 1 ? 'Syn Fto Alpha' : i === 2 ? 'Syn Trainee Alpha' : '')
  .concat(['', '']);
pad.g.push(pv);
onHubFormSubmit({ range: pad.getRange(pad.g.length, 1, 1, pv.length), values: pv.map(String) });
ok(dataRows(TAB.EVAL).length === 1 && dataRows(TAB.EVAL)[0].length === 35,
  'blank trailing cells are not data: the row is appended at the header width (35)');
ok(ledgerRows()[0].state === 'PROCESSED', 'and processed normally');

base();
const uwide = tab('Form Responses 97', URGENT_FORM.concat(['q11', 'q12', 'q13', 'q14', 'q15']), [], 1);
const uv = URGENT_FORM.map((h, i) => i === 0 ? new Date() : i === 4 ? 'Syn Trainee Alpha' : i === 7 ? 'Conduct' : 'x')
  .concat(['a', 'b', 'c', 'd', 'e']);
uwide.g.push(uv);
let threwU = '';
try { onHubFormSubmit({ range: uwide.getRange(uwide.g.length, 1, 1, uv.length), values: uv.map(String) }); }
catch (e) { threwU = e.message; }
ok(/wider than/.test(threwU) && dataRows(TAB.URGENT).length === 0, 'an urgent row wider than 04 is refused too');
ok(S.SENT.some(m => /URGENT : Field Training Concern/.test(m.subject)),
  'but the urgent alert itself still goes out (a safety report never waits for a replay)');
ok(S.SENT.every(m => m.to === CONFIG.TEST_INBOX), 'in TEST mode, only to the test inbox');
ok(/alert WAS sent/.test(ledgerRows()[0].detail), 'and the ledger row says the alert was sent');

// ---------------------------------------------------------------- //
section('reconciliationPreviewV20_8 counts skills responses with no evidence (read-only)');
// ---------------------------------------------------------------- //
base();
S.EFFECTIVE = 'owner@example.invalid'; S.ACTIVE = 'owner@example.invalid';
prodTab(TAB.SKILL_EVIDENCE, [
  { 'EVENT ID': 'SE-1', 'TIMESTAMP': new Date(Date.UTC(2026, 7, 5, 15, 1)), 'TRAINEE': 'Syn Trainee Alpha', 'FTO': 'Syn Fto Alpha',
    'SKILL ID': 'SK-1', 'SOURCE FORM': FORM_TITLES.SKILLS_COMBINED, 'Accepted?': 'ACCEPTED' },
  { 'EVENT ID': 'SE-2', 'TIMESTAMP': new Date(Date.UTC(2026, 7, 20, 15, 0)), 'SHIFT DATE': new Date(2026, 7, 7),
    'TRAINEE': 'Syn Trainee Alpha', 'FTO': 'Syn Fto Alpha', 'SKILL ID': 'SK-1', 'SOURCE FORM': FORM_TITLES.SKILLS_COMBINED,
    'Accepted?': 'ACCEPTED' },
  { 'EVENT ID': 'SE-3', 'TIMESTAMP': new Date(Date.UTC(2026, 7, 9, 12, 4)), 'TRAINEE': 'Syn Trainee Bravo', 'FTO': 'Syn Fto Alpha',
    'SKILL ID': 'SK-1', 'SOURCE FORM': FORM_TITLES.SKILLS_COMBINED, 'Accepted?': 'REJECTED : level mismatch' }
]);
prodTab(TAB.SKILL_VALIDATION, []); prodTab(TAB.DECISIONS, []); prodTab(TAB.REFLECT, []); prodTab(TAB.ARCHIVE, []);
prodTab(TAB.SKILL_SIGNOFF, []); tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
const sk = tab('Form Responses 30', FR30, [], 1);
// An earlier form version's response, copied onto this tab when the form moved here: no
// trainee, FTO or answers on this tab. Its answers and identity are on the older tab below.
const copied = FR30.map((h, i) => i === 0 ? new Date(Date.UTC(2026, 7, 9, 12, 0)) : '');
const orphan = FR30.map((h, i) => i === 0 ? new Date(Date.UTC(2026, 7, 10, 12, 0)) : '');
sk.g.push(skillsRow(new Date(Date.UTC(2026, 7, 5, 15, 0))));                      // evidence written a minute later
sk.g.push(skillsRow(new Date(Date.UTC(2026, 7, 7, 16, 0)), { 3: new Date(2026, 7, 7) })); // evidence replayed later, same shift day
sk.g.push(copied);                                                                  // evidence found through the older tab
sk.g.push(skillsRow(new Date(Date.UTC(2026, 7, 11, 12, 0))));                     // answers here, no evidence
sk.g.push(orphan);                                                                  // nothing anywhere
const OLD = ['Timestamp', 'FTO name', 'Trainee', 'Shift date', 'Skill', 'Stage', 'Attestation', 'FTO name 2', 'Trainee 2',
  'Shift date 2', 'Assessment [Vital signs : manual]', 'Attestation 2'];
tab('Form Responses 19', OLD, [OLD.map((h, i) => i === 0 ? new Date(Date.UTC(2026, 7, 9, 12, 0)) : h === 'FTO name 2' ? 'Syn Fto Alpha' :
  h === 'Trainee 2' ? 'Syn  trainee bravo' : h === 'Assessment [Vital signs : manual]' ? 'P' : h === 'Attestation 2' ? 'I attest' : '')], 1);
const before = JSON.stringify(Object.keys(S.SHEETS).map(k => [k, S.SHEETS[k].g]));
const props0 = JSON.stringify(S.PROPS);
const prev = String(reconciliationPreviewV20_8());
ok(/7\. SKILLS QUICK LOG RESPONSES WITH NO EVIDENCE/.test(prev), 'the preview has a skills-evidence section');
ok(/Form Responses 30 .*: 5 response\(s\), 3 with evidence, 2 with none \(1 of them also on another skills tab, counted once\)/.test(prev),
  'Form Responses 30: 5 responses, 3 with evidence (one through its copy on the older tab), 2 with none');
ok(/Form Responses 19 .*: 1 response\(s\), 1 with evidence, 0 with none/.test(prev),
  'the older tab: the copied response, identified from its version-2 columns (Trainee 2, FTO name 2)');
ok(/: 2 of 5 response\(s\) on 2 skills response tab\(s\) have no row on 19 SKILL EVIDENCE LOG \(1 with answers on a response tab; 1 with no answers on any tab\)\. 3 have evidence: 2 with an ACCEPTED row, 1 with REJECTED rows only \(0 joined by response ID\)\./.test(prev),
  'the headline counts each response once and separates answered from unanswered, ACCEPTED from REJECTED-only');
ok(/catchUpUnprocessedPreview\(\)/.test(prev) && /replayResponseV20_1/.test(prev) && /approv/i.test(prev),
  'and names the governed replay step, after approval');
ok(JSON.stringify(Object.keys(S.SHEETS).map(k => [k, S.SHEETS[k].g])) === before, 'no cell anywhere was changed');
ok(JSON.stringify(S.PROPS) === props0 && S.SENT.length === 0, 'no property written, no mail sent');

// With the tab's form readable, a response is joined to its evidence by response ID: exact,
// even when the writer stored a resolved name the form answer does not match.
S.SHEETS[TAB.SKILL_EVIDENCE].g.push(F.prodRow('19 SKILL EVIDENCE LOG', { 'EVENT ID': 'SE-4', 'TIMESTAMP': new Date(Date.UTC(2026, 8, 1, 12, 0)),
  'TRAINEE': 'Syn Trainee Alpha-Resolved', 'FTO': 'Syn Fto Alpha', 'SKILL ID': 'SK-1', 'SOURCE FORM': FORM_TITLES.SKILLS_COMBINED,
  'Accepted?': 'ACCEPTED', 'SOURCE RESPONSE ID': 'R-ANSWERED' }));
S.SHEETS[TAB.LEDGER].g.push(F.prodRow(TAB.LEDGER, { 'LEDGER KEY': 'SYN-COMBINED|R-ORPHAN', 'FORM ID': 'SYN-COMBINED', 'RESPONSE ID': 'R-ORPHAN',
  'FORM TITLE': FORM_TITLES.SKILLS_COMBINED, 'KIND': 'skills', 'STATE': 'PROCESSED', 'DETAIL': 'no stages tapped; nothing recorded' }));
sk.getFormUrl = () => 'https://docs.google.com/forms/d/SYN-COMBINED/viewform';
const OPEN_BY_ID0 = FormApp.openById;
const fResp = (id, d) => ({ getId: () => id, getTimestamp: () => new Date(d.getTime() + 417) });
FormApp.openByUrl = () => ({ getId: () => 'SYN-COMBINED', getTitle: () => FORM_TITLES.SKILLS_COMBINED });
FormApp.openById = () => ({ getResponses: () => [fResp('R-ANSWERED', new Date(Date.UTC(2026, 7, 11, 12, 0))),
  fResp('R-ORPHAN', new Date(Date.UTC(2026, 7, 10, 12, 0)))] });
const before2 = JSON.stringify(Object.keys(S.SHEETS).map(k => [k, S.SHEETS[k].g]));
const prev2 = String(reconciliationPreviewV20_8());
FormApp.openByUrl = () => { throw new Error('no form'); }; FormApp.openById = OPEN_BY_ID0;
ok(/: 1 of 5 response\(s\) .* 4 have evidence: 3 with an ACCEPTED row, 1 with REJECTED rows only \(1 joined by response ID\)\./.test(prev2),
  'linked: the response whose evidence carries its response ID is found, though the names differ');
ok(/The 1 with none, by ingestion ledger: ledger PROCESSED 1\. A replay skips a response the ledger already holds\./.test(prev2),
  'and the one with none is reported with its ledger state (a replay would skip it)');
ok(JSON.stringify(Object.keys(S.SHEETS).map(k => [k, S.SHEETS[k].g])) === before2 && S.SENT.length === 0, 'still read-only');

done();
