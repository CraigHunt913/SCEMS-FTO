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
  ok(!threw && d.length === 1 && d[0][1] === 'INFO' && d[0][3] === job + ' | by its trigger',
     job + ': fired by its trigger, it completes and writes "SCHEDULED JOB COMPLETED ' + job + ' | by its trigger"' + (threw ? ' (threw ' + threw + ')' : ''));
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
logAt(72 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'synthetic start, three days ago');
homeStatusLineV20_8_();
hc = health();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks\) : /.test(h3()) && /DELIVERY : TEST MODE/.test(h3()),
   'dailyChecks never completed in the 3 days since liveness started: the HOME line leads with the BLOCKER: ' + h3().slice(0, 70));
ok(blockerLines(hc).length === 1 && /Scheduled job dailyChecks has not completed from its own trigger within its interval \(every 24 h, plus 6 h margin\): no completion since liveness started/.test(blockerLines(hc)[0]),
   'and the health check has one BLOCKER for it (the weekly and monthly jobs are still inside their windows)');
// Last completion 31 h ago, then 20 h ago.
world();
logAt(72 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'synthetic');
logAt(31 * HOUR, 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger');
homeStatusLineV20_8_();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks\)/.test(h3()), 'last completed by its trigger 31 hours ago: BLOCKER');
logAt(20 * HOUR, 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger');
homeStatusLineV20_8_();
ok(!/^BLOCKER/.test(h3()) && blockerLines(health()).length === 0, 'last completed by its trigger 20 hours ago: no BLOCKER');
// Only a run by hand.
world();
logAt(72 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'synthetic');
logAt(2 * HOUR, 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | run by hand, not by its trigger (not counted for liveness)');
homeStatusLineV20_8_();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(dailyChecks\)/.test(h3()), 'a run by hand 2 hours ago does not count: still a BLOCKER');
// The weekly jobs, 10 days after the start.
world();
logAt(240 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'synthetic');
logAt(1 * HOUR, 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger');
homeStatusLineV20_8_();
ok(/^BLOCKER : SCHEDULED JOB NOT COMPLETING \(systemHeartbeat, weeklyRollup, traineeStatusCards, supervisorDigest\)/.test(h3()),
   'ten days on, the four weekly jobs that never completed are overdue; dailyChecks and monthlySnapshot are not: ' + h3().slice(0, 110));
// Many refusals, every job healthy.
world();
logAt(240 * HOUR, 'INFO', 'SCHEDULED JOB LIVENESS STARTED', 'synthetic');
CLOCK.forEach(j => logAt(2 * HOUR, 'INFO', 'SCHEDULED JOB COMPLETED', j + ' | by its trigger'));
asVisitor();
for (let i = 0; i < 30; i++) CLOCK.forEach(j => eval(j)({ triggerUid: 'forged-' + i }));
asClock();
homeStatusLineV20_8_();
hc = health();
ok(ACC().filter(r => r[accCol('AUTHORIZED')] === 'NO').length === 180 && !/^BLOCKER/.test(h3()) && blockerLines(hc).length === 0,
   '180 refused calls to all six jobs, every job completing: no BLOCKER on HOME or in the health check');
ok(hc.split('\n').some(l => /^INFO  180 call\(s\) to scheduled jobs were refused/.test(l)), 'the health check lists the 180 refusals as INFO');
// A fresh book: the start row, once; the health check stays read-only.
world();
const before = LOG().length;
const hcFresh = health();
ok(LOG().length === before && blockerLines(hcFresh).length === 0 &&
   hcFresh.split('\n').some(l => /^INFO  Scheduled-job liveness has not started yet/.test(l)),
   'a book with no completion row: the read-only health check writes nothing and reports no BLOCKER (INFO: not started)');
homeStatusLineV20_8_(); homeStatusLineV20_8_();
ok(startRows().length === 1 && !/^BLOCKER/.test(h3()),
   'the HOME status line writes the liveness start row once, and no BLOCKER before any job had its chance');
ok(S.SENT.length === 0, 'none of this sends mail');

F.done();
