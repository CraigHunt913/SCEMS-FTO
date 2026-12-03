// Field Training (portal) - the independent review of 0e6d023 (Phase 3b
// identity, locks, Settle, form cache): the fixes made as PR6.
//
//   ID-1  a sign-off decision checks rule K1 on the queue row it writes,
//         whatever request the requestId argument names.
//   ID-3  advance, close and release run the status-in-doubt hold before the
//         stale check, so either desk card of a held name gets the hold reason
//         ("Retype that cell") and its audit row, not a stale-refusal loop.
//   L1    for a name on two active rows, the Division person sheet reads
//         clearance, Phase 4, release readiness and forms from the row it was
//         opened from, and says which row ("... below are row N's").
//   L2    (conservative part) a group of one response and one skill with an
//         undated row is raised as before I7; a skill whose rows do not all
//         carry a SKILL ID is keyed by its name. The 1 s window is unchanged
//         (policy question P64).
//   L3    19 SKILL EVIDENCE LOG rows of a listed other spreadsheet are merged
//         by response id + item + EVENT ID: every row of a combined response
//         kept there is shown; only a row this book already has is left out.
//   N2    a Settle item and its pair detail for a name on two active rows
//         carry the K1 caution; the page shows "Two people, one name" and
//         offers no settle buttons for it.
//   N3    a failed form lookup is remembered in CacheService for ten minutes:
//         not opened again on every load, retried after; successes stay in
//         script properties; warmFormCache looks again; clearFormCache forgets.
//   N1    a response written twice is ONE Settle item listing the skills it
//         doubled, settled once: one PORTAL SETTLEMENTS row per skill key, as
//         before, written together under the lock; "This one stands" keeps the
//         write the marked row belongs to, and is refused when the writes
//         cannot be told apart.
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

const GE = require(path.join(ROOT, 'staging/core/gas-emulator.js'));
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

/* ---------------- the page, with a fake DOM (as test/portal-ui-*.test.js) ---------------- */
const PAGE_BODY = PAGE.slice(PAGE.lastIndexOf('<script>') + 8, PAGE.lastIndexOf('</script>'));
function bootPage(bootObj) {
  const nodes = {}, alerts = [], calls = [];
  const doc = { getElementById: id => (nodes[id] = nodes[id] ||
    { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }) };
  const win = { scrollTo() {}, open() { return null; } };
  function chain(st) {
    return new Proxy({}, { get(_, prop) {
      if (prop === 'withSuccessHandler') return f => chain(Object.assign({}, st, { ok: f }));
      if (prop === 'withFailureHandler') return f => chain(Object.assign({}, st, { fail: f }));
      if (prop === 'withUserObject') return o => chain(Object.assign({}, st, { user: o }));
      return function () { calls.push({ fn: String(prop), args: [].slice.call(arguments), ok: st.ok, fail: st.fail }); };
    } });
  }
  const google = { script: { get run() { return chain({}); } } };
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    PAGE_BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) +
    '\nreturn { S: S, BOOT: BOOT, render: render,' +
    ' run: function (c, self) { return (function () { return eval(c); }).call(self); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  return { api, calls, html: () => nodes.view.innerHTML, last: name => calls.filter(c => c.fn === name).pop() };
}
/** Answer the page's last call to `fn` with what the server says to `who`. */
function answer(p, rt, who, fn) {
  const c = p.last(fn);
  const r = call(rt, who, fn, JSON.parse(JSON.stringify(c.args)));
  if (r.ok) c.ok(JSON.parse(JSON.stringify(r.value))); else c.fail({ message: r.error.message });
  return r;
}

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

