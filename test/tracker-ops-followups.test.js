// v20.8 round 8b. Follow-ups to the round-8 tracker ops work (review findings
// F1-F7). Synthetic people only; mail is captured by the stub, never sent.
//
//   F1  a response the width guard refuses still raises its alerts and Decision
//       Queue items (read from the response by question title), and the Division
//       Chief of Training gets an ACTION REQUIRED notice. A decision is not applied.
//   F2  duplicate master names: the single active row decides (HOME flag, shift).
//   F3  the rebuild preview names 21 SKILL SIGN-OFF LOG (17 is TRAINEE ARCHIVE).
//   F4  skills-matrix drift is log-only: one 18 SYSTEM LOG row per dailyChecks run,
//       a line in the health check, no mail.
//   F5  digest shifts group without regard to case or spaces; the heading is escaped.
//   F6  the rebuild preview says holds / sign-offs on duplicate rows are not covered,
//       in its headline too (re-review G4: never 'ALL KEPT.' while one is there).
//   F7  the rule U note is not shown for a STATUS such as 'Not closed' or 'Open'.
//
//   node test/tracker-ops-followups.test.js
process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const F = require('./tracker-fakes.js');
const { S, tab, prodTab, prodRow, ok, section, done } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

function lenient(obj) {
  return new Proxy(obj, { get(t, p) {
    if (p in t) { const v = t[p]; if (p === 'getRange' && typeof v === 'function') return function () { return lenient(v.apply(t, arguments)); }; return v; }
    if (typeof p === 'symbol') return undefined; return function () { return lenient({}); }; } });
}
SpreadsheetApp.newDataValidation = () => lenient({});
SpreadsheetApp.newConditionalFormatRule = () => lenient({});
SpreadsheetApp.BorderStyle = { SOLID: 'SOLID' };
const HANDLERS = ['dailyChecks', 'supervisorDigest'];
ScriptApp.getProjectTriggers = () => HANDLERS.map(n => ({ getUniqueId: () => 'T-' + n, getHandlerFunction: () => n,
  getTriggerSourceId: () => '' }));
const clock = n => ({ triggerUid: 'T-' + n });
const DAY = 86400000;
const QUOTA0 = MailApp.getRemainingDailyQuota;
function wrapAll() { Object.keys(S.SHEETS).forEach(k => { S.SHEETS[k] = lenient(S.SHEETS[k]); }); }
const dataRows = name => S.SHEETS[name].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
function ledgerRows() {
  const LH = F.PROD_HEADERS[TAB.LEDGER];
  return dataRows(TAB.LEDGER).map(r => ({ kind: r[LH.indexOf('KIND')], state: r[LH.indexOf('STATE')], detail: String(r[LH.indexOf('DETAIL')] || '') }));
}
const subj = m => String(m.subject).replace('[TEST MODE] ', '');
const isNotice = m => /^ACTION REQUIRED : Form Submission Not Processed/.test(subj(m));
const alertSubjects = () => S.SENT.filter(m => !isNotice(m)).map(subj).sort();
const notices = () => S.SENT.filter(isNotice);

// ================================================================= //
section('F1. The reviewer\'s synthetic case: the eval form gains a 36th question');
// ================================================================= //
// Header names as the reviewer's harness used them (f27..f35 stand for the last nine questions).
const EVAL_FORM_R = ['Timestamp', 'FTO name', 'Trainee', 'Certification level', 'Entry profile', 'Current phase',
  'Shift date', 'Shift', 'Unit / station', 'Calls run this shift', 'Trainee role on calls', 'Focus area this shift',
  'Assessment', 'Treatment', 'Communication', 'Documentation', 'Scene Leadership', 'Professionalism',
  'Any domain scored 1 or 5?', 'Documented Situation narrative', 'Call number(s)', 'One clear strength',
  'One thing to improve', 'Next shift focus', 'Skill Quick Log reminder', 'Red flag this shift?', 'f27', 'f28',
  'f29', 'f30', 'f31', 'f32', 'f33', 'f34', 'f35'];
