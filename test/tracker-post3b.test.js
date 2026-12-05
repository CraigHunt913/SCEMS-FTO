// SCEMS v20.8 Phase 3b, verifiers v4 and v6: tracker items T-N1 to T-N9.
//
//   T-N1  a "Clinical disagreement : Medical Director review" item closes only
//         on a filing by the Medical Director on record (rule K2, the release
//         key's own test, mdOnRecordMismatchV20_8_), not on any filing whose
//         chosen ROLE is Medical Director
//   T-N2  a Decision Record form that collects verified emails (Google puts
//         'Email Address' at column B) is read by question title, written to
//         16 DECISIONS RAW by header, and its verified address reaches rule K2
//   T-N3  CLOSE TRAINEE leaves open the items routed to the Medical Director
//         (queueItemForMedicalDirectorV20_8_) and lists them
//   T-N4  the weekly roll-up (sent with MailApp directly) carries the
//         "[TEST MODE] " subject prefix in TEST mode
//   T-N6  the 23 TRAINEE SKILLS views count a held skill (SKILL_HOLD_STATES_V20_8,
//         or any READINESS the portal reads as a hold) as ON HOLD, with its
//         matrix STATUS, not as NOT STARTED; every view reconciles with 05
//   T-N7  only ACCEPTED evidence counts, as computeSkillMatrixV20_8_ reads it;
//         the other rows are listed on Recent activity with a RESULT column
//   T-N8  CALL REF is the call number (production 'Call number'), read by
//         header; the FTO's narrative never appears in its place
//   T-N9  a 19 row is in the views of the person whose matrix counts it: the
//         PERSON ID's registry trainee, else the TRAINEE cell
//         (evidenceRowOwnersV20_8_, shared with computeSkillMatrixV20_8_)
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

// ================================================================= //
section('T-N2  a Decision Record form that collects verified emails (Email Address at column B)');
// ================================================================= //
// The production response header with the column Google inserts at B when the
// form collects email addresses. 16 DECISIONS RAW: the production row 4, and
// the same with EMAIL ADDRESS inserted at B by hand.
const DEC_H_EMAIL = ['Timestamp', 'Email Address'].concat(DEC_H.slice(1));
const D16 = F.PROD_HEADERS[TAB.DECISIONS];
const D16_EMAIL_B = ['TIMESTAMP', 'EMAIL ADDRESS'].concat(D16.slice(1));
const FORM_URL = 'https://forms.example.invalid/d/SYN-DECISION/edit';
const openByUrl0 = FormApp.openByUrl;
/** Links a response tab to a synthetic Decision Record form whose email collection type is `collection`
 *  (null: the type cannot be read). */
function linkForm(sheet, collection) {
  sheet.getFormUrl = () => FORM_URL;
  FormApp.openByUrl = url => {
    if (url !== FORM_URL) throw new Error('no form');
    return { getId: () => 'SYN-DECISION', getTitle: () => 'SCEMS Training Decision Record',
      getEmailCollectionType: () => { if (collection === null) throw new Error('not supported'); return collection; } };
  };
}
/** One response on 'Form Responses 29' (created with header H on first use), delivered through onHubFormSubmit
 *  as the live submit: Phase 3b TR11 uses the Email Address only on an event whose triggerUid is this project's
 *  onHubFormSubmit trigger, as the platform's own delivery is. (Harness change only; no assertion changed.) */
const HUB_TRIGGER_UID = 'SYN-HUB-TRIGGER';
function submitTo(H, v, collection) {
  const resp = S.SHEETS['Form Responses 29'] || tab('Form Responses 29', H, [], 1);
  if (collection !== undefined) linkForm(resp, collection); else resp.getFormUrl = () => '';
  resp.g.push(v);
  const row = resp.g.length;
  let threw = '';
  const realTriggers = ScriptApp.getProjectTriggers;
  ScriptApp.getProjectTriggers = () => [{ getUniqueId: () => HUB_TRIGGER_UID, getHandlerFunction: () => 'onHubFormSubmit' }];
  try { onHubFormSubmit({ range: resp.getRange(row, 1, 1, v.length), values: resp.getRange(row, 1, 1, v.length).getDisplayValues()[0],
    triggerUid: HUB_TRIGGER_UID }); }
  catch (e) { threw = e.message; }
  finally { ScriptApp.getProjectTriggers = realTriggers; }
  return { threw, row };
}
const hdr16 = () => S.SHEETS[TAB.DECISIONS].g[3].map(h => String(h == null ? '' : h).trim()).filter(Boolean);
const at16 = (r, h) => (r || [])[S.SHEETS[TAB.DECISIONS].g[3].indexOf(h)];
const ledgerState = () => S.SHEETS[TAB.LEDGER].g.slice(4).filter(r => r && r.some(Boolean))
  .map(r => r[F.PROD_HEADERS[TAB.LEDGER].indexOf('STATE')]);
const emailAdded = () => S.SYSLOG.filter(l => l.kind === 'DECISIONS RAW : EMAIL ADDRESS COLUMN ADDED');
const notVerified = () => S.SYSLOG.filter(l => l.kind === 'DECISION EMAIL NOT VERIFIED : NOT USED');
// The fake digest is constant, so the ledger key of two responses differs only by their timestamp:
// each synthetic filing gets its own second.
let tick = 0;
const stamp = () => new Date(Date.now() - 3600000 + (tick++) * 1000);
const clinicalV = (email, by) => [stamp(), email, by, 'Medical Director', 'Syn Trainee Alpha', 'Clinical disagreement',
  'Reviewed : No Action', 'SYNTHETIC rationale', ''];

// The classifier, by name.
ok(classifySheetEventV20_1_(tab('Form Responses 29', DEC_H_EMAIL, [], 1)) === 'decision',
   'classifier: the production decision header with Email Address at B is a decision tab');
ok(classifySheetEventV20_1_(tab('Form Responses 29', DEC_H.concat(['Email Address']), [], 1)) === 'decision' &&
   classifySheetEventV20_1_(tab('Form Responses 29', DEC_H, [], 1)) === 'decision' &&
   classifySheetEventV20_1_(tab('Form Responses 29', ['Timestamp', 'Email Address', ' filed  BY ', 'Your role'], [], 1)) === 'decision',
   'classifier: with the column anywhere, without it, and with other case and spacing');
ok(classifySheetEventV20_1_(tab('Form Responses 31', ['Timestamp', 'Email Address', 'Your name', 'Trainee you are covering', 'Reason'], [], 1)) === '' &&
   classifySheetEventV20_1_(tab('Form Responses 32', ['Timestamp', 'Email Address', 'Your role', 'Trainee'], [], 1)) === '',
   'classifier: an Email Address tab without a Filed by question is not a decision tab');

