// SCEMS v20.8 — status and dashboards agree with the records (Phase-1 D
// checklist item 11, A-R10), and the read-only reconciliation preview.
//
// Production-SHAPED synthetic book: the master carries the live mix of
// Program status values (6 Cleared to Independent Practice, 2 Closed /
// Released, 2 Formal Remediation, 2 blank), the status engine carries the
// live COMPUTED STATUS strings ("Cleared to Independent Practice (engine:
// Delayed)"), every decision-queue item is CLOSED, and one urgent concern has
// no STATUS, no resolution and no close date. Names are invented.
//   node test/tracker-dashboards.test.js
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };
const snapshot = () => JSON.stringify(Object.keys(S.SHEETS).sort().map(n => [n, S.SHEETS[n].g]));

const PEOPLE = [
  ['Syn Alpha', 'EMT', 'Phase 1', ''], ['Syn Bravo', 'Paramedic', 'Phase 1', ''],
  ['Syn Charlie', 'EMT', 'Phase 4', 'Cleared to Independent Practice'], ['Syn Delta', 'Advanced EMT', 'Phase 4', 'Cleared to Independent Practice'],
  ['Syn Echo', 'EMT', 'Phase 2', 'Formal Remediation'], ['Syn Foxtrot', 'EMT', 'Phase 4', 'Closed / Released'],
  ['Syn Golf', 'EMT', 'Phase 4', 'Cleared to Independent Practice'], ['Syn Hotel', 'EMT', 'Phase 4', 'Cleared to Independent Practice'],
  ['Syn India', 'EMT', 'Phase 4', 'Cleared to Independent Practice'], ['Syn Juliet', 'EMT', 'Phase 4', 'Cleared to Independent Practice'],
  ['Syn Kilo', 'EMT', 'Phase 2', 'Formal Remediation'], ['Syn Lima', 'EMT', 'Phase 4', 'Closed / Released']];
const DAYS = [null, null, 110, 108, 59, 111, 115, 111, 105, 105, 21, null];
function book() {
  F.reset();
  tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 14];
  prodTab(TAB.MASTER, PEOPLE.map(p => ({ 'Trainee': p[0], 'Level': p[1], 'Current Phase': p[2], 'Program status': p[3],
    'Training officer': 'Syn Fto', 'Phase started': daysAgo(120) })));
  prodTab(TAB.ENGINE, PEOPLE.map((p, i) => {
    const eng = DAYS[i] === null ? 'No Evals Yet' : (DAYS[i] > 14 ? 'Delayed' : 'On Track');
    return { 'Trainee': p[0], 'Level': p[1], 'Assigned FTO': 'Syn Fto', 'Phase': p[2], 'Human-Set Status': p[3],
      'Shifts Logged': DAYS[i] === null ? 0 : 3, 'Days Since Eval': DAYS[i] === null ? '' : DAYS[i],
      'Computed Status': p[3] ? p[3] + ' (engine: ' + eng + ')' : eng, 'DAYS IN PHASE': 25 };
  }));
  prodTab(TAB.EVAL, []);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [
    [daysAgo(100), 'Syn Charlie', 'Advancement review', 'Division Chief of Training', daysAgo(97), 'Released', 'Division Chief of Training', daysAgo(99), 'CLOSED'],
    [daysAgo(100), 'Syn Echo', 'NRT outcome : extend / reassign / release', 'Division Chief of Training', daysAgo(97), '', '', '', 'CLOSED']]);
  prodTab(TAB.URGENT, [{ 'Timestamp': daysAgo(140), 'Trainee': 'Syn Echo', 'Category': 'Conduct', 'OWNER': 'Division Chief of Training' }]);
  prodTab(TAB.SKILL_VALIDATION, []);
  prodTab(TAB.DECISIONS, []);
  tab('13 AUDIT - EXCEPTION LOG', ['TRAINEE'], []);
  tab('HOME', null, [], 1);
}
const ACTIVE = ['Syn Alpha', 'Syn Bravo', 'Syn Echo', 'Syn Kilo'];
const INACTIVE = PEOPLE.filter(p => ACTIVE.indexOf(p[0]) < 0).map(p => p[0]);