function hubBook() {
  F.reset();
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.REFLECT, []); prodTab(TAB.URGENT, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
}
function submit(sheetName, H, v) {
  const resp = tab(sheetName, H, [], 1);
  resp.g.push(v);
  const row = resp.g.length;
  let threw = '';
  try { onHubFormSubmit({ range: resp.getRange(row, 1, 1, v.length), values: resp.getRange(row, 1, 1, v.length).getDisplayValues()[0] }); }
  catch (e) { threw = e.message; }
  return { threw, row };
}
function reviewerCase(extraQuestion) {
  hubBook();
  const H = EVAL_FORM_R.concat(extraQuestion ? ['New question added by the Division'] : []);
  const v = H.map((h, i) => i === 0 ? new Date() : '3');
  v[EV.TRAINEE] = 'Syn Trainee Alpha'; v[EV.FTO] = 'Syn Fto Alpha'; v[EV.REDFLAG] = 'Yes'; v[EV.CLIN] = 'Yes'; v[EV.RFDETAIL] = 'SYNTHETIC';
  if (extraQuestion) v[H.length - 1] = 'an answer';
  const r = submit('Form Responses 26', H, v);
  return { r, evalRows: dataRows(TAB.EVAL).length, evalWidth: S.SHEETS[TAB.EVAL].getLastColumn(), ledger: ledgerRows(),
    alerts: alertSubjects(), notices: notices(), queue: dataRows(TAB.QUEUE).map(q => q[2]), sent: S.SENT.slice(),
    syslog: S.SYSLOG.slice() };
}
const base = reviewerCase(false);
const wide = reviewerCase(true);
ok(!base.r.threw && base.evalRows === 1 && base.alerts.length === 2 && base.queue.length === 1,
  'base (35 questions): the row is on 02, 2 alerts, 1 Decision Queue item (' + JSON.stringify([base.alerts.length, base.queue.length]) + ')');
ok(/wider than/.test(wide.r.threw), '36 questions: the mirror is still refused and the execution still fails visibly');
ok(wide.evalRows === 0 && wide.evalWidth === 35, '02 FTO SHIFT EVAL RAW gains no row and is not widened (35 columns)');
ok(wide.ledger.length === 1 && wide.ledger[0].state === 'FAILED', 'the ledger row is FAILED');
ok(wide.syslog.some(l => l.lvl === 'ERROR' && l.kind === 'RAW ROW WIDER THAN HEADER : REFUSED') &&
  wide.syslog.some(l => l.lvl === 'ERROR' && l.kind === 'FORM PROCESSING FAILED'), 'and 18 SYSTEM LOG has the refusal and the failure');
ok(JSON.stringify(wide.alerts) === JSON.stringify(base.alerts),
  'the refused response sends the same alerts as the base (' + JSON.stringify(wide.alerts) + ')');
ok(JSON.stringify(wide.queue) === JSON.stringify(base.queue) && wide.queue[0] === 'Clinical disagreement : Medical Director review',
  'and adds the same Decision Queue item (R4: Clinical disagreement : Medical Director review)');
ok(wide.notices.length === 1, 'and the Division Chief of Training gets one ACTION REQUIRED notice');
const n1 = wide.notices[0] || { subject: '', body: '' };
ok(n1.to === CONFIG.TEST_INBOX && /Would have gone to: .*/.test(n1.body) && n1.body.indexOf(CONFIG.TCO_EMAIL) >= 0,
  'through sendMail_: in TEST mode it goes to the test inbox (intended for the Division Chief of Training)');
ok(!/Syn /.test(n1.subject) && !/Syn /.test(n1.body), 'the notice names no person (subject or body)');
ok(/Form Responses 26/.test(n1.body) && new RegExp('row ' + wide.r.row).test(n1.body) && /02 FTO SHIFT EVAL RAW/.test(n1.body) &&
  /more questions than/i.test(n1.body), 'it names the response tab and row, the tracker tab, and says the form has more questions');
ok(/36 answers/.test(n1.body) && /35 columns/.test(n1.body), 'with the widths (36 answers, 35 columns)');
ok(/HAVE been sent/.test(n1.body) && /again/.test(n1.body), 'and says the alerts were sent, and that a replay repeats them');
ok(/alerts? (WAS|WERE) (sent|run)/i.test(wide.ledger[0].detail) && /ACTION REQUIRED/.test(wide.ledger[0].detail),
  'the ledger DETAIL says so too');
ok(wide.sent.every(m => m.to === CONFIG.TEST_INBOX), 'TEST mode: every mail went to the test inbox only');

