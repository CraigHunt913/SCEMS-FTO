// Round 8b review R5 (lead): name-keyed lookups must treat a trainee name that
// normalises to an Object.prototype member ('__proto__', 'constructor',
// 'toString', 'hasOwnProperty') as an ordinary name. Before this fix the
// backfill cleanup plan closed a queue item for '__proto__' or 'constructor'
// (a name on no master row) as 'trainee released', and writeHoldLookupV20_8_
// threw for '__proto__'. Synthetic names only.
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function () {};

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

F.done();
