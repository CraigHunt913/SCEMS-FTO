// v20.8 round 8 (check 6). 05 SKILLS PROGRESS drifts from the evidence and nothing
// says so. previewSkillMatrixRebuildV20_8 reports what a rebuild would change and
// whether holds and sign-offs survive; dailyChecks reports drift; nothing rebuilds
// on its own. Synthetic people only.
//
//   node test/tracker-ops-matrix.test.js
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
ScriptApp.getProjectTriggers = () => [{ getUniqueId: () => 'T-daily', getHandlerFunction: () => 'dailyChecks' }];
const DAY = 86400000;
const ago = d => new Date(Date.UTC(2026, 10, 20, 15) - d * DAY);

const CAT = [
  // id, skill, min successful, min independent, min dates, min FTOs
  ['SYN-01', 'Syn Skill One', 1, 0, 1, 1],
  ['SYN-02', 'Syn Skill Two', 2, 1, 2, 1],
  ['SYN-03', 'Syn Skill Three', 1, 0, 1, 1]
];
let evSeq = 0;
function ev(trainee, skill, stage, outcome, validation, d, fto) {
  evSeq++;
  return ({ 'EVENT ID': 'EV-' + evSeq, 'TIMESTAMP': ago(d), 'SHIFT DATE': ago(d), 'TRAINEE': trainee,
    'Level then': 'EMT', 'FTO': fto || 'Syn Fto One', 'SKILL ID': skill, 'DOMAIN': 'Assessment', 'SKILL': skill,
    'STAGE': stage, 'OUTCOME': outcome, 'SOURCE FORM': 'SCEMS Skills Quick Log', 'Accepted?': validation });
}
function so(trainee, skill, decision, d, expires) {
  return ({ 'DECISION ID': 'SO-' + trainee.length + skill, 'TIMESTAMP': ago(d), 'TRAINEE': trainee,
    'SKILL ID': skill, 'SKILL': skill, 'DECISION': decision, 'DECIDED BY': 'Syn Decider', 'DECISION DATE': ago(d),
    'EXPIRATION': expires || '', 'Reason given': 'SYNTHETIC' });
}