// ================================================================= //
section('F1. Answers are read by question title, not position (a question inserted mid-form)');
// ================================================================= //
const PROD_EVAL = ['Timestamp', 'FTO name', 'Trainee', 'Certification level', 'Entry profile', 'Current phase',
  'Shift date', 'Shift', 'Unit / station', 'Calls run this shift', 'Trainee role on calls', 'Focus area this shift',
  'Assessment', 'Treatment', 'Communication', 'Documentation', 'Scene Leadership', 'Professionalism',
  'Any domain scored 1 or 5?', 'Documented Situation narrative', 'Call number(s)', 'One clear strength',
  'One thing to improve', 'Next shift focus', 'Skill Quick Log reminder (legacy field)', 'Red flag this shift?',
  'Red flag detail', 'Controlled-substance issue?', 'Documentation issue?', 'Not Responding to Training?',
  'Prior coaching and remediation provided', 'What is still not improving', 'Request advancement review?',
  'Division Chief of Training review needed?', 'Clinical disagreement to the Medical Director?'];
hubBook();
const HM = PROD_EVAL.slice(0, 8).concat(['New question added by the Division'], PROD_EVAL.slice(8));
const ans = { 'Timestamp': new Date(), 'FTO name': 'Syn Fto Alpha', 'Trainee': 'Syn Trainee Alpha', 'Assessment': '1',
  'Treatment': '3', 'Communication': '3', 'Documentation': '3', 'Scene Leadership': '3', 'Professionalism': '3',
  'Red flag this shift?': 'Yes', 'Red flag detail': 'SYNTHETIC', 'Controlled-substance issue?': 'No',
  'Documentation issue?': 'Yes', 'Not Responding to Training?': 'No', 'Request advancement review?': 'Yes',
  'Division Chief of Training review needed?': 'No', 'Clinical disagreement to the Medical Director?': 'No' };
const vm = HM.map(h => (ans[h] !== undefined ? ans[h] : 'x'));
const rm = submit('Form Responses 26', HM, vm);
const am = alertSubjects().map(s => s.split(' : Syn Trainee Alpha')[0]);
ok(/wider than/.test(rm.threw) && dataRows(TAB.EVAL).length === 0, 'refused, nothing on 02');
ok(JSON.stringify(am) === JSON.stringify(['Decision Required (72h) : Advancement', 'Documentation Issue Reported',
  'URGENT : Field Training Concern', 'URGENT : Unsafe Score (1)']),
  'exactly the alerts its answers raise, by title: unsafe score, documentation issue, red flag, advancement (' + JSON.stringify(am) + ')');
ok(alertSubjects().some(s => /Unsafe Score \(1\) : Syn Trainee Alpha : Assessment$/.test(s)), 'the unsafe score names the right domain');
ok(!alertSubjects().some(s => /NRT|Controlled-Substance|Clinical|Training Officer Review/.test(s)),
  'and none its answers do not raise (a positional read would have filed an NRT here)');
ok(JSON.stringify(dataRows(TAB.QUEUE).map(q => q[2])) === JSON.stringify(['Advancement review']), 'one Decision Queue item: Advancement review');
ok(notices().length === 1 && /read by question title/i.test(notices()[0].body), 'the notice says the answers were read by question title');

// ================================================================= //
section('F1. A refused self-reflection still raises its concern alert');
// ================================================================= //
hubBook();
const REFLECT_FORM = ['Timestamp', 'Trainee', 'Shift date', 'Current phase', 'What went well', 'What was hard',
  'What I want to work on', 'Am I progressing?', 'Confidence this week', 'Feedback on your training and your FTO',
  'Concern for the Division Chief of Training directly?', 'Concern detail', 'New question added by the Division'];
const rv = REFLECT_FORM.map((h, i) => i === 0 ? new Date() : h === 'Trainee' ? 'Syn Trainee Alpha' :
  h === 'Concern for the Division Chief of Training directly?' ? 'Yes' : 'x');
const rr = submit('Form Responses 27', REFLECT_FORM, rv);
ok(/wider than/.test(rr.threw) && dataRows(TAB.REFLECT).length === 0 && S.SHEETS[TAB.REFLECT].getLastColumn() === 12,
  'refused: nothing on 03 SELF-REFLECTION RAW, still 12 columns');
ok(JSON.stringify(alertSubjects()) === JSON.stringify(['Trainee Direct Concern : Syn Trainee Alpha']),
  'the trainee\'s direct concern still reaches the Division Chief of Training');
ok(notices().length === 1 && /03 SELF-REFLECTION RAW/.test(notices()[0].body) && /Form Responses 27/.test(notices()[0].body),
  'with the ACTION REQUIRED notice naming 03 and the response tab');
ok(ledgerRows()[0].state === 'FAILED', 'ledger FAILED');