// End to end, 16 DECISIONS RAW as in production: intake, the 16 row, rule K2 by the verified email.
[['16 as in production (EMAIL ADDRESS added after PHASE AT DECISION)', D16, D16.concat(['EMAIL ADDRESS'])],
 ['16 with EMAIL ADDRESS inserted at B by hand', D16_EMAIL_B, D16_EMAIL_B]].forEach(([layout, h16, after]) => {
  clinicalBook([MD_ROW(), DIV_ROW]);
  tab(TAB.DECISIONS, h16, []);
  const r = submitTo(DEC_H_EMAIL, clinicalV('  SYN.MD@example.invalid ', 'Somebody Typed This'), 'VERIFIED');
  const rows = dataRows(TAB.DECISIONS);
  ok(!r.threw && JSON.stringify(ledgerState()) === '["PROCESSED"]' && rows.length === 1,
     layout + ': the response is classified, mirrored and PROCESSED (one 16 row)');
  ok(JSON.stringify(hdr16()) === JSON.stringify(after), layout + ': 16 header is ' + JSON.stringify(after));
  ok(rows.length === 1 && at16(rows[0], 'FILED BY') === 'Somebody Typed This' && at16(rows[0], 'ROLE') === 'Medical Director' &&
     at16(rows[0], 'TRAINEE') === 'Syn Trainee Alpha' && at16(rows[0], 'ITEM TYPE') === 'Clinical disagreement' &&
     at16(rows[0], 'DECISION') === 'Reviewed : No Action' && at16(rows[0], 'RATIONALE') === 'SYNTHETIC rationale' &&
     at16(rows[0], 'EMAIL ADDRESS') === MD_MAIL && at16(rows[0], 'PHASE AT DECISION') === 'Phase 2' &&
     /^\d{1,2}\/\d{1,2}\/\d{4} \d{1,2}:\d{2}:\d{2}$/.test(at16(rows[0], 'TIMESTAMP')),
     layout + ': every field is in its own 16 column (the address in EMAIL ADDRESS, never in FILED BY), and the phase is stamped');
  ok(emailAdded().length === (h16 === D16 ? 1 : 0), layout + ': the EMAIL ADDRESS column is added only when 16 has none (one log row)');
  ok(!isOpen() && notClosedLog().length === 0 && recordedMail().length === 1,
     layout + ': K2 by the verified email: the Medical Director\'s address closes the item although FILED BY names somebody else');
  // a second filing: the column is there now, no second header write
  S.SHEETS[TAB.QUEUE].g[4] = [new Date(Date.now() - DAY), 'Syn Trainee Alpha', 'Clinical disagreement : Medical Director review',
    'Medical Director', '', '', '', '', '', ''];
  submitTo(DEC_H_EMAIL, clinicalV('someone.else@example.invalid', MD_NAME), 'VERIFIED');
  const rows2 = dataRows(TAB.DECISIONS);
  ok(rows2.length === 2 && at16(rows2[1], 'EMAIL ADDRESS') === 'someone.else@example.invalid' && at16(rows2[1], 'FILED BY') === MD_NAME &&
     emailAdded().length === (h16 === D16 ? 1 : 0) && JSON.stringify(hdr16()) === JSON.stringify(after),
     layout + ': a second filing uses the same EMAIL ADDRESS column');
  ok(isOpen() && notClosedLog().length === 1 &&
     notClosedLog()[0].detail.indexOf('the verified email on the filing is not the EMAIL of an active Medical Director row') >= 0,
     layout + ': another verified address stays open with the K2 reason, even with the Medical Director\'s name in FILED BY');
});

// Without the column: unchanged (FILED BY decides), and 16 is not widened.
clinicalBook([MD_ROW(), DIV_ROW]);
submitTo(DEC_H, [new Date(), MD_NAME, 'Medical Director', 'Syn Trainee Alpha', 'Clinical disagreement', 'Reviewed : No Action', 'SYNTHETIC', ''], 'DO_NOT_COLLECT');
ok(!isOpen() && JSON.stringify(hdr16()) === JSON.stringify(D16) && emailAdded().length === 0 && notVerified().length === 0 &&
   at16(dataRows(TAB.DECISIONS)[0], 'FILED BY') === MD_NAME,
   'without the Email Address column: FILED BY decides as before and 16 keeps its 9 columns');

// An address the form did not verify is not an identity.
[['collection "Responder input"', 'RESPONDER_INPUT', '"RESPONDER_INPUT"'], ['the collection type cannot be read', null, 'unreadable'],
 ['the tab is not linked to a form', undefined, 'unreadable']].forEach(([what, coll, said]) => {
  clinicalBook([MD_ROW(), DIV_ROW]);
  submitTo(DEC_H_EMAIL, clinicalV(MD_MAIL, 'Somebody Typed This'), coll);
  const rows = dataRows(TAB.DECISIONS);
  ok(rows.length === 1 && at16(rows[0], 'FILED BY') === 'Somebody Typed This' && JSON.stringify(hdr16()) === JSON.stringify(D16) &&
     emailAdded().length === 0, what + ': the row is mirrored by header, and the address is not written to 16');
  ok(notVerified().length === 1 && notVerified()[0].lvl === 'WARN' && notVerified()[0].detail.indexOf(said) >= 0 &&
     notVerified()[0].detail.indexOf('@') < 0,
     what + ': one WARN says the address is not used, and why (the address itself is not logged)');
  ok(isOpen() && notClosedLog().length === 1 && notClosedLog()[0].detail.indexOf('FILED BY "Somebody Typed This"') >= 0,
     what + ': K2 reads FILED BY, so a typed Medical Director address does not close the item');
});

// A question 16 has no column for is still refused, before any header is added.
clinicalBook([MD_ROW(), DIV_ROW]);
const before16 = JSON.stringify(S.SHEETS[TAB.DECISIONS].g);
const rx = submitTo(DEC_H_EMAIL.concat(['New question A']), clinicalV(MD_MAIL, MD_NAME).concat(['an answer']), 'VERIFIED');
ok(/wider than the 9-column header/.test(rx.threw) && /"New question A"/.test(rx.threw) &&
   JSON.stringify(S.SHEETS[TAB.DECISIONS].g) === before16 && emailAdded().length === 0 && isOpen(),
   'an unknown question is refused (named), 16 is unchanged (no row, no EMAIL ADDRESS column) and the item stays open');
ok(S.SYSLOG.some(l => l.kind === 'RAW ROW WIDER THAN HEADER : REFUSED' && /no column for "New question A"/.test(l.detail)),
   'and 18 SYSTEM LOG says which question');

// The two release keys, end to end through the form (rule K2 on the Medical Director key).
/** Sheets reads a typed 'M/d/yyyy H:mm:ss' (a form timestamp, as e.values carries it) as a date on appendRow;
 *  the fake keeps the text, which the strict release-key date reader rightly refuses. */
function parsesDates(sh) {
  const append = sh.appendRow.bind(sh);
  sh.appendRow = row => append(row.map(v => {
    const m = typeof v === 'string' && /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})$/.exec(v);
    return m ? new Date(+m[3], m[1] - 1, +m[2], +m[4], +m[5], +m[6]) : v;
  }));
  return sh;
}
function medicBook(h16) {
  F.reset(); S.UI = false; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid';
  prodTab(TAB.LEDGER, []); prodTab(TAB.EVAL, []); prodTab(TAB.REFLECT, []); prodTab(TAB.URGENT, []);
  parsesDates(tab(TAB.DECISIONS, h16, []));
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], [
    [new Date(Date.now() - DAY), 'Syn Medic', 'Advancement review', 'Division Chief of Training', '', '', '', '', '', '']]);
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Medic', 'Level': 'Paramedic', 'Current Phase': 'Phase 4', 'Program status': 'Active' }]);
  prodTab(TAB.REGISTRY, [MD_ROW(), DIV_ROW]);
}
const keyV = (email, by, role) => [stamp(), email, by, role, 'Syn Medic', 'Advancement review', 'Approved', 'SYNTHETIC', ''];
[D16, D16_EMAIL_B].forEach(h16 => {
  const layout = h16 === D16 ? '16 as in production' : '16 with EMAIL ADDRESS at B';
  medicBook(h16);
  submitTo(DEC_H_EMAIL, keyV('syn.division@example.invalid', 'Syn Division Chief', 'Division Chief of Training'), 'VERIFIED');
  submitTo(DEC_H_EMAIL, keyV(MD_MAIL, 'Somebody Typed This', 'Medical Director'), 'VERIFIED');
  const sig = signaturesOnFileV19_('Syn Medic', Date.now() - 2 * DAY);
  ok(sig.ok && sig.keys[DUAL_ROLE_MEDICAL_V19] && sig.keys[DUAL_ROLE_MEDICAL_V19].email === MD_MAIL &&
     sig.keys[DUAL_ROLE_MEDICAL_V19].by === 'Somebody Typed This' && sig.keys[DUAL_ROLE_TRAINING_V19],
     layout + ': the Medical Director key counts from the verified address on 16 (FILED BY names somebody else)');
  ok(S.SHEETS[TAB.QUEUE].g[4][6] === 'Training + Medical Director' &&
     S.SENT.filter(m => /^Paramedic Release Authorised : Syn Medic$/.test(subj(m))).length === 1,
     layout + ': and the release completes (the Advancement review closes on both keys)');
  let rk;
  medicBook(h16);
  submitTo(DEC_H_EMAIL, keyV('syn.division@example.invalid', 'Syn Division Chief', 'Division Chief of Training'), 'VERIFIED');
  submitTo(DEC_H_EMAIL, keyV('someone.else@example.invalid', MD_NAME, 'Medical Director'), 'VERIFIED');
  rk = releaseKeysV20_8_('Syn Medic');
  ok(rk.division && !rk.medical && !rk.complete &&
     rk.filings[DUAL_ROLE_MEDICAL_V19].whyNot.indexOf('the verified email on the filing is not the EMAIL of an active Medical Director row') >= 0,
     layout + ': another verified address is not the Medical Director key, with the K2 reason');
});
medicBook(D16);
submitTo(DEC_H_EMAIL, keyV('syn.division@example.invalid', 'Syn Division Chief', 'Division Chief of Training'), 'RESPONDER_INPUT');
submitTo(DEC_H_EMAIL, keyV(MD_MAIL, 'Somebody Typed This', 'Medical Director'), 'RESPONDER_INPUT');
let rkT = releaseKeysV20_8_('Syn Medic');
ok(rkT.division && !rkT.medical && rkT.filings[DUAL_ROLE_MEDICAL_V19].email === '' &&
   rkT.filings[DUAL_ROLE_MEDICAL_V19].whyNot.indexOf('FILED BY "Somebody Typed This" is not the DISPLAY NAME') >= 0,
   'a typed (unverified) Medical Director address is not a key: K2 reads FILED BY');

