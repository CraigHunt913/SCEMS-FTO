// SCEMS v20.8 Phase 3b, verifiers v4 and v6: tracker items T-N1 to T-N5.
//
//   T-N1  a "Clinical disagreement : Medical Director review" item closes only
//         on a filing by the Medical Director on record (rule K2, the release
//         key's own test, mdOnRecordMismatchV20_8_), not on any filing whose
//         chosen ROLE is Medical Director
//
// Synthetic people and addresses only (@example.invalid); the configured
// leader addresses are compared, never printed. Mail is captured, not sent.
//   node test/tracker-post3b.test.js
process.env.TZ = 'America/New_York';
const F = require('./tracker-fakes.js');
const { S, tab, prodTab, prodRow, ok, section } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

const DAY = 86400000;
const DEC_H = ['Timestamp', 'Filed by', 'Your role', 'Trainee', 'Item type', 'Decision', 'Rationale', 'Effective date'];
const MD_NAME = 'Syn Medical Director', MD_MAIL = 'syn.md@example.invalid';
const subj = m => String(m.subject).replace('[TEST MODE] ', '');
const dataRows = name => S.SHEETS[name].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
/** The 12 DECISION QUEUE row of the clinical item (row 5), by position (DQ_COL_V20_8). */
const clinical = () => S.SHEETS[TAB.QUEUE].g[4];
const isOpen = () => !decisionQueueRowClosedV20_8_(clinical());
/** A hub book with one open clinical-disagreement item and a 90 PERSON REGISTRY. `registry` is the list of rows,
 *  or null for no registry tab at all. */
function clinicalBook(registry) {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.REFLECT, []); prodTab(TAB.URGENT, []); prodTab(TAB.DECISIONS, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], [
    [new Date(Date.now() - DAY), 'Syn Trainee Alpha', 'Clinical disagreement : Medical Director review', 'Medical Director', '', '', '', '', '', '']]);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  if (registry) prodTab(TAB.REGISTRY, registry);
}
const MD_ROW = (active) => ({ 'PERSON ID': 'SYN-MD', 'TYPE': 'LEADER', 'DISPLAY NAME': MD_NAME, 'NORMALIZED NAME': 'syn medical director',
  EMAIL: MD_MAIL, ROLE: 'Medical Director', ACTIVE: active === undefined ? 'Y' : active });
const DIV_ROW = { 'PERSON ID': 'SYN-DIV', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Division Chief', 'NORMALIZED NAME': 'syn division chief',
  EMAIL: 'syn.division@example.invalid', ROLE: 'Division Chief of Training', ACTIVE: 'Y' };
function submit(sheetName, H, v) {
  const resp = tab(sheetName, H, [], 1);
  resp.g.push(v);
  const row = resp.g.length;
  let threw = '';
  try { onHubFormSubmit({ range: resp.getRange(row, 1, 1, v.length), values: resp.getRange(row, 1, 1, v.length).getDisplayValues()[0] }); }
  catch (e) { threw = e.message; }
  return { threw, row };
}
const fileClinical = (by, role) => submit('Form Responses 29', DEC_H,
  [new Date(), by, role || 'Medical Director', 'Syn Trainee Alpha', 'Clinical disagreement', 'Reviewed : No Action', 'SYNTHETIC rationale', '']);
const notClosedLog = () => S.SYSLOG.filter(l => l.kind === 'CLINICAL DISAGREEMENT : NOT CLOSED (NOT MEDICAL DIRECTOR)');
const recordedMail = () => S.SENT.filter(m => /^Decision Recorded : Syn Trainee Alpha : Clinical disagreement/.test(subj(m)));
const stillNeededMail = () => S.SENT.filter(m => /^Medical Director Decision Still Needed : Syn Trainee Alpha/.test(subj(m)));

