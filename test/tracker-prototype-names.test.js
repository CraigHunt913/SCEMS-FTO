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

F.done();
