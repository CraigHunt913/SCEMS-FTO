// v20.8 round 8. Alerts, HOME and the Monday digest (D7, D15, D9, D10; rules
// R10, R7, U, S). Synthetic people only; mail is captured by the stub, never sent.
//
//   node test/tracker-ops-alerts.test.js
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, tab, prodTab, prodRow, ok, section, done } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

// Formatting calls are not under test: unknown sheet / range methods are no-ops.
function lenient(obj) {
  return new Proxy(obj, { get(t, p) {
    if (p in t) { const v = t[p]; if (p === 'getRange' && typeof v === 'function') return function () { return lenient(v.apply(t, arguments)); }; return v; }
    if (typeof p === 'symbol') return undefined; return function () { return lenient({}); }; } });
}
SpreadsheetApp.newDataValidation = () => lenient({});
SpreadsheetApp.BorderStyle = { SOLID: 'SOLID' };
const HANDLERS = ['dailyChecks', 'supervisorDigest', 'traineeStatusCards'];
ScriptApp.getProjectTriggers = () => HANDLERS.map(n => ({ getUniqueId: () => 'T-' + n, getHandlerFunction: () => n }));
const clock = n => ({ triggerUid: 'T-' + n });
const DAY = 86400000;
const ago = d => new Date(Date.now() - d * DAY);
const QUOTA0 = MailApp.getRemainingDailyQuota;

function engineRow(o) { return prodRow('06 PHASE - STATUS ENGINE', o); }
function control(sups) {
  const c = tab(TAB.CONTROL, ['x'], []);
  c.g[4] = ['Overdue days', 5];
  (sups || []).forEach((s, i) => { c.g[4 + i] = c.g[4 + i] || []; c.g[4 + i][12] = s[0]; c.g[4 + i][13] = s[1]; c.g[4 + i][14] = s[2]; });
  return c;
}
function wrapAll() { Object.keys(S.SHEETS).forEach(k => { S.SHEETS[k] = lenient(S.SHEETS[k]); }); }
function dailyBook() {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  MailApp.getRemainingDailyQuota = QUOTA0;
  control();
  prodTab(TAB.EVAL, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
}
function mails(re) { return S.SENT.filter(m => re.test(m.subject)); }

// ---------------------------------------------------------------- //
section('R10: in TEST mode the truncation notice goes to the test inbox only (D7)');
// ---------------------------------------------------------------- //
F.reset();
reportBulkTruncationV20_2_('Supervisor digest', 0, ['A shift']);
ok(S.SENT.length === 1 && S.SENT[0].to === CONFIG.TEST_INBOX, 'direct call in TEST mode: one mail, to the test inbox');
ok(/was truncated/.test(S.SENT[0].subject) && /Would have gone to/.test(S.SENT[0].body),
  'saying who it would have gone to');
F.reset(); S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
reportBulkTruncationV20_2_('Supervisor digest', 0, ['A shift']);
ok(S.SENT.length === 1 && S.SENT[0].to === CONFIG.TCO_EMAIL, 'in LIVE it still reaches the Division Chief of Training');

// The jobs themselves, with the daily quota at its reserve, in TEST mode.
dailyBook(); S.UI = false;
control([['A', 'Syn Supervisor A', 'sup.a@example.org']]);
prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee One', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Program status': 'Active',
  'Email address': 'trainee.one@example.org' }]);
prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto One', 'SHIFT': 'A', 'ACTIVE': 'Y' }]);
tab(TAB.ENGINE, F.PROD_HEADERS['06 PHASE - STATUS ENGINE'], [engineRow({ 'Trainee': 'Syn Trainee One', 'Level': 'EMT', 'Assigned FTO': 'Syn Fto One', 'Phase': 'Phase 2',
  'Shifts Logged': 3, 'Days Since Eval': 2 })]);
tab('09 TRAINEE VIEW', ['TRAINEE'], [['Syn Trainee One', 'EMT', 'x', 'Phase 2', 3, 'Steady', '', '', '', 0, '', '']]);
wrapAll();
MailApp.getRemainingDailyQuota = () => MAIL_ALERT_RESERVE_V20_2;
supervisorDigest(clock('supervisorDigest'));
traineeStatusCards(clock('traineeStatusCards'));
ok(mails(/was truncated/).length === 2, 'both bulk jobs stop at the reserve and say so');
ok(S.SENT.length > 0 && S.SENT.every(m => m.to === CONFIG.TEST_INBOX),
  '0 mails to anyone but the test inbox (' + S.SENT.length + ' captured)');
