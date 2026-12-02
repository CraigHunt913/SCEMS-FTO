// SCEMS v20.8 — persistence and association (A-D08/A-R03, B-14, B-15, B-16,
// A-R12, B-13/A-D04, A-R09). Production-shaped headers, synthetic people.
//   node test/tracker-persistence.test.js
process.env.TZ = 'America/New_York';          // the script's time zone; the date defect only shows here
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };
const snapshot = () => JSON.stringify(Object.keys(S.SHEETS).sort().map(n => [n, S.SHEETS[n].g]));

// ---------------------------------------------------------------- //
section('A-D08  a date-only Shift date is the local calendar day');
// ---------------------------------------------------------------- //
let d = parseDateSafeV20_1_('2026-08-06');
ok(d && d.getFullYear() === 2026 && d.getMonth() === 7 && d.getDate() === 6 && d.getHours() === 0,
   "'2026-08-06' parses as 6 Aug 2026 00:00 local (it used to be 5 Aug 20:00)");
ok(parseDateSafeV20_1_('2026-02-30') === null || parseDateSafeV20_1_('2026-02-30').getMonth() === 2, 'an impossible date does not throw');
d = parseDateSafeV20_1_('8/6/2026 14:05:00');
ok(d && d.getDate() === 6 && d.getHours() === 14, 'a timestamp with a time is read as before');
// Behavioural (was a match on the handler's source text): a Skills Quick Log
// response whose Shift date is '2026-08-06' is stored as 6 Aug, local midnight.
F.reset();
prodTab(TAB.LEDGER, []);
tab(TAB.SKILL_EVIDENCE, SKILL_EVIDENCE_HEADERS_V19.concat(SKILL_EVIDENCE_V20_1_EXTRA), []);
prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active', 'Training officer': 'Syn Fto' }]);
prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto', 'TRAINS EMT': 'Y', 'TRAINS AEMT': 'N', 'TRAINS PARAMEDIC': 'N', 'ACTIVE': 'Y' }]);
const skItem = (t, type, v, rows) => ({ getItem: () => ({ getTitle: () => t, getType: () => type, asGridItem: () => ({ getRows: () => rows }) }), getResponse: () => v });
const skResp = { getId: () => 'R-SD', getRespondentEmail: () => '', getTimestamp: () => new Date(),
  getItemResponses: () => [skItem('FTO name', 'TEXT', 'Syn Fto'), skItem('Trainee', 'TEXT', 'Syn Trainee'),
    skItem('Shift date', 'DATE', '2026-08-06'), skItem('Airway', 'GRID', ['Performed with coaching'], ['Synthetic skill']),
    skItem('Attestation', 'CHECKBOX', ['yes'])] };
onSkillsGridSubmitV20({ response: skResp, source: { getId: () => 'SKF', getTitle: () => FORM_TITLES.SKILLS_EMT } });
const evRow = S.SHEETS[TAB.SKILL_EVIDENCE].g[4] || [];
const sd = evRow[SKILL_EVIDENCE_HEADERS_V19.indexOf('SHIFT DATE')];
ok(sd instanceof Date && sd.getFullYear() === 2026 && sd.getMonth() === 7 && sd.getDate() === 6 && sd.getHours() === 0,
   'a skills submission with Shift date 2026-08-06 stores SHIFT DATE 6 Aug 2026 00:00 local');

F.reset();
const utcMidnight = new Date(Date.UTC(2026, 7, 6));          // what the old parse stored: 5 Aug 20:00 Eastern
const local = new Date(2026, 7, 7);                          // a correct row
prodTab(TAB.SKILL_EVIDENCE, [
  { 'EVENT ID': 'SE-1', 'SHIFT DATE': utcMidnight, 'TRAINEE': 'Syn Trainee', 'SKILL ID': 'SK-1', 'Accepted?': 'REJECTED', 'WRITER VERSION': 'v20.5.0' },
  { 'EVENT ID': 'SE-2', 'SHIFT DATE': local, 'TRAINEE': 'Syn Trainee', 'SKILL ID': 'SK-1', 'Accepted?': 'ACCEPTED', 'WRITER VERSION': 'v20.8.0' }]);
