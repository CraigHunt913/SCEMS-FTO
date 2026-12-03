// Field Training (portal) - the independent review of 0e6d023 (Phase 3b
// identity, locks, Settle, form cache): the fixes made as PR6.
//
//   ID-1  a sign-off decision checks rule K1 on the queue row it writes,
//         whatever request the requestId argument names.
//   ID-3  advance, close and release run the status-in-doubt hold before the
//         stale check, so either desk card of a held name gets the hold reason
//         ("Retype that cell") and its audit row, not a stale-refusal loop.
//
// Every person, id and word is invented (@staging.invalid). Runs on the
// modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs (a child process
// per build).
//
//   node test/portal-review-ident.test.js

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
const PAGE = BUILD === 'onefile'
  ? new Function(fs.readFileSync(ONE, 'utf8') + '\nreturn PORTAL_PAGE_HTML;')()
  : fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8');

const T0 = '2026-08-19T10:00:00-04:00';
const DIV = PR.identityByKey('division').email;
const REASON = 'Synthetic probe: program requirements reviewed with the officer.';
const K1 = 'More than one active trainee row matches this name. The Training Division must correct 01 TRAINEE MASTER first. Nothing was written.';
const D = s => new Date(s + 'T16:00:00Z');

/* ---------------- the staging book ---------------- */
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function tab(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function hdr(sh) { return (sh.grid[3] || []).map(h => String(h == null ? '' : h).trim().toUpperCase()); }
function rowFor(sh, obj) { return hdr(sh).map(k => (obj[k] === undefined ? '' : obj[k])); }
function addRow(sh, obj) { sh.grid.push(rowFor(sh, obj)); return sh.grid.length; }
function rowsOf(rt, name) {
  const sh = tab(rt, name); const h = hdr(sh);
  return sh.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null))
    .map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; });
}
function bookSnap(rt) { return JSON.stringify(book(rt).sheets.map(s => [s.name, s.grid])); }
function propSnap(rt) { return JSON.stringify(rt.state().scriptProperties); }
function call(rt, who, fn, args) { return rt.rpc(who, fn, args || []); }
function val(r, what) { if (!r.ok) throw new Error(what + ': ' + r.error.message); return r.value; }
function errOf(r) { return r.ok ? 'WROTE ' + J(r.value).slice(0, 120) : String(r.error && r.error.message); }

/** The staging seed with the dup-names fixture (Kai Fern on two ACTIVE rows;
 *  Alex Bramble re-enrolled, one active row), plus Kai Fern's open sign-off
 *  request STG-QR-K on 20 SKILL VALIDATION QUEUE. */
function world(fixtures) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: fixtures || ['dup-names'] });
  addRow(tab(rt, '05 SKILLS PROGRESS'), { 'TRAINEE': 'Kai Fern', 'SKILL': 'Bag-valve-mask', 'STAGE': 'P', 'LAST DATE': D('2026-08-15'),
    'LAST FTO': 'Dana Whitlock', 'LEVEL': 'EMT', 'READINESS': 'READY FOR VALIDATION', 'SIGN-OFF': '', 'DOMAIN': 'Airway',
    'SKILL ID': 'SK-5', 'SUCCESSFUL REPS': 2, 'INDEPENDENT REPS': 1, 'DISTINCT DATES': 1, 'DISTINCT FTOS': 1 });
  addRow(tab(rt, '20 SKILL VALIDATION QUEUE'), { 'READY DATE': D('2026-08-15'), 'TRAINEE': 'Kai Fern', 'SKILL ID': 'SK-5',
    'DOMAIN': 'Airway', 'SKILL': 'Bag-valve-mask', 'EVIDENCE SUMMARY': 'synthetic', 'RECORD STATUS': 'OPEN',
    'LAST EVIDENCE DATE': D('2026-08-15'), 'REQUEST ID': 'STG-QR-K' });
  return rt;
}

/** Refused with exactly the K1 words, and the book, the script properties
 *  and the outbox are as they were. */
