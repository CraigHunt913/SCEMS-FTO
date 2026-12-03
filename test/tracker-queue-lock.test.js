// v20.8 Phase 3b round 6 (TR34, RV3BTR5-DEC-1): every entry that sorts or rewrites the rows of
// 20 SKILL VALIDATION QUEUE holds the script lock while it does, and none takes the lock inside the lock.
//
// The guided queue loops' draft write (writeQueueDecisionIfOpenV20_8_) reads the queue and writes a row under the
// script lock. That is safe only if every other writer of the queue's rows holds the same lock: a sort that lands
// between the read and the writes moves the rows. Before round 6 the SCEMS menu "Rebuild the skill matrix", the
// editor's seedTraineeSkills / organizeSkills / runSkillAuditV20, the runners' rebuild steps and others sorted or
// wrote the queue's rows without it.
//
// Each entry below runs whole under the tracker fakes. The queue tab's ranges are wrapped so every write to a row from
// 5 down (setValue, setValues, sort, clearContent, insertCheckboxes, setFormula) records whether the script lock was
// held at that moment; LockService is faked so a lock taken twice by one execution is caught, and so is any call to
// withScriptLockV20_1_ while it is held (it would throw "Nested lock acquisition blocked"; several entries swallow
// errors, so the call itself is counted). Two writes stay unlocked by design and are pinned at the end: the RECORD box
// reset and the DECISION pick's blank-cell fill, both in onSheetEdit. Synthetic people only.
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

const CAT_H = ['SKILL ID', 'DOMAIN', 'SKILL', 'EMT', 'AEMT', 'PARAMEDIC', 'ACTIVE', 'CONTEXT', 'MIN SUCCESS', 'MIN INDEPENDENT',
  'MIN DATES', 'MIN FTOS', 'AUTHORITY', 'STANDARD', 'EFFECTIVE', 'RETIRE', 'STATUS'];
const SKILLS_H = ['TRAINEE', 'SKILL', 'DOMAIN', 'LEVEL', 'EVENTS', 'SUCCESSFUL', 'READINESS', 'SIGN-OFF', 'EXPIRATION', 'SKILL ID',
  'I REPS', 'LAST EVENT', 'DISTINCT DATES', 'DISTINCT FTOS'];
const Q = TAB.SKILL_VALIDATION, QH = F.PROD_HEADERS[Q], qc = h => QH.indexOf(h);
const LEADER_ON = () => { S.ACTIVE = String(CONFIG.TCO_EMAIL); S.EFFECTIVE = String(CONFIG.TCO_EMAIL); S.UI = true; };

// ---- the lock, as the entries see it ----
let HELD = false, WRITES = [], NEST = [];
LockService.getScriptLock = () => ({
  tryLock: () => { if (HELD) NEST.push('LockService lock taken again while held'); HELD = true; return true; },
  waitLock: () => { if (HELD) NEST.push('LockService lock taken again while held'); HELD = true; },
  releaseLock: () => { HELD = false; }
});
const realLockFn = withScriptLockV20_1_;
withScriptLockV20_1_ = function (label, ms, fn) {
  if (LOCK_HELD_V20_1_.held || HELD) NEST.push('"' + label + '" asked for inside "' + (LOCK_HELD_V20_1_.label || 'a LockService lock') + '"');
  return realLockFn(label, ms, fn);
};

// ---- the queue tab, instrumented ----
function instrument() {
  const sh = S.SHEETS[Q], real = sh.getRange.bind(sh);
  sh.getRange = function () {
    const api = real.apply(null, arguments), R = api.getRow(), C = api.getColumn(), NR = api.getNumRows();
    const note = m => { if (R + NR - 1 >= 5) WRITES.push({ m, R, C, locked: HELD }); };
    ['setValue', 'setValues', 'clearContent', 'insertCheckboxes', 'setFormula'].forEach(m => {
      const f = api[m]; api[m] = function () { note(m); return f.apply(api, arguments); };
    });
    api.sort = function (specs) {   // a multi-key text sort that really reorders the rows (as the TR5 pin's)
      note('sort');
      const v = api.getValues();
      v.sort((a, b) => { for (const sp of specs) { const x = String(a[sp.column - 1]), y = String(b[sp.column - 1]); if (x !== y) return (x < y ? -1 : 1) * (sp.ascending ? 1 : -1); } return 0; });
      api.setValues(v); return api;
    };
    return api;
  };
}