let before = snapshot();
const rows = shiftDateAffectedRowsV20_8_();
ok(rows.length === 1 && rows[0].row === 5 && rows[0].eventId === 'SE-1', 'the report finds exactly the day-early row');
ok(rows[0].proposed.getDate() === 6 && rows[0].proposed.getMonth() === 7, 'and names the date the form actually held (6 Aug)');
const rep = skillShiftDateReportV20_8();
ok(/1 row\(s\)/.test(rep) && /NOTHING WAS CHANGED/.test(rep) && !/Syn Trainee/.test(rep), 'the report is read-only and carries no names');
ok(snapshot() === before && !S.SENT.length, 'and wrote nothing, sent nothing');

// ---------------------------------------------------------------- //
section('B-14  registry person with no master row is not a valid trainee');
// ---------------------------------------------------------------- //
F.reset();
prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'P-1', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Released', 'NORMALIZED NAME': 'syn released', 'ACTIVE': 'Y' }]);
prodTab(TAB.MASTER, []);
prodTab(TAB.FTO_ROSTER, [{ 'FTO NAME': 'Syn Fto', 'TRAINS EMT': 'Y', 'TRAINS AEMT': 'N', 'TRAINS PARAMEDIC': 'N', 'ACTIVE': 'Y' }]);
const tr = resolveTraineeV20_1_('Syn Released');
ok(tr.ok === false && /not on 01 TRAINEE MASTER/.test(tr.reason) && tr.personId === 'P-1', 'resolves as NOT valid, with the reason, keeping the person ID');
const probs = validateSkillEventV20_1_({ shiftDate: daysAgo(1), stage: 'P', outcome: 'Successful', attested: true, note: '' },
  { id: 'SK-P', skill: 'Paramedic-only', status: 'APPROVED', emt: false, aemt: false, paramedic: true, active: true },
  tr, resolveFtoV20_1_('Syn Fto'));
ok(probs.some(p => /not on 01 TRAINEE MASTER/.test(p)), 'so the evidence is REJECTED instead of ACCEPTED');
prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Released', 'Level': 'EMT', 'Current Phase': 'Phase 1', 'Program status': 'Active' }]);
ok(resolveTraineeV20_1_('syn  released').ok === true, 'a registry person who IS on the master still resolves (name normalised)');

// ---------------------------------------------------------------- //
section('B-15  skill-queue appends land under the last real row; boxes only on real rows');
// ---------------------------------------------------------------- //
F.reset();
const QN = TAB.SKILL_VALIDATION, QH = F.PROD_HEADERS[QN];
const qs = tab(QN, QH, [[daysAgo(9), 'Syn Trainee', 'SK-1', 'D', 'Skill', '1 / 1 / 1 / 1', 'Approve sign-off', 'x', daysAgo(8), '', 'r',
  'RECORDED', daysAgo(9), '', 'QR-1', false]]);
for (let r = 6; r <= 2084; r++) { qs.g[r - 1] = []; qs.g[r - 1][15] = false; }     // the live padding (80_migration armed every row)
ok(lastRealRowV20_8_(qs, 4) === 5 && qs.getLastRow() === 2084, 'the last REAL row is 5 although getLastRow() says 2084');
const res = appendRowsHeaderMappedV20_1_(QN, 4, [{ 'TRAINEE': 'Syn Trainee', 'SKILL ID': 'SK-2', 'SKILL': 'Skill 2', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'QR-2' }],
  ['TRAINEE', 'RECORD STATUS', 'REQUEST ID']);
