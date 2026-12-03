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
// TR13 (round 3): the liveness start row is written once per build (one start row, rarely two; the earliest counts)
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
// Round 6 TR38 (setup only): onOpen arms liveness and refreshes HOME only when the spreadsheet UI is there. Every
// onOpen({}) in this file is someone opening the spreadsheet, which has the UI, except a web visitor's call through
// google.script.run (asVisitor, as pinned28 does), which has none. The UI flag is restored afterwards.
const onOpenAsCalled38 = onOpen;
onOpen = function (e) { const ui = S.UI; if (S.ACTIVE !== VISITOR) S.UI = true; try { return onOpenAsCalled38(e); } finally { S.UI = ui; } };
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
// onOpen is public, so a web visitor can call it. Round 6 TR38 (declared change): with no spreadsheet UI it now writes
// nothing at all (it wrote this build's start row, the HOME line and the liveness property).
world();
const snapOthers = () => JSON.stringify(Object.keys(S.SHEETS).filter(n => n !== TAB.LOG && n !== 'HOME').sort().map(n => [n, S.SHEETS[n].g]));
const others0 = snapOthers(), home0 = JSON.stringify(S.SHEETS.HOME.g);
asVisitor(); onOpen({});
ok(snapOthers() === others0 && LOG().length === 0 && curStarts().length === 0 && JSON.stringify(S.SHEETS.HOME.g) === home0 &&
   JSON.stringify(Object.keys(S.PROPS)) === '[]' && S.SENT.length === 0,
   'onOpen from a web visitor (no spreadsheet UI): nothing changes, no start row, no HOME line, no property (TR38)');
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

// ---------------------------------------------------------------- //
section('TR21 each return of a build gets its own liveness window (rollback, then re-paste)');
// ---------------------------------------------------------------- //
// Round 4 (RV3BTR3-OPS-1): after a rollback, the old start row and completion rows of this build used to count,
// so a re-paste gave a false BLOCKER (advice: roll back). (b) A later build rolled back to this one: the later
// build's start row marks it, and this build starts a new window at its next execution. (a) This same Code.gs
// pasted again after a rollback to v20.7.1, which writes nothing that identifies it: restartLivenessAfterRollbackV20_8
// (editor-only, RELEASE.md) writes the new start row. A job whose trigger is really dead still reaches BLOCKER.
const THIS_BUILD21 = SCEMS_BUILD;
/** n days of scheduled runs by their own triggers; `dead` lists jobs whose trigger never fires. Counting days from
 *  the last world(), day % 7 === 0 is a Monday (the four weekly jobs), day % 30 === 0 the 1st (monthlySnapshot). */
let day21 = 0, advanced21 = 0;
/** advance(), counted, so watch21 can say when a BLOCKER was first seen. */
const adv21 = ms => { advanced21 += ms; advance(ms); };
const days21 = (n, dead, check) => {
  for (let k = 1; k <= n; k++) {
    adv21(13 * HOUR); if (check) check();
    adv21(11 * HOUR); day21++;
    const run = j => { if ((dead || []).indexOf(j) < 0) genuine(j); };
    run('dailyChecks');
    if (day21 % 7 === 0) CLOCK.slice(1, 5).forEach(run);
    if (day21 % 30 === 0) run('monthlySnapshot');
    if (check) check();
  }
};
/** The deployed v20.7.1 runs the jobs for n days: its rows carry nothing v20.8 reads, and it never touches the property. */
const oldCode21 = n => { for (let k = 1; k <= n; k++) { advance(24 * HOUR); logAt(0, 'INFO', 'HOME COUNTERS RECONCILED', 'synthetic old-code row'); } };
const newestStart21 = () => String((curStarts().slice(-1)[0] || [])[3] || '');
/** n days of runs (days21) with a health check twice a day (13 h after the day's start, and after its runs). Returns
 *  the jobs that showed a BLOCKER, in the health check or on HOME ('HOME:<job>'), each with the hours elapsed from
 *  the call when it was first seen: { <key>: hours }. */
const watch21 = (n, dead) => {
  const seen = {}, t0 = advanced21; let elapsed = 0;
  const note = k => { if (!(k in seen)) seen[k] = elapsed; };
  const check = () => {
    elapsed = Math.round((advanced21 - t0) / HOUR);
    blockerLines(health()).forEach(l => { const m = l.match(/Scheduled job (\w+) has not/); note(m ? m[1] : l.slice(0, 40)); });
    const hm = h3().match(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(([^)]*)\)/);
    if (hm) hm[1].split(', ').forEach(j => note('HOME:' + j));
  };
  days21(n, dead, check);
  return seen;
};
const trigOps21 = [];
ScriptApp.deleteTrigger = t => { trigOps21.push('delete'); };
/** This build live 10 days, rolled back to v20.7.1 for 40 days, then pasted again (property untouched). */
function sameBuildRepaste21() {
  world(); day21 = 0;
  onOpen({}); CLOCK.forEach(j => genuine(j)); days21(10);
  oldCode21(40);
}
// (a) same-build re-paste after a rollback to v20.7.1, with the RELEASE.md step.
sameBuildRepaste21();
ok(S.PROPS.SCEMS_LIVENESS_STARTED_BUILD === stamp && curStarts().length === 1,
   'setup: the old code left the property and this build\'s one old start row in place');
const trig21 = JSON.stringify(TRIGGERS.map(t => [t.getUniqueId(), t.getHandlerFunction()]));
asVisitor();
ok(/^REFUSED : restartLivenessAfterRollbackV20_8/.test(String(restartLivenessAfterRollbackV20_8())) && curStarts().length === 1,
   'restartLivenessAfterRollbackV20_8 from a web visitor: refused (editor-only), nothing written');