/* ================================================================== */
section('L1  two active rows: the Division person sheet is the row it was opened from');
/* ================================================================== */
{
  // Kai Fern: row STG-09 EMT Phase 2 (first), row STG-10 Paramedic set to Phase 4 (second).
  const rt = world();
  const M = tab(rt, '01 TRAINEE MASTER'), H = hdr(M);
  M.grid.forEach((r, i) => { if (i > 3 && r[H.indexOf('EMPLOYEE ID')] === 'STG-10') r[H.indexOf('CURRENT PHASE')] = 'Phase 4'; });
  const sheetRow = id => M.grid.findIndex((r, i) => i > 3 && r[H.indexOf('EMPLOYEE ID')] === id) + 1;
  const R9 = sheetRow('STG-09'), R10 = sheetRow('STG-10');
  const boot = val(call(rt, DIV, 'refreshV1'), 'desk');
  const kai = boot.data.people.map((p, i) => Object.assign({ i: i }, p)).filter(p => p.name === 'Kai Fern');
  const e9 = kai.filter(p => p.level === 'EMT')[0] || {}, e10 = kai.filter(p => p.level === 'Paramedic')[0] || {};
  ok(kai.length === 2 && e9.masterRow === R9 && e10.masterRow === R10 && e10.phase4 === true && e9.phase4 === false,
     'the desk lists one entry per row, each with its master row (' + J(kai.map(p => [p.level, p.phase, p.masterRow])) + ')');
  ok((e10.rowNote || '').indexOf('below are row ' + R10 + '\'s.') >= 0 && (e9.rowNote || '').indexOf('below are row ' + R9 + '\'s.') >= 0,
     'each entry says which row it is ("Status, level, phase and officer below are row N\'s.")');

  const d10 = call(rt, DIV, 'personDetailV1', ['Kai Fern', R10, '']);
  const v10 = d10.ok ? d10.value : {};
  ok(d10.ok && v10.row === R10 && v10.phase4 === true && v10.releaseReady === !!e10.releaseReady &&
     J(v10.clearance) === J(e10.clearance),
     'opened from the Phase 4 row: Phase 4, release readiness and clearance are that row\'s' +
     (d10.ok ? ' (gaps ' + J((v10.clearance || {}).gaps) + ')' : ' (' + errOf(d10) + ')'));
  ok((v10.rowNote || '').indexOf('below are row ' + R10 + '\'s.') >= 0 && /active enrolments/.test(v10.caution || ''),
     'and the answer names the row under the caution');
  const d9 = call(rt, DIV, 'personDetailV1', ['Kai Fern', R9, '']);
  const v9 = d9.ok ? d9.value : {};
  ok(d9.ok && v9.row === R9 && v9.phase4 === false && v9.releaseReady === false &&
     ((v9.clearance || {}).gaps || []).some(g => /Still in Phase 2/.test(g)) && (v9.rowNote || '').indexOf('row ' + R9 + '\'s.') >= 0,
     'opened from the Phase 2 row: that row\'s clearance (' + J((v9.clearance || {}).gaps) + ')');
  // An older page sends no row: the first active row, and the answer says so.
  const d0 = call(rt, DIV, 'personDetailV1', ['Kai Fern']);
  ok(d0.ok && d0.value.row === R9 && (d0.value.rowNote || '').indexOf('row ' + R9 + '\'s.') >= 0,
     'no row sent (an older page): the first active row, named');
  // A row that is not one of the name's active rows is refused, not replaced by another row.
  const dx = call(rt, DIV, 'personDetailV1', ['Kai Fern', 5, '']);
  ok(!dx.ok && /is no longer one of the active rows named "Kai Fern"/.test(dx.error.message),
     'a row that is not one of the name\'s active rows: refused (' + errOf(dx).slice(0, 100) + ')');
  // A name on one active row: no row, no note (unchanged).
  const dj = val(call(rt, DIV, 'personDetailV1', ['Jamie Rivers', 99, '']), 'Jamie');
  ok(!('row' in dj) && !('rowNote' in dj) && dj.ambiguous === false, 'a name on one active row: the answer is as before');
  // An FTO still gets the notice only.
  const df = val(call(rt, PR.identityByKey('fto').email, 'personDetailV1', ['Kai Fern', R10, '']), 'FTO');
  ok(df.ambiguous === true && !df.clearance && !('row' in df), 'an FTO still gets the notice only');

  // The page: each entry asks for its own row and keeps its own answer.
  const p = bootPage(boot);
  p.api.run('openPerson(' + e10.i + ')');
  const c10 = p.last('personDetailV1');
  ok(!!c10 && J(c10.args) === J(['Kai Fern', R10, '']), 'the page asks for the opened row (' + J(c10 && c10.args) + ')');
  answer(p, rt, DIV, 'personDetailV1');
  const h10 = p.html();
  const hasNote = (h, n) => h.indexOf('below are row ' + n + '&#39;s.') >= 0 || h.indexOf('below are row ' + n + '\'s.') >= 0;
  ok(/Not ready for the truck yet/.test(h10) && !/Still in Phase 2/.test(h10) && hasNote(h10, R10),
     'the Phase 4 entry\'s sheet: its own clearance, and the row note in the caution');
  const other = p.api.BOOT.data.people[e9.i];
  ok(other.detailLoaded === false && other.phase4 === false && !other.clearance.gaps.length,
     'the other enrolment\'s entry is untouched by that answer');
  p.api.run('S.screen="main";render();openPerson(' + e9.i + ')');
  const c9 = p.last('personDetailV1');
  ok(!!c9 && J(c9.args) === J(['Kai Fern', R9, '']), 'the other entry asks for its own row (' + J(c9 && c9.args) + ')');
  answer(p, rt, DIV, 'personDetailV1');
  const h9 = p.html();
  ok(!/Not ready for the truck yet/.test(h9) && /Phase 2/.test(h9) && hasNote(h9, R9),
     'its sheet: no Phase 4 block, and its own row note');
  ok(p.api.BOOT.data.people[e10.i].phase4 === true, 'and the Phase 4 entry still reads Phase 4');
}

/* ---------------- 19 SKILL EVIDENCE LOG with the tracker's header, probe rows only ---------------- */
const EV_TAB = '19 SKILL EVIDENCE LOG';
const H19 = ['EVENT ID', 'TIMESTAMP', 'SHIFT DATE', 'TRAINEE', 'LEVEL AT EVENT', 'PHASE', 'FTO', 'SKILL ID', 'DOMAIN', 'SKILL',
  'CONTEXT', 'STAGE', 'OUTCOME', 'PROMPTING', 'CALL / SCENARIO REF', 'EVIDENCE NOTE', 'SOURCE FORM', 'SOURCE ROW',
  'VALIDATION RESULT', 'ATTESTATION', 'SOURCE FORM ID', 'SOURCE RESPONSE ID', 'WRITER VERSION', 'PERSON ID', 'ASSIGNMENT ID'];
