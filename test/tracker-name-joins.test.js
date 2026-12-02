// SCEMS v20.8 — review6:TRACKER finding 1: the trainee joins compare the
// normalised name on both sides.
//
// cleanNameV20_1_ removes U+200B, U+200C, U+200D and U+FEFF (review5 finding 1),
// so a name read from 01 TRAINEE MASTER through masterTraineeRowsV20_1_ /
// activeTraineesV20_1_ no longer equals the raw cell after String().trim() when
// the cell holds one of those characters. The weekly roll-up, the handover card,
// the Monday status cards and the supervisor digest joined that cleaned name to
// the raw text on 06 PHASE - STATUS ENGINE, 09 TRAINEE VIEW, 02 FTO SHIFT EVAL
// RAW, 05 SKILLS PROGRESS and 19 SKILL EVIDENCE LOG, so the trainee lost their
// evaluations, focus and strength (and NEEDS ATTENTION was suppressed). Every
// such join now compares normalizeNameV20_1_ on both sides. Modelled on the
// reviewer's rawtrim scenario: the same raw text in the master and in every
// engine/view/log row. Synthetic people only; the invisible characters are
// written as escapes so none is stored literally in this file.
//   node test/tracker-name-joins.test.js
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };
const intended = m => (String(m.body).match(/^Would have gone to: (.*)$/m) || ['', ''])[1].toLowerCase();
const mailText = m => String(m.body || '') + String(m.htmlBody || '');

const VIEW_H = ['Trainee', 'Level', 'Entry Profile', 'Phase', 'Shifts', 'Trend', 'Latest Strength', 'Latest Improvement Focus',
  'Next Shift Focus', 'Skills Still Unsigned', 'Next Decision Due', 'Card Note'];
const SKILLS_H = ['TRAINEE', 'SKILL', 'DOMAIN', 'LEVEL', 'EVENTS', 'SUCCESSFUL', 'READINESS', 'SIGN-OFF', 'EXPIRATION', 'SKILL ID',
  'I REPS', 'LAST EVENT', 'DISTINCT DATES', 'DISTINCT FTOS'];
const EMAIL = 'syn.medic@example.org';

function world(n) {
  F.reset();
  tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 5];          // B5: overdue after 5 days
  prodTab(TAB.MASTER, [{ 'Trainee': n, 'Level': 'Paramedic', 'Training officer': 'Syn Fto', 'Current Phase': 'Phase 2',
    'Program status': 'Active', 'Email address': EMAIL, 'Phase started': daysAgo(20) }]);
  prodTab(TAB.ENGINE, [{ 'Trainee': n, 'Level': 'Paramedic', 'Assigned FTO': 'Syn Fto', 'Phase': 'Phase 2', 'Shifts Logged': 7,
    'Days Since Eval': 9, 'Avg (Window)': 4, 'Trend': 'Steady', 'Computed Status': 'Needs Attention',
    'MIN SHIFTS': '7 of 8', 'DAYS IN PHASE': 20 }]);
  tab('09 TRAINEE VIEW', VIEW_H, [[n, 'Paramedic', 'B', 'Phase 2', 7, 'Steady', 'synthetic view strength', 'synthetic improvement',
    'synthetic next focus', 1, '', 'On schedule.']]);
  prodTab(TAB.EVAL, [{ 'Timestamp': daysAgo(9), 'FTO': 'Syn Fto', 'Trainee': n, 'Level': 'Paramedic', 'Phase': 'Phase 2',
    'Shift Date': daysAgo(9), 'Strength': 'synthetic strength' }]);
  tab(TAB.SKILLS, SKILLS_H, [
    [n, 'Synthetic Skill A', 'Assessment', 'Paramedic', 3, 3, 'SIGNED OFF', 'SIGNED OFF', '', 'SYN-A', 1, '', 3, 2],
    [n, 'Synthetic Skill B', 'Treatment', 'Paramedic', 1, 1, 'IN PROGRESS', '', '', 'SYN-B', 0, '', 1, 1]]);
  prodTab(TAB.SKILL_EVIDENCE, [{ 'EVENT ID': 'EV-SYN-1', 'TIMESTAMP': daysAgo(9), 'SHIFT DATE': daysAgo(9), 'TRAINEE': n,
    'PHASE': 'Phase 2', 'FTO': 'Syn Fto', 'SKILL ID': 'SYN-B', 'DOMAIN': 'Treatment', 'SKILL': 'Synthetic Skill B',
    'STAGE': 'A', 'OUTCOME': 'Successful', 'Accepted?': 'ACCEPTED' }]);
  prodTab(TAB.URGENT, []);
  prodTab(TAB.SKILL_VALIDATION, []);
  prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []);
  tab('HOME', null, [], 1);
}