ok(res.firstRow === 6, 'a new request lands at row 6, not row 2085');
ok(qs.g[5][15] === false, 'and its RECORD checkbox is armed on that row');
const other = prodTab(TAB.LEDGER, [{ 'LEDGER KEY': 'K-1', 'STATE': 'PROCESSED' }]);
other.g.push(['', '', '', '', '', '', '', '', '', '', '=formula-only row']);
const r2 = appendRowsHeaderMappedV20_1_(TAB.LEDGER, 4, [{ 'LEDGER KEY': 'K-2', 'STATE': 'RECEIVED' }], ['LEDGER KEY']);
ok(r2.firstRow === 7, 'other tabs keep getLastRow(): a row holding only a formula is never written over');
// The PRODUCTION shape (Phase-1, VERIFIED on the snapshot): 94 real rows at
// 5-98, rows 99-2084 hold only an unticked RECORD box, and one real RECORDED
// row sits at 2085 below the padding. v20.8 keeps appending directly under the
// last real row, so here that is 2086; what must be true is that the preview
// reports the interior padding and says so, instead of "no padding".
F.reset();
const qp = tab(QN, QH, []);
const realRow = (i, st) => [daysAgo(30), 'Syn Trainee ' + i, 'SK-' + i, 'D', 'Skill', '1 / 1 / 1 / 1', 'Approve sign-off', 'x', daysAgo(29), '', 'r', st, daysAgo(30), '', 'QR-' + i, false];
for (let r = 5; r <= 98; r++) qp.g[r - 1] = realRow(r, r % 4 ? 'RECORDED' : 'CANCELLED : CRITERIA CHANGED');
for (let r = 99; r <= 2084; r++) { qp.g[r - 1] = []; qp.g[r - 1][15] = false; }
qp.g[2084] = realRow(2085, 'RECORDED');
const resP = appendRowsHeaderMappedV20_1_(QN, 4, [{ 'TRAINEE': 'Syn Trainee', 'SKILL ID': 'SK-NEW', 'SKILL': 'Skill new', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'QR-NEW' }],
  ['TRAINEE', 'RECORD STATUS', 'REQUEST ID']);
ok(resP.firstRow === 2086, 'production shape: the append behaviour is kept (directly under the last real row, 2086)');
const pad = reconciliationPlanV20_8_().padding;
ok(pad.interior.length === 1 && pad.interior[0].from === 99 && pad.interior[0].to === 2084 && pad.interior[0].rows === 1986,
   'the reconciliation plan reports the interior padding run 99-2084 (1986 rows) between real rows');
ok(pad.lastReal === 2086 && pad.tail === 0, 'and measures the tail below the last real row separately (none here)');
const prevP = reconciliationPreviewV20_8();
ok(/99-2084/.test(prevP) && /1986/.test(prevP), 'the preview names the interior run');
ok(!/no longer appends below them/.test(prevP) && /land below/i.test(prevP),
   'and no longer claims "v20.8 no longer appends below them": it says new requests still land below a run while a real row sits under it');
// Behavioural (were matches on the functions' source text).
// Migration on a queue with 2 real rows and 2,100 physical rows arms 2 boxes.
F.reset();
const qm = tab(QN, QH, [[daysAgo(9), 'Syn Trainee', 'SK-1', 'D', 'Skill', '', '', '', '', '', '', 'RECORDED', daysAgo(9), '', 'QR-1', ''],
  [daysAgo(8), 'Syn Trainee', 'SK-2', 'D', 'Skill 2', '', '', '', '', '', '', 'OPEN', daysAgo(8), '', 'QR-2', '']]);
qm.maxRows = 2100;
const realHarden = [hardenHandoverFormV20_1, hardenLevelFormsV20_1, previewIdentityMigrationV20_1];
hardenHandoverFormV20_1 = () => 'HANDOVER\nnot run in this test'; hardenLevelFormsV20_1 = () => 'not run in this test';
previewIdentityMigrationV20_1 = () => ({ proposed: [], flagged: [] });
const mig = applyMigrationV20_1('APPLY V20_1');
[hardenHandoverFormV20_1, hardenLevelFormsV20_1, previewIdentityMigrationV20_1] = realHarden;
ok(/armed RECORD checkboxes on 2 queue row\(s\)/.test(mig) && qm.g[4][15] === false && qm.g[5][15] === false && qm.getLastRow() === 6,
   'migration arms RECORD checkboxes on the 2 real rows only; the queue\'s last row stays 6 (not 2,100)');
