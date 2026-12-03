// Round 8b review R5 (lead): name-keyed lookups must treat a trainee name that
// normalises to an Object.prototype member ('__proto__', 'constructor',
// 'toString', 'hasOwnProperty') as an ordinary name. Before this fix the
// backfill cleanup plan closed a queue item for '__proto__' or 'constructor'
// (a name on no master row) as 'trainee released', and writeHoldLookupV20_8_
// threw for '__proto__'. Phase 3b TR10 adds the 60_reporting digests (see the
// TR10 sections). Synthetic names only.
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function () {};
// The real functions a later section stubs (T-N5 dailyChecks), restored by the TR10 worlds.
const REAL10 = { engineRows_: engineRows_, refreshAnalyticsV20_1_: refreshAnalyticsV20_1_, homeCountersV20_1_: homeCountersV20_1_ };

function asDivision() { S.ACTIVE = String(CONFIG.TCO_EMAIL); S.EFFECTIVE = String(CONFIG.TCO_EMAIL); }
const DIV = 'Division Chief of Training';
const ODD = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', '__defineGetter__'];

section('R5  backfill cleanup: a prototype-named trainee is a name not found on the master');
ODD.forEach(function (nm) {
  F.reset(); asDivision();
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Gone', 'Level': 'EMT', 'Current Phase': 'Phase 4',
    'Program status': 'Closed / Released', 'Phase started': daysAgo(100) }]);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], [
    [daysAgo(6), nm, 'Advancement review', DIV, '', '', '', '', ''],
    [daysAgo(6), 'Syn Gone', 'Advancement review', DIV, '', '', '', '', '']]);
  let plan = null, err = '';
  try { plan = backfillCleanupPlanV20_1_(); } catch (e) { err = String(e && e.message || e); }
  ok(plan && !err, 'R5: the plan runs for a queue item named ' + JSON.stringify(nm) + (err ? '   threw: ' + err : ''));
  const rows = plan ? plan.queueCloses.map(function (x) { return x.row; }) : [];
  ok(rows.indexOf(5) < 0, 'R5: the item for ' + JSON.stringify(nm) + ' (on no master row) is not closed   got rows ' + rows.join(','));
  ok(rows.indexOf(6) >= 0, 'R5 control: the item for a properly closed trainee still closes');
});

section('R5  closedTraineeNormsV20_8_ and writeHoldLookupV20_8_ hold no prototype keys');
F.reset(); asDivision();
prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Gone', 'Level': 'EMT', 'Current Phase': 'Phase 4',
  'Program status': 'Closed / Released', 'Phase started': daysAgo(100) }]);
const closed = closedTraineeNormsV20_8_();
ODD.forEach(function (nm) {
  ok(!closed[normalizeNameV20_1_(nm)], 'R5: closedTraineeNormsV20_8_ does not report ' + JSON.stringify(nm) + ' as closed');
});
ok(!!closed[normalizeNameV20_1_('Syn Gone')], 'R5 control: a closed trainee is reported closed');
const look = writeHoldLookupV20_8_();
ODD.forEach(function (nm) {
  let v, err = '';
  try { v = look(nm); v = look(nm); } catch (e) { err = String(e && e.message || e); }
  ok(!err && v === null, 'R5: writeHoldLookupV20_8_(' + JSON.stringify(nm) + ') answers null twice without throwing' + (err ? '   threw: ' + err : ''));
});

// ================================================================= //
// Phase 3b T-N5 (verifier v6, and the portal engineer's parity note): the same for
// the skill matrix (computeSkillMatrixV20_8_: normByPid, eventsByKey,
// decisionsByKey; masterTraineeMapV19_; skillMatrixDiffV20_8_; catalogMapsV19_),
// uniqueCountV19_, loadRegistryV20_1_'s lookup maps, and the name-keyed maps of
// dailyChecks and decisionAlerts_.
// ================================================================= //
section('T-N5  uniqueCountV19_ counts a prototype name like any other value');
ok(uniqueCountV19_(ODD.concat(['Syn Fto One'])) === ODD.length + 1,
   'T-N5: uniqueCountV19_ of the ' + ODD.length + ' prototype names and one other is ' + (ODD.length + 1) + '   got ' + uniqueCountV19_(ODD.concat(['Syn Fto One'])));