// ---------------------------------------------------------------- //
section('Item 11  one definition of "active" for every status consumer');
// ---------------------------------------------------------------- //
book();
const res = computeAnalyticsV20_1_();
ok(res.activeCount === 4, 'active trainees = 4 of 12 (HOME showed 11): ' + res.activeCount);
ok(res.values.statusCounts['Delayed'] === 2 && res.values.statusCounts['Closed / Released'] === 8,
   'ANALYTICS: Delayed counts only active trainees (2 in remediation), not 9; the 8 cleared/closed are Closed: ' +
   JSON.stringify(res.values.statusCounts));
ok(res.values.byLevel.EMT + res.values.byLevel['Advanced EMT'] + res.values.byLevel.Paramedic === 4, 'by-level counts add up to the active 4');

const items = collectActionItemsV19_();
ok(!items.some(it => INACTIVE.indexOf(it.who) >= 0),
   'HOME action items name no Cleared/Closed trainee (production: 7 of 8 OVERDUE items were for them)');
ok(items.some(it => it.who === 'Syn Echo' && it.sev === 'OVERDUE'), 'an active trainee who is overdue is still listed');
ok(!items.some(it => (it.sev === 'DUE' || it.sev === 'BREACHED') && /h left|PAST DEADLINE|NRT outcome|Advancement review/.test(it.detail)),
   'no DUE decision item while every 12 DECISION QUEUE row is CLOSED (STATUS read, not only DECISION)');
ok(engineRows_().every(r => ACTIVE.indexOf(r[0]) >= 0) && engineRows_().length === 4, 'engineRows_() returns the 4 active trainees only');

const work = openWorkTotalsV20_1_();
ok(work.urgentOpen === 1, 'an urgent concern with blank STATUS, no resolution and no close date is OPEN work (HOME said 0)');
book();
S.SHEETS[TAB.URGENT].g[4][F.PROD_HEADERS[TAB.URGENT].indexOf('RESOLUTION (TCO)')] = 'resolved by synthetic action';
ok(openWorkTotalsV20_1_().urgentOpen === 0, 'once it has a resolution it is no longer open');

book();
let panelRebuilt = 0;
const realPanel = refreshActionPanelV19_;
refreshActionPanelV19_ = function () { panelRebuilt++; return 'ok'; };
refreshAnalyticsV20_1_ = () => {};
dailyChecks();
refreshActionPanelV19_ = realPanel;
ok(panelRebuilt === 1, 'the daily job rebuilds the HOME action panel (it went stale: "67h left" on items closed months ago)');
const overdueMail = S.SENT.filter(m => /^\[TEST MODE\] Overdue|^Overdue/.test(m.subject));
ok(overdueMail.length === 1 && INACTIVE.every(n => overdueMail[0].body.indexOf(n) < 0) && /Syn Echo/.test(overdueMail[0].body),
   'the daily overdue mail names only active trainees');
ok(S.SHEETS.HOME.g[6] && S.SHEETS.HOME.g[6][1] === 4 && S.SHEETS.HOME.g[6][7] >= 1,
   'HOME tiles after the daily job: ACTIVE TRAINEES 4, OPEN DECISIONS counts the open urgent concern');

