// Field Training (portal) - Phase 3b PR2: skills responses waiting, counted
// the way the tracker counts them.
//
// waitingFormResponsesV1_ (the Division Inbox "Skills log & forms waiting"
// count, unprocessedResponses(), START and productionReadinessCheck) matched
// a response to the evidence log only through a response-ID column that no
// Form Responses tab has, so every skills response read as waiting (57 of 57
// on the live book), a response copied onto two tabs counted twice, and the
// summary said "N with nothing matching them" under rows it had tagged day
// hint. Now a skills response is joined to its evidence the way the tracker
// joins it (skillsEvidenceGapsV20_8_, reconciliation preview item 7):
//   - one response is one submit time on any skills tab, counted once;
//   - its trainee / FTO / shift date are the first non-blank "Trainee",
//     "FTO name", "Shift date" column of any form version (Trainee 2 ...);
//   - by response id when the tab's form can be opened (exact);
//   - else a 19 row from a Skills Quick Log form (the tab's own form when its
//     title can be read) for the same trainee and FTO, written from 2 minutes
//     before to 60 minutes after the response, or on its shift day;
// and the summary adds up to the row tags.
// The response tabs use the production header names (header names only, from
// the snapshot schema), cut down; 19 uses the production 19 header. Every
// person, value and id is invented. Runs on the modular sources AND on
// portal/SCEMS_PORTAL_ONE_FILE.gs.
//
//   node test/portal-skills-waiting.test.js

process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const BUILD = (process.argv.find(a => /^--build=/.test(a)) || '').slice(8);
if (!BUILD) {
  let failed = 0;
  ['modular', 'onefile'].forEach(function (b) {
    const r = spawnSync(process.execPath, [__filename, '--build=' + b], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    process.stdout.write(r.stdout || '');
    if (r.stderr) process.stdout.write(r.stderr);
    if (r.status !== 0) failed++;
    console.log('[' + b + '] ' + (r.status === 0 ? 'passed' : 'FAILED'));
  });
  process.exit(failed ? 1 : 0);
}

const PR = require(path.join(ROOT, 'staging/core/portal-runtime.js'));
const GE = require(path.join(ROOT, 'staging/core/gas-emulator.js'));
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  [' + BUILD + '] ' + w); } else { FAIL++; console.log('  FAIL  [' + BUILD + '] ' + w); } }
function section(t) { console.log('\n' + t); }
const J = x => JSON.stringify(x);

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));

const T0 = '2026-08-19T10:00:00-04:00';
const DIV = PR.identityByKey('division').email;
const OWNER = PR.OWNER;
const at = iso => new GE.RealDate(iso);
const day = ymd => new GE.RealDate(ymd + 'T00:00:00-04:00');    // a Forms date answer: local midnight

/* ---------------- form links: a sheet's getFormUrl and FormApp.openByUrl ---------------- */
let LINKS = null, FORMS = null;   // tab name -> form url;  url -> { title, responses: [[iso, id]] }
const realCreate = GE.createServices;
GE.createServices = function () {
  const built = realCreate.apply(this, arguments);
  const svc = built.services;
  if (LINKS) {
    const ss = svc.SpreadsheetApp, open = ss.openById;
    const linkSheet = sh => { if (sh && typeof sh.getName === 'function') sh.getFormUrl = () => LINKS[sh.getName()] || null; return sh; };
    ss.openById = function () {
      const b = open.apply(ss, arguments);
      const gs = b.getSheets, gn = b.getSheetByName;
      b.getSheets = function () { return gs.apply(b, arguments).map(linkSheet); };
      b.getSheetByName = function () { return linkSheet(gn.apply(b, arguments)); };
      return b;
    };
    const fa = svc.FormApp;
    fa.openByUrl = function (url) {
      const f = FORMS[url];
      if (!f) throw new Error('No item with the given ID could be found.');
      return { getId: () => 'FORM-' + f.title.length, getTitle: () => f.title,
               getResponses: () => f.responses.map(r => ({ getTimestamp: () => at(r[0]), getId: () => r[1] })) };
    };
  }
  return built;
};

