// v20.8 round 8b, re-review follow-ups (G1-G3, G5; G4 is in tracker-ops-followups.test.js F6).
// Synthetic people only; mail is captured by the stub, never sent.
//
//   G1  rule U note: the lead's one list. STATUS (Normalise, lower case, spaces
//       collapsed) BEGINS WITH closed / resolved / complete / completed / done /
//       case closed / no action, and holds none of the whole-word negations not,
//       never, open, opened, reopen, reopened, re-opened, pending, or a word
//       ending in n't (straight or curly apostrophe). A filled DATE CLOSED also
//       shows the note. The reviewer's 65 STATUS strings.
//   G2  a re-enrolled trainee (an old cleared master row and an active one with
//       the same name) stays on the digest, the overdue mails, HOME and the
//       analytics; two active rows stay visible (fail visible, with the reason).
//   G3  a refused response is read by the production question titles (the eval
//       form's legacy 'Skill Quick Log reminder (... leave blank)' title too), and
//       an urgent row never fills the Division-only columns from appended answers.
//   G5  a name that cleans to '' (blank, spaces, invisible characters) matches no
//       row, not even a row whose name cell is blank.
//
//   node test/tracker-ops-rereview.test.js
process.env.TZ = 'America/New_York';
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
const HANDLERS = ['dailyChecks', 'supervisorDigest', 'traineeStatusCards'];
ScriptApp.getProjectTriggers = () => HANDLERS.map(n => ({ getUniqueId: () => 'T-' + n, getHandlerFunction: () => n,
  getTriggerSourceId: () => '' }));
const clock = n => ({ triggerUid: 'T-' + n });
const DAY = 86400000;
const ago = d => new Date(Date.now() - d * DAY);
const QUOTA0 = MailApp.getRemainingDailyQuota;
function wrapAll() { Object.keys(S.SHEETS).forEach(k => { S.SHEETS[k] = lenient(S.SHEETS[k]); }); }
const subj = m => String(m.subject).replace('[TEST MODE] ', '');
const text = m => String(m.body || '') + String(m.htmlBody || '');

// ================================================================= //
section('G1. Rule U note: the lead\'s list, on the reviewer\'s 65 STATUS strings');
// ================================================================= //
const NOTE = 'Marked closed, but no resolution is recorded';
const cols = { resolution: 0, status: 1, dateClosed: 2 };
// [STATUS, note expected under the lead's text]
const LEAD_CASES = [
  // begins with a listed word, no negation
  ['Closed', true], ['CLOSED', true], ['closed.', true], ['Closed?', true], ['Closed by TCO', true], ['Closed/Resolved', true],
  ['Closed-out', true], ['Case closed', true], ['Case Closed', true], ['Resolved', true], ['Complete', true],
  ['Completed by FTO', true], ['Done', true], ['Done?', true], ['No action', true], ['No action needed', true], ['No  action', true],
  // not a listed word: 'close' is not on the list, and a listed word must end at a word boundary
  ['Close', false], ['Close out', false], ['Closes', false], ['Closing', false], ['Closure', false], ['Closedown', false],
  // a listed word that does not begin STATUS
  ['Was closed', false], ['Already closed', false], ['Marked complete', false], ['Was resolved', false], ['Case resolved', false],
  ['Concern closed', false], ['TCO: closed', false], ['- Closed', false], ['1. Closed', false], ['"Closed"', false],
  // a whole-word negation
  ['Not closed', false], ['Closed, not resolved', false], ['Never closed', false], ['Open', false], ['Reopened', false],
  ['Re-opened', false], ['Closed (re-opened)', false], ['Closed - opened in error', false], ['Closed then reopened', false],
  ['Closed, reopen if needed', false], ['Pending closure', false], ['Resolved - pending review', false],
  ["Closed; can't confirm", false], ['Closed; can\u2019t confirm', false],
  // not negations: 'cannot', 'noted', 'notified', 'opening'
  ['Closed; cannot confirm', true], ['Done - noted', true], ['Closed (notified TCO)', true], ['Completed - opening new case', true],
  // neither
  ['Incomplete', false], ['Unresolved', false], ['Not complete', false], ['No further action', false],
  ['No action taken yet, pending', false], ['Handled', false], ['Finished', false], ['In progress', false],
  ['Opened and closed', false], ["Shouldn't be closed", false],
  // Normalise first: zero-width characters, a leading space, U+FEFF, a stray U+00C2
  ['Clos\u200Bed', true], [' Closed', true], ['Closed\uFEFF', true], ['Cl\u00C2osed', true]
];
ok(LEAD_CASES.length === 65, 'the reviewer\'s 65 strings');
LEAD_CASES.forEach(c => {
  const st = urgentConcernStateV20_8_(['', c[0], ''], cols);
  ok(st.open === true && (st.note === NOTE) === c[1],
    'STATUS ' + JSON.stringify(c[0]) + ' : open, ' + (c[1] ? 'with' : 'without') + ' the note');
});
ok(typeof URGENT_CLOSED_STARTS_V20_8 !== 'undefined' &&
  JSON.stringify(URGENT_CLOSED_STARTS_V20_8) === JSON.stringify(['closed', 'resolved', 'complete', 'completed', 'done', 'case closed', 'no action']),
  'the begins-with list is exactly the lead\'s seven');