MailApp.getRemainingDailyQuota = QUOTA0;

// ---------------------------------------------------------------- //
section('HOME NEEDS ACTION and the daily audit-flag count: active trainees only (D15)');
// ---------------------------------------------------------------- //
dailyBook();
prodTab(TAB.MASTER, [
  { 'Trainee': 'Syn Active Bravo', 'Level': 'EMT', 'Program status': 'Active' },
  { 'Trainee': 'Syn Cleared Charlie', 'Level': 'EMT', 'Program status': 'Cleared to Independent Practice' }
]);
prodTab(TAB.ENGINE, []);
tab(TAB.AUDIT, ['TRAINEE', 'ADV vs SCORE', 'REFLECT vs SCORE', 'NO NARRATIVE', 'SILENT RECORD', 'FTO SCOPE', 'PHASE MISMATCH'], [
  ['Syn Active Bravo', 'FLAG', '', '', '', '', ''],
  ['syn  cleared charlie', 'FLAG', 'FLAG', '', '', '', '']
]);
prodTab(TAB.URGENT, []);
const items = collectActionItemsV19_();
const flags = items.filter(i => i.sev === 'FLAG');
ok(flags.length === 1 && flags[0].who === 'Syn Active Bravo',
  'the action panel lists the active trainee\'s FLAG and not the cleared trainee\'s');
wrapAll();
dailyChecks(clock('dailyChecks'));
const au = mails(/Audit Flags Standing/);
ok(au.length === 1 && /Audit Flags Standing : 1$/.test(au[0].subject),
  'dailyChecks counts 1 standing FLAG (the cleared trainee\'s 2 are not counted)');

// ---------------------------------------------------------------- //
section('Rule U: an urgent concern is open until its RESOLUTION is recorded (D9)');
// ---------------------------------------------------------------- //
const NOTE = 'Marked closed, but no resolution is recorded';
// [label, RESOLUTION (TCO), DATE CLOSED, STATUS, open?, note?]
const CASES = [
  ['untouched', '', '', '', true, false],
  ['resolution text only', 'Resolved with the FTO on shift.', '', '', false, false],
  ['resolution is a no-break space', ' ', '', '', true, false],
  ['resolution is a zero-width space', '​﻿', '', '', true, false],
  ['resolution is a stray U+00C2 and spaces', 'Â  ', '', '', true, false],
  ['date closed only', '', ago(10), '', true, true],
  ['STATUS Closed', '', '', 'Closed', true, true],
  ['STATUS Resolved', '', '', 'Resolved', true, true],
  ['STATUS Complete', '', '', 'Complete', true, true],
  ['STATUS No action', '', '', 'No action', true, true],
  ['STATUS Open', '', '', 'Open', true, false],
  ['resolution AND STATUS Closed', 'Coached.', ago(9), 'Closed', false, false]
];
function urgentRow(c, who) {
  return prodRow('04 URGENT CONCERNS RAW', { 'Timestamp': ago(12), 'TRAINING OFFICER CONTACTED': 'Yes', 'Reporter': 'Syn Reporter',
    'Role': 'FTO', 'Trainee': who, 'Date': ago(12), 'Shift': 'A', 'Category': 'Conduct', 'What Happened': 'SYNTHETIC',
    'Action Taken': 'SYNTHETIC', 'RESOLUTION (TCO)': c[1], 'DATE CLOSED': c[2], 'STATUS': c[3], 'OWNER': 'Division Chief of Training' });
}
CASES.forEach((c, i) => {
  dailyBook();
  prodTab(TAB.MASTER, []); prodTab(TAB.ENGINE, []); tab(TAB.AUDIT, ['TRAINEE'], []);
  tab(TAB.URGENT, F.PROD_HEADERS['04 URGENT CONCERNS RAW'], [urgentRow(c, 'Syn Case ' + i)]);
  ok(urgentConcernOpenV20_8_(c[1]) === c[4], c[0] + ' : the shared predicate says ' + (c[4] ? 'OPEN' : 'RESOLVED'));
  ok((openWorkTotalsV20_1_().urgentOpen === 1) === c[4], c[0] + ' : HOME open work agrees');
  wrapAll();
  dailyChecks(clock('dailyChecks'));
  const m = mails(/Open Urgent Concerns Past 7 Days/);
  ok((m.length === 1 && m[0].body.indexOf('Syn Case ' + i) >= 0) === c[4], c[0] + ' : the 7-day sweep ' +
    (c[4] ? 'escalates it' : 'does not escalate it'));
  if (c[4]) ok(m.length === 1 && (m[0].body.indexOf(NOTE) >= 0) === c[5], c[0] + ' : ' + (c[5] ? 'with' : 'without') + ' the note "' + NOTE + '"');
});
// header alias 'RESOLUTION'
dailyBook();
prodTab(TAB.MASTER, []); prodTab(TAB.ENGINE, []); tab(TAB.AUDIT, ['TRAINEE'], []);
const aliasH = F.PROD_HEADERS['04 URGENT CONCERNS RAW'].map(h => (h === 'RESOLUTION (TCO)' ? 'RESOLUTION' : h));
tab(TAB.URGENT, aliasH, [urgentRow(CASES[1], 'Syn Alias'), urgentRow(CASES[0], 'Syn Alias Two')]);
ok(openWorkTotalsV20_1_().urgentOpen === 1, 'the header alias RESOLUTION is read the same way (1 of 2 open)');
wrapAll();
dailyChecks(clock('dailyChecks'));
const am = mails(/Open Urgent Concerns Past 7 Days/);
ok(am.length === 1 && /: 1$/.test(am[0].subject) && am[0].body.indexOf('Syn Alias Two') >= 0,
  'and the sweep escalates only the unresolved one');

