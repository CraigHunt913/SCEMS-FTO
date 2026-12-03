// SCEMS v20.8 round 8b — tracker integration cleanup (items no single round-8
// agent owned). Every section failed on integrate/p2h @ 8f5ad76 unless it says
// it only pins behaviour that was already right (T8c and T9 also fail on e6d8817).
//   T1  a name that cleans to '' matches nothing (05_governance, 50_decisions,
//       75_presentation, 70_admin_health)
//   T2  a re-enrolled trainee (an old cleared row + an active row) is not closed
//       (90_recovery, 50_decisions, 10_identity)
//   T3  rule K1 in resolveTraineeV20_1_: the single active row of the name
//   T5  DECIDED BY PERSON ID (the CONTRACT note) - PERSONID_TABLE below is the
//       table the portal asserts too
//   T6  Monday status cards: two ACTIVE rows of one name get no card
//   T7  dailyChecks pattern flags and the approved-advancement phase join key by
//       the cleaned name
//   T8  T8a the registry ACTIVE reading for DECIDED BY PERSON ID; T8b a hidden
//       character inside "Closed" never makes a row the one active row; T8c the
//       release / close / advance WRITE GUARD (keys still read the cell as written)
//   T9  an ACTIVE cell (90 PERSON REGISTRY, 22 FTO ROSTER) is read without its
//       invisible characters: "N"+U+200B grants no role
//   T10 (P3-O2) the backfill cleanup never closes a Medical Director item, and
//       closes 'trainee released' only when the name's every master row is inactive
//   U   rule U note: what a word is (the lead's shared vectors)
//   F1  (review of 8824c64) a name with a PROGRAM STATUS in doubt is held by
//       every writer that acts for a trainee, with the hold's own reason
//   F2  the backfill cleanup leaves open everything the portal routes to the
//       Medical Director (checked against portal/20_Data.gs, read only)
//   F3  apply closes a planned row only if every cell still reads as planned
//   F4  apply lists what it closed and says when that differs from a preview
//       count passed in (F1-F4 fail on 8824c64)
//   R1  (re-review of c48eb5b) a Skills Quick Log submission computes the hold
//       once, not once per event; the results are the same (fails on c48eb5b)
// Synthetic people and addresses only; invisible characters are written as escapes.
//   node test/tracker-cleanup-round8b.test.js
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

const BLANKS = ['', '   ', '\u200B', '\u00A0\u200C', '\uFEFF\u200D', '\u00C2'];
const show = x => JSON.stringify(x).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const intended = m => (String(m.body).match(/^Would have gone to: (.*)$/m) || ['', ''])[1].toLowerCase();
const SKILLS_H = ['TRAINEE', 'SKILL', 'DOMAIN', 'LEVEL', 'EVENTS', 'SUCCESSFUL', 'READINESS', 'SIGN-OFF', 'EXPIRATION', 'SKILL ID',
  'I REPS', 'LAST EVENT', 'DISTINCT DATES', 'DISTINCT FTOS'];
const VIEW_H = ['Trainee', 'Level', 'Entry Profile', 'Phase', 'Shifts', 'Trend', 'Latest Strength', 'Latest Improvement Focus',
  'Next Shift Focus', 'Skills Still Unsigned', 'Next Decision Due', 'Card Note'];
const CLEARED = 'Cleared to Independent Practice';
const HIDDEN_CLOSED = 'Clo\u200Bsed';
/** Signs in as the configured Training Division address (an authorised decider; never printed). */
function asDivision() { S.ACTIVE = String(CONFIG.TCO_EMAIL); S.EFFECTIVE = String(CONFIG.TCO_EMAIL); }
/** A spreadsheet UI that records alerts and prompts and answers prompts from `answers` (then Cancel). */
function fakeUi(answers) {
  const log = { alerts: [], prompts: [] };
  const q = (answers || []).slice();
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { log.alerts.push(Array.prototype.slice.call(arguments).join(' | ')); return 'OK'; },
    prompt: function () {
      log.prompts.push(Array.prototype.slice.call(arguments).join(' | '));
      const a = q.length ? q.shift() : null;
      return { getSelectedButton: () => (a === null ? 'CANCEL' : 'OK'), getResponseText: () => (a === null ? '' : a) };
    }
  });
  return log;
}
const realGetUi = SpreadsheetApp.getUi;

// ================================================================= //
section('T1  skillReadinessNowV20_2_: a name that cleans to \'\' has no READINESS');
// ================================================================= //
function matrixWorld() {
  F.reset();
  tab(TAB.SKILLS, SKILLS_H, [
    ['', 'Synthetic Skill A', 'Assessment', 'Paramedic', 3, 3, 'READY FOR VALIDATION', '', '', 'SYN-A', 1, '', 3, 2],
    ['Syn Medic', 'Synthetic Skill A', 'Assessment', 'Paramedic', 1, 1, 'IN PROGRESS', '', '', 'SYN-A', 0, '', 1, 1]]);
}
matrixWorld();
ok(skillReadinessNowV20_2_('Syn Medic', 'SYN-A') === 'IN PROGRESS', 'control: a real name reads its own matrix row');
BLANKS.forEach(b => {
  ok(skillReadinessNowV20_2_(b, 'SYN-A') === '', 'name ' + show(b) + ': no READINESS (it read the blank-TRAINEE row\'s READY FOR VALIDATION)');
  ok(evidenceGateProblemV20_2_('Approve sign-off', b, 'SYN-A', 'synthetic reason') !== '',
     'name ' + show(b) + ': so the evidence gate does not open on another row\'s readiness');
});

// ================================================================= //
section('T1  flagHasOwnershipV20_2_: a name that cleans to \'\' owns no flag');
// ================================================================= //
function auditWorld(flagRows, logRows, evalRows) {
  F.reset();
  const g = [[], [], [], ['TRAINEE', 'RED FLAG', 'SILENT', 'NARRATIVE', 'TREND', 'OVERDUE', 'PHASE']];
  (flagRows || []).forEach(r => g.push(r));
  while (g.length < 49) g.push([]);
  g.push(['FLAG REVIEW LOG']);                                     // row 50
  g.push(['LOGGED', 'TRAINEE', 'FLAG TYPE', 'REVIEWER', 'ACTION', 'STATUS']);   // row 51
  (logRows || []).forEach(r => g.push(r));
  S.SHEETS[TAB.AUDIT] = new F.FakeSheet(TAB.AUDIT, g);
  prodTab(TAB.EVAL, evalRows || []);
  return S.SHEETS[TAB.AUDIT];
}
let au = auditWorld([], [[daysAgo(2), '', 'NARRATIVE', 'Syn Reviewer', 'synthetic action', 'Accepted'],
  [daysAgo(2), 'Syn Medic', 'SILENT', 'Syn Reviewer', 'synthetic action', 'Accepted']]);
ok(flagHasOwnershipV20_2_(au, 'Syn Medic', 'SILENT') === true, 'control: a real name owns its own accepted flag');
BLANKS.forEach(b => {
  ok(flagHasOwnershipV20_2_(au, b, 'NARRATIVE') === false,
     'name ' + show(b) + ': not owned (it matched the log row whose TRAINEE is blank)');
});

// ================================================================= //
section('T1  openQueueRowV19_: a blank name matches no queue row (guard in the function; already present at 8f5ad76)');
// ================================================================= //
F.reset();
tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [[daysAgo(3), '', 'Advancement review', 'Division Chief of Training', '', '', '', '', '']]);
BLANKS.forEach(b => ok(openQueueRowV19_(b, 'Advancement') === -1, 'name ' + show(b) + ': -1, never the blank-TRAINEE row 5'));

// ================================================================= //
section('T1  explainFlagsV20_1: a flag whose name cleans to \'\' joins no 02 row');
// ================================================================= //
['\u200B', '\uFEFF\u200D'].forEach(b => {
  auditWorld([[b, '', '', 'FLAG', '', '', '']], [], [
    { 'Timestamp': daysAgo(3), 'FTO': 'Syn Fto', 'Trainee': '', 'Assessment': 2, 'Strength': 'synthetic nameless strength' },
    { 'Timestamp': daysAgo(2), 'FTO': 'Syn Fto', 'Trainee': '\u200B', 'Assessment': 2, 'Strength': 'synthetic nameless strength' },
    { 'Timestamp': daysAgo(1), 'FTO': 'Syn Fto', 'Trainee': 'Syn Medic', 'Assessment': 4, 'Strength': 'synthetic real strength' }]);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Medic', 'Level': 'EMT', 'Program status': 'Active' }]);
  const out = String(explainFlagsV20_1());
  ok(/1 flag\(s\) burning/.test(out), 'name ' + show(b) + ': the FLAG itself is still listed and counted');
  ok(!/02 row \d+/.test(out) && !/synthetic nameless strength/.test(out) && !/synthetic real strength/.test(out),
     'name ' + show(b) + ': no 02 FTO SHIFT EVAL RAW row is listed under it (it listed the blank-TRAINEE rows)');
  ok(/no visible name/.test(out), 'name ' + show(b) + ': the report says the cell holds no visible name');
});
auditWorld([['Syn Medic', '', '', 'FLAG', '', '', '']], [], [
  { 'Timestamp': daysAgo(3), 'FTO': 'Syn Fto', 'Trainee': '', 'Assessment': 2 },
  { 'Timestamp': daysAgo(1), 'FTO': 'Syn Fto', 'Trainee': 'Syn Medic', 'Assessment': 4 }]);
let ex = String(explainFlagsV20_1());
ok((ex.match(/02 row \d+/g) || []).length === 1 && /02 row 6/.test(ex), 'control: a real name lists its own 02 row only');

