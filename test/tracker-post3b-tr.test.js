// SCEMS v20.8 Phase 3b critic findings on fix8/post3b (TR2-TR5). Each section
// fails on the commit before its fix:
//   TR2  "Record a skill I witnessed" (and the other menu deciders): a blank
//        rationale is refused, not filled in; when Google names nobody the
//        action is refused, never credited to a default person
//   TR3  a new 21 SKILL SIGN-OFF LOG row names the verified actor (ACTIVE tier),
//        not the self-typed DECIDED BY cell; a typed name that is someone else
//        is kept as " (typed: ...)"; attested tiers are unchanged
//   TR4  a response the ledger holds only as a historical acknowledgement
//        (HIST-, RECONCILED) with no evidence row carrying its response ID is
//        listed by the recovery tools for a person to review (a name-and-time
//        candidate is marked CHECK FIRST, never hidden), and never replayed
//        automatically
//   TR5  the texts say what the code does: the matrix rebuild and the queue
//        re-sort after each accepted submission, recorded decision, new
//        master name and closure are existing behaviour; only a manual
//        rebuildSkillMatrix() run and the queue padding cleanup are governed;
//        the queue sort moves recorded rows too (behaviour unchanged)
//   TR6  CLOSE TRAINEE leaves open only clinical-disagreement items; every
//        other item (two-key Advancement reviews included) closes as on
//        54f36cc; a left-open item is still closed by the Medical Director's
//        own filing after the trainee is archived
//   TR7  the comments say rule K2 governs clinical-disagreement items only (the
//        backfill cleanup's wider predicate is kept and noted); pinned
//   TR8  reconciliation preview section 5: a Medical Director item's manual
//        closure is backed only by a K2-valid Medical Director filing, or a
//        two-key release's DECIDED BY 'Training + Medical Director'
//   TR9  one 93 ACCESS LOG grant row per top-level editor-only action (nested
//        guarded calls add none); every refusal keeps its own row
//   TR11 off the live submit event (backfillHubTabV20_1, a hand run, any
//        replay) the Email Address answer is not used for rule K2 (FILED BY
//        decides, with the existing WARN) and 16 EMAIL ADDRESS is not written
//   TR12 a response tab is a decision tab only in the Decision Record's own
//        layouts ('Filed by' at B, or at C with B 'Email Address'); another
//        form with 'Filed by' elsewhere is quarantined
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
  prodTab(TAB.SKILL_EVIDENCE, []);
  tab(TAB.SKILLS, SKILLS_H, [['Syn Trainee Ok', 'Synthetic Skill A', 'Assessment', 'EMT', 3, 3, 'READY FOR VALIDATION', '', '',
    'SYN-A', 1, '', 3, 2]]);
  // the fakes have no gridline control; the matrix rebuild calls it after writing
  const proto = Object.getPrototypeOf(S.SHEETS[TAB.SKILLS]);
  if (!proto.setHiddenGridlines) proto.setHiddenGridlines = function () { return this; };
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

// ================================================================= //
section('TR3  the permanent DECIDED BY is the verified actor, with what was typed when it differs');
// ================================================================= //
const QCOL = h => col(TAB.SKILL_VALIDATION, h);
function decisionWorld(typed, registryRows) {
  skillWorld();
  prodTab(TAB.REGISTRY, registryRows === undefined
    ? [{ 'PERSON ID': 'P-SYN-L1', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Leader Lee', 'EMAIL': String(CONFIG.TCO_EMAIL), 'ROLE': 'TRAINING_DIVISION', 'ACTIVE': 'Y' }]
    : registryRows);
  prodTab(TAB.SKILL_VALIDATION, [{ 'Ready since': daysAgo(9), 'TRAINEE': 'Syn Trainee Ok', 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic Skill A',
    'DECISION': 'Approve sign-off', 'DECIDED BY': typed, 'DECISION DATE': daysAgo(1), 'Reason for the decision': 'Synthetic: thresholds reviewed',
    'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-TR3' }]);
}
const signedBy = () => { const r = dataRows(TAB.SKILL_SIGNOFF); return r.length === 1 ? String(r[0][col(TAB.SKILL_SIGNOFF, 'DECIDED BY')]) : '(' + r.length + ' rows)'; };
const signedPid = () => String((dataRows(TAB.SKILL_SIGNOFF)[0] || [])[col(TAB.SKILL_SIGNOFF, 'DECIDED BY PERSON ID')] || '');
const matrixSignedBy = () => { const m = S.SHEETS[TAB.SKILLS].g.slice(4).filter(r => r && r[0]); const i = SKILL_MATRIX_HEADERS_V19.indexOf('SIGNED BY');
  return m.length === 1 && i >= 0 ? String(m[0][i]) : '(no matrix row)'; };
const record = () => String(recordDecisionForRowV20_1_(5));
[['Syn Somebody Else', 'Syn Leader Lee (typed: Syn Somebody Else)', 'a typed name of someone else'],
 ['Dr. Syn Leader Lee', 'Syn Leader Lee', 'the actor\'s registry name with one leading "Dr." title'],
 ['  syn  LEADER lee ', 'Syn Leader Lee', 'the actor\'s registry name in other case and spacing'],
 ['Dr. Dr. Syn Leader Lee', 'Syn Leader Lee (typed: Dr. Dr. Syn Leader Lee)', 'two titles (only one is ignored)'],
 ['Syn Leader', 'Syn Leader Lee (typed: Syn Leader)', 'a partial name']].forEach(([typed, want, what]) => {
  decisionWorld(typed); asLeader();
  const out = record();
  ok(/^Recorded SD-/.test(out) && signedBy() === want, 'ACTIVE tier, ' + what + ': 21 DECIDED BY reads "' + want + '" (got "' + signedBy() + '")');
});
decisionWorld('Syn Somebody Else'); asLeader(); record();
ok(matrixSignedBy() === 'Syn Leader Lee (typed: Syn Somebody Else)' && signedPid() === 'P-SYN-L1',
   'the matrix SIGNED BY follows the permanent row, and DECIDED BY PERSON ID is still the registry PERSON ID');
ok(String(dataRows(TAB.SKILL_VALIDATION)[0][QCOL('DECIDED BY')]) === 'Syn Somebody Else', 'the queue cell itself is left as typed');
decisionWorld(String(CONFIG.TCO_EMAIL).toUpperCase()); asLeader(); record();
ok(signedBy() === 'Syn Leader Lee', 'ACTIVE tier, the acting email typed (any case): the registry name, no "typed" note');
// No single active registry row for the email: the email itself.
const emailRow = { 'PERSON ID': 'P-SYN-L1', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Leader Lee', 'EMAIL': String(CONFIG.TCO_EMAIL), 'ROLE': 'TRAINING_DIVISION', 'ACTIVE': 'Y' };
[[[], 'no registry row'],
 [[emailRow, Object.assign({}, emailRow, { 'PERSON ID': 'P-SYN-L2', 'DISPLAY NAME': 'Syn Leader Two' })], 'two active registry rows'],
 [[Object.assign({}, emailRow, { 'ACTIVE': 'N' })], 'only an inactive registry row']].forEach(([rows, what]) => {
  decisionWorld('Syn Somebody Else', rows); asLeader(); record();
  ok(signedBy() === LEADER() + ' (typed: Syn Somebody Else)', 'ACTIVE tier, ' + what + ': the acting email, with the typed name kept');
  decisionWorld(String(CONFIG.TCO_EMAIL), rows); asLeader(); record();
  ok(signedBy() === LEADER(), 'ACTIVE tier, ' + what + ', the email typed: the email alone');
});
// Attested tiers keep the stamp on the typed text.
decisionWorld('Syn Somebody Else'); asUnnamed(); record();
ok(signedBy() === 'Syn Somebody Else [IDENTITY EFFECTIVE, ATTESTED]', 'EFFECTIVE tier: the typed text with the attested stamp, as before');
// Existing rows are never rewritten.
decisionWorld('Syn Somebody Else'); asLeader();
const oldRow = F.prodRow(TAB.SKILL_SIGNOFF, { 'DECISION ID': 'SD-SYN-OLD', 'TIMESTAMP': daysAgo(40), 'TRAINEE': 'Syn Trainee Ok', 'SKILL ID': 'SYN-B',
  'SKILL': 'Synthetic Skill B', 'DECISION': 'Approve sign-off', 'DECIDED BY': 'Syn Old Typed Name', 'REQUEST ID': 'REQ-SYN-OLD' });
S.SHEETS[TAB.SKILL_SIGNOFF].g.push(oldRow.slice());
record();
const after = dataRows(TAB.SKILL_SIGNOFF);
ok(after.length === 2 && JSON.stringify(after[0]) === JSON.stringify(oldRow) &&
   String(after[1][col(TAB.SKILL_SIGNOFF, 'DECIDED BY')]) === 'Syn Leader Lee (typed: Syn Somebody Else)',
   'an existing 21 row is left exactly as it was; only the new row names the verified actor');

// ================================================================= //
section('TR4  historical acknowledgements with no evidence are listed for review, never replayed by the bulk tools');
// ================================================================= //
const AW = ['Synthetic airway skill one', 'Synthetic airway skill two'];
const COMB = FORM_TITLES.SKILLS_COMBINED;
const skItem = (t, type, v, rows) => ({ getItem: () => ({ getTitle: () => t, getType: () => type, asGridItem: () => ({ getRows: () => rows }) }), getResponse: () => v });
const skResp = (rid, when, trainee) => ({ getId: () => rid, getRespondentEmail: () => '', getTimestamp: () => when,
  getItemResponses: () => [skItem('FTO name', 'TEXT', 'Syn Hist Fto'), skItem('Trainee', 'TEXT', trainee || 'Syn Hist Trainee'),
    skItem('Shift date', 'DATE', when.getFullYear() + '-' + String(when.getMonth() + 1).padStart(2, '0') + '-' + String(when.getDate()).padStart(2, '0')),
    skItem('Airway / Ventilation', 'GRID', ['Performed with coaching', null], AW), skItem('Attestation', 'CHECKBOX', ['yes'])] });
const histRow = (rid, extra) => Object.assign({ 'LEDGER KEY': 'HIST-FORMCOMB-' + rid, 'FORM ID': 'FORMCOMB', 'RESPONSE ID': rid, 'FORM TITLE': COMB,
  'KIND': 'historical', 'STATE': 'RECONCILED', 'DETAIL': 'Pre-v20.1 processing acknowledged; data present via original pipeline.' }, extra || {});
const EVH = F.PROD_HEADERS[TAB.SKILL_EVIDENCE];
const evRow = o => F.prodRow(TAB.SKILL_EVIDENCE, Object.assign({ 'EVENT ID': 'EV-SYN-' + Math.random().toString(36).slice(2, 8), 'SKILL ID': 'SYN-AW-0',
  'SKILL': AW[0], 'FTO': 'Syn Hist Fto', 'TRAINEE': 'Syn Hist Trainee' }, o));
const D1 = new Date(2026, 6, 1, 12), D2 = new Date(2026, 6, 2, 12), D3 = new Date(2026, 6, 3, 12), D4 = new Date(2026, 6, 4, 12), D5 = new Date(2026, 6, 5, 12);
function histWorld() {
  F.reset();
  S.ACTIVE = 'owner@example.invalid'; S.EFFECTIVE = 'owner@example.invalid'; S.UI = false;
  prodTab(TAB.LEDGER, [
    histRow('R-HIST-LOST'),                                                  // historical only, no evidence: listed
    histRow('R-HIST-RID'),                                                   // historical, evidence by SOURCE RESPONSE ID
    histRow('R-HIST-NAME'),                                                  // historical, evidence by name and time (no response id)
    histRow('R-HIST-LATER'),                                                 // historical, then processed by its handler
    { 'LEDGER KEY': 'FORM-FORMCOMB-R-HIST-LATER', 'FORM ID': 'FORMCOMB', 'RESPONSE ID': 'R-HIST-LATER', 'FORM TITLE': COMB, 'KIND': 'skills', 'STATE': 'PROCESSED' }]);
  prodTab(TAB.SKILL_EVIDENCE, []);
  S.SHEETS[TAB.SKILL_EVIDENCE].g.push(evRow({ 'TIMESTAMP': D2, 'SHIFT DATE': D2, 'SOURCE FORM': COMB, 'SOURCE RESPONSE ID': 'R-HIST-RID', 'Accepted?': 'ACCEPTED' }));
  S.SHEETS[TAB.SKILL_EVIDENCE].g.push(evRow({ 'TIMESTAMP': new Date(D3.getTime() + 5 * 60000), 'SHIFT DATE': D3, 'SOURCE FORM': COMB, 'Accepted?': 'ACCEPTED' }));
  prodTab(TAB.SKILL_SIGNOFF, []); prodTab(TAB.SKILL_VALIDATION, []); tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Hist Trainee', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active', 'Training officer': 'Syn Hist Fto' },
    { 'Trainee': 'Syn New Trainee', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active', 'Training officer': 'Syn Hist Fto' }]);
  prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Hist Fto', 'TRAINS EMT': 'Y', 'ACTIVE': 'Y' }]);
  prodTab(TAB.CATALOG, AW.map((sk, i) => ({ 'SKILL ID': 'SYN-AW-' + i, 'DOMAIN': 'Airway / Ventilation', 'SKILL': sk, 'EMT REQUIRED': 'Yes', 'AEMT REQUIRED': 'Yes',
    'PARAMEDIC REQUIRED': 'Yes', 'ACTIVE': 'Yes', 'MIN SUCCESSFUL REPS': 1, 'MIN INDEPENDENT REPS': 1, 'MIN DISTINCT DATES': 1, 'MIN DISTINCT FTOS': 1, 'APPROVAL STATUS': 'APPROVED' })));
  const resps = [skResp('R-HIST-LOST', D1), skResp('R-HIST-RID', D2), skResp('R-HIST-NAME', D3), skResp('R-HIST-LATER', D4),
    skResp('R-NEVER-SEEN', D5, 'Syn New Trainee')];
  S.FORMS.FORMCOMB = { getId: () => 'FORMCOMB', getTitle: () => COMB, getResponses: () => resps, getResponse: id => resps.find(r => r.getId() === id) || null };
  S.PROPS.FORM_IDS = JSON.stringify(['FORMCOMB']);
}
const evFor = rid => S.SHEETS[TAB.SKILL_EVIDENCE].g.slice(4).filter(r => r && r[EVH.indexOf('SOURCE RESPONSE ID')] === rid).length;
const lostLine = 'replayResponseV20_1("FORMCOMB","R-HIST-LOST")';
const line = (txt, rid) => (txt.split('\n').find(l => l.indexOf('replayResponseV20_1("FORMCOMB","' + rid + '")') >= 0) || '');
// R-HIST-LOST: no evidence at all; R-HIST-NAME: no row with its response ID, but a row by name and time (CHECK FIRST);
// R-HIST-RID (evidence by response ID) and R-HIST-LATER (a later handler row) are not listed.
const onlyLost = txt => line(txt, 'R-HIST-LOST') && !/CHECK FIRST/.test(line(txt, 'R-HIST-LOST')) &&
  /CHECK FIRST/.test(line(txt, 'R-HIST-NAME')) && !line(txt, 'R-HIST-RID') && !line(txt, 'R-HIST-LATER') &&
  /1 with no evidence found; 1 where no row carries its response ID, but a row for the same trainee and FTO near that time or shift day exists: check it before any replay \(marked CHECK FIRST\):/.test(txt);
const PHRASE = 'acknowledged as historical, no evidence found — needs a person to review; replay one with replayResponseV20_1 after approval';

histWorld();
const rec4 = String(reconcileIngestionV20_1());
ok(onlyLost(rec4) && rec4.indexOf('HISTORICAL RESPONSES (2): ' + PHRASE) >= 0,
   'reconcileIngestionV20_1 lists the historical responses with no evidence by response ID, with the review wording; a name-and-time candidate is marked CHECK FIRST, never hidden');
ok(rec4.indexOf('missing downstream: R-NEVER-SEEN') >= 0 && rec4.indexOf('1 response(s) need replay.') >= 0,
   'and still lists the response never in the ledger as missing (counted apart from the historical one)');
histWorld();
const pv4 = String(catchUpUnprocessedPreview());
ok(onlyLost(pv4) && pv4.indexOf(PHRASE) >= 0 && /1 never processed, 2 acknowledged as historical with no evidence by response ID/.test(pv4) &&
   /^1 response\(s\) would be replayed/m.test(pv4),
   'catchUpUnprocessedPreview lists it separately; only the never-processed response would be replayed');
ok(evFor('R-HIST-LOST') === 0 && evFor('R-NEVER-SEEN') === 0, 'the preview writes nothing');
histWorld();
const run4 = String(catchUpUnprocessed());
ok(evFor('R-HIST-LOST') === 0 && evFor('R-HIST-NAME') === 0 && evFor('R-NEVER-SEEN') > 0 && /^1 of 1 replayed\./m.test(run4) && onlyLost(run4),
   'catchUpUnprocessed replays only the never-processed response; the historical ones are listed, not replayed');
histWorld();
const rm4 = String(replayMissingSinceV20_1_(''));
ok(evFor('R-HIST-LOST') === 0 && evFor('R-NEVER-SEEN') > 0 && rm4.indexOf('Not replayed, ' + PHRASE + ' : 2') >= 0 &&
   /Skipped, already in the ledger : 2/.test(rm4) && onlyLost(rm4) && evFor('R-HIST-NAME') === 0,
   'replayMissingSinceV20_1_ (recover lost submissions) lists them and replays neither; the 2 with response-ID evidence or a later row stay "already in the ledger"');
histWorld();
replayResponseV20_1('FORMCOMB', 'R-HIST-LOST');
ok(evFor('R-HIST-LOST') > 0, 'the documented one-by-one recovery after approval, replayResponseV20_1, still records it');
const rec4b = String(reconcileIngestionV20_1());
ok(!line(rec4b, 'R-HIST-LOST'), 'and once it has evidence (and a handler ledger row) it is no longer listed');
// TR16 (round 3): the historical check runs before the cutoff, so the listing does not depend on it.
histWorld();
const rm16 = String(replayMissingSinceV20_1_('8/5/2026'));
ok(onlyLost(rm16) && rm16.indexOf('Not replayed, ' + PHRASE + ' : 2') >= 0 &&
   /Skipped, submitted before the cutoff \(their data survived inside the restored sheets\) : 3/.test(rm16) &&
   evFor('R-HIST-LOST') === 0 && evFor('R-NEVER-SEEN') === 0,
   'TR16: with the cutoff 8/5/2026 they are still listed (not counted as "submitted before the cutoff"), and nothing is replayed');
histWorld();
const logged16 = []; const realLog16 = Logger.log; Logger.log = m => logged16.push(String(m));
stepE_replayLostResponses();
Logger.log = realLog16;
ok(logged16.some(m => onlyLost(m) && m.indexOf('Not replayed, ' + PHRASE + ' : 2') >= 0) && evFor('R-HIST-LOST') === 0,
   'TR16: stepE_replayLostResponses (which always passes 8/5/2026) lists them too');
histWorld();
const rm16b = String(replayMissingSinceV20_1_('6/1/2026'));
ok(onlyLost(rm16b) && /Skipped, submitted before the cutoff[^:]*: 0/.test(rm16b) && evFor('R-NEVER-SEEN') > 0,
   'TR16: a cutoff before them changes nothing: listed, and the never-ledgered response is replayed as before');
const item7 = F.code().slice(F.code().indexOf("L.push('7. SKILLS QUICK LOG RESPONSES WITH NO EVIDENCE"), F.code().indexOf('sg.tabs.forEach(function (t) {'));
ok(/The read-only listings reconcileIngestionV20_1 and catchUpUnprocessedPreview\(\) list, by response ID/.test(item7) &&
   /they replay nothing/.test(item7) && item7.indexOf('recoverLostSubmissionsV20_2') < 0,
   'TR16: reconciliationPreviewV20_8 item 7 points at the read-only listings only, not at recoverLostSubmissionsV20_2');
// The handover form is not judged by this rule.
histWorld();
ok(typeof historicalAckGapsV20_8_ === 'function' &&
   historicalAckGapsV20_8_(readTableV20_1_(TAB.LEDGER, 4)).kind(skResp('R-HIST-LOST', D1), FORM_TITLES.HANDOVER) === '',
   'a historical response of the handover form is not judged by 19 evidence (its record is a 93 ACCESS LOG row)');

// ================================================================= //
section('TR5  the rebuild-and-sort texts match the code (texts only; the rebuild and the sort are unchanged)');
// ================================================================= //
const fs5 = require('fs'), path5 = require('path');
const src5 = f => fs5.readFileSync(path5.join(__dirname, '..', 'tracker', f), 'utf8');
const s40 = src5('40_skills.gs'), s35 = src5('35_operations.gs'), s90 = src5('90_recovery.gs');
const holdCmt = s40.slice(s40.lastIndexOf('/* ----', s40.indexOf('var SKILL_HOLD_STATES_V20_8')), s40.indexOf('var SKILL_HOLD_STATES_V20_8'));
ok(!/None of them rebuilds: running the rebuild on production is\s+\*\s+a governed step/.test(holdCmt) &&
   /the rebuild itself is routine, existing behaviour/.test(holdCmt) && /only a MANUAL run of\s+\*\s+rebuildSkillMatrix\(\)/.test(holdCmt) &&
   /queue\s+\*\s+padding cleanup \(reconciliationPreviewV20_8 item 6\)/.test(holdCmt),
   'the comment above SKILL_HOLD_STATES_V20_8: the routine rebuild and sort are existing behaviour; a manual run and the padding cleanup are governed');
const code5 = F.code();
const item6 = code5.slice(code5.indexOf("L.push('6. CHECKBOX PADDING ON "), code5.indexOf("var sg = p.skillsGaps;"));
ok(/Queue rows already move without this step/.test(item6) && /re-sorts the whole/.test(item6) &&
   /Only this padding cleanup and a'\);\s*L\.push\('      manual rebuildSkillMatrix\(\) run are the governed steps; the routine rebuild and sort are not\./.test(item6),
   'reconciliationPreviewV20_8 item 6 says queue rows already move on every rebuild, and only the cleanup and a manual rebuild are governed');
ok(!/leaving recorded rows in place/.test(s35) && /Recorded, returned and\s*\/\/ cancelled rows move too; nothing stays in place/.test(s35),
   'the queue refresh no longer claims recorded rows stay in place');
const sortDoc = s35.slice(s35.lastIndexOf('/**', s35.indexOf('function sortQueueByTraineeV20_(')), s35.indexOf('function sortQueueByTraineeV20_('));
ok(/recorded ones included;\s+\*\s+none stays in place/.test(sortDoc), 'the sortQueueByTraineeV20_ description says every row moves, recorded ones included');
ok(!/the rebuild itself stays a governed, owner-approved step/.test(s35) && /only a manual rebuildSkillMatrix\(\) run on production is\s*\/\/ the governed, owner-approved step/.test(s35),
   'the dailyChecks drift comment says only a manual rebuild is the governed step');
const prev4 = code5.slice(code5.indexOf("L.push('4. GOVERNED STEP : "), code5.indexOf("NOTHING WAS CHANGED.", code5.indexOf("L.push('4. GOVERNED STEP : ")));
ok(/by hand on production/.test(prev4) && /already run on'\);\s*L\.push\('      their own, as existing behaviour, after every accepted skills submission/.test(prev4),
   'the rebuild preview says the same rebuild and re-sort already run on their own after each accepted submission');
ok(/rebuilds it anyway \(existing behaviour\); running rebuildSkillMatrix\(\) by hand/.test(s40),
   'the health-check drift line says the next submission rebuilds it anyway and only a manual run is governed');
ok(!/every queue or header change is its own governed action/.test(s90), 'the reconciliation preview header no longer calls every queue change governed');
// Behaviour pin (unchanged): the sort moves a RECORDED row; it does not stay in place.
F.reset();
const QH = F.PROD_HEADERS[TAB.SKILL_VALIDATION];
const qrow = (t, sk, st) => { const r = new Array(QH.length).fill(''); r[1] = t; r[2] = 'SYN-' + sk; r[4] = sk; r[11] = st; return r; };
tab(TAB.SKILL_VALIDATION, QH, [qrow('Syn Zed', 'Skill Z', 'RECORDED'), qrow('Syn Amy', 'Skill A', 'OPEN'), qrow('Syn Bob', 'Skill B', 'OPEN')]);
let sorted = false;
const qs = S.SHEETS[TAB.SKILL_VALIDATION];
const rangeProto = Object.getPrototypeOf(qs.getRange(5, 1, 1, 1));
const hadSort = rangeProto.sort;
rangeProto.sort = function (specs) {   // the fakes' Range has no sort: a multi-key text sort over the range
  sorted = true;
  const vals = this.getValues();
  vals.sort((a, b) => { for (const sp of specs) { const x = String(a[sp.column - 1]), y = String(b[sp.column - 1]); if (x !== y) return (x < y ? -1 : 1) * (sp.ascending ? 1 : -1); } return 0; });
  this.setValues(vals); return this;
};
sortQueueByTraineeV20_(qs);
rangeProto.sort = hadSort;
ok(sorted && qs.g[4][1] === 'Syn Amy' && qs.g[5][1] === 'Syn Bob' && qs.g[6][1] === 'Syn Zed' && qs.g[6][11] === 'RECORDED',
   'behaviour pin: the RECORDED row at row 5 moves to row 7 (the sort covers recorded rows; unchanged by TR5)');

// ================================================================= //
section('TR6  CLOSE TRAINEE leaves open only clinical-disagreement items, and the Medical Director can still close them');
// ================================================================= //
const DAY6 = 86400000;
function closeUi6(name) {
  const log = { alerts: [] };
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { log.alerts.push(Array.prototype.slice.call(arguments).join(' | ')); return 'OK'; },
    prompt: () => ({ getSelectedButton: () => 'OK', getResponseText: () => name })
  });
  return log;
}
const Q6 = (item, owner, decision, decidedBy, who) => [new Date(Date.now() - 2 * DAY6), who || 'Syn Trainee Alpha', item, owner,
  '', decision || '', decidedBy || '', '', '', ''];
function closeWorld6(queueRows, level, phase) {
  F.reset(); S.UI = true;
  S.ACTIVE = S.EFFECTIVE = String(CONFIG.TCO_EMAIL);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': level || 'EMT', 'Current Phase': phase || 'Phase 2', 'Program status': 'Active', 'Phase started': daysAgo(30) },
                       { 'Trainee': 'Syn Trainee Bravo', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-MD', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Medical Director', 'EMAIL': 'syn.md@example.invalid',
    'ROLE': 'Medical Director', 'ACTIVE': 'Y' }]);
  prodTab(TAB.ARCHIVE, []); prodTab(TAB.SKILL_VALIDATION, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], queueRows);
}
const qRow6 = n => S.SHEETS[TAB.QUEUE].g[n - 1];
const close6 = name => { const ui6 = closeUi6(name); const o = String(closeTraineeV20_1()); SpreadsheetApp.getUi = realGetUi; return { out: o, ui: ui6 }; };
const file6 = (by, role, itemType, decision, trainee) => {
  const row = [new Date(Date.now() - 60000), by, role, trainee || 'Syn Trainee Alpha', itemType, decision, 'Synthetic rationale', new Date()];
  S.SHEETS[TAB.DECISIONS].g.push(row.concat(['']));
  decisionAlerts_(row.slice(), '');
};
closeWorld6([
  Q6('Clinical disagreement : Medical Director review', 'Medical Director'),                    // row 5: stays open
  Q6('Advancement review', 'Division Chief of Training', '', 'AWAITING MEDICAL DIRECTOR'),      // row 6: closes (as on 54f36cc)
  Q6('Audit flag review', 'Medical Director'),                                                   // row 7: closes
  Q6('NRT outcome : extend / reassign / release', 'Medical Director'),                           // row 8: closes
  Q6('Urgent concern follow-up', 'Division Chief of Training'),                                  // row 9: closes
  Q6('Advancement review', 'Division Chief of Training', 'Approved', 'Division Chief of Training'), // row 10: already closed
  Q6('Clinical disagreement : Medical Director review', 'Medical Director', '', '', 'Syn Trainee Bravo')  // row 11: another trainee
]);
const b10 = JSON.stringify(qRow6(10)), b11 = JSON.stringify(qRow6(11));
S.SYSLOG = [];
let c6 = close6('Syn Trainee Alpha');
ok(qRow6(5)[5] === '' && qRow6(5)[6] === '' && qRow6(5)[7] === '', 'row 5, the clinical-disagreement item: left OPEN, untouched');
[6, 7, 8, 9].forEach(n => ok(qRow6(n)[5] === 'Closed : trainee released' && qRow6(n)[6] === 'System' && qRow6(n)[7] instanceof Date,
  'row ' + n + ' (' + qRow6(n)[2] + ', OWNER ' + qRow6(n)[3] + '): closes exactly as on 54f36cc ("Closed : trainee released", System, dated)'));
