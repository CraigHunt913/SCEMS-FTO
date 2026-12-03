// SCEMS v20.8 Phase 3b TR1: a refused call to a scheduled job is information;
// a scheduled job that does not complete is the BLOCKER.
//
// Every clock job (dailyChecks, weeklyRollup, traineeStatusCards,
// supervisorDigest, systemHeartbeat, monthlySnapshot) runs only when its event
// carries the triggerUid of one of this project's triggers for that job (or
// the owner runs it from the script editor). That check is unchanged.
//
// C3 (54f36cc) wrote an ERROR "CLOCK JOB REFUSED" row for any refused event
// that carried a triggerUid, and for 48 hours the HOME status line and the
// health check then said "BLOCKER ... roll back". Any visitor to the tracker
// web app can send google.script.run.dailyChecks({triggerUid:'x'}), so the
// alarm was forgeable and pointed at a rollback even when the real job ran.
// Each forged call also wrote 2 rows to 18 SYSTEM LOG with no limit.
//
// Now:
//   - a refused call is a WARN "CLOCK JOB CALL REFUSED" with its reason (no
//     triggerUid, or a triggerUid that is no trigger of this project for the
//     job); 93 ACCESS LOG keeps one row per call (R2); 18 SYSTEM LOG keeps at
//     most one row per job every 10 minutes, with a count (as doGet's page);
//   - every scheduled job writes "SCHEDULED JOB COMPLETED <job> | by its
//     trigger" when it completes (a run by hand says so and does not count);
//   - the BLOCKER is liveness: a job with no completion by its trigger within
//     its interval plus a margin (counted from the liveness start row the
//     HOME status line writes once);
//   - refusals appear in the health check as INFO only.
// TR13 (round 3): the liveness start row is written once per build
// ('build <SCEMS_BUILD> | ...') by the first execution of the new Code.gs:
// any scheduled-job call (run or refused), onOpen, the health check, the
// skill matrix rebuild preview or the HOME line. Only this build's start row
// counts. A refused call whose triggerUid matches no trigger of this project
// is a WARN naming when the liveness BLOCKER falls due, never a BLOCKER. A
// refusal that writes its 18 row refreshes HOME, and so does opening the
// spreadsheet (each at most once every 10 minutes).
// Synthetic people only (@example.invalid). No mail is sent by any of it.
//   node test/tracker-clock-refusal.test.js
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, ok, section, tab } = F;
F.install();
eval(F.code());