// ================================================================= //
section('T1  repairCancelledQueueRowsV20_2: blank names own nothing and are never re-opened');
// ================================================================= //
function cancelWorld(openName, cancelledName) {
  F.reset(); asDivision();
  tab(TAB.SKILLS, SKILLS_H, [['', 'Synthetic Skill A', 'Assessment', 'Paramedic', 3, 3, 'READY FOR VALIDATION', '', '', 'SYN-A', 1, '', 3, 2]]);
  const rows = [];
  if (openName !== null) rows.push({ 'Ready since': daysAgo(9), 'TRAINEE': openName, 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic Skill A', 'RECORD STATUS': 'OPEN' });
  rows.push({ 'Ready since': daysAgo(9), 'TRAINEE': cancelledName, 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic Skill A',
    'RECORD STATUS': 'CANCELLED : CRITERIA CHANGED' });
  prodTab(TAB.SKILL_VALIDATION, rows);
}
const statusCol = F.PROD_HEADERS[TAB.SKILL_VALIDATION].indexOf('RECORD STATUS');
['\u200B', '\u00C2'].forEach(b => {
  cancelWorld(null, b);
  let msg = String(repairCancelledQueueRowsV20_2());
  ok(/Re-opened {15}: 0/.test(msg) && S.SHEETS[TAB.SKILL_VALIDATION].g[4][statusCol] === 'CANCELLED : CRITERIA CHANGED',
     'cancelled row named ' + show(b) + ': left cancelled (it was re-opened on the blank-TRAINEE matrix row\'s readiness)');
  cancelWorld(b, b);
  msg = String(repairCancelledQueueRowsV20_2());
  ok(/Re-opened {15}: 0/.test(msg) && !/already open elsewhere/.test(msg),
     'cancelled row named ' + show(b) + ' beside an OPEN row named ' + show(b) + ': not "already open elsewhere" (a blank name owns nothing)');
});
fakeUi([]); SpreadsheetApp.getUi = realGetUi;

// ================================================================= //
section('T2  a re-enrolled trainee (old cleared row + active row) is not closed');
// ================================================================= //
function reWorld(order) {
  F.reset(); asDivision();
  const old = { 'Trainee': 'Syn Re', 'Level': 'EMT', 'Current Phase': 'Phase 4', 'Program status': CLEARED, 'Email address': 'syn.re.old@example.invalid' };
  const cur = { 'Trainee': 'Syn Re', 'Level': 'Paramedic', 'Current Phase': 'Phase 2', 'Program status': 'Active', 'Email address': 'syn.re@example.invalid' };
  const gone = { 'Trainee': 'Syn Gone', 'Level': 'EMT', 'Current Phase': 'Phase 4', 'Program status': 'Closed / Released' };
  prodTab(TAB.MASTER, (order === 'active first' ? [cur, old] : [old, cur]).concat([gone]));
}
['cleared first', 'active first'].forEach(order => {
  // backfillCleanupPlanV20_1_
  reWorld(order);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [
    [daysAgo(4), 'Syn Re', 'Advancement review', 'Division Chief of Training', '', '', '', '', ''],
    [daysAgo(4), 'Syn Gone', 'Advancement review', 'Division Chief of Training', '', '', '', '', '']]);
  const plan = backfillCleanupPlanV20_1_();
  ok(!plan.queueCloses.some(x => x.row === 5), order + ': backfill cleanup does not plan "Closed : trainee released" for the re-enrolled trainee\'s open item');
  ok(plan.queueCloses.some(x => x.row === 6 && x.note === 'Closed : trainee released'), order + ': control: a trainee whose every row is closed still is');

  // previewStrandedDecisionsV20_1 / applyStrandedDecisionsV20_1
  const stranded = n => ({ 'Ready since': daysAgo(9), 'TRAINEE': n, 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic Skill A',
    'DECISION': 'Return for more evidence', 'DECIDED BY': 'Staging Division Chief', 'DECISION DATE': daysAgo(1),
    'Reason for the decision': 'synthetic rationale', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-' + n.replace(/\W/g, '') });
  reWorld(order);
  prodTab(TAB.SKILL_VALIDATION, [stranded('Syn Re'), stranded('Syn Gone')]);
  prodTab(TAB.SKILL_SIGNOFF, []);
  const pv = String(previewStrandedDecisionsV20_1()).split('\n');
  const reBlock = pv.slice(pv.findIndex(l => /\| Syn Re \|/.test(l)), pv.findIndex(l => /\| Syn Gone \|/.test(l))).join('\n');
  ok(reBlock && !/TRAINEE IS CLOSED\/RELEASED/.test(reBlock), order + ': the stranded preview does not flag the re-enrolled trainee as closed');
  ok(pv.some(l => /TRAINEE IS CLOSED\/RELEASED/.test(l)), order + ': control: the closed trainee is flagged');
  const ap = String(applyStrandedDecisionsV20_1('RECORD STRANDED'));
  const skipped = ap.slice(ap.indexOf('Skipped:'));
  ok(!/Syn Re/.test(skipped) && /row 6 Syn Gone \(closed trainee/.test(skipped),
     order + ': the stranded apply does not skip the re-enrolled trainee as a closed trainee (the closed one still is)');

  // workMyQueueV20_1
  reWorld(order);
  prodTab(TAB.SKILL_VALIDATION, [{ 'Ready since': daysAgo(9), 'TRAINEE': 'Syn Re', 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic Skill A',
    'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-1' }]);
  prodTab(TAB.SKILL_SIGNOFF, []);
  const ui = fakeUi([]);
  workMyQueueV20_1();
  SpreadsheetApp.getUi = realGetUi;
  ok(ui.prompts.length === 1 && /Syn Re/.test(ui.prompts[0]) && !ui.alerts.some(a => /Queue is clear/.test(a)),
     order + ': "Work my queue" offers the re-enrolled trainee\'s open request (it said the queue was clear)');

  // identityIssuesV20_1_ closedWithOpenWork
  reWorld(order);
  prodTab(TAB.SKILL_VALIDATION, [
    { 'TRAINEE': 'Syn Re', 'SKILL ID': 'SYN-A', 'RECORD STATUS': 'OPEN' },
    { 'TRAINEE': 'Syn Gone', 'SKILL ID': 'SYN-A', 'RECORD STATUS': 'OPEN' }]);
  const cw = identityIssuesV20_1_().closedWithOpenWork;
  ok(cw.length === 1 && /^Syn Gone: open queue row 6$/.test(cw[0]),
     order + ': identity issues list only the truly closed trainee under closed-with-open-work (got ' + cw.length + ')');
});

// ================================================================= //
section('T3  rule K1 in resolveTraineeV20_1_: the single active row of the name');
// ================================================================= //
function k1World(rows, registry) {
  F.reset(); asDivision();
  prodTab(TAB.MASTER, rows.map(r => ({ 'Trainee': 'Syn Re', 'Level': r[0], 'Current Phase': r[1], 'Program status': r[2],
    'Phase started': daysAgo(30) })));
  if (registry) prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-P-RE', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Re', 'ACTIVE': 'Y' }]);
}
[false, true].forEach(reg => {
  const via = reg ? 'registry path' : 'master path';
  k1World([['EMT', 'Phase 4', CLEARED], ['Paramedic', 'Phase 2', 'Active']], reg);
  let r = resolveTraineeV20_1_('Syn Re');
  ok(r.ok && r.record && r.record.row === 6, via + ': a cleared row above an active row resolves to the active row (row 6)');
  k1World([['Paramedic', 'Phase 2', 'Active'], ['EMT', 'Phase 4', 'Closed / Released']], reg);
  r = resolveTraineeV20_1_('syn  re');
  ok(r.ok && r.record && r.record.row === 5, via + ': an active row above a closed row resolves to the active row (row 5)');
  k1World([['EMT', 'Phase 2', 'Active'], ['Paramedic', 'Phase 1', '']], reg);
  r = resolveTraineeV20_1_('Syn Re');
  ok(!r.ok && !r.record && /ambiguous/.test(r.reason) && r.ambiguous.length === 2,
     via + ': two active rows are ambiguous (fail closed)' + (reg ? ' (it returned the first row)' : ''));
  k1World([['Paramedic', 'Phase 2', 'Active']], reg);
  r = resolveTraineeV20_1_('Syn Re');
  ok(r.ok && r.record.row === 5, via + ': control: one row is that row');
});
k1World([['EMT', 'Phase 4', CLEARED], ['Paramedic', 'Phase 4', 'Closed / Released']], false);
let rk1 = resolveTraineeV20_1_('Syn Re');
ok(!rk1.ok && /ambiguous: 2 master rows share this name/.test(rk1.reason), 'master path: no active row stays ambiguous (unchanged)');
k1World([['EMT', 'Phase 4', CLEARED], ['Paramedic', 'Phase 4', 'Closed / Released']], true);
rk1 = resolveTraineeV20_1_('Syn Re');
ok(rk1.ok && rk1.record.row === 5 && rk1.record.closed === true, 'registry path: no active row returns the first (closed) row, as before; callers refuse a closed trainee');

// a caller: the atomic advancement writes the active row's phase, never the cleared row's
k1World([['EMT', 'Phase 4', CLEARED], ['Paramedic', 'Phase 2', 'Active']], false);
let adv = (() => { try { return applyAdvancementV20_1('Syn Re', 'Staging Division Chief', daysAgo(0), 'synthetic rationale'); } catch (e) { return 'THREW ' + e.message; } })();
const phaseCol = F.PROD_HEADERS[TAB.MASTER].indexOf('Current Phase');
ok(/advanced to Phase 3/.test(String(adv)) && S.SHEETS[TAB.MASTER].g[5][phaseCol] === 'Phase 3' && S.SHEETS[TAB.MASTER].g[4][phaseCol] === 'Phase 4',
   'applyAdvancementV20_1: the re-enrolled trainee advances on the active row 6; the cleared row 5 is untouched (it refused as ambiguous)');
k1World([['EMT', 'Phase 2', 'Active'], ['Paramedic', 'Phase 2', 'Active']], true);
adv = (() => { try { return applyAdvancementV20_1('Syn Re', 'Staging Division Chief', daysAgo(0), 'synthetic rationale'); } catch (e) { return 'THREW ' + e.message; } })();
ok(/^THREW Advancement not applied: trainee did not resolve \(ambiguous/.test(String(adv)) &&
   S.SHEETS[TAB.MASTER].g[4][phaseCol] === 'Phase 2' && S.SHEETS[TAB.MASTER].g[5][phaseCol] === 'Phase 2',
   'applyAdvancementV20_1 (registry path): two active rows are refused and nothing is written (it advanced the first row)');

// ================================================================= //
section('T8b  a current "Clo"+U+200B+"sed" row beside an old "Closed / Released" row is never the one active row');
// ================================================================= //
function hiddenWorld(level, registry) {
  F.reset(); asDivision();
  prodTab(TAB.MASTER, [
    { 'Trainee': 'Syn Medic', 'Level': level, 'Current Phase': 'Phase 4', 'Program status': 'Closed / Released', 'Phase started': daysAgo(400) },
    { 'Trainee': 'Syn Medic', 'Level': level, 'Current Phase': 'Phase 3', 'Program status': HIDDEN_CLOSED, 'Phase started': daysAgo(30) }]);
  if (registry) prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-P-M', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Medic', 'ACTIVE': 'Y' }]);
  prodTab(TAB.ARCHIVE, []);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []);
  prodTab(TAB.SKILL_VALIDATION, []);
}
const masterSnap = () => JSON.stringify(S.SHEETS[TAB.MASTER].g);
['Paramedic', 'EMT'].forEach(level => [false, true].forEach(reg => {
  const via = level + ', ' + (reg ? 'registry path' : 'master path');
  hiddenWorld(level, reg);
  const r = resolveTraineeV20_1_('Syn Medic');
  ok(!r.ok && !r.record && /invisible character/.test(r.reason) && /row 6/.test(r.reason),
     via + ': resolveTraineeV20_1_ refuses and names row 6');
  // the close path (menu: Archive / remove trainee): refused, nothing written
  hiddenWorld(level, reg);
  let before = masterSnap();
  const ui = fakeUi(['Syn Medic']);
  closeTraineeV20_1();
  SpreadsheetApp.getUi = realGetUi;
  ok(masterSnap() === before && S.SHEETS[TAB.ARCHIVE].g.length === 4 && ui.alerts.some(a => /Could not resolve/.test(a) && /invisible character/.test(a)),
     via + ': the close path refuses, archives nothing and clears no row');
  // the advancement path: refused, nothing written
  hiddenWorld(level, reg);
  before = masterSnap();
  const a = (() => { try { return applyAdvancementV20_1('Syn Medic', 'Staging Division Chief', daysAgo(0), 'synthetic rationale'); } catch (e) { return 'THREW ' + e.message; } })();
  ok(/^THREW Advancement not applied/.test(String(a)) && masterSnap() === before,
     via + ': the advancement path refuses and writes nothing');
}));
// ================================================================= //
section('T8c  the release WRITE GUARD: a PROGRAM STATUS in doubt holds the release; the keys are computed as before');
// ================================================================= //
// CONTRACT "Master STATUS (lead, REVISED)": rule K1 and releaseKeysV20_8_ keep reading PROGRAM STATUS as the
// cell reads (V60, V84 and F4 unchanged), so the keys below are still complete / counted. The guard is at the
// write in decisionAlerts_: nothing is written to 01 TRAINEE MASTER or the queue item; one RELEASE HELD row on
// 18 SYSTEM LOG (the Training Division mail adds sendMail_'s own audit row, so two 18 SYSTEM LOG rows in all).
const HELD = 'RELEASE HELD : PROGRAM STATUS IN DOUBT';
const MD_ROW = { 'PERSON ID': 'SYN-R1', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Staging Medical Director', 'ROLE': 'Medical Director', 'ACTIVE': 'Y' };
/** rows: [status, phase] per master row of 'Syn Medic' (rows 5, 6, ...), all at `level`. */
function releaseWorld(level, rows) {
  F.reset(); asDivision();
  prodTab(TAB.MASTER, rows.map((r, i) => ({ 'Trainee': 'Syn Medic', 'Level': level, 'Current Phase': r[1],
    'Program status': r[0], 'Phase started': daysAgo(i === rows.length - 1 ? 30 : 400) })));
  prodTab(TAB.REGISTRY, [MD_ROW]);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [[daysAgo(5), 'Syn Medic', 'Advancement review', 'Division Chief of Training', '', '', '', '', '']]);
  tab(TAB.DECISIONS, F.PROD_HEADERS[TAB.DECISIONS], []);
}
/** Files Approved Advancement reviews: the Division Chief, then (Paramedic) the Medical Director. */
function fileRelease(level, decision) {
  [[daysAgo(3), 'Staging Division Chief', 'Division Chief of Training'], [daysAgo(2), 'Staging Medical Director', 'Medical Director']]
    .slice(0, level === 'EMT' ? 1 : 2).forEach(f => {
      const row = [f[0], f[1], f[2], 'Syn Medic', 'Advancement review', decision || 'Approved', 'synthetic rationale', f[0]];
      S.SHEETS[TAB.DECISIONS].g.push(row.concat(['']));
      decisionAlerts_(row.slice());
    });
}
const qItem = () => S.SHEETS[TAB.QUEUE].g[4];
const heldLogs = () => S.SYSLOG.filter(l => l.kind === HELD);
const OLD_CLOSED = ['Closed / Released', 'Phase 4'];
[['Paramedic', 'old row above'], ['Paramedic', 'old row below'], ['EMT', 'old row above']].forEach(([level, order]) => {
  const rows = order === 'old row above' ? [OLD_CLOSED, [HIDDEN_CLOSED, 'Phase 4']] : [[HIDDEN_CLOSED, 'Phase 4'], OLD_CLOSED];
  const hiddenRow = order === 'old row above' ? 6 : 5;
  const via = level + ' (' + order + ')';
  releaseWorld(level, rows);
  const before = masterSnap();
  fileRelease(level);
  const rk = releaseKeysV20_8_('Syn Medic');
  ok(level === 'Paramedic' ? rk.complete === true && rk.division && rk.medical : rk.required === false,
     via + ': the keys are computed as before (rule K1 reads the cell as written): ' +
     JSON.stringify({ required: rk.required, division: rk.division, medical: rk.medical, complete: rk.complete }));
  ok(masterSnap() === before, via + ': nothing is written to 01 TRAINEE MASTER');
  ok(!qItem()[5] && !qItem()[7] && qItem()[6] !== 'Training + Medical Director',
     via + ': the queue item is not closed (DECISION and CLOSED blank) - it was closed as released');
  ok(heldLogs().length === 1 && new RegExp('row ' + hiddenRow + '\\b').test(heldLogs()[0].detail) &&
     /invisible character/.test(heldLogs()[0].detail) && /Retype that cell/.test(heldLogs()[0].detail),
     via + ': one RELEASE HELD row on 18 SYSTEM LOG gives the reason and names row ' + hiddenRow);
  ok(!S.SENT.some(m => /Release Authorised|Decision Recorded/.test(m.subject)) &&
     S.SENT.filter(m => /ACTION REQUIRED : Release Held : Syn Medic$/.test(m.subject)).length === 1 &&
     intended(S.SENT.filter(m => /Release Held/.test(m.subject))[0]) === String(CONFIG.TCO_EMAIL).toLowerCase(),
     via + ': no release mail; one "Release Held" mail to the Training Division with the reason');
});
// the clean shape still releases: an old "Closed / Released" row and a clean "Active" row
['Paramedic', 'EMT'].forEach(level => {
  releaseWorld(level, [OLD_CLOSED, ['Active', 'Phase 4']]);
  fileRelease(level);
  ok(qItem()[5] === 'Approved' && qItem()[7] instanceof Date &&
     qItem()[6] === (level === 'EMT' ? 'Division Chief of Training' : 'Training + Medical Director') &&
     S.SENT.some(m => (level === 'EMT' ? /Decision Recorded : Syn Medic/ : /Paramedic Release Authorised : Syn Medic$/).test(m.subject)) &&
     heldLogs().length === 0,
     level + ': control - a clean old "Closed / Released" row plus a clean active row still releases (item closed, release mail, no hold)');
});
// the row about to be written on its own: one master row, status in doubt
releaseWorld('EMT', [[HIDDEN_CLOSED, 'Phase 4']]);
fileRelease('EMT');
ok(!qItem()[5] && heldLogs().length === 1 && /row 5\b/.test(heldLogs()[0].detail) &&
   !/more than one/.test(heldLogs()[0].detail),
   'one master row whose status is in doubt: held too, and the reason does not say "more than one row"');
