// SCEMS v20.8 — readers of 09 TRAINEE VIEW and 13 AUDIT read every trainee row (C5).
//
// The Monday status cards, the supervisor digest, the handover card focus,
// HOME's action list, the daily flag count, the FTO scoreboard and the flag
// tools read a fixed 40 rows (5..44) of these tabs, so a trainee on row 45 or
// below got no card, no digest line and no flag. They now read to the last
// row; on 13 AUDIT they stop above the FLAG REVIEW LOG that sits under the
// matrix, so a log entry is never read as a trainee. The formula blocks
// themselves (redoAuditTabV20_1, ackFlagStyleV20_1_, unwrapAuditFormulasV20_1)
// are not readers and are unchanged. Synthetic people only.
//   node test/tracker-view-rows.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };
const intended = m => (String(m.body).match(/^Would have gone to: (.*)$/m) || ['', ''])[1].toLowerCase();

const N = 46;                                   // trainee 46 sits on row 50, past the old 5..44 window
const names = []; for (let i = 0; i < N; i++) names.push('Syn Trainee ' + (i + 1));
const FAR = names[N - 1];
const VIEW_H = ['Trainee', 'Level', 'Entry Profile', 'Phase', 'Shifts', 'Trend', 'Latest Strength', 'Latest Improvement Focus',
  'Next Shift Focus', 'Skills Still Unsigned', 'Next Decision Due', 'Card Note'];
const AUDIT_H = ['TRAINEE', 'ADV vs SCORE', 'REFLECT vs SCORE', 'NO NARRATIVE', 'SILENT RECORD', 'FTO SCOPE', 'PHASE MISMATCH'];
function world() {
  F.reset();
  tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 14];
  prodTab(TAB.MASTER, names.map(n => ({ 'Trainee': n, 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active',
    'Training officer': 'Syn Fto', 'Email address': n.toLowerCase().replace(/ /g, '.') + '@example.org', 'Phase started': daysAgo(20) })));
  prodTab(TAB.ENGINE, names.map(n => ({ 'Trainee': n, 'Level': 'EMT', 'Phase': 'Phase 2', 'Shifts Logged': 3, 'Days Since Eval': 1, 'DAYS IN PHASE': 20 })));
  tab('09 TRAINEE VIEW', VIEW_H, names.map(n => [n, 'EMT', 'B', 'Phase 2', 3, 'Steady', 'synthetic strength', 'synthetic focus',
    'focus for ' + n, 0, '', 'On schedule.']));
  // 13 AUDIT: the matrix (one row per trainee), a blank row, then the FLAG REVIEW LOG.
  const audit = tab(TAB.AUDIT, AUDIT_H, names.map(n => [n, '', '', '', '', '', n === FAR ? 'FLAG' : '']));
  audit.g.push([]);
  audit.g.push(['FLAG REVIEW LOG', '']);
  audit.g.push(['DATE', 'TRAINEE', 'FLAG', 'REVIEWER', 'ACTION', 'STATUS']);
  audit.g.push([daysAgo(1), 'Syn Logged', 'FLAG', 'Syn Reviewer', 'synthetic', 'FLAG']);   // a log entry, not a trainee row
  prodTab(TAB.EVAL, []);
  prodTab(TAB.URGENT, []);
  prodTab(TAB.SKILL_VALIDATION, []);
  prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS[TAB.QUEUE], []);
  tab('HOME', null, [], 1);
}

// ---------------------------------------------------------------- //
section('C5  09 TRAINEE VIEW is read to its last row');
// ---------------------------------------------------------------- //
world();
ok(S.SHEETS['09 TRAINEE VIEW'].getLastRow() === 50, 'the last trainee is on view row 50');
traineeStatusCards();
const cards = S.SENT.filter(m => /Your Field Training Status/.test(m.subject));
ok(cards.length === N && cards.some(m => intended(m).indexOf('syn.trainee.46@example.org') >= 0 && /focus for Syn Trainee 46/.test(m.body)),
   'traineeStatusCards sends a card to every trainee, including the one on row 50 (' + cards.length + ' cards)');
ok(latestFocusV19_(FAR) === 'focus for ' + FAR, 'latestFocusV19_ reads row 50');
ok(/focus for Syn Trainee 46/.test(handoverCardBodyV19_(FAR) || ''), 'the handover card shows the row-50 trainee\'s focus');

world();
const sdOut = (() => { try { return supervisorDigest(); } catch (e) { return 'THREW ' + e.message; } })();
const digest = S.SENT.filter(m => !/Your Field Training Status/.test(m.subject));
ok(!/^THREW/.test(String(sdOut)) && digest.some(m => /focus for Syn Trainee 46/.test(String(m.body) + String(m.htmlBody || ''))),
   'supervisorDigest carries the row-50 trainee\'s focus' + (/^THREW/.test(String(sdOut)) ? ' (' + sdOut + ')' : ''));

// ---------------------------------------------------------------- //
section('C5  13 AUDIT is read to the end of its matrix, never into the FLAG REVIEW LOG');
// ---------------------------------------------------------------- //
world();
const burning = burningFlagsV20_2_();
ok(burning.length === 1 && burning[0].trainee === FAR && burning[0].row === 50,
   'burningFlagsV20_2_ finds the flag on row 50 and nothing in the review log: ' + JSON.stringify(burning.map(b => [b.trainee, b.row])));
const items = collectActionItemsV19_().filter(it => it.sev === 'FLAG');
ok(items.length === 1 && items[0].who === FAR, 'HOME\'s action list shows the row-50 flag once, and no log entry');
world();
dailyChecks();
const standing = S.SENT.filter(m => /Audit Flags Standing/.test(m.subject));
ok(standing.length === 1 && /Audit Flags Standing : 1$/.test(standing[0].subject), 'the daily flag count includes row 50 and not the log: ' +
   (standing[0] ? standing[0].subject : '(no mail)'));
world();
resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['PROGRAM_DIRECTOR'], person: null });
const sb = String(ftoScoreboardV20_1() || '');
ok(/phase mismatch/.test(sb), 'the FTO scoreboard sees the row-50 flag');
const ex = String(explainFlagsV20_1() || '');
ok(/Syn Trainee 46/.test(ex) && /G50/.test(ex) && !/Syn Logged/.test(ex), 'explainFlagsV20_1 explains the row-50 flag (cell G50) and not the log entry');

F.done();