/* ---------------- the staging book ---------------- */
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function snap(rt) { return J(book(rt).sheets.map(s => [s.name, s.grid])); }
function responseTab(rt, name, headers, rows) {
  const g = [headers.slice()].concat(rows.map(o => headers.map(h => (o[h] === undefined ? '' : o[h]))));
  book(rt).sheets.push({ sheetId: 50000 + book(rt).sheets.length, name: name, grid: g, maxRows: 1000,
    maxCols: Math.max(26, headers.length), frozenRows: 1, frozenCols: 0, hidden: false, validations: {},
    formulas: {}, notes: {} });
}
// 19 SKILL EVIDENCE LOG with the production header (names only), rows invented.
const H19 = ['EVENT ID', 'TIMESTAMP', 'SHIFT DATE', 'TRAINEE', 'Level then', 'PHASE', 'FTO', 'SKILL ID', 'DOMAIN', 'SKILL',
  'CONTEXT', 'STAGE', 'OUTCOME', 'Prompting needed', 'Call number', 'What the FTO wrote', 'SOURCE FORM', 'SOURCE ROW',
  'Accepted?', 'ATTESTATION', 'SOURCE FORM ID', 'SOURCE RESPONSE ID', 'WRITER VERSION', 'PERSON ID', 'ASSIGNMENT ID'];
let evN = 0;
function evidence(o) {
  evN++;
  return Object.assign({ 'EVENT ID': 'STG-EV-' + evN, 'SKILL ID': 'SK-2', 'DOMAIN': 'Airway', 'SKILL': 'Intubation',
    'STAGE': 'A', 'OUTCOME': 'Successful', 'What the FTO wrote': 'STAGING (invented): PR2 evidence ' + evN + '.',
    'Accepted?': 'ACCEPTED', 'SOURCE RESPONSE ID': 'STG-RID-' + evN }, o);
}
function setEvidence(rt, rows) {
  const sh = book(rt).sheets.find(s => s.name === '19 SKILL EVIDENCE LOG');
  sh.grid = [['STAGING — invented data. Not a personnel record.'], [], [], H19.slice()]
    .concat(rows.map(o => H19.map(h => (o[h] === undefined ? '' : o[h]))));
}

/* Response-tab headers: production names (cut down), as each form version left them. */
const GRID = ['Classroom or skills lab [BVM ventilation]', 'Classroom or skills lab [Suctioning]',
  'Classroom or skills lab [Supraglottic airway]', 'Airway / Ventilation : repetitions'];
const TAIL = ['Reference call', 'Any skill above unsuccessful or unsafe', 'Evidence note', 'Attestation'];
const H_FR19 = ['Timestamp', 'FTO name', 'Trainee', 'Shift date', 'Current phase', 'Context', 'Skill', 'Stage', 'Outcome',
  'Evidence note', 'Attestation', 'Context 2', 'FTO name 2', 'Trainee 2', 'Shift date 2'].concat(GRID, ['Attestation 2']);
const H_FR30 = ['Timestamp', 'FTO name', 'Trainee', 'Shift date'].concat(GRID, TAIL);
const H_FR22 = ['Timestamp', 'Email Address', 'FTO name', 'Trainee', 'Shift date'].concat(GRID, TAIL);   // FR32 the same
const QL = 'SCEMS Skills Quick Log', QL_EMT = 'SCEMS Skills Quick Log (EMT)';
const YES = { 'Classroom or skills lab [BVM ventilation]': 'Successful', 'Attestation': 'Yes' };

/* The responses (every name invented; the staging roster's people):
 *  A  FR19 (old form: identity only in the "2" columns) copied onto FR30 at
 *     the same second with identity blank; evidence 40 s later  -> evidence, once
 *  B  FR30; evidence written 30 h later, same shift day (a replay)  -> evidence
 *  C  FR30; evidence 100 s BEFORE the response, another day          -> evidence (window -2 min)
 *  D  FR30; evidence 3 min before, another day                       -> WAITING
 *  E  FR30; same trainee, ANOTHER FTO that day                       -> waiting, day hint
 *  F  FR22, copied onto FR32; evidence 90 min later, another day     -> WAITING, once
 *  G  FR30; same trainee/FTO/time, but SOURCE FORM not a Quick Log   -> waiting (day hint)
 *  H  FR30; FTO name blank, evidence with a blank FTO                -> waiting (day hint: a blank name matches nothing)
 */