// ================================================================= //
section('F1. A refused urgent concern: the alert (as before) and now the notice too');
// ================================================================= //
hubBook();
const URGENT_FORM = ['Timestamp', 'Have you called or texted the Division Chief of Training?', 'Your name', 'Your role',
  'Trainee involved', 'Date', 'Shift', 'Category', 'What happened', 'Immediate action taken'];
const UH = URGENT_FORM.slice(0, 4).concat(['New question added by the Division'], URGENT_FORM.slice(4), ['q12', 'q13', 'q14', 'q15']);
const uv = UH.map((h, i) => i === 0 ? new Date() : h === 'Trainee involved' ? 'Syn Trainee Alpha' :
  h === 'Category' ? 'Controlled substance' : 'x');
const ur = submit('Form Responses 28', UH, uv);
ok(/wider than/.test(ur.threw) && dataRows(TAB.URGENT).length === 0, 'refused, nothing on 04');
ok(JSON.stringify(alertSubjects()) === JSON.stringify(['URGENT : Controlled-Substance Issue Reported : Syn Trainee Alpha',
  'URGENT : Field Training Concern : Syn Trainee Alpha']),
  'the urgent alerts name the trainee and category read by title (' + JSON.stringify(alertSubjects()) + ')');
ok(notices().length === 1 && /04 URGENT CONCERNS RAW/.test(notices()[0].body), 'and the ACTION REQUIRED notice is sent');
ok(/alert WAS sent/.test(ledgerRows()[0].detail), 'the ledger still says the urgent alert was sent');

// ================================================================= //
section('F1. A refused Training Decision Record is NOT applied, and says so');
// ================================================================= //
hubBook();
const q = S.SHEETS[TAB.QUEUE];
q.g.push([new Date(Date.now() - DAY), 'Syn Trainee Alpha', 'Advancement review', 'Division Chief of Training', '', '', '', '', '', '']);
S.SHEETS[TAB.DECISIONS].g.push(prodRow('16 DECISIONS RAW', { 'TIMESTAMP': new Date(Date.now() - 5 * DAY), 'FILED BY': 'Syn Chief',
  'ROLE': 'Division Chief of Training', 'TRAINEE': 'Syn Trainee Alpha', 'ITEM TYPE': 'Other', 'DECISION': 'Noted', 'RATIONALE': 'SYNTHETIC' }));
const dec16 = JSON.stringify(S.SHEETS[TAB.DECISIONS].g);
const DEC_FORM = ['Timestamp', 'Filed by', 'Your role', 'Trainee', 'Item type', 'Decision', 'Rationale', 'Effective date',
  'New question A', 'New question B'];
const dv = [new Date(), 'Syn Chief', 'Division Chief of Training', 'Syn Trainee Alpha', 'Advancement review', 'Approved',
  'SYNTHETIC', '11/20/2026', 'a', 'b'];
const dr = submit('Form Responses 29', DEC_FORM, dv);
ok(/wider than/.test(dr.threw), 'refused');
ok(JSON.stringify(S.SHEETS[TAB.DECISIONS].g) === dec16, '16 DECISIONS RAW unchanged: no row, and no phase stamped on the earlier row');
ok(q.g[4][6] === '' && q.g[4][7] === '', 'the open Advancement review item stays open (no decision written to the queue)');
ok(alertSubjects().length === 0, 'no "Decision Recorded" mail (the decision is not on 16)');
const dn = notices()[0] || { body: '' };
ok(notices().length === 1 && /16 DECISIONS RAW/.test(dn.body) && /NOT been applied/.test(dn.body) && /72-hour/.test(dn.body) &&
  /stays open/.test(dn.body), 'the notice says the decision was NOT applied and the 72-hour item stays open');
ok(/NOT applied/.test(ledgerRows()[0].detail), 'and so does the ledger DETAIL');

// LIVE: the notice reaches the Division Chief of Training.
hubBook(); S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
submit('Form Responses 26', EVAL_FORM_R.concat(['New question added by the Division']),
  EVAL_FORM_R.map((h, i) => i === 0 ? new Date() : i === 2 ? 'Syn Trainee Alpha' : 'No').concat(['an answer']));
ok(notices().length === 1 && notices()[0].to === CONFIG.TCO_EMAIL, 'LIVE: the notice goes to the Division Chief of Training');
ok(alertSubjects().length === 0 && dataRows(TAB.QUEUE).length === 0, 'and an evaluation that raises nothing sends no alert');