const OWNER = 'owner@example.invalid', VISITOR = 'visitor@example.invalid';
const CLOCK = ['dailyChecks', 'weeklyRollup', 'traineeStatusCards', 'supervisorDigest', 'systemHeartbeat', 'monthlySnapshot'];
const HOUR = 3600000;
let TRIGGERS = [];
ScriptApp.getProjectTriggers = () => TRIGGERS;
ScriptApp.newTrigger = () => { throw new Error('no trigger may be created'); };
ScriptApp.getOAuthToken = () => 'synthetic-token';
const trig = (uid, handler) => ({ getUniqueId: () => uid, getHandlerFunction: () => handler, getTriggerSourceId: () => '' });
const uidOf = job => 'uid-' + CLOCK.indexOf(job);
let CACHE = {};
const cacheOn = () => { global.CacheService = { getScriptCache: () => ({ get: k => (k in CACHE ? CACHE[k] : null), put: (k, v) => { CACHE[k] = String(v); } }) }; };
const LOG = () => S.SHEETS[TAB.LOG].g.slice(4).filter(r => r && r[2]);
const ACC = () => S.SHEETS[TAB.ACCESS].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
const accCol = h => ACCESS_HEADERS_V20_1.indexOf(h);
const refusalRows = () => LOG().filter(r => r[2] === 'CLOCK JOB CALL REFUSED');
const doneRows = () => LOG().filter(r => r[2] === 'SCHEDULED JOB COMPLETED');
const startRows = () => LOG().filter(r => r[2] === 'SCHEDULED JOB LIVENESS STARTED');
const logAt = (msAgo, sev, ev, detail) => S.SHEETS[TAB.LOG].g.push([new Date(Date.now() - msAgo), sev, ev, detail, '(unknown)']);
// TR13: only the current build's start row counts, so a synthetic start row carries the build stamp.
const startAt = (msAgo, note) => logAt(msAgo, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', livenessBuildStampV20_8_() + ' | ' + (note || 'synthetic'));
// TR14: only the current build's completion rows count, so a synthetic one carries the build stamp too.
const doneAt = (msAgo, job, how) => logAt(msAgo, 'INFO', 'SCHEDULED JOB COMPLETED', job + ' | ' + (how || 'by its trigger') + ' | ' + livenessBuildStampV20_8_());
const asClock = () => { S.ACTIVE = ''; S.EFFECTIVE = OWNER; S.UI = false; };          // a time-driven run
const asVisitor = () => { S.ACTIVE = VISITOR; S.EFFECTIVE = OWNER; S.UI = false; };   // google.script.run from the web app
const asOwner = () => { S.ACTIVE = OWNER; S.EFFECTIVE = OWNER; S.UI = false; };       // the owner in the script editor

/** A book every scheduled job can complete in (production-shaped tabs, one active trainee). */
function world() {
  F.reset();
  CACHE = {}; cacheOn();
  tab(TAB.LOG, F.PROD_HEADERS['18 SYSTEM LOG'], []);
  tab(TAB.ACCESS, ACCESS_HEADERS_V20_1, []);
  tab('HOME', null, [], 1);
  Object.keys(F.PROD_HEADERS).forEach(k => { if (k !== '18 SYSTEM LOG') F.prodTab(k, []); });
  F.prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 5];
  tab('09 TRAINEE VIEW', null, [], 1);
  global.UrlFetchApp = { fetch: () => ({ getBlob: () => ({ setName: () => {} }) }) };
  global.DriveApp = { getFoldersByName: () => ({ hasNext: () => false }),
    createFolder: () => ({ createFile: () => ({ getUrl: () => 'https://example.invalid/backup' }) }) };
  TRIGGERS = CLOCK.map(h => trig(uidOf(h), h))
    .concat(MANAGED_TRIGGER_HANDLERS.filter(h => CLOCK.indexOf(h) < 0).map((h, i) => trig('uid-m' + i, h)));
  asClock();
}
const genuine = job => eval(job)({ triggerUid: uidOf(job), authMode: 'FULL' });
const h3 = () => String((S.SHEETS.HOME.g[2] || [])[7] || '');
const setH3 = v => { (S.SHEETS.HOME.g[2] = S.SHEETS.HOME.g[2] || [])[7] = v; };
const health = () => { const who = [S.ACTIVE, S.EFFECTIVE, S.UI]; asOwner(); const t = healthCheckV20_2(); [S.ACTIVE, S.EFFECTIVE, S.UI] = who; return t; };
const blockerLines = t => t.split('\n').filter(l => /^BLOCKER/.test(l) && !/TEST MODE/.test(l));

// ---------------------------------------------------------------- //
section('TR1  a refused call to a scheduled job is a WARN with its reason, never an ERROR');
// ---------------------------------------------------------------- //
CLOCK.forEach(job => {
  world(); asVisitor();
  const out = eval(job)({ triggerUid: 'uid-stale', authMode: 'FULL' });
  const r18 = refusalRows(), r93 = ACC();
  ok(/^REFUSED/.test(String(out)) && r18.length === 1 && r18[0][1] === 'WARN' && String(r18[0][3]).split(' | ')[0] === job &&
     /clock call refused: its triggerUid matches no trigger of this project/.test(r18[0][3]),
     job + ': refused, one WARN "CLOCK JOB CALL REFUSED" row naming the job and the reason (a triggerUid that matches no trigger)');
  ok(!LOG().some(r => r[1] === 'ERROR' || r[2] === 'CLOCK JOB REFUSED' || r[2] === 'EDITOR-ONLY ACTION REFUSED'),
     job + ': no ERROR row, no "CLOCK JOB REFUSED", and no second 18 row');
  ok(r93.length === 1 && r93[0][accCol('AUTHORIZED')] === 'NO' && String(r93[0][accCol('DETAIL')]).split(' | ')[0] === job &&
     /clock call refused: its triggerUid matches no trigger of this project/.test(r93[0][accCol('DETAIL')]),
     job + ': one 93 ACCESS LOG row (AUTHORIZED NO) with the same reason');
  ok(doneRows().length === 0 && S.SENT.length === 0, job + ': the job did not run (no completion row) and no mail was sent');
});
world(); asVisitor();
dailyChecks({ triggerUid: uidOf('weeklyRollup'), authMode: 'FULL' });
ok(refusalRows().length === 1 && /its triggerUid is the trigger of weeklyRollup, not of dailyChecks/.test(refusalRows()[0][3]),
   'another job\'s trigger id is refused (the triggerUid check is not relaxed), and the reason says whose trigger it is');