function world() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: [] });
  LINKS = null; FORMS = null; evN = 0;
  setEvidence(rt, [
    evidence({ 'TIMESTAMP': at('2026-08-10T19:00:40-04:00'), 'SHIFT DATE': day('2026-08-10'), 'TRAINEE': 'Jamie Rivers', 'FTO': 'Dana Whitlock', 'SOURCE FORM': QL }),
    evidence({ 'TIMESTAMP': at('2026-08-13T02:00:00-04:00'), 'SHIFT DATE': day('2026-08-11'), 'TRAINEE': 'Jamie Rivers', 'FTO': 'Dana Whitlock', 'SOURCE FORM': QL }),
    evidence({ 'TIMESTAMP': at('2026-08-04T19:58:20-04:00'), 'SHIFT DATE': day('2026-08-03'), 'TRAINEE': 'Alex Bramble', 'FTO': 'Marcus Vane', 'SOURCE FORM': QL_EMT }),
    evidence({ 'TIMESTAMP': at('2026-08-05T19:57:00-04:00'), 'SHIFT DATE': day('2026-08-04'), 'TRAINEE': 'Alex Bramble', 'FTO': 'Marcus Vane', 'SOURCE FORM': QL }),
    evidence({ 'TIMESTAMP': at('2026-08-12T21:00:30-04:00'), 'SHIFT DATE': day('2026-08-12'), 'TRAINEE': 'Jamie Rivers', 'FTO': 'Dana Whitlock', 'SOURCE FORM': QL }),
    evidence({ 'TIMESTAMP': at('2026-08-13T19:30:00-04:00'), 'SHIFT DATE': day('2026-08-12'), 'TRAINEE': 'Alex Bramble', 'FTO': 'Dana Whitlock', 'SOURCE FORM': QL }),
    evidence({ 'TIMESTAMP': at('2026-08-14T18:00:20-04:00'), 'SHIFT DATE': day('2026-08-14'), 'TRAINEE': 'Theo Marsh', 'FTO': 'Marcus Vane', 'SOURCE FORM': 'Field Training portal' }),
    evidence({ 'TIMESTAMP': at('2026-08-15T18:00:20-04:00'), 'SHIFT DATE': day('2026-08-15'), 'TRAINEE': 'Sam Ledger', 'FTO': '', 'SOURCE FORM': QL })
  ]);
  const row = (ts, fto, trainee, sd, extra) => Object.assign({ 'Timestamp': at(ts), 'FTO name': fto, 'Trainee': trainee,
    'Shift date': sd ? day(sd) : '' }, YES, extra || {});
  // Newer tabs first, as on the live book: the copy is counted on the newer tab.
  responseTab(rt, 'Form Responses 32', H_FR22, [
    row('2026-08-13T18:00:00-04:00', 'Dana Whitlock', 'Alex Bramble', '2026-08-13', { 'Email Address': 'alex.bramble@' + PR.DOMAIN })]);   // F (copy)
  responseTab(rt, 'Form Responses 30', H_FR30, [
    row('2026-08-10T19:00:00-04:00', '', '', ''),                                  // A (copy: identity not on this version)
    row('2026-08-11T20:00:00-04:00', 'Dana Whitlock', 'Jamie Rivers', '2026-08-11'),   // B
    row('2026-08-04T20:00:00-04:00', 'Marcus Vane', 'Alex Bramble', '2026-08-04'),     // C
    row('2026-08-05T20:00:00-04:00', 'Marcus Vane', 'Alex Bramble', '2026-08-05'),     // D
    row('2026-08-12T21:00:00-04:00', 'Marcus Vane', 'Jamie Rivers', '2026-08-12'),     // E
    row('2026-08-14T18:00:00-04:00', 'Marcus Vane', 'Theo Marsh', '2026-08-14'),       // G
    row('2026-08-15T18:00:00-04:00', '', 'Sam Ledger', '2026-08-15')]);                // H
  responseTab(rt, 'Form Responses 22', H_FR22, [
    row('2026-08-13T18:00:00-04:00', 'Dana Whitlock', 'Alex Bramble', '2026-08-13', { 'Email Address': 'alex.bramble@' + PR.DOMAIN })]);   // F
  responseTab(rt, 'Form Responses 19', H_FR19, [
    { 'Timestamp': at('2026-08-10T19:00:00-04:00'), 'FTO name 2': 'Dana Whitlock', 'Trainee 2': 'Jamie Rivers',
      'Shift date 2': day('2026-08-10'), 'Classroom or skills lab [BVM ventilation]': 'Successful', 'Attestation 2': 'Yes' }]);   // A
  return rt;
}
function waiting(rt) { const r = rt.editorRun(OWNER, 'waitingFormResponsesV1_', []); if (r.error) throw r.error; return r.result; }
function rowOf(w, tab, n) { const t = w.tabs.find(x => x.name === tab) || { responses: [] }; return t.responses.find(r => r.row === n) || {}; }
function rowTag(r) { return r.inLog ? 'in the log' : r.evidence ? 'evidence' : r.deskCleared ? 'cleared' : r.dayHint ? 'day hint' : 'WAITING'; }