// ================================================================= //
section('T-N1  a clinical-disagreement item closes only on a filing by the Medical Director on record (rule K2)');
// ================================================================= //
[['the Medical Director on record', MD_NAME], ['the same, with a leading "Dr."', 'Dr. ' + MD_NAME],
 ['the same, other case and spacing', '  syn   MEDICAL director ']].forEach(([what, by]) => {
  clinicalBook([MD_ROW(), DIV_ROW]);
  const r = fileClinical(by);
  ok(!r.threw && !isOpen() && clinical()[5] === 'Reviewed : No Action' && clinical()[6] === 'Medical Director' &&
     notClosedLog().length === 0 && recordedMail().length === 1,
     what + ': the item closes (DECISION and DECIDED BY written) and "Decision Recorded" is sent');
});
[['a filer who is not on the registry', 'Syn Impostor', 'FILED BY "Syn Impostor" is not the DISPLAY NAME of an active Medical Director row'],
 ['the Division Chief of Training (a registry leader) under the Medical Director role', 'Syn Division Chief',
  'FILED BY "Syn Division Chief" is not the DISPLAY NAME of an active Medical Director row'],
 ['a blank FILED BY', '', 'FILED BY "" is not the DISPLAY NAME of an active Medical Director row'],
 ['"Dr." alone', 'Dr.', 'is not the DISPLAY NAME of an active Medical Director row']].forEach(([what, by, why]) => {
  clinicalBook([MD_ROW(), DIV_ROW]);
  const r = fileClinical(by);
  const log = notClosedLog();
  ok(!r.threw && isOpen() && clinical()[5] === '' && clinical()[6] === '',
     what + ': the item stays OPEN (nothing written to DECISION / DECIDED BY)');
  ok(log.length === 1 && log[0].lvl === 'WARN' && log[0].detail.indexOf(MD_NOT_ON_RECORD_PHRASE_V20_8) >= 0 &&
     log[0].detail.indexOf(why) >= 0 && /item stays open for the Medical Director$/.test(log[0].detail),
     what + ': one 18 SYSTEM LOG row with the K2 reason');
  ok(recordedMail().length === 0 && stillNeededMail().length === 1 &&
     stillNeededMail()[0].body.indexOf(MD_NOT_ON_RECORD_PHRASE_V20_8) >= 0,
     what + ': no "Decision Recorded" mail; the Medical Director is told the decision is still needed, and why');
  ok(dataRows(TAB.DECISIONS).length === 1, what + ': the filing itself is kept on 16 DECISIONS RAW');
});
// The registry cannot name a Medical Director.
[['no Medical Director row on the registry', [DIV_ROW], 'there is no active Medical Director on'],
 ['the Medical Director row is inactive (ACTIVE N)', [MD_ROW('N'), DIV_ROW], 'there is no active Medical Director on'],
 ['no 90 PERSON REGISTRY tab', null, 'there is no 90 PERSON REGISTRY tab']].forEach(([what, reg, why]) => {
  clinicalBook(reg);
  fileClinical(MD_NAME);
  const log = notClosedLog();
  ok(isOpen() && log.length === 1 && log[0].detail.indexOf(MD_NOT_ON_RECORD_PHRASE_V20_8) >= 0 && log[0].detail.indexOf(why) >= 0 &&
     recordedMail().length === 0,
     what + ': a filing named as the Medical Director stays open, logged with the K2 reason');
});
// The role still decides first (unchanged), and the log says so.
clinicalBook([MD_ROW(), DIV_ROW]);
fileClinical(MD_NAME, 'Division Chief of Training');
ok(isOpen() && notClosedLog().length === 1 && /filed under the role "Division Chief of Training", not Medical Director/.test(notClosedLog()[0].detail),
   'the Medical Director on record filing under another role: stays open (as before), and the log says which role');

// The verified-email path (K2 path (a)): when the filing carries a verified email, the email decides.
function emailCase(by, email) {
  clinicalBook([MD_ROW(), DIV_ROW]);
  const v = [new Date(), by, 'Medical Director', 'Syn Trainee Alpha', 'Clinical disagreement', 'Reviewed : No Action', 'SYNTHETIC', ''];
  S.SHEETS[TAB.DECISIONS].g.push(prodRow('16 DECISIONS RAW', { 'TIMESTAMP': v[0], 'FILED BY': by, 'ROLE': v[2], 'TRAINEE': v[3],
    'ITEM TYPE': v[4], 'DECISION': v[5], 'RATIONALE': v[6] }));
  decisionAlerts_(v, email);
}
emailCase('Somebody Typed This', '  SYN.MD@example.invalid ');
ok(!isOpen() && notClosedLog().length === 0, 'email path: the verified email of the Medical Director row closes it, whatever FILED BY says');
emailCase(MD_NAME, 'someone.else@example.invalid');
ok(isOpen() && notClosedLog().length === 1 &&
   notClosedLog()[0].detail.indexOf('the verified email on the filing is not the EMAIL of an active Medical Director row') >= 0,
   'email path: another verified email stays open even with the right FILED BY (the email decides), with the K2 reason');
emailCase(MD_NAME, '');
ok(!isOpen(), 'no verified email: FILED BY decides (the Medical Director on record closes it)');

// One test, no copy: the release key and the clinical closure share mdOnRecordMismatchV20_8_.
{
  const code = F.code();
  const body = n => { const i = code.indexOf('\nfunction ' + n + '('); return code.slice(i, code.indexOf('\n}\n', i)); };
  ok(/mdOnRecordMismatchV20_8_\(/.test(body('signaturesOnFileV19_')) && /mdOnRecordMismatchV20_8_\(/.test(body('decisionAlerts_')),
     'signaturesOnFileV19_ (the release key) and decisionAlerts_ (the clinical closure) both call mdOnRecordMismatchV20_8_');
  ok(code.split('p.nameKey === f.byKey').length === 2 && code.split('p.email === f.email').length === 2,
     'and the matching expression exists once in Code.gs (no copy)');
}
// A non-clinical item still closes on its own filing (unchanged).
clinicalBook([MD_ROW(), DIV_ROW]);
S.SHEETS[TAB.QUEUE].g.push([new Date(Date.now() - DAY), 'Syn Trainee Alpha', 'NRT outcome : extend / reassign / release',
  'Division Chief of Training', '', '', '', '', '', '']);
submit('Form Responses 29', DEC_H, [new Date(), 'Syn Division Chief', 'Division Chief of Training', 'Syn Trainee Alpha', 'NRT outcome',
  'Extend', 'SYNTHETIC', '']);
ok(S.SHEETS[TAB.QUEUE].g[5][5] === 'Extend' && isOpen(), 'control: an NRT outcome item closes on the Division filing; the clinical item stays open');

F.done();