const AT = (hh, mm, ss, ms) => new GE.RealDate(+GE.zonedToUtc(2026, 8, 17, hh, mm, ss || 0, GE.DEFAULT_TZ) + (ms || 0));
let evSeq = 0;
function evWorld() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: [] });
  const ev = tab(rt, EV_TAB);
  ev.grid = ev.grid.slice(0, 3).concat([H19.slice()]);
  return rt;
}
function write19(rt, o) {
  const r = Object.assign({ 'EVENT ID': 'STG-SE-' + (++evSeq), 'TRAINEE': 'Alex Bramble', 'FTO': 'Dana Whitlock',
    'CONTEXT': 'Skills lab', 'STAGE': 'P', 'OUTCOME': 'Successful', 'VALIDATION RESULT': 'ACCEPTED',
    'SOURCE FORM': 'SCEMS Skills Quick Log', 'SHIFT DATE': AT(0, 0, 0) }, o);
  const ev = tab(rt, EV_TAB);
  ev.grid.push(H19.map(h => (r[h] === undefined ? '' : r[h])));
  return ev.grid.length;
}
const evItems = rt => (val(call(rt, DIV, 'divisionInboxV1'), 'inbox').duplicateSubs || []).filter(d => d.tab === EV_TAB);
function evFlagged(rt, rid) {
  const rec = val(call(rt, DIV, 'recordV1', ['Alex Bramble']), 'record');
  const sec = rec.sections.filter(x => x.key === 'EVIDENCE')[0] || { current: [], earlier: [] };
  return sec.current.concat(sec.earlier).filter(x => x.possibleDuplicate &&
    (x.fields || []).some(f => /response id/i.test(f.label) && f.value === rid)).map(x => x.row).sort((a, b) => a - b);
}
const ofRid = (items, rid) => items.filter(d => d.dupKey.indexOf(rid) >= 0);