// a decision that is not a release or an advancement is not held
releaseWorld('EMT', [OLD_CLOSED, [HIDDEN_CLOSED, 'Phase 4']]);
fileRelease('EMT', 'Return for more evidence');
ok(qItem()[5] === 'Return for more evidence' && heldLogs().length === 0,
   'an Advancement review decided "Return for more evidence" is not a release: it closes the item as before');
// the advance and close writes, one master row in doubt (more than one row is refused at resolve, above)
['EMT', 'Paramedic'].forEach(level => {
  releaseWorld(level, [[HIDDEN_CLOSED, 'Phase 2']]);
  let before = masterSnap();
  const a = (() => { try { return applyAdvancementV20_1('Syn Medic', 'Staging Division Chief', daysAgo(0), 'synthetic rationale'); } catch (e) { return 'THREW ' + e.message; } })();
  ok(/^THREW Advancement not applied: PROGRAM STATUS on 01 TRAINEE MASTER row 5 /.test(String(a)) && masterSnap() === before &&
     S.SYSLOG.filter(l => l.kind === 'ADVANCEMENT HELD : PROGRAM STATUS IN DOUBT').length === 1,
     level + ', one row in doubt: advancement refuses, writes nothing and logs one row');
  releaseWorld(level, [[HIDDEN_CLOSED, 'Phase 2']]);
  prodTab(TAB.ARCHIVE, []); prodTab(TAB.SKILL_VALIDATION, []);
  before = masterSnap();
  const ui = fakeUi(['Syn Medic']);
  closeTraineeV20_1();
  SpreadsheetApp.getUi = realGetUi;
  ok(masterSnap() === before && S.SHEETS[TAB.ARCHIVE].g.length === 4 &&
     ui.alerts.some(x => /^Not closed: PROGRAM STATUS on 01 TRAINEE MASTER row 5 /.test(x)) &&
     S.SYSLOG.filter(l => l.kind === 'CLOSE HELD : PROGRAM STATUS IN DOUBT').length === 1,
     level + ', one row in doubt: close refuses, archives nothing and logs one row');
  releaseWorld(level, [['Active', 'Phase 2']]);
  const a2 = (() => { try { return applyAdvancementV20_1('Syn Medic', 'Staging Division Chief', daysAgo(0), 'synthetic rationale'); } catch (e) { return 'THREW ' + e.message; } })();
  ok(/advanced to Phase 3/.test(String(a2)), level + ': control - a clean active row still advances');
});