// The matrix-driven refresh on a padded queue appends under the last real row and arms it.
F.reset();
tab(TAB.CATALOG, F.PROD_HEADERS['15 SKILL CATALOG'], [['SK-2', 'Airway', 'Synthetic skill 2', 'Y', 'Y', 'Y', 'Y', '', 1, 0, 1, 1, '', '', '', '', 'APPROVED']]);
const mx2 = SKILL_MATRIX_HEADERS_V19.map(() => '');
mx2[0] = 'Syn Trainee'; mx2[1] = 'Synthetic skill 2'; mx2[3] = daysAgo(2); mx2[6] = 'READY FOR VALIDATION'; mx2[8] = 'Airway'; mx2[9] = 'SK-2';
tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, [mx2]);
const qr = tab(QN, QH, [[daysAgo(9), 'Syn Trainee', 'SK-1', 'D', 'Skill', '', 'Approve sign-off', 'x', daysAgo(8), '', 'r', 'RECORDED', daysAgo(9), '', 'QR-1', false]]);
for (let r = 6; r <= 2084; r++) { qr.g[r - 1] = []; qr.g[r - 1][15] = false; }
refreshSkillValidationQueueV19_();
ok(qr.g[5][1] === 'Syn Trainee' && qr.g[5][2] === 'SK-2' && qr.g[5][11] === 'OPEN' && qr.g[5][15] === false && qr.getLastRow() === 2084,
   'the matrix-driven queue refresh writes the new request at row 6 (under the last real row), arms its box, and adds nothing below the padding');

// ---------------------------------------------------------------- //
section('A-R12  the "Ready since" display label is not a header mismatch');
// ---------------------------------------------------------------- //
S.SYSLOG = [];
const ens = safeEnsureSystemSheetV20_1_(QN, 2000, 16, 'READY DATE', SKILL_QUEUE_HEADERS_V19);
ok(ens.ok === true && !S.SYSLOG.some(l => /HEADER MISMATCH/.test(l.kind)), 'no BLOCKER, the sheet is recognised');
S.SHEETS[QN].g[3][0] = 'Something else';
ok(safeEnsureSystemSheetV20_1_(QN, 2000, 16, 'READY DATE', SKILL_QUEUE_HEADERS_V19).ok === false &&
   S.SYSLOG.some(l => /HEADER MISMATCH/.test(l.kind)), 'a genuinely different header is still refused');