ok(JSON.stringify(qRow6(10)) === b10 && JSON.stringify(qRow6(11)) === b11, 'a closed item and another trainee\'s clinical item are untouched');
ok(/ 4 decision item\(s\) closed, 1 clinical-disagreement item\(s\) left OPEN for the Medical Director on record \(it closes when the Medical Director on record files the Training Decision Record, Item type Clinical disagreement, role Medical Director; a filing by anyone else leaves it open\): 12 DECISION QUEUE row 5: Clinical disagreement : Medical Director review\./.test(c6.out) &&
   !/close only on a Medical Director filing/.test(c6.out) && c6.ui.alerts[0] === c6.out,
   'the close result counts 4 closed and says how the one clinical item is settled, without promising a filing for anything else');
ok(S.SYSLOG.filter(l => l.kind === 'TRAINEE CLOSED : CLINICAL DISAGREEMENT LEFT OPEN' && l.lvl === 'WARN').length === 1 &&
   S.SYSLOG.filter(l => l.kind === 'TRAINEE CLOSED' && / 4 decision item\(s\) closed \| 1 clinical-disagreement item\(s\) left OPEN/.test(l.detail)).length === 1 &&
   !S.SYSLOG.some(l => l.kind === 'TRAINEE CLOSED : MEDICAL DIRECTOR ITEMS LEFT OPEN'),
   '18 SYSTEM LOG: the TRAINEE CLOSED row and one WARN row name it');
// The master row is archived and cleared. A filing by someone else leaves it open; the Medical Director on record closes it.
ok(!masterTraineeRowsV20_1_().some(m => m.norm === normalizeNameV20_1_('Syn Trainee Alpha')), 'precondition: the trainee is no longer on 01 TRAINEE MASTER');
file6('Syn Somebody Else', 'Medical Director', 'Clinical disagreement', 'Cleared to continue');
ok(qRow6(5)[5] === '', 'after the close, a Medical Director-role filing by someone not on record leaves it open (K2)');
file6('Syn Medical Director', 'Medical Director', 'Clinical disagreement', 'Cleared to continue');
ok(qRow6(5)[5] === 'Cleared to continue' && qRow6(5)[6] === 'Medical Director' && qRow6(5)[7] instanceof Date && decisionQueueRowClosedV20_8_(qRow6(5)),
   'after the close and archive, the Medical Director on record\'s filing closes it');
// The reviewed scenario: a Paramedic Advancement review AWAITING MEDICAL DIRECTOR closes with the trainee, as on 54f36cc.
closeWorld6([Q6('Advancement review', 'Division Chief of Training')], 'Paramedic', 'Phase 4');
file6('Syn Division Chief', 'Division Chief of Training', 'Advancement review', 'Approved');
ok(qRow6(5)[6] === 'AWAITING MEDICAL DIRECTOR' && qRow6(5)[5] === '', 'precondition: after the Division key the Paramedic Advancement review reads AWAITING MEDICAL DIRECTOR');
c6 = close6('Syn Trainee Alpha');
ok(qRow6(5)[5] === 'Closed : trainee released' && qRow6(5)[6] === 'System' && / 1 decision item\(s\) closed, 0 open skill request/.test(c6.out) &&
   !/left OPEN/.test(c6.out),
   'CLOSE TRAINEE closes it ("Closed : trainee released", System), so it no longer stays open for good');

// ================================================================= //
section('TR7  rule K2 governs clinical-disagreement items; the comments say so');
// ================================================================= //
{
  const s35b = src5('35_operations.gs'), s90b = src5('90_recovery.gs');
  const da = s35b.slice(s35b.indexOf('// ---------- clinical disagreement : the Medical Director decides'), s35b.indexOf("if (key === 'Clinical' && qRow > 0)"));
  ok(/K2 applies to clinical-disagreement items\s*\/\/\s*only/.test(da) && !/the rule the backfill cleanup and\s*\/\/\s*CLOSE TRAINEE use/.test(da) &&
     /The backfill cleanup keeps the wider predicate/.test(da),
     'decisionAlerts_: K2 applies to clinical-disagreement items only; other items the predicate selects close on their own key');
  const qd = s90b.slice(s90b.lastIndexOf('/**', s90b.indexOf('function queueItemForMedicalDirectorV20_8_(')), s90b.indexOf('function queueItemForMedicalDirectorV20_8_('));
  ok(!/Such an item closes only on a Medical Director filing, never by a System\s+\*\s+cleanup/.test(qd) &&
     /rule K2 \(only the Medical Director on record closes\s+\*\s+it\) applies to the clinical-disagreement items among them/.test(qd),
     'queueItemForMedicalDirectorV20_8_ no longer says every item it selects closes only on a Medical Director filing');
  ok(/this predicate is wider than the items rule\s*\/\/\s*K2 governs/.test(s90b), 'the backfill cleanup notes that its wider predicate is deliberate');
}
// Pins (behaviour unchanged by TR7): which filings close which item.
closeWorld6([Q6('NRT outcome : extend / reassign / release', 'Medical Director'), Q6('Clinical disagreement : Medical Director review', 'Medical Director')]);
ok(queueItemForMedicalDirectorV20_8_(qRow6(5)) && !clinicalDisagreementItemV20_8_(qRow6(5)) && clinicalDisagreementItemV20_8_(qRow6(6)),
   'pin: an NRT item owned by the Medical Director is selected by the wide predicate but is not a clinical-disagreement item');
file6('Syn Somebody Else', 'Division Chief of Training', 'NRT outcome', 'Extend');
file6('Syn Somebody Else', 'Medical Director', 'Clinical disagreement', 'Cleared to continue');
ok(qRow6(5)[5] === 'Extend' && qRow6(6)[5] === '',
   'pin: the NRT item closes on its own key\'s filing; the clinical-disagreement item stays open for a filer not on record (K2)');

