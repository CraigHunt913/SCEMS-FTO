// Field Training (portal) - Phase 3b addendum I8 (tracker T-N2, fix8/post3b 5d0f192).
//
// The tracker now reads the Training Decision Record's response tab by
// question title, so the owner can switch on "Collect email addresses" on
// that form. Google then inserts "Email Address" at column B of its response
// tab and every answer moves one column right. The portal's scan for
// unprocessed form responses (formResponseTabsV1_) took any tab whose A1 is
// Timestamp and that has an Email Address column for a response tab nothing
// reads: with the address column on, every Decision Record filing would show
// as a waiting response on the Division Inbox, in the stray count of the
// owner's checks, in the address suggestions and in the rename plan. The
// decision tab's answers go to 16 DECISIONS RAW, never to 19, so no
// response-id match could ever mark one processed.
//
// The portal now recognises the decision response tab by header, as the
// tracker does (a "Filed by" question found by name on row 1), with and
// without the Email Address column. The 16 DECISIONS RAW readers (rule K2
// path (a), the release keys, the advancement history) already read by
// header; a guard below holds them to it with EMAIL ADDRESS at column B.
//
// The response tab's header is the production row 1 of "Form Responses 29"
// and "Form Responses 7" (header names only, from the 2026-12-02 snapshot
// schema); every value is synthetic (@staging.invalid). Runs on the modular
// sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs.
//
//   node test/portal-decision-email.test.js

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

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));

const T0 = '2026-08-19T10:00:00-04:00';
const DOM = '@' + PR.DOMAIN;
const DIV = PR.identityByKey('division').email;
const MD = PR.identityByKey('medical').email;
const J = x => JSON.stringify(x);

// Row 1 of the live Training Decision Record response tabs (Form Responses 29 and 7), header names only.
const PROD_DEC_H = ['Timestamp', 'Filed by', 'Your role', 'Trainee', 'Item type', 'Decision', 'Rationale', 'Effective date'];
// The same form with "Collect email addresses" on: Google puts Email Address at B.
const DEC_H_EMAIL = ['Timestamp', 'Email Address'].concat(PROD_DEC_H.slice(1));
const TAB = 'Form Responses 29';
const at = (d, hh, mm) => new GE.RealDate(+GE.zonedToUtc(2026, 8, d, hh, mm || 0, 0, GE.DEFAULT_TZ));

function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
/** A Google Forms response tab: header on row 1, rows from 2. */
function responseTab(rt, name, headers, rows) {
  const b = book(rt);
  const had = b.sheets.findIndex(s => s.name === name);
  if (had >= 0) b.sheets.splice(had, 1);
  b.sheets.push({ sheetId: 9100 + b.sheets.length, name: name, grid: [headers.slice()].concat(rows.map(r => r.slice())),
                  maxRows: 1000, maxCols: Math.max(26, headers.length), frozenRows: 1, frozenCols: 0, hidden: false,
                  validations: {}, formulas: {}, notes: {} });
}
/** Two synthetic Decision Record filings, as the given header lays them out. */
function filings(headers) {
  const v = [
    { 'Timestamp': at(17, 10, 40), 'Email Address': 'division.lead' + DOM, 'Filed by': 'Staging Division Chief',
      'Your role': 'Division Chief of Training', 'Trainee': 'Theo Marsh', 'Item type': 'Advancement review',
      'Decision': 'Released', 'Rationale': 'STAGING (invented): I8 probe, Division filing.', 'Effective date': '' },
    { 'Timestamp': at(18, 14, 5), 'Email Address': 'medical.director' + DOM, 'Filed by': 'Staging Medical Director',
      'Your role': 'Medical Director', 'Trainee': 'Theo Marsh', 'Item type': 'Advancement review',
      'Decision': 'Released', 'Rationale': 'STAGING (invented): I8 probe, Medical Director filing.', 'Effective date': '' }
  ];
  return v.map(o => headers.map(h => {
    const k = Object.keys(o).find(x => x.replace(/\s+/g, ' ').trim().toUpperCase() === h.replace(/\s+/g, ' ').trim().toUpperCase());
    return k ? o[k] : '';
  }));
}
function world(fixtures) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: fixtures || [] });
  return rt;
}
function run(rt, fn, args) {
  const r = rt.editorRun(PR.OWNER, fn, args || []);
  if (r.error) throw new Error(fn + ': ' + (r.error.message || r.error));
  return r.result;
}
function call(rt, who, fn, args) { return rt.rpc(who, fn, args || []); }
function val(r, what) { if (!r.ok) throw new Error(what + ': ' + r.error.message); return r.value; }
const tabsSeen = rt => run(rt, 'formResponseTabsV1_').map(t => t.name);
const inboxWaiting = rt => val(call(rt, DIV, 'divisionInboxV1'), 'inbox').formWaiting;
function snap(rt) { return J(book(rt).sheets.map(s => [s.name, s.grid])) + J(rt.state().scriptProperties); }

