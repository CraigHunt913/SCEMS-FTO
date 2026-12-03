// Field Training (portal) - the review of 0e6d023..52ea9dc (identity, Settle,
// merge, intake): the fixes made on the joint branch.
//
//   JI1   "This one stands" on a whole response written twice: when the
//         marked write cannot be separated from the other (a copy pasted
//         with the same EVENT IDs and TIMESTAMPs) it is refused with nothing
//         written; otherwise exactly the marked write's rows are recorded.
//
// Every person, id and word is invented (@staging.invalid). Runs on the
// modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs (a child process
// per build).
//
//   node test/portal-joint-ident.test.js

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
const PAGE = BUILD === 'onefile'
  ? new Function(fs.readFileSync(ONE, 'utf8') + '\nreturn PORTAL_PAGE_HTML;')()
  : fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8');

const T0 = '2026-08-19T10:00:00-04:00';
const DIV = PR.identityByKey('division').email;
const REASON = 'Synthetic probe: program requirements reviewed with the officer.';

/* ---------------- the staging book ---------------- */
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function tab(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function hdr(sh) { return (sh.grid[3] || []).map(h => String(h == null ? '' : h).trim().toUpperCase()); }
function bookSnap(rt) { return JSON.stringify(book(rt).sheets.map(s => [s.name, s.grid])); }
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
  return { api, calls, alerts, nodes, html: () => nodes.view.innerHTML, last: name => calls.filter(c => c.fn === name).pop() };
}
/** Answer the page's last call to `fn` with what the server says to `who`. */
function answer(p, rt, who, fn) {
  const c = p.last(fn);
  const r = call(rt, who, fn, JSON.parse(JSON.stringify(c.args)));
  if (r.ok) c.ok(JSON.parse(JSON.stringify(r.value))); else c.fail({ message: r.error.message });
  return r;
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
function settlements(rt) {
  const sh = tab(rt, 'PORTAL SETTLEMENTS');
  if (!sh) return [];
  const h = hdr(sh);
  return sh.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null))
    .map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; });
}
const keepRows = rt => settlements(rt).map(r => [r['DUP KEY'], String(r['KEEP ROW'])]).sort();
const settle = (rt, key, dec, keep, extra) => call(rt, DIV, 'settleDuplicateV1',
  ['Alex Bramble', EV_TAB, key, dec, REASON, keep == null ? '' : String(keep), 'Skill logged'].concat(extra || []));