// ---------------------------------------------------------------- //
section('B-16  a handover card leaves a ledger row; reconcile and replay respect it');
// ---------------------------------------------------------------- //
function handoverWorld() {
  F.reset();
  prodTab(TAB.LEDGER, []);
  tab(TAB.ACCESS, ['ACCESS ID', 'TIMESTAMP', 'KIND', 'REQUESTED BY', 'VERIFIED EMAIL', 'AUTHORIZED', 'SUBJECT', 'DELIVERED TO', 'REASON', 'DETAIL'], []);
  tab(TAB.EVAL, ['Timestamp'], []);
}
function handoverResponse(id, when) {
  const items = [['Your name', 'Syn Fto'], ['Trainee you are covering', 'Syn Trainee'], ['Reason', 'coverage']].map(([t, v]) =>
    ({ getItem: () => ({ getTitle: () => t }), getResponse: () => v }));
  return { getId: () => id, getItemResponses: () => items, getRespondentEmail: () => 'fto@example.org', getTimestamp: () => when || new Date() };
}
resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['FTO'], person: { name: 'Syn Fto', email: 'fto@example.org' } });
actorMayViewTraineeV20_1_ = () => true;
resolveTraineeV20_1_ = () => ({ ok: true, record: { name: 'Syn Trainee' }, personId: '', ambiguous: [], reason: '' });
handoverHtmlV19_ = () => '<p>synthetic card</p>';
badgeBlobV19_ = () => null;
handoverWorld();
const HF = { getId: () => 'HANDOVER-FORM', getTitle: () => FORM_TITLES.HANDOVER, responses: [] };
HF.getResponses = () => HF.responses; HF.getResponse = id => HF.responses.filter(r => r.getId() === id)[0] || null;
S.FORMS['HANDOVER-FORM'] = HF; S.PROPS.FORM_IDS = JSON.stringify(['HANDOVER-FORM']);
const resp1 = handoverResponse('RESP-1');
HF.responses.push(resp1);
onHandoverSubmitV19({ response: resp1, source: HF });
const ledg = S.SHEETS[TAB.LEDGER].g.slice(4).filter(r => r && r[0]);
const LC = h => F.PROD_HEADERS[TAB.LEDGER].indexOf(h);
ok(ledg.length === 1 && ledg[0][LC('LEDGER KEY')] === 'FORM-HANDOVER-FORM-RESP-1' && ledg[0][LC('STATE')] === 'PROCESSED' &&
   ledg[0][LC('RESPONSE ID')] === 'RESP-1', 'the handler writes its own ledger row with the RESPONSE ID, PROCESSED');
const cardsSent = () => S.SENT.filter(m => /Handover Card :/.test(m.subject || '')).length;
ok(cardsSent() === 1, 'one card was sent');
let rec = reconcileIngestionV20_1();
ok(!/NOT IN LEDGER/.test(rec), 'reconcile no longer reports a delivered card as missing');
replayResponseV20_1('HANDOVER-FORM', 'RESP-1');
ok(cardsSent() === 1 && S.SYSLOG.some(l => /DUPLICATE HANDOVER SKIPPED/.test(l.kind)), 'and a replay is skipped, not re-sent');

handoverWorld();
S.FORMS['HANDOVER-FORM'] = HF; S.PROPS.FORM_IDS = JSON.stringify(['HANDOVER-FORM']);
const when = new Date(Date.now() - 3 * 86400000);
HF.responses = [handoverResponse('OLD-1', when), handoverResponse('OLD-2', new Date(Date.now() - 5 * 86400000))];
S.SHEETS[TAB.ACCESS].g.push(['AC-1', new Date(when.getTime() + 20000), 'HANDOVER CARD', 'x', 'x', 'YES', 'x', 'x', 'x', 'card delivered']);
rec = reconcileIngestionV20_1();
ok(/1 NOT IN LEDGER/.test(rec) && !/OLD-1/.test(rec) && /OLD-2/.test(rec),
   'a pre-v20.8 card with an access-log record is accounted for; one with no record is still listed');
ok(/CAUTION: a replay e-mails the card/.test(rec), 'and the listing warns that a replay re-sends the card');

// One access-log row cannot vouch for two responses: two pre-v20.8 cards
// submitted two minutes apart, one HANDOVER CARD row on 93 ACCESS LOG.
handoverWorld();
S.FORMS['HANDOVER-FORM'] = HF; S.PROPS.FORM_IDS = JSON.stringify(['HANDOVER-FORM']);
const w1 = new Date(Date.now() - 2 * 86400000), w2 = new Date(w1.getTime() + 120000);
HF.responses = [handoverResponse('PAIR-1', w1), handoverResponse('PAIR-2', w2)];
S.SHEETS[TAB.ACCESS].g.push(['AC-9', new Date(w2.getTime() + 10000), 'HANDOVER CARD', 'x', 'x', 'YES', 'x', 'x', 'x', 'card delivered']);
rec = reconcileIngestionV20_1();
ok(/1 NOT IN LEDGER/.test(rec) && /PAIR-1/.test(rec) && !/PAIR-2/.test(rec),
   'two responses, one access-log row: the row pairs with the NEAREST response only, and the other is still listed');