const sent21 = S.SENT.length;
asOwner();
const msg21 = String(restartLivenessAfterRollbackV20_8());
asClock();
ok(curStarts().length === 2 && (curStarts()[1] || [])[1] === 'INFO' &&
   newestStart21().indexOf(stamp + ' | re-paste after rollback (restartLivenessAfterRollbackV20_8). Rows of this build from before this row do not count. Liveness counts from here: each scheduled job must complete from its own trigger within its interval plus a margin (dailyChecks 24+6 h') === 0,
   'the owner runs it once: one INFO start row "re-paste after rollback": ' + newestStart21().slice(0, 70));
ok(S.PROPS.SCEMS_LIVENESS_STARTED_BUILD === stamp && JSON.stringify(TRIGGERS.map(t => [t.getUniqueId(), t.getHandlerFunction()])) === trig21 &&
   trigOps21.length === 0 && /No trigger was changed\.$/.test(msg21) && S.SENT.length === sent21,
   'it sets the property, changes no trigger and sends nothing; its message says so');
onOpen({});
let hc21 = health();
ok(blockerLines(hc21).length === 0 && !/^BLOCKER/.test(h3()) && curStarts().length === 2,
   'paste, rollback, same-build re-paste: no BLOCKER on HOME or in the health check, and no further start row');
let seen21 = Object.keys(watch21(40));
ok(seen21.length === 0, 'then 40 days of runs by their triggers: no BLOCKER at any check' + (seen21.length ? ' (' + seen21.join(', ') + ')' : ''));
// After (a), a job whose trigger is really dead still reaches BLOCKER at the window end.
sameBuildRepaste21();
asOwner(); restartLivenessAfterRollbackV20_8(); asClock();
advance(29 * HOUR);
ok(!healthBlocker(health(), 'dailyChecks'), 'after (a), dailyChecks dead: 29 h after the restart, inside 24 + 6 h, no BLOCKER yet');
advance(2 * HOUR); hc21 = health(); homeStatusLineV20_8_();
ok(healthBlocker(hc21, 'dailyChecks') && /no completion since liveness started/.test(blockerLines(hc21)[0]) && homeBlocker(),
   'after (a), dailyChecks dead: 31 h after the restart, the BLOCKER (health check and HOME); its earlier completions did not hide it');
sameBuildRepaste21();
asOwner(); restartLivenessAfterRollbackV20_8(); asClock();
seen21 = Object.keys(watch21(7, ['systemHeartbeat']));
ok(seen21.length === 0, 'after (a), systemHeartbeat dead: 7 days on, inside 168 + 12 h, no BLOCKER yet' + (seen21.length ? ' (' + seen21.join(', ') + ')' : ''));
advance(13 * HOUR);
ok(blockerLines(health()).length === 1 && healthBlocker(health(), 'systemHeartbeat'),
   'after (a), systemHeartbeat dead: 181 h after the restart, its BLOCKER (its completions before the rollback do not count)');

// (b) a later build rolled back to this one: automatic.
/** This build live 30 days; a later build pasted and live `n` days; then rolled back to this build. */
function rollbackToThis21(n) {
  world(); day21 = 0;
  onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  SCEMS_BUILD = '1234abcd';
  advance(HOUR); onOpen({}); CLOCK.forEach(j => genuine(j)); days21(n);
  SCEMS_BUILD = THIS_BUILD21;
  advance(HOUR);
}
rollbackToThis21(7);
ok(S.PROPS.SCEMS_LIVENESS_STARTED_BUILD === 'build 1234abcd' && startRows().length === 2,
   'setup: the later build wrote its own start row and property');