// deploymentPreflight's owner / closure-date check reads the same rule.
F.reset();
tab(TAB.URGENT, F.PROD_HEADERS['04 URGENT CONCERNS RAW'], [
  prodRow('04 URGENT CONCERNS RAW', { 'Timestamp': ago(3), 'Trainee': 'Syn Pf One', 'RESOLUTION (TCO)': '\u00A0', 'OWNER': '' }),
  prodRow('04 URGENT CONCERNS RAW', { 'Timestamp': ago(3), 'Trainee': 'Syn Pf Two', 'RESOLUTION (TCO)': 'Coached.', 'DATE CLOSED': '', 'OWNER': 'Division Chief of Training' })
]);
wrapAll();
const realSS = ss, realFto = ftoList_, realTrainees = traineeList_, realLog = Logger.log, pfLog = [];
ss = function () { const b = realSS(); b.getSpreadsheetTimeZone = () => 'America/New_York'; return b; };
ftoList_ = () => []; traineeList_ = () => [];
Logger.log = x => { pfLog.push(String(x)); };
try { deploymentPreflight(); } finally { ss = realSS; ftoList_ = realFto; traineeList_ = realTrainees; Logger.log = realLog; }
const pfText = pfLog.join('\n');
ok(/Open urgent concern has no owner on tab 04 row 5/.test(pfText) && !/Closed urgent concern has no closure date on tab 04 row 5/.test(pfText),
  'deploymentPreflight: a RESOLUTION holding only a no-break space is an OPEN concern (here, with no owner)');
ok(/Closed urgent concern has no closure date on tab 04 row 6/.test(pfText), 'and a resolved one with no DATE CLOSED is still reported');

