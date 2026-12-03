// SCEMS v20.8 Phase 3b critic findings on fix8/post3b (TR2-TR5). Each section
// fails on the commit before its fix:
//   TR2  "Record a skill I witnessed" (and the other menu deciders): a blank
//        rationale is refused, not filled in; when Google names nobody the
//        action is refused, never credited to a default person
// Synthetic people and addresses only (@example.invalid). The authorised
// decider used below is the configured Training Division address, read from
// CONFIG by reference and never printed.
//   node test/tracker-post3b-tr.test.js
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

const CAT_H = ['SKILL ID', 'DOMAIN', 'SKILL', 'EMT', 'AEMT', 'PARAMEDIC', 'ACTIVE', 'CONTEXT', 'MIN SUCCESS', 'MIN INDEPENDENT',
  'MIN DATES', 'MIN FTOS', 'AUTHORITY', 'STANDARD', 'EFFECTIVE', 'RETIRE', 'STATUS'];
const SKILLS_H = ['TRAINEE', 'SKILL', 'DOMAIN', 'LEVEL', 'EVENTS', 'SUCCESSFUL', 'READINESS', 'SIGN-OFF', 'EXPIRATION', 'SKILL ID',
  'I REPS', 'LAST EVENT', 'DISTINCT DATES', 'DISTINCT FTOS'];
const LEADER = () => String(CONFIG.TCO_EMAIL).toLowerCase();
/** The configured Training Division address, named by Google (ACTIVE tier). */
function asLeader() { S.ACTIVE = String(CONFIG.TCO_EMAIL); S.EFFECTIVE = String(CONFIG.TCO_EMAIL); S.UI = true; }
/** A spreadsheet menu where Google names nobody: the gate passes on the script's own account (EFFECTIVE tier). */
function asUnnamed() { S.ACTIVE = ''; S.EFFECTIVE = String(CONFIG.TCO_EMAIL); S.UI = true; }
/** A spreadsheet UI that records alerts and prompts and answers prompts from `answers` (then Cancel); every alert says OK. */
function fakeUi(answers) {
  const log = { alerts: [], prompts: [] };
  const q = (answers || []).slice();
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { log.alerts.push(Array.prototype.slice.call(arguments).join(' | ')); return 'OK'; },
    prompt: function () {
      log.prompts.push(Array.prototype.slice.call(arguments).join(' | '));
      const a = q.length ? q.shift() : null;
      return { getSelectedButton: () => (a === null ? 'CANCEL' : 'OK'), getResponseText: () => (a === null ? '' : a) };
    }
  });
  return log;
}
const realGetUi = SpreadsheetApp.getUi;
const dataRows = name => (S.SHEETS[name] ? S.SHEETS[name].g.slice(4) : []).filter(r => r && r.some(v => v !== '' && v != null));
const col = (name, h) => F.PROD_HEADERS[name].indexOf(h);

function skillWorld() {
  F.reset();
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Ok', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active',
    'Phase started': daysAgo(30) }]);
  tab(TAB.CATALOG, CAT_H, [['SYN-A', 'Assessment', 'Synthetic Skill A', 'Y', 'Y', 'Y', 'Y', '', 3, 1, 2, 1, '', '', '', '', 'APPROVED']]);
  prodTab(TAB.SKILL_VALIDATION, []);
  prodTab(TAB.SKILL_SIGNOFF, []);
  tab(TAB.SKILLS, SKILLS_H, [['Syn Trainee Ok', 'Synthetic Skill A', 'Assessment', 'EMT', 3, 3, 'READY FOR VALIDATION', '', '',
    'SYN-A', 1, '', 3, 2]]);
}

// ================================================================= //
section('TR2  "Record a skill I witnessed": the reason is typed and the decider is the person Google names');
// ================================================================= //
// Control: named by Google, a typed reason: recorded in that person's name.
skillWorld(); asLeader();
let ui = fakeUi(['Syn Trainee Ok', 'SYN-A', '', 'Synthetic: watched the whole assessment']);
recordSkillDirectV20_1();
SpreadsheetApp.getUi = realGetUi;
let v20 = dataRows(TAB.SKILL_VALIDATION), s21 = dataRows(TAB.SKILL_SIGNOFF);
ok(v20.length === 1 && String(v20[0][col(TAB.SKILL_VALIDATION, 'DECIDED BY')]).toLowerCase().indexOf(LEADER()) === 0 &&
   /Synthetic: watched the whole assessment \[direct entry\]/.test(v20[0][col(TAB.SKILL_VALIDATION, 'Reason for the decision')]) &&
   s21.length === 1,
   'control: a typed reason, named by Google: one request row decided by that address, one 21 sign-off');