/* ================================================================== */
section('I8  the Decision Record response tab is not an unprocessed form tab, with or without Email Address');
/* ================================================================== */
const base = world();
const baseWaiting = inboxWaiting(base);
const baseUnproc = String(run(base, 'unprocessedResponses'));
ok(tabsSeen(base).indexOf(TAB) < 0, 'control: the sandbox has no ' + TAB + ' (' + J(tabsSeen(base)) + ')');

const VARIANTS = [
  ['the production header (no Email Address)', PROD_DEC_H],
  ['Email Address at column B (Collect email addresses on)', DEC_H_EMAIL],
  ['Email Address after the last question', PROD_DEC_H.concat(['Email Address'])],
  ['Email Address at B, "Filed by" spaced and cased differently', ['Timestamp', 'Email Address', ' filed  BY '].concat(PROD_DEC_H.slice(2))]
];
VARIANTS.forEach(function ([what, headers]) {
  const rt = world();
  responseTab(rt, TAB, headers, filings(headers));
  const before = snap(rt);
  const names = tabsSeen(rt);
  ok(names.indexOf(TAB) < 0, what + ': not listed as a form-response tab (' + J(names) + ')');
  const w = inboxWaiting(rt);
  ok(w.waiting === baseWaiting.waiting && w.total === baseWaiting.total && w.skillsWaiting === baseWaiting.skillsWaiting,
     what + ': the Division Inbox waiting count is unchanged (' + baseWaiting.waiting + '/' + baseWaiting.total + ' -> ' +
     w.waiting + '/' + w.total + ')');
  ok(!(w.list || []).some(x => x.tab === TAB) && J(w).indexOf('I8 probe') < 0 && J(w).indexOf('medical.director' + DOM) < 0,
     what + ': none of its filings is offered in the Inbox list (' + J((w.list || []).filter(x => x.tab === TAB)).slice(0, 160) + ')');
  const d = call(rt, DIV, 'formResponseDetailV1', [TAB, 2]);
  ok(!d.ok, what + ': the raw-response view does not open it as a waiting response (' +
     (d.ok ? J(d.value).slice(0, 100) : d.error.message.slice(0, 100)) + ')');
  const rep = String(run(rt, 'unprocessedResponses'));
  ok(rep.indexOf(TAB) < 0 && rep === baseUnproc, what + ': the owner\'s unprocessedResponses() report does not name it');
  const sug = String(run(rt, 'suggestFtoEmails'));
  ok(sug.indexOf('medical.director' + DOM) < 0 && sug.indexOf('division.lead' + DOM) < 0,
     what + ': suggestFtoEmails() takes no address from it');
  const plan = run(rt, 'renamePlanV1_');
  ok(!J(plan.responses || []).includes(TAB), what + ': the rename plan does not list it as response rows');
  ok(snap(rt) === before, what + ': reading it wrote nothing');
});

/* ================================================================== */
section('I8  controls: other response tabs are read exactly as before');
/* ================================================================== */
{
  // An Email Address tab that is not the Decision Record (no "Filed by"): still a response tab.
  const rt = world();
  const H = ['Timestamp', 'Email Address', 'Your name', 'Trainee you are covering', 'Reason'];
  responseTab(rt, 'Form Responses 31', H, [[at(16, 9), 'cover.person' + DOM, 'Syn Cover', 'Jamie Rivers', 'STAGING (invented): cover.']]);
  ok(tabsSeen(rt).indexOf('Form Responses 31') >= 0, 'an Email Address tab with no "Filed by" question is still listed');
  const w = inboxWaiting(rt);
  // JI6 (review PR2-HANDOVER): this header is the Trainee Handover Card's (production Form Responses 31).
  // Its record is a 93 ACCESS LOG row, never the evidence log: listed as a handover card, never waiting.
  ok(w.waiting === baseWaiting.waiting && !(w.list || []).some(x => x.tab === 'Form Responses 31') &&
     !!w.handover && w.handover.responses === 1,
     'and its response is listed as a Trainee Handover Card, not waiting (JI6) (' + baseWaiting.waiting + ' -> ' + w.waiting +
     ', handover ' + JSON.stringify(w.handover) + ')');
  // The same control with an Email Address tab that asks no handover question: still waiting.
  const rtE = world();
  responseTab(rtE, 'Form Responses 34', ['Timestamp', 'Email Address', 'Your name', 'Trainee', 'Notes'],
    [[at(16, 9), 'cover.person' + DOM, 'Syn Cover', 'Jamie Rivers', 'STAGING (invented): a note.']]);
  const wE = inboxWaiting(rtE);
  ok(tabsSeen(rtE).indexOf('Form Responses 34') >= 0 && wE.waiting === baseWaiting.waiting + 1 &&
     (wE.list || []).some(x => x.tab === 'Form Responses 34'),
     'an Email Address tab with no "Filed by" and no handover question: its response still counts as waiting (' +
     baseWaiting.waiting + ' -> ' + wE.waiting + ')');
  // A skills-shaped tab without Email Address: still listed (A-R13).
  const rt2 = world();
  responseTab(rt2, 'Form Responses 30', ['Timestamp', 'FTO name', 'Trainee', 'Shift date', 'Skill', 'Stage', 'Outcome',
    'Skill 2', 'Stage 2'], [[at(3, 9), 'Dana Whitlock', 'Jamie Rivers', at(3, 0), 'Intubation', 'Independent', 'Successful', '', '']]);
  ok(tabsSeen(rt2).indexOf('Form Responses 30') >= 0, 'a skills-shaped tab without Email Address is still listed (A-R13)');
  // Timestamp has to be the first column, as Google writes it.
  const rt3 = world();
  responseTab(rt3, 'Sheet9', ['Email Address', 'Timestamp', 'Filed by'], [['x' + DOM, at(1, 9), 'Syn']]);
  ok(tabsSeen(rt3).indexOf('Sheet9') < 0, 'a tab whose A1 is not Timestamp is still not a response tab');
}