ok(typeof URGENT_NEGATIONS_V20_8 !== 'undefined' &&
  JSON.stringify(URGENT_NEGATIONS_V20_8) === JSON.stringify(['not', 'never', 'open', 'opened', 'reopen', 'reopened', 're-opened', 'pending']),
  'the whole-word negations are exactly the lead\'s eight (plus any word ending in n\'t)');
[[['', 'Not closed', '11/20/2026'], true], [['', 'Open', 'x'], true], [['', 'Close', '11/20/2026'], true],
 [['', '', ' '], false], [['', '', '\u200B'], false], [['', '', '\u00A0'], false], [['', '', ''], false]].forEach(c => {
  const st = urgentConcernStateV20_8_(c[0], cols);
  ok(st.open === true && (st.note === NOTE) === c[1], 'STATUS ' + JSON.stringify(c[0][1]) + ', DATE CLOSED ' +
    JSON.stringify(c[0][2]) + ' : ' + (c[1] ? 'a filled DATE CLOSED shows the note' : 'a blank DATE CLOSED (after Normalise) does not'));
});
ok(LEAD_CASES.every(c => { const st = urgentConcernStateV20_8_(['Coached.', c[0], '11/20/2026'], cols); return st.open === false && st.note === ''; }),
  'a recorded resolution closes the row and never shows the note (rule U unchanged)');