const boardSrc = installRosterBoard.toString();
ok(/REGEXMATCH\(LOWER\(' \+ E \+ '!\$F\$' \+ er/.test(boardSrc) && /closed\|released\|cleared\|independent\|withdraw\|archiv/.test(boardSrc),
   'the ORIENTATION BOARD formulas leave Cleared/Closed rows blank (takes effect when the HOME layout is next rebuilt)');

// ---------------------------------------------------------------- //
section('D-11 leftovers  the HOME reminder box, the queue closure rule, engine rows past 44');
// ---------------------------------------------------------------- //
book();
remindOverdue_();
const reminders = S.SENT.filter(m => /Evaluation Overdue/.test(m.subject));
ok(reminders.length === 2 && reminders.every(m => /Syn Echo|Syn Kilo/.test(m.subject)),
   'the HOME "remind overdue" box mails only about ACTIVE overdue trainees (it mailed about the cleared ones): ' +
   reminders.map(m => m.subject.replace(/^.*Overdue : /, '')).join(' | '));
const ENG = S.SHEETS[TAB.ENGINE].g;
ok(ENG[8][22] instanceof Date && ENG[14][22] instanceof Date && !(ENG[6][22] instanceof Date),
   'and the snooze stamp lands on each reminded trainee\'s own engine row, not a cleared one');

const CLOSED_ROW = [daysAgo(6), 'Syn Echo', 'Advancement review', 'Division Chief of Training', daysAgo(3), '', '', '', 'CLOSED'];
book();
tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [CLOSED_ROW, [daysAgo(6), 'Syn Kilo', 'Advancement review', 'Division Chief of Training', daysAgo(3), '', '', '', ' closed ']]).maxRows = 300;
refreshActionPanelV19_ = () => 'ok'; refreshAnalyticsV20_1_ = () => {};
dailyChecks();
ok(!S.SENT.some(m => /72-Hour/.test(m.subject)), 'an item whose STATUS reads CLOSED (blank DECISION) gets no 72-hour BREACH mail');
ok(openQueueRowV19_('Syn Echo', 'Advancement') === -1, 'decisionAlerts_ will not write into it (openQueueRowV19_ skips it)');
ok(!collectActionItemsV19_().some(it => /Advancement review/.test(it.detail)), 'HOME lists no action for it');
ok(openWorkTotalsV20_1_().generalDecisionsOpen === 0, 'and the open-work total does not count it (any letter case)');
ok(decisionQueueRowClosedV20_8_(['', 'x', 'y', '', '', 'Approved', '', '', '']) && decisionQueueRowClosedV20_8_(CLOSED_ROW) &&
   !decisionQueueRowClosedV20_8_(['', 'x', 'y', '', '', '', '', '', 'OPEN']), 'one closure rule: DECISION filled, or STATUS reads CLOSED');
refreshActionPanelV19_ = realPanel;

book();
const far = [];
for (let i = 0; i < 45; i++) far.push({ 'Trainee': 'Syn Filler ' + i, 'Level': 'EMT', 'Current Phase': 'Phase 1', 'Program status': 'Active' });
far.push({ 'Trainee': 'Syn Zulu', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active', 'Training officer': 'Syn Fto' });
prodTab(TAB.MASTER, far);
prodTab(TAB.ENGINE, far.map((p, i) => ({ 'Trainee': p['Trainee'], 'Level': 'EMT', 'Phase': p['Current Phase'],
  'Shifts Logged': i === 45 ? 7 : 1, 'Days Since Eval': i === 45 ? 3 : 1, 'DAYS IN PHASE': 10 })));
ok(S.SHEETS[TAB.ENGINE].getLastRow() === 50, 'a trainee on engine row 50 (past the old 40-row window)');
ok(snapshotFactsV19_('Syn Zulu').evals === 7, 'is read by the snapshot facts (status cards)');
ok(/Evaluations  : 7/.test(handoverCardBodyV19_('Syn Zulu') || ''), 'by the handover card');
ok(shiftProgressV19_('Syn Zulu').evals === 7, 'and by the shift-progress line');
ok(engineValuesV20_8_(22).length === 46, 'every engine reader goes through one helper that reads to the last row');

// ---------------------------------------------------------------- //
section('A-R10  the health check puts the delivery mode first');
// ---------------------------------------------------------------- //
book();
let hc = healthCheckV20_2();
ok(/^\*\*\* DELIVERY MODE : TEST \*\*\*/.test(hc.split('\n')[1]), 'TEST mode is the first line under the title');
ok(S.PROPS[LIVE_FLAG_KEY] === undefined, 'and the check did not change the mode');
S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
hc = healthCheckV20_2();
ok(/^DELIVERY MODE : LIVE/.test(hc.split('\n')[1]) && S.PROPS[LIVE_FLAG_KEY] === 'LIVE', 'LIVE is reported as LIVE, unchanged');

// A-R10 asks for the mode on HOME too: the status line (H3:J3) that the HOME
// refresh writes now leads with it. It reads the mode; it never sets it.
book();
refreshActionPanelV19_ = () => 'ok';
refreshHomeNowV20_1_();
const h3 = () => String((S.SHEETS.HOME.g[2] || [])[7] || '');
ok(/^DELIVERY : TEST MODE/.test(h3()) && /LAST FORM RECEIVED : none yet$/.test(h3()), 'HOME status line shows TEST MODE: ' + h3());
ok(S.PROPS[LIVE_FLAG_KEY] === undefined, 'and refreshing HOME did not change the mode');
(S.SHEETS.HOME.g[2] = S.SHEETS.HOME.g[2] || [])[7] = 'LAST FORM RECEIVED : 12/01 3:04 PM';
S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
refreshHomeNowV20_1_();
ok(/^DELIVERY : LIVE/.test(h3()) && /LAST FORM RECEIVED : 12\/01 3:04 PM$/.test(h3()) && S.PROPS[LIVE_FLAG_KEY] === 'LIVE',
   'in LIVE it says LIVE, keeps the last-form time, and leaves the stored flag alone: ' + h3());
refreshActionPanelV19_ = realPanel;

// ---------------------------------------------------------------- //
section('reconciliationPreviewV20_8  proposes, never applies');
// ---------------------------------------------------------------- //
book();
resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['PROGRAM_DIRECTOR'], person: null });
// The echo is the SAME response twice: one timestamp and one shift date, each
// taken once. Calling daysAgo(31) twice gave two dates a millisecond apart
// whenever the clock ticked between the calls, and the echo was not an echo.
const t0 = daysAgo(30), s0 = daysAgo(31);
prodTab(TAB.REFLECT, [{ 'Timestamp': t0, 'Trainee': 'Syn Alpha', 'Shift Date': s0 }, { 'Timestamp': daysAgo(20), 'Trainee': 'Syn Bravo' },
  { 'Timestamp': t0, 'Trainee': 'Syn  alpha', 'Shift Date': s0 }]);
const d0 = daysAgo(50);
prodTab(TAB.DECISIONS, [
  { 'TIMESTAMP': d0, 'FILED BY': 'Syn Chief', 'TRAINEE': 'Syn Charlie', 'ITEM TYPE': 'Advancement review', 'DECISION': 'Released', 'PHASE AT DECISION': 'Phase 4' },
  { 'TIMESTAMP': d0, 'FILED BY': 'Syn Chief', 'TRAINEE': 'Syn Charlie', 'ITEM TYPE': 'Advancement review', 'DECISION': 'Released' }]);
S.SHEETS[TAB.QUEUE].g[4][0] = daysAgo(51);      // Charlie's closure IS backed by the record above; Echo's is not
prodTab(TAB.ARCHIVE, [{ 'TRAINEE': 'Syn Foxtrot', 'FINAL STATUS': 'Closed / Released' }, { 'TRAINEE': 'Syn Foxtrot', 'FINAL STATUS': 'Closed / Released' }]);
const utcMid = new Date(Date.UTC(2026, 7, 6));
prodTab(TAB.SKILL_EVIDENCE, [
  { 'EVENT ID': 'SE-1', 'SHIFT DATE': new Date(2026, 7, 6), 'TRAINEE': 'Syn Echo', 'FTO': 'Syn Fto', 'SKILL ID': 'SK-1', 'STAGE': 'P', 'OUTCOME': 'Successful', 'Accepted?': 'ACCEPTED', 'WRITER VERSION': 'SCEMS v19.0.7' },
  { 'EVENT ID': 'SE-2', 'SHIFT DATE': utcMid, 'TRAINEE': 'Syn Echo', 'FTO': 'Syn Fto', 'SKILL ID': 'SK-1', 'STAGE': 'P', 'OUTCOME': 'Successful', 'Accepted?': 'REJECTED : catalog row is not APPROVED', 'WRITER VERSION': 'SCEMS v20.1.0', 'SOURCE RESPONSE ID': 'R-1' },
  { 'EVENT ID': 'SE-3', 'SHIFT DATE': new Date(2026, 7, 9), 'TRAINEE': 'Syn Kilo', 'FTO': 'Syn Fto', 'SKILL ID': 'SK-1', 'STAGE': 'I', 'OUTCOME': 'Successful', 'Accepted?': 'REJECTED : catalog row is not APPROVED; FTO roster scope does not permit training level EMT', 'WRITER VERSION': 'SCEMS v20.1.0', 'SOURCE RESPONSE ID': 'R-2' },
  { 'EVENT ID': 'SE-4', 'SHIFT DATE': new Date(2026, 7, 9), 'TRAINEE': 'Syn Kilo', 'FTO': 'Syn Fto', 'SKILL ID': 'SK-1', 'STAGE': 'P', 'OUTCOME': 'Successful', 'Accepted?': 'ACCEPTED', 'WRITER VERSION': 'SCEMS v20.3.0', 'SOURCE RESPONSE ID': 'R-3' },
  { 'EVENT ID': 'SE-5', 'SHIFT DATE': new Date(2026, 7, 9), 'TRAINEE': 'Syn Kilo', 'FTO': 'Syn Fto', 'SKILL ID': 'SK-1', 'STAGE': 'P', 'OUTCOME': 'Successful', 'Accepted?': 'ACCEPTED', 'WRITER VERSION': 'SCEMS v20.3.0', 'SOURCE RESPONSE ID': 'R-3' }]);
tab(TAB.CATALOG, F.PROD_HEADERS['15 SKILL CATALOG'], [['SK-1', 'Airway', 'Synthetic skill', 'Y', 'Y', 'Y', 'Y', '', 1, 0, 1, 1, '', '', '', '', 'APPROVED']]);
const QH = F.PROD_HEADERS[TAB.SKILL_VALIDATION];
const q = tab(TAB.SKILL_VALIDATION, QH, [
  [daysAgo(9), 'Syn Echo', 'SK-1', 'Airway', 'Synthetic skill', '', 'Approve sign-off', 'x', daysAgo(8), '', 'r', 'RECORDED', '', '', 'QR-1', false],
  [daysAgo(9), 'Syn Kilo', 'SK-1', 'Airway', 'Synthetic skill', '', 'Approve sign-off', 'x', daysAgo(8), '', 'r', 'RECORDED', '', '', 'QR-2', false]]);
for (let r = 7; r <= 40; r++) { q.g[r - 1] = []; q.g[r - 1][15] = false; }
prodTab(TAB.SKILL_SIGNOFF, [{ 'DECISION ID': 'SD-1', 'TRAINEE': 'Syn Kilo', 'SKILL ID': 'SK-1', 'DECISION': 'Approve sign-off', 'REQUEST ID': 'QR-2' }]);

const before = snapshot();
const plan = reconciliationPlanV20_8_();
ok(plan.dupReflect.extra === 1 && plan.dupReflect.groups[0].join() === '5,7', '03: the echoed reflection (rows 5/7) is proposed, the distinct one is not');
ok(plan.dupDecisions.extra === 1, '16: the echoed decision row is proposed');
ok(plan.dupArchive.extra === 1, '17: the trainee archived twice is proposed');
ok(plan.dupEvidence.extra === 1 && plan.dupEvidence.groups[0].join() === '5,6',
   '19: the same event from two pipelines is proposed (even with the day-early date)');
ok(!plan.dupEvidence.groups.some(g => g.indexOf(8) >= 0 && g.indexOf(9) >= 0), '19: two reps from ONE response are not called duplicates');
ok(plan.shifted.length === 1 && plan.shifted[0].row === 6, 'the date-shifted evidence row is listed');
ok(plan.revalidate.length === 1 && plan.revalidate[0].row === 6,
   'only the row rejected SOLELY for "catalog row is not APPROVED" (now APPROVED) is eligible for re-validation');
ok(plan.phantomRecorded.length === 1 && plan.phantomRecorded[0].row === 5 && plan.phantomRecorded[0].pairHasSignoff === false,
   'the RECORDED queue row with no sign-off record is listed; the backed one is not');
ok(plan.unbackedClosures.length === 1 && plan.unbackedClosures[0].row === 6, 'the closed decision item with no decision record is listed');
ok(plan.padding.lastReal === 6 && plan.padding.rows === 34, 'checkbox padding below the last real queue row is measured');
const text = reconciliationPreviewV20_8();
ok(/NOTHING WAS CHANGED/.test(text) && !/Syn [A-Z]/.test(text), 'the preview says nothing was changed and names no one');
ok(snapshot() === before && S.SENT.length === 0, 'and it wrote nothing and sent nothing');

F.done();