/* ---------------------------------------------------------------- */
section('One response once, joined to its evidence the way the tracker joins it');
/* ---------------------------------------------------------------- */
{
  const rt = world();
  const before = snap(rt);
  const w = waiting(rt);
  ok(w.rows === 10 && w.total === 8 && w.copies === 2,
     '10 rows are 8 responses: the FR19 / FR30 and FR22 / FR32 copies count once (' + J([w.rows, w.total, w.copies]) + ')');
  const tagOf = (tab, n) => rowTag(rowOf(w, tab, n));
  ok(tagOf('Form Responses 30', 2) === 'evidence' && !rowOf(w, 'Form Responses 30', 2).copyOf,
     'A: identity from the old form\'s "Trainee 2" columns on FR19, evidence 40 s later: evidence, counted on FR30');
  ok(rowOf(w, 'Form Responses 19', 2).copyOf === 'Form Responses 30 row 2' && tagOf('Form Responses 19', 2) === 'evidence' &&
     rowOf(w, 'Form Responses 19', 2).waiting === false,
     'A: the FR19 row is the same response, said so and not counted again');
  ok(tagOf('Form Responses 30', 3) === 'evidence', 'B: evidence written 30 h later on the same shift day (a replay): evidence');
  ok(tagOf('Form Responses 30', 4) === 'evidence', 'C: evidence written 100 s before the response (inside -2 min): evidence');
  ok(tagOf('Form Responses 30', 5) === 'WAITING', 'D: evidence 3 min before, another shift day: waiting');
  ok(tagOf('Form Responses 30', 6) === 'day hint' && rowOf(w, 'Form Responses 30', 6).waiting === true,
     'E: same trainee, another FTO: waiting, with a day hint');
  ok(tagOf('Form Responses 32', 2) === 'WAITING' && rowOf(w, 'Form Responses 22', 2).copyOf === 'Form Responses 32 row 2',
     'F: evidence 90 min later on another day: waiting, counted once (FR22 is the copy)');
  ok(rowOf(w, 'Form Responses 30', 7).waiting === true && !rowOf(w, 'Form Responses 30', 7).evidence &&
     tagOf('Form Responses 30', 7) === 'day hint',
     'G: evidence not from a Skills Quick Log form does not count: waiting (a day hint: the trainee has a row that day)');
  ok(rowOf(w, 'Form Responses 30', 8).waiting === true && !rowOf(w, 'Form Responses 30', 8).evidence &&
     tagOf('Form Responses 30', 8) === 'day hint',
     'H: a blank FTO name matches nothing, not a blank FTO: waiting (a day hint)');
  ok(w.waiting === 5 && w.skillsWaiting === 5, 'so 5 are waiting, all skills (' + J([w.waiting, w.skillsWaiting]) + ')');
  ok(J(w.counts) === J({ inLog: 0, evidence: 3, cleared: 0, dayHint: 3, nothing: 2 }),
     'counts add up to the 8 responses: 3 with evidence, 3 day hints, 2 with nothing (' + J(w.counts) + ')');
  ok(w.waitingList.length === 5 && w.waitingList.every(r => r.waiting && !r.copyOf),
     'the waiting list holds the 5, once each, never a copy row');
  ok(snap(rt) === before, 'and nothing in the book changed');

  // The Division Inbox says the same.
  const ib = rt.rpc(DIV, 'divisionInboxV1', []);
  const fw = ib.ok ? ib.value.formWaiting : {};
  ok(fw.waiting === 5 && fw.skillsWaiting === 5 && fw.total === 8 && (fw.list || []).length === 5,
     'the Division Inbox: 5 waiting of 8 responses (' + J([fw.waiting, fw.skillsWaiting, fw.total, (fw.list || []).length]) + ')');

  // The owner's report: every counted row's tag, and a summary that adds up to them.
  const rep = String(rt.editorRun(OWNER, 'unprocessedResponses', []).result || '');
  const lines = rep.split('\n');
  const tags = { 'in the log': 0, evidence: 0, cleared: 0, 'day hint': 0, WAITING: 0 }; let copies = 0;
  lines.forEach(l => { const m = l.match(/^  (in the log|evidence|cleared|day hint|WAITING) /); if (!m) return;
    if (/\(same response as Form Responses \d+ row \d+; counted once\)$/.test(l)) copies++; else tags[m[1]]++; });
  ok(J(tags) === J({ 'in the log': 0, evidence: 3, cleared: 0, 'day hint': 3, WAITING: 2 }) && copies === 2,
     'unprocessedResponses tags 8 responses (3 evidence, 3 day hint, 2 WAITING) and marks 2 copies (' + J(tags) + ', ' + copies + ')');
  ok(/10 row\(s\) on file: 8 response\(s\), 2 row\(s\) being a copy of a response on another tab \(counted once\)\./.test(rep),
     'its summary: 10 rows, 8 responses, 2 copies');
  ok(/0 in the log, 3 with evidence, 0 cleared from the desk\./.test(rep) &&
     /5 waiting: 2 with nothing matching them in 19 SKILL EVIDENCE LOG, 3 with only a day hint\./.test(rep),
     'and the same numbers as its tags: 3 with evidence; 5 waiting, 2 with nothing and 3 day hints');
  ok(!/with nothing matching them/.test(rep.replace(/2 with nothing matching them in 19 SKILL EVIDENCE LOG/, '')),
     'never "N with nothing matching them" for rows it tagged otherwise');

  // START and the readiness check count the same 5.
  const s = String(rt.editorRun(OWNER, 'START', []).result || '');
  ok(/5 form response\(s\) are in this spreadsheet but not in the logs/.test(s), 'START says 5, not 10');
  const c = String(rt.editorRun(OWNER, 'productionReadinessCheck', []).result || '');
  ok(/5 form response\(s\) are sitting in response tabs/.test(c) && /of 8 response\(s\)\s+in 10 row\(s\)/.test(c),
     'productionReadinessCheck says 5 of 8 responses in 10 rows');
}

