// SCEMS v20.8 — two-key release and Medical Director items (B-08, B-10).
//
// The documented rules, as the code already states them:
//   * A Phase-4 release at a DUAL_SIGNOFF_LEVELS_V19 level (Paramedic only,
//     owner decision D-2) needs BOTH the Division Chief of Training and the
//     Medical Director (two people). The full rule B' is held to the shared
//     vectors in test/tracker-release-keys.test.js.
//   * A clinical-readiness disagreement goes to the Medical Director: "Your
//     decision governs per the FTO Guide" (evalAlerts).
// Neither rule is new here; these tests hold the code to them. Synthetic people.
//   node test/tracker-decisions.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

const MASTER = TAB.MASTER, QUEUE = TAB.QUEUE, DEC = TAB.DECISIONS;
function world(masterName, opts) {
  F.reset(); opts = opts || {};
  const rows = [];
  for (let i = 5; i < (opts.row || 5); i++) rows.push({ 'Trainee': 'Filler ' + i, 'Level': 'EMT', 'Current Phase': 'Phase 1', 'Program status': 'Active' });
  rows.push({ 'Trainee': masterName, 'Level': opts.level || 'Paramedic', 'Training officer': 'Syn Fto', 'Current Phase': opts.phase || 'Phase 4',
    'Program status': 'Active', 'Phase started': daysAgo(30) });
  prodTab(MASTER, rows);
  tab(QUEUE, F.PROD_HEADERS[QUEUE], [[daysAgo(2), 'Syn Paramedic', opts.item || 'Advancement review', 'Division Chief of Training',
    '=IF(A5="","",A5+3)', '', '', '', '']]).maxRows = 300;
  prodTab(DEC, []);
  // Rule K2 (round 8): the Medical Director key counts only from the Medical Director on record.
  // 'Any Form User' and 'Chief Synthetic' are on record too, so the same-filer checks below still reach R4.
  prodTab(TAB.REGISTRY, ['Doctor Synthetic', 'Any Form User', 'Chief Synthetic'].map((n, i) =>
    ({ 'PERSON ID': 'SYN-R' + (i + 1), 'TYPE': 'LEADER', 'DISPLAY NAME': n, 'ROLE': 'Medical Director', 'ACTIVE': 'Y' })));
}
function file(filedBy, role, decision, item) {
  const v = [new Date(), filedBy, role, 'Syn Paramedic', item || 'Advancement review', decision, 'synthetic rationale', new Date()];
  S.SHEETS[DEC].g.push(v.concat(['']));
  decisionAlerts_(v.slice());
}
const q = () => S.SHEETS[QUEUE].g[4];
// TEST delivery mode (the default) reroutes mail to the test inbox and names the
// intended recipients in the body; read them from there.
const intended = m => (String(m.to) + ' ' + (String(m.body).match(/^Would have gone to: (.*)$/m) || ['', ''])[1]).toLowerCase();
const MD = String(CONFIG.MD_EMAIL).toLowerCase();

// ---------------------------------------------------------------- //
section('B-08  the two keys must be two different people');
// ---------------------------------------------------------------- //
world('Syn Paramedic');
file('Any Form User', 'Division Chief of Training', 'Released');
file('Any Form User', 'Medical Director', 'Released');
ok(q()[6] !== 'Training + Medical Director' && !q()[5], 'one filer choosing both roles on the form does not close the release');
ok(/AWAITING MEDICAL DIRECTOR/.test(String(q()[6])), 'the item stays AWAITING MEDICAL DIRECTOR');
ok(S.SYSLOG.some(l => /SAME FILER/.test(l.kind)), 'and the same-filer attempt is logged');

world('Syn Paramedic');
file('Chief Synthetic', 'Division Chief of Training', 'Released');
file('Doctor Synthetic', 'Medical Director', 'Released');
ok(q()[6] === 'Training + Medical Director' && q()[5] === 'Released', 'two different filers, one per role, still close the release');

world('Syn Paramedic');
file('Chief  Synthetic', 'Division Chief of Training', 'Released');
file(' chief synthetic', 'Medical Director', 'Released');
ok(!q()[5], 'the same filer is recognised through spacing and case differences');