// ================================================================= //
section('TR8  section 5: a Medical Director item closed by hand is backed only by the Medical Director\'s own filing');
// ================================================================= //
const DEC8_H = F.PROD_HEADERS['16 DECISIONS RAW'].concat(['EMAIL ADDRESS']);
const MDN = 'Syn Medical Director', MDE = 'syn.md@example.invalid';
function planWorld8(queueRow, filings, master) {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.REFLECT, []); prodTab(TAB.URGENT, []);
  tab(TAB.DECISIONS, DEC8_H, filings.map(f => [f.at || new Date(Date.now() - 3600000), f.by, f.role, 'Syn Trainee Alpha', f.item, f.decision || 'Reviewed : No Action',
    'Synthetic', '', f.phase || '', f.email || '']));
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], [queueRow]);
  prodTab(TAB.MASTER, master || [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'Paramedic', 'Current Phase': 'Phase 4', 'Program status': 'Active' }]);
  prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-MD', 'TYPE': 'LEADER', 'DISPLAY NAME': MDN, 'EMAIL': MDE, 'ROLE': 'Medical Director', 'ACTIVE': 'Y' }]);
}
const closedQ8 = (item, owner, decision, decidedBy) => [new Date(Date.now() - 86400000), 'Syn Trainee Alpha', item, owner, '', decision, decidedBy, new Date(), '', ''];
const flagged8 = () => reconciliationPlanV20_8_().unbackedClosures.map(x => x.row).indexOf(5) >= 0;
const CLIN = closedQ8('Clinical disagreement : Medical Director review', 'Medical Director', 'Reviewed : No Action', 'Medical Director');
[[[{ by: 'Syn Impostor', role: 'Medical Director', item: 'Clinical disagreement' }], true, 'a filing in the Medical Director role by someone not on record'],
 [[{ by: MDN, role: 'Division Chief of Training', item: 'Clinical disagreement' }], true, 'a filing by the Medical Director\'s name in another role'],
 [[{ by: MDN, role: 'Medical Director', item: 'Clinical disagreement', email: 'someone.else@example.invalid' }], true,
  'a filing naming the Medical Director whose verified email is someone else\'s (the email decides)'],
 [[], true, 'no filing at all (control)'],
 [[{ by: 'Dr. ' + MDN, role: 'Medical Director', item: 'Clinical disagreement' }], false, 'the Medical Director on record by FILED BY (one leading "Dr." ignored)'],
 [[{ by: 'Syn Typed Name', role: 'Medical Director', item: 'Clinical disagreement', email: MDE }], false, 'the Medical Director on record by the verified email on 16']
].forEach(([filings, want, what]) => {
  planWorld8(CLIN, filings);
  ok(flagged8() === want, 'clinical item closed by hand after ' + what + ': ' + (want ? 'flagged as unbacked' : 'backed'));
});
// Two-key release: DECIDED BY 'Training + Medical Director' backs it only with both keys on 16 since Raised (TR19);
// a hand closure of a Medical Director advancement does not.
// Round 3 TR19 (declared): this assertion read "closed by both keys (DECIDED BY ...) is backed" with no 16 rows at
// all; the words alone no longer back it, so that case is now FLAGGED, and the backed control has both keys on 16.
planWorld8(closedQ8('Advancement review', 'Division Chief of Training', 'Approved', 'Training + Medical Director'), []);
ok(flagged8(), 'TR19: a hand closure typed "Training + Medical Director" with no 16 rows is FLAGGED');
const DIV8 = { by: 'Syn Division Chief', role: 'Division Chief of Training', item: 'Advancement review', decision: 'Approved', phase: 'Phase 4' };
const MDK8 = { by: MDN, role: 'Medical Director', item: 'Advancement review', decision: 'Released', phase: 'Phase 4' };
const TWO8 = closedQ8('Advancement review', 'Division Chief of Training', 'Released', 'Training + Medical Director');
planWorld8(TWO8, [DIV8, MDK8]);
ok(!flagged8(), 'TR19: with both release keys on 16 since it was raised (Division, and the Medical Director on record), it is backed');
[[[DIV8], 'only the Division key on 16'],
 [[MDK8], 'only the Medical Director key on 16'],
 [[DIV8, Object.assign({}, MDK8, { by: 'Syn Impostor' })], 'a Medical Director-role key by someone not on record'],
 [[DIV8, Object.assign({}, MDK8, { by: 'Syn Division Chief' })], 'both keys by the same filer'],
 [[Object.assign({}, DIV8, { at: new Date(Date.now() - 3 * 86400000) }), MDK8], 'the Division key filed before the item was raised'],
 [[DIV8, Object.assign({}, MDK8, { phase: 'Phase 3' })], 'a Medical Director filing not stamped Phase 4 (not a release key)']
].forEach(([filings, what]) => {
  planWorld8(TWO8, filings);
  ok(flagged8(), 'TR19: "Training + Medical Director" with ' + what + ': FLAGGED');
});
// Round 4 TR22 (RV3BTR3-DEC-2): rule K1 first, as the release itself (releaseKeysV20_8_). planWorld8's optional third
// argument replaces the master rows (default unchanged).
const PMD22 = { 'Trainee': 'Syn Trainee Alpha', 'Level': 'Paramedic', 'Current Phase': 'Phase 4', 'Program status': 'Active' };
planWorld8(TWO8, [DIV8, MDK8], [PMD22, Object.assign({}, PMD22, { 'Current Phase': 'Phase 2' })]);
const rk22 = releaseKeysV20_8_('Syn Trainee Alpha');
ok(rk22.ambiguous && !rk22.complete && flagged8(),
   'TR22: the name on two active master rows (K1: the release counts no key): a closure typed "Training + Medical Director" ' +
   'with both keys on 16 is FLAGGED');
planWorld8(TWO8, [DIV8, MDK8], [Object.assign({}, PMD22, { 'Current Phase': 'Phase 2', 'Program status': 'Closed / Released' }), PMD22]);
ok(!releaseKeysV20_8_('Syn Trainee Alpha').ambiguous && !flagged8(),
   'TR22 control: two master rows of the name, exactly one active (K1 resolves it): both keys on 16 back it');