/* ---------------------------------------------------------------- */
section('Clearing a copy clears the response');
/* ---------------------------------------------------------------- */
{
  const rt = world();
  const r = rt.rpc(DIV, 'reviewFormResponseV1', ['Form Responses 22', 2, 'Synthetic PR2 check: handled in the tracker.']);
  ok(r.ok && r.value && r.value.ok, 'the Division clears F through its FR22 copy row');
  const w = waiting(rt);
  ok(w.waiting === 4 && rowTag(rowOf(w, 'Form Responses 32', 2)) === 'cleared' && rowOf(w, 'Form Responses 32', 2).waiting === false,
     'F leaves the waiting list once, on the row it is counted on (' + w.waiting + ')');
  ok((w.counts || {}).cleared === 1 && w.total === 8, 'and is counted as cleared, still one response');
}

/* ---------------------------------------------------------------- */
section('When the tab\'s form can be opened: its response ids, and its title');
/* ---------------------------------------------------------------- */
{
  const rt = world();
  // D's evidence was written under the id the form gave D's response: exact,
  // whatever the names and times say. And FR22 / FR32 belong to the EMT form,
  // so evidence from another Quick Log form is not theirs (the tracker's
  // title filter): C-like matches across forms are dropped.
  const sh = book(rt).sheets.find(s => s.name === '19 SKILL EVIDENCE LOG');
  const hi = H19.indexOf('SOURCE RESPONSE ID');
  sh.grid[4 + 3][hi] = 'FORM-RID-D';                                   // the 4th evidence row
  setEvidence(rt, sh.grid.slice(4).map(r => { const o = {}; H19.forEach((h, i) => { o[h] = r[i]; }); return o; }).concat([
    evidence({ 'TIMESTAMP': at('2026-08-13T18:20:00-04:00'), 'SHIFT DATE': day('2026-08-13'), 'TRAINEE': 'Alex Bramble',
               'FTO': 'Dana Whitlock', 'SOURCE FORM': QL })]));     // F, but from the combined form
  let w = waiting(rt);
  ok(rowTag(rowOf(w, 'Form Responses 32', 2)) === 'evidence' && rowTag(rowOf(w, 'Form Responses 30', 5)) === 'WAITING',
     'control, no form links readable: F matches the combined-form row by name and time; D waits');
  LINKS = { 'Form Responses 30': 'https://forms.example/QL', 'Form Responses 32': 'https://forms.example/EMT',
            'Form Responses 22': 'https://forms.example/EMT' };
  FORMS = { 'https://forms.example/QL': { title: QL, responses: [['2026-08-05T20:00:00-04:00', 'FORM-RID-D']] },
            'https://forms.example/EMT': { title: QL_EMT, responses: [] } };
  w = waiting(rt);
  ok(rowTag(rowOf(w, 'Form Responses 30', 5)) === 'in the log' && rowOf(w, 'Form Responses 30', 5).responseId === 'FORM-RID-D',
     'D: its form\'s response id is on 19: in the log (exact)');
  ok(rowOf(w, 'Form Responses 32', 2).waiting === true && !rowOf(w, 'Form Responses 32', 2).evidence,
     'F: its tab belongs to the EMT form, so the combined form\'s row is not its evidence: waiting (the tracker\'s title filter)');
  ok(rowTag(rowOf(w, 'Form Responses 30', 3)) === 'evidence' && rowTag(rowOf(w, 'Form Responses 30', 2)) === 'evidence',
     'B and A still match their own form\'s rows');
  ok((w.counts || {}).inLog === 1 && (w.counts || {}).evidence === 3 && w.waiting === 4, 'counts: 1 in the log, 3 with evidence, 4 waiting (' + J(w.counts) + ')');
  LINKS = null; FORMS = null;
}

/* ---------------------------------------------------------------- */
section('Other response tabs keep their rule');
/* ---------------------------------------------------------------- */
{
  const rt = world();
  responseTab(rt, 'Form Responses 31', ['Timestamp', 'Email Address', 'Trainee', 'Notes'],
    [{ 'Timestamp': at('2026-08-16T08:00:00-04:00'), 'Email Address': 'dana.whitlock@' + PR.DOMAIN, 'Trainee': 'Jamie Rivers', 'Notes': 'STAGING (invented).' }]);
  const w = waiting(rt);
  const r = rowOf(w, 'Form Responses 31', 2);
  ok(r.kind === 'other' && r.waiting === true && !r.copyOf && !r.evidence,
     'a non-skills response is its own response and waits (only a response id or the desk clears it)');
  ok(w.total === 9 && w.waiting === 6 && w.skillsWaiting === 5, '9 responses, 6 waiting, 5 of them skills');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