// ---------------------------------------------------------------- //
section('Rule S: the Monday digest takes the shift from the trainee\'s FTO on 22 FTO ROSTER (D10)');
// ---------------------------------------------------------------- //
function digestBook(masterExtra, sups) {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  S.PROPS[LIVE_FLAG_KEY] = 'LIVE';                 // routing under test; the stub captures every mail
  MailApp.getRemainingDailyQuota = QUOTA0;
  control(sups || [['A', 'Syn Supervisor A', 'sup.a@example.org'], ['B', 'Syn Supervisor B', 'sup.b@example.org']]);
  prodTab(TAB.EVAL, []);
  prodTab(TAB.FTO_ROSTER, [
    { 'FTO NAME': 'Syn Fto One', 'SHIFT': 'A', 'ACTIVE': 'Y' },
    { 'FTO NAME': 'Syn  Fto Two ', 'SHIFT': 'B', 'ACTIVE': 'Y' },
    { 'FTO NAME': 'Syn Fto Three', 'SHIFT': '', 'ACTIVE': 'Y' }
  ]);
  const people = [
    ['Syn Trainee One', 'Syn Fto One', 'Active'], ['Syn Trainee Two', 'syn fto two', 'Active'],
    ['Syn Trainee Three', 'Syn Fto Three', 'Active'], ['Syn Trainee Four', '', 'Active'],
    ['Syn Trainee Five', 'Syn Fto One', 'Cleared to Independent Practice']
  ];
  const mh = F.PROD_HEADERS['01 TRAINEE MASTER'].concat(masterExtra ? ['SHIFT'] : []);
  tab(TAB.MASTER, mh, people.map(p => mh.map(h => h === 'Trainee' ? p[0] : h === 'Training officer' ? p[1] :
    h === 'Program status' ? p[2] : h === 'Level' ? 'EMT' : h === 'SHIFT' ? ((masterExtra || {})[p[0]] || '') : '')));
  tab(TAB.ENGINE, F.PROD_HEADERS['06 PHASE - STATUS ENGINE'], people.map(p => engineRow({ 'Trainee': p[0], 'Level': 'EMT', 'Assigned FTO': p[1], 'Phase': 'Phase 2',
    'Human-Set Status': p[2], 'Shifts Logged': 2, 'Days Since Eval': 1 })));
  tab('09 TRAINEE VIEW', ['TRAINEE'], []);
  wrapAll();
  supervisorDigest(clock('supervisorDigest'));
  const to = addr => S.SENT.filter(m => m.to === addr);
  return { a: to('sup.a@example.org'), b: to('sup.b@example.org'), tco: to(CONFIG.TCO_EMAIL) };
}
const has = (list, who) => list.some(m => String(m.body).indexOf(who) >= 0);
let d = digestBook();
ok(d.a.length === 1 && has(d.a, 'Syn Trainee One') && !has(d.a, 'Syn Trainee Two'),
  'shift A\'s supervisor gets Trainee One (FTO One works A on 22 FTO ROSTER)');
ok(d.b.length === 1 && has(d.b, 'Syn Trainee Two') && !has(d.b, 'Syn Trainee One'),
  'shift B\'s supervisor gets Trainee Two (FTO name matched with the name normaliser)');
ok(d.tco.length === 1 && /shift not recorded/i.test(d.tco[0].subject) &&
  has(d.tco, 'Syn Trainee Three') && has(d.tco, 'Syn Trainee Four') && /shift not recorded/.test(d.tco[0].body),
  'the Training Division copy names Three (FTO has no shift) and Four (no FTO) as "shift not recorded"');
ok(d.tco[0].htmlBody && /Syn Trainee Three : shift not recorded/.test(d.tco[0].htmlBody) && /Syn Trainee Four : shift not recorded/.test(d.tco[0].htmlBody),
  'the HTML copy labels each of them too');
ok(![].concat(d.a, d.b).some(m => /Syn Trainee (Three|Four)/.test(m.body + (m.htmlBody || ''))), 'and no shift supervisor is mailed about them');
ok(!S.SENT.some(m => /Syn Trainee Five/.test(m.body)), 'a cleared trainee is in no copy');
ok(!S.SENT.some(m => /UNASSIGNED/.test(m.subject + m.body)), 'nobody is filed under UNASSIGNED any more');

d = digestBook({ 'Syn Trainee Three': 'B', 'Syn Trainee One': '' });
ok(has(d.b, 'Syn Trainee Three') && !d.tco.some(m => /Syn Trainee Three/.test(m.body)),
  'a SHIFT on 01 TRAINEE MASTER wins: Trainee Three goes to shift B');
ok(has(d.a, 'Syn Trainee One'), 'a blank master SHIFT falls back to the FTO\'s shift');

d = digestBook(null, [['a', 'Syn Supervisor A', 'sup.a@example.org']]);
ok(d.a.length === 1 && has(d.a, 'Syn Trainee One'), 'a control-tab shift key is matched without regard to case');
ok(d.b.length === 0 && d.tco.length === 1 && has(d.tco, 'Syn Trainee Two') && /B shift, no supervisor/.test(d.tco[0].body) &&
  has(d.tco, 'Syn Trainee Three') && /1 on a shift with no supervisor/.test(d.tco[0].subject),
  'a known shift with no supervisor on the control tab goes to the one Training Division copy, labelled');
ok(/2 active trainee\(s\) have no recorded shift/.test(d.a[0].body) && !/Syn Trainee (Two|Three|Four)/.test(d.a[0].body),
  'and the shift A supervisor is told how many have no recorded shift, never who');
MailApp.getRemainingDailyQuota = QUOTA0;

done();