const CASES = [
  ['plain', 'Syn Medic'],
  ['U+200B inside', 'Syn\u200BMedic'],
  ['U+200B leading', '\u200BSyn Medic'],
  ['U+200C inside', 'Syn\u200CMedic'],
  ['U+200D inside', 'Syn\u200DMedic'],
  ['U+FEFF inside', 'Syn\uFEFFMedic']
];

CASES.forEach(function (c) {
  const label = c[0], n = c[1];
  // ---------------------------------------------------------------- //
  section('review6 finding 1  ' + label + ' in the master and in every engine, view and log row');
  // ---------------------------------------------------------------- //
  world(n);
  const active = activeTraineesV20_1_().map(r => r.name);
  ok(active.length === 1, label + ': one active trainee');
  const who = active[0];

  const f = snapshotFactsV19_(who);
  ok(f.evals === 7, label + ': snapshotFactsV19_ finds the engine row (7 evaluations, got ' + f.evals + ')');
  ok(f.overdue === true && f.days === 9, label + ': and the 9 days since the last evaluation make it overdue');
  ok(f.focus === 'synthetic next focus', label + ': latestFocusV19_ finds the 09 TRAINEE VIEW row');
  ok(f.strength === 'synthetic strength', label + ': latestStrengthV19_ finds the 02 FTO SHIFT EVAL RAW row');

  const p = shiftProgressV19_(who);
  ok(p.ok && p.evals === 7 && p.phaseProgress === '7 of 8', label + ': shiftProgressV19_ finds the engine row');
  ok(traineeEventsV19_(who).length === 1, label + ': traineeEventsV19_ finds the 19 SKILL EVIDENCE LOG row');
  const hs = handoverSkillsV19_(who);
  ok(hs.signed.indexOf('Synthetic Skill A') >= 0 && hs.progress.indexOf('Synthetic Skill B') >= 0,
     label + ': handoverSkillsV19_ finds the 05 SKILLS PROGRESS rows');

  const card = handoverCardBodyV19_(who) || '';
  ok(/Evaluations  : 7/.test(card) && /Shifts       : 7 of 8/.test(card), label + ': the handover card finds the engine row');
  ok(/synthetic next focus/.test(card), label + ': the handover card finds the 09 TRAINEE VIEW focus');
  ok(/Signed off \(1\)/.test(card) && /In progress \(1\)/.test(card), label + ': the handover card finds the 05 SKILLS PROGRESS rows');

  world(n);
  weeklyRollup();
  const roll = S.SENT.filter(m => /Weekly Trainee Status/.test(m.subject));
  ok(roll.length === 1 && /7 shifts/.test(mailText(roll[0])) && /NEEDS ATTENTION: no evaluation in 9 days/.test(mailText(roll[0])) &&
     /1 needing attention/.test(mailText(roll[0])),
     label + ': the weekly roll-up card shows 7 shifts and NEEDS ATTENTION');

  world(n);
  traineeStatusCards();
  const cards = S.SENT.filter(m => /Your Field Training Status/.test(m.subject));
  ok(cards.length === 1 && intended(cards[0]).indexOf(EMAIL) >= 0 && /synthetic next focus/.test(cards[0].body),
     label + ': the Monday status card is sent to the trainee (' + cards.length + ' card(s))');
  ok(!S.SENT.some(m => /Have No Email on File/.test(m.subject)), label + ': and the trainee is not reported as having no email');

  world(n);
  const sd = (() => { try { return supervisorDigest(); } catch (e) { return 'THREW ' + e.message; } })();
  const digest = S.SENT.filter(m => /Snapshot/.test(m.subject));
  ok(!/^THREW/.test(String(sd)) && digest.length === 1 && /7 shifts/.test(mailText(digest[0])) &&
     /synthetic next focus/.test(mailText(digest[0])),
     label + ': the supervisor digest carries the trainee' + (/^THREW/.test(String(sd)) ? ' (' + sd + ')' : ''));
});

F.done();
