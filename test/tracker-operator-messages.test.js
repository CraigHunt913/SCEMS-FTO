// SCEMS v20.8 — operator messages name functions an operator can run.
//
// Apps Script hides a function whose name ends in "_" from the editor's Run
// dropdown, and google.script.run cannot call it. A message that tells staff to
// "run refreshAnalyticsV20_1_()" therefore sends them looking for something they
// cannot pick. These tests produce each such message by running the code that
// writes it, then check every name(...) the message mentions: it must exist
// and be public. Synthetic data only; nothing is sent anywhere.
//   node test/tracker-operator-messages.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, tab } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

/** Every name(...) a message mentions, split into private ones and ones that do not exist. */
function namesIn(text) {
  // a call as an operator would type it: name() or name("argument")
  const names = [...new Set((String(text).match(/\b[A-Za-z][A-Za-z0-9_]*(?=\((?:\)|["']))/g) || []))];
  const exists = n => { try { return eval('typeof ' + n) === 'function'; } catch (e) { return false; } };
  return { names, private: names.filter(n => /_$/.test(n)), missing: names.filter(n => !exists(n)) };
}
function check(label, text, mustName) {
  const n = namesIn(text);
  ok(n.names.indexOf(mustName) >= 0 && !n.private.length && !n.missing.length,
     label + ' names ' + mustName + '() and no private or missing function' +
     (n.private.length || n.missing.length ? '   private: ' + n.private.join(', ') + ' missing: ' + n.missing.join(', ') : ''));
}

// ---------------------------------------------------------------- //
section('C2  messages that tell an operator to run something');
// ---------------------------------------------------------------- //
F.reset();
tab(TAB.ANALYTICS, null, [], 1);
const realCompute = computeAnalyticsV20_1_;
computeAnalyticsV20_1_ = () => ({ values: { domainAvgs: [{ domain: 'Assessment', avg: 3, n: 2 }], statusCounts: null },
  problems: [], activeCount: 0 });
const va = verifyAnalyticsV20_1();
ok(/mismatch/.test(va), 'verifyAnalyticsV20_1 reports a mismatch');
check('its remedy', va.split('\n').filter(l => /mismatch\(es\)/.test(l)).join('\n'), 'refreshAnalyticsV20_1');
computeAnalyticsV20_1_ = realCompute;

F.reset();
tab(TAB.SKILL_VALIDATION, F.PROD_HEADERS[TAB.SKILL_VALIDATION], []);
SpreadsheetApp.BorderStyle = { SOLID_MEDIUM: 'SOLID_MEDIUM' };
SpreadsheetApp.newConditionalFormatRule = () => { const b = { whenCellNotEmpty: () => b, setBackground: () => b,
  setFontColor: () => b, setBold: () => b, setRanges: () => b, build: () => ({}) }; return b; };
F.FakeSheet.prototype.setColumnWidth = function () { return this; };
F.FakeSheet.prototype.setConditionalFormatRules = function () { return this; };
const qr = setupQueueReviewV20();
ok(/REVIEW column added/.test(qr), 'setupQueueReviewV20 adds the REVIEW column');
check('its next step', qr, 'runSkillAuditV20');

F.reset();
const ds = deploymentStatusV20_2();
ok(/Matrix\s+: 0 row/.test(ds), 'deploymentStatusV20_2 reports an empty skill matrix');
check('every "run" line of the deployment status', ds.split('\n').filter(l => /run /.test(l)).join('\n'), 'rebuildSkillMatrix');

// The queue sweep refuses a mass cancellation and mails the Division Chief.
F.reset();
const g = [[], [], [], []], open = {}, rows = [];
for (let i = 0; i < 40; i++) {
  const row = new Array(13).fill(''); row[1] = 'Syn Trainee ' + i; row[2] = 'SK-' + i; row[11] = 'OPEN';
  rows.push(row); g.push(row.slice()); open['Syn Trainee ' + i + '||SK-' + i] = i + 5;
}
const ready = {}; for (let i = 0; i < 28; i++) ready['Syn Trainee ' + i + '||SK-' + i] = true;
sweepStaleQueueRowsV20_2_(new F.FakeSheet(TAB.SKILL_VALIDATION, g), open, ready, 200, rows);
const sweepMail = S.SENT.filter(m => /queue sweep refused/.test(m.subject))[0];
ok(!!sweepMail, 'the refused queue sweep mails a person');
check('the sweep-refused mail', sweepMail ? sweepMail.body : '', 'rebuildSkillMatrix');

F.reset();
const realSS = ss, realFto = ftoList_, realTrainees = traineeList_;
ss = function () { const b = realSS(); b.getSpreadsheetTimeZone = () => 'America/New_York'; return b; };
ftoList_ = () => []; traineeList_ = () => [];
const logged = [], realLog = Logger.log;
Logger.log = s => { logged.push(String(s)); };
const pf = deploymentPreflight();
ss = realSS; ftoList_ = realFto; traineeList_ = realTrainees; Logger.log = realLog;
const pfText = logged.join('\n');
ok(pf === false && /rerouted/.test(pfText), 'deploymentPreflight lists TEST delivery mode as a blocker');
check('the TEST-mode blocker', pfText.split('\n').filter(l => /rerouted/.test(l)).join('\n'), 'goLive');

F.reset();
const pl = purgeLegacySkillValidationsV19();
check('the retired purge notice', pl, 'rebuildSkillMatrix');

F.done();