// ---------------------------------------------------------------- //
section('Rule B  only an affirmative Advancement-review decision is a release key');
// ---------------------------------------------------------------- //
// CONTRACT Phase 2b rule B: a 16 DECISIONS RAW filing is a key only when ITEM
// TYPE is 'Advancement review' and DECISION, normalised, is exactly
// 'approved' or 'released'. Anything else is a non-qualifying filing.
world('Syn Paramedic');
file('Chief Synthetic', 'Division Chief of Training', 'Released');
file('Doctor Synthetic', 'Medical Director', 'Reviewed : No Action');
ok(!q()[5] && q()[6] !== 'Training + Medical Director',
   'a Medical Director "Reviewed : No Action" filing does NOT complete a Paramedic Phase-4 release');
ok(/AWAITING MEDICAL DIRECTOR/.test(String(q()[6])), 'the item stays AWAITING MEDICAL DIRECTOR (fail closed)');
ok(S.SYSLOG.some(l => /NOT A RELEASE KEY/.test(l.kind) && /Reviewed : No Action/.test(l.detail)),
   'and the non-qualifying filing is logged with its decision');
ok(!S.SENT.some(m => /Release Authorised/.test(m.subject)), 'no release-authorised mail goes out');
ok(S.SENT.some(m => /not a release key/i.test(m.body) && /Reviewed : No Action/.test(m.body)),
   'the people asked to act are told why that filing did not count');
file('Doctor Synthetic', 'Medical Director', '  approved ');
ok(/^approved$/i.test(String(q()[5])),
   'a later affirmative Medical Director filing (spacing and case normalised) completes it');
ok(q()[6] === 'Training + Medical Director', 'with both keys recorded');

world('Syn Paramedic');
file('Chief Synthetic', 'Division Chief of Training', 'Reviewed : No Action');
file('Doctor Synthetic', 'Medical Director', 'Released');
ok(!q()[5] && /AWAITING DIVISION CHIEF OF TRAINING/.test(String(q()[6])),
   'a training "Reviewed : No Action" is not the training key either; the item waits for the Division Chief of Training');
ok(releaseKeyDecisionV20_8_('Advancement review', 'Released') && releaseKeyDecisionV20_8_(' advancement  REVIEW', ' APPROVED ') &&
   !releaseKeyDecisionV20_8_('Advancement review', 'Reviewed : No Action') && !releaseKeyDecisionV20_8_('Advancement review', '') &&
   !releaseKeyDecisionV20_8_('Advancement review', 'Approved with conditions') && !releaseKeyDecisionV20_8_('NRT outcome', 'Released'),
   'the accepted set is exactly approved / released on an Advancement review; nothing else is added');

// ---------------------------------------------------------------- //
section('B-08  the check fails closed when the trainee lookup misses');
// ---------------------------------------------------------------- //
world('Syn  Paramedic');                       // interior double space on the master
ok(needsDualSignoffV19_('Syn Paramedic', 'Advancement review') === true, 'a master name with irregular spacing still requires two keys');
file('Chief Synthetic', 'Division Chief of Training', 'Released');
ok(!q()[5], 'so one signature does not close it');

world('Syn Paramedic', { row: 45 });           // below the old 40-row window
ok(needsDualSignoffV19_('Syn Paramedic', 'Advancement review') === true, 'a trainee below master row 44 still requires two keys');
file('Chief Synthetic', 'Division Chief of Training', 'Released');
ok(!q()[5], 'so one signature does not close it');

world('Someone Else');                          // trainee not on the master at all
ok(needsDualSignoffV19_('Syn Paramedic', 'Advancement review') === true,
   'an Advancement review for a trainee the tracker cannot resolve requires two keys (fail closed)');

world('Syn Paramedic', { level: 'EMT' });
ok(needsDualSignoffV19_('Syn Paramedic', 'Advancement review') === false, 'an EMT release keeps its single signature');
world('Syn Paramedic', { level: 'Advanced EMT' });
// Changed for owner decision D-2 (2026-12-02, "Just paramedics"): this asserted
// that Advanced EMT needs two keys while that was an open policy question.
ok(needsDualSignoffV19_('Syn Paramedic', 'Advancement review') === false,
   'Advanced EMT is released on the Training Division key alone (owner decision D-2)');
file('Chief Synthetic', 'Division Chief of Training', 'Released');
ok(q()[5] === 'Released' && q()[6] === 'Division Chief of Training',
   'so the Division Chief of Training\'s filing alone closes an Advanced EMT Phase-4 release');
world('Syn Paramedic', { phase: 'Phase 2' });
ok(needsDualSignoffV19_('Syn Paramedic', 'Advancement review') === false, 'a Phase-2 advancement keeps its single signature');