// The other readers of the response tab and of 16, with the column.
[D16, D16_EMAIL_B].forEach(h16 => {
  const layout = h16 === D16 ? '16 as in production' : '16 with EMAIL ADDRESS at B';
  medicBook(h16);
  submitTo(DEC_H_EMAIL, keyV('syn.division@example.invalid', 'Syn Division Chief', 'Division Chief of Training'), 'VERIFIED');
  submitTo(DEC_H_EMAIL, keyV(MD_MAIL, MD_NAME, 'Medical Director'), 'VERIFIED');
  S.ACTIVE = S.EFFECTIVE = 'owner@example.invalid';                     // the owner in the script editor
  let rec = reconcileIngestionV20_1();
  ok(/No missing downstream responses detected/.test(rec) && !/Form Responses 29/.test(rec),
     layout + ': reconcile matches both responses to their 16 rows (TIMESTAMP, FILED BY, ROLE by name)');
  const resp = S.SHEETS['Form Responses 29'];
  resp.g.push([new Date(Date.now() - 2 * 3600000), 'syn.division@example.invalid', 'Syn Division Chief', 'Division Chief of Training',
    'Syn Medic', 'Other', 'Noted', 'SYNTHETIC', '']);                    // arrived, never processed
  rec = reconcileIngestionV20_1();
  ok(/Form Responses 29 \(decision\) : 1 response\(s\) NOT ON 16 DECISIONS RAW \(rows 4\)/.test(rec) && /^1 response\(s\) need replay\./m.test(rec),
     layout + ': the one response not on 16 is listed, and only that one');
  const out = backfillHubTabV20_1('Form Responses 29');
  ok(/Processed : 1/.test(out) && /Already mirrored \(skipped\) : 2/.test(out) && dataRows(TAB.DECISIONS).length === 3 &&
     out.indexOf('@') < 0,
     layout + ': backfill processes exactly that row (and names the filer, not the address)');
  // Phase 3b TR11 (changed assertion, declared): a backfill is not the live submit, so the row is written by
  // header but its EMAIL ADDRESS stays blank (16 EMAIL ADDRESS is written only from a live submit). It expected
  // the response's address there.
  ok(at16(dataRows(TAB.DECISIONS)[2], 'FILED BY') === 'Syn Division Chief' &&
     at16(dataRows(TAB.DECISIONS)[2], 'EMAIL ADDRESS') === '',
     layout + ': the backfilled row is written by header too (no address: a backfill is not the live submit, TR11)');
  ok(/No missing downstream responses detected/.test(reconcileIngestionV20_1()), layout + ': after which reconcile is clean');
  // duplicates and closed-item checks of the reconciliation preview
  const d = (dataRows(TAB.DECISIONS)[0] || h16.map(() => "")).slice();
  S.SHEETS[TAB.DECISIONS].g.push(d);
  const plan = reconciliationPlanV20_8_();
  ok(plan.dupDecisions.groups.length === 1 && plan.dupDecisions.extra === 1, layout + ': the reconciliation preview finds the duplicate 16 row');
  // ZZ TEST purge preview finds 16 rows by its TRAINEE header
  S.SHEETS[TAB.DECISIONS].g.push(h16.map(h => h === 'TRAINEE' ? TEST_PREFIX + ' Syn' : h === 'FILED BY' ? 'Syn Chief' : ''));
  const resolve0 = resolveAuthorizedActorV20_1_;
  resolveAuthorizedActorV20_1_ = () => ({ ok: true, roles: ['PROGRAM_DIRECTOR'], person: null });   // the Division Chief, signed in
  const pv = purgeTestRows();
  resolveAuthorizedActorV20_1_ = resolve0;
  ok(new RegExp('16 DECISIONS RAW row ' + S.SHEETS[TAB.DECISIONS].g.length + '\\b').test(pv) && !/NOT SCANNED/.test(pv),
     layout + ': purgeTestRows finds the ZZ TEST row on 16 by its TRAINEE header');
});
// A 16 without one of the match columns: nothing is replayed blind.
medicBook(D16.filter(h => h !== 'ROLE'));
tab('Form Responses 29', DEC_H_EMAIL, [keyV('syn.division@example.invalid', 'Syn Division Chief', 'Division Chief of Training')], 1);
S.ACTIVE = S.EFFECTIVE = 'owner@example.invalid';
const refused = backfillHubTabV20_1('Form Responses 29');
ok(/^HUB BACKFILL REFUSED : 16 DECISIONS RAW has no TIMESTAMP, FILED BY or ROLE column on row 4/.test(refused) &&
   dataRows(TAB.DECISIONS).length === 0, '16 without ROLE: the backfill is refused, nothing processed');
const recNC = reconcileIngestionV20_1();
ok(/Form Responses 29 \(decision\) : NOT COMPARED with 16 DECISIONS RAW/.test(recNC) &&
   /1 response tab\(s\) could NOT be compared/.test(recNC), 'and reconcile says the tab could not be compared');

// The daily check "approved advancement not reflected on the master" reads 16 by header.
[D16, D16_EMAIL_B].forEach(h16 => {
  const layout = h16 === D16 ? '16 as in production' : '16 with EMAIL ADDRESS at B';
  F.reset(); S.UI = false;
  tab(TAB.CONTROL, null, [], 1); S.SHEETS[TAB.CONTROL].g[4] = ['', 14];
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Medic', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  prodTab(TAB.EVAL, []); prodTab(TAB.URGENT, []); tab('13 AUDIT - EXCEPTION LOG', ['x'], []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], []);
  const row = { 'TIMESTAMP': new Date(Date.now() - 3 * DAY), 'EMAIL ADDRESS': 'syn.division@example.invalid', 'FILED BY': 'Syn Division Chief',
    'ROLE': 'Division Chief of Training', 'TRAINEE': 'Syn Medic', 'ITEM TYPE': 'Advancement review', 'DECISION': 'Approved',
    'PHASE AT DECISION': 'Phase 2' };
  tab(TAB.DECISIONS, h16, [h16.map(h => row[h] === undefined ? '' : row[h])]);
  engineRows_ = () => []; refreshAnalyticsV20_1_ = () => {}; homeCountersV20_1_ = () => {};
  dailyChecks();
  ok(S.SENT.filter(m => /Advancement Approved but Phase Not Updated : 1$/.test(subj(m))).length === 1,
     layout + ': dailyChecks finds the approved advancement still at Phase 2 on the master');
});
FormApp.openByUrl = openByUrl0;