/* ================================================================== */
section('L2  one response, one skill: an undated row is raised; a blank SKILL ID does not split the skill');
/* ================================================================== */
{
  const CASES = [
    ['D two rows with no TIMESTAMP, their own EVENT IDs', 'R-D', rt => [
      write19(rt, { 'TIMESTAMP': '', 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-D' }),
      write19(rt, { 'TIMESTAMP': '', 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-D' })], true],
    ['E two identical rows with no TIMESTAMP and no EVENT ID', 'R-E', rt => [
      write19(rt, { 'EVENT ID': '', 'TIMESTAMP': '', 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-E' }),
      write19(rt, { 'EVENT ID': '', 'TIMESTAMP': '', 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-E' })], true],
    ['F one dated row and one undated', 'R-F', rt => [
      write19(rt, { 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-F' }),
      write19(rt, { 'TIMESTAMP': '', 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-F' })], true],
    ['I the same skill written an hour apart, SKILL ID blank on one write', 'R-I', rt => [
      write19(rt, { 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': '', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-I' }),
      write19(rt, { 'TIMESTAMP': AT(22, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': ' intubation ', 'SOURCE RESPONSE ID': 'R-I' })], true],
    // Controls, unchanged.
    ['A control: a double write ten minutes apart', 'R-A', rt => [
      write19(rt, { 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-A' }),
      write19(rt, { 'TIMESTAMP': AT(21, 10, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-A' })], true],
    ['B control: one EVENT ID on two rows', 'R-B', rt => [
      write19(rt, { 'EVENT ID': 'STG-SE-X', 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-B' }),
      write19(rt, { 'EVENT ID': 'STG-SE-X', 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-B' })], true],
    ['H control: one combined response, three skills milliseconds apart', 'R-H', rt => (
      ['SK-1', 'SK-2', 'SK-3'].forEach((k, i) => write19(rt, { 'TIMESTAMP': AT(21, 0, 0, i * 4), 'SKILL ID': k,
        'SKILL': 'Skill ' + k, 'SOURCE RESPONSE ID': 'R-H' })), []), false],
    ['H2 control: reps of one skill in one write, SKILL ID blank on every row', 'R-H2', rt => (
      [0, 3].forEach(ms => write19(rt, { 'TIMESTAMP': AT(21, 0, 0, ms), 'SKILL ID': '', 'SKILL': 'Intubation',
        'SOURCE RESPONSE ID': 'R-H2' })), []), false],
    ['C the 1 s window is unchanged (P64): a second write 400 ms later is not raised', 'R-C', rt => (
      [0, 400].forEach(ms => write19(rt, { 'TIMESTAMP': AT(21, 0, 0, ms), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation',
        'SOURCE RESPONSE ID': 'R-C' })), []), false]
  ];
  CASES.forEach(([what, rid, make, raised]) => {
    const rt = evWorld();
    const rows = make(rt).sort((a, b) => a - b);
    const items = ofRid(evItems(rt), rid);
    const flagged = evFlagged(rt, rid);
    if (raised) {
      ok(items.length === 1 && items[0].count === 2 && J(items[0].rows.slice().sort((a, b) => a - b)) === J(rows) &&
         J(flagged) === J(rows),
         what + ': one Settle item with both rows, both flagged on the record (' +
         J(items.map(d => [d.dupKey, d.count, d.rows])) + ' | flagged ' + J(flagged) + ')');
    } else {
      ok(items.length === 0 && flagged.length === 0, what + ': no Settle item, nothing flagged (' +
         J(items.map(d => [d.dupKey, d.count])) + ' | flagged ' + J(flagged) + ')');
    }
  });
  // Case I settles on its one key, and Settle stops raising it.
  {
    const rt = evWorld();
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': '', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-I' });
    write19(rt, { 'TIMESTAMP': AT(22, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-I' });
    const it = ofRid(evItems(rt), 'R-I')[0];
    const det = it ? call(rt, DIV, 'duplicatePairDetailV1', ['Alex Bramble', EV_TAB, it.dupKey]) : { ok: false, error: { message: 'no item' } };
    ok(det.ok && det.value.sides.length === 2, 'case I: the pair opens with both sides (' + (det.ok ? det.value.sides.length : errOf(det)) + ')');
    const st = it ? call(rt, DIV, 'settleDuplicateV1', ['Alex Bramble', EV_TAB, it.dupKey, 'BOTH_STAND', REASON, '', 'Skill logged'])
                  : { ok: false, error: { message: 'no item' } };
    ok(st.ok && ofRid(evItems(rt), 'R-I').length === 0 && evFlagged(rt, 'R-I').length === 0,
       'case I: settled once, off Settle and off the record flags (' + (st.ok ? st.value.message : errOf(st)) + ')');
  }
}

/* ================================================================== */
section('L3  another spreadsheet\'s combined response: every row of it is in the record');
/* ================================================================== */
{
  function obWorld() {
    const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
    PR.seedStaging(rt, { clock: T0, fixtures: ['other-book'] });
    tab(rt, EV_TAB).grid = tab(rt, EV_TAB).grid.slice(0, 3).concat([H19.slice()]);
    const st = rt.state(), other = st.books[st.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS];
    const sd = { sheetId: 7102, name: EV_TAB, grid: [['STAGING - invented data. Not a personnel record.'], [], [], H19.slice()],
      maxRows: 1000, maxCols: 30, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} };
    other.sheets.push(sd);
    return { rt, other: sd };
  }
  function rowOf(o) {
    const r = Object.assign({ 'TRAINEE': 'Alex Bramble', 'FTO': 'Dana Whitlock', 'CONTEXT': 'Skills lab', 'STAGE': 'P',
      'OUTCOME': 'Successful', 'VALIDATION RESULT': 'ACCEPTED', 'SOURCE FORM': 'SCEMS Skills Quick Log', 'SHIFT DATE': AT(0, 0, 0) }, o);
    return H19.map(h => (r[h] === undefined ? '' : r[h]));
  }
  const CMB = [['IV access', 'SK-1'], ['Intubation', 'SK-2'], ['Tourniquet', 'SK-6']].map((x, i) => ({
    'EVENT ID': 'STG-SE-OB-' + i, 'TIMESTAMP': AT(21, 0, 0, i * 4), 'SKILL': x[0], 'SKILL ID': x[1], 'SOURCE RESPONSE ID': 'STG-OB-CMB' }));
  function recordRows(rt, rid) {
    const rec = val(call(rt, DIV, 'recordV1', ['Alex Bramble']), 'record');
    const sec = rec.sections.filter(x => x.key === 'EVIDENCE')[0] || { current: [], earlier: [] };
    return sec.current.concat(sec.earlier).filter(x => (x.fields || []).some(f => /response id/i.test(f.label) && f.value === rid));
  }
  {
    // Three rows of one response, kept only in the other spreadsheet.
    const { rt, other } = obWorld();
    CMB.forEach(o => other.grid.push(rowOf(o)));
    const got = recordRows(rt, 'STG-OB-CMB');
    ok(got.length === 3 && J(got.map(x => x.group).sort()) === J(['IV access', 'Intubation', 'Tourniquet']) &&
       got.every(x => !!x.book),
       'three rows of one response in the other book: all three in the record (' + J(got.map(x => [x.group, x.book ? 'other' : 'here'])) + ')');
    const rep = call(rt, DIV, 'traineeReportHtmlV1', ['Alex Bramble']);
    const html = rep.ok ? String(rep.value.html || rep.value) : '';
    ok(rep.ok && ['IV access', 'Intubation', 'Tourniquet'].every(k => html.indexOf(k) >= 0),
       'and in the printable report' + (rep.ok ? '' : ' (' + errOf(rep) + ')'));
  }
  {
    // This book holds the response's IV access row (same EVENT ID): only that one is left out of the other book.
    const { rt, other } = obWorld();
    tab(rt, EV_TAB).grid.push(rowOf(CMB[0]));
    CMB.forEach(o => other.grid.push(rowOf(o)));
    const got = recordRows(rt, 'STG-OB-CMB');
    ok(got.length === 3 && got.filter(x => x.group === 'IV access').length === 1 &&
       got.filter(x => x.group === 'IV access')[0].row > 0,
       'this book has one row of the response: that row once (this book\'s), the other two from the other book (' +
       J(got.map(x => [x.group, x.row > 0 ? 'here' : 'other'])) + ')');
  }
  {
    // A copy of this book's whole response in the other book adds nothing.
    const { rt, other } = obWorld();
    CMB.forEach(o => { tab(rt, EV_TAB).grid.push(rowOf(o)); other.grid.push(rowOf(o)); });
    const got = recordRows(rt, 'STG-OB-CMB');
    ok(got.length === 3 && got.every(x => x.row > 0), 'a copy of this book\'s response in the other book adds nothing (' +
       J(got.map(x => [x.group, x.row > 0 ? 'here' : 'other'])) + ')');
  }
  {
    // Reps of one skill in one response in the other book: each its own EVENT ID, each shown.
    const { rt, other } = obWorld();
    [0, 3].forEach((ms, i) => other.grid.push(rowOf({ 'EVENT ID': 'STG-SE-OB-R' + i, 'TIMESTAMP': AT(21, 30, 0, ms),
      'SKILL': 'IV access', 'SKILL ID': 'SK-1', 'SOURCE RESPONSE ID': 'STG-OB-REPS' })));
    ok(recordRows(rt, 'STG-OB-REPS').length === 2, 'two reps of one skill of one response in the other book: both shown');
  }
}

/* ================================================================== */
section('N2  Settle for a name on two active rows: the caution, and no settle buttons');
/* ================================================================== */
{
  const rt = world();
  const CAUTION_RE = /active enrolments on 01 TRAINEE MASTER share this name/;
  const inbox = val(call(rt, DIV, 'divisionInboxV1'), 'inbox');
  const subs = inbox.duplicateSubs || [];
  const ki = subs.findIndex(d => d.trainee === 'Kai Fern');
  const ai = subs.findIndex(d => d.trainee === 'Alex Bramble');
  const kai = subs[ki] || {}, alex = subs[ai] || {};
  ok(ki >= 0 && kai.ambiguous === true && CAUTION_RE.test(kai.caution || ''),
     'the Settle item for Kai Fern carries the caution (' + J(Object.keys(kai)) + ')');
  ok(ai >= 0 && !('ambiguous' in alex) && !('caution' in alex), 'an item for a name on one active row is as before');
  const det = call(rt, DIV, 'duplicatePairDetailV1', [kai.trainee, kai.tab, kai.dupKey]);
  ok(det.ok && det.value.ambiguous === true && CAUTION_RE.test(det.value.caution || '') && det.value.sides.length === 2,
     'and so does its pair detail' + (det.ok ? '' : ' (' + errOf(det) + ')'));
  const detA = val(call(rt, DIV, 'duplicatePairDetailV1', [alex.trainee, alex.tab, alex.dupKey]), 'Alex pair');
  ok(!('ambiguous' in detA) && !('caution' in detA), 'control: Alex Bramble\'s pair detail has no caution');

  const boot = val(call(rt, DIV, 'refreshV1'), 'desk');
  const p = bootPage(boot);
  p.api.run('BOOT.data.duplicateSubs = ' + J(subs) + '; BOOT.data.inboxLoaded = true; S.divTab = "inbox"; render();');
  ok(/two people, one name/.test(p.html()), 'the Settle picker marks the item "two people, one name"');
  p.api.run('openSettle(' + ki + ')');
  answer(p, rt, DIV, 'duplicatePairDetailV1');
  const h = p.html();
  ok(/data-k1="caution"/.test(h) && /Two people, one name/.test(h) && /Not offered/.test(h),
     'the pair screen shows the caution and says settling is not offered');
  ok(!/id="sbBoth"/.test(h) && !/id="sbKeep"/.test(h) && !/id="sbNot"/.test(h) && !/settleWhy/.test(h) &&
     !/Mark this row as the one that stands/.test(h), 'and offers no reason box and no settle buttons');
  p.api.run('S.screen="main";render();openSettle(' + ai + ')');
  answer(p, rt, DIV, 'duplicatePairDetailV1');
  const ha = p.html();
  ok(!/data-k1="caution"/.test(ha) && /id="sbBoth"/.test(ha) && /settleWhy/.test(ha),
     'control: Alex Bramble\'s pair still offers the reason box and the buttons');
}

/* ================================================================== */
section('N3  a failed form lookup is remembered for ten minutes, not retried on every load');
/* ================================================================== */
{
  // FormApp.openById, answered by the test (synthetic forms only).
  let formMode = null, opens = 0;
  const FAKE_OPEN = function () {
    opens++;
    if (formMode === 'unreadable') throw new Error('Synthetic: no access to this form.');
    const items = formMode === 'readable' ? [{ title: 'Trainee', id: 'entry.111' }] : [];
    return {
      getPublishedUrl: () => (formMode === 'readable' ? 'https://forms.example.invalid/d/e/SYN/viewform' : ''),
      getItems: () => items.map(it => ({ getTitle: () => it.title, getType: () => 'TEXT',
        asTextItem: () => ({ createResponse: v => ({ id: it.id, v: v }) }) })),
      createResponse: () => ({ withItemResponse: x => ({ toPrefilledUrl: () =>
        'https://forms.example.invalid/viewform?usp=pp_url&' + x.id + '=' + x.v }) })
    };
  };
  const realCreate = GE.createServices;
  GE.createServices = function () {
    const b = realCreate.apply(this, arguments);
    const realForm = b.services.FormApp || {};
    b.services.FormApp = new Proxy(realForm, { get(t, k) { return (formMode && k === 'openById') ? FAKE_OPEN : t[k]; } });
    return b;
  };
  const TRAINEE = PR.identityByKey('trainee').email;
  const MDIR = PR.identityByKey('medical').email;
  let min = 0;
  function formWorld() {
    min = 0;
    const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
    PR.seedStaging(rt, { clock: T0, fixtures: [] });
    rt.state().scriptProperties.PORTAL_FORM_LINKS = 'ON';
    return rt;
  }
  function later(rt, m) { min += m; rt.setClock(new GE.RealDate(Date.parse(T0) + min * 60000).toISOString()); }
  function loads(rt, who, n) {
    const per = [];
    for (let i = 0; i < n; i++) { const o = opens; val(call(rt, who, 'refreshV1'), 'load'); per.push(opens - o); }
    return per;
  }
  const formProps = rt => Object.keys(rt.state().scriptProperties).filter(k => /^PORTAL_FORM_(URL|FIELDS)_/.test(k));
  try {
    ['unreadable', 'noitems'].forEach(mode => {
      formMode = mode;
      const rt = formWorld();
      const first = loads(rt, TRAINEE, 3);
      ok(first[0] > 0 && first[1] === 0 && first[2] === 0,
         mode + ': the first load opens the forms, the next two within ten minutes do not (' + J(first) + ')');
      ok(formProps(rt).length === 0, mode + ': nothing is written to script properties (' + J(formProps(rt)) + ')');
      // The Medical Director's screen links forms of its own: those are looked at once, then remembered too.
      const md = loads(rt, MDIR, 2);
      ok(md[1] === 0, mode + ': another person\'s screen opens only forms not yet looked at, and not again on its next load (' +
         J(md) + ')');
      later(rt, 11);
      const after = loads(rt, TRAINEE, 2);
      ok(after[0] === first[0] && after[1] === 0, mode + ': eleven minutes later they are looked at again, once (' + J(after) + ')');
      // warmFormCache looks again whatever is remembered.
      const o = opens;
      const w = rt.editorRun(PR.OWNER, 'warmFormCache', []);
      ok(!w.error && opens > o, mode + ': warmFormCache opens the forms regardless (' + (opens - o) + ' opens)');
      // clearFormCache forgets the failures too.
      rt.editorRun(PR.OWNER, 'clearFormCache', []);
      const cleared = loads(rt, TRAINEE, 1);
      ok(cleared[0] === first[0], mode + ': after clearFormCache the next load looks again (' + J(cleared) + ')');
    });
    // A form that becomes readable: found once the ten minutes are up, then kept in script properties.
    formMode = 'unreadable';
    const rt = formWorld();
    loads(rt, TRAINEE, 1);
    formMode = 'readable';
    const still = loads(rt, TRAINEE, 1);
    ok(still[0] === 0 && formProps(rt).length === 0, 'readable again within ten minutes: not yet looked at (' + J(still) + ')');
    later(rt, 11);
    const found = loads(rt, TRAINEE, 1);
    const keys = formProps(rt);
    ok(found[0] > 0 && keys.some(k => /^PORTAL_FORM_URL_/.test(k)) && keys.some(k => /^PORTAL_FORM_FIELDS_/.test(k)),
       'after the ten minutes it is read, and the URL and ids go to script properties as before (' + J(keys) + ')');
    const next = loads(rt, TRAINEE, 1);
    ok(next[0] === 0, 'and the next load opens nothing (' + J(next) + ')');
  } finally {
    formMode = null;
    GE.createServices = realCreate;
  }
}

/* ================================================================== */
section('N1  a whole response written twice: one Settle item listing its skills, settled once');
/* ================================================================== */
{
  const SK = [['SK-1', 'IV access'], ['SK-2', 'Intubation'], ['SK-3', 'Tourniquet']];
  const asc = a => a.slice().sort((x, y) => x - y);
  /** Three skills of response `rid` written at 21:00 and again at 22:00 (one batch each). */
  function twice(rt, rid) {
    const w1 = SK.map(([id, nm], i) => write19(rt, { 'TIMESTAMP': AT(21, 0, 0, i * 4), 'SKILL ID': id, 'SKILL': nm, 'SOURCE RESPONSE ID': rid }));
    const w2 = SK.map(([id, nm], i) => write19(rt, { 'TIMESTAMP': AT(22, 0, 0, i * 4), 'SKILL ID': id, 'SKILL': nm, 'SOURCE RESPONSE ID': rid }));
    return { w1, w2 };
  }
  function settlements(rt) {
    const sh = tab(rt, 'PORTAL SETTLEMENTS');
    if (!sh) return [];
    const h = hdr(sh);
    return sh.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null))
      .map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; });
  }
  const audits = rt => book(rt).sheets.reduce((n, sh) => n + sh.grid.filter(r => r && r[1] === 'DUPLICATE SETTLED').length, 0);
  // JI3: the page sends the skill keys it showed (the item's keys as Settle lists it now; [] once it is gone).
  const shownKeys = (rt, key) => ((evItems(rt).filter(d => d.dupKey === key)[0] || {}).keys || []);
  const settle = (rt, key, dec, keep) => call(rt, DIV, 'settleDuplicateV1', ['Alex Bramble', EV_TAB, key, dec, REASON, keep == null ? '' : String(keep), 'Skill logged',
    shownKeys(rt, key)]);

  // The item and its pair detail.
  {
    const rt = evWorld();
    const { w1, w2 } = twice(rt, 'R-N1');
    const items = ofRid(evItems(rt), 'R-N1');
    const it = items[0] || {};
    ok(items.length === 1 && it.dupKey === 'RESP:R-N1' && it.count === 6 && J(asc(it.rows)) === J(asc(w1.concat(w2))) &&
       /the SAME form response, written twice/.test(it.why),
       'one Settle item for the response, with all six rows (' + J(items.map(d => [d.dupKey, d.count, d.rows])) + ')');
    ok(Array.isArray(it.keys) && it.keys.length === 3 && it.keys.every(k => k.indexOf('ID:R-N1|') === 0) &&
       J((it.skills || []).slice().sort()) === J(SK.map(x => x[1]).sort()) && SK.every(x => it.group.indexOf(x[1]) >= 0),
       'it lists the three skills written twice, one key each (' + J([it.keys, it.skills, it.group]) + ')');
    ok(J(evFlagged(rt, 'R-N1')) === J(asc(w1.concat(w2))), 'the record flags all six rows, as before');
    const det = call(rt, DIV, 'duplicatePairDetailV1', ['Alex Bramble', EV_TAB, it.dupKey]);
    ok(det.ok && det.value.sides.length === 6 && J(det.value.keys.slice().sort()) === J(it.keys.slice().sort()) &&
       det.value.skills.length === 3 && det.value.dupKey === 'RESP:R-N1',
       'the pair detail opens with the six rows and the three keys' + (det.ok ? '' : ' (' + errOf(det) + ')'));

    const boot = val(call(rt, DIV, 'refreshV1'), 'desk');
    const p = bootPage(boot);
    const subs = val(call(rt, DIV, 'divisionInboxV1'), 'inbox').duplicateSubs || [];
    const i = subs.findIndex(d => d.dupKey === 'RESP:R-N1');
    p.api.run('BOOT.data.duplicateSubs = ' + J(subs) + '; BOOT.data.inboxLoaded = true; S.divTab = "inbox"; render();');
    ok(/one response, 3 skills/.test(p.html()), 'the Settle picker says "one response, 3 skills"');
    if (i >= 0) { p.api.run('openSettle(' + i + ')'); answer(p, rt, DIV, 'duplicatePairDetailV1'); }
    const h = i >= 0 ? p.html() : '';
    ok(/data-settle="response"/.test(h) && /One response, 3 skills/.test(h) && /One judgment settles all of them/.test(h) &&
       /id="sbBoth"/.test(h) && /id="sbKeep"/.test(h) && /id="sbNot"/.test(h),
       'the pair screen says one judgment settles all three skills, and offers the three decisions');
  }

  // "This one stands": one PORTAL SETTLEMENTS row per skill, the marked row's write kept.
  {
    const rt = evWorld();
    const { w1, w2 } = twice(rt, 'R-N1');
    const a0 = audits(rt);
    const st = settle(rt, 'RESP:R-N1', 'KEEP_ROW', w2[1]);
    const rows = settlements(rt);
    const byKey = {};
    rows.forEach(r => { byKey[r['DUP KEY']] = r; });
    const keyOf = i => 'ID:R-N1|' + SK[i][0].toLowerCase();
    ok(st.ok && /3 skills/.test(st.value.message), 'KEEP_ROW on a second-write row is recorded (' + (st.ok ? st.value.message : errOf(st)) + ')');
    ok(rows.length === 3 && SK.every((x, i) => byKey[keyOf(i)] && String(byKey[keyOf(i)]['KEEP ROW']) === String(w2[i])) &&
       rows.every(r => r['DECISION'] === 'KEEP_ROW' && r['TRAINEE'] === 'Alex Bramble' && r['TAB'] === EV_TAB && r['REASON'] === REASON) &&
       rows.every(r => +r['WHEN'] === +rows[0]['WHEN']),
       'three PORTAL SETTLEMENTS rows, one per skill key, each keeping that skill\'s row of the second write (' +
       J(rows.map(r => [r['DUP KEY'], r['KEEP ROW'], r['DECISION']])) + ')');
    ok(audits(rt) === a0 + 1, 'one audit row for the one judgment (' + (audits(rt) - a0) + ')');
    ok(ofRid(evItems(rt), 'R-N1').length === 0 && evFlagged(rt, 'R-N1').length === 0, 'off Settle, and the record no longer flags it');
    const again = settle(rt, 'RESP:R-N1', 'BOTH_STAND');
    ok(again.ok && /Already settled/.test(again.value.message) && settlements(rt).length === 3,
       'settling it again writes nothing (' + (again.ok ? again.value.message : errOf(again)) + ')');
    const wrong = (() => { const r2 = evWorld(); twice(r2, 'R-N1'); const b0 = bookSnap(r2);
      const r = settle(r2, 'RESP:R-N1', 'KEEP_ROW', 2); return [r, bookSnap(r2) === b0]; })();
    ok(!wrong[0].ok && /Pick which row/.test(wrong[0].error.message) && wrong[1],
       'KEEP_ROW naming a row that is not of this response is refused, nothing written (' + errOf(wrong[0]) + ')');
  }

  // "Both stand", after one of its skills was settled on its own key.
  {
    const rt = evWorld();
    twice(rt, 'R-N1');
    const one = settle(rt, 'ID:R-N1|sk-2', 'NOT_A_CONFLICT');
    const items = ofRid(evItems(rt), 'R-N1');
    ok(one.ok && items.length === 1 && items[0].dupKey === 'RESP:R-N1' && items[0].count === 4 && items[0].keys.length === 2 &&
       items[0].keys.indexOf('ID:R-N1|sk-2') < 0,
       'one skill settled on its own key: the item lists the other two (' + J(items.map(d => [d.dupKey, d.count, d.keys])) + ')');
    const st = settle(rt, 'RESP:R-N1', 'BOTH_STAND');
    const rows = settlements(rt);
    ok(st.ok && rows.length === 3 && J(rows.map(r => r['DUP KEY']).sort()) === J(['ID:R-N1|sk-1', 'ID:R-N1|sk-2', 'ID:R-N1|sk-3']) &&
       rows.filter(r => r['DECISION'] === 'BOTH_STAND').length === 2 && rows.every(r => r['KEEP ROW'] === ''),
       'Both stand writes the two open keys only (' + J(rows.map(r => [r['DUP KEY'], r['DECISION']])) + ')');
    ok(ofRid(evItems(rt), 'R-N1').length === 0 && evFlagged(rt, 'R-N1').length === 0, 'and the response is off Settle and off the record flags');
  }

  // Controls and refusals.
  {
    const rt = evWorld();
    const a = write19(rt, { 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-ONE' });
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 5), 'SKILL ID': 'SK-3', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'R-ONE' });
    const b = write19(rt, { 'TIMESTAMP': AT(21, 10, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-ONE' });
    const items = ofRid(evItems(rt), 'R-ONE');
    ok(items.length === 1 && items[0].dupKey.indexOf('ID:R-ONE|') === 0 && !('keys' in items[0]) && items[0].count === 2 &&
       J(asc(items[0].rows)) === J([a, b]),
       'control: one skill of a response written twice stays its own item on its own key (' + J(items.map(d => [d.dupKey, d.count])) + ')');
  }
  {
    const rt = evWorld();
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-UND' });
    const u = write19(rt, { 'TIMESTAMP': '', 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-UND' });
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-UND' });
    write19(rt, { 'TIMESTAMP': AT(22, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-UND' });
    const it = ofRid(evItems(rt), 'R-UND')[0] || {};
    ok(it.dupKey === 'RESP:R-UND' && (it.keys || []).length === 2, 'a response with an undated row: one item, two skills (' + J([it.dupKey, it.keys]) + ')');
    const b0 = bookSnap(rt);
    const r = settle(rt, 'RESP:R-UND', 'KEEP_ROW', u);
    ok(!r.ok && /no TIMESTAMP/.test(r.error.message) && bookSnap(rt) === b0,
       'KEEP_ROW is refused when a row has no TIMESTAMP (the writes cannot be told apart), nothing written (' + errOf(r) + ')');
    const both = settle(rt, 'RESP:R-UND', 'BOTH_STAND');
    ok(both.ok && settlements(rt).length === 2 && ofRid(evItems(rt), 'R-UND').length === 0,
       'Both stand still settles it (' + (both.ok ? both.value.message : errOf(both)) + ')');
  }
  {
    const rt = evWorld();
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-GAP' });
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-GAP' });
    const lone = write19(rt, { 'TIMESTAMP': AT(22, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-GAP' });
    write19(rt, { 'TIMESTAMP': AT(23, 0, 0), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-GAP' });
    const b0 = bookSnap(rt);
    const r = settle(rt, 'RESP:R-GAP', 'KEEP_ROW', lone);
    ok(!r.ok && /no row on this book for 1 of the skills/.test(r.error.message) && bookSnap(rt) === b0,
       'KEEP_ROW is refused when the marked row\'s write has no row of another doubled skill, nothing written (' + errOf(r) + ')');
  }
  {
    const rt = evWorld();
    const r = settle(rt, 'RESP:R-NONE', 'BOTH_STAND');
    ok(!r.ok && /no longer flagged/.test(r.error.message) && !tab(rt, 'PORTAL SETTLEMENTS'),
       'an invented response key is refused, nothing written (' + errOf(r) + ')');
  }
  refusesK1(world(), 'settleDuplicateV1', ['Kai Fern', EV_TAB, 'RESP:R-K', 'BOTH_STAND', REASON, '', 'Skill logged'],
            'settling a whole response for a name on two active rows');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