planWorld8(TWO8, [DIV8, MDK8], [{ 'Trainee': 'Syn Trainee Bravo', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
ok(traineeRecordV19_('Syn Trainee Alpha') === null && !flagged8(),
   'TR22: the name no longer on the master (archived): judged on 16 alone, both keys back it, as before');
planWorld8(TWO8, [DIV8], [{ 'Trainee': 'Syn Trainee Bravo', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
ok(flagged8(), 'TR22: archived with only the Division key on 16: FLAGGED, as before');
// Round 5 TR31 (RV3BTR4-DEC-2): K1 counts against the closure only while MORE THAN ONE row of the name is active, the
// case the release refuses. A re-enrolled trainee keeps an old cleared row; once the release closes the current row,
// no row is active, and the system's own genuine two-key closure is judged on 16 alone, as for an archived name.
const REENROLLED31 = st => [Object.assign({}, PMD22, { 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Cleared' }),
                            Object.assign({}, PMD22, { 'Program status': st })];
planWorld8(TWO8, [DIV8, MDK8], REENROLLED31('Closed / Released'));
const rec31 = traineeRecordV19_('Syn Trainee Alpha');
ok(rec31.ambiguous && rec31.activeCandidates === 0 && !flagged8(),
   'TR31: re-enrolled, after the release closed the current row (two master rows, none active): both keys on 16 back it (before TR31: FLAGGED)');
planWorld8(TWO8, [DIV8, MDK8], REENROLLED31('Cleared / Independent'));
ok(traineeRecordV19_('Syn Trainee Alpha').activeCandidates === 0 && !flagged8(),
   'TR31: the same with the portal\'s "Cleared / Independent" on the current row: backed');
planWorld8(TWO8, [DIV8], REENROLLED31('Closed / Released'));
ok(flagged8(), 'TR31: re-enrolled, none active, only the Division key on 16: FLAGGED (judged on 16 alone)');
planWorld8(TWO8, [DIV8, MDK8], [PMD22, Object.assign({}, PMD22, { 'Current Phase': 'Phase 2' })]);
ok(traineeRecordV19_('Syn Trainee Alpha').activeCandidates === 2 && flagged8(),
   'TR31: two rows active (the case the release refuses): still FLAGGED with both keys on 16');
S.ACTIVE = S.EFFECTIVE;
ok(/Here a closure is not backed while more than one of those\n\s+rows is active; with none active \(the release closed the row\), it is judged on 16 alone, as when archived\./
   .test(String(reconciliationPreviewV20_8())), 'TR31: section 5 of the preview says when rule K1 applies to a closure');
S.ACTIVE = S.EFFECTIVE;
ok(/As for the release itself, no key counts while the name is on more than one row of 01 TRAINEE MASTER\n\s+and not exactly one is active \(rule K1\)\./.test(String(reconciliationPreviewV20_8())),
   'TR22: section 5 of the preview says rule K1 applies');
planWorld8(TWO8, [DIV8, Object.assign({}, MDK8, { phase: 'Phase 3' })]);   // the world the TR19 check below ran in before TR22
S.ACTIVE = S.EFFECTIVE;
const pv19 = String(reconciliationPreviewV20_8());
ok(/DECIDED BY "Training \+ Medical Director" with both\n\s+release keys on 16 DECISIONS RAW since the item was raised \(the words alone back nothing\)\./.test(pv19),
   'TR19: reconciliationPreviewV20_8 section 5 says the words alone back nothing');
planWorld8(closedQ8('Advancement review', 'Medical Director', 'Approved', 'Division Chief of Training'),
  [{ by: 'Syn Division Chief', role: 'Division Chief of Training', item: 'Advancement review', decision: 'Approved' }]);
ok(flagged8(), 'an Advancement review owned by the Medical Director, closed by hand after only a Division filing: flagged');
// Other items keep the current rule.
planWorld8(closedQ8('NRT outcome : extend / reassign / release', 'Division Chief of Training', 'Extend', 'Division Chief of Training'),
  [{ by: 'Syn Anyone', role: 'Division Chief of Training', item: 'NRT outcome', decision: 'Extend' }]);
ok(!flagged8(), 'control: an item not for the Medical Director is backed by any filing for the trainee and item type, as before');

// ================================================================= //
section('TR9  one 93 grant row per top-level editor-only action; refusals stay one row each');
// ================================================================= //
const OWNER9 = 'owner@example.invalid';
const AH9 = ACCESS_HEADERS_V20_1;
function world9() {
  F.reset(); prodTab(TAB.LOG, []); F.tab(TAB.ACCESS, AH9, []); prodTab('90 PERSON REGISTRY', []); prodTab('22 FTO ROSTER', []);
  S.ACTIVE = OWNER9; S.EFFECTIVE = OWNER9; S.UI = false;          // the owner in the script editor
}
const EO9 = () => S.SHEETS[TAB.ACCESS].g.slice(4).filter(r => r && r[0] && r[AH9.indexOf('KIND')] === 'EDITOR-ONLY ACTION');
const EO9_YES = () => EO9().filter(r => r[AH9.indexOf('AUTHORIZED')] === 'YES');
const EO9_NO = () => EO9().filter(r => r[AH9.indexOf('AUTHORIZED')] === 'NO');
const fnOf9 = r => String(r[AH9.indexOf('DETAIL')]).split(' | ')[0];
const names9 = rows => rows.map(fnOf9).join(', ');
function once9(fn) { try { fn(); } catch (e) { /* only the grant rows are under test */ } }
// Each top-level action that calls other guarded entry points (11, 5, 3 and 2 YES rows on 0565c62).
[['reviewDeepV20_1', () => reviewDeepV20_1()], ['reviewCoreV20_1', () => reviewCoreV20_1()],
 ['previewMigrationV20_1', () => previewMigrationV20_1()], ['whichModeV19', () => whichModeV19()]].forEach(([name, run]) => {
  world9(); once9(run);
  const y = EO9_YES();
  ok(y.length === 1 && fnOf9(y[0]) === name && EO9_NO().length === 0 &&
     String(y[0][AH9.indexOf('DETAIL')]) === name + ' | active ' + OWNER9 + ' | effective set | allowed: the account the script runs as (the owner in the script editor)',
     name + '() run by the owner: exactly one YES row, its own (got ' + y.length + (y.length > 1 ? ': ' + names9(y) : '') + ')');
});
// catchUpUnprocessed replaying 3 never-processed responses through the guarded replayResponseV20_1 (4 rows on 0565c62).
world9();
(function () {
  const resp = id => ({ getId: () => id, getItemResponses: () => [], getTimestamp: () => new Date(), getRespondentEmail: () => '' });
  const title = FORM_TITLES.HANDOVER;
  S.FORMS['SYN-FORM-9'] = { getId: () => 'SYN-FORM-9', getTitle: () => title, getResponses: () => [resp('r1'), resp('r2'), resp('r3')],
    getResponse: id => resp(id), getPublishedUrl: () => '' };
  const realIds = storedFormIdsV20_1_, realOwned = formTitlesOwnedByFormTriggersV20_1_, realH = onHandoverSubmitV19;
  let replays = 0;
  storedFormIdsV20_1_ = () => ['SYN-FORM-9']; formTitlesOwnedByFormTriggersV20_1_ = () => [title]; onHandoverSubmitV19 = () => { replays++; };
  try { once9(() => catchUpUnprocessed()); } finally {
    storedFormIdsV20_1_ = realIds; formTitlesOwnedByFormTriggersV20_1_ = realOwned; onHandoverSubmitV19 = realH;
  }
  const y = EO9_YES();
  ok(replays === 3 && y.length === 1 && fnOf9(y[0]) === 'catchUpUnprocessed',
     'catchUpUnprocessed() replaying 3 responses: exactly one YES row, its own (got ' + y.length + (y.length > 1 ? ': ' + names9(y) : '') +
     ', replays ' + replays + ')');
})();
// A scheduled job run by hand from inside a granted action adds no second grant row (2 on 0565c62).
function tr9OuterRunsAJob() { var d = editorOnlyV20_8_('tr9OuterRunsAJob'); if (d) return d; return clockTriggerOnlyV20_8_('systemHeartbeat', undefined); }
world9(); const job9 = tr9OuterRunsAJob();
ok(job9 === '' && EO9_YES().length === 1 && fnOf9(EO9_YES()[0]) === 'tr9OuterRunsAJob',
   'a job\'s editor-path grant inside a granted action writes no row of its own (got ' + names9(EO9_YES()) + ')');
// Controls: separate top-level actions keep one row each, in the same execution too (pass on 0565c62).
world9(); once9(() => versionReportV20_1()); once9(() => versionReportV20_1());
ok(EO9_YES().length === 2 && EO9_YES().every(r => fnOf9(r) === 'versionReportV20_1'),
   'control: the same action run twice, one after the other: two YES rows');
world9(); once9(() => reviewDeepV20_1());
const before9 = EO9_YES().length; once9(() => verifyAnalyticsV20_1());
const added9 = EO9_YES().slice(before9);
ok(added9.length === 1 && fnOf9(added9[0]) === 'verifyAnalyticsV20_1',
   'control: a guarded function that ran nested earlier, now run on its own: it writes its own row (' + names9(added9) + ')');
// Refusals stay one row each.
world9(); S.ACTIVE = ''; S.EFFECTIVE = OWNER9; S.UI = false;   // a web caller: no spreadsheet UI, no trigger, nobody named
const r9a = String(reviewDeepV20_1()), r9b = String(reviewDeepV20_1());
ok(/^REFUSED/.test(r9a) && /^REFUSED/.test(r9b) && EO9_NO().length === 2 && EO9_YES().length === 0,
   'control: two refused calls from the web: two NO rows, one each');
function tr9OuterThenRefused() {
  var d = editorOnlyV20_8_('tr9OuterThenRefused'); if (d) return d;
  S.ACTIVE = 'someone.else@example.invalid'; S.UI = false;            // the context no longer passes
  return checkAllFormsV19();
}
world9(); const r9c = String(tr9OuterThenRefused());
ok(/^REFUSED/.test(r9c) && EO9_YES().length === 1 && EO9_NO().length === 1 && fnOf9(EO9_NO()[0]) === 'checkAllFormsV19',
   'control: a refusal inside a granted action still writes its NO row');

// ================================================================= //
section('TR11  off the live submit (backfill, hand run, replay) the Email Address is not used and not written to 16');
// ================================================================= //
const MD11 = 'Syn Medical Director', MDE11 = 'syn.md@example.invalid', HUB11 = 'SYN-HUB-11';
const RESP11_H = ['Timestamp', 'Email Address', 'Filed by', 'Your role', 'Trainee', 'Item type', 'Decision', 'Rationale', 'Effective date'];
const D16_11 = F.PROD_HEADERS['16 DECISIONS RAW'];
let coll11 = 'VERIFIED';
const openByUrl11 = FormApp.openByUrl;
function world11(h16) {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid'; coll11 = 'VERIFIED';
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.REFLECT, []); prodTab(TAB.URGENT, []);
  tab(TAB.DECISIONS, h16 || D16_11, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], [[new Date(Date.now() - 86400000), 'Syn Trainee Alpha',
    'Clinical disagreement : Medical Director review', 'Medical Director', '', '', '', '', '', '']]);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-MD', 'TYPE': 'LEADER', 'DISPLAY NAME': MD11, 'NORMALIZED NAME': 'syn medical director',
    'EMAIL': MDE11, 'ROLE': 'Medical Director', 'ACTIVE': 'Y' }]);
  const resp = tab('Form Responses 29', RESP11_H, [], 1);
  resp.getFormUrl = () => 'https://forms.example.invalid/d/SYN-11/edit';
  FormApp.openByUrl = () => ({ getId: () => 'SYN-11', getTitle: () => 'SCEMS Training Decision Record', getEmailCollectionType: () => coll11 });
  return resp;
}
const open11 = () => !decisionQueueRowClosedV20_8_(S.SHEETS[TAB.QUEUE].g[4]);
const rows16 = () => S.SHEETS[TAB.DECISIONS].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
const email16 = r => { const i = S.SHEETS[TAB.DECISIONS].g[3].indexOf('EMAIL ADDRESS'); return i < 0 ? '(no column)' : r[i]; };
const warn11 = () => S.SYSLOG.filter(l => l.kind === 'DECISION EMAIL NOT VERIFIED : NOT USED');
const filing11 = (email, by) => [new Date(Date.now() - 600000), email, by, 'Medical Director', 'Syn Trainee Alpha', 'Clinical disagreement',
  'Reviewed : No Action', 'SYNTHETIC', ''];
/** Delivers row `row` of the response tab to onHubFormSubmit; `uid` is the event's triggerUid ('' for none), and the
 *  project's triggers are `triggers` ([handler, uid] pairs). */
function deliver11(resp, row, uid, triggers) {
  const real = ScriptApp.getProjectTriggers;
  ScriptApp.getProjectTriggers = () => (triggers || []).map(t => ({ getHandlerFunction: () => t[0], getUniqueId: () => t[1] }));
  const ev = { range: resp.getRange(row, 1, 1, RESP11_H.length), values: resp.getRange(row, 1, 1, RESP11_H.length).getDisplayValues()[0] };
  if (uid) ev.triggerUid = uid;
  let threw = '';
  try { onHubFormSubmit(ev); } catch (e) { threw = String(e.message || e); } finally { ScriptApp.getProjectTriggers = real; }
  return threw;
}
// Control: the live submit (the platform's own trigger) under VERIFIED: the address decides K2 and is written to 16.
let resp11 = world11();
resp11.g.push(filing11(MDE11, 'Somebody Typed This'));
deliver11(resp11, 2, HUB11, [['onHubFormSubmit', HUB11]]);
ok(!open11() && rows16().length === 1 && email16(rows16()[0]) === MDE11 && warn11().length === 0,
   'control: the live submit with the Medical Director\'s verified address closes the item, and 16 holds the address');
// The race: a typed address sent while the form collected RESPONDER_INPUT, not processed (the lock was busy),
// then the form is switched to VERIFIED and the owner runs backfillHubTabV20_1.
resp11 = world11(); coll11 = 'RESPONDER_INPUT';
resp11.g.push(filing11(MDE11, 'Syn Not The MD'));
S.LOCK_FREE = false; deliver11(resp11, 2, HUB11, [['onHubFormSubmit', HUB11]]); S.LOCK_FREE = true;
const busy11 = rows16().length;
coll11 = 'VERIFIED';
S.UI = true; S.ACTIVE = 'owner@example.invalid';
const bf11 = String(backfillHubTabV20_1('Form Responses 29'));
ok(busy11 === 0 && /Processed : 1/.test(bf11) && rows16().length === 1, 'the busy submission wrote nothing; the backfill processes it (one 16 row)');
ok(open11(), 'backfill: the typed Medical Director address does not close the item (FILED BY "Syn Not The MD" decides)');
ok(email16(rows16()[0]) === '(no column)' && S.SHEETS[TAB.DECISIONS].g[3].filter(Boolean).length === D16_11.length,
   'backfill: no EMAIL ADDRESS is written to 16, and 16 is not widened for it');
ok(warn11().length === 1 && warn11()[0].lvl === 'WARN' && /not the live form submission/.test(warn11()[0].detail) &&
   warn11()[0].detail.indexOf('@') < 0,
   'backfill: one WARN (the existing DECISION EMAIL NOT VERIFIED : NOT USED) says why, and logs no address');
// The other direction: FILED BY names the Medical Director on record, the address is someone else's.
resp11 = world11();
resp11.g.push(filing11('someone.else@example.invalid', MD11));
S.UI = true; S.ACTIVE = 'owner@example.invalid';
backfillHubTabV20_1('Form Responses 29');
ok(!open11(), 'backfill: FILED BY decides, so the Medical Director on record by name closes it (the address is not read)');
// With EMAIL ADDRESS already on 16, a replay leaves it blank.
resp11 = world11(D16_11.concat(['EMAIL ADDRESS']));
resp11.g.push(filing11(MDE11, 'Syn Not The MD'));
S.UI = true; S.ACTIVE = 'owner@example.invalid';
backfillHubTabV20_1('Form Responses 29');
ok(rows16().length === 1 && email16(rows16()[0]) === '' && open11(), 'backfill onto 16 with an EMAIL ADDRESS column: the cell stays blank, the item open');
// A hand run of onHubFormSubmit (no triggerUid) and a forged triggerUid (another job's trigger, or none of this project's).
[['a hand run from the script editor (no triggerUid)', '', [['onHubFormSubmit', HUB11]]],
 ['a triggerUid of another handler\'s trigger', 'SYN-OTHER', [['onHubFormSubmit', HUB11], ['dailyChecks', 'SYN-OTHER']]],
 ['a triggerUid that is no trigger of this project', 'SYN-NONE', [['onHubFormSubmit', HUB11]]]].forEach(([what, uid, trg]) => {
  resp11 = world11();
  resp11.g.push(filing11(MDE11, 'Syn Not The MD'));
  S.UI = true; S.ACTIVE = 'owner@example.invalid';
  deliver11(resp11, 2, uid, trg);
  ok(rows16().length === 1 && open11() && email16(rows16()[0]) === '(no column)' && warn11().length === 1,
     what + ': not the live submit, so the address is neither used nor written');
});
// TR20 (round 3): the WARN names why the event is not the live submit (no address is logged).
[['a hand run (no triggerUid)', '', [['onHubFormSubmit', HUB11]], 'no triggerUid'],
 ['another handler\'s trigger', 'SYN-OTHER', [['onHubFormSubmit', HUB11], ['dailyChecks', 'SYN-OTHER']], 'its triggerUid is the trigger of dailyChecks, not of onHubFormSubmit'],
 ['no trigger of this project', 'SYN-NONE', [['onHubFormSubmit', HUB11]], 'its triggerUid matches no trigger of this project'],
 ['the triggers cannot be read', HUB11, 'THROW', 'its triggerUid could not be checked (the project triggers could not be read)']].forEach(([what, uid, trg, why]) => {
  resp11 = world11();
  resp11.g.push(filing11(MDE11, 'Syn Not The MD'));
  S.UI = true; S.ACTIVE = 'owner@example.invalid';
  let threw20 = '';
  if (trg === 'THROW') {
    const real = ScriptApp.getProjectTriggers;
    ScriptApp.getProjectTriggers = () => { throw new Error('synthetic: triggers unreadable'); };
    const ev = { range: resp11.getRange(2, 1, 1, RESP11_H.length), values: resp11.getRange(2, 1, 1, RESP11_H.length).getDisplayValues()[0], triggerUid: uid };
    try { onHubFormSubmit(ev); } catch (e) { threw20 = String(e.message || e); } finally { ScriptApp.getProjectTriggers = real; }
  } else threw20 = deliver11(resp11, 2, uid, trg);
  const w20 = warn11();
  ok(!threw20 && w20.length === 1 && w20[0].detail.indexOf('this is not the live form submission: ' + why + '.') >= 0 && w20[0].detail.indexOf('@') < 0 &&
     open11() && email16(rows16()[0]) === '(no column)',
     'TR20, ' + what + ': the WARN names the reason ("' + why + '"), the address is not used' + (threw20 ? ' (threw ' + threw20.slice(0, 50) + ')' : ''));
});
// Round 4 TR25 (RV3BTR3-DEC-7): one read of the project triggers gives both "live" and the reason. With two reads, a
// first that failed and a second that found onHubFormSubmit's own trigger wrote "its triggerUid is the trigger of
// onHubFormSubmit, not of onHubFormSubmit".
{
  resp11 = world11();
  resp11.g.push(filing11(MDE11, 'Syn Not The MD'));
  S.UI = true; S.ACTIVE = 'owner@example.invalid';
  const real25 = ScriptApp.getProjectTriggers;
  let calls25 = 0, threw25 = '';
  ScriptApp.getProjectTriggers = () => {
    calls25++;
    if (calls25 === 1) throw new Error('synthetic: transient');
    return [{ getHandlerFunction: () => 'onHubFormSubmit', getUniqueId: () => HUB11 }];
  };
  const ev25 = { range: resp11.getRange(2, 1, 1, RESP11_H.length), values: resp11.getRange(2, 1, 1, RESP11_H.length).getDisplayValues()[0], triggerUid: HUB11 };
  try { onHubFormSubmit(ev25); } catch (e) { threw25 = String(e.message || e); } finally { ScriptApp.getProjectTriggers = real25; }
  const w25 = warn11();
  ok(!threw25 && calls25 === 1 && w25.length === 1 &&
     w25[0].detail.indexOf('this is not the live form submission: its triggerUid could not be checked (the project triggers could not be read).') >= 0 &&
     w25[0].detail.indexOf('not of onHubFormSubmit') < 0 && open11() && email16(rows16()[0]) === '(no column)',
     'TR25: the first read of the triggers fails, a second would succeed: one read, the WARN says the triggers could not be read ' +
     '(no self-contradiction), the address is not used (calls ' + calls25 + (threw25 ? ', threw ' + threw25.slice(0, 50) : '') + ')');
  const v25 = (() => { let n = 0; ScriptApp.getProjectTriggers = () => { n++; if (n === 1) throw new Error('synthetic'); return [{ getHandlerFunction: () => 'dailyChecks', getUniqueId: () => 'SYN-D' }]; };
    try { return [onHubFormSubmitIsLiveV20_8_({ triggerUid: 'SYN-D' }), triggerEventVerdictV20_8_('dailyChecks', { triggerUid: 'SYN-D' }), n]; } finally { ScriptApp.getProjectTriggers = real25; } })();
  ok(v25[0].live === false && /could not be checked/.test(v25[0].why) && v25[1].genuine === true && v25[1].why === '' && v25[2] === 2,
     'TR25: triggerEventVerdictV20_8_ makes one read per call; a genuine event has no reason');
}
// Control: on the live submit a RESPONDER_INPUT form still gets the WARN naming the collection type.
resp11 = world11(); coll11 = 'RESPONDER_INPUT';
resp11.g.push(filing11(MDE11, 'Syn Not The MD'));
deliver11(resp11, 2, HUB11, [['onHubFormSubmit', HUB11]]);
ok(open11() && warn11().length === 1 && warn11()[0].detail.indexOf('"RESPONDER_INPUT"') >= 0 && !/not the live/.test(warn11()[0].detail),
   'control: the live submit of a RESPONDER_INPUT form: the WARN names the collection type, as before');
FormApp.openByUrl = openByUrl11;

// ================================================================= //
section('TR12  a decision tab is only the Decision Record\'s own layout; "Filed by" elsewhere is quarantined');
// ================================================================= //
const DEC12 = ['Timestamp', 'Filed by', 'Your role', 'Trainee', 'Item type', 'Decision', 'Rationale', 'Effective date'];
function world12() {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.REFLECT, []); prodTab(TAB.URGENT, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
}
const cls12 = h => classifySheetEventV20_1_(tab('Form Responses 40', h, [], 1));
// The Decision Record's own layouts (controls: pass on 5a27890 too).
ok(cls12(DEC12) === 'decision' && cls12(['Timestamp', 'Email Address'].concat(DEC12.slice(1))) === 'decision' &&
   cls12(['Timestamp', ' filed  BY ', 'Your role']) === 'decision' && cls12(['Timestamp', 'email  ADDRESS', 'Filed by', 'Your role']) === 'decision' &&
   cls12(DEC12.concat(['Email Address'])) === 'decision',
   'control: "Filed by" at B, or at C with B "Email Address" (any case and spacing; an Email Address column further right too) is a decision tab');
// "Filed by" anywhere else: not a decision tab.
const ELSEWHERE12 = [
  ['"Filed by" at D (B "Your name")', ['Timestamp', 'Your name', 'Trainee', 'Filed by', 'Notes'], ['', 'Syn Reporter', 'Syn Trainee Alpha', 'Syn Somebody', 'a note']],
  ['"Filed by" at C with B "Your role"', ['Timestamp', 'Your role', 'Filed by', 'Trainee', 'Item type', 'Decision'],
    ['', 'Medical Director', 'Syn Somebody', 'Syn Trainee Alpha', 'Clinical disagreement', 'Reviewed : No Action']],
  ['"Filed by" at D with B "Email Address"', ['Timestamp', 'Email Address', 'Your name', 'Filed by', 'Trainee'],
    ['', 'syn.someone@example.invalid', 'Syn Reporter', 'Syn Somebody', 'Syn Trainee Alpha']]];
ELSEWHERE12.forEach(([what, h, v]) => {
  ok(cls12(h) === '', what + ': not a decision tab (classified ' + JSON.stringify(cls12(h)) + ')');
  world12();
  const resp = tab('Form Responses 40', h, [], 1);
  const row = [new Date()].concat(v.slice(1));
  resp.g.push(row);
  let threw = '';
  try { onHubFormSubmit({ range: resp.getRange(2, 1, 1, row.length), values: resp.getRange(2, 1, 1, row.length).getDisplayValues()[0] }); }
  catch (e) { threw = String(e.message || e); }
  const L = S.SHEETS[TAB.LEDGER].g.slice(4).filter(r => r && r.some(Boolean)).map(r => r[F.PROD_HEADERS[TAB.LEDGER].indexOf('STATE')]);
  const r16 = S.SHEETS[TAB.DECISIONS].g.slice(4).filter(r => r && r.some(Boolean)).length;
  ok(!threw && JSON.stringify(L) === '["QUARANTINED"]' && r16 === 0 && S.SENT.length === 0 &&
     S.SYSLOG.some(l => l.lvl === 'ERROR' && l.kind === 'FORM EVENT UNCLASSIFIED'),
     what + ': a response is QUARANTINED on the ledger with the ERROR, nothing on 16 DECISIONS RAW, no decision mail' +
     (threw ? '   threw: ' + threw.slice(0, 80) : '   ledger ' + JSON.stringify(L) + ', 16 rows ' + r16 + ', mails ' + S.SENT.length));
});

// ================================================================= //
section('TR17 a Return reason and an advancement rationale are typed; a blank answer writes nothing');
// ================================================================= //
/** skillWorld plus one OPEN request on 20 SKILL VALIDATION QUEUE for the queue tools. */
function queueWorld17() {
  skillWorld();
  prodTab(TAB.SKILL_VALIDATION, [{ 'Ready since': daysAgo(9), 'TRAINEE': 'Syn Trainee Ok', 'SKILL ID': 'SYN-A', 'SKILL': 'Synthetic Skill A',
    'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-17' }]);
  asLeader();
}
const viewTab17 = () => { tab(TAB.TRAINEE_SKILLS, [], []); S.SHEETS[TAB.TRAINEE_SKILLS].g[3] = ['', '', 'Syn Trainee Ok']; };
const qStatus17 = () => String((dataRows(TAB.SKILL_VALIDATION)[0] || [])[col(TAB.SKILL_VALIDATION, 'RECORD STATUS')] || '');
[['workMyQueueV20_1', () => workMyQueueV20_1(), () => {}],
 ['approveTraineeOnViewV20_1', () => approveTraineeOnViewV20_1(), viewTab17]].forEach(([name, run, prep]) => {
  ['', '   '].forEach(blank => {
    queueWorld17(); prep();
    const u = fakeUi(['R', blank]);
    run();
    SpreadsheetApp.getUi = realGetUi;
    const p2 = u.prompts[1] || '';
    ok(dataRows(TAB.SKILL_SIGNOFF).length === 0 && qStatus17() === 'OPEN' &&
       !/Leave blank for/.test(p2) && /Type the reason \(required\)\. A blank answer skips this item and writes nothing\./.test(p2) &&
       u.alerts.some(a => /Skipped : 1/.test(a) && /SKIPPED: no reason was typed\. Nothing was written\./.test(a)),
       name + ', R with a ' + (blank ? 'whitespace-only' : 'blank') + ' reason: the item is skipped, no 21 row, the request stays OPEN, ' +
       'and the prompt offers no canned reason');
  });
  queueWorld17(); prep();
  fakeUi(['R', 'Synthetic: add two more supervised reps']);
  run();
  SpreadsheetApp.getUi = realGetUi;
  const r21 = dataRows(TAB.SKILL_SIGNOFF);
  ok(r21.length === 1 && r21[0][col(TAB.SKILL_SIGNOFF, 'DECISION')] === 'Return for more evidence' &&
     /Synthetic: add two more supervised reps/.test(r21[0][col(TAB.SKILL_SIGNOFF, 'Reason given')]),
     name + ', R with a typed reason: recorded as before, with that reason');
});
// advanceTraineeNow: the decision itself is stubbed; the test is about what reaches it.
const realApply17 = applyAdvancementV20_1;
let applied17 = null;
applyAdvancementV20_1 = function (n, d, e, r) { applied17 = { name: n, rationale: r }; return 'applied (stubbed)'; };
['', '   '].forEach(blank => {
  skillWorld(); asLeader(); applied17 = null;
  const u = fakeUi(['Syn Trainee Ok', '', blank]);
  advanceTraineeNow();
  SpreadsheetApp.getUi = realGetUi;
  ok(applied17 === null && u.alerts.some(a => a === 'Type the rationale. Nothing was written.') &&
     !/Leave BLANK for/.test(u.prompts[2] || '') && /Type it \(required\)/.test(u.prompts[2] || ''),
     'advanceTraineeNow with a ' + (blank ? 'whitespace-only' : 'blank') + ' rationale: refused ("Type the rationale. Nothing was written."), nothing applied, no canned rationale offered');
});
skillWorld(); asLeader(); applied17 = null;
fakeUi(['Syn Trainee Ok', '', 'Synthetic: phase requirements reviewed']);
advanceTraineeNow();
SpreadsheetApp.getUi = realGetUi;
ok(applied17 && applied17.name === 'Syn Trainee Ok' && applied17.rationale === 'Synthetic: phase requirements reviewed',
   'advanceTraineeNow with a typed rationale: applied with it, as before');
applyAdvancementV20_1 = realApply17;

// ================================================================= //
section('TR18 the Decision Record keeps a closed trainee\'s name while a clinical-disagreement item is open');
// ================================================================= //
function listItem18(title, choices) {
  let c = choices.slice();
  return { asListItem: () => ({ getTitle: () => title, setChoiceValues: v => { c = v.slice(); }, getChoices: () => c.map(x => ({ getValue: () => x })) }),
           choices: () => c.slice() };
}
const hadItemType18 = 'ItemType' in FormApp;
if (!hadItemType18) FormApp.ItemType = { LIST: 'LIST' };
function world18() {
  closeWorld6([Q6('Clinical disagreement : Medical Director review', 'Medical Director'),       // row 5: left open by the close
               Q6('Advancement review', 'Division Chief of Training')]);                       // row 6: closed by the close
  prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-MD', 'TYPE': 'LEADER', 'DISPLAY NAME': MD11, 'NORMALIZED NAME': 'syn medical director',
    'EMAIL': MDE11, 'ROLE': 'Medical Director', 'ACTIVE': 'Y' }]);
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.REFLECT, []); prodTab(TAB.URGENT, []);
  const resp = tab('Form Responses 29', RESP11_H, [], 1);
  resp.getFormUrl = () => 'https://forms.example.invalid/d/SYN-11/edit';
  FormApp.openByUrl = () => ({ getId: () => 'SYN-11', getTitle: () => FORM_TITLES.DECISION, getEmailCollectionType: () => 'VERIFIED' });
  const dec = listItem18('Trainee', ['Syn Trainee Alpha', 'Syn Trainee Bravo']);
  const evl = listItem18('Trainee', ['Syn Trainee Alpha', 'Syn Trainee Bravo']);
  S.FORMS.DECFORM = { getId: () => 'DECFORM', getTitle: () => FORM_TITLES.DECISION, getItems: () => [dec] };
  S.FORMS.EVALFORM = { getId: () => 'EVALFORM', getTitle: () => FORM_TITLES.EVAL, getItems: () => [evl] };
  S.PROPS.FORM_IDS = JSON.stringify(['DECFORM', 'EVALFORM']);
  return { resp, dec, evl };
}
let w18 = world18();
S.SYSLOG = [];
const c18 = close6('Syn Trainee Alpha');
ok(!decisionQueueRowClosedV20_8_(qRow6(5)) && decisionQueueRowClosedV20_8_(qRow6(6)), 'the close leaves the clinical item open and closes the other');
ok(JSON.stringify(w18.dec.choices()) === '["Syn Trainee Alpha","Syn Trainee Bravo"]',
   'the Decision Record keeps the closed trainee as a Trainee choice while the item is open: ' + JSON.stringify(w18.dec.choices().length));
ok(JSON.stringify(w18.evl.choices()) === '["Syn Trainee Bravo"]', 'every other form drops the closed trainee, as before');
ok(S.SYSLOG.some(l => l.kind === 'ROSTER SYNC' && /kept on the Training Decision Record for an open clinical-disagreement item 1$/.test(l.detail)),
   'the roster sync log counts the name kept (a count, no name)');
ok(/12 DECISION QUEUE row 5: Clinical disagreement : Medical Director review\. If the Medical Director on record cannot file it, tell the Training Division\. How such an item is settled is an owner decision \(policy question\)\. A closure by hand is listed by the reconciliation preview\. /.test(c18.out),
   'the close result says what to do if the Medical Director on record cannot file it, that settling it is an owner decision, and where a closure by hand shows');
ok(S.SYSLOG.some(l => l.kind === 'TRAINEE CLOSED : CLINICAL DISAGREEMENT LEFT OPEN' && /If the Medical Director on record cannot file it, tell the Training Division\./.test(l.detail)),
   'and so does the WARN on 18 SYSTEM LOG');
refreshDropdownsV20_8_();
ok(w18.dec.choices().indexOf('Syn Trainee Alpha') >= 0, 'a later roster sync keeps it while the item is still open');
// The Medical Director on record files it on the form: a real onHubFormSubmit event, live (its own trigger).
S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
w18.resp.g.push(filing11(MDE11, MD11));
const t18 = deliver11(w18.resp, 2, HUB11, [['onHubFormSubmit', HUB11]]);
ok(!t18 && decisionQueueRowClosedV20_8_(qRow6(5)) && rows16().length === 1,
   'the live onHubFormSubmit by the Medical Director on record (rule K2) closes the item' + (t18 ? ' (threw ' + t18.slice(0, 60) + ')' : ''));