world(); asVisitor();
dailyChecks(); dailyChecks({}); dailyChecks({ triggerUid: '' });
ok(ACC().length === 3 && ACC().every(r => /clock call refused: no triggerUid/.test(r[accCol('DETAIL')])) &&
   refusalRows().length === 1 && /clock call refused: no triggerUid/.test(refusalRows()[0][3]),
   'a call with no trigger id (no event, an empty one, a blank id) is refused with the reason "no triggerUid"');
world();
genuine('dailyChecks');
ok(refusalRows().length === 0 && !ACC().some(r => r[accCol('AUTHORIZED')] === 'NO') && doneRows().length === 1,
   'the genuine trigger run is not refused and completes');

// ---------------------------------------------------------------- //
section('TR1  18 SYSTEM LOG takes one refusal row per job every 10 minutes, with a count; 93 one row per call');
// ---------------------------------------------------------------- //
world(); asVisitor();
for (let i = 0; i < 5; i++) dailyChecks({ triggerUid: 'forged-' + i });
ok(refusalRows().length === 1 && ACC().length === 5, '5 forged calls: 1 row on 18, 5 rows on 93 (got ' + refusalRows().length + ' / ' + ACC().length + ')');
weeklyRollup({ triggerUid: 'forged-w1' }); weeklyRollup({ triggerUid: 'forged-w2' });
ok(refusalRows().length === 2 && refusalRows()[1][3].split(' | ')[0] === 'weeklyRollup' && ACC().length === 7,
   'another job gets its own row: 2 rows on 18, 7 on 93');
const k = 'SCEMS_CLOCK_CALL_REFUSED_dailyChecks', st = k in CACHE ? JSON.parse(CACHE[k]) : { since: Date.now(), n: 0 };
CACHE[k] = JSON.stringify({ since: st.since - 11 * 60000, n: st.n });    // the 10 minutes have passed
dailyChecks({ triggerUid: 'forged-late' });
const last = refusalRows().slice(-1)[0] || [];
ok(st.n === 4 && refusalRows().length === 3 && /4 more refused call\(s\) to dailyChecks came within 10 minutes of the previous row/.test(last[3]) &&
   ACC().length === 8,
   'after 10 minutes the next refusal writes a new row that carries the count of the 4 not written');
world(); asVisitor(); delete global.CacheService;
dailyChecks({ triggerUid: 'a' }); dailyChecks({ triggerUid: 'b' }); dailyChecks({ triggerUid: 'c' });
ok(refusalRows().length === 3 && ACC().length === 3, 'with no cache available every refusal is written, as doGet does');
cacheOn();

// ---------------------------------------------------------------- //
section('TR1  every scheduled job writes a completion row; only a run by its own trigger counts');
// ---------------------------------------------------------------- //
CLOCK.forEach(job => {
  world();
  let threw = '';
  try { genuine(job); } catch (e) { threw = e.message; }
  const d = doneRows();
  // TR14 (round 3, declared): the detail ends with the build stamp.
  ok(!threw && d.length === 1 && d[0][1] === 'INFO' && d[0][3] === job + ' | by its trigger | ' + livenessBuildStampV20_8_(),
     job + ': fired by its trigger, it completes and writes "SCHEDULED JOB COMPLETED ' + job + ' | by its trigger | build <stamp>"' + (threw ? ' (threw ' + threw + ')' : ''));
  world(); asOwner();
  try { eval(job)(); } catch (e) { threw = e.message; }
  ok(doneRows().length === 1 && /^run by hand, not by its trigger/.test(doneRows()[0][3].split(' | ')[1]),
     job + ': run by the owner from the editor, the row says "run by hand" (it does not count for liveness)');
});