function refusesK1(rt, fn, args, what) {
  const b0 = bookSnap(rt), p0 = propSnap(rt), out0 = (rt.state().outbox || []).length;
  const r = call(rt, DIV, fn, args);
  const same = bookSnap(rt) === b0 && propSnap(rt) === p0 && (rt.state().outbox || []).length === out0;
  ok(!r.ok && r.error.message === K1 && same, what + ': refused with the K1 words, nothing written' +
     (!r.ok && r.error.message === K1 && same ? '' : '   [' + errOf(r).replace(/\n/g, ' ').slice(0, 160) +
      (same ? '' : ' | the book, properties or mail CHANGED') + ']'));
}

/* ================================================================== */
section('ID-1  a sign-off decision checks K1 on the row it writes, not on the request the argument names');
/* ================================================================== */
{
  const rt = world();
  const desk = val(call(rt, DIV, 'refreshV1'), 'desk').data.queue;
  const kai = desk.filter(c => c.requestId === 'STG-QR-K')[0];
  // Another open request, for a name on exactly one active row.
  const other = desk.filter(c => c.requestId && c.requestId !== 'STG-QR-K' && c.trainee !== 'Kai Fern')[0];
  ok(!!kai && !!other, 'the desk lists Kai Fern\'s open request and another trainee\'s (' + (other && other.trainee) + ')');
  if (kai && other) {
    const ex = { trainee: kai.trainee, skill: kai.skill, skillId: kai.skillId, requestId: kai.requestId, requested: kai.requested || '' };
    const otherRow0 = J(rowsOf(rt, '20 SKILL VALIDATION QUEUE').filter(r => r['REQUEST ID'] === other.requestId));
    // What the page sends: the same id in both places (control).
    refusesK1(rt, 'approveSignoffV1', [kai.row, '[THRESHOLD OVERRIDE] ' + REASON, kai.requestId, Object.assign({ gate: 'override' }, ex)],
      'approve, page-shaped');
    // The requestId argument names the other trainee's open request.
    refusesK1(rt, 'approveSignoffV1', [kai.row, '[THRESHOLD OVERRIDE] ' + REASON, other.requestId, Object.assign({ gate: 'override' }, ex)],
      'approve, requestId argument = another trainee\'s open request');
    refusesK1(rt, 'returnSignoffV1', [kai.row, REASON, other.requestId, ex],
      'return, requestId argument = another trainee\'s open request');
    // expect without an id: the argument is then the id rule V compares with
    // the row, so rule V refuses first (its own words); nothing is written.
    {
      const b0 = bookSnap(rt), p0 = propSnap(rt);
      const r = call(rt, DIV, 'returnSignoffV1', [kai.row, REASON, other.requestId, Object.assign({}, ex, { requestId: '' })]);
      ok(!r.ok && /now holds a different request/.test(r.error.message) && bookSnap(rt) === b0 && propSnap(rt) === p0,
         'return, requestId argument = another request and the page\'s expect without an id: refused (rule V), nothing written' +
         (r.ok ? ' [' + errOf(r) + ']' : ''));
    }
    refusesK1(rt, 'approveSignoffV1', [kai.row, '[THRESHOLD OVERRIDE] ' + REASON, 'STG-NOPE', Object.assign({ gate: 'override' }, ex)],
      'approve, requestId argument naming no request');
    const kaiQ = rowsOf(rt, '20 SKILL VALIDATION QUEUE').filter(r => r['REQUEST ID'] === 'STG-QR-K')[0] || {};
    ok(kaiQ['RECORD STATUS'] === 'OPEN' && !kaiQ['DECISION'], 'Kai Fern\'s queue row is still OPEN with no decision');
    ok(rowsOf(rt, '21 SKILL SIGN-OFF LOG').every(r => r['TRAINEE'] !== 'Kai Fern'), 'no 21 SKILL SIGN-OFF LOG row for Kai Fern');
    ok(J(rowsOf(rt, '20 SKILL VALIDATION QUEUE').filter(r => r['REQUEST ID'] === other.requestId)) === otherRow0,
       'the other trainee\'s request is untouched');
    // Control: the other request, for a name on one active row, can still be decided.
    const ex2 = { trainee: other.trainee, skill: other.skill, skillId: other.skillId, requestId: other.requestId,
                  requested: other.requested || '' };
    const r2 = call(rt, DIV, 'returnSignoffV1', [other.row, REASON, other.requestId, ex2]);
    ok(r2.ok, 'control: the other trainee\'s request is returned as before' + (r2.ok ? '' : ' (' + errOf(r2) + ')'));
  }
}

