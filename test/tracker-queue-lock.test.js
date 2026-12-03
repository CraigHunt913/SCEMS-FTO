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

F.done();