refreshDropdownsV20_8_();
ok(JSON.stringify(w18.dec.choices()) === '["Syn Trainee Bravo"]', 'the next roster sync drops the name from the Decision Record');
// A filing by someone else does not close it, and the name stays.
w18 = world18(); close6('Syn Trainee Alpha');
S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
w18.resp.g.push(filing11('someone.else@example.invalid', 'Syn Not The MD'));
deliver11(w18.resp, 2, HUB11, [['onHubFormSubmit', HUB11]]);
refreshDropdownsV20_8_();
ok(!decisionQueueRowClosedV20_8_(qRow6(5)) && w18.dec.choices().indexOf('Syn Trainee Alpha') >= 0,
   'a filing by anyone else leaves the item open (no new closing route), and the name stays a choice');
// Round 4 TR23 (RV3BTR3-DEC-4): which names are kept. Compared and deduplicated by normalised name; a name an active
// trainee covers is not added; only names on 01 TRAINEE MASTER or 17 TRAINEE ARCHIVE (not a VOID archive row), in that
// spelling; activeTraineesV20_1_'s EXAMPLE exclusion, and its TEST_PREFIX one outside TEST mode. Master: Syn Trainee
// Alpha and Syn Trainee Bravo (active).
const CLIN23 = 'Clinical disagreement : Medical Director review';
function kept23(queueNames, archive, live, extraMaster) {
  closeWorld6(queueNames.map(n => Q6(CLIN23, 'Medical Director', '', '', n)));
  if (extraMaster) S.SHEETS[TAB.MASTER].g.push(F.prodRow(TAB.MASTER, extraMaster));
  prodTab(TAB.ARCHIVE, (archive || []).map(a => (typeof a === 'string' ? { 'TRAINEE': a } : a)));
  if (live) S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
  const dec = listItem18('Trainee', []), evl = listItem18('Trainee', []);
  S.FORMS.DECFORM = { getId: () => 'DECFORM', getTitle: () => FORM_TITLES.DECISION, getItems: () => [dec] };
  S.FORMS.EVALFORM = { getId: () => 'EVALFORM', getTitle: () => FORM_TITLES.EVAL, getItems: () => [evl] };
  S.PROPS.FORM_IDS = JSON.stringify(['DECFORM', 'EVALFORM']);
  refreshDropdownsV20_8_();
  return { dec: JSON.stringify(dec.choices()), evl: JSON.stringify(evl.choices()) };
}
const AB23 = '["Syn Trainee Alpha","Syn Trainee Bravo"]';
[[['syn trainee bravo'], [], true, AB23, 'a case variant of an active trainee is covered by that trainee: no second choice'],
 [['Syn Gone Person', 'SYN GONE PERSON'], ['Syn Gone Person'], true, '["Syn Gone Person","Syn Trainee Alpha","Syn Trainee Bravo"]',
  'two case variants of one archived name: one choice, in the archive\'s spelling'],
 [['syn gone person'], ['Syn Gone Person'], true, '["Syn Gone Person","Syn Trainee Alpha","Syn Trainee Bravo"]',
  'an archived name typed in another case on the queue: kept in the archive\'s spelling'],
 [['Syn Never Enrolled'], [], true, AB23, 'a name on no master or archive row: not added'],
 [['Syn Void Person'], [{ 'TRAINEE': 'Syn Void Person', 'NOTES': 'VOID: recorded in error' }], true, AB23, 'a name only on a VOID archive row: not added'],
 [['EXAMPLE TRAINEE'], ['EXAMPLE TRAINEE'], true, AB23, 'an EXAMPLE name (archived), LIVE mode: not added'],
 [['EXAMPLE TRAINEE'], ['EXAMPLE TRAINEE'], false, AB23, 'an EXAMPLE name (archived), TEST mode: not added'],
 [['ZZ TEST Synthetic'], ['ZZ TEST Synthetic'], true, AB23, 'a ZZ TEST name (archived), LIVE mode: not added'],
 [['ZZ TEST Synthetic'], ['ZZ TEST Synthetic'], false, '["Syn Trainee Alpha","Syn Trainee Bravo","ZZ TEST Synthetic"]',
  'a ZZ TEST name (archived), TEST mode: kept, as activeTraineesV20_1_ keeps it there']
].forEach(([q, arch, live, want, what]) => {
  const k = kept23(q, arch, live);
  ok(k.dec === want && k.evl === AB23, 'TR23: ' + what + ': ' + k.dec);
});
const k23 = kept23(['Syn Trainee Charlie'], [], true, { 'Trainee': 'Syn Trainee Charlie', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Closed / Released' });
ok(k23.dec === '["Syn Trainee Alpha","Syn Trainee Bravo","Syn Trainee Charlie"]' && k23.evl === AB23,
   'TR23: a closed trainee still on the master (not cleared): kept on the Decision Record only');
FormApp.openByUrl = openByUrl11;
if (!hadItemType18) delete FormApp.ItemType;

// ================================================================= //
section('TR24 the guided queue loops never overwrite a request someone else decided meanwhile');
// ================================================================= //
// Round 4 (RV3BTR3-DEC-5, pre-existing on the deployed line): both loops wrote the queue row before the single writer
// checked it, and counted Approved/Returned whatever it returned. The race, as the skeptic's probe ran it: while
// session A's second prompt is open, another authorised decider fills the row on tab 20 and ticks RECORD (the real
// single writer runs). Synthetic people only; session A is the configured Training Division address.
const c24 = h => col(TAB.SKILL_VALIDATION, h);
const row24 = () => { const q = S.SHEETS[TAB.SKILL_VALIDATION].g; for (let i = 4; i < q.length; i++) if (q[i] && q[i][c24('REQUEST ID')] === 'REQ-SYN-17') return { r: q[i], n: i + 1 }; return null; };
function race24(run, prep, answers, otherDecision) {
  queueWorld17(); prep(); S.SYSLOG.length = 0;
  const alerts = []; let n = 0, other = '';
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { alerts.push(Array.prototype.slice.call(arguments).join(' | ')); return 'YES'; },
    prompt: function () {
      n++;
      if (n === 2) {
        const x = row24();
        x.r[c24('DECISION')] = otherDecision; x.r[c24('DECIDED BY')] = 'Syn Other Decider';
        x.r[c24('DECISION DATE')] = new Date(); x.r[c24('Reason for the decision')] = 'Synthetic: the other decider\'s reason';
        other = String(recordDecisionForRowV20_1_(x.n));
      }
      const a = n <= answers.length ? answers[n - 1] : null;
      return { getSelectedButton: () => (a === null ? 'CANCEL' : 'OK'), getResponseText: () => (a === null ? '' : a) };
    }
  });
  try { run(); } finally { SpreadsheetApp.getUi = realGetUi; }
  return { alerts, other, x: row24().r.slice(), r21: dataRows(TAB.SKILL_SIGNOFF), log: S.SYSLOG.slice() };
}
[['workMyQueueV20_1', () => workMyQueueV20_1(), () => {}, 'GUIDED QUEUE SESSION', /^0 approved, 0 returned, 1 skipped via workMyQueueV20_1$/],
 ['approveTraineeOnViewV20_1', () => approveTraineeOnViewV20_1(), viewTab17, 'TRAINEE VIEW APPROVAL SESSION', /^Syn Trainee Ok : 0 approved, 0 returned, 1 skipped$/]
].forEach(([name, run, prep, kind, logRe]) => {
  const w = race24(run, prep, ['R', 'Synthetic: add two more supervised reps'], 'Approve sign-off');
  const sum = w.alerts[w.alerts.length - 1] || '';
  ok(/^Recorded /.test(w.other), name + ': setup, the other decider\'s Approve is recorded while this session types its Return reason');
  ok(w.x[c24('DECISION')] === 'Approve sign-off' && w.x[c24('DECIDED BY')] === 'Syn Other Decider' &&
     w.x[c24('Reason for the decision')] === 'Synthetic: the other decider\'s reason' && w.x[c24('RECORD STATUS')] === 'RECORDED',
     name + ': the queue row keeps the other decider\'s decision, decider and reason (before TR24 it was overwritten with this session\'s Return)');
  ok(w.r21.length === 1 && w.r21[0][col(TAB.SKILL_SIGNOFF, 'DECISION')] === 'Approve sign-off',
     name + ': 21 SKILL SIGN-OFF LOG holds the other decider\'s one record only');
  ok(/Approved : 0\nReturned : 0\nSkipped : 1/.test(sum) &&
     sum.indexOf('Synthetic Skill A SKIPPED: decided by someone else while you were answering. Nothing was written for this row.') >= 0 &&
     !/Not recorded/.test(sum),
     name + ': the summary counts it as skipped, with the reason (before TR24 it said Returned : 1)');
  ok(w.log.some(l => l.kind === kind && logRe.test(l.detail)), name + ': and so does the 18 SYSTEM LOG session row');
});
// Session A approves; the other decider returns it while A types the approval rationale.
{
  const w = race24(() => workMyQueueV20_1(), () => {}, ['A', 'Synthetic: approval rationale typed by session A'], 'Return for more evidence');
  ok(/^Recorded /.test(w.other) && w.x[c24('DECISION')] === 'Return for more evidence' && w.x[c24('RECORD STATUS')] === 'RETURNED' &&
     w.r21.length === 1 && /Approved : 0\nReturned : 0\nSkipped : 1/.test(w.alerts[w.alerts.length - 1] || ''),
     'workMyQueueV20_1, A while another decider returns it: the Return stands, nothing of this session\'s is written, counted as skipped');
}
// Counted only when the single writer says "Recorded ...".
{
  const real24 = recordDecisionForRowV20_1_;
  recordDecisionForRowV20_1_ = row => 'Row ' + row + ' NOT recorded: synthetic refusal.';
  let u;
  try { queueWorld17(); S.SYSLOG.length = 0; u = fakeUi(['R', 'Synthetic: add two more supervised reps']); workMyQueueV20_1(); }
  finally { SpreadsheetApp.getUi = realGetUi; recordDecisionForRowV20_1_ = real24; }
  const sum = u.alerts[u.alerts.length - 1] || '';
  ok(/Approved : 0\nReturned : 0\nSkipped : 0\nNot recorded : 1 \(the reason is below\)/.test(sum) && /NOT recorded: synthetic refusal\./.test(sum) &&
     S.SYSLOG.some(l => l.kind === 'GUIDED QUEUE SESSION' && /^0 approved, 0 returned, 0 skipped, 1 not recorded via workMyQueueV20_1$/.test(l.detail)),
     'workMyQueueV20_1: when the single writer does not record it, it is not counted as Returned; the summary says Not recorded');
}
// Control: no race, as before.
{
  queueWorld17(); S.SYSLOG.length = 0;
  const u = fakeUi(['R', 'Synthetic: add two more supervised reps']); workMyQueueV20_1(); SpreadsheetApp.getUi = realGetUi;
  ok(/Approved : 0\nReturned : 1\nSkipped : 0/.test(u.alerts[u.alerts.length - 1] || '') && !/Not recorded/.test(u.alerts[u.alerts.length - 1] || '') &&
     dataRows(TAB.SKILL_SIGNOFF).length === 1 && row24().r[c24('RECORD STATUS')] === 'RETURNED' &&
     S.SYSLOG.some(l => l.kind === 'GUIDED QUEUE SESSION' && /^0 approved, 1 returned, 0 skipped via workMyQueueV20_1$/.test(l.detail)),
     'control, no race: Returned : 1, one 21 row, RETURNED, and the session row as before');
}