// ---------------------------------------------------------------- //
section('TR1  liveness: a forged call never raises a BLOCKER; a job that does not complete does');
// ---------------------------------------------------------------- //
// Probe A, synthetic: a forged web call, then the genuine morning run.
world(); asVisitor();
dailyChecks({ triggerUid: '7357' });
asClock(); genuine('dailyChecks');
let hc = health();
ok(!/^BLOCKER/.test(h3()) && /DELIVERY : TEST MODE/.test(h3()) && /LAST FORM RECEIVED/.test(h3()),
   'forged call + genuine run: the HOME status line has no BLOCKER and keeps its delivery mode: ' + h3());
ok(blockerLines(hc).length === 0, 'forged call + genuine run: the health check lists no BLOCKER (besides TEST MODE): ' + (blockerLines(hc)[0] || '(none)'));
ok(hc.split('\n').some(l => /^INFO  1 call\(s\) to scheduled jobs were refused in the last 48 hours because they did not come from their trigger \(dailyChecks 1\)/.test(l)),
   'the refusal is listed as INFO, with its count');
// A job that never ran.
world();
startAt(72 * HOUR, 'synthetic start, three days ago');
homeStatusLineV20_8_();
hc = health();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks\) : /.test(h3()) && /DELIVERY : TEST MODE/.test(h3()),
   'dailyChecks never completed in the 3 days since liveness started: the HOME line leads with the BLOCKER: ' + h3().slice(0, 70));
// TR15: look, do not change; tell the Training Division; roll back per RELEASE.md during a release.
const ADVICE15 = 'Look at Triggers (do not change them) and tell the Training Division; during a release, roll back as RELEASE.md says (repairAllTriggersNow is an owner decision)';
ok(h3().indexOf(' : ' + ADVICE15 + '   |   ') > 0 && !/run repairAllTriggersNow\(\)/.test(h3()),
   'TR15: the HOME BLOCKER gives the advice (look at Triggers, do not change them, tell the Training Division) and does not say to run repairAllTriggersNow');
ok(blockerLines(hc).length === 1 && /Scheduled job dailyChecks has not completed from its own trigger within its interval \(every 24 h, plus 6 h margin\): no completion since liveness started/.test(blockerLines(hc)[0]),
   'and the health check has one BLOCKER for it (the weekly and monthly jobs are still inside their windows)');
ok(blockerLines(hc)[0].indexOf(ADVICE15 + '.') > 0 && !/repairAllTriggersNow\(\)/.test(hc),
   'TR15: so does the health check, and nothing in it says to run repairAllTriggersNow()');
// Last completion 31 h ago, then 20 h ago.
world();
startAt(72 * HOUR);
doneAt(31 * HOUR, 'dailyChecks');
homeStatusLineV20_8_();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks\)/.test(h3()), 'last completed by its trigger 31 hours ago: BLOCKER');
doneAt(20 * HOUR, 'dailyChecks');
homeStatusLineV20_8_();
ok(!/^BLOCKER/.test(h3()) && blockerLines(health()).length === 0, 'last completed by its trigger 20 hours ago: no BLOCKER');
// Only a run by hand.
world();
startAt(72 * HOUR);
doneAt(2 * HOUR, 'dailyChecks', 'run by hand, not by its trigger (not counted for liveness)');
homeStatusLineV20_8_();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks\)/.test(h3()), 'a run by hand 2 hours ago does not count: still a BLOCKER');
// The weekly jobs, 10 days after the start.
world();
startAt(240 * HOUR);
doneAt(1 * HOUR, 'dailyChecks');
homeStatusLineV20_8_();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(systemHeartbeat, weeklyRollup, traineeStatusCards, supervisorDigest\)/.test(h3()),
   'ten days on, the four weekly jobs that never completed are overdue; dailyChecks and monthlySnapshot are not: ' + h3().slice(0, 110));