// ================================================================= //
section('G2. A re-enrolled trainee (a cleared row and an active row, one name) stays visible');
// ================================================================= //
const CLEARED = 'Cleared to Independent Practice';
function reBook(people) {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
  MailApp.getRemainingDailyQuota = QUOTA0;
  const c = tab(TAB.CONTROL, ['x'], []);
  c.g[4] = ['Overdue days', 5]; c.g[5] = [];
  c.g[4][5] = 'Syn Fto A'; c.g[4][6] = 'A'; c.g[5][5] = 'Syn Fto B'; c.g[5][6] = 'B';          // F5:G29 (remindOverdue_)
  c.g[4][12] = 'A'; c.g[4][13] = 'Syn Supervisor A'; c.g[4][14] = 'sup.a@example.org';           // M5:O8
  c.g[5][12] = 'B'; c.g[5][13] = 'Syn Supervisor B'; c.g[5][14] = 'sup.b@example.org';
  prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto A', 'SHIFT': 'A', 'ACTIVE': 'Y' }, { 'FTO NAME': 'Syn Fto B', 'SHIFT': 'B', 'ACTIVE': 'Y' }]);
  prodTab(TAB.MASTER, people.map(p => ({ 'Trainee': p[0], 'Level': 'EMT', 'Training officer': p[1], 'Current Phase': 'Phase 2',
    'Program status': p[2], 'Phase started': ago(20) })));
  tab(TAB.ENGINE, F.PROD_HEADERS['06 PHASE - STATUS ENGINE'], people.map(p => prodRow('06 PHASE - STATUS ENGINE',
    { 'Trainee': p[0], 'Level': 'EMT', 'Assigned FTO': p[1], 'Phase': 'Phase 2', 'Human-Set Status': p[2], 'Shifts Logged': 3,
      'Days Since Eval': 12, 'Computed Status': 'Needs Attention', 'DAYS IN PHASE': 20 })));
  prodTab(TAB.EVAL, []); prodTab(TAB.URGENT, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
  tab(TAB.AUDIT, ['TRAINEE'], []);
  tab('09 TRAINEE VIEW', ['TRAINEE'], []);
  wrapAll();
}
const engineNames = () => engineRows_().map(r => r[0]);
let sent2;
function run(fn) { S.SENT.length = 0; fn(); return S.SENT.slice(); }
const ORDERS = [['cleared row first', [['Syn Re Enrolled', 'Syn Fto B', CLEARED], ['Syn Re Enrolled', 'Syn Fto A', 'Active']]],
                ['active row first', [['Syn Re Enrolled', 'Syn Fto A', 'Active'], ['Syn Re Enrolled', 'Syn Fto B', CLEARED]]]];
ORDERS.forEach(o => {
  const L = '(' + o[0] + ') ';
  reBook(o[1]);
  ok(JSON.stringify(engineNames()) === JSON.stringify(['Syn Re Enrolled']), L + 'the active trainee\'s engine row is active (one row, not 0)');
  let sent = run(() => supervisorDigest(clock('supervisorDigest')));
  const supA = sent.filter(m => m.to === 'sup.a@example.org');
  ok(supA.length === 1 && text(supA[0]).indexOf('Syn Re Enrolled') >= 0, L + 'the Monday digest: supervisor A (the active row\'s shift) names the trainee');
  ok(!sent.some(m => m.to === 'sup.b@example.org' && text(m).indexOf('Syn Re Enrolled') >= 0), L + 'and supervisor B (the cleared row\'s shift) does not');
  sent = run(() => dailyChecks(clock('dailyChecks')));
  const od = sent.filter(m => /^Overdue : No Evaluation/.test(subj(m)));
  ok(od.length === 1 && /: 1 Trainee\(s\)$/.test(subj(od[0])) &&
    od[0].body.indexOf('Syn Re Enrolled : last evaluation 12 days ago (FTO: Syn Fto A)') >= 0,
    L + 'the daily overdue mail names the trainee, with the active row\'s FTO');
  reBook(o[1]);
  sent = run(() => remindOverdue_());
  ok(sent.some(m => subj(m) === 'Evaluation Overdue : Syn Re Enrolled : 12 Days' && String(m.to).indexOf('sup.a@example.org') >= 0),
    L + 'the overdue reminder goes to supervisor A');
  const home = collectActionItemsV19_().filter(i => i.sev === 'OVERDUE');
  ok(home.length === 1 && home[0].who === 'Syn Re Enrolled' && home[0].owner === 'Syn Fto A', L + 'HOME NEEDS ACTION lists the trainee OVERDUE');
  const sc = computeAnalyticsV20_1_().values.statusCounts;
  ok(sc['Closed / Released'] === 1 && sc['Needs Attention'] === 1,
    L + 'the analytics count the cleared row as Closed / Released and the active row by its status (' + JSON.stringify([sc['Closed / Released'], sc['Needs Attention']]) + ')');
});

reBook([['Syn Re Enrolled', 'Syn Fto A', CLEARED], ['Syn Re Enrolled', 'Syn Fto Unrostered', 'Active']]);
sent2 = run(() => supervisorDigest(clock('supervisorDigest')));
ok(sent2.some(m => m.to === CONFIG.TCO_EMAIL && /TRAINING DIVISION COPY/i.test(text(m)) && text(m).indexOf('Syn Re Enrolled') >= 0) &&
  !sent2.some(m => /^sup\./.test(m.to) && text(m).indexOf('Syn Re Enrolled') >= 0),
  'the active row\'s FTO is on no roster: the Training Division copy names the re-enrolled trainee (shift not recorded)');

reBook([['Syn Twice Active', 'Syn Fto A', 'Active'], ['Syn Twice Active', 'Syn Fto B', 'Active']]);
ok(engineNames().length === 2, 'two ACTIVE rows with one name: both stay visible (fail visible, not dropped)');
sent2 = run(() => supervisorDigest(clock('supervisorDigest')));
ok(!sent2.some(m => /^sup\./.test(m.to) && text(m).indexOf('Syn Twice Active') >= 0) &&
  sent2.some(m => m.to === CONFIG.TCO_EMAIL && text(m).indexOf('Syn Twice Active') >= 0 && /more than one trainee row on 01 TRAINEE MASTER matches this name/.test(text(m))),
  'the digest names them to the Training Division only, with the reason "more than one trainee row ... matches this name"');
ok(collectActionItemsV19_().filter(i => i.sev === 'OVERDUE' && i.who === 'Syn Twice Active').length === 2, 'HOME lists them');

reBook([['Syn All Cleared', 'Syn Fto A', CLEARED], ['Syn All Cleared', 'Syn Fto B', 'Closed / Released']]);
ok(engineNames().length === 0, 'every row of the name cleared or closed: still dropped (unchanged)');
sent2 = run(() => supervisorDigest(clock('supervisorDigest')));
ok(!sent2.some(m => text(m).indexOf('Syn All Cleared') >= 0), 'and on no digest');
sent2 = run(() => dailyChecks(clock('dailyChecks')));
ok(!sent2.some(m => text(m).indexOf('Syn All Cleared') >= 0), 'and on no overdue mail');
ok(collectActionItemsV19_().filter(i => i.sev === 'OVERDUE').length === 0, 'and not on HOME');
ok(computeAnalyticsV20_1_().values.statusCounts['Closed / Released'] === 2, 'and both rows count as Closed / Released');

// ================================================================= //
section('G3. A refused response is read by the production question titles');
// ================================================================= //
// The 35 question titles of the production shift-evaluation form (header names only).
const PROD_EVAL = ['Timestamp', 'FTO name', 'Trainee', 'Certification level', 'Entry profile', 'Current phase', 'Shift date',
  'Shift', 'Unit / station', 'Calls run this shift', 'Trainee role on calls', 'Focus area this shift', 'Assessment', 'Treatment',
  'Communication', 'Documentation', 'Scene Leadership', 'Professionalism', 'Any domain scored 1 or 5?',
  'Documented Situation narrative', 'Call number(s)', 'One clear strength', 'One thing to improve', 'Next shift focus',
  'Skill Quick Log reminder (legacy field \u00E2\u20AC\u201D leave blank)', 'Red flag this shift?', 'Red flag detail',
  'Controlled-substance issue?', 'Documentation issue?', 'Not Responding to Training?', 'Prior coaching and remediation provided',
  'What is still not improving', 'Request advancement review?', 'Division Chief of Training review needed?',
  'Clinical disagreement to the Medical Director?'];
function hubBook() {
  F.reset(); S.UI = false; S.ACTIVE = '';
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.REFLECT, []); prodTab(TAB.URGENT, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
}
function response(sheetName, H, v) {
  const resp = tab(sheetName, H, [], 1);
  resp.g.push(v);
  const row = resp.g.length;
  return { range: resp.getRange(row, 1, 1, v.length), values: v.slice() };
}
function submitResponse(sheetName, H, v) {
  const e = response(sheetName, H, v);
  let threw = '';
  try { onHubFormSubmit({ range: e.range, values: e.range.getDisplayValues()[0] }); } catch (x) { threw = x.message; }
  return threw;
}
const isNotice = m => /^ACTION REQUIRED : Form Submission Not Processed/.test(subj(m));
[['the production title (as the export reads it)', PROD_EVAL[24]],
 ['the same title with its em dash', 'Skill Quick Log reminder (legacy field \u2014 leave blank)']].forEach(c => {
  hubBook();
  const H = PROD_EVAL.slice(); H[24] = c[1]; H.push('New question added by the Division');
  const v = H.map((h, i) => i === 0 ? new Date() : 'answer ' + i);
  v[EV.TRAINEE] = 'Syn Trainee Alpha'; v[24] = 'SYN QUICK LOG ANSWER';
  const read = refusedResponseValuesV20_8_(response('Form Responses 26', H, v), 'eval', TAB.EVAL);
  ok(read.byPosition.length === 0 && read.missing.length === 0 && read.values[24] === 'SYN QUICK LOG ANSWER',
    'eval, ' + c[0] + ': every column is read by its title, none by position (' + JSON.stringify(read.byPosition) + ')');
});
hubBook();
const HM = PROD_EVAL.slice(0, 8).concat(['A question inserted mid-form'], PROD_EVAL.slice(8));
const vm = HM.map((h, i) => i === 0 ? new Date() : h === 'A question inserted mid-form' ? 'INSERTED' : 'answer for ' + h);
vm[HM.indexOf('Trainee')] = 'Syn Trainee Alpha';
const threwM = submitResponse('Form Responses 26', HM, vm);
const nM = S.SENT.filter(isNotice);
ok(/wider than/.test(threwM) && nM.length === 1 && !/Read by position/.test(nM[0].body) && !/Not found on the response/.test(nM[0].body),
  'eval on the production shape with a question inserted mid-form: refused, and the notice reads every answer by title');
hubBook();
const URGENT_FORM = ['Timestamp', 'Have you called or texted the Division Chief of Training?', 'Your name', 'Your role',
  'Trainee involved', 'Date', 'Shift', 'Category', 'What happened', 'Immediate action taken'];
const UH = URGENT_FORM.slice(0, 4).concat(['New question added by the Division'], URGENT_FORM.slice(4),
  ['Appended question 1', 'Appended question 2', 'Appended question 3', 'Appended question 4']);
const uv = UH.map((h, i) => i === 0 ? new Date() : h === 'Trainee involved' ? 'Syn Trainee Alpha' : h === 'Category' ? 'Conduct' :
  /^Appended/.test(h) ? 'APPENDED ' + i : 'x');
const ur = refusedResponseValuesV20_8_(response('Form Responses 28', UH, uv), 'urgent', TAB.URGENT);
ok(ur.values.length >= 10 && ur.values.slice(10).every(x => x === '') && !ur.values.some(x => /^APPENDED/.test(String(x))),
  'urgent: RESOLUTION (TCO), DATE CLOSED, STATUS and OWNER are never filled from appended answers (' + JSON.stringify(ur.values.slice(10)) + ')');
ok(!ur.byPosition.concat(ur.missing).some(l => /RESOLUTION|DATE CLOSED|STATUS|OWNER/.test(l)),
  'and are not listed as read by position or missing (' + JSON.stringify(ur.byPosition.concat(ur.missing)) + ')');
ok(ur.values[4] === 'Syn Trainee Alpha' && ur.values[7] === 'Conduct', 'the form questions are still read by title');
hubBook();
submitResponse('Form Responses 28', UH, uv);
const un = S.SENT.filter(isNotice);
ok(un.length === 1 && !/Read by position/.test(un[0].body) && !/RESOLUTION/.test(un[0].body),
  'and the urgent notice lists no Division-only column');

// ================================================================= //
section('G5. A name that cleans to \'\' matches nothing, not even a blank name cell');
// ================================================================= //
const BLANKS = ['', ' ', '\u200B', '\u00A0', '\u00C2', '\uFEFF\u200B ', null];
function blankBook() {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
  MailApp.getRemainingDailyQuota = QUOTA0;
  const c = tab(TAB.CONTROL, ['x'], []); c.g[4] = ['Overdue days', 5];
  c.g[4][12] = 'A'; c.g[4][13] = 'Syn Supervisor A'; c.g[4][14] = 'sup.a@example.org';
  prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto A', 'SHIFT': 'A', 'ACTIVE': 'Y' }]);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Named', 'Level': 'EMT', 'Training officer': 'Syn Fto A', 'Current Phase': 'Phase 2',
    'Program status': 'Active', 'Email address': 'syn.named@example.org', 'Phase started': ago(20) }]);
  const eng = (name, n) => prodRow('06 PHASE - STATUS ENGINE', { 'Trainee': name, 'Level': 'EMT', 'Assigned FTO': 'Syn Fto A',
    'Phase': 'Phase 2', 'Human-Set Status': 'Active', 'Shifts Logged': n, 'Days Since Eval': 2, 'Computed Status': 'On Track', 'MIN SHIFTS': 'Met (blank row)' });
  tab(TAB.ENGINE, F.PROD_HEADERS['06 PHASE - STATUS ENGINE'], [eng('', 9), eng('\u200B', 8), eng('Syn Named', 1)]);
  const mrow = (name) => { const r = new Array(20).fill(''); r[0] = name; r[1] = 'BLANK-ROW SKILL'; r[6] = 'SIGNED OFF'; r[7] = 'SIGNED OFF';
    r[9] = 'SYN-01'; r[10] = 4; r[11] = 2; r[12] = 3; r[13] = 2; return r; };
  tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, [mrow(''), mrow('\u200B')]);
  const vrow = (name) => { const r = new Array(12).fill(''); r[0] = name; r[1] = 'EMT'; r[6] = 'BLANK-ROW STRENGTH'; r[8] = 'BLANK-ROW FOCUS'; return r; };
  tab('09 TRAINEE VIEW', ['TRAINEE'], [vrow(''), vrow('\u200B')]);
  prodTab(TAB.EVAL, [{ 'Timestamp': ago(3), 'FTO': 'Syn Fto A', 'Trainee': '', 'Strength': 'BLANK-ROW STRENGTH', 'Shift Date': ago(3) },
                     { 'Timestamp': ago(2), 'FTO': 'Syn Fto A', 'Trainee': '\u200B', 'Strength': 'BLANK-ROW STRENGTH', 'Shift Date': ago(2) }]);
  prodTab(TAB.SKILL_EVIDENCE, [{ 'EVENT ID': 'EV-B1', 'TIMESTAMP': ago(3), 'SHIFT DATE': ago(3), 'TRAINEE': '', 'SKILL ID': 'SYN-01', 'SKILL': 'BLANK-ROW SKILL', 'Accepted?': 'ACCEPTED' },
                               { 'EVENT ID': 'EV-B2', 'TIMESTAMP': ago(2), 'SHIFT DATE': ago(2), 'TRAINEE': '\u200B', 'SKILL ID': 'SYN-01', 'SKILL': 'BLANK-ROW SKILL', 'Accepted?': 'ACCEPTED' }]);
  prodTab(TAB.URGENT, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
  tab(TAB.AUDIT, ['TRAINEE'], []);
  wrapAll();
}
blankBook();
BLANKS.forEach(n => {
  const L = 'name ' + JSON.stringify(n) + ': ';
  const hs = handoverSkillsV19_(n);
  ok(hs.signed.length + hs.progress.length + hs.ready.length === 0, L + 'handover skills: none (blank matrix rows are not this person)');
  const f = snapshotFactsV19_(n);
  ok(f.evals === 0 && f.strength === '' && f.focus === '', L + 'snapshot facts: no engine, strength or focus from a blank row');
  ok(latestFocusV19_(n) === '' && latestStrengthV19_(n) === '', L + 'latest focus / strength: none');
  ok(traineeEventsV19_(n).length === 0, L + 'skill events: none');
  const ts = traineeSkillsV19_(n);
  ok(['signed', 'ready', 'progress', 'all'].every(k => !ts[k] || ts[k].length === 0), L + 'trainee skills: none');
  ok(compactEvidenceV19_(n, 'SYN-01') === '', L + 'compact evidence: none');
  ok(shiftProgressV19_(n).ok === false, L + 'shift progress: not found');
  ok(handoverHtmlV19_(n, 'Syn Requester', 'SYNTHETIC') === null && handoverCardBodyV19_(n) === null, L + 'no handover card or mail is built');
});
const named = snapshotFactsV19_('Syn Named');
ok(named.evals === 1 && handoverHtmlV19_('Syn Named', 'Syn Requester', 'SYNTHETIC') !== null, 'a real name still finds its own rows');