// ================================================================= //
section('T5 / T8a  DECIDED BY PERSON ID: PERSONID_TABLE (the portal asserts the same table)');
// ================================================================= //
// PERSONID_TABLE BEGIN
const PERSONID_TABLE = {
  "about": "DECIDED BY PERSON ID on a new sign-off record (CONTRACT round 8b note, cleanup T5/T8a). Each case is a 90 PERSON REGISTRY tab (header row 4, data from row 5; columns by header) and the acting account's email. expect is the PERSON ID to write, or \"EMAIL\" for the acting email (unchanged, as the writer used before the rule). Synthetic addresses only.",
  "rule": "The registry PERSON ID when exactly one ACTIVE row has the actor's email AND that row's PERSON ID, trimmed, is non-blank; otherwise the email. Email match: both sides trimmed and lower-cased. ACTIVE (the identity rule of the tracker's loadRegistryV20_1_): remove U+200B, U+200C, U+200D, U+2060, U+FEFF, U+00C2 and U+00AD, read U+00A0 as a space, trim; 'N' or 'NO' in any case is inactive; everything else, including a blank cell, is active; with no ACTIVE column every row is active. No registry tab, no EMAIL column or no PERSON ID column: the email. Two or more active rows with the email are not one row, even when they carry the same PERSON ID. This is not the K2 Medical Director reading (blank / y / yes), which stays stricter.",
  "actor": "actor@example.invalid",
  "headers": ["PERSON ID", "TYPE", "DISPLAY NAME", "NORMALIZED NAME", "EMPLOYEE ID", "EMAIL", "CERT LEVEL", "SHIFT", "TRAINS EMT", "TRAINS AEMT", "TRAINS PARAMEDIC", "ROLE", "ACTIVE", "SOURCE", "CREATED", "NOTES"],
  "cases": [
    { "id": "P01", "title": "no 90 PERSON REGISTRY tab", "noRegistry": true, "rows": [], "expect": "EMAIL" },
    { "id": "P02", "title": "0 rows have the email", "rows": [{ "PERSON ID": "SYN-P2", "EMAIL": "other@example.invalid", "ACTIVE": "Y" }], "expect": "EMAIL" },
    { "id": "P03", "title": "1 active row (Y) with a PERSON ID", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }, { "PERSON ID": "SYN-P2", "EMAIL": "other@example.invalid", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P04", "title": "1 active row (ACTIVE blank) with a PERSON ID", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "" }], "expect": "SYN-P1" },
    { "id": "P05", "title": "1 active row with a blank PERSON ID", "rows": [{ "PERSON ID": "", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "EMAIL" },
    { "id": "P06", "title": "1 active row whose PERSON ID is only spaces", "rows": [{ "PERSON ID": "   ", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "EMAIL" },
    { "id": "P07", "title": "2 active rows, different PERSON IDs", "rows": [{ "PERSON ID": "SYN-P1", "TYPE": "LEADER", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }, { "PERSON ID": "SYN-P2", "TYPE": "FTO", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "EMAIL" },
    { "id": "P08", "title": "2 active rows, the same PERSON ID", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }, { "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "" }], "expect": "EMAIL" },
    { "id": "P09", "title": "2 active rows, one PERSON ID and one blank", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }, { "PERSON ID": "", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "EMAIL" },
    { "id": "P10", "title": "1 active + 1 inactive (N)", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }, { "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid", "ACTIVE": "N" }], "expect": "SYN-P1" },
    { "id": "P11", "title": "1 inactive (N) above 1 active", "rows": [{ "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid", "ACTIVE": "N" }, { "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P12", "title": "only an inactive (N) row has the email", "rows": [{ "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid", "ACTIVE": "N" }], "expect": "EMAIL" },
    { "id": "P13", "title": "inactive written n (lower case) + 1 active", "rows": [{ "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid", "ACTIVE": "n" }, { "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P14", "title": "inactive written ' No ' + 1 active", "rows": [{ "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid", "ACTIVE": " No " }, { "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P15", "title": "only an inactive (NO) row has the email", "rows": [{ "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid", "ACTIVE": "NO" }], "expect": "EMAIL" },
    { "id": "P16", "title": "inactive written N + U+200B + 1 active", "rows": [{ "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid", "ACTIVE": "N\u200B" }, { "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P17", "title": "inactive written U+FEFF + No + U+00A0 + 1 active", "rows": [{ "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid", "ACTIVE": "\uFEFFNo\u00A0" }, { "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P18", "title": "ACTIVE 'Yes' is active", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Yes" }], "expect": "SYN-P1" },
    { "id": "P19", "title": "registry EMAIL in another case", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "ACTOR@Example.INVALID", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P20", "title": "registry EMAIL with surrounding spaces", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "  actor@example.invalid ", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P21", "title": "the acting email in another case and with spaces", "actor": " Actor@Example.Invalid ", "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P22", "title": "PERSON ID with surrounding spaces is written trimmed", "rows": [{ "PERSON ID": " SYN-P1 ", "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "SYN-P1" },
    { "id": "P23", "title": "no ACTIVE column: 1 row with the email", "headers": ["PERSON ID", "TYPE", "DISPLAY NAME", "EMAIL", "ROLE"], "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid" }], "expect": "SYN-P1" },
    { "id": "P24", "title": "no ACTIVE column: 2 rows with the email", "headers": ["PERSON ID", "TYPE", "DISPLAY NAME", "EMAIL", "ROLE"], "rows": [{ "PERSON ID": "SYN-P1", "EMAIL": "actor@example.invalid" }, { "PERSON ID": "SYN-P2", "EMAIL": "actor@example.invalid" }], "expect": "EMAIL" },
    { "id": "P25", "title": "no PERSON ID column", "headers": ["TYPE", "DISPLAY NAME", "EMAIL", "ROLE", "ACTIVE"], "rows": [{ "EMAIL": "actor@example.invalid", "ACTIVE": "Y" }], "expect": "EMAIL" },
    { "id": "P26", "title": "no EMAIL column", "headers": ["PERSON ID", "TYPE", "DISPLAY NAME", "ROLE", "ACTIVE"], "rows": [{ "PERSON ID": "SYN-P1", "ACTIVE": "Y" }], "expect": "EMAIL" }
  ]
};
// PERSONID_TABLE END
function registryFor(c, emailOf) {
  if (c.noRegistry) return;
  const h = c.headers || PERSONID_TABLE.headers;
  tab(TAB.REGISTRY, h, c.rows.map(r => h.map(k => {
    if (k === 'EMAIL') return emailOf(r.EMAIL || '');
    if (k === 'TYPE') return r.TYPE || 'LEADER';
    if (k === 'DISPLAY NAME') return 'Staging Medical Director';
    if (k === 'ROLE') return 'Medical Director';
    return r[k] === undefined ? '' : r[k];
  })));
}
ok(PERSONID_TABLE.cases.length === 26, 'the table has 26 cases');
// (a) the rule itself, with the table's synthetic addresses
PERSONID_TABLE.cases.forEach(c => {
  F.reset();
  registryFor(c, e => e);
  const actor = c.actor || PERSONID_TABLE.actor;
  const id = registryPersonIdForEmailV20_8_(actor);
  const got = id || 'EMAIL';
  ok(got === c.expect, c.id + '  ' + c.title + ': ' + c.expect + (got === c.expect ? '' : '   got ' + show(got)));
});
// (b) the writer: recordDecisionForRowV20_1_ writes the PERSON ID, or the acting email, into DECIDED BY PERSON ID.
// The acting account is the configured Medical Director address (an authorised decider; never printed): it
// stands in for the table's actor, spelled the same way the table spells it.
const ACTOR = String(CONFIG.MD_EMAIL).trim().toLowerCase();
const respell = (tableEmail) => {
  const base = PERSONID_TABLE.actor;
  const t = String(tableEmail);
  if (t.trim().toLowerCase() !== base) return t;
  const lead = t.match(/^\s*/)[0], trail = t.match(/\s*$/)[0], core = t.trim();
  return lead + (core === core.toLowerCase() ? ACTOR : core === core.toUpperCase() ? ACTOR.toUpperCase() :
    ACTOR.charAt(0).toUpperCase() + ACTOR.slice(1).replace(/@(.)/, (m, ch) => '@' + ch.toUpperCase())) + trail;
};
PERSONID_TABLE.cases.forEach(c => {
  F.reset();
  S.ACTIVE = ACTOR; S.EFFECTIVE = ACTOR;
  registryFor(c, respell);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Medic', 'Level': 'Paramedic', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  const yest = daysAgo(1);
  prodTab(TAB.SKILL_VALIDATION, [{ 'Ready since': yest, 'TRAINEE': 'Syn Medic', 'SKILL ID': 'SYN-01', 'DOMAIN': 'Synthetic',
    'SKILL': 'Synthetic skill', 'DECISION': 'Return for more evidence', 'DECIDED BY': 'Staging Medical Director', 'DECISION DATE': yest,
    'Reason for the decision': 'synthetic rationale', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-1' }]);
  prodTab(TAB.SKILL_SIGNOFF, []);
  const msg = String(recordDecisionForRowV20_1_(5));
  const g = S.SHEETS[TAB.SKILL_SIGNOFF].g, h = g[3];
  const written = (g[4] || [])[h.indexOf('DECIDED BY PERSON ID')];
  const want = c.expect === 'EMAIL' ? ACTOR : c.expect;
  ok(/^Recorded /.test(msg) && written === want,
     c.id + '  the sign-off record\'s DECIDED BY PERSON ID is ' + (c.expect === 'EMAIL' ? 'the acting email' : c.expect) +
     (written === want ? '' : '   got ' + (written === ACTOR ? 'the acting email' : show(written))));
});

// ================================================================= //
section('T6  Monday status cards: two ACTIVE rows of one name get no card; a re-enrolled trainee gets one, from the active row');
// ================================================================= //
function cardWorld(people, view) {
  F.reset();
  prodTab(TAB.MASTER, people.map(p => ({ 'Trainee': p[0], 'Level': 'EMT', 'Program status': p[2] || 'Active', 'Email address': p[1] })));
  tab('09 TRAINEE VIEW', VIEW_H, view.map(v => [v[0], 'EMT', 'A', 'Phase 2', 3, 'Steady', v[1], '', '', 0, '', '']));
  traineeStatusCards();
  const cards = S.SENT.filter(m => /Your Field Training Status/.test(m.subject));
  return { cards: cards.map(m => ({ to: intended(m), marks: String(m.body).match(/MARK_[A-Z0-9]+/g) || [] })),
           notice: S.SENT.filter(m => /Not Sent a Card/.test(m.subject)) };
}
let cw6 = cardWorld([['Syn One', 'one@example.invalid']], [['Syn One', 'MARK_ONE']]);
ok(cw6.cards.length === 1 && cw6.cards[0].to === 'one@example.invalid' && cw6.cards[0].marks[0] === 'MARK_ONE' && !cw6.notice.length,
   'control: one active trainee, one card, no notice');
cw6 = cardWorld([['Syn Twin', 'twin.a@example.invalid'], ['Syn Twin', 'twin.b@example.invalid']], [['Syn Twin', 'MARK_A'], ['Syn Twin', 'MARK_B']]);
ok(cw6.cards.length === 0, 'two ACTIVE rows with one name: no card at all (both cards went to one address)');
ok(cw6.notice.length === 1 && intended(cw6.notice[0]) === String(CONFIG.TCO_EMAIL).toLowerCase() &&
   /more than one trainee row matches this name/.test(cw6.notice[0].body) && /Syn Twin/.test(cw6.notice[0].body) &&
   /TRAINING DIVISION COPY/.test(cw6.notice[0].subject),
   'and the Training Division copy names it with the reason "more than one trainee row matches this name"');
cw6 = cardWorld([['Syn Twin', 'twin.a@example.invalid'], [' syn  TWIN ', 'twin.b@example.invalid'], ['Syn One', 'one@example.invalid']],
  [['Syn Twin', 'MARK_A'], ['Syn One', 'MARK_ONE']]);
ok(cw6.cards.length === 1 && cw6.cards[0].marks[0] === 'MARK_ONE' && cw6.notice.length === 1,
   'two active rows that differ only by spacing and case are one name: no card for it; the other trainee still gets theirs');
[['cleared first', [['Syn Re', 'old@example.invalid', CLEARED], ['Syn Re', 'new@example.invalid', 'Active']], [['Syn Re', 'MARK_OLDROW'], ['Syn Re', 'MARK_NEWROW']]],
 ['active first', [['Syn Re', 'new@example.invalid', 'Active'], ['Syn Re', 'old@example.invalid', 'Closed / Released']], [['Syn Re', 'MARK_NEWROW'], ['Syn Re', 'MARK_OLDROW']]]]
  .forEach(c => {
    const w = cardWorld(c[1], c[2]);
    ok(w.cards.length === 1 && w.cards[0].to === 'new@example.invalid' && w.cards[0].marks[0] === 'MARK_NEWROW' && !w.notice.length,
       c[0] + ': a re-enrolled trainee gets exactly one card, to the active row\'s address, built from the active row\'s view row (it sent 2)');
  });
cw6 = cardWorld([['Syn Re', 'old@example.invalid', CLEARED], ['Syn Re', 'new@example.invalid', 'Active']], [['Syn Re', 'MARK_ONLY']]);
ok(cw6.cards.length === 1 && cw6.cards[0].marks[0] === 'MARK_ONLY' && cw6.cards[0].to === 'new@example.invalid',
   'one view row for the name: that row, as before');
cw6 = cardWorld([['Syn Re', 'new@example.invalid', 'Active']], [['Syn Other', 'MARK_X'], ['Syn Re', 'MARK_1'], ['Syn Re', 'MARK_2']]);
ok(cw6.cards.length === 0 && cw6.notice.length === 1 && /none is on the active/.test(cw6.notice[0].body),
   'two view rows of the name and neither on the active master row: no card, and the Training Division is told why');

// ================================================================= //
section('T7  dailyChecks: pattern flags and the approved-advancement phase join use the cleaned name');
// ================================================================= //
const LOW = { 'Assessment': 1, 'Treatment': 3, 'Communication': 3, 'Documentation': 3, 'Scene Leadership': 3, 'Professionalism': 3 };
function dailyWorld(evals, decisions, master) {
  F.reset();
  tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 5];
  prodTab(TAB.MASTER, master || [{ 'Trainee': 'Syn Real', 'Level': 'EMT', 'Training officer': 'Syn Fto', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  prodTab(TAB.ENGINE, []);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []);
  prodTab(TAB.URGENT, []);
  prodTab(TAB.DECISIONS, decisions || []);
  prodTab(TAB.EVAL, evals.map(e => Object.assign({ 'Timestamp': daysAgo(3), 'Trainee': e[0], 'FTO': e[1] }, LOW)));
  tab('HOME', null, [], 1);
  dailyChecks();
  return S.SENT.filter(m => /Pattern Flag/.test(m.subject)).map(m => String(m.body).split('\n').filter(l => /below standard/.test(l)));
}
['\u200B', '\u00C2', '\uFEFF\u200D'].forEach(b => {
  let pf = dailyWorld([[b, 'Syn Fto 1'], [b, 'Syn Fto 2']]);
  ok(pf.length === 0, 'two evaluations named ' + show(b) + ' (by two FTOs) are nobody\'s pair: no Pattern Flag (they were flagged as one trainee)');
  pf = dailyWorld([[b, 'Syn Fto 1'], [b + ' ', 'Syn Fto 2']]);
  ok(pf.length === 0, 'and ' + show(b) + ' beside ' + show(b + ' ') + ' still is not a pair');
});
let pf7 = dailyWorld([['Syn Real', 'Syn Fto 1'], ['Syn Real\u00A0', 'Syn Fto 1']]);
ok(pf7.length === 1 && pf7[0].length === 1 && /^Syn Real : Assessment below standard on the last two evaluations$/.test(pf7[0][0]),
   'a trailing no-break space does not split one trainee\'s rows: the pattern is flagged once, under the cleaned name');
pf7 = dailyWorld([['Syn Real', 'Syn Fto 1'], ['Syn  real', 'Syn Fto 2'], ['Syn Other', 'Syn Fto 1']]);
ok(pf7.length === 1 && pf7[0].length === 1 && /^Syn Real : /.test(pf7[0][0]), 'spacing and case variants are one trainee; a single evaluation is not a pattern');
function stuckMails(decTrainee, masterName) {
  F.reset();
  dailyWorld([], [{ 'TIMESTAMP': daysAgo(5), 'FILED BY': 'Staging Division Chief', 'ROLE': 'Division Chief of Training', 'TRAINEE': decTrainee,
    'ITEM TYPE': 'Advancement review', 'DECISION': 'Approved', 'PHASE AT DECISION': 'Phase 2' }],
    [{ 'Trainee': masterName, 'Level': 'EMT', 'Training officer': 'Syn Fto', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  return S.SENT.filter(m => /Advancement Approved but Phase Not Updated/.test(m.subject));
}
ok(stuckMails('Syn Real\u00A0', 'Syn Real').length === 1, 'an approval filed as "Syn Real" + U+00A0 joins the master row "Syn Real" (it was missed)');
ok(stuckMails('syn  REAL', 'Syn Real').length === 1, 'spacing and case variants join too');
ok(stuckMails('\u200B', '\u200B').length === 0 && stuckMails('', '\u200B').length === 0,
   'a name that cleans to \'\' joins nothing (an invisible-only master name and filing matched)');
ok(stuckMails('Syn Real', 'Syn Real').length === 1, 'control: the plain name still joins');

// ================================================================= //
section('U  rule U note: a WORD is a run of letters, digits and apostrophes (lead\'s shared vectors)');
// ================================================================= //
const NOTE = 'Marked closed, but no resolution is recorded';
const ucols = { resolution: 0, status: 1, dateClosed: 2 };
[['closed_not', false], ['closed pending_review', false], ["closed'not", true], ['closed\u2019not', true],
 ["closed don't-know", false], ['closed/open', false], ['Closed (not needed)', false], ['closed isn\u2019t', false],
 ['Closed: noted', true], ['closed cannot', true], ['Closed - re-opened', false], ['Resolved_pending', false],
 // the lead's hyphen rule: a hyphen splits words
 ['Closed (re-open)', false], ['Closed, open-ended', false]].forEach(c => {
  const st = urgentConcernStateV20_8_(['', c[0], ''], ucols);
  ok(st.open === true && (st.note === NOTE) === c[1], 'STATUS ' + show(c[0]) + ' : open, ' + (c[1] ? 'with' : 'without') + ' the note');
  const res = urgentConcernStateV20_8_(['Coached.', c[0], ''], ucols);
  ok(res.open === false && res.note === '', 'STATUS ' + show(c[0]) + ' with a resolution : closed, no note (open/closed unchanged)');
});

// ================================================================= //
section('T9  an ACTIVE cell is read without its invisible characters: "N"+U+200B grants no role');
// ================================================================= //
// CONTRACT "Registry ACTIVE for roles": loadRegistryV20_1_ and the 22 FTO ROSTER reader read ACTIVE as
// registryPersonIdForEmailV20_8_ does (activeCellIsNoV20_8_). The refusal is logged as every refusal is:
// one 18 SYSTEM LOG "ACCESS REFUSED" row and one 93 ACCESS LOG row with AUTHORIZED NO.
const T9_LEADER = 'synthetic.division@example.invalid', T9_FTO = 'synthetic.fto@example.invalid';
function roleWorld(regActive, rosterActive) {
  F.reset();
  prodTab(TAB.LOG, []);
  tab(TAB.ACCESS, ACCESS_HEADERS_V20_1, []);
  prodTab('22 FTO ROSTER', [{ 'FTO NAME': 'Syn Roster Fto', SHIFT: 'A', 'CERT LEVEL': 'Paramedic', 'TRAINS EMT': 'Y',
    'TRAINS AEMT': 'Y', 'TRAINS PARAMEDIC': 'Y', ACTIVE: rosterActive, EMAIL: T9_FTO }]);
  prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-T9-L', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Division Leader',
    'NORMALIZED NAME': 'syn division leader', EMAIL: T9_LEADER, ROLE: 'Division Chief of Training', ACTIVE: regActive }]);
}
const T9_INACTIVE = ['N\u200B', '\uFEFFNo', 'n\u00AD', 'N\u2060', '\u00C2N', 'No\u00A0', '\u200BNO\u200D', '\u200Cno'];
T9_INACTIVE.forEach(v => {
  roleWorld(v, 'Y');
  ok(resolveAuthorizedActorV20_1_(T9_LEADER).roles.length === 0 && loadRegistryV20_1_().byEmail[T9_LEADER].active === false,
     'registry ACTIVE ' + show(v) + ': the row is inactive and grants no role (it granted TRAINING_DIVISION)');
  S.ACTIVE = T9_LEADER; S.EFFECTIVE = T9_LEADER; S.UI = true;
  const g = requireActorV20_2_('ADVANCE TRAINEE');
  const acc = S.SHEETS[TAB.ACCESS].g.slice(4).filter(r => r && r[0]);
  ok(!g.ok && /^REFUSED : ADVANCE TRAINEE/.test(g.message) &&
     S.SYSLOG.filter(l => l.kind === 'ACCESS REFUSED').length === 1 &&
     acc.length === 1 && acc[0][2] === 'ADVANCE TRAINEE' && acc[0][5] === 'NO' && /held \[\]/.test(acc[0][9]),
     'registry ACTIVE ' + show(v) + ': ADVANCE TRAINEE is refused and logged as refusals are (one 18 SYSTEM LOG row, one 93 ACCESS LOG row)');
  roleWorld('Y', v);
  ok(resolveAuthorizedActorV20_1_(T9_FTO).roles.length === 0,
     '22 FTO ROSTER ACTIVE ' + show(v) + ': the roster FTO gets no FTO role (it was an FTO)');
});
roleWorld('No', 'No');
ok(resolveAuthorizedActorV20_1_(T9_LEADER).roles.length === 0 && resolveAuthorizedActorV20_1_(T9_FTO).roles.length === 0,
   '"No" is inactive on the registry (as before) and now on the 22 FTO ROSTER too (it was N only there)');
['Y', '', 'Y\u200B', ' yes ', '\u00A0'].forEach(v => {
  roleWorld(v, v);
  ok(resolveAuthorizedActorV20_1_(T9_LEADER).roles.join() === 'TRAINING_DIVISION' && resolveAuthorizedActorV20_1_(T9_FTO).roles.join() === 'FTO',
     'control: ACTIVE ' + show(v) + ' is active on both tabs (blank stays active)');
});
['N', 'n', 'No', 'NO', ' no '].forEach(v => ok(activeCellIsNoV20_8_(v), 'activeCellIsNoV20_8_(' + show(v) + ') is inactive'));
[null, undefined, '', 'Y', 'Inactive', 'FALSE', 'Nope', 'N/A', 0].forEach(v =>
  ok(!activeCellIsNoV20_8_(v), 'activeCellIsNoV20_8_(' + (v === undefined ? 'undefined' : show(v)) + ') is active (only N / No are inactive; owner question)'));

// ================================================================= //
section('T10 (P3-O2)  backfill cleanup: never a Medical Director item, and "released" only on positive evidence');
// ================================================================= //
// applyBackfillCleanupV20_1 ('CLEAN BACKFILL') closed open 12 DECISION QUEUE items 'Closed : trainee released'
// by 'System' whenever the trainee only looked closed. Rows 5.. below, by position (DQ_COL_V20_8).
function cleanupWorld(extraMaster) {
  F.reset(); asDivision();
  prodTab(TAB.MASTER, [
    { 'Trainee': 'Syn Gone', 'Level': 'EMT', 'Current Phase': 'Phase 4', 'Program status': 'Closed / Released' },
    { 'Trainee': 'Syn Re', 'Level': 'EMT', 'Current Phase': 'Phase 4', 'Program status': CLEARED },
    { 'Trainee': 'Syn Re', 'Level': 'Paramedic', 'Current Phase': 'Phase 1', 'Program status': 'Active' }].concat(extraMaster || []));
  const d = daysAgo(4), DIV = 'Division Chief of Training';
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [
    [d, 'Syn Gone', 'Clinical disagreement : Medical Director review', 'Medical Director', '', '', '', '', ''],  // 5  MD item
    [d, 'Syn Gone', 'Advancement review', DIV, '', '', 'AWAITING MEDICAL DIRECTOR', '', ''],                    // 6  awaiting the MD
    [d, 'Syn Gnoe', 'Advancement review', DIV, '', '', '', '', ''],                                              // 7  misspelt
    [d, '\u200B', 'Advancement review', DIV, '', '', '', '', ''],                                                // 8  cleans to ''
    [d, 'Syn Re', 'Advancement review', DIV, '', '', '', '', ''],                                                // 9  re-enrolled
    [d, 'Syn Gone', 'NRT outcome : extend / reassign / release', DIV, '', '', '', '', ''],                       // 10 ordinary, closed trainee
    [d, 'Syn Gone', 'Advancement review', DIV, '', '', '', '', 'CLOSED'],                                        // 11 STATUS CLOSED already
    [d, 'Syn Gone', 'Advancement review', 'MD', '', '', '', '', '']]);                                           // 12 owner "MD"
}
const qRow = row => S.SHEETS[TAB.QUEUE].g[row - 1];
const rowsOf = list => (list || []).map(x => x.row).join(',');
cleanupWorld();
let bp = backfillCleanupPlanV20_1_();
ok(rowsOf(bp.queueCloses) === '10' && bp.queueCloses[0].note === 'Closed : trainee released',
   'the plan closes only row 10, an ordinary item for a trainee whose every master row is closed - planned: ' + rowsOf(bp.queueCloses));
ok(rowsOf(bp.leftForMd) === '5,6,12',
   'a "Clinical disagreement : Medical Director review" item, an item AWAITING MEDICAL DIRECTOR and one owned by "MD" are left for the Medical Director (rows 5, 6, 12) - got ' + rowsOf(bp.leftForMd));
ok(rowsOf(bp.notOnMaster) === '7,8',
   'a misspelt name and a name that cleans to \'\' are never closed and are listed as not found on the master (rows 7, 8) - got ' + rowsOf(bp.notOnMaster));
ok(!bp.queueCloses.some(x => x.row === 9), 'the re-enrolled trainee\'s item stays open (already right since e6d8817, G2)');
ok(!bp.queueCloses.some(x => x.row === 11), 'an item STATUS already reads CLOSED is not "closed" again (the one closure rule)');
const pv10 = String(previewBackfillCleanupV20_1());
const mdLine = pv10.split('\n').filter(l => /left for the Medical Director/.test(l))[0] || '';
const nfLine = pv10.split('\n').filter(l => /name not found on the master/.test(l))[0] || '';
ok(/Tab 12 open items to close : 1\b/.test(pv10) && /: 3  \(rows 5, 6, 12\)/.test(mdLine) && /: 2  \(rows 7, 8\)/.test(nfLine) &&
   !/Syn/.test(mdLine + nfLine),
   'the preview lists both groups with counts and row numbers only, no names');
let beforeQ = JSON.stringify(S.SHEETS[TAB.QUEUE].g.slice(4).map((r, i) => i === 5 ? null : r));
const ap10 = String(applyBackfillCleanupV20_1('CLEAN BACKFILL'));
ok(/Tab 12 items closed : 1\b/.test(ap10) && qRow(10)[5] === 'Closed : trainee released' && qRow(10)[6] === 'System',
   'apply closes what the preview listed, and only that (1 item, row 10, by System)');
ok(JSON.stringify(S.SHEETS[TAB.QUEUE].g.slice(4).map((r, i) => i === 5 ? null : r)) === beforeQ,
   'apply leaves the Medical Director items, the misspelt and blank names, the re-enrolled trainee and the STATUS-closed item exactly as they were');
ok(/left for the Medical Director : 3/.test(ap10) && /name not found on the master : 2/.test(ap10),
   'the apply result reports the two groups it left open');
// apply re-derives the plan: a change after the preview is honoured
cleanupWorld();
ok(/Tab 12 open items to close : 1\b/.test(String(previewBackfillCleanupV20_1())), 're-derive: the preview plans row 10');
S.SHEETS[TAB.MASTER].g.push(F.prodRow(TAB.MASTER, { 'Trainee': 'Syn Gone', 'Level': 'Paramedic', 'Current Phase': 'Phase 1', 'Program status': 'Active' }));
const ap10b = String(applyBackfillCleanupV20_1('CLEAN BACKFILL'));
ok(/Tab 12 items closed : 0\b/.test(ap10b) && !qRow(10)[5],
   're-derive: the trainee is re-enrolled after the preview, and apply closes nothing (it plans again, under the lock)');
// apply re-checks each planned row before it writes
cleanupWorld();
const realPlan = backfillCleanupPlanV20_1_;
backfillCleanupPlanV20_1_ = function () {
  const p = realPlan(); qRow(10)[1] = 'Syn Other'; return p;      // the row changes between planning and writing
};
const ap10c = String(applyBackfillCleanupV20_1('CLEAN BACKFILL'));
backfillCleanupPlanV20_1_ = realPlan;
ok(/Tab 12 items closed : 0\b/.test(ap10c) && /changed while this ran : 1 \(rows 10\)/.test(ap10c) && !qRow(10)[5],
   'a planned row that no longer holds the planned TRAINEE is left, and said');


// ================================================================= //
section('F1  a name with a PROGRAM STATUS in doubt is held by every writer that acts for a trainee');
// ================================================================= //
// T2 (closed = every master row inactive) reads a current "Clo"+U+200B+"sed" row as active as written, so a name
// whose rows are [old "Closed / Released", current "Clo"+U+200B+"sed"] looked re-enrolled: "Work my queue" offered
// it and the stranded migration wrote a permanent 21 SKILL SIGN-OFF LOG row for it (8f5ad76 refused both). One row
// in doubt alone resolves (K1 reads the cell as written), so the writers behind resolve need the hold too.
const F1_SHAPES = {
  'old "Closed / Released" + current hidden': [['Closed / Released', 'Phase 4', 400], [HIDDEN_CLOSED, 'Phase 2', 30]],
  'current hidden + old "Closed / Released"': [[HIDDEN_CLOSED, 'Phase 2', 30], ['Closed / Released', 'Phase 4', 400]],
  'one row, hidden': [[HIDDEN_CLOSED, 'Phase 2', 30]]
};
function f1World(shape) {
  F.reset(); asDivision();
  prodTab(TAB.MASTER, F1_SHAPES[shape].map(r => ({ 'Trainee': 'Syn Held', 'Level': 'EMT', 'Current Phase': r[1],
    'Program status': r[0], 'Phase started': daysAgo(r[2]) })).concat([
    { 'Trainee': 'Syn Ok', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active', 'Phase started': daysAgo(30) }]));
  prodTab(TAB.SKILL_SIGNOFF, []);
}
const f1HeldRow = shape => 5 + F1_SHAPES[shape].findIndex(r => r[0] === HIDDEN_CLOSED);
const f1Signed = () => S.SHEETS[TAB.SKILL_SIGNOFF].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null))
  .map(r => String(r[F.PROD_HEADERS[TAB.SKILL_SIGNOFF].indexOf('TRAINEE')]));
const f1Request = (n, decided) => Object.assign({ 'Ready since': daysAgo(9), 'TRAINEE': n, 'SKILL ID': 'SYN-A',
  'SKILL': 'Synthetic Skill A', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-' + n.replace(/\W/g, '') },
  decided ? { 'DECISION': 'Return for more evidence', 'DECIDED BY': 'Staging Division Chief', 'DECISION DATE': daysAgo(1),
              'Reason for the decision': 'synthetic rationale' } : {});
const f1RatCol = F.PROD_HEADERS[TAB.SKILL_VALIDATION].indexOf('Reason for the decision');
Object.keys(F1_SHAPES).forEach(shape => {
  f1World(shape);
  const hold = masterStatusWriteHoldV20_8_('Syn Held');
  const reason = hold ? hold.reason : '(no hold)';
  ok(hold && /invisible character/.test(reason) && reason.indexOf('row ' + f1HeldRow(shape) + ' ') >= 0 && !masterStatusWriteHoldV20_8_('Syn Ok'),
     shape + ': control: the hold names row ' + f1HeldRow(shape) + ', and the clean name has none');

  // workMyQueueV20_1
  f1World(shape);
  prodTab(TAB.SKILL_VALIDATION, [f1Request('Syn Held'), f1Request('Syn Ok')]);
  let ui = fakeUi([]);
  workMyQueueV20_1();
  SpreadsheetApp.getUi = realGetUi;
  ok(ui.prompts.length === 1 && /Syn Ok/.test(ui.prompts[0]) && !ui.prompts.some(x => /Syn Held/.test(x)),
     shape + ': "Work my queue" does not offer the held name (the clean name is still offered)');
  ok(ui.alerts.some(a => /Held, not offered \(PROGRAM STATUS IN DOUBT\)/.test(a) && a.indexOf(reason) >= 0),
     shape + ': and lists it with the hold\'s own reason');
  f1World(shape);
  prodTab(TAB.SKILL_VALIDATION, [f1Request('Syn Held')]);
  ui = fakeUi([]);
  workMyQueueV20_1();
  SpreadsheetApp.getUi = realGetUi;
  ok(!ui.prompts.length && ui.alerts.length === 1 && /^Nothing can be offered now\./.test(ui.alerts[0]) &&
     !/Queue is clear/.test(ui.alerts[0]) && ui.alerts[0].indexOf(reason) >= 0,
     shape + ': with only the held request, it says nothing can be offered (not "Queue is clear") and why');

  // previewStrandedDecisionsV20_1 / applyStrandedDecisionsV20_1, even with "INCLUDE CLOSED"
  f1World(shape);
  prodTab(TAB.SKILL_VALIDATION, [f1Request('Syn Held', true), f1Request('Syn Ok', true)]);
  const pv = String(previewStrandedDecisionsV20_1());
  ok(pv.indexOf('FLAG: HELD : PROGRAM STATUS IN DOUBT — ' + reason) >= 0 && !/TRAINEE IS CLOSED\/RELEASED/.test(pv),
     shape + ': the stranded preview flags the held name with the hold\'s reason');
  const ap = String(applyStrandedDecisionsV20_1('RECORD STRANDED', 'INCLUDE CLOSED'));
  ok(f1Signed().indexOf('Syn Held') < 0 && f1Signed().indexOf('Syn Ok') >= 0,
     shape + ': the stranded apply writes no 21 SKILL SIGN-OFF LOG row for the held name, even with "INCLUDE CLOSED" (the clean name is recorded)');
  ok(ap.slice(ap.indexOf('Skipped:')).indexOf('row 5 Syn Held (held : PROGRAM STATUS IN DOUBT — ' + reason + ')') >= 0 &&
     String(S.SHEETS[TAB.SKILL_VALIDATION].g[4][f1RatCol]) === 'synthetic rationale',
     shape + ': it is listed as skipped with the reason, and its RATIONALE is not annotated');

  // recordDecisionForRowV20_1_: the single sign-off writer (the RECORD checkbox, recordPending, tab 23, a witnessed skill)
  f1World(shape);
  prodTab(TAB.SKILL_VALIDATION, [f1Request('Syn Held', true)]);
  S.SYSLOG = [];
  const rd = String(recordDecisionForRowV20_1_(5));
  ok(f1Signed().length === 0 && rd.indexOf('Row 5 NOT recorded: ') === 0 && rd.indexOf(reason.replace(/\.$/, '')) >= 0 &&
     S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && l.detail.indexOf(reason.replace(/\.$/, '')) >= 0),
     shape + ': the sign-off writer itself refuses the held name, logs SKILL DECISION BLOCKED and writes no row');

  // approveTraineeOnViewV20_1 (tab 23)
  f1World(shape);
  prodTab(TAB.SKILL_VALIDATION, [f1Request('Syn Held')]);
  tab(TAB.TRAINEE_SKILLS, [], []);
  S.SHEETS[TAB.TRAINEE_SKILLS].g[3] = ['', '', 'Syn Held'];
  ui = fakeUi(['A', 'synthetic rationale']);
  approveTraineeOnViewV20_1();
  SpreadsheetApp.getUi = realGetUi;
  ok(!ui.prompts.length && f1Signed().length === 0 && ui.alerts.some(a => a.indexOf(reason) >= 0),
     shape + ': "Approve on tab 23" offers nothing for the held name and gives the reason');

  // recordSkillDirectV20_1 (a witnessed skill)
  f1World(shape);
  prodTab(TAB.SKILL_VALIDATION, []);
  ui = fakeUi(['Syn Held', 'SYN-A', '', 'synthetic rationale']);
  recordSkillDirectV20_1();
  SpreadsheetApp.getUi = realGetUi;
  ok(ui.prompts.length === 1 && f1Signed().length === 0 && S.SHEETS[TAB.SKILL_VALIDATION].g.length === 4 &&
     ui.alerts.some(a => a.indexOf(reason) >= 0),
     shape + ': "Record a witnessed skill" stops after the name, writes nothing, and gives the reason');

  // advanceTraineeNow (menu): applyAdvancementV20_1 holds it (T8c); now it says so after the name, not after four questions
  f1World(shape);
  const mBefore = masterSnap();
  ui = fakeUi(['Syn Held', '', 'synthetic rationale']);
  advanceTraineeNow();
  SpreadsheetApp.getUi = realGetUi;
  ok(ui.prompts.length === 1 && masterSnap() === mBefore && ui.alerts.some(a => a.indexOf(reason) >= 0),
     shape + ': "Advance a trainee" stops after the name with the reason, and writes nothing');

  // validateSkillEventV20_1_ (the Skills Quick Log): the event is rejected with the reason
  f1World(shape);
  const probs = validateSkillEventV20_1_({ shiftDate: daysAgo(1), stage: 'P', attested: true },
    { status: 'APPROVED', levels: 'ALL' }, resolveTraineeV20_1_('Syn Held'), { ok: false, reason: 'synthetic' });
  ok(probs.some(x => x.indexOf(reason) >= 0), shape + ': skill evidence for the held name is rejected with the reason');
  const okProbs = validateSkillEventV20_1_({ shiftDate: daysAgo(1), stage: 'P', attested: true },
    { status: 'APPROVED', levels: 'ALL' }, resolveTraineeV20_1_('Syn Ok'), { ok: false, reason: 'synthetic' });
  ok(!okProbs.some(x => /invisible character/.test(x)), shape + ': control: the clean name\'s evidence carries no hold');

  // backfillCleanupPlanV20_1_: two identical open items of the held name (the second was closed as a duplicate)
  f1World(shape);
  const DIV = 'Division Chief of Training';
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [
    [daysAgo(6), 'Syn Held', 'Advancement review', DIV, '', '', '', '', ''],
    [daysAgo(4), 'Syn Held', 'Advancement review', DIV, '', '', '', '', ''],
    [daysAgo(6), 'Syn Ok', 'Advancement review', DIV, '', '', '', '', ''],
    [daysAgo(4), 'Syn Ok', 'Advancement review', DIV, '', '', '', '', '']]);
  const hp = backfillCleanupPlanV20_1_();
  ok(rowsOf(hp.queueCloses) === '8' && rowsOf(hp.heldInDoubt) === '5,6' && hp.heldInDoubt.every(x => x.reason === reason),
     shape + ': the backfill cleanup closes neither item of the held name (held, with the reason); the clean duplicate (row 8) still closes - closes: ' + rowsOf(hp.queueCloses));
  const hpv = String(previewBackfillCleanupV20_1());
  ok(/Tab 12 open items held : PROGRAM STATUS IN DOUBT : 2  \(rows 5, 6\)/.test(hpv) && hpv.indexOf('   row 5 : ' + reason) >= 0,
     shape + ': the preview lists them as held, with the reason');
});

// onHandoverSubmitV19: a card is never issued for a name in doubt (a closed trainee's card is refused to an FTO)
(function () {
  const saved = { a: resolveAuthorizedActorV20_1_, v: actorMayViewTraineeV20_1_, h: handoverHtmlV19_, b: badgeBlobV19_ };
  resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['FTO'], person: { name: 'Syn Fto', email: 'syn.fto@example.invalid' } });
  actorMayViewTraineeV20_1_ = () => true;   // the FTO may view this trainee: only the hold can refuse
  handoverHtmlV19_ = () => '<p>synthetic card</p>';
  badgeBlobV19_ = () => null;
  const send = (shape, who) => {
    f1World(shape);
    prodTab(TAB.LEDGER, []);
    tab(TAB.ACCESS, ['ACCESS ID', 'TIMESTAMP', 'KIND', 'REQUESTED BY', 'VERIFIED EMAIL', 'AUTHORIZED', 'SUBJECT', 'DELIVERED TO', 'REASON', 'DETAIL'], []);
    S.SYSLOG = []; S.SENT = [];
    const items = [['Your name', 'Syn Fto'], ['Trainee you are covering', who], ['Reason', 'coverage']].map(([t, v]) =>
      ({ getItem: () => ({ getTitle: () => t }), getResponse: () => v }));
    const resp = { getId: () => 'RESP-F1', getItemResponses: () => items, getRespondentEmail: () => 'syn.fto@example.invalid', getTimestamp: () => new Date() };
    const HF = { getId: () => 'HANDOVER-FORM', getTitle: () => FORM_TITLES.HANDOVER, getResponses: () => [resp], getResponse: () => resp };
    S.FORMS['HANDOVER-FORM'] = HF; S.PROPS.FORM_IDS = JSON.stringify(['HANDOVER-FORM']);
    onHandoverSubmitV19({ response: resp, source: HF });
    return S.SENT.filter(m => /Handover Card :/.test(m.subject || '')).length;
  };
  try {
    Object.keys(F1_SHAPES).forEach(shape => {
      const cards = send(shape, 'Syn Held');
      ok(cards === 0 && S.SYSLOG.some(l => l.kind === 'HANDOVER DENIED' && /invisible character/.test(l.detail)),
         shape + ': a handover card for the held name is not issued; the request goes to the Training Division with the reason');
    });
    ok(send('one row, hidden', 'Syn Ok') === 1, 'control: a handover card for the clean name is issued');
  } finally {
    resolveAuthorizedActorV20_1_ = saved.a; actorMayViewTraineeV20_1_ = saved.v; handoverHtmlV19_ = saved.h; badgeBlobV19_ = saved.b;
  }
})();

// ================================================================= //
section('F2  the backfill cleanup leaves open every spelling of a Medical Director item, and every item the portal routes to the Medical Director');
// ================================================================= //
// queueItemForMedicalDirectorV20_8_ read 'clinical disagreement' only at the start of ITEM and 'medical director' /
// 'md' only as whole words after the name normaliser, so hand-typed spellings the portal shows the Medical Director
// were closed 'Closed : trainee released' by System.
const F2_DIV = 'Division Chief of Training';
const F2_ROWS = [  // [ITEM, OWNER, DECIDED BY, STATUS, why]
  ['Clinical-disagreement : review', F2_DIV, '', '', 'ITEM with a hyphen'],
  ['Clinicaldisagreement', F2_DIV, '', '', 'ITEM run together'],
  ['Clinical\u2060 disagreement : review', F2_DIV, '', '', 'ITEM with U+2060'],
  ['Clinical readiness : physician review', F2_DIV, '', '', 'ITEM naming a physician review'],
  ['Medical Directors review', F2_DIV, '', '', 'ITEM plural'],
  ['Advancement review', 'M.D.', '', '', 'OWNER M.D.'],
  ['Advancement review', 'Med Director', '', '', 'OWNER Med Director'],
  ['Advancement review', 'medical_director', '', '', 'OWNER medical_director'],
  ['Advancement review', F2_DIV, 'AWAITING MEDICAL-DIRECTOR', '', 'DECIDED BY with a hyphen'],
  ['Advancement review', F2_DIV, '', 'Pending M.D.', 'STATUS Pending M.D.'],
  ['Advancement review', F2_DIV, 'AWAITING MEDICAL', 'DIRECTOR', 'DECIDED BY + STATUS read together (the portal joins them)'],
  ['Advancement review', 'Physician review', '', '', 'OWNER physician review'],
  ['Nonclinical follow-up', F2_DIV, '', '', 'ITEM holding "clinical" inside a word (the portal\'s substring)']
];
const F2_CONTROLS = [['Advancement review', F2_DIV, '', ''], ['Command staff review', F2_DIV, '', ''], ['NRT outcome : extend', 'Admin', '', 'OPEN']];
function f2World(rows) {
  F.reset(); asDivision();
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Gone', 'Level': 'EMT', 'Current Phase': 'Phase 4', 'Program status': 'Closed / Released' }]);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], rows.map(r => [daysAgo(4), 'Syn Gone', r[0], r[1], '', '', r[2], '', r[3]]));
}
f2World(F2_ROWS.concat(F2_CONTROLS));
const f2p = backfillCleanupPlanV20_1_();
F2_ROWS.forEach((r, i) => ok(f2p.leftForMd.some(x => x.row === 5 + i) && !f2p.queueCloses.some(x => x.row === 5 + i),
  'left for the Medical Director: ' + r[4] + ' ' + show(r.slice(0, 4))));
ok(rowsOf(f2p.queueCloses) === [0, 1, 2].map(i => 5 + F2_ROWS.length + i).join(','),
   'control: an ordinary item, "Command staff review" (no MD word) and an item owned by Admin still close - closes: ' + rowsOf(f2p.queueCloses));

// Parity: every open item portal/20_Data.gs routedToMedicalDirectorV1_ accepts must be left open. The predicate is
// loaded from the portal file (read only) and called with an empty trainee map, its broadest answer.
const portalSrc = require('fs').readFileSync(require('path').join(F.ROOT, 'portal', '20_Data.gs'), 'utf8');
const portalFn = (portalSrc.match(/^function routedToMedicalDirectorV1_\(item, byNorm\) \{[\s\S]*?^\}$/m) || [])[0];
ok(!!portalFn && /medical director\|clinical/.test(portalFn), 'the portal predicate is found in portal/20_Data.gs');
const portalRouted = new Function('dualReleaseTraineeV1_', 'dualReleaseLevelV1_', portalFn + '\nreturn routedToMedicalDirectorV1_;')(
  () => ({ unresolved: true, levelInDoubt: true, rec: {} }), () => true);
let seed = 20261203;
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const pick = a => a[rnd(a.length)];
const ITEM_T = ['Clinical', 'clinical', 'CLINICAL', 'Nonclinical', 'clinically', 'Medical Director', 'medical director', 'MEDICAL DIRECTOR',
  'Medical Directors', 'Medical Directorate', 'Advancement', 'advancement', 'review', ' ', ' : ', '-', '_', 'disagreement', 'Clin', 'ical',
  'Medical', 'Director', '\u200B', '\u2060', '\u00A0', 'MD', 'M.D.', 'x', 'Pre', 'NRT outcome', 'Phase 3', '/', '(', ')'];
const BY_T = ['', '', 'AWAITING MEDICAL DIRECTOR', 'awaiting medical director', 'AWAITING MEDICAL', 'AWAITING', 'MEDICAL DIRECTOR', 'DIRECTOR',
  'Staging Division Chief', 'AWAITING MEDICAL DIRECTOR (two keys)', ' AWAITING MEDICAL DIRECTOR '];
const ST_T = ['', '', 'OPEN', 'DIRECTOR', 'MEDICAL DIRECTOR', 'Pending', ' DIRECTOR', 'Awaiting Medical Director', 'Open'];
const corpus = [];
F2_ROWS.concat(F2_CONTROLS).forEach(r => corpus.push([r[0], r[1], r[2], r[3]]));
for (let i = 0; i < 4000; i++) {
  let item = ''; const n = 1 + rnd(4); for (let k = 0; k < n; k++) item += pick(ITEM_T);
  corpus.push([item, pick([F2_DIV, 'Admin', '', 'Medical Director']), pick(BY_T), pick(ST_T)]);
}
const accepted = corpus.filter(r => portalRouted({ item: String(r[0]).trim(), norm: 'syn gone', decidedBy: String(r[2]).trim(), status: String(r[3]).trim() }, {}));
f2World(accepted);
const parity = backfillCleanupPlanV20_1_();
const missed = accepted.filter((r, i) => !parity.leftForMd.some(x => x.row === 5 + i));
ok(accepted.length > 1000 && missed.length === 0 && parity.queueCloses.length === 0,
   'parity: all ' + accepted.length + ' open items the portal routes to the Medical Director (of ' + corpus.length +
   ' generated) are left open; missed ' + missed.length + (missed.length ? ' e.g. ' + show(missed[0]) : ''));
ok(corpus.some(r => !portalRouted({ item: String(r[0]).trim(), norm: 'syn gone', decidedBy: String(r[2]).trim(), status: String(r[3]).trim() }, {})),
   'control: the generated corpus also holds items the portal does not route (so the check above is not vacuous)');

// ================================================================= //
section('F3  apply closes a planned row only if every cell still reads as planned');
// ================================================================= //
// The re-check compared TRAINEE and ITEM only, so with two open items of one TRAINEE and ITEM (the duplicate case), a
// row inserted above them while apply ran moved the KEPT item onto the planned row and apply closed it.
function dupWorld() {
  F.reset(); asDivision();
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Dup', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [
    [daysAgo(10), 'Syn Dup', 'Advancement review', 'Division Chief of Training', '', '', '', '', ''],    // 5 kept (older)
    [daysAgo(2), 'Syn Dup', 'Advancement review', 'Division Chief of Training', '', '', '', '', '']]);   // 6 the duplicate
}
const NEW_ROW = () => [daysAgo(1), 'Syn New', 'NRT outcome : extend', 'Division Chief of Training', '', '', '', '', ''];
const withEdit = edit => {
  const real = backfillCleanupPlanV20_1_;
  backfillCleanupPlanV20_1_ = function () { const p = real(); edit(); return p; };   // a person edits tab 12 mid-run
  try { return String(applyBackfillCleanupV20_1('CLEAN BACKFILL')); } finally { backfillCleanupPlanV20_1_ = real; }
};
dupWorld();
const dp = backfillCleanupPlanV20_1_();
ok(rowsOf(dp.queueCloses) === '6' && dp.queueCloses[0].note === 'Duplicate : consolidated with row 5', 'control: the plan closes row 6 as a duplicate of row 5');
let r3 = withEdit(() => S.SHEETS[TAB.QUEUE].g.splice(4, 0, NEW_ROW()));
ok(!qRow(5)[5] && !qRow(6)[5] && !qRow(7)[5] && /Tab 12 items closed : 0\b/.test(r3) && /changed while this ran : 1 \(rows 6\)/.test(r3),
   'a row inserted above the pair: the kept item (now row 6) is not closed, nothing is, and row 6 is reported as changed');
dupWorld();
r3 = withEdit(() => { S.SHEETS[TAB.QUEUE].g[4] = NEW_ROW(); });
ok(!qRow(6)[5] && /Tab 12 items closed : 0\b/.test(r3) && /changed while this ran : 1 \(rows 6\)/.test(r3),
   'the kept row 5 replaced by another item: the duplicate (row 6, unchanged) is not closed against a row 5 that no longer holds it');
dupWorld();
r3 = withEdit(() => { S.SHEETS[TAB.QUEUE].g[5][3] = 'Admin'; });
ok(!qRow(6)[5] && /changed while this ran : 1 \(rows 6\)/.test(r3), 'any cell of the planned row changed (OWNER): left, and said');
dupWorld();
r3 = String(applyBackfillCleanupV20_1('CLEAN BACKFILL'));
ok(qRow(6)[5] === 'Duplicate : consolidated with row 5' && !qRow(5)[5] && !/changed while this ran/.test(r3),
   'control: with no edit, the duplicate row 6 is closed and the kept row 5 is not');
// STATUS is the sheet's formula (production: OPEN, or BREACHED once DUE < NOW()): the clock alone is not a change
dupWorld();
S.SHEETS[TAB.QUEUE].g[4][8] = 'OPEN'; S.SHEETS[TAB.QUEUE].g[5][8] = 'OPEN';
r3 = withEdit(() => { S.SHEETS[TAB.QUEUE].g[4][8] = 'BREACHED'; S.SHEETS[TAB.QUEUE].g[5][8] = 'BREACHED'; });
ok(qRow(6)[5] === 'Duplicate : consolidated with row 5' && !/changed while this ran/.test(r3),
   'STATUS turning from OPEN to BREACHED by the clock while apply runs is not a change: the duplicate still closes');

// ================================================================= //
section('F4  apply lists what it closed, and says when that differs from a preview count passed in');
// ================================================================= //
cleanupWorld();
let p4 = String(previewBackfillCleanupV20_1());
let a4 = String(applyBackfillCleanupV20_1('CLEAN BACKFILL', 1));
ok(/Tab 12 items closed : 1\n   row 10 : Syn Gone \| NRT outcome : extend \/ reassign \/ release  → Closed : trainee released\n/.test(a4) &&
   !/differs from the preview count/.test(a4) && /Tab 12 open items to close : 1\b/.test(p4),
   'the result lists the row it closed, with the same line the preview showed; the count matches the preview (1), so nothing more is said');
cleanupWorld();
p4 = String(previewBackfillCleanupV20_1());
S.SHEETS[TAB.QUEUE].g.push([daysAgo(1), 'Syn Gone', 'Advancement review (late)', 'Division Chief of Training', '', '', '', '', '', '']);
a4 = String(applyBackfillCleanupV20_1('CLEAN BACKFILL', '1'));
ok(/Tab 12 items closed : 2\n   row 10 : [^\n]*\n   row 13 : [^\n]*→ Closed : trainee released\n/.test(a4) &&
   /This differs from the preview count passed in \(1\)/.test(a4) && qRow(13)[5] === 'Closed : trainee released',
   'an item appended after the preview: apply closes 2, lists both, and says it differs from the preview count 1');
ok(S.SYSLOG.some(l => l.kind === 'BACKFILL CLEANUP APPLIED' && /preview count passed in 1/.test(l.detail)), 'and the log line says so');
cleanupWorld();
a4 = String(applyBackfillCleanupV20_1('CLEAN BACKFILL'));
ok(/Tab 12 items closed : 1\n   row 10 : /.test(a4) && !/differs/.test(a4), 'no preview count passed in: the list, and no comparison (stepK_cleanBackfill is unchanged)');


// ================================================================= //
section('R1  a Skills Quick Log submission computes the hold once, however many events it has; results unchanged');
// ================================================================= //
// F1 put the hold in validateSkillEventV20_1_, which runs once per event, and each call read 01 TRAINEE MASTER: a
// 100-event submission (two skills x 50 reps) read it 101 times where 8824c64 read it once. One writeHoldLookupV20_8_
// per submission now serves every event (they all have the same trainee).
const R1_SHAPES = {
  clean: [['Active', 30]],
  'one row, hidden': [[HIDDEN_CLOSED, 30]],
  closed: [['Closed / Released', 30]],
  're-enrolled': [['Closed / Released', 400], ['Active', 30]]
};
const r1Item = (t, type, v, rows) => ({ getItem: () => ({ getTitle: () => t, getType: () => type, asGridItem: () => ({ getRows: () => rows }) }),
  getResponse: () => v });
const r1Real = { read: readTableV20_1_, hold: masterStatusWriteHoldV20_8_, lookup: writeHoldLookupV20_8_ };
let r1Reads = 0, r1Holds = 0;
readTableV20_1_ = function (name) { if (name === TAB.MASTER) r1Reads++; return r1Real.read.apply(this, arguments); };
masterStatusWriteHoldV20_8_ = function () { r1Holds++; return r1Real.hold.apply(this, arguments); };
function r1Submit(shape, reps, noMemo) {
  F.reset();
  prodTab(TAB.LEDGER, []);
  tab(TAB.SKILL_EVIDENCE, SKILL_EVIDENCE_HEADERS_V19.concat(SKILL_EVIDENCE_V20_1_EXTRA), []);
  prodTab(TAB.MASTER, R1_SHAPES[shape].map(r => ({ 'Trainee': 'Syn Trainee', 'Level': 'EMT', 'Current Phase': 'Phase 2',
    'Program status': r[0], 'Training officer': 'Syn Fto', 'Phase started': daysAgo(r[1]) })));
  prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto', 'TRAINS EMT': 'Y', 'TRAINS AEMT': 'N', 'TRAINS PARAMEDIC': 'N', 'ACTIVE': 'Y' }]);
  tab(TAB.CATALOG, F.PROD_HEADERS['15 SKILL CATALOG'], [
    ['SK-1', 'Airway', 'Synthetic skill', 'Y', 'Y', 'Y', 'Y', '', 1, 0, 1, 1, '', '', '', '', 'APPROVED'],
    ['SK-2', 'Airway', 'Synthetic skill two', 'Y', 'Y', 'Y', 'Y', '', 1, 0, 1, 1, '', '', '', '', 'APPROVED']]);
  S.SYSLOG = []; S.SENT = [];
  const items = [r1Item('FTO name', 'TEXT', 'Syn Fto'), r1Item('Trainee', 'TEXT', 'Syn Trainee'),
    r1Item('Shift date', 'DATE', '2026-11-30'),
    r1Item('Airway', 'GRID', ['Performed with coaching', 'Performed with coaching'], ['Synthetic skill', 'Synthetic skill two']),
    r1Item('Attestation', 'CHECKBOX', ['yes'])];
  if (reps) items.push(r1Item('Airway' + REPS_SUFFIX_V20, 'PARAGRAPH_TEXT', reps));
  const resp = { getId: () => 'R-R1', getRespondentEmail: () => '', getTimestamp: () => new Date(2026, 10, 30, 12), getItemResponses: () => items };
  if (noMemo) writeHoldLookupV20_8_ = () => masterStatusWriteHoldV20_8_;     // c48eb5b: the hold read for every event
  r1Reads = 0; r1Holds = 0;
  try { onSkillsGridSubmitV20({ response: resp, source: { getId: () => 'SKF', getTitle: () => FORM_TITLES.SKILLS_EMT } }); }
  finally { writeHoldLookupV20_8_ = r1Real.lookup; }
  const H = SKILL_EVIDENCE_HEADERS_V19.concat(SKILL_EVIDENCE_V20_1_EXTRA);
  const volatile = ['EVENT ID', 'TIMESTAMP'].map(h => H.indexOf(h));
  const rows = S.SHEETS[TAB.SKILL_EVIDENCE].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
  return { reads: r1Reads, holds: r1Holds, events: rows.length,
    results: rows.map(r => String(r[H.indexOf('VALIDATION RESULT')])),
    evidence: JSON.stringify(rows.map(r => r.map((v, i) => volatile.indexOf(i) >= 0 ? '' : v instanceof Date ? v.getTime() : v))),
    mail: JSON.stringify(S.SENT.map(m => [m.to, m.subject, m.body])), logs: JSON.stringify(S.SYSLOG.map(l => [l.kind, l.detail])) };
}
try {
  Object.keys(R1_SHAPES).forEach(shape => {
    const one = r1Submit(shape, '');
    const many = r1Submit(shape, 'Synthetic skill 50, Synthetic skill two 50');
    ok(many.events === 100 && one.events === 2, shape + ': control: the submissions hold 2 and 100 events (got ' + one.events + ', ' + many.events + ')');
    ok(many.reads === one.reads && many.reads <= 2 && many.holds <= 1,
       shape + ': 100 events read 01 TRAINEE MASTER ' + many.reads + ' time(s), as 2 events do (' + one.reads +
       '), and compute the hold ' + many.holds + ' time(s) (c48eb5b: 101 reads, 100 holds)');
    const old = r1Submit(shape, 'Synthetic skill 50, Synthetic skill two 50', true);
    ok(old.holds === (many.holds ? 100 : 0) && old.evidence === many.evidence && old.mail === many.mail && old.logs === many.logs,
       shape + ': the evidence rows, mails and log rows are identical to the hold read per event (' + JSON.stringify([...new Set(many.results.map(x => x.replace(/:.*/, '')))]) + ')');
  });
  const held = r1Submit('one row, hidden', 'Synthetic skill 50, Synthetic skill two 50');
  ok(held.results.every(x => /^REJECTED : .*invisible character/.test(x)) && r1Submit('clean', '').results.every(x => /^ACCEPTED/.test(x)),
     'control: the held trainee\'s 100 events are all rejected with the reason; the clean trainee\'s are accepted');
} finally {
  readTableV20_1_ = r1Real.read; masterStatusWriteHoldV20_8_ = r1Real.hold; writeHoldLookupV20_8_ = r1Real.lookup;
}

F.done();