// ================================================================= //
section('TR27 the guided queue loops write and record only the request the decider answered, even when the queue re-sorts meanwhile');
// ================================================================= //
// Round 5 (RV3BTR4-DEC-1). TR24 looked a request's row up by REQUEST ID before taking the script lock, then trusted
// that row number. While session A waits on the lock, another writer can re-sort 20 SKILL VALIDATION QUEUE: another
// decider's RECORD tick, or a Skills Quick Log rebuild. A's decision then landed on a different OPEN request and the
// single writer recorded it on 21 for a trainee or skill A never saw. The races are the reviewer's and the skeptic's
// probes. The fakes' Range has no sort, so a multi-key text sort that really reorders the rows is installed (as the
// TR5 pin does). Synthetic people only; session A is the configured Training Division address, never printed.
const Q27 = TAB.SKILL_VALIDATION, c27 = h => col(Q27, h), s27 = h => col(TAB.SKILL_SIGNOFF, h);
function world27(rows) {
  skillWorld();
  prodTab(TAB.MASTER, [...new Set(rows.map(r => r[0]))].map(n => ({ 'Trainee': n, 'Level': 'EMT', 'Current Phase': 'Phase 2',
    'Program status': 'Active', 'Phase started': daysAgo(30) })));
  tab(TAB.CATALOG, CAT_H, [...new Set(rows.map(r => r[1]))].map(id => [id, 'Assessment', 'Synthetic ' + id, 'Y', 'Y', 'Y', 'Y', '', 3, 1, 2, 1, '', '', '', '', 'APPROVED']));
  tab(TAB.SKILLS, SKILLS_H, rows.map(r => [r[0], 'Synthetic ' + r[1], 'Assessment', 'EMT', 3, 3, 'READY FOR VALIDATION', '', '', r[1], 1, '', 3, 2]));
  prodTab(Q27, rows.map(r => ({ 'Ready since': daysAgo(9), 'TRAINEE': r[0], 'SKILL ID': r[1], 'SKILL': 'Synthetic ' + r[1],
    'RECORD STATUS': 'OPEN', 'REQUEST ID': r[2] })));
  asLeader(); S.SYSLOG.length = 0;
}
const find27 = id => { const q = S.SHEETS[Q27].g; for (let i = 4; i < q.length; i++) if (q[i] && q[i][c27('REQUEST ID')] === id) return { r: q[i], n: i + 1 }; return null; };
function sortOn27() {
  const p = Object.getPrototypeOf(S.SHEETS[Q27].getRange(5, 1, 1, 1)), had = p.sort;
  p.sort = function (specs) {
    const v = this.getValues();
    v.sort((a, b) => { for (const sp of specs) { const x = String(a[sp.column - 1]), y = String(b[sp.column - 1]); if (x !== y) return (x < y ? -1 : 1) * (sp.ascending ? 1 : -1); } return 0; });
    this.setValues(v); return this;
  };
  return () => { p.sort = had; };
}
// What the real rebuild derives from 21 (a recorded pair is no longer READY), then the REAL queue refresh: sweep,
// append, the draft rule and the sort.
function finishRebuild27(extra) {
  const q = S.SHEETS[Q27].g, m = S.SHEETS[TAB.SKILLS].g;
  for (let i = 4; i < q.length; i++) {
    if (!q[i] || !q[i][1] || q[i][c27('RECORD STATUS')] === 'OPEN') continue;
    for (let j = 4; j < m.length; j++) if (m[j] && m[j][0] === q[i][1] && m[j][9] === q[i][2]) m[j][6] = 'SIGNED OFF';
  }
  (extra || []).forEach(r => m.push(r));
  refreshSkillValidationQueueV19_();
  ensureQueueRequestIdsV20_1_();
}
const otherDecides27 = id => {
  const x = find27(id);
  x.r[c27('DECISION')] = 'Approve sign-off'; x.r[c27('DECIDED BY')] = 'Syn Other Decider';
  x.r[c27('DECISION DATE')] = new Date(); x.r[c27('Reason for the decision')] = 'Synthetic: the other decider\'s reason';
  return x.n;
};
const AARON27 = ['Syn Aaron', 'Synthetic SYN-A', 'Assessment', 'EMT', 3, 3, 'READY FOR VALIDATION', '', '', 'SYN-A', 1, '', 3, 2];
// o.model 'lookup' (the reviewer's): the other writer runs whole at A's first tryLock after A looked up o.target.
// o.model 'prompt' (the skeptic's): the other writer starts at A's prompt o.at, before A's lookup, and its rebuild and
// sort finish at A's next tryLock. o.other: 'record' (a decider records o.otherReq) or 'submit' (a skills submission
// makes a READY request for Syn Aaron, who sorts first). o.atRecord: run at the single writer's tryLock instead.
function race27(o) {
  world27(o.rows); o.prep && o.prep();
  const unsort = sortOn27(), realRebuild = rebuildSkillMatrixV19_, realLock = LockService.getScriptLock, realLookup = queueRowByRequestIdV20_1_;
  let pending = null, otherOut = '', locks = 0;
  const startOther = () => {
    if (o.other === 'record') {
      const n = otherDecides27(o.otherReq);
      if (o.model === 'prompt') rebuildSkillMatrixV19_ = () => { pending = () => finishRebuild27(); };
      try { otherOut = String(recordDecisionForRowV20_1_(n)); } finally { rebuildSkillMatrixV19_ = () => finishRebuild27(); }
    } else if (o.model === 'prompt') { pending = () => finishRebuild27([AARON27]); otherOut = 'submission'; }
    else { finishRebuild27([AARON27]); otherOut = 'submission'; }
  };
  rebuildSkillMatrixV19_ = () => finishRebuild27();
  LockService.getScriptLock = function () {
    const l = realLock();
    return { tryLock: ms => {
      locks++;
      if (o.atLock && locks === o.atLock) o.atLockDo();
      if (pending) { const p = pending; pending = null; p(); }
      return l.tryLock(ms);
    }, waitLock: l.waitLock, releaseLock: l.releaseLock };
  };
  if (o.model === 'lookup') {
    queueRowByRequestIdV20_1_ = function (id) {
      const n = realLookup(id);
      if (id === o.target) pending = startOther;
      return n;
    };
  }
  const alerts = []; let n = 0; const qa = o.answers.slice();
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { alerts.push(Array.prototype.slice.call(arguments).join(' | ')); return 'OK'; },
    prompt: function () {
      n++;
      if (o.model === 'prompt' && n === o.at) startOther();
      const a = qa.length ? qa.shift() : null;
      return { getSelectedButton: () => (a === null ? 'CANCEL' : 'OK'), getResponseText: () => (a === null ? '' : a) };
    }
  });
  try { o.run(); }
  finally {
    SpreadsheetApp.getUi = realGetUi; LockService.getScriptLock = realLock; queueRowByRequestIdV20_1_ = realLookup;
    rebuildSkillMatrixV19_ = realRebuild; unsort();
  }
  const r21 = dataRows(TAB.SKILL_SIGNOFF).map(r => [r[s27('REQUEST ID')], r[s27('TRAINEE')], r[s27('SKILL ID')], r[s27('DECISION')], r[s27('Reason given')]].join('|'));
  return { sum: alerts[alerts.length - 1] || '', r21, otherOut, find: find27 };
}
const ROWS27 = [['Syn Amy', 'SYN-A', 'REQ-AMY'], ['Syn Bob', 'SYN-A', 'REQ-BOB'], ['Syn Cal', 'SYN-A', 'REQ-CAL']];
const ROWS27V = [['Syn Amy', 'SYN-A', 'REQ-A1'], ['Syn Amy', 'SYN-B', 'REQ-A2'], ['Syn Amy', 'SYN-C', 'REQ-A3']];
const view27 = () => { tab(TAB.TRAINEE_SKILLS, [], []); S.SHEETS[TAB.TRAINEE_SKILLS].g[3] = ['', '', 'Syn Amy']; };
const WQ27 = () => workMyQueueV20_1(), VA27 = () => approveTraineeOnViewV20_1();
const BOB_A = ['S', 'A', 'Synthetic: approval rationale written for Bob'], BOB_R = ['S', 'R', 'Synthetic: reason written for Bob'];
const SYNB_A = ['S', 'A', 'Synthetic: approval rationale written for SYN-B'];
const untouched27 = (w, ids) => ids.every(id => { const x = w.find(id); return x && x.r[c27('RECORD STATUS')] === 'OPEN' && !String(x.r[c27('DECISION')] || '').trim(); });
[
  // [shape, options, the request A answered, its 21 row, the summary counts, OPEN requests that must stay untouched]
  ['W-A', { model: 'lookup', other: 'record', otherReq: 'REQ-AMY', target: 'REQ-BOB', run: WQ27, answers: BOB_A, rows: ROWS27 },
   'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: approval rationale written for Bob', /Approved : 1\nReturned : 0\nSkipped : 1/, ['REQ-CAL']],
  ['W-R', { model: 'lookup', other: 'record', otherReq: 'REQ-AMY', target: 'REQ-BOB', run: WQ27, answers: BOB_R, rows: ROWS27 },
   'REQ-BOB|Syn Bob|SYN-A|Return for more evidence|Synthetic: reason written for Bob', /Approved : 0\nReturned : 1\nSkipped : 1/, ['REQ-CAL']],
  ['V-A', { model: 'lookup', other: 'record', otherReq: 'REQ-A1', target: 'REQ-A2', run: VA27, prep: view27, answers: SYNB_A, rows: ROWS27V },
   'REQ-A2|Syn Amy|SYN-B|Approve sign-off|Synthetic: approval rationale written for SYN-B', /Approved : 1\nReturned : 0\nSkipped : 1/, ['REQ-A3']],
  ['SUBMIT-A', { model: 'lookup', other: 'submit', target: 'REQ-BOB', run: WQ27, answers: BOB_A, rows: ROWS27 },
   'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: approval rationale written for Bob', /Approved : 1\nReturned : 0\nSkipped : 1/, ['REQ-AMY', 'REQ-CAL']],
  ['REC-W-A', { model: 'prompt', at: 3, other: 'record', otherReq: 'REQ-AMY', run: WQ27, answers: BOB_A, rows: ROWS27 },
   'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: approval rationale written for Bob', /Approved : 1\nReturned : 0\nSkipped : 1/, ['REQ-CAL']],
  ['REC-W-R', { model: 'prompt', at: 3, other: 'record', otherReq: 'REQ-AMY', run: WQ27, answers: BOB_R, rows: ROWS27 },
   'REQ-BOB|Syn Bob|SYN-A|Return for more evidence|Synthetic: reason written for Bob', /Approved : 0\nReturned : 1\nSkipped : 1/, ['REQ-CAL']],
  ['REC-V-A', { model: 'prompt', at: 3, other: 'record', otherReq: 'REQ-A1', run: VA27, prep: view27, answers: SYNB_A, rows: ROWS27V },
   'REQ-A2|Syn Amy|SYN-B|Approve sign-off|Synthetic: approval rationale written for SYN-B', /Approved : 1\nReturned : 0\nSkipped : 1/, ['REQ-A3']],
  ['REC-SUBMIT-A', { model: 'prompt', at: 3, other: 'submit', run: WQ27, answers: BOB_A, rows: ROWS27 },
   'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: approval rationale written for Bob', /Approved : 1\nReturned : 0\nSkipped : 1/, ['REQ-AMY', 'REQ-CAL']]
].forEach(([shape, o, want21, counts, still]) => {
  const w = race27(o);
  const mine = w.r21.filter(r => !/the other decider/.test(r));
  if (o.other === 'record') ok(/^Recorded /.test(w.otherOut), shape + ': setup, the other decider\'s record goes through while session A waits for the lock');
  else ok(dataRows(Q27).some(r => r[1] === 'Syn Aaron' && r[c27('RECORD STATUS')] === 'OPEN'), shape + ': setup, the submission adds an OPEN request for Syn Aaron, who sorts first');
  ok(mine.length === 1 && mine[0] === want21,
     shape + ': 21 holds session A\'s decision on the request A answered, and on no other (before TR27: ' + (shape.indexOf('SUBMIT') >= 0 ? 'another request' : 'the next request') + ')');
  ok(counts.test(w.sum) && !/Not recorded/.test(w.sum) && w.sum.indexOf(want21.split('|')[1] + ' / Synthetic ' + want21.split('|')[2] + ' / ') >= 0,
     shape + ': the summary counts it and names that trainee and skill');
  ok(untouched27(w, still), shape + ': every other OPEN request is still OPEN with no decision written');
});
// Control: no other writer, the same answers.
{
  const w = race27({ model: 'none', run: WQ27, answers: BOB_A, rows: ROWS27 });
  ok(w.r21.length === 1 && w.r21[0] === 'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: approval rationale written for Bob' &&
     /Approved : 1\nReturned : 0\nSkipped : 1/.test(w.sum) && untouched27(w, ['REQ-AMY', 'REQ-CAL']),
     'control, no other writer: Bob is recorded, as before');
}
// Between the draft write and the single writer's lock (A's second tryLock), the queue re-sorts, or the row changes.
{
  const w = race27({ model: 'none', run: WQ27, answers: BOB_A, rows: ROWS27, atLock: 2, atLockDo: () => {
    const q = S.SHEETS[Q27];
    q.g.push(q.g[4].slice()); const r = q.g[q.g.length - 1];
    r[1] = 'Syn Aaron'; r[c27('REQUEST ID')] = 'REQ-AARON'; r[c27('DECISION')] = ''; r[c27('RECORD STATUS')] = 'OPEN';
    S.SHEETS[TAB.SKILLS].g.push(AARON27.slice());   // READY on the matrix too, so the later refresh keeps it
    sortQueueByTraineeV20_(q);   // any re-sort: Bob's drafted row moves down one
  } });
  ok(w.r21.length === 1 && w.r21[0] === 'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: approval rationale written for Bob' &&
     /Approved : 1/.test(w.sum) && untouched27(w, ['REQ-AARON', 'REQ-AMY', 'REQ-CAL']) &&
     dataRows(TAB.SKILL_SIGNOFF)[0][s27('SOURCE QUEUE ROW')] === 7,
     'a re-sort between the draft write and the single writer: the single writer finds REQ-BOB again by REQUEST ID and records it, from its new row 7 (it was row 6)');
}
{
  const w = race27({ model: 'none', run: WQ27, answers: BOB_A, rows: ROWS27, atLock: 2, atLockDo: () => {
    find27('REQ-BOB').r[1] = 'Syn Bobby';   // the row now names another trainee
  } });
  ok(w.r21.length === 0 && /Approved : 0/.test(w.sum) && /Not recorded : 1/.test(w.sum) &&
     w.sum.indexOf('Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: this request moved or changed while you were answering.') >= 0 &&
     S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && /^REQ-BOB \| Request REQ-BOB/.test(l.detail)),
     'the row of REQ-BOB names another trainee when the single writer runs: nothing on 21, counted Not recorded, logged SKILL DECISION BLOCKED');
}
{
  const w = race27({ model: 'none', run: WQ27, answers: BOB_A, rows: ROWS27, atLock: 2, atLockDo: () => {
    find27('REQ-BOB').r[c27('DECISION')] = 'Return for more evidence';   // typed over the draft by hand
  } });
  ok(w.r21.length === 0 && /Not recorded : 1/.test(w.sum) &&
     w.sum.indexOf('NOT recorded: its DECISION on ' + Q27 + ' is no longer the one you chose.') >= 0,
     'the DECISION on REQ-BOB was typed over before the single writer runs: nothing on 21, counted Not recorded');
}
// The draft write itself: a REQUEST ID on two rows, or a request no longer on the queue, writes nothing.
{
  world27(ROWS27);
  find27('REQ-CAL').r[c27('REQUEST ID')] = 'REQ-BOB';
  const want = { requestId: 'REQ-BOB', trainee: 'Syn Bob', skillId: 'SYN-A', skill: 'Synthetic SYN-A' };
  const a = writeQueueDecisionIfOpenV20_8_(want, 'Approve sign-off', 'Syn Decider', new Date(), 'Synthetic: r');
  const b = writeQueueDecisionIfOpenV20_8_(Object.assign({}, want, { requestId: 'REQ-GONE' }), 'Approve sign-off', 'Syn Decider', new Date(), 'Synthetic: r');
  // round 6 TR36 (declared change): a REQUEST ID on two rows has its own reason; it was the moved-or-changed one.
  ok(a === 'REQUEST ID REQ-BOB is on two rows of ' + Q27 + ' (rows 6, 7); nothing recorded. Fix the duplicate there first.' &&
     b === QUEUE_REQUEST_MOVED_V20_8 &&
     dataRows(Q27).every(r => !String(r[c27('DECISION')] || '').trim()) &&
     QUEUE_REQUEST_MOVED_V20_8 === 'this request moved or changed while you were answering. Nothing was written for this row.',
     'writeQueueDecisionIfOpenV20_8_: a REQUEST ID on two rows, or one no longer on the queue, writes nothing; the duplicate is named as one (TR36), the missing one gives the moved-or-changed reason');
}

// ================================================================= //
section('TR32 a guided queue session lists what was not recorded first, and counts a failed item');
// ================================================================= //
// Round 5 (RV3BTR4-DEC-3). The closing alert cut the result lines at 900 characters (800 on tab 23) in the order they
// happened, so in a long session the reason that "Not recorded : N (the reason is below)" pointed to, or a TR24
// "SKIPPED: decided by someone else" line, was cut away. An item whose single writer could not get the lock counted in
// no total and left its draft on tab 20 without saying so. Synthetic people only.
const many32 = (view) => { const rows = []; for (let i = 0; i < 12; i++) rows.push(view ? ['Syn Amy', 'SYN-' + String.fromCharCode(65 + i), 'REQ-' + i] : ['Syn Trainee ' + String.fromCharCode(65 + i) + 'x', 'SYN-A', 'REQ-' + i]); return rows; };
const ans32 = () => { const a = []; for (let i = 0; i < 12; i++) a.push('R', 'Synthetic reason ' + i); return a; };
[['workMyQueueV20_1', WQ27, null, false], ['approveTraineeOnViewV20_1', VA27, view27, true]].forEach(([name, run, prep, view]) => {
  // The 12th item is refused by the single writer.
  world27(many32(view)); prep && prep();
  const real32 = recordDecisionForRowV20_1_;
  recordDecisionForRowV20_1_ = (row, want) => (want && want.requestId === 'REQ-11'
    ? 'Row ' + row + ' NOT recorded: synthetic refusal of the twelfth item.' : real32(row, want));
  let u;
  try { u = fakeUi(ans32()); run(); } finally { SpreadsheetApp.getUi = realGetUi; recordDecisionForRowV20_1_ = real32; }
  const sum = u.alerts[u.alerts.length - 1] || '';
  const iRef = sum.indexOf('NOT recorded: synthetic refusal of the twelfth item.'), iRec = sum.indexOf('Recorded SD-');
  ok(/Returned : 11\nSkipped : 0\nNot recorded : 1 \(the reason is below\)/.test(sum) && iRef > 0 && iRec > iRef,
     name + ', 12 items, the 12th refused: the refusal is in the alert, above the Recorded lines (before TR32 it was cut away)');
  const shown = (sum.match(/^Recorded SD-/gm) || []).length, more = sum.match(/\((\d+) more "Recorded" line\(s\) not shown here; each is on 18 SYSTEM LOG as SKILL DECISION RECORDED\.\)$/);
  ok(more && shown + Number(more[1]) === 11 &&
     sum.split('\n').filter(l => /^Recorded SD-/.test(l)).every(l => /^Recorded SD-\S+ : .+ \/ .+ \/ Return for more evidence\.$/.test(l)),
     name + ': the Recorded lines are whole, and the ones left out are counted (' + shown + ' shown, ' + (more ? more[1] : '?') + ' more)');
});
// Another decider records the 12th request while this session answers it: the TR24 skip line stays visible.
{
  world27(many32(false));
  const u32 = { alerts: [] }; let n = 0; const qa = ans32();
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { u32.alerts.push(Array.prototype.slice.call(arguments).join(' | ')); return 'OK'; },
    prompt: function () {
      n++;
      if (n === 24) { const x = find27('REQ-11'); otherDecides27('REQ-11'); recordDecisionForRowV20_1_(x.n); }
      const a = qa.length ? qa.shift() : null;
      return { getSelectedButton: () => (a === null ? 'CANCEL' : 'OK'), getResponseText: () => (a === null ? '' : a) };
    }
  });
  try { workMyQueueV20_1(); } finally { SpreadsheetApp.getUi = realGetUi; }
  const sum = u32.alerts[u32.alerts.length - 1] || '';
  ok(/Returned : 11\nSkipped : 1/.test(sum) && sum.indexOf('SKIPPED: decided by someone else while you were answering. Nothing was written for this row.') >= 0,
     'workMyQueueV20_1, 12 items, the 12th decided by someone else meanwhile: Skipped : 1, and its reason is in the alert');
}
// The draft write gets the lock, the single writer does not: Failed : 1, and the draft on tab 20 is named.
[['workMyQueueV20_1', WQ27, null, ROWS27, ['R', 'Synthetic: reason written for Amy'], 'REQ-AMY', 'GUIDED QUEUE SESSION', /^0 approved, 0 returned, 0 skipped, 1 failed via workMyQueueV20_1$/],
 ['approveTraineeOnViewV20_1', VA27, view27, ROWS27V, ['R', 'Synthetic: reason written for SYN-A'], 'REQ-A1', 'TRAINEE VIEW APPROVAL SESSION', /^Syn Amy : 0 approved, 0 returned, 0 skipped, 1 failed$/]
].forEach(([name, run, prep, rows, answers, req, kind, logRe]) => {
  world27(rows); prep && prep();
  const realLock = LockService.getScriptLock; let calls = 0;
  LockService.getScriptLock = function () { const l = realLock(); return { tryLock: ms => (++calls === 1), waitLock: l.waitLock, releaseLock: l.releaseLock }; };
  let u;
  try { u = fakeUi(answers); run(); } finally { SpreadsheetApp.getUi = realGetUi; LockService.getScriptLock = realLock; }
  const sum = u.alerts[u.alerts.length - 1] || '';
  ok(/Approved : 0\nReturned : 0\nSkipped : 0\nFailed : 1 \(the reason is below\)/.test(sum) &&
     sum.indexOf('FAILED: Error: Could not obtain the script lock for "recordDecision" within 30000 ms. Its draft decision was left on ' + Q27 +
       ': finish it there with the RECORD checkbox, or clear it.') >= 0 &&
     find27(req).r[c27('DECISION')] === 'Return for more evidence' && find27(req).r[c27('RECORD STATUS')] === 'OPEN' &&
     S.SYSLOG.some(l => l.kind === kind && logRe.test(l.detail)),
     name + ', the single writer cannot get the lock: Failed : 1, the line says the draft was left on tab 20 (it is there), and the session row counts it');
});
// The draft write itself cannot get the lock: Failed : 1, nothing written.
{
  world27(ROWS27); S.LOCK_FREE = false;
  let u;
  try { u = fakeUi(['R', 'Synthetic: reason written for Amy']); workMyQueueV20_1(); } finally { SpreadsheetApp.getUi = realGetUi; S.LOCK_FREE = true; }
  const sum = u.alerts[u.alerts.length - 1] || '';
  ok(/Failed : 1 \(the reason is below\)/.test(sum) && /FAILED: Error: Could not obtain the script lock for "queueDecisionDraft" within 30000 ms\. Its draft decision was not written\./.test(sum) &&
     !String(find27('REQ-AMY').r[c27('DECISION')] || '').trim(),
     'workMyQueueV20_1, the draft write cannot get the lock: Failed : 1, "Its draft decision was not written", and the row is untouched');
}