// A Training Decision Record with a blank TRAINEE does not touch a blank-named queue item or 16 row.
blankBook();
const q12 = S.SHEETS[TAB.QUEUE];
q12.g.push([ago(1), '', 'NRT : decision due', 'Division Chief of Training', ago(-2), '', '', '', '', '']);
q12.g.push([ago(1), '\u200B', 'NRT : decision due', 'Division Chief of Training', ago(-2), '', '', '', '', '']);
const qBefore = JSON.stringify(q12.g);
const d16 = S.SHEETS[TAB.DECISIONS];
d16.g.push([ago(5), 'Syn Filer', 'Division Chief of Training', '', 'NRT outcome', 'Extend', 'SYNTHETIC', '', 'SYN PHASE ON A BLANK ROW']);
const d16Before = JSON.stringify(d16.g);
['', '\u200B'].forEach(n => decisionAlerts_([new Date(), 'Syn Filer', 'Division Chief of Training', n, 'NRT outcome', 'Extend', 'SYNTHETIC']));
ok(JSON.stringify(q12.g) === qBefore, 'a decision naming no trainee closes no blank-named Decision Queue item');
ok(JSON.stringify(d16.g) === d16Before, 'and stamps no phase on a blank-named 16 DECISIONS RAW row');
ok(S.SYSLOG.some(l => l.kind === 'DECISION PHASE NOT STAMPED' && /blank/i.test(l.detail)), 'and the log says the trainee name is blank');