// Many refusals, every job healthy.
world();
startAt(240 * HOUR);
CLOCK.forEach(j => doneAt(2 * HOUR, j));
asVisitor();
for (let i = 0; i < 30; i++) CLOCK.forEach(j => eval(j)({ triggerUid: 'forged-' + i }));
asClock();
homeStatusLineV20_8_();
hc = health();
ok(ACC().filter(r => r[accCol('AUTHORIZED')] === 'NO').length === 180 && !/^BLOCKER/.test(h3()) && blockerLines(hc).length === 0,
   '180 refused calls to all six jobs, every job completing: no BLOCKER on HOME or in the health check');
ok(hc.split('\n').some(l => /^INFO  180 call\(s\) to scheduled jobs were refused/.test(l)), 'the health check lists the 180 refusals as INFO');
// A fresh book: the start row, once; the health check stays read-only.
// TR13 (round 3, declared): the health check now writes this build's one start
// row when nothing has; it still reports no BLOCKER and nothing else changes.
world();
const before = LOG().length;
const hcFresh = health();
ok(LOG().length === before + 1 && startRows().length === 1 && blockerLines(hcFresh).length === 0 &&
   !hcFresh.split('\n').some(l => /^INFO  Scheduled-job liveness has not started/.test(l)),
   'a book with no completion row: the health check writes only this build\'s start row and reports no BLOCKER');
homeStatusLineV20_8_(); homeStatusLineV20_8_();
ok(startRows().length === 1 && !/^BLOCKER/.test(h3()),
   'the HOME status line writes no second start row, and no BLOCKER before any job had its chance');
ok(S.SENT.length === 0, 'none of this sends mail');

// ---------------------------------------------------------------- //
section('TR15 the trigger lines of the health check advise looking, not repairing');
// ---------------------------------------------------------------- //
world();
TRIGGERS = TRIGGERS.filter(t => t.getHandlerFunction() !== 'weeklyRollup');
let hc15 = health();
const missing15 = blockerLines(hc15).filter(l => /Trigger\(s\) not installed: weeklyRollup/.test(l));
ok(missing15.length === 1 && missing15[0].indexOf(ADVICE15 + '.') > 0 && !/run: repairAllTriggersNow|repairAllTriggersNow\(\)/.test(hc15),
   'a missing trigger: the BLOCKER gives the advice, with no "run: repairAllTriggersNow()" line: ' + (missing15[0] || '').slice(0, 60));
world();
const realIds15 = storedFormIdsV20_1_;
storedFormIdsV20_1_ = () => ['F-HANDOVER'];
S.FORMS['F-HANDOVER'] = { getTitle: () => FORM_TITLES.HANDOVER, getId: () => 'F-HANDOVER' };
hc15 = health();
storedFormIdsV20_1_ = realIds15; delete S.FORMS['F-HANDOVER'];
const unbound15 = blockerLines(hc15).filter(l => /live form\(s\) have NO trigger bound/.test(l));
ok(unbound15.length === 1 && unbound15[0].indexOf(ADVICE15 + '.') > 0 && !/run: repairAllTriggersNow|repairAllTriggersNow\(\)/.test(hc15),
   'a form with no trigger bound: the same advice, no "run: repairAllTriggersNow()" line');