ok(uniqueCountV19_(ODD.concat(ODD, ['', '  '])) === ODD.length, 'T-N5: repeats count once and blanks not at all');
ok(uniqueCountV19_(['__proto__']) === 1 && uniqueCountV19_(['constructor']) === 1, 'T-N5: "__proto__" alone and "constructor" alone are one value each');

section('T-N5  loadRegistryV20_1_ keeps a prototype-named row as an ordinary row');
ODD.forEach(function (nm) {
  F.reset();
  prodTab(TAB.REGISTRY, [
    { 'PERSON ID': nm, 'TYPE': 'TRAINEE', 'DISPLAY NAME': nm, 'NORMALIZED NAME': normalizeNameV20_1_(nm), 'EMPLOYEE ID': nm, ACTIVE: 'Y' },
    { 'PERSON ID': 'SYN-P-1', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Trainee One', 'NORMALIZED NAME': 'syn trainee one', ACTIVE: 'Y' }]);
  let reg = null, err = '';
  try { reg = loadRegistryV20_1_(); } catch (e) { err = String(e && e.message || e); }
  const key = normalizeNameV20_1_(nm);
  ok(reg && !err && reg.byId[nm] && reg.byId[nm].personId === nm && Array.isArray(reg.byNorm[key]) && reg.byNorm[key].length === 1 &&
     Array.isArray(reg.byEmployeeId[nm]) && reg.byEmployeeId[nm].length === 1,
     'T-N5: a registry row whose PERSON ID, name and EMPLOYEE ID are ' + JSON.stringify(nm) + ' is read and found by each' + (err ? '   threw: ' + err : ''));
  ok(reg && reg.byId['SYN-P-1'] && Object.keys(reg.byId).length === 2, 'T-N5 control: the other row too, and nothing else');
});
F.reset();
prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-P-1', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Trainee One', 'NORMALIZED NAME': 'syn trainee one', ACTIVE: 'Y' }]);
const reg0 = loadRegistryV20_1_();
ok(ODD.every(nm => reg0.byId[nm] === undefined && reg0.byNorm[nm] === undefined && reg0.byEmail[nm] === undefined),
   'T-N5: looking a prototype name up on a registry without it finds nothing');

section('T-N5  the skill matrix: a prototype-named trainee or PERSON ID is an ordinary key');
const MCAT = [{ 'SKILL ID': 'SYN-01', 'DOMAIN': 'Assessment', 'SKILL': 'Syn Skill One', 'EMT REQUIRED': 'Y', 'AEMT REQUIRED': 'Y',
  'PARAMEDIC REQUIRED': 'Y', 'ACTIVE': 'Y', 'MIN SUCCESSFUL REPS': 1, 'MIN INDEPENDENT REPS': 0, 'MIN DISTINCT DATES': 1,
  'MIN DISTINCT FTOS': 1, 'APPROVAL STATUS': 'APPROVED' }];
let evN = 0;
const mev = (trainee, pid) => ({ 'EVENT ID': 'EV-' + (++evN), 'TIMESTAMP': daysAgo(3), 'SHIFT DATE': daysAgo(3), 'TRAINEE': trainee,
  'Level then': 'EMT', 'FTO': 'Syn Fto One', 'SKILL ID': 'SYN-01', 'DOMAIN': 'Assessment', 'SKILL': 'Syn Skill One', 'STAGE': 'P',
  'OUTCOME': 'Successful', 'SOURCE FORM': 'SCEMS Skills Quick Log', 'Accepted?': 'ACCEPTED', 'PERSON ID': pid || '' });