// Digest and status cards: a blank engine / view row is mailed to nobody.
blankBook();
let sent5 = run(() => supervisorDigest(clock('supervisorDigest')));
ok(!sent5.some(m => /BLANK-ROW/.test(text(m))) && sent5.filter(m => m.to === 'sup.a@example.org').length === 1 &&
  /1 trainee\(s\) on your shift/.test(sent5.filter(m => m.to === 'sup.a@example.org')[0].htmlBody),
  'the Monday digest carries the named trainee only (no blank-named engine row)');
sent5 = run(() => traineeStatusCards(clock('traineeStatusCards')));
ok(!sent5.some(m => /BLANK-ROW/.test(text(m))), 'no status card carries a blank-named view row');

// The skills evidence gap count: a response with no trainee or FTO name is not matched to blank-named evidence by name.
blankBook();
prodTab(TAB.SKILL_EVIDENCE, [{ 'EVENT ID': 'EV-B3', 'TIMESTAMP': ago(1), 'SHIFT DATE': ago(1), 'TRAINEE': '\u200B', 'FTO': '',
  'SKILL ID': 'SYN-01', 'SOURCE FORM': FORM_TITLES.SKILLS_COMBINED, 'Accepted?': 'ACCEPTED' }]);
tab('Form Responses 9', ['Timestamp', 'FTO name', 'Trainee', 'Shift date', 'Skill', 'Attestation'],
  [[ago(1), '', ' ', ago(1), 'Syn Skill', 'Yes']], 1);
const gaps = skillsEvidenceGapsV20_8_();
ok(gaps.responses === 1 && gaps.withEvidence === 0 && gaps.none === 1,
  'the evidence-gap count does not pair a nameless response with nameless evidence (' + JSON.stringify([gaps.responses, gaps.withEvidence, gaps.none]) + ')');

done();