// ================================================================= //
section('T-N3  CLOSE TRAINEE leaves the trainee\'s clinical-disagreement items open, and lists them (narrowed by TR6)');
// ================================================================= //
const realGetUi = SpreadsheetApp.getUi;
/** A spreadsheet UI that answers the CLOSE TRAINEE prompt with `name` and records the alerts. */
function closeUi(name) {
  const log = { alerts: [] };
  SpreadsheetApp.getUi = () => ({
    ButtonSet: { YES_NO: 1, OK_CANCEL: 2, OK: 3 }, Button: { YES: 'YES', OK: 'OK', CANCEL: 'CANCEL' },
    alert: function () { log.alerts.push(Array.prototype.slice.call(arguments).join(' | ')); return 'OK'; },
    prompt: () => ({ getSelectedButton: () => 'OK', getResponseText: () => name })
  });
  return log;
}
const Q = (item, owner, decision, decidedBy, who) => [new Date(Date.now() - 2 * DAY), who || 'Syn Trainee Alpha', item, owner,
  '', decision || '', decidedBy || '', '', '', ''];
function closeWorld(queueRows) {
  F.reset(); S.UI = true;
  S.ACTIVE = S.EFFECTIVE = String(CONFIG.TCO_EMAIL);                      // the Division Chief of Training (by reference)
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' },
                       { 'Trainee': 'Syn Trainee Bravo', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  prodTab(TAB.ARCHIVE, []); prodTab(TAB.SKILL_VALIDATION, []);
  tab(TAB.QUEUE, F.PROD_HEADERS['12 DECISION QUEUE'], queueRows);
}
const qRow = n => S.SHEETS[TAB.QUEUE].g[n - 1];
const leftOpenLog = () => S.SYSLOG.filter(l => l.kind === 'TRAINEE CLOSED : CLINICAL DISAGREEMENT LEFT OPEN');
const closedLog = () => S.SYSLOG.filter(l => l.kind === 'TRAINEE CLOSED');
closeWorld([
  Q('Clinical disagreement : Medical Director review', 'Medical Director'),                    // row 5: clinical: left open
  Q('Advancement review', 'Division Chief of Training', '', 'AWAITING MEDICAL DIRECTOR'),      // row 6: closes (TR6)
  Q('Audit flag review', 'Medical Director'),                                                   // row 7: closes (TR6)
  Q('NRT outcome : extend / reassign / release', 'Division Chief of Training'),                // row 8: closes
  Q('Urgent concern follow-up', 'Division Chief of Training'),                                 // row 9: closes
  Q('Advancement review', 'Division Chief of Training', 'Approved', 'Division Chief of Training'), // row 10: already closed
  Q('NRT outcome : extend / reassign / release', 'Division Chief of Training', '', '', 'Syn Trainee Bravo')  // row 11: another trainee
]);
const before10 = JSON.stringify(qRow(10)), before11 = JSON.stringify(qRow(11));
let ui = closeUi('Syn Trainee Alpha');
let out = closeTraineeV20_1();
SpreadsheetApp.getUi = realGetUi;
[[5, '']].forEach(([n, by]) => {
  ok(qRow(n)[5] === '' && qRow(n)[6] === by && qRow(n)[7] === '',
     'row ' + n + ' (' + qRow(n)[2] + '): a clinical-disagreement item, left OPEN (DECISION, DECIDED BY and DATED untouched)');
});
[6, 7, 8, 9].forEach(n => ok(qRow(n)[5] === 'Closed : trainee released' && qRow(n)[6] === 'System' && qRow(n)[7] instanceof Date,
  'row ' + n + ' (' + qRow(n)[2] + '): closes as before (Closed : trainee released, System, dated)'));
ok(JSON.stringify(qRow(10)) === before10 && JSON.stringify(qRow(11)) === before11,
   'a closed item and another trainee\'s item are untouched');
const listed = ['12 DECISION QUEUE row 5: Clinical disagreement : Medical Director review'];
ok(/ 4 decision item\(s\) closed, 1 clinical-disagreement item\(s\) left OPEN for the Medical Director on record \(/.test(String(out)) &&
   listed.every(x => String(out).indexOf(x) >= 0) && ui.alerts.length === 1 && ui.alerts[0] === out,
   'the close result (and the alert) counts 4 closed and lists the 1 item left open, by row and item');
ok(closedLog().length === 1 && /\| 4 decision item\(s\) closed \| 1 clinical-disagreement item\(s\) left OPEN/.test(closedLog()[0].detail) &&
   listed.every(x => closedLog()[0].detail.indexOf(x) >= 0),
   '18 SYSTEM LOG: the TRAINEE CLOSED row lists them');
ok(leftOpenLog().length === 1 && leftOpenLog()[0].lvl === 'WARN' && listed.every(x => leftOpenLog()[0].detail.indexOf(x) >= 0),
   '18 SYSTEM LOG: and one WARN row names them');
// control: no Medical Director item, nothing extra said
closeWorld([Q('NRT outcome : extend / reassign / release', 'Division Chief of Training')]);
ui = closeUi('Syn Trainee Alpha');
out = closeTraineeV20_1();
SpreadsheetApp.getUi = realGetUi;
ok(qRow(5)[6] === 'System' && / 1 decision item\(s\) closed, 0 open skill request/.test(String(out)) && !/Medical Director/.test(String(out)) &&
   leftOpenLog().length === 0, 'control: with no Medical Director item the close result reads as before');
{
  // v20.8.1 (Phase 3c T3): the close body moved, unchanged, from closeTraineeV20_1
  // into closeNamedTraineeV20_8_, which the menu and the TRAINEES Release tick both call.
  const code = F.code();
  const body = name => { const i = code.indexOf('\nfunction ' + name + '('); return i < 0 ? '' : code.slice(i, code.indexOf('\n}\n', i)); };
  ok(/closeNamedTraineeV20_8_\(name\)/.test(body('closeTraineeV20_1')) &&
     /clinicalDisagreementItemV20_8_\(qv\[k\]\)/.test(body('closeNamedTraineeV20_8_')),
     'closeTraineeV20_1 uses clinicalDisagreementItemV20_8_ (TR6: only clinical-disagreement items stay open)');
}

// ================================================================= //
section('T-N4  the weekly roll-up carries the "[TEST MODE] " subject prefix in TEST mode');
// ================================================================= //
function rollupWorld(live) {
  F.reset();                                                               // the owner in the script editor
  if (live) S.PROPS[LIVE_FLAG_KEY] = 'LIVE';
  prodTab(TAB.MASTER, [{ 'Trainee': 'Syn Trainee Alpha', 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  const out = weeklyRollup();
  return { out, roll: S.SENT.filter(m => /Weekly Trainee Status : Week of /.test(m.subject)) };
}
const LEADERS = [CONFIG.TCO_EMAIL, CONFIG.CHIEF_EMAIL, CONFIG.ACHIEF_EMAIL].filter(a => a).join(',');
let wr = rollupWorld(false);
ok(wr.roll.length === 1 && /^\[TEST MODE\] Weekly Trainee Status : Week of /.test(wr.roll[0].subject),
   'TEST mode: the subject starts with "[TEST MODE] ", as sendMail_ and sendHtmlMail_ write it');
ok(wr.roll.length === 1 && wr.roll[0].to === CONFIG.TEST_INBOX && wr.roll[0].name === 'SCEMS Field Training' && !!wr.roll[0].htmlBody,
   'TEST mode: recipient unchanged (the test inbox), sender name and HTML body unchanged');
const testSubjects = S.SENT.map(m => m.subject);
wr = rollupWorld(true);
ok(wr.roll.length === 1 && /^Weekly Trainee Status : Week of /.test(wr.roll[0].subject) && wr.roll[0].to === LEADERS,
   'LIVE mode: no prefix, and the recipients are unchanged (the Division Chief of Training, the Chief and the Assistant Chief)');
ok(testSubjects.every(s => /^\[TEST MODE\] /.test(s)), 'TEST mode: every mail of the run carries the prefix');


// ---------------------------------------------------------------------------
section('T-N6  23 TRAINEE SKILLS: a held skill is ON HOLD with its matrix STATUS, and every view reconciles with 05');
// ---------------------------------------------------------------------------
const TA = 'Syn Trainee Alpha', TB = 'Syn Trainee Beta', TG = 'Syn Trainee Gamma';
/** One 05 SKILLS PROGRESS row, by SKILL_MATRIX_HEADERS_V19. */
const m05 = (who, skill, readiness, signoff, extra) => {
  const o = Object.assign({ TRAINEE: who, SKILL: skill, READINESS: readiness, 'SIGN-OFF': signoff || '', 'SKILL ID': 'SYN-' + skill.replace(/\W+/g, '') }, extra || {});
  return SKILL_MATRIX_HEADERS_V19.map(h => (o[h] !== undefined ? o[h] : ''));
};
const HOLD_SIGNOFF = { 'SIGNED OFF - REVIEW REQUIRED': 'SIGNED OFF', 'LEGACY SIGN-OFF REVIEW REQUIRED': 'SIGNED OFF', 'REVALIDATION REQUIRED': 'EXPIRED' };
const ALPHA_05 = [
  m05(TA, 'Syn Skill S1', 'SIGNED OFF', 'SIGNED OFF', { 'SUCCESSFUL REPS': 4 }),
  m05(TA, 'Syn Skill S2', 'SIGNED OFF', 'SIGNED OFF'),
  m05(TA, 'Syn Skill R1', 'READY FOR VALIDATION', ''),
  m05(TA, 'Syn Skill P1', 'IN PROGRESS', '', { STAGE: 'P', 'SUCCESSFUL REPS': 1 })
].concat(SKILL_HOLD_STATES_V20_8.map((st, i) => m05(TA, 'Syn Skill H' + (i + 1), st, HOLD_SIGNOFF[st] || '', { STAGE: i % 2 ? 'A' : '' })))
 .concat([m05(TA, 'Syn Skill N1', 'NOT STARTED', ''), m05(TA, 'Syn Skill N2', 'NOT STARTED', '')]);
const OTHER_05 = [
  m05(TB, 'Syn Skill H1', 'NEEDS REVIEW', ''), m05(TB, 'Syn Skill N1', 'NOT STARTED', ''),
  // Gamma: a READINESS the portal reads as a tracker hold (not open, not plain SIGNED OFF), a blank
  // READINESS (open, as PORTAL_READINESS_OPEN_V1 reads it) and a blank READINESS with SIGN-OFF SIGNED OFF.
  m05(TG, 'Syn Skill X1', 'SYNTHETIC OTHER STATE', ''), m05(TG, 'Syn Skill X2', '', ''), m05(TG, 'Syn Skill X3', '', 'SIGNED OFF')
];
/** One 19 SKILL EVIDENCE LOG row under the production header names (PROD_HEADERS). */
const NARR = 'SYNTHETIC NARRATIVE written by the FTO';
let ev19n = 0;
const e19 = (who, phase, skill, stage, outcome, result, call) => {
  ev19n++;
  return {
    'EVENT ID': 'SYN-EV-' + ev19n, 'TIMESTAMP': new Date(Date.UTC(2026, 10, ev19n, 15)), 'SHIFT DATE': new Date(Date.UTC(2026, 10, ev19n, 12)),
    'TRAINEE': who, 'Level then': 'EMT', 'PHASE': phase, 'FTO': 'Syn FTO ' + (ev19n % 2 ? 'One' : 'Two'),
    'SKILL ID': 'SYN-' + skill.replace(/\W+/g, ''), 'DOMAIN': 'Synthetic Domain', 'SKILL': skill, 'CONTEXT': 'Patient care',
    'STAGE': stage, 'OUTCOME': outcome, 'Prompting needed': 'None', 'Call number': call || '', 'What the FTO wrote': NARR + ' ' + ev19n,
    'SOURCE FORM': 'SYN FORM', 'SOURCE ROW': ev19n + 1, 'Accepted?': result, 'ATTESTATION': 'Y', 'PERSON ID': ''
  };
};
const ALPHA_19 = [
  e19(TA, 'Phase 1', 'Syn Skill S1', 'P', 'Successful', 'ACCEPTED', 'SYN-CALL-0001'),
  e19(TA, 'Phase 1', 'Syn Skill S1', 'I', 'Successful', 'ACCEPTED', 'SYN-CALL-0002'),
  e19(TA, 'Phase 1', 'Syn Skill P1', 'P', 'Successful', 'REJECTED : SYNTHETIC reason one', 'SYN-CALL-0003'),
  e19(TA, 'Phase 2', 'Syn Skill P1', 'P', 'Successful', 'ACCEPTED', 'SYN-CALL-0004'),
  e19(TA, 'Phase 2', 'Syn Skill R1', 'I', 'Successful', 'Accepted', 'SYN-CALL-0005'),       // not exactly ACCEPTED
  e19(TA, 'Phase 3', 'Syn Skill R1', 'I', 'Successful', 'REJECTED : SYNTHETIC reason two', ''),
  e19(TA, 'Phase 3', 'Syn Skill N1', 'O', 'Successful', 'LEGACY IMPORT : SYNTHETIC', 'SYN-CALL-0007'),
  e19(TA, 'Phase 3', 'Syn Skill N2', 'O', 'Successful', '', 'SYN-CALL-0008')
];
const OTHER_19 = [e19(TB, 'Phase 1', 'Syn Skill H1', 'P', 'Successful', 'ACCEPTED', 'SYN-CALL-0900')];
const ACCEPTED_A = ALPHA_19.filter(r => r['Accepted?'] === 'ACCEPTED').length;           // 3, as computeSkillMatrixV20_8_ reads it

function viewsWorld(evHeaders, evRows) {
  F.reset(); S.UI = false;
  SpreadsheetApp.BorderStyle = SpreadsheetApp.BorderStyle || { SOLID: 'SOLID' };   // the views draw hairlines
  prodTab(TAB.MASTER, [TA, TB, TG].map(t => ({ 'Trainee': t, 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' })));
  tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, ALPHA_05.concat(OTHER_05));
  if (evHeaders) tab(TAB.SKILL_EVIDENCE, evHeaders, evRows);
  else prodTab(TAB.SKILL_EVIDENCE, ALPHA_19.concat(OTHER_19));
  const v = tab(TAB.TRAINEE_SKILLS, null, [], 1);
  v.setRowHeight = () => v; v.setColumnWidth = () => v;
  v.maxColWritten = 0;
  const gr = v.getRange.bind(v);
  v.getRange = function (r, c, nr, nc) {
    if (typeof r === 'number') v.maxColWritten = Math.max(v.maxColWritten, c + (nc || 1) - 1);
    return gr(r, c, nr, nc);
  };
  return v;
}
/** Renders one view for a trainee and returns its cells: { at(r, c), find(re), rows(re) }. */
function render(v, who, view) {
  v.g = [];
  v.maxColWritten = 0;
  let threw = '';
  try { refreshTraineeSkillsViewV19_(who, view); } catch (e) { threw = e.message; }
  const at = (r, c) => { const x = (v.g[r - 1] || [])[c - 1]; return x === undefined || x === null ? '' : x; };
  const all = [];
  v.g.forEach((row, i) => (row || []).forEach((x, j) => { if (x !== '' && x !== undefined && x !== null) all.push({ r: i + 1, c: j + 1, v: x }); }));
  return { threw, at, all, find: re => all.find(x => re.test(String(x.v))), text: all.map(x => String(x.v)).join('\n') };
}

// T-N6: the groups, read from 05 as the matrix wrote it.
let vw = viewsWorld();
const sk = traineeSkillsV19_(TA);
const alphaRows = ALPHA_05.length;
const n = k => (sk[k] || []).length;
ok(n('signed') === 2 && n('ready') === 1 && n('progress') === 1 && n('held') === 7 && n('notStarted') === 2,
   'T-N6 traineeSkillsV19_: 2 signed, 1 ready, 1 in progress, 7 held, 2 not started (got ' +
   [n('signed'), n('ready'), n('progress'), n('held'), n('notStarted')].join('/') + ')');
ok(n('signed') + n('ready') + n('progress') + n('held') + n('notStarted') === alphaRows && sk.all.length === alphaRows,
   'T-N6 the five groups add up to the trainee\'s ' + alphaRows + ' rows on 05 SKILLS PROGRESS');
ok(JSON.stringify((sk.held || []).map(s => s.status).sort()) === JSON.stringify(SKILL_HOLD_STATES_V20_8.slice().sort()),
   'T-N6 every state of SKILL_HOLD_STATES_V20_8 is held, each with its STATUS as 05 reads it');
ok((sk.notStarted || []).every(s => s.status === 'NOT STARTED') && (sk.signed || []).every(s => s.status === 'SIGNED OFF'),
   'T-N6 NOT STARTED and SIGNED OFF hold only the rows 05 reads that way');
ok((sk.held || []).some(s => s.status === 'SIGNED OFF - REVIEW REQUIRED' && s.signoff === 'SIGNED OFF') &&
   !(sk.signed || []).some(s => /REVIEW REQUIRED/.test(s.status)),
   'T-N6 SIGNED OFF - REVIEW REQUIRED (SIGN-OFF reads SIGNED OFF) is held for review, not counted as signed');
const sg = traineeSkillsV19_(TG);
ok((sg.held || []).length === 1 && sg.held[0].status === 'SYNTHETIC OTHER STATE' && (sg.notStarted || []).length === 1 &&
   (sg.signed || []).length === 1,
   'T-N6 any other READINESS is a hold, shown as written; a blank READINESS is not started, or signed when SIGN-OFF reads SIGNED OFF (the portal\'s reading)');
ok(traineeSkillsV19_(TB).all.length === 2 && (traineeSkillsV19_(TB).held || []).length === 1, 'T-N6 another trainee\'s rows are not counted');

let o = render(vw, TA, 'Overview');
ok(!o.threw, 'Overview renders' + (o.threw ? ' (threw ' + o.threw + ')' : ''));
ok([2, 3, 4, 5, 6].map(c => o.at(8, c)).join('/') === '2/1/1/7/2' &&
   [2, 3, 4, 5, 6].map(c => o.at(9, c)).join('/') === 'SIGNED OFF/READY/IN PROGRESS/ON HOLD/NOT STARTED',
   'T-N6 Overview tiles (B8:F9): SIGNED OFF 2, READY 1, IN PROGRESS 1, ON HOLD 7, NOT STARTED 2 (got ' +
   [2, 3, 4, 5, 6, 8].map(c => o.at(8, c)).join('/') + ')');
ok(vw.maxColWritten <= 8, 'T-N6 the Overview writes nothing past column H, the eight columns buildTraineeSkillsViewV19 makes (max ' + vw.maxColWritten + ')');
ok(o.text.indexOf('Of the 13 skill(s) on 05 SKILLS PROGRESS for this trainee: 2 signed off, 1 ready for validation, 1 in progress, 7 on hold, 2 not started.') >= 0,
   'T-N6 Overview states the totals against 05 SKILLS PROGRESS');
ok(/^7 skill\(s\) on hold \(/.test(String((o.find(/skill\(s\) on hold/) || {}).v)) && !!o.find(/^2 skill\(s\) not started yet\.$/) &&
   !o.find(/^9 skill\(s\) not started/),
   'T-N6 WHAT HAPPENS NEXT: 7 on hold, 2 not started (not 9 not started)');

o = render(vw, TA, 'Skills remaining');
ok(!o.threw && !!o.find(/^ON HOLD   7 skill\(s\)$/) && !!o.find(/^NOT STARTED   2 skill\(s\)$/) && !!o.find(/^IN PROGRESS   1 skill\(s\)$/),
   'T-N6 Skills remaining: bands IN PROGRESS 1, ON HOLD 7, NOT STARTED 2');
const holdBand = (o.find(/^ON HOLD   /) || {}).r || 0, nsBand = (o.find(/^NOT STARTED   /) || {}).r || 0;
const statusUnderHold = o.all.filter(x => x.r > holdBand && x.r < nsBand && x.c === 4).map(x => String(x.v));
ok(holdBand > 0 && SKILL_HOLD_STATES_V20_8.every(st => statusUnderHold.indexOf(st) >= 0),
   'T-N6 the ON HOLD table shows each skill\'s matrix STATUS (all 7 hold states)');
const namesUnderNs = o.all.filter(x => x.r > nsBand && x.c === 3).map(x => String(x.v));
ok(nsBand > 0 && namesUnderNs.indexOf('Syn Skill N1') >= 0 && namesUnderNs.indexOf('Syn Skill N2') >= 0 &&
   !namesUnderNs.some(s => /^Syn Skill H/.test(s)),
   'T-N6 NOT STARTED lists the two not-started skills and no held skill');
ok(o.text.indexOf('10 of 13 skill(s) are in progress, on hold or not started.') >= 0 &&
   o.text.indexOf('2 signed off, 1 ready for validation, 1 in progress, 7 on hold, 2 not started.') >= 0,
   'T-N6 Skills remaining footer reconciles with 05 (10 here + 3 under Skills completed = 13)');
ok(vw.maxColWritten <= 8, 'T-N6 Skills remaining stays inside column H');

o = render(vw, TA, 'Skills completed');
ok(!o.threw && !!o.find(/^SIGNED OFF   2 skill\(s\)$/) && !!o.find(/^EVIDENCE COMPLETE, AWAITING VALIDATION   1 skill\(s\)$/) &&
   o.text.indexOf('3 of 13 skill(s) complete or awaiting validation.') >= 0 &&
   o.text.indexOf('7 on hold, 2 not started.') >= 0,
   'T-N6 Skills completed: SIGNED OFF 2, awaiting validation 1, and its footer reconciles with 05');

// ---------------------------------------------------------------------------
section('T-N7  23 TRAINEE SKILLS: only ACCEPTED evidence counts; the other rows are listed with a RESULT, not counted');
// ---------------------------------------------------------------------------
vw = viewsWorld();
const evs = traineeEventsV19_(TA);
ok(evs.length === ALPHA_19.length && evs.filter(e => e.accepted).length === ACCEPTED_A,
   'T-N7 traineeEventsV19_ returns all ' + ALPHA_19.length + ' rows, ' + ACCEPTED_A + ' of them ACCEPTED exactly as computeSkillMatrixV20_8_ reads it (got ' +
   evs.filter(e => e.accepted).length + ')');
o = render(vw, TA, 'Overview');
const logged = o.find(/^Skill events logged$/);
ok(!!logged && String(o.at(logged.r, 4)) === String(ACCEPTED_A),
   'T-N7 Overview "Skill events logged" counts the 3 ACCEPTED rows (got ' + (logged ? o.at(logged.r, 4) : 'none') + ')');
const nc = o.find(/^Not counted$/);
ok(!!nc && /^5 row\(s\) on 19 SKILL EVIDENCE LOG are not ACCEPTED\./.test(String(o.at(nc.r, 4))),
   'T-N7 Overview says 5 rows are not counted and where they are listed');
o = render(vw, TA, 'Recent activity');
ok(!o.threw && !!o.find(/^SKILL EVENTS   3 accepted and counted, 5 not accepted and not counted, showing 8, newest first$/),
   'T-N7 Recent activity band: 3 counted, 5 not counted, all 8 shown (got ' + String((o.find(/^SKILL EVENTS/) || {}).v) + ')');
const hdrRow = (o.find(/^CALL REF$/) || {}).r || 0;
const colOf = h => { const x = o.all.find(y => y.r === hdrRow && String(y.v) === h); return x ? x.c : 0; };
ok(hdrRow > 0 && colOf('RESULT') > 0, 'T-N7 Recent activity has a RESULT column');
const dataRowsAct = o.all.filter(x => x.r > hdrRow && x.c === colOf('SKILL')).map(x => x.r);
const resultOf = r => String(o.at(r, colOf('RESULT')));
ok(dataRowsAct.length === 8 && dataRowsAct.filter(r => resultOf(r) === 'ACCEPTED').length === 3 &&
   dataRowsAct.filter(r => /^NOT COUNTED : /.test(resultOf(r))).length === 5,
   'T-N7 every row is listed: 3 read ACCEPTED, 5 read NOT COUNTED');
ok(['REJECTED : SYNTHETIC reason one', 'REJECTED : SYNTHETIC reason two', 'LEGACY IMPORT : SYNTHETIC', 'Accepted', 'no validation result']
   .every(t => dataRowsAct.some(r => resultOf(r) === 'NOT COUNTED : ' + t)),
   'T-N7 each not-counted row carries its 19 result (rejected, legacy import, a near-miss spelling, blank)');
o = render(vw, TA, 'Skills by phase');
const phaseBands = o.all.filter(x => /^PHASE \d   /.test(String(x.v))).map(x => String(x.v));
ok(!o.threw && phaseBands.join('|') === 'PHASE 1   1 skill(s), 2 event(s)|PHASE 2   1 skill(s), 1 event(s)',
   'T-N7 Skills by phase counts ACCEPTED rows only: Phase 1 two events, Phase 2 one, no Phase 3 (got ' + phaseBands.join('|') + ')');
ok(/Only ACCEPTED rows on 19 SKILL EVIDENCE LOG are counted; 5 other row\(s\) are listed, not counted, on Recent activity\./.test(o.text),
   'T-N7 Skills by phase says the 5 other rows are not counted');

// ---------------------------------------------------------------------------
section('T-N8  23 TRAINEE SKILLS: CALL REF is the call number (production "Call number"), read by header');
// ---------------------------------------------------------------------------
vw = viewsWorld();
const act = render(vw, TA, 'Recent activity');
const aHdr = (act.find(/^CALL REF$/) || {}).r || 0;
const aCol = h => { const x = act.all.find(y => y.r === aHdr && String(y.v) === h); return x ? x.c : 0; };
const aRows = act.all.filter(x => x.r > aHdr && x.c === aCol('SKILL')).map(x => x.r);
const calls = aRows.map(r => String(act.at(r, aCol('CALL REF'))));
ok(calls.indexOf('SYN-CALL-0001') >= 0 && calls.indexOf('SYN-CALL-0004') >= 0 && calls.every(c => !/SYNTHETIC NARRATIVE/.test(c)),
   'T-N8 CALL REF shows the call number (production header "Call number"), never the FTO\'s narrative');
ok(!act.threw && aHdr > 0 && act.text.indexOf('SYNTHETIC NARRATIVE') < 0, 'T-N8 the narrative ("What the FTO wrote") appears nowhere on the view');
// Every column of the view against the production header it comes from.
const src = ALPHA_19.slice().reverse();          // newest first, as the view lists them
const fmt = r => [r.STAGE, r.OUTCOME].filter(x => x).join(', ');
ok(aRows.length === src.length && aRows.every((row, i) => {
  const s = src[i];
  return act.at(row, aCol('DATE')) === s['SHIFT DATE'] && act.at(row, aCol('SKILL')) === s.SKILL &&
    act.at(row, aCol('STAGE / OUTCOME')) === fmt(s) && act.at(row, aCol('FTO')) === s.FTO &&
    act.at(row, aCol('CALL REF')) === s['Call number'] &&
    String(act.at(row, aCol('RESULT'))) === (s['Accepted?'] === 'ACCEPTED' ? 'ACCEPTED' : 'NOT COUNTED : ' + (s['Accepted?'] || 'no validation result'));
}), 'T-N8 each Recent activity column matches its production header: SHIFT DATE, SKILL, STAGE + OUTCOME, FTO, Call number, Accepted?');
const evs8 = traineeEventsV19_(TA);
const one = evs8[evs8.length - 1], first = ALPHA_19[0];
ok(one.date === first['SHIFT DATE'] && one.phase === first.PHASE && one.fto === first.FTO && one.skillId === first['SKILL ID'] &&
   one.domain === first.DOMAIN && one.skill === first.SKILL && one.context === first.CONTEXT && one.stage === first.STAGE &&
   one.outcome === first.OUTCOME && one.callRef === first['Call number'] && one.result === first['Accepted?'],
   'T-N8 traineeEventsV19_ reads each field from its production header (DOMAIN is DOMAIN, not SKILL ID)');
// Read by header: canonical header names, and the two text columns swapped.
const canonH = SKILL_EVIDENCE_HEADERS_V19.concat(SKILL_EVIDENCE_V20_1_EXTRA);
const toCanon = { 'Level then': 'LEVEL AT EVENT', 'Prompting needed': 'PROMPTING', 'Call number': 'CALL / SCENARIO REF',
  'What the FTO wrote': 'EVIDENCE NOTE', 'Accepted?': 'VALIDATION RESULT' };
const asRow = (H, o2) => H.map(h => { const p = Object.keys(toCanon).find(k => toCanon[k] === h) || h; return o2[p] !== undefined ? o2[p] : ''; });
vw = viewsWorld(canonH, ALPHA_19.map(r => asRow(canonH, r)));
let ev2 = traineeEventsV19_(TA);
ok(ev2.length === 8 && ev2[ev2.length - 1].callRef === 'SYN-CALL-0001' && ev2.filter(e => e.accepted).length === 3,
   'T-N8 the canonical header names (CALL / SCENARIO REF, VALIDATION RESULT) read the same');
const swapped = canonH.slice();
const iCall = swapped.indexOf('CALL / SCENARIO REF'), iNote = swapped.indexOf('EVIDENCE NOTE'),
  iRes = swapped.indexOf('VALIDATION RESULT'), iAtt = swapped.indexOf('ATTESTATION');
swapped[iCall] = 'What the FTO wrote'; swapped[iNote] = 'Call number'; swapped[iRes] = 'ATTESTATION'; swapped[iAtt] = 'Accepted?';
const toProd = h => ({ 'LEVEL AT EVENT': 'Level then', 'PROMPTING': 'Prompting needed' }[h] || h);
vw = viewsWorld(swapped.map(toProd), ALPHA_19.map(r => swapped.map(h => { const k = toProd(h); return r[k] !== undefined ? r[k] : ''; })));
ev2 = traineeEventsV19_(TA);
ok(S.SHEETS[TAB.SKILL_EVIDENCE].g[3][iAtt] === 'Accepted?' && S.SHEETS[TAB.SKILL_EVIDENCE].g[3][iRes] === 'ATTESTATION' &&
   ev2.length === 8 && ev2[ev2.length - 1].callRef === 'SYN-CALL-0001' && ev2.every(e => !/SYNTHETIC NARRATIVE/.test(e.callRef)) &&
   ev2.filter(e => e.accepted).length === 3,
   'T-N8 columns are found by header: with "Call number" and "What the FTO wrote" swapped, and "Accepted?" moved, CALL REF and RESULT still read right');

// ---------------------------------------------------------------------------
section('T-N9  23 TRAINEE SKILLS: a 19 row is in the views of the person whose matrix counts it (PERSON ID owner)');
// ---------------------------------------------------------------------------
const T9_SKILL = 'Syn Skill T9', T9_ID = 'SYN-SynSkillT9';
/** 19 rows: [TRAINEE cell, PERSON ID, call number]. Owners as computeSkillMatrixV20_8_ reads them. */
const T9_ROWS = [
  ['Syn Trainee Alpha', 'SYN-PB', 'SYN-CALL-T9-1'],   // a PERSON ID naming another registry trainee: Beta's
  ['Syn Trainee Alhpa', 'SYN-PA', 'SYN-CALL-T9-2'],   // a misspelt name with a correct PERSON ID: Alpha's
  ['Syn Trainee Alpha', '', 'SYN-CALL-T9-3'],         // no PERSON ID: the TRAINEE cell, Alpha's
  ['syn  trainee BETA', '', 'SYN-CALL-T9-4'],         // no PERSON ID, irregular spacing and case: Beta's
  ['Syn Trainee Alpha', 'SYN-PX', 'SYN-CALL-T9-5'],   // a PERSON ID on no registry row: the cell, Alpha's
  ['Syn Trainee Alpha', 'SYN-PL', 'SYN-CALL-T9-6']    // a PERSON ID of a LEADER registry row: the cell, Alpha's
];
function t9World(withRegistry) {
  F.reset(); S.UI = false;
  SpreadsheetApp.BorderStyle = SpreadsheetApp.BorderStyle || { SOLID: 'SOLID' };
  prodTab(TAB.MASTER, [TA, TB].map(t => ({ 'Trainee': t, 'Level': 'EMT', 'Current Phase': 'Phase 2', 'Program status': 'Active' })));
  if (withRegistry) prodTab(TAB.REGISTRY, [
    { 'PERSON ID': 'SYN-PA', 'TYPE': 'TRAINEE', 'DISPLAY NAME': TA, 'NORMALIZED NAME': 'syn trainee alpha', 'ACTIVE': 'Y' },
    { 'PERSON ID': 'SYN-PB', 'TYPE': 'TRAINEE', 'DISPLAY NAME': TB, 'NORMALIZED NAME': 'syn trainee beta', 'ACTIVE': 'Y' },
    { 'PERSON ID': 'SYN-PL', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Leader', 'NORMALIZED NAME': 'syn trainee beta', 'ACTIVE': 'Y' }]);
  tab(TAB.CATALOG, F.PROD_HEADERS['15 SKILL CATALOG'], [[T9_ID, 'Synthetic Domain', T9_SKILL, 'Y', 'Y', 'Y', 'Y', '', 1, 0, 1, 1, '', '', '', '', 'APPROVED']]);
  tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
  prodTab(TAB.SKILL_SIGNOFF, []);
  prodTab(TAB.SKILL_EVIDENCE, T9_ROWS.map(([who, pid, call]) =>
    Object.assign(e19(who, 'Phase 2', T9_SKILL, 'P', 'Successful', 'ACCEPTED', call), { 'PERSON ID': pid })));
  const v = tab(TAB.TRAINEE_SKILLS, null, [], 1);
  v.setRowHeight = () => v; v.setColumnWidth = () => v;
  return v;
}
const t9Calls = who => traineeEventsV19_(who).map(e => e.callRef).sort().join(',');
const t9Matrix = () => { const o = {}; computeSkillMatrixV20_8_().output.forEach(r => { if (r[9] === T9_ID) o[normalizeNameV20_1_(r[0])] = Number(r[10]); }); return o; };
const t9ViewReps = who => traineeEventsV19_(who).filter(e => e.accepted && e.outcome === 'Successful' && (e.stage === 'P' || e.stage === 'I')).length;

let v9 = t9World(true);
ok(t9Calls(TA) === 'SYN-CALL-T9-2,SYN-CALL-T9-3,SYN-CALL-T9-5,SYN-CALL-T9-6',
   'T-N9 Alpha\'s rows: the misspelt name with Alpha\'s PERSON ID, no PERSON ID, an unknown PERSON ID, a LEADER\'s PERSON ID (got ' + t9Calls(TA) + ')');
ok(t9Calls(TB) === 'SYN-CALL-T9-1,SYN-CALL-T9-4',
   'T-N9 Beta\'s rows: the row whose PERSON ID names Beta under Alpha\'s name, and Beta\'s own cell (got ' + t9Calls(TB) + ')');
const owned = traineeEventsV19_(TA).concat(traineeEventsV19_(TB)).map(e => e.callRef);
ok(owned.length === T9_ROWS.length && new Set(owned).size === T9_ROWS.length,
   'T-N9 every 19 row is in exactly one trainee\'s views (' + owned.length + ' placements for ' + T9_ROWS.length + ' rows)');
const mx = t9Matrix();
ok(mx['syn trainee alpha'] === 4 && mx['syn trainee beta'] === 2 &&
   t9ViewReps(TA) === mx['syn trainee alpha'] && t9ViewReps(TB) === mx['syn trainee beta'],
   'T-N9 the views count what the matrix counts: SUCCESSFUL REPS Alpha ' + mx['syn trainee alpha'] + ' / views ' + t9ViewReps(TA) +
   ', Beta ' + mx['syn trainee beta'] + ' / views ' + t9ViewReps(TB));
let r9 = render(v9, TA, 'Recent activity');
const r9Calls = rr => { const h = (rr.find(/^CALL REF$/) || {}); return rr.all.filter(x => x.r > h.r && x.c === h.c).map(x => String(x.v)).sort().join(','); };
ok(!r9.threw && r9Calls(r9) === 'SYN-CALL-T9-2,SYN-CALL-T9-3,SYN-CALL-T9-5,SYN-CALL-T9-6' &&
   !!r9.find(/^SKILL EVENTS   4 accepted and counted, 0 not accepted/),
   'T-N9 Alpha\'s Recent activity lists Alpha\'s four rows and not the row owned by Beta');
r9 = render(v9, TB, 'Recent activity');
ok(!r9.threw && r9Calls(r9) === 'SYN-CALL-T9-1,SYN-CALL-T9-4' && !!r9.find(/^SKILL EVENTS   2 accepted and counted, 0 not accepted/),
   'T-N9 Beta\'s Recent activity lists Beta\'s two rows, including the one written under Alpha\'s name');
const logged9 = who => { const rr = render(v9, who, 'Overview'); const l = rr.find(/^Skill events logged$/); return l ? String(rr.at(l.r, 4)) : 'none'; };
const lgA = logged9(TA), lgB = logged9(TB);
ok(lgA === '4' && lgB === '2', 'T-N9 the Overview counts 4 skill events for Alpha and 2 for Beta (got ' + lgA + ' / ' + lgB + ')');
r9 = render(v9, TB, 'Skills by phase');
ok(!!r9.find(/^PHASE 2   1 skill\(s\), 2 event\(s\)$/), 'T-N9 Beta\'s Skills by phase counts 2 events');
ok(/evidenceRowOwnersV20_8_\(/.test(String(computeSkillMatrixV20_8_)) && /evidenceRowOwnersV20_8_\(/.test(String(traineeEventsV19_)) &&
   !/normByPid/.test(String(computeSkillMatrixV20_8_)) && !/normByPid/.test(String(traineeEventsV19_)),
   'T-N9 the matrix and the views share one owner helper (evidenceRowOwnersV20_8_), neither keeps its own copy');
// Control: with no registry every row belongs to its TRAINEE cell, in the matrix and in the views alike.
v9 = t9World(false);
const mx0 = t9Matrix();
ok(t9Calls(TA) === 'SYN-CALL-T9-1,SYN-CALL-T9-3,SYN-CALL-T9-5,SYN-CALL-T9-6' && t9Calls(TB) === 'SYN-CALL-T9-4' &&
   t9ViewReps(TA) === mx0['syn trainee alpha'] && t9ViewReps(TB) === mx0['syn trainee beta'],
   'T-N9 with no 90 PERSON REGISTRY the TRAINEE cell decides, the same in the matrix and the views (the misspelt row is no one\'s)');

F.done();