/** The book the rebuild is correct for, then the matrix the rebuild would write. */
function goodBook() {
  F.reset(); evSeq = 0;
  prodTab(TAB.MASTER, [
    { 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Current Phase': 'Phase 2', 'Program status': 'Active' },
    { 'Trainee': 'Syn Trainee Bravo', 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Current Phase': 'Phase 1', 'Program status': 'Active' },
    { 'Trainee': 'Syn Trainee Charlie', 'Level': 'EMT', 'Training officer': 'Syn Fto Two', 'Current Phase': 'Phase 2', 'Program status': 'Active' }
  ]);
  prodTab('15 SKILL CATALOG', CAT.map(c => ({ 'SKILL ID': c[0], 'DOMAIN': 'Assessment', 'SKILL': c[1], 'EMT REQUIRED': 'Y',
    'AEMT REQUIRED': 'Y', 'PARAMEDIC REQUIRED': 'Y', 'ACTIVE': 'Y', 'MIN SUCCESSFUL REPS': c[2], 'MIN INDEPENDENT REPS': c[3],
    'MIN DISTINCT DATES': c[4], 'MIN DISTINCT FTOS': c[5], 'APPROVAL STATUS': 'APPROVED' })));
  prodTab('19 SKILL EVIDENCE LOG', [
    ev('Syn Trainee Alpha', 'SYN-01', 'P', 'Successful', 'ACCEPTED', 30),
    ev('Syn Trainee Alpha', 'SYN-01', 'I', 'Successful', 'REJECTED : FTO not on roster', 29),
    ev('Syn Trainee Alpha', 'SYN-02', 'I', 'Successful', 'ACCEPTED', 40),
    ev('Syn Trainee Alpha', 'SYN-02', 'I', 'Successful', 'ACCEPTED', 35),
    ev('Syn Trainee Bravo', 'SYN-01', 'P', 'Successful', 'ACCEPTED', 10),
    ev('Syn Trainee Charlie', 'SYN-01', 'A', 'Successful', 'ACCEPTED', 50),
    ev('Syn Trainee Charlie', 'SYN-03', 'P', 'Successful', 'REJECTED : level mismatch', 20)
  ]);
  prodTab('21 SKILL SIGN-OFF LOG', [
    so('Syn Trainee Alpha', 'SYN-02', 'Approve sign-off', 30),               // sign-off
    so('Syn Trainee Charlie', 'SYN-01', 'Return for more evidence', 45)      // hold: MORE EVIDENCE REQUIRED
  ]);
  prodTab('20 SKILL VALIDATION QUEUE', []);
  const m = tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
  m.g[1] = []; m.g[1][22] = '';
  const out = computeSkillMatrixV20_8_().output;
  out.forEach(r => m.g.push(r.slice()));
  return m;
}
const find = (m, who, id) => m.g.findIndex((r, i) => i >= 4 && r && normalizeNameV20_1_(r[0]) === normalizeNameV20_1_(who) && r[9] === id);
function snapshot() {
  const o = {}; Object.keys(S.SHEETS).forEach(k => { o[k] = JSON.stringify(S.SHEETS[k].g); });
  return JSON.stringify(o) + JSON.stringify(S.PROPS) + JSON.stringify(S.SENT);
}

// ---------------------------------------------------------------- //
section('The fixture: a matrix that matches its evidence');
// ---------------------------------------------------------------- //
let m = goodBook();
let d = skillMatrixDiffV20_8_();
ok(d.rowsNow === 9 && d.rowsAfter === 9 && d.add === 0 && d.change === 0 && d.remove === 0 && d.leave === 9,
  'a matrix the rebuild wrote has nothing to add, change or remove (' + JSON.stringify([d.rowsNow, d.add, d.change, d.leave, d.remove]) + ')');
ok(m.g[find(m, 'Syn Trainee Alpha', 'SYN-02')][7] === 'SIGNED OFF', 'Alpha SYN-02 is signed off');
ok(m.g[find(m, 'Syn Trainee Charlie', 'SYN-01')][6] === 'MORE EVIDENCE REQUIRED', 'Charlie SYN-01 is held for more evidence');
ok(d.holdsNow === 1 && d.holdsKept === 1 && d.signoffsNow === 1 && d.signoffsKept === 1, 'one hold and one sign-off, both kept');
ok(!skillMatrixDriftCheckV20_8_() && !S.SYSLOG.some(l => l.kind === 'SKILL MATRIX OUT OF DATE') && S.SENT.length === 0,
  'the daily drift check is silent when the matrix is current');

// ---------------------------------------------------------------- //
section('Production\'s three kinds of drift are counted (check 6)');
// ---------------------------------------------------------------- //
m = goodBook();
// 1. a trainee added outside a user edit: no rows at all
m.g = m.g.filter((r, i) => i < 4 || normalizeNameV20_1_(r[0]) !== 'syn trainee bravo');
// 2. counts that include REJECTED evidence (matrix > accepted)
let ia = find(m, 'Syn Trainee Alpha', 'SYN-01'); m.g[ia][10] = 2; m.g[ia][11] = 1;
// 3. NOT STARTED with counts and a STAGE
let ic = find(m, 'Syn Trainee Charlie', 'SYN-03'); m.g[ic][2] = 'P'; m.g[ic][10] = 1; m.g[ic][6] = 'NOT STARTED';
const before = snapshot();
d = skillMatrixDiffV20_8_();
ok(d.add === 3 && d.traineesWithNoRows === 1 && d.rowsForTraineesWithNoRows === 3,
  'the rows for the trainee with none are counted as adds (3 rows, 1 trainee)');
ok(d.change === 2 && d.fields['SUCCESSFUL REPS'] === 2 && d.fields['INDEPENDENT REPS'] === 1 && d.fields['STAGE'] === 1,
  'the inflated counts and the NOT STARTED row with counts are changes, by field');
ok(d.leave === 4 && d.remove === 0 && d.rowsNow === 6 && d.rowsAfter === 9, 'the rest are left (4), none removed');
ok(d.holdsKept === 1 && d.signoffsKept === 1 && !d.notKept.length, 'the hold and the sign-off would be kept');
ok(snapshot() === before, 'computing the difference wrote nothing');

const p = previewSkillMatrixRebuildV20_8();
ok(/READ ONLY, NOTHING IS CHANGED/.test(p) && /NOTHING WAS CHANGED\.$/.test(p), 'the preview says it changed nothing');
ok(/6 on 05 SKILLS PROGRESS now, 9 after a rebuild/.test(p) && /add 3 \(3 of them for 1 trainee\(s\) with no rows at all\) \/ change 2 \/ leave 4 \/ remove 0/.test(p),
  'and reports add / change / leave / remove');
ok(/HOLDS AND SIGN-OFFS : ALL KEPT\. 1 of 1 hold\(s\) and 1 of 1 sign-off\(s\)/.test(p), 'and confirms the holds and sign-offs are kept');
ok(/GOVERNED STEP/.test(p) && /owner's approval/.test(p) && /no job runs it automatically/.test(p),
  'and says a production rebuild is a governed step needing the owner\'s approval');
ok(!/Syn Trainee|Syn Fto|Syn Decider/.test(p), 'counts and skill ids only: no person is named');
ok(snapshot() === before, 'the preview wrote nothing (every tab, script property and mail unchanged)');

// A sign-off whose SIGNED DATE is blank on the matrix is kept; the rebuild fills the date in from the log.
const isg = find(m, 'Syn Trainee Alpha', 'SYN-02'); const sgDate = m.g[isg][17]; m.g[isg][17] = '';
d = skillMatrixDiffV20_8_();
ok(d.signoffsKept === 1 && d.detailsFilled === 1 && !d.notKept.length && d.fields['SIGNED DATE'] === 1,
  'a sign-off with a blank SIGNED DATE is kept, and counted as filled in from the sign-off log');
// round 8b (F3): the sign-off log is 21 SKILL SIGN-OFF LOG; this assertion read '17' (17 is TRAINEE ARCHIVE).
ok(/filled in from 21 SKILL SIGN-OFF LOG: 1 row\(s\)/.test(previewSkillMatrixRebuildV20_8()), 'and the preview says so');
m.g[isg][17] = sgDate;

// A sign-off on the matrix that 21 SKILL SIGN-OFF LOG does not hold would be lost: say so.
const ib = find(m, 'Syn Trainee Alpha', 'SYN-01'); const keep = m.g[ib].slice();
m.g[ib][6] = 'SIGNED OFF'; m.g[ib][7] = 'SIGNED OFF'; m.g[ib][16] = 'Syn Decider';
const p2 = previewSkillMatrixRebuildV20_8();
ok(/NOT ALL KEPT\. 1 of 1 hold\(s\) and 1 of 2 sign-off\(s\)/.test(p2) && new RegExp('row ' + (ib + 1) + ' SYN-01 \\(SIGNED OFF -> READY FOR VALIDATION\\)').test(p2),
  'a sign-off with no row on the sign-off log is reported by tab row and SKILL ID, not silently kept or dropped');
m.g[ib] = keep;

// ---------------------------------------------------------------- //
section('Editor only');
// ---------------------------------------------------------------- //
S.ACTIVE = ''; S.UI = false;
const snap2 = snapshot();
const denied = previewSkillMatrixRebuildV20_8();
ok(/^REFUSED : previewSkillMatrixRebuildV20_8/.test(denied) && !/add 3/.test(denied), 'a caller who is not the editor is refused and shown nothing');
ok(snapshot() === snap2, 'and nothing is written');
S.ACTIVE = 'chief@example.org'; S.UI = true;

// ---------------------------------------------------------------- //
section('dailyChecks reports drift (log only) and never rebuilds');
// ---------------------------------------------------------------- //
const ctl = tab(TAB.CONTROL, ['x'], []); ctl.g[4] = ['Overdue days', 5];
prodTab(TAB.ENGINE, []); prodTab(TAB.EVAL, []); prodTab(TAB.DECISIONS, []); prodTab(TAB.URGENT, []);
tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []); tab(TAB.AUDIT, ['TRAINEE'], []);
S.UI = false; S.ACTIVE = '';
const matrixBefore = JSON.stringify(m.g);
Object.keys(S.SHEETS).forEach(k => { S.SHEETS[k] = lenient(S.SHEETS[k]); });
dailyChecks({ triggerUid: 'T-daily' });
// round 8b (F4): log-only. These assertions required one daily mail to the Division Chief of
// Training; that mail was new behaviour beyond the listed item and is gone.
const dm = S.SENT.filter(x => /Skills Matrix Out of Date/.test(x.subject));
ok(dm.length === 0, 'no "Skills Matrix Out of Date" mail (log-only)');
const dl = S.SYSLOG.filter(l => l.lvl === 'WARN' && l.kind === 'SKILL MATRIX OUT OF DATE');
ok(dl.length === 1 && /add 3 .* change 2 /.test(dl[0].detail) && !/Syn Trainee/.test(dl[0].detail),
  'one WARN on 18 SYSTEM LOG with the counts (5 rows: add 3, change 2), naming nobody');
const hi = skillMatrixHealthItemsV20_8_();
ok(hi.length === 1 && /governed step/.test(hi[0].headline) && hi[0].run === 'previewSkillMatrixRebuildV20_8' && !/Syn Trainee/.test(hi[0].headline),
  'the health-check line points at the preview, says the rebuild is governed, and names nobody');
ok(JSON.stringify(m.g) === matrixBefore, 'the matrix itself is untouched: no automatic rebuild');

// ---------------------------------------------------------------- //
section('The rebuild, when an owner runs it, does what the preview said');
// ---------------------------------------------------------------- //
S.UI = true; S.ACTIVE = 'chief@example.org';
rebuildSkillMatrixV19_();
d = skillMatrixDiffV20_8_();
ok(d.rowsNow === 9 && d.add === 0 && d.change === 0 && d.remove === 0, 'afterwards the preview finds nothing to do');
ok(d.holdsKept === 1 && d.signoffsKept === 1, 'with the hold and the sign-off still in place');
ok(S.SHEETS[TAB.SKILLS].g[find(S.SHEETS[TAB.SKILLS], 'Syn Trainee Alpha', 'SYN-01')][10] === 1, 'REJECTED evidence is not counted');

// ---------------------------------------------------------------- //
section('A skipped roster sync is logged, not silent');
// ---------------------------------------------------------------- //
S.SYSLOG = [];
S.PROPS.ROSTER_SYNC_AT = String(Date.now());
syncNewTraineeV19_('Syn Trainee Delta');
ok(S.SYSLOG.some(l => l.lvl === 'WARN' && l.kind === 'ROSTER SYNC SKIPPED' && /20 seconds/.test(l.detail)),
  'a sync inside the 20-second throttle logs ROSTER SYNC SKIPPED');
S.PROPS.ROSTER_SYNC_AT = '0'; S.LOCK_FREE = false; S.SYSLOG = [];
syncNewTraineeV19_('Syn Trainee Delta');
ok(S.SYSLOG.some(l => l.kind === 'ROSTER SYNC SKIPPED' && /lock/.test(l.detail)), 'and so does one that cannot take the lock');
S.LOCK_FREE = true;

done();