/* ================================================================== */
section('ID-3  a held name: the hold reason from either desk card, not a stale refusal');
/* ================================================================== */
{
  // One active row and one whose STATUS hides a closed word (U+200B inside
  // "Closed"): both read as active, so K1 defers to the P8a hold.
  const HIDDEN = 'Clo' + '​' + 'sed';
  function heldWorld() {
    const rt = world([]);
    const M = tab(rt, '01 TRAINEE MASTER');
    const base = { 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A', 'START DATE': D('2026-07-01'), 'PHASE START DATE': D('2026-08-01') };
    addRow(M, Object.assign({}, base, { 'TRAINEE': 'Rue Hollis', 'EMPLOYEE ID': 'STG-P6-OLD', 'ASSIGNED FTO': 'Marcus Vane',
      'TRAINEE EMAIL': 'rue.old@' + PR.DOMAIN, 'SHIFT': 'B', 'SET STATUS': HIDDEN, 'CURRENT PHASE': 'Phase 1' }));
    addRow(M, Object.assign({}, base, { 'TRAINEE': 'Rue Hollis', 'EMPLOYEE ID': 'STG-P6', 'ASSIGNED FTO': 'Dana Whitlock',
      'TRAINEE EMAIL': 'rue.hollis@' + PR.DOMAIN, 'SHIFT': 'A', 'SET STATUS': 'Active', 'CURRENT PHASE': 'Phase 2' }));
    return rt;
  }
  const masterRows = rt => J(rowsOf(rt, '01 TRAINEE MASTER').filter(r => r['TRAINEE'] === 'Rue Hollis'));
  const others = rt => J(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid]));
  const audits = rt => rowsOf(rt, 'PORTAL AUDIT').map(r => J(r)).filter(x => /HELD : PROGRAM STATUS IN DOUBT/.test(x));
  const cards = val(call(heldWorld(), DIV, 'refreshV1'), 'desk').data.people.filter(p => p.name === 'Rue Hollis');
  ok(cards.length === 2 && cards.some(c => c.phase === 'Phase 2') && cards.some(c => c.phase === 'Phase 1'),
     'the desk shows two cards for the name (' + J(cards.map(c => [c.phase, c.status || ''])) + ')');
  cards.forEach(c => {
    [['advanceTraineePhaseV1', 'ADVANCE', c.phase], ['closeTraineeV1', 'CLOSE', c.status || 'Active'],
     ['releaseTraineeV1', 'RELEASE', c.status || 'Active']].forEach(([fn, action, shown]) => {
      const rt = heldWorld();
      const m0 = masterRows(rt), o0 = others(rt), a0 = audits(rt).length;
      const r = call(rt, DIV, fn, ['Rue Hollis', REASON, shown]);
      const msg = r.ok ? 'WROTE' : r.error.message;
      ok(!r.ok && /Retype that cell, then try again\. Nothing was written\./.test(msg) && !/you were looking at/.test(msg),
         fn + ' from the ' + c.phase + ' card (shows ' + J(shown) + '): the hold reason, not a stale refusal' +
         (/Retype that cell/.test(msg) ? '' : '   [' + msg.replace(/\n/g, ' ').slice(0, 140) + ']'));
      const held = audits(rt);
      ok(masterRows(rt) === m0 && others(rt) === o0 && held.length === a0 + 1 && held[held.length - 1].indexOf(action + ' HELD') >= 0,
         fn + ' from the ' + c.phase + ' card: nothing written but one ' + action + ' HELD audit row');
    });
  });
  // A name with no hold still gets the stale refusal (control).
  {
    const rt = world([]);
    const r = call(rt, DIV, 'advanceTraineePhaseV1', ['Jamie Rivers', REASON, 'Phase 9']);
    ok(!r.ok && /which is not the phase you were looking at\. Nothing was written\./.test(r.error.message),
       'control: a stale screen for a name with no hold is still refused as stale');
  }
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