function matrixWorld(masterNames, evidence, registry) {
  F.reset(); evN = 0;
  prodTab(TAB.MASTER, masterNames.map(n => ({ 'Trainee': n, 'Level': 'EMT', 'Training officer': 'Syn Fto One',
    'Current Phase': 'Phase 2', 'Program status': 'Active' })));
  prodTab('15 SKILL CATALOG', MCAT);
  prodTab('19 SKILL EVIDENCE LOG', evidence);
  prodTab('21 SKILL SIGN-OFF LOG', []);
  prodTab('20 SKILL VALIDATION QUEUE', []);
  tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
  if (registry) prodTab(TAB.REGISTRY, registry);
}
const rowOf = (out, who) => out.filter(r => String(r[0]) === who && r[9] === 'SYN-01');
// a trainee whose name is a prototype name
['__proto__', 'constructor', 'toString'].forEach(function (nm) {
  matrixWorld([nm, 'Syn Trainee One'], [mev(nm), mev('Syn Trainee One')]);
  let out = [], err = '';
  try { out = computeSkillMatrixV20_8_().output; } catch (e) { err = String(e && e.message || e); }
  const r = rowOf(out, nm);
  ok(!err && r.length === 1 && r[0][10] === 1, 'T-N5: trainee ' + JSON.stringify(nm) + ' gets its matrix row with its 1 successful rep' +
     (err ? '   threw: ' + err : '   got ' + r.length + ' row(s)'));
  ok(rowOf(out, 'Syn Trainee One').length === 1 && rowOf(out, 'Syn Trainee One')[0][10] === 1, 'T-N5 control: the other trainee too');
});
// an evidence PERSON ID that is a prototype name and is on no registry row: the row joins by its TRAINEE name
['constructor', 'toString', '__proto__', 'hasOwnProperty'].forEach(function (pid) {
  matrixWorld(['Syn Trainee One'], [mev('Syn Trainee One', pid)],
    [{ 'PERSON ID': 'SYN-P-1', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Trainee One', 'NORMALIZED NAME': 'syn trainee one', ACTIVE: 'Y' }]);
  const r = rowOf(computeSkillMatrixV20_8_().output, 'Syn Trainee One');
  ok(r.length === 1 && r[0][10] === 1, 'T-N5: evidence with PERSON ID ' + JSON.stringify(pid) + ' (on no registry row) counts for its TRAINEE');
});
// a registry PERSON ID '__proto__': evidence carrying it joins to that registry person's name
matrixWorld(['Syn Trainee Renamed'], [mev('Syn Old Name', '__proto__')],
  [{ 'PERSON ID': '__proto__', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Trainee Renamed', 'NORMALIZED NAME': 'syn trainee renamed', ACTIVE: 'Y' }]);
let rr = rowOf(computeSkillMatrixV20_8_().output, 'Syn Trainee Renamed');
ok(rr.length === 1 && rr[0][10] === 1, 'T-N5: a registry PERSON ID "__proto__" carries the evidence to the person\'s current name');
// the drift preview counts a prototype-named trainee with no matrix rows
['__proto__', 'constructor'].forEach(function (nm) {
  matrixWorld([nm], [mev(nm)]);
  const d = skillMatrixDiffV20_8_();
  ok(d.traineesWithNoRows === 1 && d.add === 1, 'T-N5: skillMatrixDiffV20_8_ counts trainee ' + JSON.stringify(nm) + ' as one with no rows yet   got ' + d.traineesWithNoRows);
});
// the catalog maps
matrixWorld(['Syn Trainee One'], []);
const cm = catalogMapsV19_(true);
ok(ODD.every(nm => cm.byId[nm] === undefined && cm.byName[normalizeSkillNameV19_(nm)] === undefined) && cm.byId['SYN-01'],
   'T-N5: catalogMapsV19_ finds no skill for a prototype-named SKILL ID or name, and finds SYN-01');

section('T-N5  dailyChecks and decisionAlerts_ with a prototype-named trainee or item type');
['constructor', '__proto__'].forEach(function (nm) {
  F.reset(); S.UI = false;
  tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 14];
  prodTab(TAB.MASTER, [{ 'Trainee': nm, 'Level': 'EMT', 'Training officer': 'Syn Fto One', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  const low = { 'Assessment': 2, 'Treatment': 2, 'Communication': 2, 'Documentation': 2, 'Scene Leadership': 2, 'Professionalism': 2 };
  prodTab(TAB.EVAL, [Object.assign({ 'Timestamp': daysAgo(3), 'FTO name': 'Syn Fto One', 'Trainee': nm }, low),
                     Object.assign({ 'Timestamp': daysAgo(2), 'FTO name': 'Syn Fto One', 'Trainee': nm }, low)]);
  prodTab(TAB.URGENT, []); tab('13 AUDIT - EXCEPTION LOG', ['x'], []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []);
  engineRows_ = () => []; refreshAnalyticsV20_1_ = () => {}; homeCountersV20_1_ = () => {};
  let err = '';
  try { dailyChecks(); } catch (e) { err = String(e && e.message || e); }
  const flagged = S.SENT.filter(m => /Below Standard|below standard/.test(m.subject + m.body));
  ok(!err && flagged.length >= 1 && flagged.some(m => m.body.indexOf(nm + ' : Assessment below standard on the last two evaluations') >= 0),
     'T-N5: dailyChecks runs for trainee ' + JSON.stringify(nm) + ' and flags the two low evaluations' + (err ? '   threw: ' + err : ''));
});
['constructor', 'toString'].forEach(function (itemType) {
  F.reset(); S.UI = false;
  prodTab(TAB.DECISIONS, []);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee One', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []);
  const v = [new Date(), 'Syn Chief', DIV, 'Syn Trainee One', itemType, 'Noted', 'SYNTHETIC', ''];
  S.SHEETS[TAB.DECISIONS].g.push(v.concat(['']));
  decisionAlerts_(v);
  const m = S.SENT.filter(x => /Decision Recorded : Syn Trainee One/.test(x.subject));
  ok(m.length === 1 && /This item type does not map to the Decision Queue/.test(m[0].body),
     'T-N5: decisionAlerts_ maps ITEM TYPE ' + JSON.stringify(itemType) + ' to no queue item (it read as a queue key)');
});

// ================================================================= //
// Phase 3b TR10 (review): the same for the name-keyed maps of the 60_reporting
// digests: traineeStatusCards, supervisorDigest (and traineeShiftsV20_8_, the
// shift rule it reads), ftoScoreboardV20_1, signaturesOnFileV19_'s role lookup,
// computeAnalyticsV20_1_'s level counts and redoAuditTabV20_1's name check.
// A map keyed by a normalised (lower-case) name meets '__proto__' and
// 'constructor'; one keyed by the raw name meets every name in ODD.
// ================================================================= //
const VIEW10_H = ['Trainee', 'Level', 'Entry Profile', 'Phase', 'Shifts', 'Trend', 'Latest Strength', 'Latest Improvement Focus',
  'Next Shift Focus', 'Skills Still Unsigned', 'Next Decision Due', 'Card Note'];
const mail10 = nm => 'syn.p' + ODD.indexOf(nm) + '@example.invalid';
const intended10 = m => (String(m.body).match(/^Would have gone to: (.*)$/m) || ['', ''])[1].toLowerCase();
/** Active trainees `people` ([name, fto, status?]); 22 FTO ROSTER `roster` ([fto, shift]); supervisors ([shift, name, email]). */
function digestWorld10(people, roster, sups) {
  engineRows_ = REAL10.engineRows_; refreshAnalyticsV20_1_ = REAL10.refreshAnalyticsV20_1_; homeCountersV20_1_ = REAL10.homeCountersV20_1_;
  F.reset(); S.UI = false; S.ACTIVE = 'owner@example.invalid'; S.EFFECTIVE = 'owner@example.invalid';   // the owner runs it by hand
  tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 14];
  (sups || []).forEach((r, i) => { const row = S.SHEETS[TAB.CONTROL].g[4 + i] = S.SHEETS[TAB.CONTROL].g[4 + i] || []; row[12] = r[0]; row[13] = r[1]; row[14] = r[2]; });
  prodTab(TAB.MASTER, people.map(p => ({ 'Trainee': p[0], 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': p[2] || 'Active',
    'Training officer': p[1], 'Email address': ODD.indexOf(p[0]) >= 0 ? mail10(p[0]) : 'syn.control@example.invalid', 'Phase started': daysAgo(20) })));
  prodTab(TAB.ENGINE, people.map(p => ({ 'Trainee': p[0], 'Level': 'EMT', 'Assigned FTO': p[1], 'Phase': 'Phase 2', 'Shifts Logged': 3,
    'Days Since Eval': 1, 'Human-Set Status': p[2] || '' })));
  tab('09 TRAINEE VIEW', VIEW10_H, people.map(p => [p[0], 'EMT', 'B', 'Phase 2', 3, 'Steady', 'strength of ' + p[0], 'focus of ' + p[0],
    'next for ' + p[0], 0, '', 'On schedule.']));
  prodTab(TAB.FTO_ROSTER, (roster || []).map(r => ({ 'FTO NAME': r[0], 'SHIFT': r[1], 'ACTIVE': 'Y' })));
  // first evaluation: 30 days ago for a prototype name (week 4), 9 for anyone else (week 1)
  prodTab(TAB.EVAL, people.map(p => { const d = ODD.indexOf(p[0]) >= 0 ? 30 : 9;
    return { 'Timestamp': daysAgo(d), 'FTO': p[1], 'Trainee': p[0], 'Shift Date': daysAgo(d) }; }));
  prodTab(TAB.URGENT, []); prodTab(TAB.SKILL_VALIDATION, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []); tab('HOME', null, [], 1); prodTab(TAB.LOG, []);
}
const run10 = fn => { try { return String(fn()); } catch (e) { return 'THREW ' + String(e && e.message || e); } };

section('TR10  traineeStatusCards: a prototype-named trainee gets its card, and nobody else\'s run stops');
ODD.forEach(function (nm) {
  digestWorld10([[nm, 'Syn Fto One'], ['Syn Control', 'Syn Fto One']]);
  const out = run10(() => traineeStatusCards());
  const cards = S.SENT.filter(m => /Your Field Training Status/.test(m.subject));
  const mine = cards.filter(m => intended10(m).indexOf(mail10(nm)) >= 0);
  ok(!/^THREW/.test(out) && mine.length === 1 && mine[0].body.indexOf('focus of ' + nm) >= 0,
     'TR10: trainee ' + JSON.stringify(nm) + ' gets one card, with its own row' + (/^THREW/.test(out) ? '   ' + out : '   got ' + mine.length));
  ok(cards.some(m => intended10(m).indexOf('syn.control@example.invalid') >= 0), 'TR10 control: the other trainee gets a card too');
});

section('TR10  traineeShiftsV20_8_: a prototype-named training officer or trainee is an ordinary name');
ODD.forEach(function (nm) {
  digestWorld10([['Syn Control', nm]], [[nm, 'B'], ['Syn Fto One', 'A']]);
  let look = null, err = '';
  try { look = traineeShiftsV20_8_(); } catch (e) { err = String(e && e.message || e); }
  const got = look ? look(normalizeNameV20_1_('Syn Control'), nm) : null;
  ok(!err && got && got.shift === 'B', 'TR10: a trainee whose training officer is ' + JSON.stringify(nm) + ' (shift B on the roster) is on shift B' +
     (err ? '   threw: ' + err : '   got ' + JSON.stringify(got)));
  digestWorld10([[nm, 'Syn Fto One']], [['Syn Fto One', 'A']]);
  look = null; err = '';
  try { look = traineeShiftsV20_8_(); } catch (e) { err = String(e && e.message || e); }
  const g2 = look ? look(normalizeNameV20_1_(nm), 'Syn Fto One') : null;
  const g3 = look ? look(normalizeNameV20_1_('Syn Control'), 'Syn Fto Absent') : null;
  ok(!err && g2 && g2.shift === 'A' && g3 && g3.shift === '' && /not on 22 FTO ROSTER/.test(g3.why),
     'TR10: a master row named ' + JSON.stringify(nm) + ' is read (shift A through its officer), and another name is not found' +
     (err ? '   threw: ' + err : '   got ' + JSON.stringify([g2, g3])));
});

section('TR10  supervisorDigest: a prototype-named trainee is on its shift\'s digest with its own row; a closed one is not');
ODD.forEach(function (nm) {
  digestWorld10([[nm, 'Syn Fto One'], ['Syn Control', 'Syn Fto One']], [['Syn Fto One', 'A']], [['A', 'Syn Supervisor', 'syn.sup@example.invalid']]);
  const out = run10(() => supervisorDigest());
  const dg = S.SENT.filter(m => intended10(m).indexOf('syn.sup@example.invalid') >= 0);
  const html = dg.map(m => String(m.htmlBody || '')).join('\n');
  ok(!/^THREW/.test(out) && dg.length === 1 && html.indexOf('strength of ' + nm) >= 0 && html.indexOf('strength of Syn Control') >= 0 &&
     html.indexOf('Week 4') >= 0 && html.indexOf('Week 1') >= 0,
     'TR10: trainee ' + JSON.stringify(nm) + ' is on the A-shift digest with its own documented strength and its own week (4)' +
     (/^THREW/.test(out) ? '   ' + out : '   digests ' + dg.length));
});
['__proto__', 'constructor'].forEach(function (nm) {
  digestWorld10([[nm, 'Syn Fto One', 'Closed / Released'], ['Syn Control', 'Syn Fto One']], [['Syn Fto One', 'A']],
    [['A', 'Syn Supervisor', 'syn.sup@example.invalid']]);
  const out = run10(() => supervisorDigest());
  const text = S.SENT.map(m => String(m.body) + String(m.htmlBody || '')).join('\n');
  ok(!/^THREW/.test(out) && text.indexOf('strength of Syn Control') >= 0 && text.indexOf('strength of ' + nm) < 0 && text.indexOf(nm + ' (EMT') < 0,
     'TR10: a CLOSED trainee named ' + JSON.stringify(nm) + ' stays off the Monday digest (it read as active)' + (/^THREW/.test(out) ? '   ' + out : ''));
});

section('TR10  ftoScoreboardV20_1: a prototype-named trainee or training officer is an ordinary name');
const realActor10 = resolveAuthorizedActorV20_1_;
['__proto__', 'constructor'].forEach(function (nm) {
  digestWorld10([[nm, nm], ['Syn Control', 'Syn Fto One']], [[nm, 'A'], ['Syn Fto One', 'A']]);
  resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['PROGRAM_DIRECTOR'], person: null });
  const out = run10(() => ftoScoreboardV20_1());
  resolveAuthorizedActorV20_1_ = realActor10;
  ok(!/^THREW/.test(out) && out.indexOf('FTO ' + nm + '  (1 trainee(s), 1 eval(s) ever filed by them)') >= 0 &&
     out.indexOf('   ' + nm + ' : 1') >= 0 && /Active 2 \|/.test(out),
     'TR10: trainee and officer ' + JSON.stringify(nm) + ': listed under the officer, with the officer\'s one filed evaluation' +
     (/^THREW/.test(out) ? '   ' + out : ''));
});

section('TR10  signaturesOnFileV19_ and computeAnalyticsV20_1_ read a prototype-named ROLE or Level as no match');
['constructor', 'toString', 'valueOf'].forEach(function (role) {
  F.reset();
  prodTab(TAB.DECISIONS, [{ 'TIMESTAMP': new Date(), 'FILED BY': 'Syn Chief', 'ROLE': role, 'TRAINEE': 'Syn Trainee One',
    'ITEM TYPE': 'Advancement review', 'DECISION': 'Approved', 'RATIONALE': 'SYNTHETIC' }]);
  const sig = signaturesOnFileV19_('Syn Trainee One', Date.now() - 86400000);
  ok(sig.ok && Object.keys(sig.newest).length === 2 && sig.newest[DUAL_ROLE_TRAINING_V19] === null && sig.newest[DUAL_ROLE_MEDICAL_V19] === null,
     'TR10: a filing whose ROLE is ' + JSON.stringify(role) + ' is no release key and adds no entry   got ' + Object.keys(sig.newest).length + ' entries');
});
['constructor', 'toString'].forEach(function (lvl) {
  F.reset();
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee One', 'Level': lvl, 'Current Phase': 'Phase 2', 'Program status': 'Active' },
                       { 'Trainee': 'Syn Trainee Two', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  const v = computeAnalyticsV20_1_().values.byLevel;
  ok(Object.keys(v).join('|') === 'EMT|Advanced EMT|Paramedic' && v['EMT'] === 1,
     'TR10: a trainee whose Level is ' + JSON.stringify(lvl) + ' is counted under no level and adds no key   got ' + Object.keys(v).join('|'));
});

section('TR10  redoAuditTabV20_1: a matrix name "__proto__" or "constructor" not on the master is reported stale');
(function () {
  // The fakes have no formatting API: every unknown Range method chains, and these sheet methods do nothing (this section only).
  const chain = new Proxy(function () {}, { get: (t, k) => (k === 'build' ? () => ({}) : chain), apply: () => chain });
  const saved = { WrapStrategy: SpreadsheetApp.WrapStrategy, newConditionalFormatRule: SpreadsheetApp.newConditionalFormatRule,
    newDataValidation: SpreadsheetApp.newDataValidation, BorderStyle: SpreadsheetApp.BorderStyle };
  SpreadsheetApp.WrapStrategy = { CLIP: 'CLIP', WRAP: 'WRAP', OVERFLOW: 'OVERFLOW' };
  SpreadsheetApp.newConditionalFormatRule = () => chain; SpreadsheetApp.newDataValidation = () => chain;
  SpreadsheetApp.BorderStyle = { SOLID: 'SOLID', SOLID_MEDIUM: 'SOLID_MEDIUM' };
  const proto = F.FakeSheet.prototype, realGR = proto.getRange, added = [];
  proto.getRange = function () {
    const api = realGR.apply(this, arguments);
    const p = new Proxy(api, { get: (t, k) => (k in t ? (typeof t[k] === 'function' ? (...a) => { const r = t[k](...a); return r === t ? p : r; } : t[k]) : () => p) });
    return p;
  };
  ['setColumnWidth', 'setColumnWidths', 'setRowHeight', 'setRowHeights', 'setConditionalFormatRules', 'setTabColor', 'setFrozenColumns',
   'hideColumns', 'showColumns', 'autoResizeColumns', 'clearConditionalFormatRules', 'setHiddenGridlines', 'getFilter', 'getProtections']
    .forEach(m => { if (!proto[m]) { added.push(m); proto[m] = /^get/.test(m) ? function () { return m === 'getFilter' ? null : []; } : function () { return this; }; } });
  try {
    ['__proto__', 'constructor', 'Syn Gone'].forEach(function (nm) {
      F.reset(); S.ACTIVE = S.EFFECTIVE = 'owner@example.invalid'; S.UI = false;
      prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee One', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
      tab(TAB.AUDIT, ['TRAINEE', 'ADV vs SCORE', 'REFLECT vs SCORE', 'NO NARRATIVE', 'SILENT RECORD', 'FTO SCOPE', 'PHASE MISMATCH'],
        [['Syn Trainee One', '', '', '', '', '', ''], [nm, '', '', '', '', '', '']]);
      const out = run10(() => redoAuditTabV20_1());
      ok(out.indexOf('Names not on the active master: row 6 [' + nm + ']') >= 0,
         (nm === 'Syn Gone' ? 'TR10 control: ' : 'TR10: ') + 'matrix row 6 ' + JSON.stringify(nm) + ' (on no master row) is reported as not on the active master' +
         (/^THREW/.test(out) ? '   ' + out : ''));
    });
  } finally {
    proto.getRange = realGR; added.forEach(m => { delete proto[m]; });
    Object.keys(saved).forEach(k => { SpreadsheetApp[k] = saved[k]; });
  }
})();

F.done();