S.SHEETS[TAB.ACCESS].g.push(['AC-10', new Date(w1.getTime() + 30000), 'HANDOVER CARD', 'x', 'x', 'YES', 'x', 'x', 'x', 'card delivered']);
ok(/No missing downstream/.test(reconcileIngestionV20_1()), 'with a second access-log row both are accounted for');

// ---------------------------------------------------------------- //
section('B-13 / A-D04  12 DECISION QUEUE header: detect, preview, governed repair');
// ---------------------------------------------------------------- //
F.reset();
resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['PROGRAM_DIRECTOR'], person: null });   // the Division Chief, signed in
const DQ = TAB.QUEUE;
const dqRow = [daysAgo(5), 'Syn Trainee', 'Advancement review', 'Division Chief of Training', daysAgo(2), 'Approved',
  'Division Chief of Training', daysAgo(4), 'CLOSED'];
tab(DQ, ['FILED', 'TRAINEE', 'ITEM', '', 'DECISION DUE', 'DECISION', 'DECIDED BY', 'DATED', 'STATUS'], [dqRow]);
repairDecisionQueueHeaderV20_4();
ok(S.SHEETS[DQ].g[3].join('|') === 'FILED|TRAINEE|ITEM|OWNER|DECISION DUE|DECISION|DECIDED BY|DATED|STATUS',
   'a blank cell after ITEM is NAMED, not inserted, so nothing shifts');

tab(DQ, F.PROD_HEADERS[DQ], [dqRow]);                       // the live header (blank E, labels one to the right)
ok(decisionQueueLayoutV20_8_(F.PROD_HEADERS[DQ]).shape === 'shifted-after-owner', 'the live header shape is recognised');
ok(decisionQueueHeaderGapV20_6_().gap === true, 'and the health check now flags it (it used to say nothing)');
before = snapshot();
let out = repairDecisionQueueHeaderV20_4();
ok(/MISALIGNED/.test(out) && snapshot() === before, 'the role-gated repair runners do not touch it; they point to the governed path');
out = previewDecisionQueueHeaderV20_8();
ok(/E Due \| F DECISION \| G DECIDED BY \| H Decided on \| I STATUS \| J \(blank\)/.test(out) && snapshot() === before,
   'the preview shows the header-only fix (keeping the display labels) and writes nothing');
ok(/NOTHING WAS CHANGED/.test(applyDecisionQueueHeaderRepairV20_8('yes please')) && snapshot() === before, 'no token, no change');
S.SHEETS[DQ].g[4][9] = 'stray';
ok(/REFUSED/.test(applyDecisionQueueHeaderRepairV20_8(DQ_HEADER_TOKEN_V20_8)), 'data that does not fit the layout is refused');
S.SHEETS[DQ].g[4].length = 9;
const dataBefore = JSON.stringify(S.SHEETS[DQ].g.slice(4));
out = applyDecisionQueueHeaderRepairV20_8(DQ_HEADER_TOKEN_V20_8);
const h = S.SHEETS[DQ].g[3];
ok(h[4] === 'Due' && h[5] === 'DECISION' && h[8] === 'STATUS' && !h[9], 'with the token: E is Due, F DECISION, I STATUS, J empty');
ok(JSON.stringify(S.SHEETS[DQ].g.slice(4)) === dataBefore, 'and not one data cell moved');
ok(decisionQueueLayoutV20_8_(h).shape === 'aligned' && readTableV20_1_(DQ, 4).col['STATUS'] === 8 &&
   readTableV20_1_(DQ, 4).col['DECISION'] === 5, 'header-mapped readers now land on the right columns');