// ---------------------------------------------------------------- //
section('TR13 liveness starts at the first execution of the new build, one start row per build');
// ---------------------------------------------------------------- //
const stamp = livenessBuildStampV20_8_();
ok(/^build [0-9a-f]{8}$/.test(stamp) && stamp === 'build ' + SCEMS_BUILD, 'the stamp is the SCEMS_BUILD of this Code.gs: ' + stamp);
const curStarts = () => startRows().filter(r => String(r[3]).split(' | ')[0] === stamp);
const startText = () => String((curStarts()[0] || [])[3] || '');
/** Time passes: every 18 and 93 timestamp moves back by ms, and the 10-minute windows expire. */
const advance = ms => {
  S.SHEETS[TAB.LOG].g.forEach((r, i) => { if (i >= 4 && r && r[0] instanceof Date) r[0] = new Date(r[0].getTime() - ms); });
  S.SHEETS[TAB.ACCESS].g.forEach((r, i) => { const c = accCol('TIMESTAMP'); if (i >= 4 && r && r[c] instanceof Date) r[c] = new Date(r[c].getTime() - ms); });
  CACHE = {};
};
/** A scheduled run whose triggerUid the check does not find: how a genuine run refused after a paste looks. */
const refusedRun = job => { asClock(); return eval(job)({ triggerUid: 'uid-not-found', authMode: 'FULL' }); };
const evidence = (t, job) => t.split('\n').filter(l => /^WARN/.test(l) && l.indexOf('Scheduled job ' + job + ': a call whose triggerUid matches no trigger') >= 0);
const homeBlocker = () => /^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks/.test(h3());
const healthBlocker = (t, job) => blockerLines(t).some(l => l.indexOf('Scheduled job ' + job + ' has not completed from its own trigger') >= 0);

