// SCEMS v20.8 — a scheduled job that refuses its own trigger is not silent.
//
// Every clock job (dailyChecks, weeklyRollup, traineeStatusCards,
// supervisorDigest, systemHeartbeat, monthlySnapshot) runs only when its event
// carries the triggerUid of one of this project's triggers for that job. If
// that check ever fails for a real time-driven trigger, every scheduled run is
// refused, the heartbeat included. The refusal used to leave only a WARN row
// nothing reads. Now an event that carried a triggerUid (it looks like a real
// trigger) writes an ERROR "CLOCK JOB REFUSED" row naming the job, and the
// health check and the HOME status line report it as a BLOCKER with the advice.
// The advice is to roll back to the previous Code.gs and report it: recreating
// the triggers (repairAllTriggersNow) is a setup action and does not fix a
// trigger-identity mismatch in the code, so it is no longer suggested.
// The triggerUid check itself is unchanged and no mail is sent. Synthetic data.
//   node test/tracker-clock-refusal.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, tab } = F;
F.install();
eval(F.code());

const OWNER = 'owner@example.org';
const CLOCK = ['dailyChecks', 'weeklyRollup', 'traineeStatusCards', 'supervisorDigest', 'systemHeartbeat', 'monthlySnapshot'];
let TRIGGERS = [];
ScriptApp.getProjectTriggers = () => TRIGGERS;
ScriptApp.newTrigger = () => { throw new Error('no trigger may be created'); };
const trig = (uid, handler) => ({ getUniqueId: () => uid, getHandlerFunction: () => handler, getTriggerSourceId: () => '' });
const LOG = () => S.SHEETS[TAB.LOG].g.slice(4).filter(r => r && r[2]);
const refusals = () => LOG().filter(r => r[2] === 'CLOCK JOB REFUSED');
const ADVICE = /Roll back to the previous Code\.gs \(see the release notes\) and report it/;
function world() {
  F.reset();
  tab(TAB.LOG, F.PROD_HEADERS['18 SYSTEM LOG'], []);
  tab('HOME', null, [], 1);
  S.ACTIVE = ''; S.EFFECTIVE = OWNER; S.UI = false;          // a time-driven run: no user named, no spreadsheet UI
  TRIGGERS = CLOCK.map((h, i) => trig('uid-' + i, h));
}

// ---------------------------------------------------------------- //
section('C3  a clock job refused while its event carried a trigger id is logged as an ERROR');
// ---------------------------------------------------------------- //
CLOCK.forEach(job => {
  world();
  TRIGGERS = TRIGGERS.filter(t => t.getHandlerFunction() !== job);    // its own trigger is gone (or re-created with a new id)
  const out = eval(job)({ triggerUid: 'uid-stale', authMode: 'FULL' });
  const rows = refusals();
  ok(/^REFUSED/.test(String(out)) && rows.length === 1 && rows[0][1] === 'ERROR' && String(rows[0][3]).split(' | ')[0] === job &&
     ADVICE.test(rows[0][3]) && !/repairAllTriggersNow/.test(rows[0][3]),
     job + ': refused, and one ERROR "CLOCK JOB REFUSED" row names the job and the advice (roll back and report, not repairAllTriggersNow)');
  ok(S.SENT.length === 0, job + ': the refusal sends no mail');
});

world();
dailyChecks({ triggerUid: 'uid-' + CLOCK.indexOf('weeklyRollup'), authMode: 'FULL' });
ok(refusals().length === 1, 'another job\'s trigger id is refused and logged the same way (the triggerUid check is not relaxed)');

world();
dailyChecks();
dailyChecks({});
dailyChecks({ triggerUid: '' });
ok(refusals().length === 0 && LOG().some(r => r[2] === 'EDITOR-ONLY ACTION REFUSED'),
   'a call with no trigger id (no event, an empty one) is refused as before, with no ERROR row');

// ---------------------------------------------------------------- //
section('C3  the health check and the HOME status line report it as a BLOCKER');
// ---------------------------------------------------------------- //
world();
systemHeartbeat({ triggerUid: 'uid-stale', authMode: 'FULL' });
S.ACTIVE = OWNER; S.EFFECTIVE = OWNER;                        // the owner opens the editor afterwards
const hc = healthCheckV20_2();
const block = hc.split('\n').filter(l => /^BLOCKER/.test(l) && /systemHeartbeat/.test(l));
ok(block.length === 1 && /refused/i.test(block[0]), 'healthCheckV20_2 lists a BLOCKER naming systemHeartbeat: ' + (block[0] || '(none)'));
ok(ADVICE.test(block[0] || '') && !/repairAllTriggersNow/.test(block[0] || '') &&
   !/^\s+run: repairAllTriggersNow\(\)/.test((hc.split(block[0] || '\u0000')[1] || '').split('\n')[1] || ''),
   'and gives the advice: roll back to the previous Code.gs and report it (no repairAllTriggersNow() line under it)');
homeStatusLineV20_8_();
const h3 = String((S.SHEETS.HOME.g[2] || [])[7] || '');
ok(/^BLOCKER : SCHEDULED JOB REFUSED ITS TRIGGER \(systemHeartbeat\)/.test(h3) && ADVICE.test(h3) && !/repairAllTriggersNow/.test(h3) &&
   /DELIVERY : TEST MODE/.test(h3) && /LAST FORM RECEIVED/.test(h3),
   'the HOME status line leads with the BLOCKER, the job and the advice, and keeps the delivery mode: ' + h3);
ok(S.SENT.length === 0, 'reporting it sends no mail');

world();
S.SHEETS[TAB.LOG].g.push([new Date(Date.now() - 72 * 3600000), 'ERROR', 'CLOCK JOB REFUSED', 'dailyChecks | old', '(unknown)']);
S.ACTIVE = OWNER; S.EFFECTIVE = OWNER;
ok(!/CLOCK|dailyChecks.*refused/i.test(healthCheckV20_2().split('\n').filter(l => /^BLOCKER/.test(l)).join('\n')),
   'a refusal older than 48 hours is not reported');
homeStatusLineV20_8_();
ok(/^DELIVERY : TEST MODE/.test(String(S.SHEETS.HOME.g[2][7])), 'and the HOME line is the ordinary one');

F.done();