// ---------------------------------------------------------------- //
section('B-10  a Medical Director review is closed only by the Medical Director');
// ---------------------------------------------------------------- //
world('Syn Paramedic', { phase: 'Phase 2', item: 'Clinical disagreement : Medical Director review' });
file('Any Form User', 'FTO', 'Reviewed : No Action', 'Clinical disagreement');
ok(!q()[5] && !q()[6], 'a filing whose role is not Medical Director does not close it');
ok(S.SENT.some(m => intended(m).indexOf(MD) >= 0 && /Medical Director Decision Still Needed/i.test(m.subject)),
   'and the Medical Director is told a decision is still needed');
ok(S.SYSLOG.some(l => /NOT CLOSED/.test(l.kind)), 'and the refusal is logged');
file('Division Chief', 'Division Chief of Training', 'Reviewed : No Action', 'Clinical disagreement');
ok(!q()[5], 'nor does the Division Chief of Training');
file('Doctor Synthetic', 'Medical Director', 'Reviewed : No Action', 'Clinical disagreement');
ok(q()[5] === 'Reviewed : No Action' && q()[6] === 'Medical Director', 'the Medical Director\'s filing closes it');

// ---------------------------------------------------------------- //
section('B-10  ownership and the 72-hour breach notice');
// ---------------------------------------------------------------- //
F.reset();
tab(QUEUE, F.PROD_HEADERS[QUEUE], []).maxRows = 300;
queueAdd_('Syn Paramedic', 'Clinical disagreement : Medical Director review', DUAL_ROLE_MEDICAL_V19);
ok(S.SHEETS[QUEUE].g[4][3] === 'Medical Director', 'queueAdd records the Medical Director as owner when told to');
queueAdd_('Syn Paramedic', 'Advancement review');
ok(S.SHEETS[QUEUE].g[5][3] === 'Division Chief of Training', 'other items keep the Division Chief of Training as owner');
// Behavioural (was a match on evalAlerts' source text): an evaluation that
// reports a clinical-readiness disagreement raises the item for the MD.
F.reset();
tab(QUEUE, F.PROD_HEADERS[QUEUE], []).maxRows = 300;
const evalRow = new Array(40).fill('');
evalRow[EV.TRAINEE] = 'Syn Paramedic'; evalRow[EV.FTO] = 'Syn Fto'; evalRow[EV.SHIFTDATE] = '8/6/2026'; evalRow[EV.CLIN] = 'Yes';
evalAlerts_(evalRow);
const raised = S.SHEETS[QUEUE].g.slice(4).filter(r => r && r[1]);
ok(raised.length === 1 && raised[0][1] === 'Syn Paramedic' && /^Clinical disagreement : Medical Director review$/.test(raised[0][2]) &&
   raised[0][3] === 'Medical Director',
   'an evaluation reporting a clinical disagreement raises one "Medical Director review" item owned by the Medical Director');
ok(S.SENT.some(m => intended(m).indexOf(MD) >= 0 && /Clinical Readiness Disagreement/.test(m.subject)),
   'and tells the Medical Director');

F.reset();
tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 14];
prodTab(MASTER, []); prodTab(TAB.EVAL, []); prodTab(TAB.URGENT, []); tab('13 AUDIT - EXCEPTION LOG', ['x'], []); prodTab(DEC, []);
tab(QUEUE, F.PROD_HEADERS[QUEUE], [[daysAgo(6), 'Syn Paramedic', 'Clinical disagreement : Medical Director review', 'Medical Director', daysAgo(3), '']]);
engineRows_ = () => []; refreshAnalyticsV20_1_ = () => {}; homeCountersV20_1_ = () => {};
dailyChecks();
const breach = S.SENT.filter(m => /72-Hour/.test(m.subject));
ok(breach.length > 0 && breach.some(m => intended(m).indexOf(MD) >= 0),
   'the breach notice for an overdue Medical Director review reaches the Medical Director');
F.reset();
tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 14];
prodTab(MASTER, []); prodTab(TAB.EVAL, []); prodTab(TAB.URGENT, []); tab('13 AUDIT - EXCEPTION LOG', ['x'], []); prodTab(DEC, []);
tab(QUEUE, F.PROD_HEADERS[QUEUE], [[daysAgo(6), 'Syn Trainee', 'Advancement review', 'Division Chief of Training', daysAgo(3), '']]);
dailyChecks();
ok(S.SENT.filter(m => /72-Hour/.test(m.subject)).length > 0 && S.SENT.filter(m => /72-Hour/.test(m.subject)).every(m => intended(m).indexOf(MD) < 0),
   'an ordinary advancement breach is unchanged (TCO and supervisors only)');

F.done();