// Each kind of execution arms it, once.
[['a refused scheduled run', () => refusedRun('dailyChecks'), /\(a call to dailyChecks\)/],
 ['a forged web call', () => { asVisitor(); weeklyRollup({ triggerUid: 'forged' }); }, /\(a call to weeklyRollup\)/],
 ['a genuine run', () => genuine('monthlySnapshot'), /\(a call to monthlySnapshot\)/],
 ['onOpen', () => onOpen({}), /\(the spreadsheet was opened\)/],
 ['the health check', () => health(), /\(the health check\)/],
 ['the skill matrix rebuild preview', () => { asOwner(); previewSkillMatrixRebuildV20_8(); }, /\(the skill matrix rebuild preview\)/],
 ['the HOME status line', () => homeStatusLineV20_8_(), /\(the HOME status line\)/]].forEach(([what, run, src]) => {
  world();
  run();
  ok(curStarts().length === 1 && startRows().length === 1 && src.test(startText()) && (curStarts()[0] || [])[1] === 'INFO' &&
     /Liveness counts from here: each scheduled job must complete from its own trigger within its interval plus a margin \(dailyChecks 24\+6 h/.test(startText()),
     what + ' writes this build\'s start row (stamped, naming what ran first): ' + startText().slice(0, 60));
});
world();
CLOCK.forEach(j => refusedRun(j)); onOpen({}); health(); asOwner(); previewSkillMatrixRebuildV20_8(); homeStatusLineV20_8_(); genuine('dailyChecks');
ok(startRows().length === 1 && S.PROPS.SCEMS_LIVENESS_STARTED_BUILD === stamp,
   'all of them together: still one start row for the build (the script property records it)');
delete S.PROPS.SCEMS_LIVENESS_STARTED_BUILD;
refusedRun('weeklyRollup'); health();
ok(startRows().length === 1, 'with the property lost, the row on 18 SYSTEM LOG is found and none is added');
// A start row of an earlier build does not count, nor does an unstamped one.
world();
logAt(400 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'build 0000aaaa | an earlier paste');
logAt(300 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'No scheduled job has a completion row yet. (written before TR13)');
homeStatusLineV20_8_();
let hc13 = health();
ok(curStarts().length === 1 && startRows().length === 3 && !/^BLOCKER/.test(h3()) && blockerLines(hc13).length === 0,
   'start rows of an earlier build (or unstamped) do not count: this build starts its own window, no false BLOCKER');

// The reviewer's scenario, strictly: paste, nothing runs until the first scheduled run, every scheduled run is
// refused, no form, no menu.
world();
refusedRun('dailyChecks');                                                    // T1: the first refused run (07:00)
hc13 = health();
ok(curStarts().length === 1 && /\(a call to dailyChecks\)/.test(startText()) && blockerLines(hc13).length === 0 && !homeBlocker(),
   'T1, the first refused run: liveness starts there; no BLOCKER yet (the job has had one chance)');
ok(evidence(hc13, 'dailyChecks').length === 1 && /If that call was its scheduled run, the job is not running/.test(evidence(hc13, 'dailyChecks')[0]) &&
   /so the BLOCKER comes from liveness: from \d{4}-\d{2}-\d{2}/.test(evidence(hc13, 'dailyChecks')[0]),
   'the health check has a WARN: the refusal is evidence the job is not completing, and it names when the BLOCKER falls due');
ok(/A refused call did not run its job\. Whether the scheduled runs complete is shown by the liveness check/.test(hc13) &&
   !/do not stop the scheduled runs/.test(hc13),
   'the INFO on refusals says a refused call did not run, and that liveness shows whether the runs complete');
ok(/The job did not run for this call\. Whether its scheduled runs complete is shown by the liveness check/.test(refusalRows()[0][3]) &&
   !/its scheduled runs are not affected/.test(refusalRows()[0][3]),
   'and so does the 18 SYSTEM LOG refusal row');
advance(24 * HOUR); refusedRun('dailyChecks');                               // T1 + 24 h
ok(blockerLines(health()).length === 0 && !homeBlocker() && /^DELIVERY : TEST MODE/.test(h3()),
   'T1 + 24 h, refused again: still inside 24 + 6 h, no BLOCKER (the refusal refreshed HOME)');
advance(6 * HOUR + 60000);                                                    // T1 + 30 h + 1 min
hc13 = health();
ok(healthBlocker(hc13, 'dailyChecks') && /no completion since liveness started/.test(blockerLines(hc13)[0]),
   'T1 + 30 h + 1 min: the health check has the dailyChecks BLOCKER (interval plus margin of the first refused run)');
onOpen({});
ok(homeBlocker(), 'and anyone who opens the spreadsheet (no menu, no form) sees it on HOME: ' + h3().slice(0, 60));
// Strictly with nobody opening it: the cell changes at the next execution, the refused run at T1 + 48 h.
world();
refusedRun('dailyChecks'); advance(24 * HOUR); refusedRun('dailyChecks'); advance(24 * HOUR);
ok(!homeBlocker(), 'with nobody opening it, HOME still shows the line written at T1 + 24 h');
refusedRun('dailyChecks');
ok(homeBlocker() && healthBlocker(health(), 'dailyChecks'),
   'the refused run at T1 + 48 h refreshes HOME with the BLOCKER (no form, no menu, no open)');
// The release flow: the spreadsheet is opened after the paste (no menu, no form), then every run is refused.
world();
onOpen({});                                                                   // T0, after the paste (14:00)
advance(17 * HOUR); refusedRun('dailyChecks');                                // T1, 07:00 next day
ok(!homeBlocker() && /\(the spreadsheet was opened\)/.test(startText()), 'opened after the paste: liveness starts at the open');
advance(24 * HOUR); refusedRun('dailyChecks');                                // T1 + 24 h = T0 + 41 h
ok(homeBlocker() && healthBlocker(health(), 'dailyChecks'),
   'the second refused run, 24 h after the first, puts the BLOCKER on HOME and in the health check');
advance(7 * 24 * HOUR); CLOCK.forEach(j => refusedRun(j));
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks, systemHeartbeat, weeklyRollup, traineeStatusCards, supervisorDigest\)/.test(h3()),
   'a week on, every weekly job refused too: HOME names all five (monthlySnapshot is still inside 744 + 48 h)');

// A forged call is never an instant BLOCKER, and a genuine run clears the WARN.
world();
asVisitor(); dailyChecks({ triggerUid: 'forged-x' });
hc13 = health();
ok(blockerLines(hc13).length === 0 && !homeBlocker() && evidence(hc13, 'dailyChecks').length === 1,
   'a forged call with an unknown triggerUid: a WARN, no BLOCKER on HOME or in the health check');
advance(60000); genuine('dailyChecks');
hc13 = health();
ok(evidence(hc13, 'dailyChecks').length === 0 && blockerLines(hc13).length === 0,
   'the genuine run completes after it: the WARN is gone');
asVisitor(); dailyChecks({});
ok(evidence(health(), 'dailyChecks').length === 0, 'a call with no triggerUid (a web call) is not evidence');