// ---------------------------------------------------------------- //
section('A-R09  the skill queue refresh joins on the same key as the matrix');
// ---------------------------------------------------------------- //
F.reset();
tab(TAB.CATALOG, F.PROD_HEADERS['15 SKILL CATALOG'], [['SK-1', 'Airway', 'Synthetic skill', 'Y', 'Y', 'Y', 'Y', '', 1, 0, 1, 1, '', '', '', '', 'APPROVED']]);
const mx = SKILL_MATRIX_HEADERS_V19.map(() => '');
mx[0] = 'Syn Trainee'; mx[1] = 'Synthetic skill'; mx[3] = daysAgo(2); mx[6] = 'READY FOR VALIDATION'; mx[8] = 'Airway'; mx[9] = 'SK-1';
tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, [mx]);
tab(TAB.SKILL_VALIDATION, F.PROD_HEADERS[TAB.SKILL_VALIDATION], [[daysAgo(2), 'Syn  Trainee', 'SK-1', 'Airway', 'Synthetic skill', '1 / 0 / 1 / 1',
  '', '', '', '', '', 'OPEN', daysAgo(2), '', 'QR-1', false]]);
refreshSkillValidationQueueV19_();
const qrows = S.SHEETS[TAB.SKILL_VALIDATION].g.slice(4).filter(r => r && r[1]);
ok(qrows.length === 1 && qrows[0][11] === 'OPEN',
   'an OPEN request written under an irregularly spaced name is recognised: no duplicate request, nothing cancelled');

// ---------------------------------------------------------------- //
section('A-R09  the skill matrix joins people, not spellings');
// ---------------------------------------------------------------- //
F.reset();
prodTab(TAB.MASTER, [{ 'Trainee': 'Syn  Trainee', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'P-9', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Syn Trainee', 'NORMALIZED NAME': 'syn trainee' }]);
tab(TAB.CATALOG, F.PROD_HEADERS['15 SKILL CATALOG'], [['SK-1', 'Airway', 'Synthetic skill', 'Y', 'Y', 'Y', 'Y', '', 1, 0, 1, 1, '', '', '', '', 'APPROVED']]);
tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
const ev = (name, pid, when) => ({ 'EVENT ID': 'E' + Math.random(), 'TIMESTAMP': when, 'SHIFT DATE': when, 'TRAINEE': name, 'FTO': 'Syn Fto',
  'SKILL ID': 'SK-1', 'STAGE': 'P', 'OUTCOME': 'Successful', 'Accepted?': 'ACCEPTED', 'PERSON ID': pid });
prodTab(TAB.SKILL_EVIDENCE, [ev('syn trainee', '', daysAgo(3)), ev('Former Name', 'P-9', daysAgo(2))]);
prodTab(TAB.SKILL_SIGNOFF, []);
rewriteEngineSkillMetricV19_ = () => {}; refreshSkillValidationQueueV19_ = () => {}; applySkillsLayoutV19_ = () => {};
rebuildSkillMatrixV19_();
const mrow = S.SHEETS[TAB.SKILLS].g[4] || [];
// v20.8 (A-R09 readers): column A carries the master cell EXACTLY as written,
// because 06 PHASE - STATUS ENGINE column N counts matrix rows with
// COUNTIFS(matrix!A:A, engine!A) and engine A is the raw master name. The
// evidence join itself is keyed on the normalised name / PERSON ID.
ok(mrow[0] === 'Syn  Trainee' && mrow[9] === 'SK-1',
   'the master trainee with a double space gets a matrix row, named exactly as the master cell (so the engine COUNTIFS matches)');
ok(Number(mrow[10]) === 2, 'both events count: one by normalised name, one by PERSON ID under an older name');
ok(traineeSkillsV19_('Syn  Trainee').all.length === 1 && traineeSkillsV19_('syn trainee').all.length === 1 &&
   traineeSkillsV19_('Syn Trainee').all[0].successful === 2,
   'the trainee-view reader finds that row whichever way the name is spaced or cased');
ok(['Syn Trainee', 'Syn  Trainee', 'syn trainee'].every(n => /^2 /.test(compactEvidenceV19_(n, 'SK-1'))),
   'and so does the queue evidence summary');

F.done();