// (a) A blank reason.
['', '   '].forEach(blank => {
  skillWorld(); asLeader();
  ui = fakeUi(['Syn Trainee Ok', 'SYN-A', '', blank]);
  recordSkillDirectV20_1();
  SpreadsheetApp.getUi = realGetUi;
  ok(dataRows(TAB.SKILL_VALIDATION).length === 0 && dataRows(TAB.SKILL_SIGNOFF).length === 0 &&
     ui.alerts.length === 1 && ui.alerts[0] === 'Type the reason. Nothing was written.',
     'a ' + (blank ? 'whitespace-only' : 'blank') + ' reason is refused ("Type the reason. Nothing was written.") and nothing is written');
});
ok(!/Leave BLANK for: "Directly observed/.test(ui.prompts[3] || '') && /Type the reason \(required\)/.test(ui.prompts[3] || ''),
   'the 4th question asks for the reason and no longer offers a canned one');
// (b) Google names nobody (the menu still opens on the script's own account).
skillWorld(); asUnnamed();
ok(requireActorV20_2_('RECORD WITNESSED SKILL').ok, 'precondition: the role gate passes on the EFFECTIVE tier (as in production on a consumer account)');
ui = fakeUi(['Syn Trainee Ok', 'SYN-A', '', 'Synthetic: watched the whole assessment']);
recordSkillDirectV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(dataRows(TAB.SKILL_VALIDATION).length === 0 && dataRows(TAB.SKILL_SIGNOFF).length === 0 &&
   ui.alerts.some(a => a === 'Google did not say who you are, so this sign-off was not recorded. Nothing was written.'),
   'Google names nobody: refused with "Google did not say who you are ..." and no request or sign-off row is written');
ok(ui.prompts.length === 0, 'and it says so before asking anything');

// ================================================================= //
section('TR2  no menu decider falls back to a default name');
// ================================================================= //
const code = F.code();
const fallbacks = (code.match(/sessionEmailV20_1_\(\)\s*\|\|\s*['"][^'"]*['"]/g) || []).length;
ok(fallbacks === 0, 'no "sessionEmailV20_1_() || \'<name>\'" default left in Code.gs (found ' + fallbacks + ')');
// advanceTraineeNow, workMyQueueV20_1, approveTraineeOnViewV20_1: refused when Google names nobody, nothing written.
skillWorld(); asUnnamed();
const masterBefore = JSON.stringify(S.SHEETS[TAB.MASTER].g);
ui = fakeUi(['Syn Trainee Ok', '', 'Synthetic: phase requirements reviewed']);
advanceTraineeNow();
SpreadsheetApp.getUi = realGetUi;
ok(JSON.stringify(S.SHEETS[TAB.MASTER].g) === masterBefore &&
   ui.alerts.some(a => a === 'Google did not say who you are, so this advancement was not recorded. Nothing was written.'),
   '"Advance a trainee": refused when Google names nobody; the master row is unchanged');
const req = { 'Ready since': daysAgo(9), 'TRAINEE': 'Syn Trainee Ok', 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic Skill A',
  'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-1' };
skillWorld(); asUnnamed();
prodTab(TAB.SKILL_VALIDATION, [req]);
ui = fakeUi(['A', 'Synthetic: thresholds reviewed']);
workMyQueueV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(dataRows(TAB.SKILL_SIGNOFF).length === 0 && !String(dataRows(TAB.SKILL_VALIDATION)[0][col(TAB.SKILL_VALIDATION, 'DECIDED BY')] || '') &&
   ui.prompts.length === 0 && ui.alerts.some(a => a === 'Google did not say who you are, so this decision was not recorded. Nothing was written.'),
   '"Work my queue": refused before the first item when Google names nobody; nothing is decided or signed');
skillWorld(); asUnnamed();
prodTab(TAB.SKILL_VALIDATION, [req]);
tab(TAB.TRAINEE_SKILLS, [], []);
S.SHEETS[TAB.TRAINEE_SKILLS].g[3] = ['', '', 'Syn Trainee Ok'];
ui = fakeUi(['A', 'Synthetic: thresholds reviewed']);
approveTraineeOnViewV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(dataRows(TAB.SKILL_SIGNOFF).length === 0 && !String(dataRows(TAB.SKILL_VALIDATION)[0][col(TAB.SKILL_VALIDATION, 'DECIDED BY')] || '') &&
   ui.prompts.length === 0 && ui.alerts.some(a => a === 'Google did not say who you are, so this decision was not recorded. Nothing was written.'),
   '"Approve on tab 23": refused when Google names nobody; nothing is decided or signed');
// Control for the queue: named by Google, the item is approved in that person's name.
skillWorld(); asLeader();
prodTab(TAB.SKILL_VALIDATION, [req]);
ui = fakeUi(['A', 'Synthetic: thresholds reviewed']);
workMyQueueV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(String(dataRows(TAB.SKILL_VALIDATION)[0][col(TAB.SKILL_VALIDATION, 'DECIDED BY')] || '').toLowerCase().indexOf(LEADER()) === 0,
   'control: "Work my queue" named by Google decides the item in that person\'s name');

F.done();