/* ================================================================== */
section('I8  16 DECISIONS RAW with EMAIL ADDRESS at column B: every portal reader reads it by header (rule K2 path (a))');
/* ================================================================== */
function decisionsWithEmailAtB(rt, mdBy, mdEmail) {
  const sd = sheet(rt, '16 DECISIONS RAW');
  const old = (sd.grid[3] || []).map(h => String(h == null ? '' : h).trim().toUpperCase());
  const rows = sd.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
  const H = ['TIMESTAMP', 'EMAIL ADDRESS'].concat(old.filter(h => h !== 'TIMESTAMP' && h !== 'EMAIL ADDRESS'));
  sd.grid = sd.grid.slice(0, 3).concat([H]).concat(rows.map(r => {
    const o = {}; old.forEach((h, i) => { o[h] = r[i]; });
    if (o['TRAINEE'] === 'Theo Marsh' && o['ROLE'] === 'Medical Director') { o['FILED BY'] = mdBy; o['EMAIL ADDRESS'] = mdEmail; }
    else if (o['ROLE'] === 'Division Chief of Training') o['EMAIL ADDRESS'] = 'division.lead' + DOM;
    return H.map(h => (o[h] === undefined ? '' : o[h]));
  }));
  return H;
}
{
  const rt = world(['md-decisions', 'dual-keys']);
  const ref = run(rt, 'dualAuthForV1_', [{ name: 'Theo Marsh' }]);
  ok(ref.required && ref.division && ref.medical && ref.complete, 'control: both keys on file for Theo Marsh (' + J(ref).slice(0, 120) + ')');
  // The Medical Director's filing typed under another name, but carrying the verified address on record.
  const H = decisionsWithEmailAtB(rt, 'Syn Deputy Typist', MD);
  ok(H[1] === 'EMAIL ADDRESS' && H[2] === 'FILED BY', '16 now has EMAIL ADDRESS at B and FILED BY at C (' + J(H.slice(0, 4)) + ')');
  const a = run(rt, 'dualAuthForV1_', [{ name: 'Theo Marsh' }]);
  ok(a.division && a.medical && a.complete,
     'the verified address at B decides: the Medical Director on record by EMAIL, whatever FILED BY says (' + String(a.why).slice(0, 120) + ')');
  const pd = val(call(rt, DIV, 'personDetailV1', ['Theo Marsh']), 'Theo detail');
  ok(J(pd).indexOf('medical.director' + DOM) < 0, 'no reader shows the address as a filer\'s name');
  const rt2 = world(['md-decisions', 'dual-keys']);
  decisionsWithEmailAtB(rt2, 'Staging Medical Director', 'someone.else' + DOM);
  const b = run(rt2, 'dualAuthForV1_', [{ name: 'Theo Marsh' }]);
  ok(b.division && !b.medical && !b.complete && b.medicalNotOnRecord === true &&
     /verified email on the filing is not the EMAIL/.test(b.why || ''),
     'the Medical Director\'s name typed with another verified address is not a key: the email decides (' + String(b.why).slice(0, 140) + ')');
  // The Medical Director's decision screen: Theo Marsh's Advancement review awaits the second key, and its
  // evidence is the Division Chief's filing on 16 (decisionEvidenceV1_), read by name with the address at B.
  const rt3 = world(['md-decisions']);
  decisionsWithEmailAtB(rt3, '', '');
  const mdv = J(val(call(rt3, MD, 'refreshV1'), 'MD screen'));
  ok(/Training Decision Record \(Division Chief of Training\) filed by Staging Division Chief/.test(mdv) &&
     mdv.indexOf('division.lead' + DOM) < 0,
     'the Medical Director\'s decision evidence names the filer from FILED BY, not the address at B');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