function world() {
  F.reset();
  prodTab(TAB.MASTER, ['Syn Amy', 'Syn Bob', 'Syn Cal'].map(n => ({ 'Trainee': n, 'Level': 'EMT', 'Current Phase': 'Phase 2',
    'Program status': 'Active', 'Phase started': daysAgo(30) })));
  tab(TAB.CATALOG, CAT_H, [['SYN-A', 'Assessment', 'Synthetic SYN-A', 'Y', 'Y', 'Y', 'Y', '', 3, 1, 2, 1, '', '', '', '', 'APPROVED']]);
  prodTab(TAB.SKILL_SIGNOFF, []); prodTab(TAB.SKILL_EVIDENCE, []);
  tab(TAB.SKILLS, SKILLS_H, ['Syn Amy', 'Syn Bob', 'Syn Cal'].map(n => [n, 'Synthetic SYN-A', 'Assessment', 'EMT', 3, 3, 'READY FOR VALIDATION', '', '',
    'SYN-A', 1, '', 3, 2]));
  // the fakes have no formatting calls the matrix layout makes after writing; they change no value
  const proto = Object.getPrototypeOf(S.SHEETS[TAB.SKILLS]);
  ['setHiddenGridlines', 'setFrozenColumns', 'setColumnWidth', 'setColumnWidths', 'setRowHeight', 'setRowHeights', 'setTabColor']
    .forEach(m => { if (!proto[m]) proto[m] = function () { return this; }; });
  prodTab(Q, [
    { 'Ready since': daysAgo(9), 'TRAINEE': 'Syn Cal', 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic SYN-A', 'RECORD STATUS': 'CANCELLED : CRITERIA CHANGED', 'REQUEST ID': 'REQ-CALX' },
    { 'Ready since': daysAgo(9), 'TRAINEE': 'Syn Bob', 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic SYN-A', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-BOB' },
    { 'Ready since': daysAgo(9), 'TRAINEE': 'Syn Amy', 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic SYN-A', 'RECORD STATUS': 'OPEN', 'REQUEST ID': '' }]);
  LEADER_ON();
  instrument();
}
function ui(answers) {
  const q = (answers || []).slice();
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK', CANCEL: 'CANCEL' }, alert: () => 'OK',
    prompt: () => { const a = q.length ? q.shift() : null; return { getSelectedButton: () => (a === null ? 'CANCEL' : 'OK'), getResponseText: () => (a === null ? '' : a) }; }
  });
}
const realGetUi = SpreadsheetApp.getUi;
const queueRow = o => F.prodRow(Q, Object.assign({ 'Ready since': daysAgo(9), 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic SYN-A' }, o));
const drafted = (r, why) => { r[qc('DECISION')] = 'Approve sign-off'; r[qc('DECIDED BY')] = String(CONFIG.TCO_EMAIL); r[qc('DECISION DATE')] = daysAgo(1); r[qc('Reason for the decision')] = why; };

// [entry, how it is reached, run]
const ENTRIES = [
  ['rebuildSkillMatrix', 'the SCEMS menu "Rebuild the skill matrix"', () => rebuildSkillMatrix()],
  ['seedTraineeSkills', 'the script editor', () => seedTraineeSkills()],
  ['organizeSkills', 'the script editor', () => organizeSkills()],
  ['runSkillAuditV20', 'the script editor (REVIEW column)', () => runSkillAuditV20()],
  ['repairCancelledQueueRowsV20_2', 'the script editor and FIX_MY_SHEETS step 2', () => repairCancelledQueueRowsV20_2()],
  ['rewriteEvidenceSummariesV20_4', 'the script editor', () => rewriteEvidenceSummariesV20_4()],
  ['ELITE_ESTATE_FINISH', 'the script editor (step 2, matrix rebuild)', () => ELITE_ESTATE_FINISH()],
  ['FIX_MY_SHEETS', 'the script editor (step 1, matrix rebuild)', () => FIX_MY_SHEETS()],
  ['goLiveChecklistV20_2', 'the script editor and START_HERE (step 5, matrix rebuild; steps 2 and 3, which reach Forms and triggers, are stubbed)', () => {
    const f = rebuildFormIdsNow, t = repairAllTriggersNow;
    rebuildFormIdsNow = () => 'stubbed for this test'; repairAllTriggersNow = () => 'stubbed for this test';
    try { return goLiveChecklistV20_2('syn.operator@example.invalid'); } finally { rebuildFormIdsNow = f; repairAllTriggersNow = t; }
  }],
  ['workMyQueueV20_1', 'the SCEMS menu (REQUEST IDs for rows without one)', () => { ui(['S', 'S']); workMyQueueV20_1(); }],
  ['approveTraineeOnViewV20_1', 'tab 23 (REQUEST IDs for rows without one)', () => {
    tab(TAB.TRAINEE_SKILLS, [], []); S.SHEETS[TAB.TRAINEE_SKILLS].g[3] = ['', '', 'Syn Amy']; ui(['S']); approveTraineeOnViewV20_1(); }],
  ['applyStrandedDecisionsV20_1', 'the script editor, stepB_recordStranded and fixPhantomsNowV20_1', () => {
    const r = queueRow({ 'TRAINEE': 'Syn Gone', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-GONE' }); drafted(r, 'Synthetic: stranded reason');
    S.SHEETS[Q].g.push(r); return applyStrandedDecisionsV20_1('RECORD STRANDED', 'INCLUDE CLOSED'); }],
  ['recordSkillDirectV20_1', 'the SCEMS menu "Record a skill I witnessed"', () => {
    ui(['Syn Bob', 'SYN-A', '', 'Synthetic: watched the whole assessment']); recordSkillDirectV20_1(); }],
  ['fixPhantomsNowV20_1', 'the script editor and stepD_fixPhantoms', () => {
    const r = queueRow({ 'TRAINEE': 'Syn Bob', 'SKILL ID': 'SYN-B', 'SKILL': 'Synthetic SYN-B', 'RECORD STATUS': 'RECORDED', 'REQUEST ID': 'REQ-PH' });
    drafted(r, 'Synthetic: phantom reason'); S.SHEETS[Q].g.push(r); return fixPhantomsNowV20_1('FIX PHANTOMS'); }],
  ['recordPendingDecisionsV20_1', 'the script editor', () => { drafted(S.SHEETS[Q].g[5], 'Synthetic: pending reason'); return recordPendingDecisionsV20_1(); }],
  ['applyMigrationV20_1', 'the script editor, stepC_migrationTopUp and goLiveChecklistV20_2 step 4', () => applyMigrationV20_1('APPLY V20_1')],
  ['onSheetEdit (a name added on tab 01)', 'the edit trigger (syncNewTraineeV19_, which takes the lock itself)', () => {
    S.SHEETS[TAB.MASTER].g.push(F.prodRow(TAB.MASTER, { 'Trainee': 'Syn Dee', 'Level': 'EMT', 'Current Phase': 'Phase 1', 'Program status': 'Active' }));
    onSheetEdit({ range: S.SHEETS[TAB.MASTER].getRange(S.SHEETS[TAB.MASTER].g.length, 1), value: 'Syn Dee', triggerUid: 'synthetic', authMode: 'FULL' }); }]
];

section('TR34 every entry that sorts or rewrites tab 20 rows holds the script lock while it does, and never asks for it inside it');
ENTRIES.forEach(([name, via, run]) => {
  world(); WRITES = []; NEST = []; HELD = false;
  let err = '';
  try { run(); } catch (e) { err = String(e); }
  SpreadsheetApp.getUi = realGetUi; LEADER_ON();
  const unlocked = WRITES.filter(w => !w.locked);
  ok(WRITES.length > 0 && unlocked.length === 0,
     name + ' (' + via + '): ' + WRITES.length + ' write(s) to tab 20 rows, every one under the script lock' +
     (unlocked.length ? ' -- UNLOCKED: ' + unlocked.map(w => w.m + '@R' + w.R + 'C' + w.C).join(', ') : ''));
  ok(NEST.length === 0 && !/Nested lock/.test(err) && !HELD,
     name + ': no lock is asked for inside the lock, and the lock is released' + (NEST.length ? ' -- ' + NEST.join('; ') : ''));
});

section('TR34 the two writes onSheetEdit makes before any lock, by design');
// The RECORD box is reset at once (the cell the person ticked); the recording itself then runs under the lock
// (recordDecisionForRowV20_1_). A lock here would keep the box ticked for as long as the lock is busy.
{
  world(); WRITES = []; NEST = []; HELD = false;
  drafted(S.SHEETS[Q].g[5], 'Synthetic: tick reason');
  onSheetEdit({ range: S.SHEETS[Q].getRange(6, QUEUE_RECORD_COL_V20_1), value: 'TRUE', triggerUid: 'synthetic', authMode: 'FULL' });
  const unlocked = WRITES.filter(w => !w.locked);
  ok(unlocked.length === 1 && unlocked[0].R === 6 && unlocked[0].C === QUEUE_RECORD_COL_V20_1 && unlocked[0].m === 'setValue' &&
     WRITES.filter(w => w.locked).length > 0 && NEST.length === 0 && S.SYSLOG.some(l => l.kind === 'SKILL DECISION RECORDED'),
     'a RECORD tick: only the ticked box is reset before the lock; the recording and the rebuild\'s sort hold it');
}
// A DECISION picked by hand: the edit trigger fills DECIDED BY and DECISION DATE on that row when they are blank and
// records nothing. It stays unlocked: under a lock it would wait behind a rebuild and then write into whatever row had
// moved there. It never writes a cell that is not blank, so a row that already has both (every RECORDED row) is unchanged.
{
  world(); WRITES = []; HELD = false;
  const q = S.SHEETS[Q];
  q.g[5][qc('DECISION')] = 'Approve sign-off';
  onSheetEdit({ range: q.getRange(6, qc('DECISION') + 1), value: 'Approve sign-off', triggerUid: 'synthetic', authMode: 'FULL' });
  ok(WRITES.length === 2 && WRITES.every(w => !w.locked && w.R === 6 && (w.C === qc('DECIDED BY') + 1 || w.C === qc('DECISION DATE') + 1)),
     'a DECISION picked on an OPEN row: DECIDED BY and DECISION DATE are filled on that row only, nothing else is written');
  world(); WRITES = []; HELD = false;
  const r = S.SHEETS[Q].g[4]; r[qc('RECORD STATUS')] = 'RECORDED'; drafted(r, 'Synthetic: an earlier recorded reason'); r[qc('DECIDED BY')] = 'Syn Earlier Decider';
  const before = JSON.stringify(r);
  onSheetEdit({ range: S.SHEETS[Q].getRange(5, qc('DECISION') + 1), value: 'Approve sign-off', triggerUid: 'synthetic', authMode: 'FULL' });
  ok(WRITES.length === 0 && JSON.stringify(S.SHEETS[Q].g[4]) === before,
     'the same edit event on a row that already has DECIDED BY and DECISION DATE (a RECORDED row): nothing is written');
}

section('TR34 fixPhantomsNowV20_1 finds the phantom rows again under the lock');
// It listed the phantom rows (RECORDED with no 21 record behind them) before taking the lock, then wrote OPEN at those
// row numbers under it. A writer holding the lock in between (here a locked rebuild that adds an OPEN request, which
// sorts first) moves every RECORDED row down one, and the stale row number reopened a row that is not a phantom.
// The recording step that follows is not under test here and is stubbed.
{
  world(); WRITES = []; NEST = []; HELD = false;
  const q = S.SHEETS[Q];
  q.g.length = 4;
  q.g.push(queueRow({ 'TRAINEE': 'Syn Amy', 'RECORD STATUS': 'RECORDED', 'REQUEST ID': 'REQ-AMYREC' }));
  drafted(q.g[4], 'Synthetic: Amy\'s recorded reason');
  q.g.push(queueRow({ 'TRAINEE': 'Syn Bob', 'SKILL ID': 'SYN-B', 'SKILL': 'Synthetic SYN-B', 'RECORD STATUS': 'RECORDED', 'REQUEST ID': 'REQ-PHANTOM' }));
  drafted(q.g[5], 'Synthetic: a phantom\'s reason');
  S.SHEETS[TAB.SKILL_SIGNOFF].g.push(F.prodRow(TAB.SKILL_SIGNOFF, { 'DECISION ID': 'SD-SYN-AMY', 'TIMESTAMP': daysAgo(5), 'TRAINEE': 'Syn Amy',
    'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic SYN-A', 'DECISION': 'Approve sign-off', 'REQUEST ID': 'REQ-AMYREC' }));
  const realStranded = applyStrandedDecisionsV20_1, realW2 = withScriptLockV20_1_;
  applyStrandedDecisionsV20_1 = () => 'stubbed for this test';
  let moved = false;
  withScriptLockV20_1_ = function (label, ms, fn) {
    if (label === 'fixPhantomsReopen' && !moved) {   // another writer gets the lock first: a new OPEN request, then the sort
      moved = true;
      q.g.splice(4, 0, queueRow({ 'TRAINEE': 'Syn Aaron', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-AARON' }));
      sortQueueByTraineeV20_(q);
    }
    return realW2(label, ms, fn);
  };
  let out = '';
  try { out = String(fixPhantomsNowV20_1('FIX PHANTOMS')); }
  finally { applyStrandedDecisionsV20_1 = realStranded; withScriptLockV20_1_ = realW2; }
  const st = id => { const r = q.g.slice(4).find(x => x && x[qc('REQUEST ID')] === id); return r ? r[qc('RECORD STATUS')] : '(gone)'; };
  ok(moved && st('REQ-AMYREC') === 'RECORDED' && st('REQ-PHANTOM') === 'OPEN' && st('REQ-AARON') === 'OPEN' && /Reopened : 1/.test(out),
     'the rows move before the reopen gets the lock: the phantom is reopened, and the recorded row that moved into its old place is not');
}

section('TR41 a busy lock in the stranded migration fails that row only; the run ends with its summary and its 18 row');
// Round 6b (RVTR6-LOCKS-2). TR34 put the stranded migration's rationale tag under the script lock, outside the per-row
// try that wraps the record. When another execution held the lock for 30 s, the error left the whole run: no summary,
// no STRANDED DECISIONS MIGRATED row, the remaining rows not tried, and from fixPhantomsNowV20_1 no completion message
// and no HOME refresh. A busy lock now fails that row ("row N FAILED: ... (nothing written)"), as a busy record always
// did, and the run goes on. The lock is made busy once, for the label given; the real lock helper then throws.
function busyOnce41(label) {
  const w = withScriptLockV20_1_; let fired = false;
  withScriptLockV20_1_ = function (l, ms, fn) {
    if (l !== label || fired) return w(l, ms, fn);
    fired = true;
    const gs = LockService.getScriptLock;
    LockService.getScriptLock = () => ({ tryLock: () => false, waitLock: () => { throw new Error('busy'); }, releaseLock: () => {} });
    try { return w(l, ms, fn); } finally { LockService.getScriptLock = gs; }
  };
  return () => { withScriptLockV20_1_ = w; return fired; };
}
const rows21of41 = () => S.SHEETS[TAB.SKILL_SIGNOFF].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
const BUSY41 = l => 'Error: Could not obtain the script lock for "' + l + '" within 30000 ms.';
{
  world(); HELD = false;
  const q = S.SHEETS[Q].g;
  q[6][qc('REQUEST ID')] = 'REQ-AMY';
  drafted(q[5], 'Synthetic: stranded reason for Bob'); drafted(q[6], 'Synthetic: stranded reason for Amy');
  const undo = busyOnce41('strandedTag');
  let out = '', err = '';
  try { out = String(applyStrandedDecisionsV20_1('RECORD STRANDED')); } catch (e) { err = String(e); } finally { undo(); }
  ok(err === '' && out.indexOf('row 6 FAILED: ' + BUSY41('strandedTag') + ' (nothing written)') >= 0 && /Recorded SD-.*Syn Amy/.test(out) &&
     /^STRANDED DECISION MIGRATION\n\nRecorded\/attempted:\n/.test(out) &&
     S.SYSLOG.some(l => l.kind === 'STRANDED DECISIONS MIGRATED' && l.detail === '2 processed, 0 skipped'),
     'the tag lock is busy for row 6: that row fails, row 7 is still recorded, and the summary and the 18 row are written (before TR41 the run threw)' + (err ? ' -- ' + err : ''));
  ok(q[5][qc('RECORD STATUS')] === 'OPEN' && String(q[5][qc('Reason for the decision')]) === 'Synthetic: stranded reason for Bob' &&
     rows21of41().length === 1 && rows21of41()[0].indexOf('Syn Amy') >= 0,
     'row 6 is left as it was (OPEN, no "[migrated v20.1]" tag) and 21 holds only the row that was recorded');
}
{ // the lock for the REQUEST IDs at the start is busy: nothing is written, and the run still says so and logs it
  world(); HELD = false;
  const q = S.SHEETS[Q].g;
  drafted(q[5], 'Synthetic: stranded reason for Bob'); drafted(q[6], 'Synthetic: stranded reason for Amy');
  const before = JSON.stringify(q);
  const undo = busyOnce41('queueRequestIds');
  let out = '', err = '';
  try { out = String(applyStrandedDecisionsV20_1('RECORD STRANDED')); } catch (e) { err = String(e); } finally { undo(); }
  ok(err === '' && out === 'STRANDED DECISION MIGRATION\n\nNothing recorded: ' + BUSY41('queueRequestIds') + ' (nothing written). Run this again in a minute.' &&
     JSON.stringify(q) === before && rows21of41().length === 0 &&
     S.SYSLOG.some(l => l.kind === 'STRANDED DECISIONS MIGRATED' && l.detail === '0 processed, 0 skipped | ' + BUSY41('queueRequestIds')),
     'the REQUEST ID lock at the start is busy: nothing written, the summary says so and the 18 row is written (before TR41 the run threw)' + (err ? ' -- ' + err : ''));
}
{ // from fixPhantomsNowV20_1: the phantoms are reopened, a tag lock is busy, and the repair still completes
  world(); HELD = false;
  const q = S.SHEETS[Q].g;
  q.length = 4;
  q.push(queueRow({ 'TRAINEE': 'Syn Bob', 'RECORD STATUS': 'RECORDED', 'REQUEST ID': 'REQ-PH1' })); drafted(q[4], 'Synthetic: phantom reason for Bob');
  q.push(queueRow({ 'TRAINEE': 'Syn Amy', 'RECORD STATUS': 'RECORDED', 'REQUEST ID': 'REQ-PH2' })); drafted(q[5], 'Synthetic: phantom reason for Amy');
  const undo = busyOnce41('strandedTag');
  let out = '', err = '';
  try { out = String(fixPhantomsNowV20_1('FIX PHANTOMS')); } catch (e) { err = String(e); } finally { undo(); }
  ok(err === '' && /^PHANTOM REPAIR COMPLETE\n\nReopened : 2/.test(out) && out.indexOf('row 5 FAILED: ' + BUSY41('strandedTag') + ' (nothing written)') >= 0 &&
     /Recorded SD-.*Syn Amy/.test(out) && S.SYSLOG.some(l => l.kind === 'STRANDED DECISIONS MIGRATED'),
     'fixPhantomsNowV20_1 with a busy tag lock: PHANTOM REPAIR COMPLETE, the failed row named, the other recorded (before TR41 it threw after reopening both)' + (err ? ' -- ' + err : ''));
}

section('TR46 the entries TR34 locked show their alerts after the lock; a busy REQUEST ID lock in a guided loop writes nothing');
// ================================================================= //
// Round 6b (RVTR6-LOCKS-1, hardening). Ui.alert waits for the person; Google documents that a script lock does not
// last across that wait, but the entries TR34 newly locked asked for their alerts while they held it: the rebuild's
// "SKILL AUDIT COMPLETE" (runSkillAuditV20_, at the end of refreshSkillValidationQueueV19_) and "CANCELLED QUEUE
// REPAIR". They are now kept while the lock is held and shown once it is let go, in the same order, with the same text.
// Every getUi().alert below records whether this execution held the lock at that moment.
let ALERTS46 = [];
const recUi46 = () => { const u = realGetUi(), a = u.alert;
  u.alert = function () { ALERTS46.push({ first: String(arguments[0]).split('\n')[0].slice(0, 40), locked: HELD || LOCK_HELD_V20_1_.held }); return a.apply(u, arguments); };
  return u; };
const CHANGED46 = ['rebuildSkillMatrix', 'seedTraineeSkills', 'organizeSkills', 'runSkillAuditV20', 'repairCancelledQueueRowsV20_2',
  'ELITE_ESTATE_FINISH', 'FIX_MY_SHEETS', 'goLiveChecklistV20_2'];
const WANT46 = { rebuildSkillMatrix: ['SKILL AUDIT COMPLETE', 'Skill matrix rebuilt from the evidence a'], seedTraineeSkills: ['SKILL AUDIT COMPLETE'], organizeSkills: ['SKILL AUDIT COMPLETE'],
  runSkillAuditV20: ['SKILL AUDIT COMPLETE'], repairCancelledQueueRowsV20_2: ['CANCELLED QUEUE REPAIR'], ELITE_ESTATE_FINISH: ['SKILL AUDIT COMPLETE'],
  FIX_MY_SHEETS: ['SKILL AUDIT COMPLETE', 'CANCELLED QUEUE REPAIR'], goLiveChecklistV20_2: ['SKILL AUDIT COMPLETE'] };
// The matrix layout (applySkillsLayoutV19_, formatting only) is a no-op here: the fakes have no BorderStyle, and the
// menu rebuild, which catches nothing, would stop before its own "Skill matrix rebuilt" alert.
const realLayout46 = applySkillsLayoutV19_;
ENTRIES.filter(([name]) => CHANGED46.indexOf(name) >= 0).forEach(([name, via, run]) => {
  world(); WRITES = []; NEST = []; HELD = false; ALERTS46 = [];
  SpreadsheetApp.getUi = recUi46; applySkillsLayoutV19_ = () => {};
  let err = '';
  try { run(); } catch (e) { err = String(e); }
  SpreadsheetApp.getUi = realGetUi; applySkillsLayoutV19_ = realLayout46; LEADER_ON();
  const firsts = ALERTS46.map(a => a.first), under = ALERTS46.filter(a => a.locked).map(a => a.first);
  const wanted = WANT46[name].every(w => firsts.indexOf(w) >= 0) &&
    WANT46[name].map(w => firsts.indexOf(w)).every((x, i, xs) => i === 0 || x > xs[i - 1]);
  ok(err === '' && ALERTS46.length > 0 && under.length === 0 && wanted && NEST.length === 0 && !HELD,
     'TR46 ' + name + ': no alert while the lock is held, and the person still sees ' + WANT46[name].join(', then ') +
     ' (alerts in order: ' + firsts.join(' / ') + ')' + (under.length ? ' -- UNDER THE LOCK: ' + under.join(', ') : '') + (err ? ' -- ' + err : ''));
});
{ // a rebuild that throws after the audit asked for its alert: the alert still comes, after the lock, and the error goes on
  world(); ALERTS46 = []; SpreadsheetApp.getUi = recUi46;
  const realLayout = applySkillsLayoutV19_; applySkillsLayoutV19_ = () => { throw new Error('synthetic layout failure'); };
  let err = '';
  try { withScriptLockAlertsAfterV20_8_('rebuildSkillMatrix', 30000, function () { rebuildSkillMatrixV19_(); }); } catch (e) { err = String(e); }
  applySkillsLayoutV19_ = realLayout; SpreadsheetApp.getUi = realGetUi; LEADER_ON();
  ok(/synthetic layout failure/.test(err) && ALERTS46.length === 1 && ALERTS46[0].first === 'SKILL AUDIT COMPLETE' && !ALERTS46[0].locked &&
     UI_ALERTS_DEFERRED_V20_8_ === null && !HELD,
     'TR46: the rebuild throws after the audit: SKILL AUDIT COMPLETE is still shown, after the lock, and the error is passed on');
}
{ // the daily job and the guided sessions are unchanged: runSkillAuditV20_ outside an entry that defers alerts at once
  world(); ALERTS46 = []; SpreadsheetApp.getUi = recUi46;
  runSkillAuditV20_();
  SpreadsheetApp.getUi = realGetUi; LEADER_ON();
  ok(ALERTS46.length === 1 && ALERTS46[0].first === 'SKILL AUDIT COMPLETE' && !ALERTS46[0].locked,
     'TR46: runSkillAuditV20_ called on its own (the daily job, a guided session\'s rebuild) alerts at once, as before');
}
// A busy lock as the guided loops give the queue its REQUEST IDs (row 7, Syn Amy, has none): before TR46 the raw
// "Could not obtain the script lock" error left the menu entry.
const saidUi46 = said => { const u = SpreadsheetApp.getUi;
  SpreadsheetApp.getUi = () => { const x = u(); x.alert = function (m) { said.push(String(m)); return 'OK'; }; return x; }; };
[['workMyQueueV20_1', said => { ui(['S', 'S']); saidUi46(said); return workMyQueueV20_1(); }],
 ['approveTraineeOnViewV20_1', said => { tab(TAB.TRAINEE_SKILLS, [], []); S.SHEETS[TAB.TRAINEE_SKILLS].g[3] = ['', '', 'Syn Amy']; ui(['S']); saidUi46(said);
   return approveTraineeOnViewV20_1(); }]
].forEach(([name, run]) => {
  world(); WRITES = []; HELD = false;
  const said = [], undo = busyOnce41('queueRequestIds');
  let err = '', out;
  try { out = run(said); } catch (e) { err = String(e); }
  const fired = undo(); SpreadsheetApp.getUi = realGetUi; LEADER_ON();
  ok(fired && err === '' && out === 'Someone else is saving; nothing was written. Try again in a minute.' &&
     said.length === 1 && said[0] === out && WRITES.length === 0 && S.SHEETS[Q].g[6][qc('REQUEST ID')] === '',
     'TR46 ' + name + ' with a busy REQUEST ID lock: "' + said[0] + '" and nothing written (before TR46 the raw lock error was thrown)' + (err ? ' -- ' + err : ''));
});

section('TR49 fixPhantoms names the step that records what it reopened; the stranded run passes on errors other than a busy lock');
// ================================================================= //
// Round 6c (RV41-L1, RV41-N1). From fixPhantomsNowV20_1, a busy REQUEST ID lock at the start of the stranded run (or a
// failed row) left the reopened rows OPEN with their drafts and no record on 21, while the stranded text said "Run this
// again in a minute": running fixPhantoms again finds no phantom (an OPEN row is not one). The repair now counts them
// and names applyStrandedDecisionsV20_1. The catch at the start of the stranded run also took every error for a busy
// lock and said "(nothing written)"; anything else is now passed on, as the TR46 catches do.
const NOTREC49 = n => 'Reopened but not recorded: ' + n + '. Run applyStrandedDecisionsV20_1("RECORD STRANDED", "INCLUDE CLOSED") to record them.';
{
  world(); HELD = false;
  // row 7 (Syn Amy, OPEN) has no REQUEST ID, so the stranded run asks for the REQUEST ID lock; two RETURNED rows whose
  // "Return for more evidence" has no record on 21 are the phantoms
  const q = S.SHEETS[Q].g;
  q.push(queueRow({ 'TRAINEE': 'Syn Bob', 'RECORD STATUS': 'RETURNED', 'REQUEST ID': 'REQ-PHA' }));
  drafted(q[q.length - 1], 'Synthetic: phantom reason A'); q[q.length - 1][qc('DECISION')] = 'Return for more evidence';
  q.push(queueRow({ 'TRAINEE': 'Syn Cal', 'RECORD STATUS': 'RETURNED', 'REQUEST ID': 'REQ-PHB' }));
  drafted(q[q.length - 1], 'Synthetic: phantom reason B'); q[q.length - 1][qc('DECISION')] = 'Return for more evidence';
  const undo = busyOnce41('queueRequestIds');
  let out = '', err = '';
  try { out = String(fixPhantomsNowV20_1('FIX PHANTOMS')); } catch (e) { err = String(e); } finally { undo(); }
  const again = String(fixPhantomsNowV20_1('FIX PHANTOMS'));
  ok(err === '' && /^PHANTOM REPAIR COMPLETE\n\nReopened : 2\n/.test(out) && out.indexOf('\n' + NOTREC49(2) + '\n') > 0 &&
     out.indexOf('Nothing recorded: ' + BUSY41('queueRequestIds')) > 0 && rows21of41().length === 0 &&
     again === 'No phantoms to fix. The queue and the sign-off log agree.',
     'TR49: the REQUEST ID lock is busy when fixPhantoms reaches the stranded run: it says 2 reopened rows were not recorded and names the call that records them (running it again finds nothing to fix)' + (err ? ' -- ' + err : ''));
  const rec = String(applyStrandedDecisionsV20_1('RECORD STRANDED', 'INCLUDE CLOSED'));
  ok(/Recorded SD-.*Syn Bob/.test(rec) && /Recorded SD-.*Syn Cal/.test(rec) && rows21of41().length === 2,
     'TR49: that call then records both reopened rows');
}
{ // the same repair with nothing busy: no such line
  world(); HELD = false;
  const q = S.SHEETS[Q].g;
  q.push(queueRow({ 'TRAINEE': 'Syn Bob', 'RECORD STATUS': 'RETURNED', 'REQUEST ID': 'REQ-PHA' }));
  drafted(q[q.length - 1], 'Synthetic: phantom reason A');
  const out = String(fixPhantomsNowV20_1('FIX PHANTOMS'));
  ok(/Recorded SD-.*Syn Bob/.test(out) && out.indexOf('Reopened but not recorded') < 0, 'TR49 control: every reopened row recorded, no "Reopened but not recorded" line');
}
{ // RV41-N1: an error other than a busy lock while the REQUEST IDs are written is passed on, not called "(nothing written)"
  world(); HELD = false;
  const real = ensureQueueRequestIdsLockedV20_8_;
  ensureQueueRequestIdsLockedV20_8_ = () => { throw new Error('Synthetic: Service Spreadsheets failed while accessing document'); };
  let out = '', err = '';
  try { out = String(applyStrandedDecisionsV20_1('RECORD STRANDED')); } catch (e) { err = String(e); } finally { ensureQueueRequestIdsLockedV20_8_ = real; }
  ok(err === 'Error: Synthetic: Service Spreadsheets failed while accessing document' && out === '' &&
     !S.SYSLOG.some(l => l.kind === 'STRANDED DECISIONS MIGRATED'),
     'TR49: another error at the start of the stranded run is thrown, as in workMyQueueV20_1 (before TR49 it was reported as a busy lock, "(nothing written)")' + (out ? ' -- ' + out.slice(0, 80) : ''));
}

F.done();