// ================================================================= //
section('TR34 a sort of tab 20 cannot put a guided draft on another row, and the single writer records only the session\'s own draft');
// ================================================================= //
// Round 6 (RV3BTR5-DEC-1). The menu "Rebuild the skill matrix" (and seedTraineeSkills, organizeSkills, the runner steps)
// sorted 20 SKILL VALIDATION QUEUE without the script lock. Landing between the draft lock's queue read and its four
// cell writes (writeQueueDecisionV20_1_ read the queue again), such a sort put session A's draft on another request,
// or on a RECORDED row; and the single writer, comparing only DECISION, could record another decider's draft under A.
// X1, X1b and X1c are the reviewer's shapes (an unlocked rebuild run at the second queue read inside the draft lock).
// After TR34 the draft lock reads the queue once, so that point no longer exists; the V shapes run the same unlocked
// sort right after the locked lookup instead, which the row re-check must catch. Synthetic people only; session A is
// the configured Training Division address, never printed. The other deciders are synthetic @example.invalid accounts.
const UB34 = 'syn.bee@example.invalid';
function reg34() {
  prodTab(TAB.REGISTRY, [
    { 'PERSON ID': 'P-SYN-A', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Leader Ay', 'EMAIL': String(CONFIG.TCO_EMAIL), 'ROLE': 'TRAINING_DIVISION', 'ACTIVE': 'Y' },
    { 'PERSON ID': 'P-SYN-B', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Leader Bee', 'EMAIL': UB34, 'ROLE': 'Division Chief of Training', 'ACTIVE': 'Y' }]);
}
const RZ34 = [['Syn Amy', 'SYN-A', 'REQ-AMY'], ['Syn Zed', 'SYN-A', 'REQ-ZED'], ['Syn Bob', 'SYN-A', 'REQ-BOB']];
const recordedZed34 = () => {
  const z = find27('REQ-ZED'); z.r[c27('RECORD STATUS')] = 'RECORDED'; z.r[c27('DECISION')] = 'Approve sign-off';
  z.r[c27('DECIDED BY')] = 'Syn Earlier Decider'; z.r[c27('DECISION DATE')] = daysAgo(20); z.r[c27('Reason for the decision')] = 'Synthetic: the earlier recorded reason';
  S.SHEETS[TAB.SKILLS].g.forEach(r => { if (r && r[0] === 'Syn Zed') r[6] = 'SIGNED OFF'; });
};
const zedKept34 = () => { const z = find27('REQ-ZED'); return !!z && z.r[c27('RECORD STATUS')] === 'RECORDED' && z.r[c27('DECIDED BY')] === 'Syn Earlier Decider' &&
  z.r[c27('Reason for the decision')] === 'Synthetic: the earlier recorded reason' && z.r[c27('DECISION')] === 'Approve sign-off'; };
const r21of34 = () => dataRows(TAB.SKILL_SIGNOFF).map(r => [r[s27('REQUEST ID')], r[s27('TRAINEE')], r[s27('SKILL ID')], r[s27('DECISION')],
  r[s27('Reason given')], r[s27('DECIDED BY PERSON ID')]].join('|'));
// One guided session of A. o.inject(where) runs the "unlocked rebuild": where 'read2' = at the second queue read inside the
// draft lock (the reviewer's point), 'lookup' = right after the locked lookup. o.before[label] runs once, just before the
// lock of that label is asked for (the other writer gets it first).
function session34(o) {
  world27(o.rows); reg34(); o.prep && o.prep();
  const unsort = sortOn27(), realRebuild = rebuildSkillMatrixV19_, realQT = queueTableV20_1_, realRow = queueRequestRowV20_8_, realW = withScriptLockV20_1_;
  let reads = 0, fired = false;
  rebuildSkillMatrixV19_ = () => finishRebuild27();
  queueTableV20_1_ = function () {
    if (o.where === 'read2' && !fired && LOCK_HELD_V20_1_.held && LOCK_HELD_V20_1_.label === 'queueDecisionDraft' && ++reads === 2) { fired = true; o.inject(); }
    return realQT();
  };
  queueRequestRowV20_8_ = function (t, expect) {
    const hit = realRow(t, expect);
    if (o.where === 'lookup' && !fired && LOCK_HELD_V20_1_.held && LOCK_HELD_V20_1_.label === 'queueDecisionDraft') { fired = true; o.inject(); }
    return hit;
  };
  const before = Object.assign({}, o.before || {});
  withScriptLockV20_1_ = function (label, ms, fn) { const b = before[label]; if (b) { delete before[label]; b(); } return realW(label, ms, fn); };
  let u;
  try { u = fakeUi(o.answers); workMyQueueV20_1(); }
  finally {
    SpreadsheetApp.getUi = realGetUi; rebuildSkillMatrixV19_ = realRebuild; queueTableV20_1_ = realQT; queueRequestRowV20_8_ = realRow;
    withScriptLockV20_1_ = realW; unsort(); asLeader();
  }
  return { sum: u.alerts[u.alerts.length - 1] || '', fired };
}
const unlockedRebuild34 = () => { S.SHEETS[TAB.SKILLS].g.push(AARON27.slice()); refreshSkillValidationQueueV19_(); ensureQueueRequestIdsV20_1_(); };
const BOB34 = 'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: approval rationale written for Bob|P-SYN-A';
const noDraftBut34 = id => dataRows(Q27).every(r => r[c27('REQUEST ID')] === id || r[c27('RECORD STATUS')] !== 'OPEN' || !String(r[c27('DECISION')] || '').trim());
{ // X1
  const w = session34({ rows: ROWS27, where: 'read2', inject: unlockedRebuild34, answers: BOB_A });
  ok(untouched27({ find: find27 }, ['REQ-AMY']) && noDraftBut34('REQ-BOB'),
     'X1 (reviewer): an unlocked rebuild at the second queue read inside the draft lock: REQ-AMY, which A skipped, gets no draft (before TR34 it got A\'s draft for Bob)');
  ok(JSON.stringify(r21of34()) === JSON.stringify([BOB34]) && /Approved : 1\nReturned : 0\nSkipped : 1/.test(w.sum),
     'X1: 21 holds A\'s decision on REQ-BOB, the request A answered (before TR34 nothing was recorded)');
}
{ // X1b
  let bSays = '';
  const w = session34({ rows: ROWS27, where: 'read2', inject: unlockedRebuild34, answers: ['S', 'A', 'Synthetic: A approval rationale for Bob'],
    before: { recordDecision: () => {
      S.ACTIVE = UB34; S.EFFECTIVE = UB34;
      bSays = writeQueueDecisionIfOpenV20_8_({ requestId: 'REQ-BOB', trainee: 'Syn Bob', skillId: 'SYN-A', skill: 'Synthetic SYN-A' },
        'Approve sign-off', UB34, new Date(), 'Synthetic: B approval rationale for Bob');
      asLeader();
    } } });
  const r21 = r21of34();
  ok(r21.length === 1 && r21[0] === 'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: A approval rationale for Bob|P-SYN-A' &&
     !r21.some(r => /B approval rationale/.test(r)),
     'X1b (reviewer): B answers Bob while A waits for the single writer: 21 holds only A\'s own draft under A (before TR34: B\'s rationale under A\'s identity)');
  ok(bSays === QUEUE_DECIDED_ELSEWHERE_V20_8 && /Approved : 1/.test(w.sum),
     'X1b: B\'s draft write finds A\'s draft on REQ-BOB and writes nothing');
}
{ // X1c
  const w = session34({ rows: RZ34, prep: recordedZed34, where: 'read2', inject: () => refreshSkillValidationQueueV19_(),
    answers: ['S', 'A', 'Synthetic: A approval rationale for Bob'] });
  ok(zedKept34(), 'X1c (reviewer): queue unsorted, an unlocked sort inside the draft lock: the RECORDED row REQ-ZED keeps its DECIDED BY and reason (before TR34 A\'s draft overwrote them)');
  ok(JSON.stringify(r21of34()) === JSON.stringify(['REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: A approval rationale for Bob|P-SYN-A']) && /Approved : 1/.test(w.sum),
     'X1c: A\'s decision is recorded on REQ-BOB');
}
const MOVED34 = 'Syn Bob — Synthetic SYN-A SKIPPED: ' + QUEUE_REQUEST_MOVED_V20_8;
{ // V1: the same unlocked rebuild, right after the locked lookup
  const w = session34({ rows: ROWS27, where: 'lookup', inject: unlockedRebuild34, answers: BOB_A });
  ok(w.fired && dataRows(Q27).some(r => r[1] === 'Syn Aaron'), 'V1: setup, the unlocked rebuild ran inside the draft lock, after the lookup, and Syn Aaron sorts first');
  ok(dataRows(Q27).every(r => !String(r[c27('DECISION')] || '').trim()) && r21of34().length === 0 &&
     w.sum.indexOf(MOVED34) >= 0 && /Approved : 0\nReturned : 0\nSkipped : 2/.test(w.sum),
     'V1: the row read again before the writes no longer holds REQ-BOB: nothing is written anywhere, and Bob is skipped as moved (before TR34 REQ-AMY got A\'s draft)');
}
{ // V2: the same, on an unsorted queue with a RECORDED row
  const w = session34({ rows: RZ34, prep: recordedZed34, where: 'lookup', inject: () => refreshSkillValidationQueueV19_(),
    answers: ['S', 'A', 'Synthetic: A approval rationale for Bob'] });
  ok(w.fired && zedKept34() && noDraftBut34('none') && r21of34().length === 0 && w.sum.indexOf(MOVED34) >= 0,
     'V2: an unsorted queue sorted right after the lookup: the RECORDED row REQ-ZED is not touched, nothing is written, Bob is skipped as moved');
}
{ // (c): the draft on REQ-BOB is no longer A's when the single writer runs
  const typedOver = (by, why) => () => { const b = find27('REQ-BOB'); if (by) b.r[c27('DECIDED BY')] = by; b.r[c27('Reason for the decision')] = why; };
  const w1 = session34({ rows: ROWS27, answers: BOB_A, before: { recordDecision: typedOver(UB34, 'Synthetic: B approval rationale for Bob') } });
  ok(r21of34().length === 0 && /Not recorded : 1/.test(w1.sum) &&
     w1.sum.indexOf('Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: its DECIDED BY or reason on ' + Q27 + ' is no longer your draft.') >= 0 &&
     S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && /^REQ-BOB \| Request REQ-BOB .*no longer your draft\.$/.test(l.detail)),
     'another decider\'s draft (same DECISION) on REQ-BOB when A\'s single writer runs: nothing on 21, counted Not recorded, logged (before TR34 it was recorded under A)');
  const w2 = session34({ rows: ROWS27, answers: BOB_A, before: { recordDecision: typedOver('', 'Synthetic: a reason typed over by hand') } });
  ok(r21of34().length === 0 && w2.sum.indexOf('NOT recorded: its DECIDED BY or reason on ' + Q27 + ' is no longer your draft.') >= 0,
     'only the reason typed over between the two locks: nothing on 21');
  // Control: a reason that starts with "-" is stored behind an apostrophe (sanitizeCellV20_1_), which Sheets does not keep.
  const w3 = session34({ rows: ROWS27, answers: ['S', 'A', '-Synthetic: a dash-led reason for Bob'], before: { recordDecision: () => {
    const b = find27('REQ-BOB'); b.r[c27('Reason for the decision')] = String(b.r[c27('Reason for the decision')]).replace(/^'/, ''); } } });
  ok(r21of34().length === 1 && /^REQ-BOB\|Syn Bob\|SYN-A\|Approve sign-off\|/.test(r21of34()[0]) && /Approved : 1/.test(w3.sum),
     'control: A\'s own draft with a "-" reason, read back as Sheets keeps it (no apostrophe), is recorded');
}

section('TR35 a RECORD tick records the request that was ticked, found again by its REQUEST ID under the lock');
// ================================================================= //
// Round 6 (RV3BTR5-DEC-2). The RECORD checkbox passed only the ticked row number, and the single writer recorded
// whatever request was on that row once it had the lock. A double tick (the box resets at once) whose second handler
// waited while the first one's rebuild re-sorted the queue, and a guided session drafted the request that slid into
// that row, recorded that other request under the ticking decider. The tick now reads the row's REQUEST ID, trainee,
// SKILL ID, SKILL, DECISION, DECIDED BY and reason when the edit event is handled, and the single writer finds the
// request again by REQUEST ID under the lock. A row with no REQUEST ID keeps the row number, but only while it still
// names the ticked trainee, SKILL ID and SKILL. Session A is the configured Training Division address and B the
// configured command address (a decider role is given only by CONFIG); neither is printed. Their registry rows are synthetic.
const UB35 = String(CONFIG.CHIEF_EMAIL);
function reg35() {
  prodTab(TAB.REGISTRY, [
    { 'PERSON ID': 'P-SYN-A', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Leader Ay', 'EMAIL': String(CONFIG.TCO_EMAIL), 'ROLE': 'TRAINING_DIVISION', 'ACTIVE': 'Y' },
    { 'PERSON ID': 'P-SYN-B', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Leader Bee', 'EMAIL': UB35, 'ROLE': 'TRAINING_DIVISION', 'ACTIVE': 'Y' }]);
}
const draft35 = (id, by, why, decision) => { const x = find27(id); x.r[c27('DECISION')] = decision || 'Approve sign-off'; x.r[c27('DECIDED BY')] = by;
  x.r[c27('DECISION DATE')] = daysAgo(0); x.r[c27('Reason for the decision')] = why; return x.n; };
const tick35 = n => onSheetEdit({ range: S.SHEETS[Q27].getRange(n, QUEUE_RECORD_COL_V20_1), value: 'TRUE', triggerUid: 'synthetic', authMode: 'FULL' });
const swap35 = (a, b) => { const q = S.SHEETS[Q27].g, x = q[a - 1]; q[a - 1] = q[b - 1]; q[b - 1] = x; };
// Runs fn with: the rebuild that re-sorts (finishRebuild27 and a real sort), every single-writer result collected, and
// before[label] run once just before the lock of that label is asked for (the other writer gets it first).
function ticks35(o, fn) {
  world27(o.rows); reg35(); o.prep && o.prep();
  const unsort = sortOn27(), realRebuild = rebuildSkillMatrixV19_, realRec = recordDecisionForRowV20_1_, realW = withScriptLockV20_1_;
  const out = [], before = Object.assign({}, o.before || {});
  rebuildSkillMatrixV19_ = () => finishRebuild27();
  recordDecisionForRowV20_1_ = function (row, expect) { const r = String(realRec(row, expect)); out.push(r); return r; };
  withScriptLockV20_1_ = function (label, ms, f) { const b = before[label]; if (b) { delete before[label]; b(); } return realW(label, ms, f); };
  try { fn(); }
  finally { rebuildSkillMatrixV19_ = realRebuild; recordDecisionForRowV20_1_ = realRec; withScriptLockV20_1_ = realW; unsort(); asLeader(); }
  return out;
}
const B_WHY35 = 'Synthetic: B rationale written for Cal';
const bDrafts35 = () => { S.ACTIVE = UB35; S.EFFECTIVE = UB35;
  const said = writeQueueDecisionIfOpenV20_8_({ requestId: 'REQ-CAL', trainee: 'Syn Cal', skillId: 'SYN-A', skill: 'Synthetic SYN-A' }, 'Approve sign-off', UB35, new Date(), B_WHY35);
  asLeader(); return said; };
const bRecords35 = () => { S.ACTIVE = UB35; S.EFFECTIVE = UB35;
  const said = String(recordDecisionForRowV20_1_(0, { requestId: 'REQ-CAL', trainee: 'Syn Cal', skillId: 'SYN-A', skill: 'Synthetic SYN-A',
    decision: 'Approve sign-off', decidedBy: UB35, rationale: B_WHY35 }));
  asLeader(); return said; };
const A_BOB35 = 'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|Synthetic: A reason for Bob|P-SYN-A';
const B_CAL35 = 'REQ-CAL|Syn Cal|SYN-A|Approve sign-off|' + B_WHY35 + '|P-SYN-B';
{ // X2 (reviewer's double tick): tick 2's handler reads the row while tick 1 still holds the lock
  let bSaid = '', calRow = 0, fired = false;
  const out = ticks35({ rows: ROWS27, prep: () => draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob') }, () => {
    withScriptLockV20_1_ = (w => function (label, ms, f) {       // the first recordDecision lock is tick 2's
      if (label === 'recordDecision' && !fired) { fired = true; tick35(6); calRow = find27('REQ-CAL').n; bSaid = bDrafts35() || 'wrote'; }
      return w(label, ms, f);
    })(withScriptLockV20_1_);
    tick35(6);
  });
  const bRec = bRecords35();
  ok(UB35.toLowerCase() !== LEADER() && calRow === 6 && bSaid === 'wrote', 'X2: setup, B is another decider; tick 1 recorded REQ-BOB and its rebuild sorted REQ-CAL into row 6, where B then drafted it');
  ok(out.length === 2 && /^Recorded SD-/.test(out[0]) && out[1] === 'Row 7 is RECORDED, not OPEN. Nothing recorded.',
     'X2 (reviewer): tick 2 finds REQ-BOB, the request it ticked, already RECORDED and records nothing (before TR35 it recorded REQ-CAL)');
  ok(JSON.stringify(r21of34()) === JSON.stringify([A_BOB35, B_CAL35]) && /^Recorded SD-/.test(bRec),
     'X2: 21 holds REQ-BOB under A and REQ-CAL under B, with B\'s rationale (before TR35 REQ-CAL was recorded under A)');
}
{ // X2 in the order the reviewer's probe ran it: tick 2's handler reads row 6 after tick 1, before B's draft
  let bSaid = '', fired = false;
  const out = ticks35({ rows: ROWS27, prep: () => draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob') }, () => {
    tick35(6);
    withScriptLockV20_1_ = (w => function (label, ms, f) {
      if (label === 'recordDecision' && !fired) { fired = true; bSaid = bDrafts35() || 'wrote'; }
      return w(label, ms, f);
    })(withScriptLockV20_1_);
    tick35(6);
  });
  const bRec = bRecords35();
  ok(out.length === 2 && out[1] === 'Request REQ-CAL (Syn Cal / Synthetic SYN-A) NOT recorded: its DECISION changed after you ticked RECORD. Check the row, then tick RECORD again.' &&
     JSON.stringify(r21of34()) === JSON.stringify([A_BOB35, B_CAL35]) && /^Recorded SD-/.test(bRec),
     'X2 (probe order): tick 2 ticked REQ-CAL with no decision; B drafted it before tick 2 got the lock: nothing recorded by A, B records it (before TR35 A recorded it)');
}
{ // a writer holding the lock re-sorts between the tick and the lock: the ticked request is recorded where it now is
  const out = ticks35({ rows: ROWS27, prep: () => { draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob'); draft35('REQ-CAL', UB35, B_WHY35); },
    before: { recordDecision: () => swap35(6, 7) } }, () => tick35(6));
  const cal = find27('REQ-CAL');
  ok(out.length === 1 && /^Recorded SD-.*Syn Bob/.test(out[0]) && JSON.stringify(r21of34()) === JSON.stringify([A_BOB35]) &&
     cal.r[c27('RECORD STATUS')] === 'OPEN' && cal.r[c27('DECIDED BY')] === UB35,
     'REQ-BOB ticked on row 6, then REQ-CAL (B\'s draft) sorted into row 6: REQ-BOB is recorded, REQ-CAL keeps B\'s draft, OPEN (before TR35 REQ-CAL was recorded under A)');
}
{ // the ticked request changed between the tick and the lock
  const other = QUEUE_DECISIONS_V19.filter(d => d !== 'Approve sign-off')[0];
  let out = ticks35({ rows: ROWS27, prep: () => draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob'),
    before: { recordDecision: () => { find27('REQ-BOB').r[c27('DECISION')] = other; } } }, () => tick35(6));
  ok(out.length === 1 && out[0] === 'Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: its DECISION changed after you ticked RECORD. Check the row, then tick RECORD again.' &&
     r21of34().length === 0 && S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && /^REQ-BOB \| Request REQ-BOB .*after you ticked RECORD/.test(l.detail)),
     'DECISION changed after the tick: nothing on 21, the reason is logged (before TR35 the changed decision was recorded)');
  out = ticks35({ rows: ROWS27, prep: () => draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob'),
    before: { recordDecision: () => { const b = find27('REQ-BOB'); b.r[c27('DECIDED BY')] = UB35; b.r[c27('Reason for the decision')] = 'Synthetic: B reason typed over'; } } }, () => tick35(6));
  ok(out.length === 1 && out[0] === 'Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: its DECIDED BY or reason changed after you ticked RECORD. Check the row, then tick RECORD again.' &&
     r21of34().length === 0, 'DECIDED BY and reason typed over after the tick: nothing on 21 (before TR35 B\'s reason was recorded under A)');
}
// No REQUEST ID on the ticked row (a new row before a loop or a record gives it one; production has none): the row
// number, as before, while it still names the ticked trainee, SKILL ID and SKILL; otherwise nothing is recorded.
const NOID35 = [['Syn Amy', 'SYN-A', ''], ['Syn Bob', 'SYN-A', ''], ['Syn Cal', 'SYN-A', '']];
const rowOf35 = name => { const q = S.SHEETS[Q27].g; for (let i = 4; i < q.length; i++) if (q[i] && q[i][1] === name) return { r: q[i], n: i + 1 }; return null; };
const noIdDraft35 = (name, by, why) => () => { const x = rowOf35(name); x.r[c27('DECISION')] = 'Approve sign-off'; x.r[c27('DECIDED BY')] = by;
  x.r[c27('DECISION DATE')] = daysAgo(0); x.r[c27('Reason for the decision')] = why; };
{
  let out = ticks35({ rows: NOID35, prep: noIdDraft35('Syn Bob', LEADER(), 'Synthetic: A reason for Bob') }, () => tick35(6));
  const r21 = dataRows(TAB.SKILL_SIGNOFF);
  ok(out.length === 1 && /^Recorded SD-.*Syn Bob/.test(out[0]) && r21.length === 1 && r21[0][s27('TRAINEE')] === 'Syn Bob' &&
     String(r21[0][s27('REQUEST ID')] || '').trim() !== '', 'no REQUEST ID, nothing changed: the ticked row is recorded as before, and gets a REQUEST ID');
  out = ticks35({ rows: NOID35, prep: () => { noIdDraft35('Syn Bob', LEADER(), 'Synthetic: A reason for Bob')(); noIdDraft35('Syn Cal', UB35, B_WHY35)(); },
    before: { recordDecision: () => swap35(6, 7) } }, () => tick35(6));
  ok(out.length === 1 && out[0] === 'Request (no REQUEST ID) (Syn Bob / Synthetic SYN-A) NOT recorded: it is gone or changed since you ticked RECORD. Check the row, then tick RECORD again.' &&
     dataRows(TAB.SKILL_SIGNOFF).length === 0 && rowOf35('Syn Cal').r[c27('RECORD STATUS')] === 'OPEN' && rowOf35('Syn Bob').r[c27('RECORD STATUS')] === 'OPEN',
     'no REQUEST ID, and another trainee\'s drafted row is now at the ticked row number: nothing recorded (before TR35 Syn Cal was recorded under A)');
}

section('TR36 the single writer\'s refusals end with one period, and a REQUEST ID on two rows is named as a duplicate');
// ================================================================= //
// Round 6 (RV3BTR5-DEC-3, DEC-4). The moved refusal ended "...while you were answering.." (the sentence kept its own
// period and another was added). A REQUEST ID already on two rows (a hand copy) was skipped as "moved or changed while
// you were answering", though neither happened; it now gets its own text, naming the rows. Nothing is written either way.
const DUP36 = id => 'REQUEST ID ' + id + ' is on two rows of ' + Q27 + ' (rows 6, 7); nothing recorded. Fix the duplicate there first.';
{
  world27(ROWS27);
  const gone = String(recordDecisionForRowV20_1_(0, { requestId: 'REQ-GONE', trainee: 'Syn Bob', skillId: 'SYN-A', skill: 'Synthetic SYN-A', decision: 'Approve sign-off' }));
  ok(gone === 'Request REQ-GONE (Syn Bob / Synthetic SYN-A) NOT recorded: this request moved or changed while you were answering.' &&
     dataRows(TAB.SKILL_SIGNOFF).length === 0,
     'the single writer\'s moved refusal, in full: one period at the end (it ended "answering..")');
  const w = race27({ model: 'none', run: WQ27, answers: BOB_A, rows: ROWS27, atLock: 2, atLockDo: () => { find27('REQ-BOB').r[1] = 'Syn Bobby'; } });
  ok(w.sum.split('\n').indexOf('Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: this request moved or changed while you were answering.') >= 0 &&
     w.sum.indexOf('answering..') < 0, 'and so in the guided session\'s summary line');
}
{ // the reviewer's X7: REQ-CAL is on Bob's row too, before the session starts
  world27(ROWS27);
  find27('REQ-BOB').r[c27('REQUEST ID')] = 'REQ-CAL';
  const before = JSON.stringify(dataRows(Q27));
  const u = fakeUi(['S', 'A', 'Synthetic: approval rationale written for Bob', 'A', 'Synthetic: approval rationale written for Cal']);
  try { workMyQueueV20_1(); } finally { SpreadsheetApp.getUi = realGetUi; }
  const sum = u.alerts[u.alerts.length - 1] || '';
  ok(sum.indexOf('Syn Bob — Synthetic SYN-A SKIPPED: ' + DUP36('REQ-CAL')) >= 0 &&
     sum.indexOf('Syn Cal — Synthetic SYN-A SKIPPED: ' + DUP36('REQ-CAL')) >= 0 && sum.indexOf('moved or changed') < 0 &&
     JSON.stringify(dataRows(Q27)) === before && dataRows(TAB.SKILL_SIGNOFF).length === 0,
     'X7 (reviewer): a REQUEST ID on two rows before the session: both items are skipped naming the duplicate and its rows, nothing is written (it said "moved or changed while you were answering")');
}
{ // the single writer: a RECORD tick on a row whose REQUEST ID is also on another row
  const out = ticks35({ rows: ROWS27, prep: () => { draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob'); find27('REQ-CAL').r[c27('REQUEST ID')] = 'REQ-BOB'; } },
    () => tick35(6));
  ok(out.length === 1 && out[0] === DUP36('REQ-BOB') && dataRows(TAB.SKILL_SIGNOFF).length === 0 &&
     S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && l.detail === 'REQ-BOB | ' + DUP36('REQ-BOB')),
     'a RECORD tick on a row whose REQUEST ID is on two rows: the single writer names the duplicate, records nothing, logs it');
}

// ================================================================= //
section('TR40 recordPending records only the drafts its one read saw, each found again by REQUEST ID under the lock');
// ================================================================= //
// Round 6b (the recordPending residual reported in round 6). recordPendingDecisionsV20_1 took every row number from one
// read of the queue and handed the single writer only the number, though each record rebuilds the matrix and the queue
// refresh may re-sort it. The refresh does not sort while any OPEN row holds a draft (v20.1), so the run's own records
// move nothing while a draft it read is still there; but once another decider has recorded (or cleared) the drafts
// left, the next record's rebuild re-sorts, and a later number can name another row: a complete draft the read never
// saw (another decider's, written meanwhile) was recorded under the account running recordPending. Each pending row is
// now handed over as the read saw it and found again by REQUEST ID; with no REQUEST ID, by the row number only while
// that row names the same trainee, SKILL ID and SKILL. Who is recorded as deciding is unchanged: the account running
// recordPending (TR3), with the typed DECIDED BY kept beside it when it names someone else. A (the configured Training
// Division address) runs recordPending; B is the configured command address. Neither is printed.
// o.first and o.second run once each, just before the run's first and second record ask for the lock (a record made
// inside them is not counted).
function pending40(o) {
  let said = '';
  const out = ticks35({ rows: o.rows, prep: o.prep }, () => {
    let asks = 0, inHook = false;
    withScriptLockV20_1_ = (w => function (label, ms, f) {
      if (label === 'recordDecision' && !inHook) {
        const h = ++asks === 1 ? o.first : asks === 2 ? o.second : null;
        if (h) { inHook = true; try { h(); } finally { inHook = false; } }
      }
      return w(label, ms, f);
    })(withScriptLockV20_1_);
    said = String(recordPendingDecisionsV20_1());
  });
  return { out, said };
}
const A_AMY40 = 'REQ-AMY|Syn Amy|SYN-A|Approve sign-off|Synthetic: A reason for Amy|P-SYN-A';
const aDrafts40 = () => { draft35('REQ-AMY', LEADER(), 'Synthetic: A reason for Amy'); draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob'); };
const ROWS40 = ROWS27.concat([['Syn Dee', 'SYN-A', 'REQ-DEE']]);
const B_BOB40 = 'Synthetic: B reason for Bob', B_DEE40 = 'Synthetic: B reason for Dee';
const asB40 = fn => { S.ACTIVE = UB35; S.EFFECTIVE = UB35; try { return fn(); } finally { asLeader(); } };
const bDraftsDee40 = () => asB40(() => writeQueueDecisionIfOpenV20_8_({ requestId: String(rowOf35('Syn Dee').r[c27('REQUEST ID')]), trainee: 'Syn Dee',
  skillId: 'SYN-A', skill: 'Synthetic SYN-A' }, 'Approve sign-off', UB35, new Date(), B_DEE40));
{ // the case: the run reads A's draft on REQ-AMY (row 5) and B's on REQ-BOB (row 6); B records REQ-BOB first; the run's
  // first record (REQ-AMY) then leaves no draft, so its rebuild re-sorts and REQ-DEE comes to row 6; B drafts REQ-DEE
  let deeRow = 0, bRec = '', bSaid = 'not run';
  const p = pending40({ rows: ROWS40, prep: () => { draft35('REQ-AMY', LEADER(), 'Synthetic: A reason for Amy'); draft35('REQ-BOB', UB35, B_BOB40); },
    first: () => { bRec = asB40(() => String(recordDecisionForRowV20_1_(0, { requestId: 'REQ-BOB', trainee: 'Syn Bob', skillId: 'SYN-A', skill: 'Synthetic SYN-A',
      decision: 'Approve sign-off', decidedBy: UB35, rationale: B_BOB40 }))); },
    second: () => { deeRow = find27('REQ-DEE').n; bSaid = bDraftsDee40(); } });
  const B_BOB = 'REQ-BOB|Syn Bob|SYN-A|Approve sign-off|' + B_BOB40 + '|P-SYN-B';
  ok(UB35.toLowerCase() !== LEADER() && /^Recorded SD-.*Syn Bob/.test(bRec) && deeRow === 6 && bSaid === '',
     'setup: B recorded REQ-BOB, the run\'s first record re-sorted the queue, REQ-DEE came to row 6 and B drafted it there');
  ok(p.out.length === 3 && /^Recorded SD-.*Syn Amy/.test(p.out[1]) && p.out[2] === 'Row 8 is RECORDED, not OPEN. Nothing recorded.' &&
     JSON.stringify(r21of34()) === JSON.stringify([B_BOB, A_AMY40]),
     'the run records REQ-AMY under A and finds REQ-BOB, the other draft it read, already RECORDED under B on row 8: nothing more (before TR40 row 6 gave B\'s REQ-DEE draft, recorded under A)');
  const dee = find27('REQ-DEE');
  ok(dee.r[c27('RECORD STATUS')] === 'OPEN' && dee.r[c27('DECIDED BY')] === UB35 && dee.r[c27('Reason for the decision')] === B_DEE40,
     'REQ-DEE, which the run never read, keeps B\'s draft, OPEN, for B to record');
}
{ // the read request changed before its record: nothing recorded for it, and the line says to run it again
  const other = QUEUE_DECISIONS_V19.filter(d => d !== 'Approve sign-off')[0];
  let p = pending40({ rows: ROWS27, prep: aDrafts40, second: () => { find27('REQ-BOB').r[c27('DECISION')] = other; } });
  ok(p.out.length === 2 && p.out[1] === 'Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: its DECISION changed after this run read the queue. Run this again.' &&
     JSON.stringify(r21of34()) === JSON.stringify([A_AMY40]) && p.said.indexOf(p.out[1]) >= 0 &&
     S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && l.detail === 'REQ-BOB | ' + p.out[1]),
     'DECISION changed after the read: REQ-BOB is not recorded, the summary and 18 say why (before TR40 the changed decision was recorded)');
  p = pending40({ rows: ROWS27, prep: aDrafts40,
    second: () => { const b = find27('REQ-BOB'); b.r[c27('DECIDED BY')] = UB35; b.r[c27('Reason for the decision')] = 'Synthetic: B reason typed over'; } });
  ok(p.out.length === 2 && p.out[1] === 'Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: its DECIDED BY or reason changed after this run read the queue. Run this again.' &&
     JSON.stringify(r21of34()) === JSON.stringify([A_AMY40]),
     'DECIDED BY and reason typed over after the read: REQ-BOB is not recorded (before TR40 B\'s reason was recorded under A)');
}
{ // no REQUEST ID at the read (production has none): the row number, only while it names the same trainee and skill.
  // The same race: B records Syn Bob with a RECORD tick, the run's first record re-sorts, B drafts Syn Dee on row 6.
  let deeRow = 0, bSaid = 'not run';
  const p = pending40({ rows: ROWS40.map(r => [r[0], r[1], '']),
    prep: () => { noIdDraft35('Syn Amy', LEADER(), 'Synthetic: A reason for Amy')(); noIdDraft35('Syn Bob', UB35, B_BOB40)(); },
    first: () => asB40(() => tick35(6)),
    second: () => { deeRow = rowOf35('Syn Dee').n; bSaid = bDraftsDee40(); } });
  const names21 = () => dataRows(TAB.SKILL_SIGNOFF).map(r => r[s27('TRAINEE')] + '|' + r[s27('Reason given')] + '|' + r[s27('DECIDED BY PERSON ID')]);
  ok(deeRow === 6 && bSaid === '' && p.out.length === 3 && /^Recorded SD-.*Syn Bob/.test(p.out[0]) && /^Recorded SD-.*Syn Amy/.test(p.out[1]) &&
     p.out[2] === 'Request (no REQUEST ID) (Syn Bob / Synthetic SYN-A) NOT recorded: it moved or changed after this run read the queue. Run this again.' &&
     JSON.stringify(names21()) === JSON.stringify(['Syn Bob|' + B_BOB40 + '|P-SYN-B', 'Syn Amy|Synthetic: A reason for Amy|P-SYN-A']) &&
     rowOf35('Syn Dee').r[c27('RECORD STATUS')] === 'OPEN' && rowOf35('Syn Dee').r[c27('DECIDED BY')] === UB35,
     'no REQUEST ID, and B\'s draft on Syn Dee is now at the second row number: nothing recorded for it, Syn Dee stays OPEN with B\'s draft (before TR40 it was recorded under A)');
}
{ // control, no re-sort into a draft: every draft read is recorded, as before
  const p = pending40({ rows: ROWS27, prep: aDrafts40 });
  ok(p.out.length === 2 && JSON.stringify(r21of34()) === JSON.stringify([A_AMY40, A_BOB35]) && /^RECORD PENDING DECISIONS\n\nRecorded SD-/.test(p.said),
     'control: two pending drafts, nothing else changes: both recorded under A, as before');
}
{ // whose identity (unchanged by TR40): the account running recordPending, with the typed DECIDED BY beside it
  const p = pending40({ rows: ROWS27, prep: () => draft35('REQ-BOB', UB35, 'Synthetic: reason typed as B') });
  const r21 = dataRows(TAB.SKILL_SIGNOFF);
  ok(p.out.length === 1 && r21.length === 1 && r21[0][s27('DECIDED BY')] === 'Syn Leader Ay (typed: ' + UB35 + ')' &&
     r21[0][s27('DECIDED BY PERSON ID')] === 'P-SYN-A',
     'whose identity: a pending draft whose DECIDED BY names B is recorded under A, who ran recordPending, with B\'s typed name kept beside it (unchanged)');
}

section('TR44 the tick and recordPending also refuse a DECISION DATE or EXPIRATION changed after their read');
// ================================================================= //
// Round 6b (RV40-L1). The tick (TR35) and recordPending (TR40) compared DECISION, DECIDED BY and reason, but the single
// writer read DECISION DATE and EXPIRATION from the live row under its lock: dates changed after the read went to 21
// under the account that ticked or ran it. Both are now passed as read and compared as dates (getTime(); a blank equals
// only a blank). A is the configured Training Division address, B the configured command address; neither is printed.
const sameDate44 = v => new Date(v.getTime());   // the same date read again: another Date object, the same time
{ // tick: DECISION DATE changed between the tick and the lock
  const out = ticks35({ rows: ROWS27, prep: () => draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob'),
    before: { recordDecision: () => { find27('REQ-BOB').r[c27('DECISION DATE')] = daysAgo(3); } } }, () => tick35(6));
  ok(c27('EXPIRATION') >= 0 && out.length === 1 &&
     out[0] === 'Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: its DECISION DATE or EXPIRATION changed after you ticked RECORD. Check the row, then tick RECORD again.' &&
     r21of34().length === 0 && S.SYSLOG.some(l => l.kind === 'SKILL DECISION BLOCKED' && l.detail === 'REQ-BOB | ' + out[0]),
     'TR44 tick: DECISION DATE changed after the tick: nothing on 21, the reason is logged (before TR44 the new date was recorded under A)');
  const same = ticks35({ rows: ROWS27, prep: () => draft35('REQ-BOB', LEADER(), 'Synthetic: A reason for Bob'),
    before: { recordDecision: () => { const b = find27('REQ-BOB'); b.r[c27('DECISION DATE')] = sameDate44(b.r[c27('DECISION DATE')]); } } }, () => tick35(6));
  ok(same.length === 1 && /^Recorded SD-.*Syn Bob/.test(same[0]) && JSON.stringify(r21of34()) === JSON.stringify([A_BOB35]),
     'TR44 tick, control: the same DECISION DATE written again (another Date, the same time), EXPIRATION blank as read: recorded, as before');
}
{ // recordPending: EXPIRATION set on a read draft before its record
  const p = pending40({ rows: ROWS27, prep: aDrafts40, second: () => { find27('REQ-BOB').r[c27('EXPIRATION')] = daysAgo(-365); } });
  ok(p.out.length === 2 && p.out[1] === 'Request REQ-BOB (Syn Bob / Synthetic SYN-A) NOT recorded: its DECISION DATE or EXPIRATION changed after this run read the queue. Run this again.' &&
     JSON.stringify(r21of34()) === JSON.stringify([A_AMY40]) && p.said.indexOf(p.out[1]) >= 0,
     'TR44 recordPending: EXPIRATION set after the read (blank when read): REQ-BOB is not recorded, the summary says why (before TR44 it was recorded with that EXPIRATION)');
  const q = pending40({ rows: ROWS27, prep: () => { aDrafts40(); find27('REQ-BOB').r[c27('EXPIRATION')] = daysAgo(-365); },
    second: () => { const b = find27('REQ-BOB'); b.r[c27('EXPIRATION')] = sameDate44(b.r[c27('EXPIRATION')]); b.r[c27('DECISION DATE')] = sameDate44(b.r[c27('DECISION DATE')]); } });
  ok(q.out.length === 2 && /^Recorded SD-.*Syn Bob/.test(q.out[1]) && JSON.stringify(r21of34()) === JSON.stringify([A_AMY40, A_BOB35]),
     'TR44 recordPending, control: both dates written again unchanged (other Date objects, the same times): both drafts recorded, as before');
}

F.done();