/* ================================================================== */
section('JI1  "This one stands" records exactly the marked write, or is refused');
/* ================================================================== */
{
  const CANNOT = 'These writes cannot be told apart. Pick Both stand or Not a conflict.';
  /** Response R-CP (IV access SK-1, Intubation SK-2) and a copy pasted by
   *  hand: the same EVENT IDs and TIMESTAMPs, OUTCOME corrected. */
  function pasted(rt) {
    const a = write19(rt, { 'EVENT ID': 'STG-SE-CP1', 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-CP' });
    const b = write19(rt, { 'EVENT ID': 'STG-SE-CP2', 'TIMESTAMP': AT(21, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-CP' });
    const c = write19(rt, { 'EVENT ID': 'STG-SE-CP1', 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'OUTCOME': 'Unsuccessful', 'SOURCE RESPONSE ID': 'R-CP' });
    const d = write19(rt, { 'EVENT ID': 'STG-SE-CP2', 'TIMESTAMP': AT(21, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'OUTCOME': 'Unsuccessful', 'SOURCE RESPONSE ID': 'R-CP' });
    return [a, b, c, d];
  }
  {
    const rt = evWorld();
    const rows = pasted(rt);
    const it = ofRid(evItems(rt), 'R-CP')[0] || {};
    ok(it.dupKey === 'RESP:R-CP' && it.count === 4 && (it.keys || []).length === 2,
       'the pasted copy is one Settle item for the response, four rows, two skills (' + J([it.dupKey, it.count, it.keys]) + ')');
    rows.forEach(r => {
      const b0 = bookSnap(rt);
      const st = settle(rt, 'RESP:R-CP', 'KEEP_ROW', r);
      ok(!st.ok && st.error.message === CANNOT && bookSnap(rt) === b0,
         'marking row ' + r + ': refused, the writes cannot be told apart, nothing written (' + errOf(st) + ')');
    });
    ok(ofRid(evItems(rt), 'R-CP').length === 1 && J(evFlagged(rt, 'R-CP')) === J(rows.slice().sort((x, y) => x - y)),
       'the item stays on Settle and the four rows stay flagged');
    const both = settle(rt, 'RESP:R-CP', 'BOTH_STAND');
    ok(both.ok && settlements(rt).length === 2 && ofRid(evItems(rt), 'R-CP').length === 0,
       'Both stand still settles it (' + (both.ok ? both.value.message : errOf(both)) + ')');
  }
  {
    // Only one skill pasted with its EVENT ID: one key, settled on its own key as before.
    const rt = evWorld();
    const a = write19(rt, { 'EVENT ID': 'STG-SE-P1', 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-P1' });
    write19(rt, { 'EVENT ID': 'STG-SE-P2', 'TIMESTAMP': AT(21, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-P1' });
    const c = write19(rt, { 'EVENT ID': 'STG-SE-P1', 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-P1' });
    const it = ofRid(evItems(rt), 'R-P1')[0] || {};
    const st = settle(rt, it.dupKey, 'KEEP_ROW', c);
    ok(String(it.dupKey).indexOf('ID:R-P1|') === 0 && st.ok && J(keepRows(rt)) === J([[it.dupKey, String(c)]]),
       'control: one skill copied - its own item, and KEEP ROW is the marked row (' + J([it.dupKey, keepRows(rt), a]) + ')');
  }
  {
    // The same two writes five seconds apart: told apart by time, the marked write is recorded.
    [[0, 'first'], [1, 'second']].forEach(([pick, what]) => {
      const rt = evWorld();
      const w1 = [write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-5S' }),
                  write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-5S' })];
      const w2 = [write19(rt, { 'TIMESTAMP': AT(21, 0, 5, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-5S' }),
                  write19(rt, { 'TIMESTAMP': AT(21, 0, 5, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-5S' })];
      const w = pick ? w2 : w1;
      const st = settle(rt, 'RESP:R-5S', 'KEEP_ROW', w[1]);
      ok(st.ok && J(keepRows(rt)) === J([['ID:R-5S|sk-1', String(w[0])], ['ID:R-5S|sk-2', String(w[1])]]),
         'control: writes 5 s apart, a row of the ' + what + ' write marked - exactly that write\'s rows recorded (' + J(keepRows(rt)) + ')');
    });
  }
  {
    // A pasted copy of the first write plus a later write an hour on: the later write can stand on its own;
    // a row of the first write (or its copy) cannot.
    const rt = evWorld();
    const [a, b, c, d] = pasted(rt);
    const e = write19(rt, { 'TIMESTAMP': AT(22, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-CP' });
    const f = write19(rt, { 'TIMESTAMP': AT(22, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-CP' });
    const b0 = bookSnap(rt);
    const no = settle(rt, 'RESP:R-CP', 'KEEP_ROW', c);
    ok(!no.ok && no.error.message === CANNOT && bookSnap(rt) === b0, 'with a third write: marking the pasted copy is still refused (' + errOf(no) + ')');
    const yes = settle(rt, 'RESP:R-CP', 'KEEP_ROW', f);
    ok(yes.ok && J(keepRows(rt)) === J([['ID:R-CP|sk-1', String(e)], ['ID:R-CP|sk-2', String(f)]]),
       'and marking the hour-later write records exactly its rows (' + J([keepRows(rt), a, b, d]) + ')');
  }
  {
    // Reps of a skill in the marked write (own EVENT IDs, one batch): the marked row stands for its skill.
    const rt = evWorld();
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-RP' });
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 3), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-RP' });
    const r1 = write19(rt, { 'TIMESTAMP': AT(22, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-RP' });
    const r2 = write19(rt, { 'TIMESTAMP': AT(22, 0, 0, 3), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-RP' });
    const r3 = write19(rt, { 'TIMESTAMP': AT(22, 0, 0, 6), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-RP' });
    const st = settle(rt, 'RESP:R-RP', 'KEEP_ROW', r2);
    ok(st.ok && J(keepRows(rt)) === J([['ID:R-RP|sk-1', String(r2)], ['ID:R-RP|sk-2', String(r3)]]),
       'control: reps of one skill in the marked write - the marked rep stands for its skill, the other skill\'s row of that write for it (' +
       J([keepRows(rt), r1]) + ')');
  }
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