// ================================================================= //
section('F2. Two master rows share a name: the single active row decides');
// ================================================================= //
F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
const AUDIT_H = ['TRAINEE', 'ADV vs SCORE', 'REFLECT vs SCORE', 'NO NARRATIVE', 'SILENT RECORD', 'FTO SCOPE', 'PHASE MISMATCH'];
prodTab(TAB.MASTER, [
  { 'Trainee': 'Syn Same Name', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Program status': 'Cleared to Independent Practice' },
  { 'Trainee': 'Syn Same Name', 'Level': 'Paramedic', 'Training officer': 'Syn Fto Two', 'Program status': 'Active' },
  { 'Trainee': 'Syn Cleared Only', 'Level': 'EMT', 'Program status': 'Cleared to Independent Practice' }
]);
prodTab(TAB.ENGINE, []); prodTab(TAB.URGENT, []);
tab(TAB.AUDIT, AUDIT_H, [['Syn Same Name', 'FLAG', '', '', '', '', ''], ['Syn Cleared Only', 'FLAG', '', '', '', '', '']]);
ok(activeAuditRowsV20_8_(S.SHEETS[TAB.AUDIT]).length === 1, 'the audit row of the active same-name trainee is kept; the cleared-only one is not');
const fl = collectActionItemsV19_().filter(i => i.sev === 'FLAG');
ok(fl.length === 1 && fl[0].who === 'Syn Same Name', 'HOME NEEDS ACTION shows the active trainee\'s FLAG');
const ctl0 = tab(TAB.CONTROL, ['x'], []); ctl0.g[4] = ['Overdue days', 5];
prodTab(TAB.EVAL, []); prodTab(TAB.DECISIONS, []); tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
wrapAll();
dailyChecks(clock('dailyChecks'));
ok(S.SENT.some(m => /Audit Flags Standing : 1$/.test(subj(m))), 'and the daily count is 1 (it was 0)');

F.reset();
prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto One', 'SHIFT': 'A', 'ACTIVE': 'Y' }, { 'FTO NAME': 'Syn Fto Two', 'SHIFT': 'B', 'ACTIVE': 'Y' }]);
prodTab(TAB.MASTER, [
  { 'Trainee': 'Syn Same Name', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Program status': 'Cleared to Independent Practice' },
  { 'Trainee': 'Syn Same Name', 'Level': 'Paramedic', 'Training officer': 'Syn Fto Two', 'Program status': 'Active' },
  { 'Trainee': 'Syn Twice Active', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Program status': 'Active' },
  { 'Trainee': 'syn  twice active', 'Level': 'EMT', 'Training officer': 'Syn Fto Two', 'Program status': 'Active' },
  { 'Trainee': 'Syn Single', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Program status': 'Active' }
]);
const shiftOf = traineeShiftsV20_8_();
ok(shiftOf('syn same name', '').shift === 'B', 'supervisor shift: the active row\'s training officer (B), not the first row\'s (A)');
const two = shiftOf('syn twice active', 'Syn Fto One');
ok(two.shift === '' && /more than one trainee row/.test(two.why), 'two active rows with one name: shift unknown (fail closed), with the reason');
ok(shiftOf('syn single', '').shift === 'A', 'a single row is read as before');

// ================================================================= //
section('F3. The rebuild preview names 21 SKILL SIGN-OFF LOG');
// ================================================================= //
const CAT = [['SYN-01', 'Syn Skill One', 1, 0, 1, 1], ['SYN-02', 'Syn Skill Two', 2, 1, 2, 1], ['SYN-03', 'Syn Skill Three', 1, 0, 1, 1]];
const ago = d => new Date(Date.UTC(2026, 10, 20, 15) - d * DAY);
let evSeq = 0;
function ev(trainee, skill, stage, outcome, validation, d) {
  evSeq++;
  return ({ 'EVENT ID': 'EV-' + evSeq, 'TIMESTAMP': ago(d), 'SHIFT DATE': ago(d), 'TRAINEE': trainee, 'Level then': 'EMT',
    'FTO': 'Syn Fto One', 'SKILL ID': skill, 'DOMAIN': 'Assessment', 'SKILL': skill, 'STAGE': stage, 'OUTCOME': outcome,
    'SOURCE FORM': 'SCEMS Skills Quick Log', 'Accepted?': validation });
}
function so(trainee, skill, decision, d) {
  return ({ 'DECISION ID': 'SO-' + trainee.length + skill, 'TIMESTAMP': ago(d), 'TRAINEE': trainee, 'SKILL ID': skill, 'SKILL': skill,
    'DECISION': decision, 'DECIDED BY': 'Syn Decider', 'DECISION DATE': ago(d), 'Reason given': 'SYNTHETIC' });
}
function matrixBook() {
  F.reset(); evSeq = 0;
  prodTab(TAB.MASTER, [
    { 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Current Phase': 'Phase 2', 'Program status': 'Active' },
    { 'Trainee': 'Syn Trainee Bravo', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Current Phase': 'Phase 1', 'Program status': 'Active' }
  ]);
  prodTab('15 SKILL CATALOG', CAT.map(c => ({ 'SKILL ID': c[0], 'DOMAIN': 'Assessment', 'SKILL': c[1], 'EMT REQUIRED': 'Y',
    'AEMT REQUIRED': 'Y', 'PARAMEDIC REQUIRED': 'Y', 'ACTIVE': 'Y', 'MIN SUCCESSFUL REPS': c[2], 'MIN INDEPENDENT REPS': c[3],
    'MIN DISTINCT DATES': c[4], 'MIN DISTINCT FTOS': c[5], 'APPROVAL STATUS': 'APPROVED' })));
  prodTab('19 SKILL EVIDENCE LOG', [ev('Syn Trainee Alpha', 'SYN-01', 'P', 'Successful', 'ACCEPTED', 30),
    ev('Syn Trainee Alpha', 'SYN-02', 'I', 'Successful', 'ACCEPTED', 40), ev('Syn Trainee Alpha', 'SYN-02', 'I', 'Successful', 'ACCEPTED', 35),
    ev('Syn Trainee Bravo', 'SYN-01', 'P', 'Successful', 'ACCEPTED', 10)]);
  prodTab('21 SKILL SIGN-OFF LOG', [so('Syn Trainee Alpha', 'SYN-02', 'Approve sign-off', 30)]);
  prodTab('20 SKILL VALIDATION QUEUE', []);
  const m = tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
  m.g[1] = []; m.g[1][22] = '';
  computeSkillMatrixV20_8_().output.forEach(r => m.g.push(r.slice()));
  return m;
}
const findRow = (m, who, id) => m.g.findIndex((r, i) => i >= 4 && r && normalizeNameV20_1_(r[0]) === normalizeNameV20_1_(who) && r[9] === id);
let mx = matrixBook();
const isg = findRow(mx, 'Syn Trainee Alpha', 'SYN-02'); mx.g[isg][17] = '';     // a blank SIGNED DATE: filled in from the log
mx.g[findRow(mx, 'Syn Trainee Alpha', 'SYN-01')][6] = 'SIGNED OFF';              // a sign-off the log does not hold
mx.g[findRow(mx, 'Syn Trainee Alpha', 'SYN-01')][7] = 'SIGNED OFF';
const pv3 = previewSkillMatrixRebuildV20_8();
ok(/19 SKILL EVIDENCE LOG and 21 SKILL SIGN-OFF LOG/.test(pv3), 'it is computed from 19 SKILL EVIDENCE LOG and 21 SKILL SIGN-OFF LOG');
ok(/filled in from 21 SKILL SIGN-OFF LOG: 1 row/.test(pv3) && /review each against 21 SKILL SIGN-OFF LOG/.test(pv3) &&
  /comes from 21 SKILL SIGN-OFF LOG/.test(pv3), 'every sign-off reference names tab 21');
ok(!/17 SKILL/.test(pv3), 'and none names 17 (17 is TRAINEE ARCHIVE)');
ok(!/17 SKILL SIGN-OFF/.test(fs.readFileSync(path.join(F.ROOT, 'tracker', '40_skills.gs'), 'utf8')),
  'no comment in 40_skills.gs names "17 SKILL SIGN-OFF" either');

// ================================================================= //
section('F4. Skills-matrix drift is log-only: no mail, one log row per run, a health-check line');
// ================================================================= //
mx = matrixBook();
mx.g = mx.g.filter((r, i) => i < 4 || normalizeNameV20_1_(r[0]) !== 'syn trainee bravo');   // 3 rows missing
const ctl = tab(TAB.CONTROL, ['x'], []); ctl.g[4] = ['Overdue days', 5];
prodTab(TAB.ENGINE, []); prodTab(TAB.EVAL, []); prodTab(TAB.DECISIONS, []); prodTab(TAB.URGENT, []);
tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []); tab(TAB.AUDIT, ['TRAINEE'], []);
const matrixBefore = JSON.stringify(mx.g);
S.UI = false; S.ACTIVE = '';
wrapAll();
dailyChecks(clock('dailyChecks'));
dailyChecks(clock('dailyChecks'));
ok(!S.SENT.some(m => /Skills Matrix/i.test(m.subject)), 'dailyChecks sends no "Skills Matrix Out of Date" mail');
const driftRows = S.SYSLOG.filter(l => l.kind === 'SKILL MATRIX OUT OF DATE');
ok(driftRows.length === 2 && driftRows.every(l => l.lvl === 'WARN' && /add 3/.test(l.detail)),
  'one WARN row on 18 SYSTEM LOG per dailyChecks run (2 runs, 2 rows), with the counts');
ok(JSON.stringify(S.SHEETS[TAB.SKILLS].g) === matrixBefore, 'and the matrix is untouched');
S.UI = true; S.ACTIVE = 'chief@example.org';
const hc = healthCheckV20_2();
const hcLine = hc.split('\n').find(l => /05 SKILLS PROGRESS/.test(l)) || '';
ok(/^WARN/.test(hcLine) && /add 3/.test(hcLine) && /previewSkillMatrixRebuildV20_8/.test(hc),
  'the health check has a WARN line with the counts and points at the preview (' + hcLine.slice(0, 80) + ')');
ok(!/Syn Trainee/.test(hcLine), 'counts only, no names');
mx = matrixBook();
S.UI = true; S.ACTIVE = 'chief@example.org';
ok(!/05 SKILLS PROGRESS/.test(healthCheckV20_2()), 'no such line when the matrix matches a rebuild');

// ================================================================= //
section('F5. Digest shifts group without regard to case or spaces; the heading is escaped');
// ================================================================= //
function digest(roster, people, sups) {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
  MailApp.getRemainingDailyQuota = QUOTA0;
  const c = tab(TAB.CONTROL, ['x'], []); c.g[4] = ['Overdue days', 5];
  sups.forEach((s, i) => { c.g[4 + i] = c.g[4 + i] || []; c.g[4 + i][12] = s[0]; c.g[4 + i][13] = s[1]; c.g[4 + i][14] = s[2]; });
  prodTab(TAB.EVAL, []);
  prodTab(TAB.FTO_ROSTER, roster.map(r => ({ 'FTO NAME': r[0], 'SHIFT': r[1], 'ACTIVE': 'Y' })));
  prodTab(TAB.MASTER, people.map(p => ({ 'Trainee': p[0], 'Level': 'EMT', 'Training officer': p[1], 'Program status': 'Active' })));
  tab(TAB.ENGINE, F.PROD_HEADERS['06 PHASE - STATUS ENGINE'], people.map(p => prodRow('06 PHASE - STATUS ENGINE',
    { 'Trainee': p[0], 'Level': 'EMT', 'Assigned FTO': p[1], 'Phase': 'Phase 2', 'Human-Set Status': 'Active', 'Shifts Logged': 2, 'Days Since Eval': 1 })));
  tab('09 TRAINEE VIEW', ['TRAINEE'], []);
  wrapAll();
  supervisorDigest(clock('supervisorDigest'));
  return S.SENT.slice();
}
let sent5 = digest([['Syn Fto Up', 'A'], ['Syn Fto Low', 'a '], ['Syn Fto Nbsp', ' a']],
  [['Syn T Up', 'Syn Fto Up'], ['Syn T Low', 'Syn Fto Low'], ['Syn T Nbsp', 'Syn Fto Nbsp']],
  [['A', 'Syn Supervisor A', 'sup.a@example.org']]);
const supA = sent5.filter(m => m.to === 'sup.a@example.org');
ok(supA.length === 1, 'shift values "A", "a " and " a" are one shift: supervisor A gets one digest (' + supA.length + ')');
ok(supA.length === 1 && ['Syn T Up', 'Syn T Low', 'Syn T Nbsp'].every(n => supA[0].body.indexOf(n) >= 0) &&
  /3 trainee\(s\) on your shift/.test(supA[0].htmlBody), 'naming all three, "3 trainee(s) on your shift"');
ok(!sent5.some(m => m.to === CONFIG.TCO_EMAIL), 'and no Training Division copy is needed');
sent5 = digest([['Syn Fto C', '<c>']], [['Syn T C', 'Syn Fto C']], [['<C>', 'Syn Supervisor C', 'sup.c@example.org']]);
const supC = sent5.filter(m => m.to === 'sup.c@example.org');
ok(supC.length === 1 && /&lt;C&gt; SHIFT/i.test(supC[0].htmlBody) && !/<c> SHIFT/i.test(supC[0].htmlBody),
  'the shift text in the HTML heading is escaped');
MailApp.getRemainingDailyQuota = QUOTA0;

// ================================================================= //
section('F6 / G4. Holds and sign-offs on duplicate matrix rows: the headline says how many are not covered');
// ================================================================= //
mx = matrixBook();
const dupSrc = mx.g[findRow(mx, 'Syn Trainee Alpha', 'SYN-01')].slice();
dupSrc[6] = 'SIGNED OFF'; dupSrc[7] = 'SIGNED OFF'; dupSrc[16] = 'Syn Decider';
mx.g.push(dupSrc);                                    // a second Alpha SYN-01 row, holding a sign-off
const dupRow = mx.g.length;
mx.g.push(mx.g[findRow(mx, 'Syn Trainee Bravo', 'SYN-01')].slice());   // a plain duplicate
const d6 = skillMatrixDiffV20_8_();
ok(d6.duplicateNow === 2, 'two duplicate rows are counted');
const pv6 = previewSkillMatrixRebuildV20_8();
ok(/2 duplicate row\(s\)/.test(pv6), 'the preview counts them');
const head6 = pv6.split('\n').find(l => /^2\. HOLDS AND SIGN-OFFS/.test(l)) || '';
ok(!/ALL KEPT\./.test(head6) && /: KEPT ON SINGLE ROWS; 1 DUPLICATE ROW\(S\) WITH A HOLD OR SIGN-OFF NOT COVERED/.test(head6),
  'G4: the headline does not read "ALL KEPT." and says 1 duplicate row with a hold or sign-off is not covered (' + head6.slice(0, 110) + ')');
ok(/not covered by the counts above/.test(pv6) && /1 sign-off\(s\)/.test(pv6) &&
  new RegExp('row ' + dupRow + ' SYN-01 \\(SIGNED OFF\\)').test(pv6),
  'and the line below lists the sign-off on the duplicate row by tab row and SKILL ID');
mx = matrixBook();
mx.g.push(mx.g[findRow(mx, 'Syn Trainee Bravo', 'SYN-01')].slice());
const pv6b = previewSkillMatrixRebuildV20_8();
ok(!/not covered by/.test(pv6b) && /^2\. HOLDS AND SIGN-OFFS : ALL KEPT\. /m.test(pv6b),
  'no such caveat when no duplicate row holds a hold or a sign-off, and the headline reads "ALL KEPT." as before');

// ================================================================= //
section('F7. The "marked closed" note is not shown for a negated STATUS');
// ================================================================= //
const NOTE = 'Marked closed, but no resolution is recorded';
const cols = { resolution: 0, status: 1, dateClosed: 2 };
[['Not closed', false], ['not  CLOSED yet', false], ['Open', false], ['Open (not closed)', false], ['Reopened, was closed', false],
 ['Not resolved', false], ['Closed', true], ['closed', true], ['Resolved', true], ['No action', true], ['Done', true], ['Complete', true]]
  .forEach(c => {
    const st = urgentConcernStateV20_8_(['', c[0], ''], cols);
    ok(st.open === true && (st.note === NOTE) === c[1], 'STATUS "' + c[0] + '" : open, ' + (c[1] ? 'with' : 'without') + ' the note');
  });
ok(urgentConcernStateV20_8_(['', 'Not closed', '11/20/2026'], cols).note === NOTE, 'a filled DATE CLOSED still adds the note');
ok(urgentConcernStateV20_8_(['Coached.', 'Closed', ''], cols).open === false, 'a recorded resolution still resolves the row (rule U unchanged)');
F.reset(); S.UI = false; S.ACTIVE = '';
const c7 = tab(TAB.CONTROL, ['x'], []); c7.g[4] = ['Overdue days', 5];
prodTab(TAB.MASTER, []); prodTab(TAB.ENGINE, []); prodTab(TAB.EVAL, []); prodTab(TAB.DECISIONS, []); tab(TAB.AUDIT, ['TRAINEE'], []);
tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
prodTab(TAB.URGENT, [{ 'Timestamp': new Date(Date.now() - 12 * DAY), 'Trainee': 'Syn Case Neg', 'Category': 'Conduct', 'STATUS': 'Not closed' }]);
wrapAll();
dailyChecks(clock('dailyChecks'));
const sw = S.SENT.filter(m => /Open Urgent Concerns Past 7 Days/.test(m.subject));
ok(sw.length === 1 && sw[0].body.indexOf('Syn Case Neg') >= 0 && sw[0].body.indexOf(NOTE) < 0,
  'the 7-day sweep still escalates it, without the note');

done();