onOpen({});
ok(curStarts().length === 2 && /^build [0-9a-f]{8} \| first run of this Code\.gs since another build started \d{4}-\d{2}-\d{2}[^(]* \(the spreadsheet was opened\)\. Rows of this build from before that do not count\. Liveness counts from here:/.test(newestStart21()) &&
   S.PROPS.SCEMS_LIVENESS_STARTED_BUILD === stamp,
   'at its first execution this build writes a new start row naming the interruption: ' + newestStart21().slice(0, 90));
hc21 = health();
ok(blockerLines(hc21).length === 0 && !/^BLOCKER/.test(h3()),
   'rollback of a later build to this one: no BLOCKER on HOME or in the health check (5 were reported before TR21)');
seen21 = Object.keys(watch21(40));
ok(seen21.length === 0, 'then 40 days of runs by their triggers: no BLOCKER at any check' + (seen21.length ? ' (' + seen21.join(', ') + ')' : ''));
rollbackToThis21(28);
genuine('dailyChecks');
ok(curStarts().length === 2 && /\(a call to dailyChecks\)/.test(newestStart21()) && blockerLines(health()).length === 0,
   'the later build ran across a 1st: the first scheduled run after the rollback starts the new window; no BLOCKER');
// After (b), a job whose trigger is really dead still reaches BLOCKER at the window end.
rollbackToThis21(7);
onOpen({});
advance(29 * HOUR);
ok(!healthBlocker(health(), 'dailyChecks'), 'after (b), dailyChecks dead: 29 h after the rollback, no BLOCKER yet');
advance(2 * HOUR); homeStatusLineV20_8_();
ok(healthBlocker(health(), 'dailyChecks') && homeBlocker(), 'after (b), dailyChecks dead: 31 h after the rollback, the BLOCKER (health check and HOME)');
rollbackToThis21(7);
onOpen({});
advance(2 * HOUR);
const mon21 = watch21(34, ['monthlySnapshot']);
ok(JSON.stringify(Object.keys(mon21).sort()) === '["HOME:monthlySnapshot","monthlySnapshot"]' && mon21.monthlySnapshot >= 792 - 2 && mon21.monthlySnapshot <= 792 + 24 - 2,
   'after (b), monthlySnapshot dead: its BLOCKER comes at the first check after 744 + 48 h from the rollback, and nothing else is reported: ' + JSON.stringify(mon21));
// What does not open a new window.
world();
logAt(60 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'build 1234abcd | an earlier build, before this one');
startAt(40 * HOUR);
onOpen({});
ok(curStarts().length === 1 && healthBlocker(health(), 'dailyChecks'),
   'a start row of another build older than this build\'s newest one is no interruption: the BLOCKER stands, no new start row');
world();
startAt(31 * HOUR, 'first run of this Code.gs seen (the health check)');
logAt(29 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', stamp + ' | first run of this Code.gs seen (a call to dailyChecks)');
homeStatusLineV20_8_();
ok(curStarts().length === 2 && homeBlocker() && /since liveness started/.test(blockerLines(health())[0] || ''),
   'two start rows of this build with no other build between them (overlapping first executions): the earliest counts ' +
   '(31 h ago: dailyChecks is overdue; from the later one, 29 h ago, it would not be)');
SCEMS_BUILD = THIS_BUILD21;

section('TR28 a start row of another build interrupts only when that build also ran a job by its own trigger');
// ---------------------------------------------------------------- //
// Round 5 (RV3BTR4-LIVE-1). Triggers and spreadsheet opens run the latest saved Code.gs (this build), but a web-app
// deployment pinned to another v20.8 build can still be called through google.script.run (its onOpen, or a
// scheduled job's name, which arms before it is refused) and then writes that build's start row. Before TR28 each
// such row was an interruption, this build started a new window at its next execution, and a dead trigger was never
// reported. Only a genuine trigger writes "SCHEDULED JOB COMPLETED <job> | by its trigger | <build>", and triggers
// run the latest saved code, so only such a row after it makes another build's start row an interruption.
const OTHER28 = '1234abcd';
/** A web visitor calls `fn` on the deployment pinned to the other build. */
const pinned28 = fn => { SCEMS_BUILD = OTHER28; asVisitor(); try { fn(); } catch (e) {} SCEMS_BUILD = THIS_BUILD21; asClock(); };
const otherStarts28 = () => startRows().filter(r => String(r[3]).split(' | ')[0] === 'build ' + OTHER28);
[['onOpen every 12 h', h => h % 12 === 3, () => onOpen({})],
 ['a forged dailyChecks call every 24 h', h => h % 24 === 5, () => dailyChecks({ triggerUid: 'forged' })]
].forEach(([what, when, call]) => {
  world();
  onOpen({}); CLOCK.forEach(j => genuine(j));        // this build pasted; every job completes once; dailyChecks then dies
  let at29 = null, at31 = null;
  for (let h = 1; h <= 31; h++) {
    advance(HOUR);
    if (when(h)) pinned28(call);
    if (h % 24 === 19) onOpen({});                   // staff open the spreadsheet (this build)
    if (h === 29) at29 = health();
    if (h === 31) { at31 = health(); homeStatusLineV20_8_(); }
  }
  // Round 6 TR38 (declared change): a pinned build's onOpen through google.script.run has no UI and writes no start row.
  ok((/onOpen/.test(what) ? otherStarts28().length === 0 : otherStarts28().length >= 1) && curStarts().length === 1,
     'pinned other build, ' + what + ': it writes ' + (/onOpen/.test(what) ? 'no start row (TR38: no UI)' : 'its start row(s)') +
     ' (' + otherStarts28().length + '), and this build writes no new one (its window is not restarted)');
  ok(!healthBlocker(at29, 'dailyChecks') && healthBlocker(at31, 'dailyChecks') && homeBlocker(),
     'pinned other build, ' + what + ': dailyChecks dead is reported at its window end (not at 29 h, at 31 h; health check and HOME)');
});
// The rows themselves: what the other build wrote after its start row decides.
// Round 6 TR37 (declared change): a run by hand of the other build now interrupts too (it was `false`): only a session
// of the owner runs a job without its trigger, and from the script editor or the spreadsheet that runs the saved Code.gs.
[['only a run by hand of the other build', 'dailyChecks | run by hand, not by its trigger (not counted for liveness) | build ' + OTHER28, true],
 ['a completion of the other build by its own trigger', 'dailyChecks | by its trigger | build ' + OTHER28, true]
].forEach(([what, row, interrupts]) => {
  world();
  startAt(40 * HOUR);
  logAt(20 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'build ' + OTHER28 + ' | first run of this Code.gs seen (the spreadsheet was opened)');
  logAt(19 * HOUR, 'INFO', 'SCHEDULED JOB COMPLETED', row);
  onOpen({});
  const t = health();
  ok(interrupts
     ? curStarts().length === 2 && /\| first run of this Code\.gs since another build started/.test(newestStart21()) && blockerLines(t).length === 0
     : curStarts().length === 1 && healthBlocker(t, 'dailyChecks'),
     'another build\'s start row followed by ' + what + ': ' + (interrupts
       ? 'an interruption; this build starts a new window, no BLOCKER'
       : 'no interruption; no new start row, and dailyChecks (no completion in this build\'s 40 h window) is reported'));
});
SCEMS_BUILD = THIS_BUILD21;

section('TR37 the RELEASE step-6 rollback: a later build that ran its jobs only by hand, or had them all refused');
// ---------------------------------------------------------------- //
// Round 6 (RV3BTR5-LIVE-1), probe-r6's shapes. This build is live 30 days; a later build is pasted at 14:00 and every
// scheduled run under it is either refused ("matches no trigger of this project") or run by the owner's session (the
// job runs; its row says "run by hand"); RELEASE step 6 rolls it back the next morning. Then 40 days of runs by their
// triggers, with a health check twice a day (watch21). Before TR37 only a "by its trigger" row of the later build made
// its start row an interruption, so in the run-by-hand case this build's old count went on and gave a false BLOCKER
// for jobs that did run. In the refused case the jobs really did not run: the BLOCKER stays, as RELEASE.md says.
/** This build live `xDays` (ends right after that day's runs, 07:00); the later build pasted 7 h later (14:00, its
 *  onOpen and a health check); at the next 07:00 its runs fire `how`; rolled back `rbHours` after that 07:00. */
function step6Rollback37(xDays, how, rbHours) {
  world(); day21 = 0;
  onOpen({}); CLOCK.forEach(j => genuine(j)); days21(xDays);
  advance(7 * HOUR); SCEMS_BUILD = OTHER28; asOwner(); S.UI = true; onOpen({}); asClock(); health();
  advance(17 * HOUR); day21++;
  const due = ['dailyChecks'].concat(day21 % 7 === 0 ? CLOCK.slice(1, 5) : []);
  due.forEach(j => { if (how === 'ownerSession') asOwner(); else asClock(); try { eval(j)({ triggerUid: 'uid-not-found-' + j, authMode: 'FULL' }); } catch (e) {} asClock(); });
  const yRows = doneRows().filter(r => String(r[3]).indexOf('build ' + OTHER28) >= 0).map(r => String(r[3]).split(' | ').slice(0, 2).join(' | '));
  advance(rbHours * HOUR); SCEMS_BUILD = THIS_BUILD21; asOwner(); S.UI = true; onOpen({}); asClock();
  return { due, yRows };
}
const BYHAND37 = 'run by hand, not by its trigger (not counted for liveness)';
[['Tuesday', 30, 2.5], ['Monday', 34, 3.5]].forEach(([day, xDays, rb]) => {
  let w = step6Rollback37(xDays, 'ownerSession', rb);
  ok(w.yRows.length === w.due.length && w.yRows.every(r => r.split(' | ')[1] === BYHAND37),
     'setup (' + day + ', owner session): every run under the later build wrote only "' + BYHAND37 + '" (' + w.due.join(', ') + ')');
  const t = health();
  ok(curStarts().length === 2 && /\| first run of this Code\.gs since another build started/.test(newestStart21()) && blockerLines(t).length === 0 && !/^BLOCKER/.test(h3()),
     day + ' rollback, the later build ran its jobs by hand: it was an interruption; this build starts a new window, no BLOCKER (before TR37: ' +
     (day === 'Monday' ? 'dailyChecks and the four weekly jobs' : 'dailyChecks') + ' reported though they ran)');
  const seen = Object.keys(watch21(40));
  ok(seen.length === 0, day + ' rollback, run by hand: then 40 days of runs by their triggers, no BLOCKER at any check' + (seen.length ? ' (' + seen.join(', ') + ')' : ''));

  w = step6Rollback37(xDays, 'refused', rb);
  ok(w.yRows.length === 0 && curStarts().length === 1, 'setup (' + day + ', refused): the later build completed no job; this build writes no new start row');
  const seen2 = watch21(40);
  const want = (day === 'Monday' ? ['dailyChecks'].concat(CLOCK.slice(1, 5)) : ['dailyChecks']);
  const keys = Object.keys(seen2).filter(k => !/^HOME:/.test(k)).sort();
  ok(JSON.stringify(keys) === JSON.stringify(want.slice().sort()) && blockerLines(health()).length === 0 && !/^BLOCKER/.test(h3()),
     day + ' rollback, every run under the later build refused: the jobs it did not run are reported (' + keys.join(', ') +
     '), as RELEASE.md says, and none is left once this build\'s triggers have run them again: ' + JSON.stringify(seen2));
});
SCEMS_BUILD = THIS_BUILD21;

section('TR29 after an interruption, only a start row of this build starts its window');
// ---------------------------------------------------------------- //
// Round 5 (RV3BTR4-LIVE-2). A run of this build still going when a later build is pasted finishes with this build's
// code, so its "by its trigger | <this build>" row lands below the later build's start row. When the later build is
// rolled back to this one, that stale row used to count as this build's window: no new start row was written, and
// every job was measured from it (a false BLOCKER, with the advice to roll back).
/** This build live 30 days; a later build pasted (its first execution writes its start row) while this build's
 *  `job` run is still going; that run then finishes; the later build runs its jobs by their triggers for 7 days;
 *  then it is rolled back to this build. */
function straddle29(job) {
  world(); day21 = 0;
  onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  SCEMS_BUILD = OTHER28; advance(HOUR); onOpen({});
  advance(2 * 60000);
  logAt(0, 'INFO', 'SCHEDULED JOB COMPLETED', job + ' | by its trigger | ' + stamp);   // this build's run finishes
  CLOCK.forEach(j => genuine(j)); days21(7);
  SCEMS_BUILD = THIS_BUILD21; advance(HOUR);
}
['supervisorDigest', 'dailyChecks'].forEach(job => {
  straddle29(job);
  const t = health();                                   // the first execution after the rollback
  ok(blockerLines(t).length === 0 && curStarts().length === 2 &&
     /\| first run of this Code\.gs since another build started .*\(the health check\)\. Rows of this build from before that do not count\./.test(newestStart21()),
     'this build\'s ' + job + ' row below the later build\'s start row: at the rollback, no BLOCKER, and the first execution writes a new start row');
  homeStatusLineV20_8_();
  const seen = Object.keys(watch21(40));
  ok(!/^BLOCKER/.test(h3()) && seen.length === 0, 'then 40 days of runs by their triggers: no BLOCKER at any check' + (seen.length ? ' (' + seen.join(', ') + ')' : ''));
});
straddle29('supervisorDigest');
health();
advance(29 * HOUR);
ok(!healthBlocker(health(), 'dailyChecks'), 'after the straddle, dailyChecks dead: 29 h after the rollback, no BLOCKER yet');
advance(2 * HOUR); homeStatusLineV20_8_();
ok(healthBlocker(health(), 'dailyChecks') && homeBlocker(), 'after the straddle, dailyChecks dead: 31 h after the rollback, the BLOCKER (health check and HOME)');
SCEMS_BUILD = THIS_BUILD21;

section('TR30 restartLivenessAfterRollbackV20_8 rewrites the HOME status line, and only that line');
// ---------------------------------------------------------------- //
// Round 5 (RV3BTR4-LIVE-4). An onOpen of the re-pasted code (a sheet reload) can put the false BLOCKER on HOME before
// the operator runs the restart; the restart used to leave it there until the next HOME refresh.
sameBuildRepaste21();
onOpen({});
const before30 = h3();
S.SHEETS.HOME.g[2][6] = 'sentinel G3'; S.SHEETS.HOME.g[2][10] = 'sentinel K3';
(S.SHEETS.HOME.g[5] = S.SHEETS.HOME.g[5] || [])[1] = 'sentinel B6';
setH3(before30.replace(/LAST FORM RECEIVED : .*$/, 'LAST FORM RECEIVED : 11/30 09:15 AM'));
const home30 = JSON.stringify(S.SHEETS.HOME.g.map((r, i) => (r || []).map((v, k) => (i === 2 && k === 7 ? '(H3)' : v))));
const log30 = LOG().length;
asOwner();
const msg30 = String(restartLivenessAfterRollbackV20_8());
asClock();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks/.test(before30), 'setup: an onOpen of the re-pasted code put the BLOCKER on HOME');
ok(!/^BLOCKER/.test(h3()) && /LAST FORM RECEIVED : 11\/30 09:15 AM$/.test(h3()) && /^DELIVERY : /.test(h3()),
   'after the restart the HOME status line has no BLOCKER and keeps its LAST FORM RECEIVED text: ' + h3().slice(0, 60));
ok(JSON.stringify(S.SHEETS.HOME.g.map((r, i) => (r || []).map((v, k) => (i === 2 && k === 7 ? '(H3)' : v)))) === home30 &&
   LOG().length === log30 + 1,
   'nothing else on HOME changed, and 18 SYSTEM LOG has only the one start row more');
ok(/The HOME status line was rewritten from it \(that line only\)\. No trigger was changed\.$/.test(msg30),
   'its message says the HOME status line was rewritten, and still ends "No trigger was changed."');

section('TR38 a web app left on another v20.8 version does not rewrite the HOME status line');
// ---------------------------------------------------------------- //
// Round 6 (RV3BTR5-LIVE-2), probe-homehide's shapes. Build Y ran 30 days by its triggers; this build is pasted on a
// Wednesday at 14:00 and its dailyChecks never fires; the web app is left on Y (RELEASE step 4 not done), and a visitor
// calls it every morning at 08:55, a few minutes before staff open the spreadsheet at 09:00 (one 10-minute window: the
// HOME refresh key is shared). Before TR38, from the Monday (Y saw this build's Monday runs, took it as a rollback and
// started a fresh window of its own) Y's onOpen, or a refused call to Y's dailyChecks, wrote HOME clean, and the 09:00
// open skipped its refresh: HOME hid this build's dead dailyChecks on Monday and Tuesday.
const DAYS38 = ['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue'];
/** Y live 30 days, this build pasted at 14:00 (opened), dailyChecks dead; for 13 days, each 08:55 the visitor `call`s
 *  Y, then HOME is read (`before`), then staff open this build at 09:00 and HOME is read again (`after`). */
function homehide38(call) {
  world(); day21 = 0;
  SCEMS_BUILD = OTHER28; onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  advance(7 * HOUR); SCEMS_BUILD = THIS_BUILD21; onOpen({});
  const seen = [];
  for (let h = 1; h <= 13 * 24; h++) {
    advance(HOUR);
    const hod = (14 + h) % 24, day = DAYS38[Math.floor((14 + h) / 24) % 7];
    if (day === 'Mon' && hod >= 5 && hod <= 8) genuine(['systemHeartbeat', 'weeklyRollup', 'weeklyRollup', 'traineeStatusCards'][hod - 5]);
    if (hod === 9) {
      pinned28(call);
      const before = /^BLOCKER/.test(h3());
      onOpen({});
      seen.push(day + (before ? ' B' : ' -') + (/^BLOCKER/.test(h3()) ? 'B' : '-'));
      if (day === 'Mon') genuine('supervisorDigest');
    }
  }
  return seen;
}
[['onOpen', () => onOpen({})], ['a refused dailyChecks call', () => dailyChecks({ triggerUid: 'forged' })]].forEach(([what, call]) => {
  const seen = homehide38(call);
  // The window ended Thursday 20:00: from Friday every 09:00 open shows the BLOCKER, and from Saturday HOME is never
  // clean, not even just before the open (on Friday before the open, nothing had refreshed HOME since Thursday 09:00).
  ok(seen.length === 13 && seen.slice(1).every(x => /B$/.test(x)) && seen.slice(2).every(x => / BB$/.test(x)),
     'web app left on Y, the visitor calls Y\'s ' + what + ' at 08:55: HOME shows this build\'s dead dailyChecks at every open from Friday ' +
     'and is never clean from Saturday (before TR38 Monday and Tuesday were clean): ' + seen.join(', '));
});
{ // the guard leaves a fresh paste alone: this build pasted over Y, whose triggers ran; every run of this build refused
  world(); day21 = 0;
  SCEMS_BUILD = OTHER28; onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  SCEMS_BUILD = THIS_BUILD21; advance(7 * HOUR);
  advance(17 * HOUR); refusedRun('dailyChecks'); advance(24 * HOUR); refusedRun('dailyChecks');
  const at24 = homeBlocker();
  advance(24 * HOUR); refusedRun('dailyChecks');
  ok(!at24 && homeBlocker() && healthBlocker(health(), 'dailyChecks'),
     'a fresh paste over a build that ran its triggers, every run refused: the refused run at T1 + 48 h still puts the BLOCKER on HOME (as in TR13)');
}
// Round 6b TR42 (RVTR6-LIVE-1, probe-byhand-pinned's shape). The owner runs one of this build's jobs by hand before
// this build's triggers complete one (its dailyChecks is dead). The web app is left on Y. Y's scan takes that row as a
// rollback (TR37), so Y's next execution, a visitor's refused call, starts a fresh count of its own; the guard counted
// only "by its trigger" rows, found Y's own as the newest, and let Y write HOME clean from that fresh count.
/** Y live 30 days; this build pasted Wednesday 14:00 (opened), dailyChecks dead; `byHand` run by the owner as this
 *  build on Thursday 10:00 (or nothing); Friday 08:00 staff open this build, 08:05 a visitor calls Y's dailyChecks. */
function byHand42(byHand) {
  world(); day21 = 0;
  SCEMS_BUILD = OTHER28; onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  advance(7 * HOUR); SCEMS_BUILD = THIS_BUILD21; onOpen({});
  advance(20 * HOUR);
  if (byHand) { asOwner(); eval(byHand)({}); asClock(); }
  advance(22 * HOUR); onOpen({});
  const opened = homeBlocker();
  advance(5 * 60000); pinned28(() => dailyChecks({ triggerUid: 'forged' }));
  return { opened, after: homeBlocker() };
}
const yStarts42 = () => startRows().filter(r => String(r[3]).split(' | ')[0] === 'build ' + OTHER28);
{
  const r = byHand42('systemHeartbeat');
  const hand = doneRows().filter(x => String(x[3]).indexOf('systemHeartbeat | ' + BYHAND37 + ' | ' + stamp) === 0);
  ok(hand.length === 1 && yStarts42().length === 2 && r.opened,
     'setup: the owner ran systemHeartbeat by hand as this build; Y took it as a rollback and started a fresh count at the visitor\'s call; the 08:00 open showed the BLOCKER');
  ok(r.after, 'TR42: a run by hand of this build, then a visitor\'s refused call to Y: HOME keeps this build\'s dailyChecks BLOCKER (before TR42 Y wrote it clean from its fresh count)');
  ok(triggersRunAnotherBuildV20_8_('build ' + OTHER28) === true && triggersRunAnotherBuildV20_8_(stamp) === false,
     'TR42: the guard is true for Y (this build\'s run by hand counts as this build running) and false for this build (its own run by hand is passed over)');
  SCEMS_BUILD = OTHER28; asOwner(); systemHeartbeat({}); asClock(); SCEMS_BUILD = THIS_BUILD21;
  ok(doneRows().slice(-1)[0][3].indexOf('build ' + OTHER28) > 0 && triggersRunAnotherBuildV20_8_('build ' + OTHER28) === true,
     'TR42: the owner then runs a job by hand through Y: Y\'s own run-by-hand row is passed over, and the guard stays true for Y');
  const c = byHand42('');
  ok(c.opened && c.after && yStarts42().length === 1, 'control, no run by hand: Y starts no fresh count, and HOME shows the BLOCKER after Y\'s refused call (as TR38)');
}
// Round 6b TR43 (RVTR6-LIVE-2, probe-straddle-home's shape): the fresh-paste case above, with a run of Y's dailyChecks
// still going when this build is pasted. This build's first execution (the reload in RELEASE step 1) writes its start
// row; Y's run then finishes with Y's code, so its "by its trigger" row lands after that start row. The guard took that
// row for Y's triggers running after this build, and none of this build's refused runs refreshed HOME.
function straddle43(straddle) {
  world(); day21 = 0;
  SCEMS_BUILD = OTHER28; onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  SCEMS_BUILD = THIS_BUILD21; advance(7 * HOUR);
  onOpen({});
  if (straddle) { advance(60000); SCEMS_BUILD = OTHER28; scheduledJobDoneV20_8_('dailyChecks', { triggerUid: uidOf('dailyChecks'), authMode: 'FULL' }); SCEMS_BUILD = THIS_BUILD21; }
  const guard = triggersRunAnotherBuildV20_8_(stamp), seen = [];
  const last = LOG().filter(r => r[2] === 'SCHEDULED JOB COMPLETED' || r[2] === 'SCHEDULED JOB LIVENESS STARTED').slice(-2)
    .map(r => r[2] + ' ' + String(r[3]).split(' | ')[r[2] === 'SCHEDULED JOB COMPLETED' ? 2 : 0]);
  advance(17 * HOUR); refusedRun('dailyChecks'); seen.push(homeBlocker());
  advance(24 * HOUR); refusedRun('dailyChecks'); seen.push(homeBlocker());
  advance(24 * HOUR); refusedRun('dailyChecks'); seen.push(homeBlocker());
  return { guard, seen, last };
}
{
  const r = straddle43(true);
  ok(r.last[0] === 'SCHEDULED JOB LIVENESS STARTED ' + stamp && r.last[1] === 'SCHEDULED JOB COMPLETED build ' + OTHER28,
     'setup: Y\'s straddling dailyChecks completion row is the newest, after this build\'s start row');
  ok(r.guard === false, 'TR43: the straddle leaves the guard false for this build (Y has no start row newer than this build\'s)');
  ok(r.seen[2] && healthBlocker(health(), 'dailyChecks'),
     'TR43: a fresh paste with a straddling run of Y, every run refused: the refused run at T1 + 48 h still puts the BLOCKER on HOME (before TR43 HOME stayed clean)');
  const c = straddle43(false);
  ok(c.guard === false && c.seen[2] && JSON.stringify(c.seen) === JSON.stringify(r.seen), 'control, no straddle: the same HOME at each refused run (' + c.seen.join(', ') + ')');
}
{ // TR43: the corner TR42 opened. This build's triggers all refused, the web app on Y, which never re-armed: the owner
  // runs a job by hand through Y. Y's run-by-hand row is the newest, but Y's only start row is older than this build's.
  world(); day21 = 0;
  SCEMS_BUILD = OTHER28; onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  SCEMS_BUILD = THIS_BUILD21; advance(7 * HOUR);
  advance(17 * HOUR); refusedRun('dailyChecks');
  SCEMS_BUILD = OTHER28; asOwner(); systemHeartbeat({}); asClock(); SCEMS_BUILD = THIS_BUILD21;
  advance(24 * HOUR); refusedRun('dailyChecks'); advance(24 * HOUR); refusedRun('dailyChecks');
  ok(doneRows().slice(-1)[0][3].indexOf(BYHAND37 + ' | build ' + OTHER28) > 0 && yStarts42().length === 1 &&
     triggersRunAnotherBuildV20_8_(stamp) === false && homeBlocker(),
     'TR43: the owner runs a job by hand through the pinned Y after a fresh paste: the guard stays false for this build, and its refused run at T1 + 48 h puts the BLOCKER on HOME');
}
// Round 6c TR47 (RVTR41-LIVE-1, probe-guard2 A1 and probe-rb-pinned's shape). RELEASE step 6: Y is pasted over this
// build and every run of Y is refused; the same day the operator rolls back to this build and leaves the web app on Y
// (step 4 skipped). This build writes no new start row (TR28 passes over Y's, which has no completion), so after TR43
// the guard asked as Y needed a start row of this build newer than Y's and stayed false: each forged call to Y wrote
// HOME from Y's stale count, which shows the dailyChecks BLOCKER while this build is healthy.
function rollback47() {
  world(); day21 = 0;
  SCEMS_BUILD = THIS_BUILD21; onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  advance(6 * HOUR); SCEMS_BUILD = OTHER28; asOwner(); onOpen({}); asClock();   // Y pasted and opened: its start row
  advance(18 * HOUR); refusedRun('dailyChecks');                                 // Y's dailyChecks, refused
  advance(HOUR); SCEMS_BUILD = THIS_BUILD21;                                      // rolled back to this build, web app on Y
  const before = triggersRunAnotherBuildV20_8_('build ' + OTHER28);
  advance(23 * HOUR); genuine('dailyChecks'); advance(HOUR); onOpen({});
  const opened = homeBlocker();
  advance(15 * 60000); pinned28(() => dailyChecks({ triggerUid: 'forged' }));
  return { before, opened, after: homeBlocker(), starts: curStarts().length, y: otherStarts28().length };
}
{
  const r = rollback47();
  ok(r.starts === 1 && r.y === 1 && r.before === false && !r.opened,
     'setup: one start row each, Y\'s newer; before this build completes a job after the rollback the guard is false for Y (the window RELEASE names); this build\'s open shows HOME clean');
  ok(triggersRunAnotherBuildV20_8_('build ' + OTHER28) === true && triggersRunAnotherBuildV20_8_(stamp) === false,
     'TR47: once this build\'s trigger has completed a job after the rollback, the guard is true for Y and false for this build');
  ok(!r.after && !healthBlocker(health(), 'dailyChecks'),
     'TR47: a visitor\'s refused call to Y then leaves HOME to this build: no dailyChecks BLOCKER from Y\'s stale count (before TR47 it was written)');
  advance(HOUR); asOwner(); systemHeartbeat({}); asClock();
  ok(doneRows().slice(-1)[0][3].indexOf(BYHAND37 + ' | ' + stamp) > 0 && triggersRunAnotherBuildV20_8_('build ' + OTHER28) === true,
     'TR47: the owner then runs one of this build\'s jobs by hand: the guard stays true for Y (this build\'s trigger row below that row still counts)');
}
{ // TR47 counts a trigger row only: the owner's run by hand through the pinned Y an hour after this build's start row
  // (a fresh paste whose runs are refused) still leaves the guard false for this build, as TR43 made it
  world(); day21 = 0;
  SCEMS_BUILD = OTHER28; onOpen({}); CLOCK.forEach(j => genuine(j)); days21(30);
  SCEMS_BUILD = THIS_BUILD21; advance(7 * HOUR);
  advance(17 * HOUR); refusedRun('dailyChecks');
  advance(HOUR); SCEMS_BUILD = OTHER28; asOwner(); systemHeartbeat({}); asClock(); SCEMS_BUILD = THIS_BUILD21;
  ok(doneRows().slice(-1)[0][3].indexOf(BYHAND37 + ' | build ' + OTHER28) > 0 && triggersRunAnotherBuildV20_8_(stamp) === false,
     'TR47: a run by hand through the pinned Y an hour after this build\'s start row does not make the guard true for this build');
}
SCEMS_BUILD = THIS_BUILD21;

section('TR39 the restart and the refusal de-dup act only on a row that reached 18 SYSTEM LOG');
// ---------------------------------------------------------------- //
// Round 6 (RV3BTR5-LIVE-3, LIVE-4). systemLog_ returns false when the row went to Logger instead (TR33). The restart
// ignored it: it said the row was written, set the property and rewrote HOME. The clock-refusal de-dup set its
// 10-minute key and returned true (so HOME was refreshed) though no row was written, and the next row that did reach
// 18 then counted calls "within 10 minutes of the previous row", a row that does not exist.
/** 18 SYSTEM LOG's row writes (5 columns) throw while `on()` is true. */
const failingLog39 = on => {
  const sh = S.SHEETS[TAB.LOG], gr = sh.getRange.bind(sh);
  sh.getRange = function (r, c, nr, nc) { const a = gr(r, c, nr, nc); if (nc === 5 && on()) a.setValues = () => { throw new Error('synthetic write failure'); }; return a; };
};
{
  sameBuildRepaste21();
  onOpen({});
  const before = h3();
  let failing = true; failingLog39(() => failing);
  const log0 = LOG().length, prop0 = S.PROPS.SCEMS_LIVENESS_STARTED_BUILD;
  S.PROPS.SCEMS_LIVENESS_STARTED_BUILD = 'build 0000aaaa';            // as a rollback leaves it: another build's stamp
  asOwner(); const msg = String(restartLivenessAfterRollbackV20_8()); asClock();
  ok(msg === 'LIVENESS NOT RESTARTED : the row could not be written to ' + TAB.LOG + '. Nothing was changed.' &&
     LOG().length === log0 && S.PROPS.SCEMS_LIVENESS_STARTED_BUILD === 'build 0000aaaa' && h3() === before && /^BLOCKER/.test(before),
     'the restart row cannot be written: it says so, sets no property and leaves the HOME BLOCKER (before TR39: "One INFO ... row was written", property set, HOME rewritten)');
  failing = false; S.PROPS.SCEMS_LIVENESS_STARTED_BUILD = prop0;
  asOwner(); const msg2 = String(restartLivenessAfterRollbackV20_8()); asClock();
  ok(/^LIVENESS RESTARTED : /.test(msg2) && LOG().length === log0 + 1 && !/^BLOCKER/.test(h3()),
     'control: once 18 SYSTEM LOG takes the row again, the restart writes it and clears HOME');
}
{
  world();
  let failing = true; failingLog39(() => failing);
  setH3('MARK39   |   LAST FORM RECEIVED : 12/01 9:00 AM');
  asVisitor(); dailyChecks({ triggerUid: 'f1' });                    // the row cannot be written
  ok(refusalRows().length === 0 && h3() === 'MARK39   |   LAST FORM RECEIVED : 12/01 9:00 AM' &&
     !('SCEMS_CLOCK_CALL_REFUSED_dailyChecks' in CACHE) && logClockCallRefusedV20_8_('weeklyRollup', 'synthetic') === false,
     'a refused call whose row cannot be written: no 10-minute key, HOME not refreshed, and it returns false (before TR39: keyed, true)');
  failing = false;                                                  // moments later (the cache is not cleared)
  asVisitor(); dailyChecks({ triggerUid: 'f2' });
  const rows = refusalRows();
  ok(rows.length === 1 && /further refused calls to dailyChecks in the next 10 minutes are counted on the next row/.test(String(rows[0][3])) &&
     !/came within 10 minutes of the previous row/.test(String(rows[0][3])) && 'SCEMS_CLOCK_CALL_REFUSED_dailyChecks' in CACHE,
     'the next refused call, moments later with 18 writable again: its row is written, as a first row, and keyed (before TR39 it was only counted, after a row that does not exist)');
  asClock();
}

// ---------------------------------------------------------------- //
section('TR26 the health check and the matrix preview say what they may write');
// ---------------------------------------------------------------- //
// Round 4 (RV3BTR3-OPS-4): the first execution of a build can be either of them, and it writes the liveness start row
// and the script property; their texts said "read only" / "NOTHING IS CHANGED" without the exception. Wording only.
const EXC26 = 'except one liveness start row and one script property (SCEMS_LIVENESS_STARTED_BUILD) per build';
world();
const hc26 = health();
ok(hc26.split('\n')[0] === 'SCEMS HEALTH CHECK — ' + buildLabelV20_8_() + ' — read only, ' + EXC26 && curStarts().length === 1,
   'the health check header: "' + hc26.split('\n')[0].replace(/build [0-9a-f]{8}/, 'build <b>') + '"');
world();
asOwner(); const pv26 = String(previewSkillMatrixRebuildV20_8()); asClock();
const pvl26 = pv26.split('\n');
ok(pvl26[0] === 'SKILL MATRIX REBUILD PREVIEW — ' + SCEMS_VERSION + ' — READ ONLY, NOTHING IS CHANGED ' + EXC26 && curStarts().length === 1,
   'the matrix preview header: "' + pvl26[0] + '"');

F.done();