// The refused path refreshes HOME at most once per job every 10 minutes; so does onOpen.
world();
asVisitor(); dailyChecks({ triggerUid: 'f1' });
setH3('MARK   |   LAST FORM RECEIVED : 12/01 9:00 AM');
for (let i = 0; i < 4; i++) dailyChecks({ triggerUid: 'f' + (i + 2) });
ok(h3() === 'MARK   |   LAST FORM RECEIVED : 12/01 9:00 AM', 'refusals inside the 10-minute window do not rewrite HOME');
advance(11 * 60000); dailyChecks({ triggerUid: 'f9' });
ok(/^DELIVERY : TEST MODE.*LAST FORM RECEIVED : 12\/01 9:00 AM$/.test(h3()),
   'the next refusal after it does, keeping the last form time: ' + h3());
onOpen({}); setH3('MARK2'); onOpen({});
ok(h3() === 'MARK2', 'a second open within 10 minutes does not rewrite HOME');
// onOpen is public, so a web visitor can call it: it writes the start row (once per build) and HOME H3, nothing else.
world();
const snapOthers = () => JSON.stringify(Object.keys(S.SHEETS).filter(n => n !== TAB.LOG && n !== 'HOME').sort().map(n => [n, S.SHEETS[n].g]));
const others0 = snapOthers();
asVisitor(); onOpen({});
ok(snapOthers() === others0 && LOG().length === 1 && curStarts().length === 1 && /^DELIVERY : TEST MODE/.test(h3()) &&
   JSON.stringify(Object.keys(S.PROPS)) === '["SCEMS_LIVENESS_STARTED_BUILD"]' && S.SENT.length === 0,
   'onOpen from a web visitor: only this build\'s start row, the HOME line and the liveness property change');
ok(S.SENT.length === 0, 'none of this sends mail');

// ---------------------------------------------------------------- //
section('TR14 only completion rows of the current build count (rollback, then re-paste)');
// ---------------------------------------------------------------- //
// v20.8 ran all six jobs by their triggers, was rolled back (the old code writes no such rows) and is re-pasted
// 35 days later: its completion rows are unstamped (before TR14) or carry the earlier build's stamp.
[['unstamped (written before TR14)', j => j + ' | by its trigger'],
 ['stamped with an earlier build', j => j + ' | by its trigger | build 0000aaaa']].forEach(([what, det]) => {
  world();
  logAt(36 * 24 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'build 0000aaaa | the earlier paste');
  CLOCK.forEach(j => logAt(35 * 24 * HOUR, 'INFO', 'SCHEDULED JOB COMPLETED', det(j)));
  genuine('dailyChecks');                                                     // the first run after the re-paste
  let hc14 = health();
  ok(!/^BLOCKER/.test(h3()) && blockerLines(hc14).length === 0,
     what + ': right after the re-paste, no false BLOCKER on HOME or in the health check: ' + h3().slice(0, 60));
  // 25 days on, the weekly jobs run, then dailyChecks (which refreshes HOME).
  advance(25 * 24 * HOUR); CLOCK.slice(1, 5).forEach(j => genuine(j)); genuine('dailyChecks');
  hc14 = health();
  ok(!/^BLOCKER/.test(h3()) && blockerLines(hc14).length === 0,
     what + ': 25 days on, monthlySnapshot is still inside 744 + 48 h of this build\'s start: no BLOCKER');
  advance(9 * 24 * HOUR); CLOCK.slice(1, 5).forEach(j => genuine(j)); genuine('dailyChecks');   // 34 days, no monthly run in this build
  ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(monthlySnapshot\)/.test(h3()) && blockerLines(health()).length === 1,
     what + ': 34 days on with no monthly run in this build, it is overdue (the earlier rows did not hide it): ' + h3().slice(0, 120));
});
world();
startAt(40 * HOUR);
logAt(20 * HOUR, 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger | build 0000aaaa');
homeStatusLineV20_8_();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks\)/.test(h3()),
   'a completion row of another build after this build\'s start does not count either');
doneAt(20 * HOUR, 'dailyChecks');
homeStatusLineV20_8_();
ok(!/^BLOCKER/.test(h3()), 'one of this build counts');

F.done();
