// Field Training (portal) - the review of 0e6d023..52ea9dc (identity, Settle,
// merge, intake): the fixes made on the joint branch.
//
//   JI1   "This one stands" on a whole response written twice: when the
//         marked write cannot be separated from the other (a copy pasted
//         with the same EVENT IDs and TIMESTAMPs) it is refused with nothing
//         written; otherwise exactly the marked write's rows are recorded.
//   JI2   another spreadsheet's 19 SKILL EVIDENCE LOG rows are already here
//         when this book has a row with the same response id and item (SKILL
//         ID, else the skill's name) - not EVENT ID: a second tracker's own
//         write of the same response is shown once, unflagged, off Settle;
//         rows only the other book has are all shown; the merge plan agrees.
//   JI3   a grouped settlement covers only the skills the page showed: the
//         page sends them; a skill doubled since is refused ("This item has
//         changed since you opened it"), one settled since is skipped; an
//         older page that sends none is told to reload. Nothing is written
//         on a refusal.
//   JI4   two active rows of one name kept only in a listed other book: each
//         desk entry carries that row's number in its own book (not -1), the
//         person sheet and its row note are that row's, and the page keeps
//         each answer on its own entry; the printable report names the row.
//   JI5   01 TRAINEE MASTER or 22 FTO ROSTER present but with no name header
//         on row 4 (the title rows deleted so the header moved to row 1, or
//         the tab cleared): NOT_A_TRACKER for every role, naming the tab and
//         the row, no payload, mayWrite false, every write refused with
//         nothing changed; pointAtProductionReadOnly refuses it, START and
//         productionReadinessCheck say so. A header-only master is still
//         read (an empty list), and so is a header in other case and spacing.
//   JI6   the Trainee Handover Card's response tab (by header: 'Trainee you
//         are covering' and 'Reason', no tracker class) is left out of the
//         waiting count and listed on its own line, each response paired with
//         a 93 ACCESS LOG HANDOVER CARD row by the tracker's rule (1 minute
//         before to 15 after, nearest first, one to one).
//   JI7   two writes a little over a second apart, each spread over a few
//         milliseconds, chain into one time cluster: "This one stands" is
//         refused when a skill's rows in the marked cluster count as more
//         than one write (responseWritesV1_), never recording the other
//         write's row.
//   JI8   another book's 19 row whose response and skill are here, with the
//         SKILL ID blank on one side: already here by the skill's name (the
//         rule the record keys the skill by), so it is shown once, unflagged,
//         off Settle, and the merge plan calls it present.
//   JI9   after "This item has changed since you opened it" (or the old-page
//         "Reload the page" refusal) the Settle screen reads the pair again,
//         keeping the typed reason, so the next press covers what it shows;
//         the JI1 refusal ends "Nothing was written."
//   JI10  a listed book's 01 TRAINEE MASTER with no column that lines up
//         with this book's status column (the second tracker says 'Set
//         Status' where this one says 'Program status') is left out, and
//         every screen says so: its rows read as active before, so a trainee
//         it shows as cleared was an active trainee here. This book's own
//         master is read as before; a book whose status column does line up
//         is read as before.
//   JI11  the SKILL ID key of that index is normalised as the duplicate rule
//         keys it (responseItemOfV1_: inner whitespace, NBSP included, to one
//         space, trimmed, lower case): 'SK 1' here and 'SK  1' or 'SK'+NBSP+'1'
//         in the other book are one item, shown once, off Settle, present in
//         the plan.
//   JI12  another book's master is also left out when it keeps a column
//         this portal knows as the status column ('Set Status', 'Program
//         status' in any spelling HEADER_ALIASES_BY_TAB_V1 maps) that does
//         not line up with a column status is read from here - an empty
//         'Program status' beside the real 'Set Status' no longer lets every
//         row read as active.
//   JI13  a book with both SET STATUS and 'Program status' reads another
//         book's master lined up with either (every column pickV1_ reads
//         status from), not only the first.
//   JI14  the left-out master's line ends with what the owner does (rename
//         that book's existing status column to this book's label - not add
//         one - or take it out of PORTAL_OTHER_SPREADSHEET_IDS), with no file
//         id or personnel value; the printable report's refusal for a name on
//         no master here adds the left-out lines ("Not searched: ...").
//   JI15  an open urgent concern (rule U) for a name on no trainee master -
//         not this book's in any status, not a listed book's that was read,
//         not the archive - is listed read only on the Division's Decide tab
//         with its date and its own row; the Medical Director's list is as
//         before; nothing is written.
//   JI16  the Decide tab's count and its "Nothing waiting" headline take
//         the JI15 list into account: counted when 04 was read, "No sign-off
//         waiting" over listed concerns, "Not known" when 04 could not be read.
//   JI17  another book's master is also left out when a row-4 label that
//         lines up with nothing here reads as a status (NFKC letters and
//         digits STATUS, or holding PROGRAMSTATUS or SETSTATUS): 'Status',
//         'Program Status (current)', a fullwidth 'Program status'.
//   JI18  the JI15 list says when it could not be complete: 17 TRAINEE
//         ARCHIVE not read (listed anyway, and the page says so instead of
//         "not the archive"); no trainee column on 04 ("Not listed here",
//         with openUrgentConcernsV1_'s own warning).
//   JI19  the remedy fits the book: no status column there - add one,
//         filled in for every row; an empty stray status column - remove or
//         rename it, so the book has one status column; still no file id or
//         value.
//   JI20  a label is a stray status column (JI17) only when it is a status
//         and nothing more: NFKC, one trailing bracketed qualifier and
//         trailing punctuation dropped, letters and digits exactly STATUS,
//         PROGRAMSTATUS or SETSTATUS. A clean other book with 'Program status
//         date' or 'Set Status By' beside its lined-up status is read as
//         before JI17; the same rule decides JI19's "adds"; a JI17-only stray
//         holding values is never told to take this book's status label.
//   JI20b the label-only worlds the JI20 rule leaves out ('Status', 'Status:',
//         'STATUS (old)', 'Program status (mirror)') are pinned as left out:
//         it fails closed, and the advice never gives the column this book's
//         status label.
//   JI21  the Division desk gives its own reason when 04 has no trainee
//         column or is missing; the Medical Director's warning is unchanged.
//   JI22  a bracket that is the whole label is not a qualifier: '(Status)'
//         and '[Status]' are a status and nothing more, so the real statuses
//         under them beside an empty 'Program status' leave the master out.
//   JI23  when no status column lines up (JI10), "renames ... (do not add a
//         new column)" only for a known status label that holds values;
//         otherwise the line names the column and says what to do if it is,
//         or is not, that book's programme status, filled in for every row.
//   JI24  the status-label rule reads a label in one pass: a 50,000-character
//         header gives the right answer and the desk still reads the book.
//   JI25  with no trainee column on 04 but no urgent concern open at all, it
//         is known that none is open: the Division reads the list as empty
//         ("Nothing waiting"), the same 0 as the Medical Director's total.
//   JI26  a quote, '*', '-', '#', a bullet or an invisible character before a
//         bracket that is the whole label does not make it a qualifier:
//         '"(Status)"' is a status, so the real statuses under it beside an
//         empty 'Program status' leave the master out.
//   JI27  two columns of the other book that line up with the same status
//         column here and both hold values ('Program status' with 'PROGRAM
//         STATUS', '(Program status)' or 'Program status:'): its master is
//         left out, the line names both, and the owner keeps one.
//   JI28  when nothing lines up, the column the line goes by is the first
//         known status label that holds values, wherever it stands; an
//         empty 'Status' before 'Set Status' no longer turns "renames" into
//         "adds".
//   JI27b a second lined-up status column whose cells hold only spaces or
//         characters that cannot be seen still replaces the real status
//         when the rows are read, so it counts as holding values: the master
//         is left out.
//   JI29  for the owner's advice, a column whose cells hold only U+200B,
//         U+200C, U+200D, U+FEFF, U+00C2 or NBSP is empty (rule U's
//         Normalise): a known 'Set Status' of zero-width spaces gets the
//         conditional line, and such a stray is to be removed.
//
// Every person, id and word is invented (addresses on @example.invalid). Runs on the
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
// The page sends the skill keys it showed (JI3): by default the item's keys as Settle lists it now ([] once it is gone).
const shownKeys = (rt, key) => ((evItems(rt).filter(d => d.dupKey === key)[0] || {}).keys || []);
const settle = (rt, key, dec, keep, keys) => call(rt, DIV, 'settleDuplicateV1',
  ['Alex Bramble', EV_TAB, key, dec, REASON, keep == null ? '' : String(keep), 'Skill logged',
   keys === undefined ? shownKeys(rt, key) : keys].filter((x, i) => i < 7 || x !== null));

/* ================================================================== */
section('JI1  "This one stands" records exactly the marked write, or is refused');
/* ================================================================== */
{
  const CANNOT = 'These writes cannot be told apart. Pick Both stand or Not a conflict. Nothing was written.';   // JI9: ends as the house wording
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

/* ================================================================== */
section('JI2  a second tracker\'s write of the same response is shown once; the merge plan agrees');
/* ================================================================== */
{
  function obWorld() {
    const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
    PR.seedStaging(rt, { clock: T0, fixtures: ['other-book'] });
    tab(rt, EV_TAB).grid = tab(rt, EV_TAB).grid.slice(0, 3).concat([H19.slice()]);
    const st = rt.state(), otherId = st.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS, other = st.books[otherId];
    const sd = { sheetId: 7102, name: EV_TAB, grid: [['STAGING - invented data. Not a personnel record.'], [], [], H19.slice()],
      maxRows: 1000, maxCols: 30, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} };
    other.sheets.push(sd);
    return { rt, other: sd, otherId };
  }
  function rowOf(o) {
    const r = Object.assign({ 'TRAINEE': 'Alex Bramble', 'FTO': 'Dana Whitlock', 'CONTEXT': 'Skills lab', 'STAGE': 'P',
      'OUTCOME': 'Successful', 'VALIDATION RESULT': 'ACCEPTED', 'SOURCE FORM': 'SCEMS Skills Quick Log', 'SHIFT DATE': AT(0, 0, 0) }, o);
    return H19.map(h => (r[h] === undefined ? '' : r[h]));
  }
  const SKILLS = [['IV access', 'SK-1'], ['Intubation', 'SK-2'], ['Tourniquet', 'SK-6']];
  /** One write of response `rid`: the three skills, `sec` seconds after 21:00, EVENT IDs prefixed `ev`. */
  const writeOf = (rid, ev, sec) => SKILLS.map((x, i) => ({ 'EVENT ID': ev + i, 'TIMESTAMP': AT(21, 0, sec, i * 4),
    'SKILL': x[0], 'SKILL ID': x[1], 'SOURCE RESPONSE ID': rid }));
  function recordRows(rt, rid) {
    const rec = val(call(rt, DIV, 'recordV1', ['Alex Bramble']), 'record');
    const sec = rec.sections.filter(x => x.key === 'EVIDENCE')[0] || { current: [], earlier: [] };
    return sec.current.concat(sec.earlier).filter(x => (x.fields || []).some(f => /response id/i.test(f.label) && f.value === rid));
  }
  function plan(rt, otherId) {
    const r = rt.editorRun(PR.OWNER, 'mergePlanV1_', [otherId, EV_TAB]);
    if (r.error) throw new Error('mergePlanV1_: ' + (r.error.message || r.error));
    return r.result;
  }
  const missingSkills = p => p.missing.map(m => m.row[H19.indexOf('SKILL')]).sort();
  const reportCount = (rt, word) => {
    const rep = call(rt, DIV, 'traineeReportHtmlV1', ['Alex Bramble']);
    const html = rep.ok ? String(rep.value.html || rep.value) : '';
    return html.split(word).length - 1;
  };
  {
    // The twin shape: this book wrote the response; a second tracker wrote the same
    // response and skills itself, its own EVENT IDs, 2 s later.
    const { rt, other, otherId } = obWorld();
    writeOf('STG-TWIN-R', 'STG-SE-PROD-', 0).forEach(o => tab(rt, EV_TAB).grid.push(rowOf(o)));
    const alone = reportCount(rt, 'Intubation');
    writeOf('STG-TWIN-R', 'STG-SE-TWIN-', 2).forEach(o => other.grid.push(rowOf(o)));
    const got = recordRows(rt, 'STG-TWIN-R');
    ok(got.length === 3 && got.every(x => x.row > 0 && !x.book), 'the twin\'s write of the same response is shown once, from this book (' +
       J(got.map(x => [x.group, x.row > 0 ? 'here' : 'other'])) + ')');
    ok(got.every(x => !x.possibleDuplicate) && evFlagged(rt, 'STG-TWIN-R').length === 0, 'no row is flagged as a possible duplicate');
    ok(ofRid(evItems(rt), 'STG-TWIN-R').length === 0, 'and Settle raises nothing for it (' + J(ofRid(evItems(rt), 'STG-TWIN-R').map(d => d.dupKey)) + ')');
    ok(reportCount(rt, 'Intubation') === alone, 'the printable report names Intubation as often as with no other book (' + alone + ')');
    const p = plan(rt, otherId);
    ok(p.total === 3 && p.present === 3 && p.missing.length === 0, 'the merge plan agrees: 3 already here, 0 to add (' +
       J([p.total, p.present, p.missing.length]) + ')');
  }
  {
    // L3, kept: three rows of one response only in the other book - all shown, and all three would be merged.
    const { rt, other, otherId } = obWorld();
    writeOf('STG-OB-CMB', 'STG-SE-OB-', 0).forEach(o => other.grid.push(rowOf(o)));
    const got = recordRows(rt, 'STG-OB-CMB');
    const p = plan(rt, otherId);
    ok(got.length === 3 && got.every(x => !!x.book) && p.present === 0 && J(missingSkills(p)) === J(['IV access', 'Intubation', 'Tourniquet']),
       'a response only in the other book: all three rows shown, and the plan adds the same three (' +
       J([got.map(x => x.group), missingSkills(p)]) + ')');
  }
  {
    // This book has one skill of the response (its own EVENT ID): the other two come from the other book - in the record and in the plan.
    const { rt, other, otherId } = obWorld();
    tab(rt, EV_TAB).grid.push(rowOf(Object.assign(writeOf('STG-OB-ONE', 'STG-SE-HERE-', 0)[0])));
    writeOf('STG-OB-ONE', 'STG-SE-OB1-', 2).forEach(o => other.grid.push(rowOf(o)));
    const got = recordRows(rt, 'STG-OB-ONE');
    const fromOther = got.filter(x => !!x.book).map(x => x.group).sort();
    const p = plan(rt, otherId);
    ok(got.length === 3 && J(fromOther) === J(['Intubation', 'Tourniquet']) && p.present === 1 && J(missingSkills(p)) === J(fromOther),
       'this book has one skill of it: the record shows the other two from the other book, and the plan would add exactly those (' +
       J([got.map(x => [x.group, x.book ? 'other' : 'here']), p.present, missingSkills(p)]) + ')');
  }
  {
    // Reps of one skill only in the other book: both shown, both in the plan.
    const { rt, other, otherId } = obWorld();
    [0, 3].forEach((ms, i) => other.grid.push(rowOf({ 'EVENT ID': 'STG-SE-OB-R' + i, 'TIMESTAMP': AT(21, 30, 0, ms),
      'SKILL': 'IV access', 'SKILL ID': 'SK-1', 'SOURCE RESPONSE ID': 'STG-OB-REPS' })));
    const p = plan(rt, otherId);
    ok(recordRows(rt, 'STG-OB-REPS').length === 2 && p.missing.length === 2, 'two reps of one skill in the other book: both shown, both in the plan');
  }
}

/* ================================================================== */
section('JI3  a grouped settlement covers the skills the page showed, no more');
/* ================================================================== */
{
  const CHANGED = 'This item has changed since you opened it. Nothing was written.';
  const RELOAD = 'Reload the page and try again.';
  /** R-ST: IV access and Intubation written twice (21:00, 22:00), Tourniquet once. */
  function rst(rt) {
    [21, 22].forEach(h => {
      write19(rt, { 'TIMESTAMP': AT(h, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-ST' });
      write19(rt, { 'TIMESTAMP': AT(h, 0, 0, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-ST' });
    });
    write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 8), 'SKILL ID': 'SK-6', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'R-ST' });
  }
  const again6 = rt => write19(rt, { 'TIMESTAMP': AT(22, 0, 0, 8), 'SKILL ID': 'SK-6', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'R-ST' });
  {
    const rt = evWorld();
    rst(rt);
    const shown = (ofRid(evItems(rt), 'R-ST')[0] || {}).keys || [];
    ok(shown.length === 2 && shown.indexOf('ID:R-ST|sk-6') < 0, 'the page is shown two skills (' + J(shown) + ')');
    again6(rt);                                   // Tourniquet written again after the page opened
    ['BOTH_STAND', 'NOT_A_CONFLICT', 'KEEP_ROW'].forEach(dec => {
      const b0 = bookSnap(rt);
      const r = settle(rt, 'RESP:R-ST', dec, dec === 'KEEP_ROW' ? 10 : '', shown);
      ok(!r.ok && r.error.message === CHANGED && bookSnap(rt) === b0, dec + ' with the two shown, a third now open: refused, nothing written (' + errOf(r) + ')');
    });
    const now = (ofRid(evItems(rt), 'R-ST')[0] || {}).keys || [];
    const st = settle(rt, 'RESP:R-ST', 'BOTH_STAND', '', now);
    ok(now.length === 3 && st.ok && settlements(rt).length === 3 && /3 skills/.test(st.value.message),
       'reopened, the page shows three; settling them is recorded for three (' + (st.ok ? st.value.message : errOf(st)) + ')');
  }
  {
    // Another Division tab settled one shown skill meanwhile: it is skipped, the other is recorded.
    const rt = evWorld();
    rst(rt);
    const shown = (ofRid(evItems(rt), 'R-ST')[0] || {}).keys || [];
    const other = settle(rt, 'ID:R-ST|sk-1', 'NOT_A_CONFLICT');
    const st = settle(rt, 'RESP:R-ST', 'BOTH_STAND', '', shown);
    ok(other.ok && st.ok && J(settlements(rt).map(r => [r['DUP KEY'], r['DECISION']]).sort()) ===
       J([['ID:R-ST|sk-1', 'NOT_A_CONFLICT'], ['ID:R-ST|sk-2', 'BOTH_STAND']]) && /for 1 skill of/.test(st.value.message),
       'a shown skill settled meanwhile is skipped; the other is recorded (' + (st.ok ? st.value.message : errOf(st)) + ')');
  }
  {
    // Both shown skills settled by another tab, then Tourniquet doubled: the first tab's press covers nothing it showed.
    const rt = evWorld();
    rst(rt);
    const shown = (ofRid(evItems(rt), 'R-ST')[0] || {}).keys || [];
    settle(rt, 'ID:R-ST|sk-1', 'BOTH_STAND'); settle(rt, 'ID:R-ST|sk-2', 'BOTH_STAND');
    again6(rt);
    const b0 = bookSnap(rt);
    const r = settle(rt, 'RESP:R-ST', 'BOTH_STAND', '', shown);
    ok(!r.ok && r.error.message === CHANGED && bookSnap(rt) === b0 && ofRid(evItems(rt), 'R-ST').length === 1,
       'both shown skills settled elsewhere, then another doubled: refused, nothing written, it stays on Settle (' + errOf(r) + ')');
  }
  {
    // An older page sends no keys.
    const rt = evWorld();
    rst(rt);
    const b0 = bookSnap(rt);
    const r = settle(rt, 'RESP:R-ST', 'BOTH_STAND', '', null);
    ok(!r.ok && r.error.message === RELOAD && bookSnap(rt) === b0, 'a page that sends no keys: "Reload the page and try again.", nothing written (' + errOf(r) + ')');
    const one = write19(rt, { 'TIMESTAMP': AT(23, 0, 0), 'SKILL ID': 'SK-9', 'SKILL': 'Splinting', 'SOURCE RESPONSE ID': 'R-SOLO' });
    write19(rt, { 'TIMESTAMP': AT(23, 30, 0), 'SKILL ID': 'SK-9', 'SKILL': 'Splinting', 'SOURCE RESPONSE ID': 'R-SOLO' });
    const solo = settle(rt, 'ID:R-SOLO|sk-9', 'KEEP_ROW', one, null);
    ok(solo.ok && J(keepRows(rt).filter(x => /R-SOLO/.test(x[0]))) === J([['ID:R-SOLO|sk-9', String(one)]]), 'control: a one-skill item settles without keys, as before (' +
       (solo.ok ? solo.value.message : errOf(solo)) + ')');
  }
  {
    // The page sends the keys its pair screen showed.
    const rt = evWorld();
    rst(rt);
    const subs = val(call(rt, DIV, 'divisionInboxV1'), 'inbox').duplicateSubs || [];
    const i = subs.findIndex(d => d.dupKey === 'RESP:R-ST');
    const p = bootPage(val(call(rt, DIV, 'refreshV1'), 'desk'));
    p.api.run('BOOT.data.duplicateSubs = ' + J(subs) + '; BOOT.data.inboxLoaded = true; S.divTab = "inbox"; render();');
    let sent = null;
    if (i >= 0) {
      p.api.run('openSettle(' + i + ')');
      const det = answer(p, rt, DIV, 'duplicatePairDetailV1');
      p.nodes.settleWhy = Object.assign(p.nodes.settleWhy || {}, { value: REASON });
      p.api.run('syncSettleBtns(); doSettle("BOTH_STAND")');
      const c = p.last('settleDuplicateV1');
      sent = c ? c.args[7] : null;
      ok(det.ok && Array.isArray(sent) && J(sent.slice().sort()) === J(det.value.keys.slice().sort()) && sent.length === 2,
         'the page sends the two keys its screen showed (' + J(sent) + ')');
      const r = c ? answer(p, rt, DIV, 'settleDuplicateV1') : { ok: false, error: { message: 'not sent' } };
      ok(r.ok && settlements(rt).length === 2, 'and the server settles exactly those (' + (r.ok ? r.value.message : errOf(r)) + ')');
    } else ok(false, 'no grouped item to open');
  }
}

/* ================================================================== */
section('JI4  two active rows of one name in another book: each entry is its own row');
/* ================================================================== */
{
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: ['other-book'] });
  const st = rt.state(), other = st.books[st.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS];
  const M = tab(rt, '01 TRAINEE MASTER'), MH = M.grid[3].slice();
  const mrow = o => MH.map(h => { const k = String(h).trim().toUpperCase(); return o[k] === undefined ? '' : o[k]; });
  const nyD = (y, m, d) => new GE.RealDate(GE.zonedToUtc(y, m, d, 12, 0, 0, GE.DEFAULT_TZ));
  // The other book's master: a blank row 5, then Wren Probe twice (rows 6 and 7). Nobody of that name is in this book.
  const OM = { sheetId: 7201, name: '01 TRAINEE MASTER', grid: [['STAGING - invented data. Not a personnel record.'], [], [], MH.slice(),
      MH.map(() => ''),
      mrow({ 'TRAINEE': 'Wren Probe', 'EMPLOYEE ID': 'STG-W1', 'LEVEL': 'EMT', 'ASSIGNED FTO': 'Dana Whitlock', 'START DATE': nyD(2026, 7, 1),
             'CURRENT PHASE': 'Phase 2', 'SET STATUS': 'Active', 'TRAINEE EMAIL': 'wren.one@example.invalid', 'PHASE START DATE': nyD(2026, 8, 3), 'SHIFT': 'A' }),
      mrow({ 'TRAINEE': 'Wren Probe', 'EMPLOYEE ID': 'STG-W2', 'LEVEL': 'Paramedic', 'ASSIGNED FTO': 'Marcus Vane', 'START DATE': nyD(2026, 6, 1),
             'CURRENT PHASE': 'Phase 4', 'SET STATUS': 'Active', 'TRAINEE EMAIL': 'wren.two@example.invalid', 'PHASE START DATE': nyD(2026, 7, 15), 'SHIFT': 'B' })],
    maxRows: 1000, maxCols: Math.max(26, MH.length), frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} };
  other.sheets.push(OM);
  const BOOKNAME = other.name;
  const boot = val(call(rt, DIV, 'refreshV1'), 'desk');
  const wren = boot.data.people.map((p, i) => Object.assign({ i: i }, p)).filter(p => p.name === 'Wren Probe');
  const eA = wren.filter(p => p.level === 'EMT')[0] || {}, eB = wren.filter(p => p.level === 'Paramedic')[0] || {};
  ok(wren.length === 2 && eA.masterRow === 6 && eB.masterRow === 7 && eA.masterFrom === BOOKNAME && eB.masterFrom === BOOKNAME,
     'each entry carries its row in the other book, with the book (' + J(wren.map(p => [p.level, p.masterRow, p.masterFrom === BOOKNAME])) + ')');
  ok((eB.rowNote || '').indexOf('below are row 7 (in ' + BOOKNAME + ')\'s.') >= 0 && (eA.rowNote || '').indexOf('row 6 (in ' + BOOKNAME + ')\'s.') >= 0 &&
     !/row -1/.test(eA.rowNote + eB.rowNote + (eA.caution || '')),
     'the row notes name the source row and book, never "row -1" (' + J([eA.rowNote, eB.rowNote]) + ')');
  ok(/rows 6 \(in .*\), 7 \(in /.test(eA.caution || ''), 'and the caution lists both rows by their own numbers (' + (eA.caution || '').slice(0, 140) + ')');
  const dB = call(rt, DIV, 'personDetailV1', ['Wren Probe', eB.masterRow, eB.masterFrom]);
  const vB = dB.ok ? dB.value : {};
  ok(dB.ok && vB.row === 7 && vB.from === BOOKNAME && vB.phase4 === true && !((vB.clearance || {}).gaps || []).some(g => /Still in Phase 2/.test(g)) &&
     (vB.rowNote || '').indexOf('row 7 (in ' + BOOKNAME + ')\'s.') >= 0,
     'opened from the Phase 4 row: that row\'s Phase 4 and clearance, and its note' + (dB.ok ? ' (' + J((vB.clearance || {}).gaps) + ')' : ' (' + errOf(dB) + ')'));
  const dA = call(rt, DIV, 'personDetailV1', ['Wren Probe', eA.masterRow, eA.masterFrom]);
  const vA = dA.ok ? dA.value : {};
  ok(dA.ok && vA.row === 6 && vA.phase4 === false && ((vA.clearance || {}).gaps || []).some(g => /Still in Phase 2/.test(g)),
     'opened from the Phase 2 row: that row\'s clearance (' + J((vA.clearance || {}).gaps) + ')');
  const dX = call(rt, DIV, 'personDetailV1', ['Wren Probe', -1, BOOKNAME]);
  ok(!dX.ok && /is no longer one of the active rows/.test(dX.error.message), 'the old key (-1) names no row and is refused (' + errOf(dX).slice(0, 90) + ')');
  const dY = call(rt, DIV, 'personDetailV1', ['Wren Probe', 7, '']);
  ok(!dY.ok, 'row 7 of THIS book is not that row: refused');

  // The page: each card asks for its own row and keeps its own answer.
  const p = bootPage(boot);
  p.api.run('openPerson(' + eB.i + ')');
  const cB = p.last('personDetailV1');
  ok(!!cB && J(cB.args) === J(['Wren Probe', 7, BOOKNAME]), 'the page asks for the opened row (' + J(cB && cB.args) + ')');
  answer(p, rt, DIV, 'personDetailV1');
  const people = p.api.BOOT.data.people;
  ok(people[eB.i].phase4 === true && people[eB.i].detailLoaded === true && people[eA.i].detailLoaded === false && people[eA.i].phase4 === false,
     'the answer lands on that card only; the other enrolment\'s card is untouched');
  p.api.run('S.screen="main";render();openPerson(' + eA.i + ')');
  const cA = p.last('personDetailV1');
  ok(!!cA && J(cA.args) === J(['Wren Probe', 6, BOOKNAME]) && cA !== cB, 'the other card asks for its own row (its own request) (' + J(cA && cA.args) + ')');
  answer(p, rt, DIV, 'personDetailV1');
  ok(people[eA.i].phase4 === false && people[eB.i].phase4 === true, 'each card keeps its own row\'s Phase 4');

  const rep = call(rt, DIV, 'traineeReportHtmlV1', ['Wren Probe']);
  const html = rep.ok ? String(rep.value.html || rep.value) : '';
  ok(rep.ok && /below are row 6 \(in /.test(html) && !/row -1/.test(html), 'the printable report names the source row and book (' + errOf(rep).slice(0, 60) + ')');
}

/* ================================================================== */
section('JI5  a core tab whose header row cannot be read is not the tracker');
/* ================================================================== */
{
  const ROLES5 = ['trainee', 'fto', 'division', 'supervisor', 'medical'];
  const EM = k => PR.identityByKey(k).email;
  const world5 = () => { const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } }); PR.seedStaging(rt, { clock: T0, fixtures: [] }); return rt; };
  const allSnap = rt => JSON.stringify([rt.state().books, rt.state().scriptProperties], (k, v) => (v instanceof Date ? v.toISOString() : v));
  const NAMEHDR = { '01 TRAINEE MASTER': /01 TRAINEE MASTER tab cannot be read: its row 4 has no TRAINEE \/ TRAINEE NAME \/ NAME column/,
                    '22 FTO ROSTER': /22 FTO ROSTER tab cannot be read: its row 4 has no FTO NAME \/ FTO \/ NAME \/ TRAINING OFFICER column/ };
  const CASES5 = [
    ['01 TRAINEE MASTER', 'shift', sh => { sh.grid = sh.grid.slice(3); }],
    ['01 TRAINEE MASTER', 'blank', sh => { sh.grid = []; }],
    ['22 FTO ROSTER', 'shift', sh => { sh.grid = sh.grid.slice(3); }],
    ['22 FTO ROSTER', 'blank', sh => { sh.grid = []; }]
  ];
  const WRITES5 = [
    ['fto', 'createCoachingV1', ['Jamie Rivers', 'Synthetic coaching note.', 'ji5-w1']],
    ['division', 'assignFtoV1', ['Jamie Rivers', 'Marcus Vane']],
    ['division', 'addTraineeV1', [{ name: 'Rowan Test', level: 'EMT', fto: 'Dana Whitlock', email: 'rowan.test@' + PR.DOMAIN }]],
    ['division', 'addFtoV1', [{ name: 'Quinn Test', email: 'quinn.test@' + PR.DOMAIN, shift: 'A' }]],
    ['division', 'refreshValidationQueueV1', []],
    ['division', 'syncMatrixFromEvidenceV1', []]
  ];
  let seenMsg = '';
  CASES5.forEach(function (c) {
    const label = c[0] + ' ' + c[1];
    const rt = world5();
    c[2](tab(rt, c[0]));
    let allNamed = true, noPayload = true, noWrite = true, noRole = true, codes = [];
    ROLES5.forEach(function (who) {
      const r = call(rt, EM(who), 'refreshV1');
      const v = r.ok ? r.value : {};
      codes.push(v.errorCode);
      if (!NAMEHDR[c[0]].test(String(v.error || ''))) allNamed = false;
      if (!(v.data && Object.keys(v.data).length === 0)) noPayload = false;
      if (v.mayWrite !== false) noWrite = false;
      if (!(v.viewer && v.viewer.ok === false && v.viewer.role === 'NONE')) noRole = false;
      if (who === 'division') seenMsg = String(v.error || '');
    });
    ok(codes.every(x => x === 'NOT_A_TRACKER'), label + ': every role gets NOT_A_TRACKER (' + J(codes) + ')');
    ok(allNamed, label + ': the error names the tab and its row 4 (' + seenMsg.slice(0, 150) + ')');
    ok(noPayload && noRole, label + ': no payload and no role for anyone (no empty programme, no "not on the roster")');
    ok(noWrite, label + ': mayWrite is false for every role');
    const before = allSnap(rt);
    const refused = WRITES5.filter(function (w) {
      const r = call(rt, EM(w[0]), w[1], w[2]);
      const msg = r.ok ? J(r.value) : String(r.error && r.error.message);
      return (!r.ok || (r.value && (r.value.ok === false || !!r.value.error))) && NAMEHDR[c[0]].test(msg);
    }).map(w => w[1]);
    ok(refused.length === WRITES5.length, label + ': every write is refused with that reason (' + refused.length + ' of ' + WRITES5.length + ')');
    ok(allSnap(rt) === before, label + ': and no cell or property changed');
  });

  // The owner's tools say the same, and change nothing.
  {
    const rt = world5();
    const sb = rt.state().scriptProperties.PORTAL_TARGET_SPREADSHEET_ID;
    tab(rt, '01 TRAINEE MASTER').grid = tab(rt, '01 TRAINEE MASTER').grid.slice(3);
    rt.state().scriptProperties.PORTAL_PRODUCTION_SPREADSHEET_ID = sb;
    const props = J(rt.state().scriptProperties);
    const r = rt.editorRun(PR.OWNER, 'pointAtProductionReadOnly', []);
    const m = String((r.error && (r.error.message || r.error)) || '');
    ok(!!r.error && /on 01 TRAINEE MASTER its row 4 has no TRAINEE/.test(m) && /Nothing was changed/.test(m) && J(rt.state().scriptProperties) === props,
       'pointAtProductionReadOnly refuses it and changes nothing (' + (m || 'it pointed the portal there').slice(0, 120) + ')');
    const s5 = rt.editorRun(PR.OWNER, 'START', []);
    ok(!s5.error && /THIS IS NOT THE TRACKER/.test(String(s5.result)) && NAMEHDR['01 TRAINEE MASTER'].test(String(s5.result)),
       'START says it is not the tracker, and why' + (s5.error ? ' (threw ' + String(s5.error.message || s5.error).slice(0, 80) + ')' : ''));
    const c5 = rt.editorRun(PR.OWNER, 'productionReadinessCheck', []);
    ok(!c5.error && /NOT READABLE AS THE TRACKER: on 01 TRAINEE MASTER its row 4 has no TRAINEE/.test(String(c5.result)) &&
       /ok\s+01 TRAINEE MASTER/.test(String(c5.result)),
       'productionReadinessCheck says which header and lists the tabs, without throwing' + (c5.error ? ' (threw ' + String(c5.error.message || c5.error).slice(0, 80) + ')' : ''));
  }

  // Controls: read as before.
  {
    const rt = world5();
    const M = tab(rt, '01 TRAINEE MASTER');
    M.grid = M.grid.slice(0, 4);                       // header-only: an empty list, faithfully
    const v = val(call(rt, DIV, 'refreshV1'), 'refresh');
    ok(!v.errorCode && v.viewer.ok && (v.data.people || []).length === 0 && v.mayWrite === true,
       'control: a master with its header and no rows is read (an empty list, no error)');
  }
  {
    const rt = world5();
    const M = tab(rt, '01 TRAINEE MASTER'), R = tab(rt, '22 FTO ROSTER');
    const mi = M.grid[3].findIndex(h => String(h).trim().toUpperCase() === 'TRAINEE');
    const ri = R.grid[3].findIndex(h => /^FTO( NAME)?$/.test(String(h).trim().toUpperCase()));   // staging's roster says FTO
    M.grid[3][mi] = ' Trainee ';
    R.grid[3][ri] = 'Fto   name';
    const v = val(call(rt, DIV, 'refreshV1'), 'refresh');
    ok(mi >= 0 && ri >= 0 && !v.errorCode && (v.data.people || []).length > 0,
       'control: "Trainee" and "Fto   name" on row 4 read as the name headers (' + J([mi, ri, v.errorCode, (v.data.people || []).length]) + ')');
  }
  {
    const rt = world5();
    const v = val(call(rt, DIV, 'refreshV1'), 'refresh');
    ok(!v.errorCode && v.mayWrite === true && (v.data.people || []).length > 0, 'control: the seeded sandbox is read for the Division');
  }

  // The page paints the blocking screen with the server's words.
  {
    const p = bootPage({ version: 'portal-test', mode: 'STAGING', viewer: { email: DIV, role: 'NONE', name: '', ok: false, why: seenMsg },
      data: {}, error: seenMsg, errorCode: 'NOT_A_TRACKER' });
    const html = p.html();
    ok(/not pointed at the tracker/i.test(html) && /column names on row 4/.test(html) && /title and header rows/.test(html) &&
       html.indexOf('22 FTO ROSTER tab cannot be read') >= 0 && !/Division desk|in training|not set up yet/.test(html),
       'the page: the not-the-tracker screen, saying a header row may be the cause, with the server\'s reason');
  }
}

/* ================================================================== */
section('JI6  Trainee Handover Card responses are not waiting; each is looked up on 93 ACCESS LOG');
/* ================================================================== */
{
  const HO = ['Timestamp', 'Email Address', 'Your name', 'Trainee you are covering', 'Reason'];
  const AH = ['ACCESS ID', 'TIMESTAMP', 'KIND', 'REQUESTED BY', 'VERIFIED EMAIL', 'AUTHORIZED', 'SUBJECT', 'DELIVERED TO', 'REASON', 'DETAIL'];
  const HAT = (hh, mm, ss) => new GE.RealDate(+GE.zonedToUtc(2026, 8, 16, hh, mm, ss || 0, GE.DEFAULT_TZ));
  const run6 = (rt, fn, args) => { const r = rt.editorRun(PR.OWNER, fn, args || []); if (r.error) throw new Error(fn + ': ' + (r.error.message || r.error)); return r.result; };
  const world6 = () => { const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } }); PR.seedStaging(rt, { clock: T0, fixtures: [] }); return rt; };
  const putTab = (rt, name, grid, frozen) => {
    const b = book(rt), had = b.sheets.findIndex(x => x.name === name);
    if (had >= 0) b.sheets.splice(had, 1);
    b.sheets.push({ sheetId: 9600 + b.sheets.length, name: name, grid: grid, maxRows: 1000, maxCols: 26, frozenRows: frozen,
      frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} });
  };
  const hoRow = (ts, n) => [ts, 'cover.' + n + '@example.invalid', 'Syn Cover ' + n, 'Jamie Rivers', 'STAGING (invented): cover ' + n + '.'];
  const access = (rt, rows) => putTab(rt, '93 ACCESS LOG', [['STAGING - invented data.'], [], [], AH.slice()].concat(rows.map((r, i) =>
    AH.map(h => ({ 'ACCESS ID': 'STG-AC-' + (i + 1), 'TIMESTAMP': r[0], 'KIND': r[1], 'REQUESTED BY': 'Syn Cover' }[h] || '')))), 4);
  const inbox = rt => val(call(rt, DIV, 'divisionInboxV1'), 'inbox').formWaiting;
  const base = world6(), w0 = inbox(base), r0 = run6(base, 'waitingFormResponsesV1_');
  const onFile = u => (String(u).split('\n').filter(l => /row\(s\) on file/.test(l))[0] || '');

  // Production's shape: one response, its HANDOVER CARD row written 3 minutes later.
  {
    const rt = world6();
    putTab(rt, 'Form Responses 31', [HO.slice(), hoRow(HAT(9, 0), 1)], 1);
    putTab(rt, 'Form Responses 21', [HO.slice()], 1);
    access(rt, [[HAT(8, 0), 'WORK QUEUE'], [HAT(9, 3), 'HANDOVER CARD']]);
    const w = inbox(rt), r = run6(rt, 'waitingFormResponsesV1_');
    ok(w.waiting === w0.waiting && w.total === w0.total && w.skillsWaiting === w0.skillsWaiting && !(w.list || []).some(x => /^Form Responses (31|21)$/.test(x.tab)),
       'the Division Inbox count is unchanged: the handover response is not waiting (' + J([w0.waiting, w0.total]) + ' -> ' + J([w.waiting, w.total]) + ')');
    ok(r.rows === r0.rows && r.total === r0.total && r.copies === r0.copies, 'nor counted among the responses and rows on file');
    ok(J(w.handover) === J({ responses: 1, logged: 1, unlogged: 0, accessLog: true }), 'the inbox carries it as a handover card, found on 93 (' + J(w.handover) + ')');
    const t31 = r.tabs.filter(t => t.name === 'Form Responses 31')[0] || {};
    ok(t31.kind === 'handover' && t31.waiting === 0 && (t31.responses || []).length === 1 && t31.responses[0].logged === true && t31.responses[0].waiting === false,
       'its tab is listed as a handover tab, the response logged and not waiting');
    const u = String(run6(rt, 'unprocessedResponses'));
    ok(u.indexOf('Form Responses 31  (Trainee Handover Card: not counted below)') >= 0 &&
       /\n  handover   [^\n]*\(its HANDOVER CARD row is on 93 ACCESS LOG\)/.test(u) &&
       u.indexOf('Not counted above: 1 Trainee Handover Card response on Form Responses 31.') >= 0 &&
       u.indexOf('1 of 1 found there') >= 0 && onFile(u).indexOf(r0.rows + ' row(s) on file: ' + r0.total + ' response(s)') === 0,
       'unprocessedResponses() lists it on its own line, with the 93 row; the totals line counts as without it (' + onFile(u) + ')');
    const c = String(run6(rt, 'productionReadinessCheck'));
    ok(/Not counted: 1 Trainee Handover Card response on Form Responses 31\./.test(c), 'productionReadinessCheck says it once, as a count');
  }
  // The pairing: the tracker's window and one row per response.
  {
    const rt = world6();
    putTab(rt, 'Form Responses 31', [HO.slice(), hoRow(HAT(9, 0), 1), hoRow(HAT(9, 5), 2), hoRow(HAT(13, 0), 3), hoRow(HAT(15, 0), 4)], 1);
    // 9:06 is nearer 9:05 than 9:00, so it is 9:05's; 9:00 has no other row in range. 13:00 has one 2 minutes BEFORE it
    // (outside the window). 15:00 has one 14 minutes after (inside).
    access(rt, [[HAT(9, 6), 'HANDOVER CARD'], [HAT(12, 58), 'HANDOVER CARD'], [HAT(15, 14), 'HANDOVER CARD'], [HAT(9, 1), 'WORK QUEUE']]);
    const r = run6(rt, 'waitingFormResponsesV1_');
    const flags = (r.tabs.filter(t => t.name === 'Form Responses 31')[0] || { responses: [] }).responses.map(x => x.logged);
    ok(J(flags) === J([false, true, false, true]) && r.handover.logged === 2 && r.handover.unlogged === 2 && r.waiting === r0.waiting,
       'nearest first, one row per response, 1 minute before to 15 after, other KINDs ignored (' + J(flags) + ')');
    const u = String(run6(rt, 'unprocessedResponses'));
    ok(u.indexOf('2 of 4 found there') >= 0 && u.indexOf('2 not: check 93 ACCESS LOG, the card may not have been sent') >= 0 &&
       (u.match(/no HANDOVER CARD row on 93 ACCESS LOG near its time/g) || []).length === 2,
       'the line says how many were found, and each row without one says so');
  }
  // No 93 ACCESS LOG at all, a copy on a second handover tab, and header spelling.
  {
    const rt = world6();
    putTab(rt, 'Form Responses 31', [HO.slice(), hoRow(HAT(9, 0), 1)], 1);
    putTab(rt, 'Form Responses 21', [[' Timestamp', 'Email Address', 'Your name', ' trainee  you are COVERING ', 'REASON'], hoRow(HAT(9, 0), 1)], 1);
    const w = inbox(rt), r = run6(rt, 'waitingFormResponsesV1_');
    ok(w.waiting === w0.waiting && J(w.handover) === J({ responses: 1, logged: 0, unlogged: 1, accessLog: false }),
       'a copy on another handover tab (header in other case and spacing) is one response, still not waiting (' + J(w.handover) + ')');
    ok((r.tabs.filter(t => t.name === 'Form Responses 21')[0] || { responses: [{}] }).responses[0].copyOf === 'Form Responses 31 row 2',
       'and the copy names the row it copies');
    ok(String(run6(rt, 'unprocessedResponses')).indexOf('93 ACCESS LOG cannot be read here, so none was looked up.') >= 0,
       'with no 93 ACCESS LOG the line says none was looked up');
  }
  // Controls: tabs that are not the handover card are counted as before.
  {
    const cases = [
      ['no Reason question', ['Timestamp', 'Email Address', 'Your name', 'Trainee you are covering', 'Notes']],
      ['no covering question', ['Timestamp', 'Email Address', 'Your name', 'Trainee', 'Reason']]
    ];
    cases.forEach(function (c) {
      const rt = world6();
      putTab(rt, 'Form Responses 35', [c[1].slice(), hoRow(HAT(9, 0), 1)], 1);
      const w = inbox(rt);
      ok(w.waiting === w0.waiting + 1 && (w.list || []).some(x => x.tab === 'Form Responses 35') && !(w.handover && w.handover.responses),
         'control, ' + c[0] + ': an ordinary response tab, its response waiting (' + w0.waiting + ' -> ' + w.waiting + ')');
    });
    const rt = world6();
    putTab(rt, 'Form Responses 36', [['Timestamp', 'FTO name', 'Trainee', 'Shift date', 'Trainee you are covering', 'Reason', 'Skill', 'Attestation'],
      [HAT(9, 0), 'Dana Whitlock', 'Jamie Rivers', HAT(0, 0), 'Jamie Rivers', 'STAGING (invented).', 'Intubation', 'Yes']], 1);
    const w = inbox(rt);
    ok(w.skillsWaiting === w0.skillsWaiting + 1 && !(w.handover && w.handover.responses),
       'control: a skills tab (Attestation and a skill) that also asks both questions is still a skills response');
  }
  // The page: an informational line, never a count on the Inbox tab.
  {
    const mk = fw => { const p = bootPage({ version: 'portal-test', mode: 'STAGING', mayWrite: true,
        viewer: { email: DIV, role: 'DIVISION', name: 'Division', ok: true, why: '' }, data: {} });
      return p.api.run('paintDivInbox_({ inboxLoaded: true, forms: [] }, ' + J(fw) + ', "")'); };
    const a = mk({ waiting: 0, list: [], handover: { responses: 1, logged: 1, unlogged: 0, accessLog: true } });
    const b = mk({ waiting: 0, list: [], handover: { responses: 2, logged: 1, unlogged: 1, accessLog: true } });
    const c = mk({ waiting: 0, list: [] });
    ok(/Inbox clear/.test(a) && /1 Trainee Handover Card response is not counted here/.test(a) && /\(1 of 1 found there\)/.test(a) &&
       /2 Trainee Handover Card responses are not counted here/.test(b) && /check 93 ACCESS LOG for the rest/.test(b) &&
       !/Handover Card/.test(c), 'the Inbox says it on its own line, and nothing when there is none');
  }
}

/* ================================================================== */
section('JI7  writes that chain into one time cluster: "This one stands" is refused, never mixed');
/* ================================================================== */
{
  const CANNOT7 = /^These writes cannot be told apart\. Pick Both stand or Not a conflict\./;
  const SK2 = [['SK-1', 'IV access'], ['SK-2', 'Intubation'], ['SK-3', 'Tourniquet']];
  /** n skills; write A at 21:00:00 spread `spread` ms per skill; write B starts `gap` ms after A starts. */
  function twoWrites(rt, rid, n, spread, gap) {
    const A = SK2.slice(0, n).map((k, i) => write19(rt, { 'EVENT ID': 'STG-' + rid + '-A' + i, 'TIMESTAMP': AT(21, 0, 0, i * spread), 'SKILL ID': k[0], 'SKILL': k[1], 'SOURCE RESPONSE ID': rid }));
    const B = SK2.slice(0, n).map((k, i) => write19(rt, { 'EVENT ID': 'STG-' + rid + '-B' + i, 'TIMESTAMP': AT(21, 0, 0, gap + i * spread), 'SKILL ID': k[0], 'SKILL': k[1], 'SOURCE RESPONSE ID': rid }));
    return { A, B };
  }
  // The reviewer's ji1-more shape: 20 ms spread, write B 1.010 s after write A.
  {
    const rt = evWorld();
    const { A, B } = twoWrites(rt, 'R-PL', 2, 20, 1010);
    const it = ofRid(evItems(rt), 'R-PL')[0] || {};
    ok(it.dupKey === 'RESP:R-PL' && it.count === 4, 'two writes 1.010 s apart, 20 ms spread: one Settle item, four rows (' + J([it.dupKey, it.rows]) + ')');
    A.concat(B).forEach(r => {
      const b0 = bookSnap(rt);
      const st = settle(rt, 'RESP:R-PL', 'KEEP_ROW', r);
      ok(!st.ok && CANNOT7.test(st.error.message) && bookSnap(rt) === b0,
         'marking row ' + r + ': refused, nothing written (' + errOf(st).slice(0, 80) + ')');
    });
    ok(settlements(rt).length === 0 && ofRid(evItems(rt), 'R-PL').length === 1, 'no settlement row, and the item stays on Settle');
    const both = settle(rt, 'RESP:R-PL', 'BOTH_STAND');
    ok(both.ok && settlements(rt).length === 2, 'Both stand still settles it (' + errOf(both).slice(0, 60) + ')');
  }
  // Three skills, B 1.015 s later; and a 700 ms spread with B 1.5 s later (ji1-interleave).
  [[3, 20, 1015, 'R-P3'], [2, 700, 1500, 'R-P7']].forEach(([n, spread, gap, rid]) => {
    const rt = evWorld();
    const { A, B } = twoWrites(rt, rid, n, spread, gap);
    const b0 = bookSnap(rt);
    const st = settle(rt, 'RESP:' + rid, 'KEEP_ROW', B[n - 1]);
    const st2 = settle(rt, 'RESP:' + rid, 'KEEP_ROW', A[0]);
    ok(!st.ok && CANNOT7.test(st.error.message) && !st2.ok && CANNOT7.test(st2.error.message) && bookSnap(rt) === b0,
       n + ' skills, ' + spread + ' ms spread, B ' + gap + ' ms later: a row of either write is refused, nothing written (' + errOf(st).slice(0, 60) + ')');
  });
  // Controls: B 1.025 s later with a 20 ms spread is its own cluster - exactly the marked write is recorded.
  [['B', 1], ['A', 0]].forEach(([which, pick]) => {
    const rt = evWorld();
    const ws = twoWrites(rt, 'R-PC', 2, 20, 1025);
    const W = pick ? ws.B : ws.A;
    const st = settle(rt, 'RESP:R-PC', 'KEEP_ROW', W[0]);
    ok(st.ok && J(keepRows(rt)) === J([['ID:R-PC|sk-1', String(W[0])], ['ID:R-PC|sk-2', String(W[1])]]),
       'control: writes 1.025 s apart, a row of write ' + which + ' marked - exactly its rows recorded (' + J(keepRows(rt)) + ')');
  });
  {
    // Control: reps in one write (three rows of one skill, ms apart) are one write; the marked row stands.
    const rt = evWorld();
    const A = [write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-RQ' }),
               write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 3), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-RQ' }),
               write19(rt, { 'TIMESTAMP': AT(21, 0, 0, 6), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-RQ' })];
    const B = [write19(rt, { 'TIMESTAMP': AT(21, 0, 30, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-RQ' }),
               write19(rt, { 'TIMESTAMP': AT(21, 0, 30, 3), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-RQ' })];
    const st = settle(rt, 'RESP:R-RQ', 'KEEP_ROW', A[1]);
    ok(st.ok && J(keepRows(rt)) === J([['ID:R-RQ|sk-1', String(A[1])], ['ID:R-RQ|sk-2', String(A[2])]]),
       'control: reps of a skill in the marked write are one write - accepted, the marked row and its write\'s other skill (' + J([keepRows(rt), B]) + ')');
  }
}

/* ================================================================== */
section('JI8  a twin row with a blank SKILL ID on one side is the same evidence; the plan agrees');
/* ================================================================== */
{
  function obWorld8() {
    const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
    PR.seedStaging(rt, { clock: T0, fixtures: ['other-book'] });
    tab(rt, EV_TAB).grid = tab(rt, EV_TAB).grid.slice(0, 3).concat([H19.slice()]);
    const st = rt.state(), otherId = st.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS, other = st.books[otherId];
    const sd = { sheetId: 7108, name: EV_TAB, grid: [['STAGING - invented data. Not a personnel record.'], [], [], H19.slice()],
      maxRows: 1000, maxCols: 30, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} };
    other.sheets.push(sd);
    return { rt, other: sd, otherId };
  }
  const row8 = o => {
    const r = Object.assign({ 'TRAINEE': 'Alex Bramble', 'FTO': 'Dana Whitlock', 'CONTEXT': 'Skills lab', 'STAGE': 'P',
      'OUTCOME': 'Successful', 'VALIDATION RESULT': 'ACCEPTED', 'SOURCE FORM': 'SCEMS Skills Quick Log', 'SHIFT DATE': AT(0, 0, 0) }, o);
    return H19.map(h => (r[h] === undefined ? '' : r[h]));
  };
  function look(w, rid) {
    const rec = val(call(w.rt, DIV, 'recordV1', ['Alex Bramble']), 'record');
    const sec = rec.sections.filter(x => x.key === 'EVIDENCE')[0] || { current: [], earlier: [] };
    const got = sec.current.concat(sec.earlier).filter(x => (x.fields || []).some(f => /response id/i.test(f.label) && f.value === rid));
    const pr = w.rt.editorRun(PR.OWNER, 'mergePlanV1_', [w.otherId, EV_TAB]);
    if (pr.error) throw new Error('mergePlanV1_: ' + (pr.error.message || pr.error));
    const p = pr.result;
    return { got, flagged: got.filter(x => x.possibleDuplicate).length, items: ofRid(evItems(w.rt), rid).length,
             plan: [p.total, p.present, p.missing.length], adds: p.missing.map(m => m.row[H19.indexOf('SKILL')]).sort(),
             where: got.map(x => [x.group, x.row > 0 ? 'here' : 'other']) };
  }
  const H = (w, o) => tab(w.rt, EV_TAB).grid.push(row8(o));
  const O = (w, o) => w.other.grid.push(row8(o));
  // [A] control and the [E] / [E2] / both-blank shapes: one row here, its twin 2 s later in the other book.
  [['[A] both carry SK-1', 'SK-1', 'SK-1'], ['[E] the other book\'s row has no SKILL ID', 'SK-1', ''],
   ['[E2] this book\'s row has no SKILL ID', '', 'SK-1'], ['both rows have no SKILL ID', '', '']].forEach(([label, idHere, idThere], n) => {
    const w = obWorld8(), rid = 'R-E8-' + n;
    H(w, { 'EVENT ID': 'STG-E8-H' + n, 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': idHere, 'SKILL': 'IV access', 'SOURCE RESPONSE ID': rid });
    O(w, { 'EVENT ID': 'STG-E8-T' + n, 'TIMESTAMP': AT(21, 0, 2), 'SKILL ID': idThere, 'SKILL': ' iv  ACCESS ', 'SOURCE RESPONSE ID': rid });
    const r = look(w, rid);
    ok(r.got.length === 1 && r.got[0].row > 0 && r.flagged === 0 && r.items === 0 && J(r.plan) === J([1, 1, 0]),
       label + ': shown once from this book, unflagged, no Settle item; the plan says 1 present (' +
       J({ where: r.where, flagged: r.flagged, items: r.items, plan: r.plan }) + ')');
  });
  // The response's other skills still come across: this book has IV access (SK-1); the other book has it with no
  // SKILL ID, and Intubation (SK-2).
  {
    const w = obWorld8();
    H(w, { 'EVENT ID': 'STG-E8-HM', 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': 'SK-1', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-E8-M' });
    O(w, { 'EVENT ID': 'STG-E8-TM1', 'TIMESTAMP': AT(21, 0, 2), 'SKILL ID': '', 'SKILL': 'IV access', 'SOURCE RESPONSE ID': 'R-E8-M' });
    O(w, { 'EVENT ID': 'STG-E8-TM2', 'TIMESTAMP': AT(21, 0, 2, 4), 'SKILL ID': 'SK-2', 'SKILL': 'Intubation', 'SOURCE RESPONSE ID': 'R-E8-M' });
    const r = look(w, 'R-E8-M');
    ok(J(r.where.slice().sort()) === J([['IV access', 'here'], ['Intubation', 'other']]) && r.flagged === 0 &&
       J(r.plan) === J([2, 1, 1]) && J(r.adds) === J(['Intubation']),
       'with another skill only in the other book: IV access once, Intubation from the other book, and the plan adds only Intubation (' +
       J({ where: r.where, plan: r.plan, adds: r.adds }) + ')');
  }
  // Controls: these are different items, shown from both books and added by the plan, as before.
  [['two different SKILL IDs with one name', ['SK-1', 'IV access'], ['SK-9', 'IV access']],
   ['no SKILL ID, another skill\'s name', ['SK-1', 'IV access'], ['', 'Intubation']]].forEach(([label, h, t], n) => {
    const w = obWorld8(), rid = 'R-E8-C' + n;
    H(w, { 'EVENT ID': 'STG-E8-HC' + n, 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': h[0], 'SKILL': h[1], 'SOURCE RESPONSE ID': rid });
    O(w, { 'EVENT ID': 'STG-E8-TC' + n, 'TIMESTAMP': AT(21, 0, 2), 'SKILL ID': t[0], 'SKILL': t[1], 'SOURCE RESPONSE ID': rid });
    const r = look(w, rid);
    ok(r.got.length === 2 && r.where.some(x => x[1] === 'other') && J(r.plan) === J([1, 0, 1]),
       'control, ' + label + ': not the same evidence - shown from both books, the plan adds it (' + J({ where: r.where, plan: r.plan }) + ')');
  });
}

/* ================================================================== */
section('JI9  after a "changed" refusal the Settle page reads the pair again and keeps the reason');
/* ================================================================== */
{
  const SK9 = [['SK-1', 'IV access'], ['SK-2', 'Intubation'], ['SK-3', 'Tourniquet']];
  function pg9() {
    const rt = evWorld(), rows = [];
    SK9.forEach((k, i) => rows.push(write19(rt, { 'TIMESTAMP': AT(21, 0, 0, i * 4), 'SKILL ID': k[0], 'SKILL': k[1], 'SOURCE RESPONSE ID': 'R-PG' })));
    SK9.slice(0, 2).forEach((k, i) => rows.push(write19(rt, { 'TIMESTAMP': AT(22, 0, 0, i * 4), 'SKILL ID': k[0], 'SKILL': k[1], 'SOURCE RESPONSE ID': 'R-PG' })));
    return { rt, rows };
  }
  function openPair(rt) {
    const subs = val(call(rt, DIV, 'divisionInboxV1'), 'inbox').duplicateSubs || [];
    const i = subs.findIndex(d => d.dupKey === 'RESP:R-PG');
    const p = bootPage(val(call(rt, DIV, 'refreshV1'), 'refresh'));
    p.api.run('BOOT.data.duplicateSubs = ' + J(subs) + '; BOOT.data.inboxLoaded = true; S.divTab = "inbox"; render();');
    p.api.run('openSettle(' + i + ')');
    answer(p, rt, DIV, 'duplicatePairDetailV1');
    p.nodes.settleWhy = Object.assign(p.nodes.settleWhy || {}, { value: REASON });
    p.api.run('syncSettleBtns()');
    return p;
  }
  const fns = (p, from) => p.calls.slice(from).map(c => c.fn);
  {
    const { rt, rows } = pg9();
    const p = openPair(rt);
    ok(J(p.api.run('S.ctx.settle.keys').slice().sort()) === J(['ID:R-PG|sk-1', 'ID:R-PG|sk-2']), 'the pair opens with the two doubled skills');
    p.api.run('S.ctx.keepRow = ' + J(String(rows[3])) + '; render(); syncSettleBtns();');
    // A third skill is doubled while the screen is open.
    write19(rt, { 'TIMESTAMP': AT(23, 0, 0), 'SKILL ID': 'SK-3', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'R-PG' });
    const b0 = bookSnap(rt);
    p.api.run('doSettle("BOTH_STAND")');
    const n0 = p.calls.length;
    const r1 = answer(p, rt, DIV, 'settleDuplicateV1');
    ok(!r1.ok && /This item has changed since you opened it\. Nothing was written\./.test(r1.error.message) && bookSnap(rt) === b0,
       'the server refuses the old pair, nothing written');
    const after = fns(p, n0);
    ok(J(after) === J(['duplicatePairDetailV1']) && p.api.run('S.screen') === 'settle',
       'the page reads the pair again at once, on the Settle screen (' + J(after) + ')');
    ok(/This item has changed since you opened it/.test(p.alerts.slice(-1)[0] || '') && /read again/.test(p.alerts.slice(-1)[0] || ''),
       'and says so (' + J((p.alerts.slice(-1)[0] || '').slice(0, 90)) + ')');
    ok(p.api.run('S.ctx.whyText') === REASON && p.api.run('S.ctx.keepRow') === '', 'the typed reason is kept; the marked row is cleared');
    answer(p, rt, DIV, 'duplicatePairDetailV1');
    const keys = p.api.run('S.ctx.settle.keys');
    ok(J(keys.slice().sort()) === J(['ID:R-PG|sk-1', 'ID:R-PG|sk-2', 'ID:R-PG|sk-3']) && p.html().indexOf(REASON) >= 0 && /One response, 3 skills/.test(p.html()),
       'the re-read pair shows all three skills, with the reason still in the box (' + J(keys) + ')');
    p.api.run('syncSettleBtns(); doSettle("BOTH_STAND")');
    const c2 = p.last('settleDuplicateV1');
    ok(J(c2.args[7]) === J(keys), 'the next press sends the three skills it now shows');
    const r2 = answer(p, rt, DIV, 'settleDuplicateV1');
    ok(r2.ok && settlements(rt).length === 3, 'and settles all three (' + errOf(r2).slice(0, 70) + ')');
  }
  {
    // The old-page refusal is read the same way; another refusal (JI1's) is not a re-read.
    const { rt } = pg9();
    const p = openPair(rt);
    p.api.run('doSettle("NOT_A_CONFLICT")');
    const c = p.last('settleDuplicateV1'), n0 = p.calls.length;
    c.fail({ message: 'Reload the page and try again.' });
    ok(J(fns(p, n0)) === J(['duplicatePairDetailV1']) && p.api.run('S.ctx.whyText') === REASON,
       'the old-page "Reload the page and try again." refusal reads the pair again too, reason kept');
    answer(p, rt, DIV, 'duplicatePairDetailV1');
    p.api.run('syncSettleBtns(); doSettle("BOTH_STAND")');
    const c3 = p.last('settleDuplicateV1'), n1 = p.calls.length;
    c3.fail({ message: 'These writes cannot be told apart. Pick Both stand or Not a conflict. Nothing was written.' });
    ok(fns(p, n1).length === 0 && p.api.run('S.screen') === 'settle' && p.api.run('S.ctx.settle') !== null,
       'control: the JI1 refusal is shown and the pair stays as it is (nothing re-read)');
  }
  {
    // Moved on while the press was in flight: nothing is re-read over the screen now up.
    const { rt } = pg9();
    const p = openPair(rt);
    write19(rt, { 'TIMESTAMP': AT(23, 0, 0), 'SKILL ID': 'SK-3', 'SKILL': 'Tourniquet', 'SOURCE RESPONSE ID': 'R-PG' });
    p.api.run('doSettle("BOTH_STAND")');
    const c = p.last('settleDuplicateV1');
    p.api.run('S.screen = "main"; S.ctx = null; render();');
    const n0 = p.calls.length;
    const r = call(rt, DIV, 'settleDuplicateV1', JSON.parse(JSON.stringify(c.args)));
    c.fail({ message: r.ok ? 'unexpected' : r.error.message });
    ok(!r.ok && fns(p, n0).indexOf('duplicatePairDetailV1') < 0 && p.api.run('S.screen') === 'main',
       'control: after leaving the screen, the refusal is shown and nothing is re-read over the new screen');
  }
}

/* ================================================================== */
section('JI10  a listed book\'s master whose status column does not line up with this one\'s is left out, and said');
/* ================================================================== */
{
  // Row 4 of this book's 01 TRAINEE MASTER in the live tracker's plain-English labels, and row 4 of the other
  // book's in the tracker's own names, as the second spreadsheet has them.
  const PRETTY = { 'ENTRY PROFILE': 'How they came in', 'ASSIGNED FTO': 'Training officer', 'START DATE': 'Started',
    'SET STATUS': 'Program status', 'TRAINEE EMAIL': 'Email address', 'PHASE START DATE': 'Phase started' };
  const TWIN = { 'ENTRY PROFILE': 'Entry Profile', 'ASSIGNED FTO': 'Assigned FTO', 'START DATE': 'Start Date',
    'SET STATUS': 'Set Status', 'TRAINEE EMAIL': 'Trainee Email', 'PHASE START DATE': 'PHASE START DATE' };
  const nyD = (y, m, d) => new GE.RealDate(GE.zonedToUtc(y, m, d, 12, 0, 0, GE.DEFAULT_TZ));
  const SUPA = PR.identityByKey('supervisor').email, MDE = PR.identityByKey('medical').email;
  const FTOE = PR.identityByKey('fto').email, TRE = PR.identityByKey('trainee').email;
  const UNREAD = /its tab 01 TRAINEE MASTER has no column that lines up with this spreadsheet's "Program status" column, so whether its trainees are still in training cannot be told, and rows from that tab are left out\./;
  // Morgan Tally is on this book's 17 TRAINEE ARCHIVE (archive fixture) and not on its master; the other book has
  // Morgan Tally as cleared, Indigo Marsh as active, and an old cleared row of Alex Bramble.
  function world10(hereLabels, otherLabels) {
    const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
    PR.seedStaging(rt, { clock: T0, fixtures: ['other-book', 'archive'] });
    const st = rt.state(), other = st.books[st.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS];
    const M = tab(rt, '01 TRAINEE MASTER'), MH = M.grid[3].map(h => String(h).trim().toUpperCase());
    if (hereLabels === 'pretty') M.grid[3] = MH.map(h => PRETTY[h] || h);
    if (otherLabels) {
      const keep = MH.map(h => !(otherLabels === 'no-status' && h === 'SET STATUS'));
      const OH = MH.map(h => (otherLabels === 'twin' ? (TWIN[h] || h) : otherLabels === 'pretty' ? (PRETTY[h] || h) : h))
        .filter((h, i) => keep[i]);
      const orow = o => MH.map(h => (o[h] === undefined ? '' : o[h])).filter((v, i) => keep[i]);
      other.sheets.push({ sheetId: 7301, name: '01 TRAINEE MASTER',
        grid: [['STAGING - invented data. Not a personnel record.'], [], [], OH,
          orow({ 'TRAINEE': 'Morgan Tally', 'EMPLOYEE ID': 'STG-J10-1', 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Dana Whitlock',
                 'START DATE': nyD(2026, 1, 5), 'CURRENT PHASE': 'Phase 4', 'SET STATUS': 'Cleared to Independent Practice',
                 'TRAINEE EMAIL': 'morgan.tally@example.invalid', 'PHASE START DATE': nyD(2026, 4, 1), 'SHIFT': 'A' }),
          orow({ 'TRAINEE': 'Indigo Marsh', 'EMPLOYEE ID': 'STG-J10-2', 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Dana Whitlock',
                 'START DATE': nyD(2026, 7, 6), 'CURRENT PHASE': 'Phase 2', 'SET STATUS': 'Active',
                 'TRAINEE EMAIL': 'indigo.marsh@example.invalid', 'PHASE START DATE': nyD(2026, 8, 3), 'SHIFT': 'A' }),
          orow({ 'TRAINEE': 'Alex Bramble', 'EMPLOYEE ID': 'STG-J10-3', 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Marcus Vane',
                 'START DATE': nyD(2025, 1, 6), 'CURRENT PHASE': 'Phase 4', 'SET STATUS': 'Cleared / Independent',
                 'TRAINEE EMAIL': 'alex.bramble.old@example.invalid', 'PHASE START DATE': nyD(2025, 3, 3), 'SHIFT': 'B' })],
        maxRows: 1000, maxCols: 26, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} });
    }
    return { rt, bookName: other.name };
  }
  const names = a => (a || []).map(x => x.name).sort();
  function views(rt) {
    const d = val(call(rt, DIV, 'refreshV1'), 'division').data;
    const arch = (d.archived || []).filter(a => a.name === 'Morgan Tally')[0] || {};
    return {
      people: names(d.people), incomplete: names(d.incomplete), stranded: names(d.stranded),
      archivedOnMaster: !!arch.onMaster, archivedListed: !!arch.name,
      supA: names(val(call(rt, SUPA, 'refreshV1'), 'supervisor').data.trainees),
      fto: names(val(call(rt, FTOE, 'refreshV1'), 'fto').data.trainees),
      warn: {
        division: (d.warnings || []).filter(w => UNREAD.test(w)).length,
        supervisor: (val(call(rt, SUPA, 'refreshV1'), 'supervisor').data.warnings || []).filter(w => UNREAD.test(w)).length,
        fto: (val(call(rt, FTOE, 'refreshV1'), 'fto').data.warnings || []).filter(w => UNREAD.test(w)).length,
        medical: (val(call(rt, MDE, 'refreshV1'), 'medical').data.warnings || []).filter(w => UNREAD.test(w)).length,
        trainee: (val(call(rt, TRE, 'refreshV1'), 'trainee').data.warnings || []).filter(w => UNREAD.test(w)).length,
        record: (val(call(rt, DIV, 'recordV1', ['Alex Bramble']), 'record').warnings || []).filter(w => UNREAD.test(w)).length
      }
    };
  }
  const base = views(world10('pretty', '').rt);
  const baseCanon = views(world10('canonical', '').rt);
  ok(J(base.people) === J(baseCanon.people) && J(base.supA) === J(baseCanon.supA) && J(base.fto) === J(baseCanon.fto) &&
     base.people.indexOf('Morgan Tally') < 0 && base.archivedListed && !base.archivedOnMaster,
     'control: this book read under the plain-English labels is the same as under the tracker\'s names; Morgan Tally is archived, not on the master (' +
     J({ people: base.people.length, supA: base.supA.length, fto: base.fto.length }) + ')');

  // The production shape: this book in plain English, the other book in the tracker's own names.
  {
    const { rt } = world10('pretty', 'twin');
    const v = views(rt);
    ok(J(v.people) === J(base.people) && J(v.incomplete) === J(base.incomplete) && J(v.stranded) === J(base.stranded),
       'the other book\'s master is left out: the Division\'s list, setup and stranded lists are this book\'s alone (' +
       J({ people: v.people.filter(n => /Morgan|Indigo/.test(n)), incomplete: v.incomplete.filter(n => /Morgan|Indigo/.test(n)) }) + ')');
    ok(v.supA.indexOf('Morgan Tally') < 0 && J(v.supA) === J(base.supA),
       'the A-shift supervisor is not shown the cleared trainee as an active one (' + J(v.supA) + ')');
    ok(J(v.fto) === J(base.fto), 'the officer\'s desk is as before (' + J(v.fto) + ')');
    ok(v.archivedListed && !v.archivedOnMaster, 'the archive entry is not called "also on the trainee master"');
    ok(J(v.warn) === J({ division: 1, supervisor: 1, fto: 1, medical: 1, trainee: 1, record: 1 }),
       'every role, and the record, is told once that the other book\'s master was left out and why (' + J(v.warn) + ')');
    const rep = call(rt, DIV, 'traineeReportHtmlV1', ['Alex Bramble']);
    ok(rep.ok && /lines up with this spreadsheet(&#39;|')s (&quot;|")Program status(&quot;|") column/.test(String(rep.value.html || rep.value)),
       'and the printable report lists it among what was left out');
    const b0 = bookSnap(rt);
    const co = call(rt, DIV, 'createCoachingV1', ['Morgan Tally', 'Synthetic probe: a coaching note for the cleared trainee.']);
    ok(!co.ok && /No active trainee named "Morgan Tally"/.test(co.error.message) && bookSnap(rt) === b0,
       'a coaching note for the cleared trainee is refused, nothing written (' + errOf(co).slice(0, 90) + ')');
    const b1 = bookSnap(rt);
    const rl = call(rt, DIV, 'releaseTraineeV1', ['Morgan Tally', REASON, '']);
    ok(!rl.ok && bookSnap(rt) === b1, 'clearing them is refused (as before), nothing written (' + errOf(rl).slice(0, 90) + ')');
    const signIn = ['morgan.tally@example.invalid', 'indigo.marsh@example.invalid', 'alex.bramble.old@example.invalid']
      .map(e => val(call(rt, e, 'refreshV1'), 'sign-in').viewer.role);
    ok(J(signIn) === J(['NONE', 'NONE', 'NONE']), 'no address from the left-out master signs in (' + J(signIn) + ')');
  }

  // A master with no status column at all is left out the same way.
  {
    const { rt } = world10('pretty', 'no-status');
    const v = views(rt);
    ok(J(v.people) === J(base.people) && v.warn.division === 1 && v.warn.trainee === 1,
       'another book\'s master with no status column: left out, and said (' + J({ extra: v.people.filter(n => /Morgan|Indigo/.test(n)), warn: v.warn.division }) + ')');
  }

  // Controls: where the status column lines up, the other book's master is read as before.
  [['pretty', 'pretty', 'both books in plain English'], ['canonical', 'twin', 'this book in the tracker\'s names, the other as the second tracker has them']]
    .forEach(([h, o, label]) => {
      const { rt } = world10(h, o);
      const d = val(call(rt, DIV, 'refreshV1'), 'division').data;
      const im = (d.people || []).filter(p => p.name === 'Indigo Marsh');
      const sup = names(val(call(rt, SUPA, 'refreshV1'), 'supervisor').data.trainees);
      const warned = (d.warnings || []).some(w => /01 TRAINEE MASTER has no column that lines up/.test(w));
      ok(names(d.people).indexOf('Morgan Tally') < 0 && im.length === 1 && im[0].status === 'Active' && sup.indexOf('Indigo Marsh') >= 0 &&
         sup.indexOf('Morgan Tally') < 0 && !warned,
         'control, ' + label + ': the cleared trainee reads as cleared, the active one is listed from the other book, nothing is said (' +
         J({ indigo: im.map(p => p.status), supA: sup.filter(n => /Morgan|Indigo/.test(n)), warned }) + ')');
    });
}

/* ================================================================== */
section('JI11  a twin row whose SKILL ID differs only in inner whitespace is the same item');
/* ================================================================== */
{
  function obWorld11() {
    const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
    PR.seedStaging(rt, { clock: T0, fixtures: ['other-book'] });
    tab(rt, EV_TAB).grid = tab(rt, EV_TAB).grid.slice(0, 3).concat([H19.slice()]);
    const st = rt.state(), otherId = st.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS;
    const sd = { sheetId: 7111, name: EV_TAB, grid: [['STAGING - invented data. Not a personnel record.'], [], [], H19.slice()],
      maxRows: 1000, maxCols: 30, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} };
    st.books[otherId].sheets.push(sd);
    return { rt, other: sd, otherId };
  }
  const row11 = o => {
    const r = Object.assign({ 'TRAINEE': 'Alex Bramble', 'FTO': 'Dana Whitlock', 'CONTEXT': 'Skills lab', 'STAGE': 'P',
      'OUTCOME': 'Successful', 'VALIDATION RESULT': 'ACCEPTED', 'SOURCE FORM': 'SCEMS Skills Quick Log', 'SHIFT DATE': AT(0, 0, 0),
      'SKILL': 'IV access' }, o);
    return H19.map(h => (r[h] === undefined ? '' : r[h]));
  };
  function look11(w, rid) {
    const rec = val(call(w.rt, DIV, 'recordV1', ['Alex Bramble']), 'record');
    const sec = rec.sections.filter(x => x.key === 'EVIDENCE')[0] || { current: [], earlier: [] };
    const got = sec.current.concat(sec.earlier).filter(x => (x.fields || []).some(f => /response id/i.test(f.label) && f.value === rid));
    const pr = w.rt.editorRun(PR.OWNER, 'mergePlanV1_', [w.otherId, EV_TAB]);
    if (pr.error) throw new Error('mergePlanV1_: ' + (pr.error.message || pr.error));
    const p = pr.result;
    return { got, flagged: got.filter(x => x.possibleDuplicate).length, items: ofRid(evItems(w.rt), rid).length,
             plan: [p.total, p.present, p.missing.length], where: got.map(x => x.row > 0 ? 'here' : 'other') };
  }
  const NB = ' ';
  // [here SKILL ID, other book's SKILL ID, ms after this book's row, label]
  [['SK-1', 'SK-1', 2000, 'control \'SK-1\' / \'SK-1\''],
   ['SK 1', 'SK  1', 2000, '\'SK 1\' / \'SK  1\' (two spaces)'],
   ['SK 1', 'SK' + NB + '1', 2000, '\'SK 1\' / \'SK\'+NBSP+\'1\''],
   ['SK  1', ' sk 1 ', 2000, '\'SK  1\' / \' sk 1 \' (case and outer spaces too)'],
   ['SK 1', 'SK  1', 0, '\'SK 1\' / \'SK  1\' written at the same moment']].forEach(([idH, idO, dt, label], n) => {
    const w = obWorld11(), rid = 'R-S11-' + n;
    tab(w.rt, EV_TAB).grid.push(row11({ 'EVENT ID': 'STG-S11-H' + n, 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': idH, 'SOURCE RESPONSE ID': rid }));
    w.other.grid.push(row11({ 'EVENT ID': 'STG-S11-T' + n, 'TIMESTAMP': AT(21, 0, 0, dt), 'SKILL ID': idO, 'SOURCE RESPONSE ID': rid }));
    const r = look11(w, rid);
    ok(J(r.where) === J(['here']) && r.flagged === 0 && r.items === 0 && J(r.plan) === J([1, 1, 0]),
       label + ': shown once from this book, unflagged, no Settle item; the plan says 1 present (' +
       J({ where: r.where, flagged: r.flagged, items: r.items, plan: r.plan }) + ')');
  });
  // Controls: two different SKILL IDs are two items, with or without inner spaces.
  [['SK 1', 'SK 2'], ['SK-1', 'SK-11']].forEach(([idH, idO], n) => {
    const w = obWorld11(), rid = 'R-S11-C' + n;
    tab(w.rt, EV_TAB).grid.push(row11({ 'EVENT ID': 'STG-S11-HC' + n, 'TIMESTAMP': AT(21, 0, 0), 'SKILL ID': idH, 'SOURCE RESPONSE ID': rid }));
    w.other.grid.push(row11({ 'EVENT ID': 'STG-S11-TC' + n, 'TIMESTAMP': AT(21, 0, 2), 'SKILL ID': idO, 'SOURCE RESPONSE ID': rid }));
    const r = look11(w, rid);
    ok(J(r.where.slice().sort()) === J(['here', 'other']) && r.flagged === 0 && J(r.plan) === J([1, 0, 1]),
       'control, \'' + idH + '\' / \'' + idO + '\': two items - shown from both books, unflagged, the plan adds it (' +
       J({ where: r.where, flagged: r.flagged, plan: r.plan }) + ')');
  });
}

/* ---------------- JI12 and after: another book's master, row 4 chosen per case ---------------- */
const PRETTY_M = { 'ENTRY PROFILE': 'How they came in', 'ASSIGNED FTO': 'Training officer', 'START DATE': 'Started',
  'SET STATUS': 'Program status', 'TRAINEE EMAIL': 'Email address', 'PHASE START DATE': 'Phase started' };
const TWIN_M = { 'ENTRY PROFILE': 'Entry Profile', 'ASSIGNED FTO': 'Assigned FTO', 'START DATE': 'Start Date',
  'SET STATUS': 'Set Status', 'TRAINEE EMAIL': 'Trainee Email', 'PHASE START DATE': 'PHASE START DATE' };
const nyDM = (y, m, d) => new GE.RealDate(GE.zonedToUtc(y, m, d, 12, 0, 0, GE.DEFAULT_TZ));
// Morgan Tally: archived here (archive fixture), cleared in the other book. Indigo Marsh: active, only in the other book.
const PEOPLE_M = [
  { 'TRAINEE': 'Morgan Tally', 'EMPLOYEE ID': 'STG-M-1', 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Dana Whitlock',
    'START DATE': nyDM(2026, 1, 5), 'CURRENT PHASE': 'Phase 4', 'SET STATUS': 'Cleared to Independent Practice',
    'TRAINEE EMAIL': 'morgan.tally@example.invalid', 'PHASE START DATE': nyDM(2026, 4, 1), 'SHIFT': 'A' },
  { 'TRAINEE': 'Indigo Marsh', 'EMPLOYEE ID': 'STG-M-2', 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Dana Whitlock',
    'START DATE': nyDM(2026, 7, 6), 'CURRENT PHASE': 'Phase 2', 'SET STATUS': 'Active',
    'TRAINEE EMAIL': 'indigo.marsh@example.invalid', 'PHASE START DATE': nyDM(2026, 8, 3), 'SHIFT': 'A' }];
/** opts.here: 'canonical' (as seeded) | 'pretty' (the live book's plain English) | 'both' (SET STATUS plus an empty
 *  'Program status' at the end) | 'pretty+set' (plain English plus an empty 'SET STATUS' at the end) | 'none' (no
 *  status column: SET STATUS relabelled 'STATUS NOTE');
 *  opts.other: H -> the other book's label for the column the tracker calls H (null: no other master);
 *  opts.statusIn: which of the other book's columns holds the status values ('main' by default, or the extra's label);
 *  opts.extra: [[label]] more columns on the other book's row 4, empty unless statusIn names one. */
function masterWorld(opts) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: ['other-book', 'archive'] });
  const st = rt.state(), otherId = st.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS, other = st.books[otherId];
  const M = tab(rt, '01 TRAINEE MASTER'), MH = M.grid[3].map(h => String(h).trim().toUpperCase());
  const pad = label => { M.grid[3] = M.grid[3].concat([label]); for (let i = 4; i < M.grid.length; i++) if (M.grid[i]) M.grid[i] = M.grid[i].concat(['']); };
  if (opts.here === 'pretty' || opts.here === 'pretty+set') M.grid[3] = MH.map(h => PRETTY_M[h] || h);
  if (opts.here === 'both') pad('Program status');
  if (opts.here === 'pretty+set') pad('SET STATUS');
  if (opts.here === 'none') M.grid[3] = MH.map(h => h === 'SET STATUS' ? 'STATUS NOTE' : h);
  if (opts.other) {
    const statusIn = opts.statusIn || 'main';
    const OH = MH.map(h => opts.other(h)).concat((opts.extra || []).map(x => x[0]));
    const rows = PEOPLE_M.map(o => MH.map(h => (h === 'SET STATUS' && statusIn !== 'main') ? '' : (o[h] === undefined ? '' : o[h]))
      .concat((opts.extra || []).map(x => (x[0] === statusIn ? o['SET STATUS'] : ''))));
    other.sheets.push({ sheetId: 7401, name: '01 TRAINEE MASTER', grid: [['STAGING - invented data. Not a personnel record.'], [], [], OH].concat(rows),
      maxRows: 1000, maxCols: 40, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} });
  }
  return { rt, otherId, bookName: other.name };
}
const MW_SUPA = PR.identityByKey('supervisor').email;
/** What the Division sees of the two: names with status, and the lines about a left-out master. */
function lookM(rt) {
  const d = val(call(rt, DIV, 'refreshV1'), 'division').data;
  const arch = (d.archived || []).filter(a => a.name === 'Morgan Tally')[0] || {};
  return { people: (d.people || []).filter(p => /Morgan|Indigo/.test(p.name)).map(p => p.name + ':' + (p.status || '')).sort(),
           warn: (d.warnings || []).filter(w => /01 TRAINEE MASTER/.test(w)), archivedOnMaster: !!arch.onMaster };
}

/* ================================================================== */
section('JI12  a status column of the other book that does not line up leaves its master out, even beside one that does');
/* ================================================================== */
{
  const twin = h => TWIN_M[h] || h, pretty = h => PRETTY_M[h] || h;
  const LEFT_OUT = /left out\./;
  // The reviewer's shape: the status values under 'Set Status', and an empty 'Program status' added beside it.
  {
    const { rt } = masterWorld({ here: 'pretty', other: twin, extra: [['Program status']] });
    const v = lookM(rt);
    ok(J(v.people) === J([]) && v.warn.length === 1 && /"Set Status"/.test(v.warn[0]) && /"Program status"/.test(v.warn[0]) && LEFT_OUT.test(v.warn[0]),
       '\'Set Status\' holds the values, an empty \'Program status\' beside it: left out, and the warning names both (' + J({ people: v.people, warn: v.warn.map(w => w.slice(0, 150)) }) + ')');
    const sup = val(call(rt, MW_SUPA, 'refreshV1'), 'supervisor').data.trainees.map(t => t.name);
    ok(sup.indexOf('Morgan Tally') < 0 && !v.archivedOnMaster, 'the cleared trainee is not on the A-shift desk, and the archive does not call them "also on the trainee master"');
    const b0 = bookSnap(rt);
    const co = call(rt, DIV, 'createCoachingV1', ['Morgan Tally', 'Synthetic probe: a coaching note for the cleared trainee.']);
    ok(!co.ok && /No active trainee named "Morgan Tally"/.test(co.error.message) && bookSnap(rt) === b0,
       'coaching for the cleared trainee is refused, nothing written (' + errOf(co).slice(0, 80) + ')');
  }
  // Other spellings the tracker's alias table knows, holding the values beside a lined-up empty column.
  [['\'SET-STATUS\' holds the values, an empty \'Program status\' beside it', { here: 'pretty', other: pretty, statusIn: 'SET-STATUS', extra: [['SET-STATUS']] }],
   ['this book says SET STATUS; the other book\'s \'Program status\' holds the values beside an empty \'SET STATUS\'',
    { here: 'canonical', other: h => h, statusIn: 'Program status', extra: [['Program status']] }]].forEach(([label, o]) => {
    const v = lookM(masterWorld(o).rt);
    ok(J(v.people) === J([]) && v.warn.length === 1 && LEFT_OUT.test(v.warn[0]), label + ': left out, and said (' + J({ people: v.people, warn: v.warn.length }) + ')');
  });
  // The rule reads labels, not cells: a stray empty status column beside the one that lines up is left out too (fail closed).
  {
    const v = lookM(masterWorld({ here: 'pretty', other: pretty, extra: [['Set Status']] }).rt);
    ok(J(v.people) === J([]) && v.warn.length === 1, 'an empty \'Set Status\' beside the lined-up \'Program status\': left out, and said (' + J({ people: v.people, warn: v.warn.length }) + ')');
  }
  // Controls, read as before: one status column that lines up, in either spelling.
  [['both books in plain English', { here: 'pretty', other: pretty }], ['this book SET STATUS, the other \'Set Status\'', { here: 'canonical', other: twin }]]
    .forEach(([label, o]) => {
      const v = lookM(masterWorld(o).rt);
      ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0, 'control, ' + label + ': read as before, nothing said (' + J(v) + ')');
    });
}

/* ================================================================== */
section('JI13  a book with two status columns reads another book lined up with either');
/* ================================================================== */
{
  const twin = h => TWIN_M[h] || h, pretty = h => PRETTY_M[h] || h;
  // The reviewer's scenario J: this book has SET STATUS and an empty 'Program status'; the other book says 'Program status'.
  {
    const { rt } = masterWorld({ here: 'both', other: pretty });
    const v = lookM(rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0,
       'this book SET STATUS plus \'Program status\', the other book \'Program status\': read, nothing said (' + J(v) + ')');
    const sup = val(call(rt, MW_SUPA, 'refreshV1'), 'supervisor').data.trainees.map(t => t.name);
    ok(sup.indexOf('Indigo Marsh') >= 0 && sup.indexOf('Morgan Tally') < 0, 'the A-shift desk shows the active trainee of the other book, not the cleared one (' + J(sup.filter(n => /Indigo|Morgan/.test(n))) + ')');
  }
  // The same the other way round: this book in plain English with an empty SET STATUS added at the end.
  {
    const v = lookM(masterWorld({ here: 'pretty+set', other: pretty }).rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0,
       'this book \'Program status\' plus an empty SET STATUS, the other book \'Program status\': read, nothing said (' + J(v) + ')');
  }
  // Each of the other book's two status columns lines up with one here: nothing is stray.
  {
    const v = lookM(masterWorld({ here: 'both', other: twin, extra: [['Program status']] }).rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0,
       'this book has both; the other\'s \'Set Status\' holds the values beside an empty \'Program status\': read, nothing said (' + J(v) + ')');
  }
  // Controls, the same before and after: lined up with the first column; nothing lined up at all.
  {
    const v = lookM(masterWorld({ here: 'both', other: h => h }).rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0, 'control, this book has both, the other SET STATUS: read, nothing said (' + J(v) + ')');
    const w = lookM(masterWorld({ here: 'both', other: h => h === 'SET STATUS' ? 'Program status (current)' : h }).rt);
    ok(J(w.people) === J([]) && w.warn.length === 1 && /left out\./.test(w.warn[0]),
       'control, this book has both, the other \'Program status (current)\': left out, and said (' + J({ people: w.people, warn: w.warn.length }) + ')');
  }
}

/* ================================================================== */
section('JI14  the left-out master\'s warning says what the owner does; the report refusal says what was not searched');
/* ================================================================== */
{
  const twin = h => TWIN_M[h] || h, pretty = h => PRETTY_M[h] || h;
  const REMEDY = 'The owner renames that book\'s existing status column in row 4 to "Program status" (do not add a new column), or takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.';
  const has = (w, sub) => String(w).indexOf(sub) >= 0;
  const PERSONAL = /Morgan|Indigo|Tally|Marsh|Dana Whitlock|example\.invalid|STG-M-/;
  const MDE14 = PR.identityByKey('medical').email, FTOE14 = PR.identityByKey('fto').email, TRE14 = PR.identityByKey('trainee').email;
  function masterLines(rt) {
    const of = (who, role) => (val(call(rt, who, 'refreshV1'), role).data.warnings || []).filter(w => /01 TRAINEE MASTER/.test(w));
    return { division: of(DIV, 'division'), supervisor: of(MW_SUPA, 'supervisor'), fto: of(FTOE14, 'fto'), medical: of(MDE14, 'medical'),
             trainee: of(TRE14, 'trainee'),
             record: (val(call(rt, DIV, 'recordV1', ['Alex Bramble']), 'record').warnings || []).filter(w => /01 TRAINEE MASTER/.test(w)) };
  }
  // The production shape: this book in plain English, the other in the tracker's own names.
  const { rt, otherId } = masterWorld({ here: 'pretty', other: twin });
  {
    const L = masterLines(rt), counts = {}, all = [];
    Object.keys(L).forEach(k => { counts[k] = L[k].filter(w => has(w, REMEDY)).length; all.push.apply(all, L[k]); });
    ok(J(counts) === J({ division: 1, supervisor: 1, fto: 1, medical: 1, trainee: 1, record: 1 }) && all.every(w => w.endsWith(REMEDY)),
       'every role, and the record, is told what the owner does: rename that book\'s own status column, or stop listing it (' + J(counts) + ')');
    ok(all.length === 6 && all.every(w => !has(w, otherId) && !PERSONAL.test(w)),
       'and the line carries no file id and no personnel value (' + J({ lines: all.length }) + ')');
  }
  // The JI12 shape (a stray 'Set Status' beside an empty 'Program status'), and a book with no status column here.
  {
    const w = lookM(masterWorld({ here: 'pretty', other: twin, extra: [['Program status']] }).rt).warn;
    ok(w.length === 1 && /"Set Status"/.test(w[0]) && w[0].endsWith(REMEDY), 'the stray-column line ends the same way (' + J(w.map(x => x.slice(-60))) + ')');
    const n = lookM(masterWorld({ here: 'none', other: h => h }).rt).warn;
    ok(n.length === 1 && n[0].endsWith('The owner restores this spreadsheet\'s status column in row 4 of 01 TRAINEE MASTER, or takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.'),
       'with no status column here, the owner restores it here, or stops listing the book (' + J(n.map(x => x.slice(-80))) + ')');
  }
  // The printable report for a name that is only on the left-out master.
  {
    const b0 = bookSnap(rt);
    const rep = call(rt, DIV, 'traineeReportHtmlV1', ['Indigo Marsh']);
    const m = rep.ok ? 'BUILT' : rep.error.message;
    ok(!rep.ok && m.indexOf('No trainee named "Indigo Marsh" on the master. Not searched: ') === 0 &&
       /its tab 01 TRAINEE MASTER has no column that lines up with this spreadsheet's "Program status" column/.test(m) && has(m, REMEDY) &&
       !has(m, otherId) && bookSnap(rt) === b0,
       'a report for a name only on the left-out master is refused, and the refusal says which master was not searched and why (' +
       J(m.replace(/Indigo Marsh/g, '<name>').slice(0, 110)) + ')');
  }
  // Controls: nothing left out, the refusal is as before; the other book is read, so its active trainee has a report.
  {
    const r2 = masterWorld({ here: 'pretty', other: pretty }).rt;
    const none = call(r2, DIV, 'traineeReportHtmlV1', ['Quill Nobody']);
    ok(!none.ok && none.error.message === 'No trainee named "Quill Nobody" on the master.', 'control, nothing left out: the refusal is as before (' + errOf(none) + ')');
    const rep2 = call(r2, DIV, 'traineeReportHtmlV1', ['Indigo Marsh']);
    ok(rep2.ok, 'control, the other book read: its active trainee\'s report is built (' + (rep2.ok ? 'built' : errOf(rep2)) + ')');
  }
}

/* ================================================================== */
section('JI15  an open urgent concern for a name on no trainee master is listed on the Division desk, read only');
/* ================================================================== */
{
  const twin = h => TWIN_M[h] || h;
  const UTAB = '04 URGENT CONCERNS RAW', TITLE = 'Open urgent concern for a name on no trainee master';
  const MDE15 = PR.identityByKey('medical').email;
  const UBASE = { 'CALLED?': 'Yes', 'YOUR NAME': 'Dana Whitlock', 'WHAT HAPPENED': 'STAGING (invented): JI15 urgent concern probe.',
                  'OWNER': 'Division Chief of Training' };
  /** Append one 04 row to a sheet by its own row 4; returns the sheet row it lands on. */
  const addU = (sd, o) => { const H = hdr(sd); sd.grid.push(H.map(h => o[h] === undefined ? '' : o[h])); return sd.grid.length; };
  // This book in plain English, the other book's master in the twin's labels (left out, JI10). Morgan Tally is
  // archived here; Rosa Quill is cleared on this book's master; Alex Bramble is active here (seed concern, row 5).
  const { rt, otherId, bookName } = masterWorld({ here: 'pretty', other: twin });
  const U = tab(rt, UTAB);
  const at = (d) => nyDM(2026, 8, d);
  const rows = {
    misspelt: addU(U, Object.assign({ 'TIMESTAMP': at(12), 'TRAINEE INVOLVED': 'Alex Bramblee' }, UBASE)),
    leftOut: addU(U, Object.assign({ 'TIMESTAMP': at(13), 'TRAINEE INVOLVED': 'Indigo Marsh' }, UBASE)),
    marked: addU(U, Object.assign({ 'TIMESTAMP': at(14), 'TRAINEE INVOLVED': 'Quill Marked', 'STATUS': 'Resolved' }, UBASE)),
    archived: addU(U, Object.assign({ 'TIMESTAMP': at(9), 'TRAINEE INVOLVED': 'Morgan Tally' }, UBASE)),
    closed: addU(U, Object.assign({ 'TIMESTAMP': at(8), 'TRAINEE INVOLVED': 'Rosa Quill' }, UBASE)),
    resolved: addU(U, Object.assign({ 'TIMESTAMP': at(7), 'TRAINEE INVOLVED': 'Quill Resolved', 'RESOLUTION (TCO)': 'Handled by the TCO.' }, UBASE)),
    unnamed: addU(U, Object.assign({ 'TIMESTAMP': at(6), 'TRAINEE INVOLVED': '' }, UBASE))
  };
  // A concern on the other book's own 04 tab, for a name on no master: named by its row in that book.
  const other = rt.state().books[otherId];
  const OU = { sheetId: 7402, name: UTAB, grid: [['STAGING - invented data. Not a personnel record.'], [], [], U.grid[3].slice()],
               maxRows: 1000, maxCols: 26, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} };
  other.sheets.push(OU);
  const otherRow = addU(OU, Object.assign({ 'TIMESTAMP': at(11), 'TRAINEE INVOLVED': 'Quill Elsewhere' }, UBASE));

  const b0 = bookSnap(rt), o0 = JSON.stringify(other.sheets.map(x => [x.name, x.grid]));
  const desk = val(call(rt, DIV, 'refreshV1'), 'division');
  const d = desk.data, u = d.urgentNoMaster || {};
  const list = (u.list || []).map(c => c.trainee + '|' + c.when + '|' + c.ref + '|' + (c.note ? 'note' : ''));
  const want = [
    'Quill Marked|' + at(14).toDateString() + '|' + UTAB + ' row ' + rows.marked + '|note',
    'Indigo Marsh|' + at(13).toDateString() + '|' + UTAB + ' row ' + rows.leftOut + '|',
    'Alex Bramblee|' + at(12).toDateString() + '|' + UTAB + ' row ' + rows.misspelt + '|',
    'Quill Elsewhere|' + at(11).toDateString() + '|' + UTAB + ' row ' + otherRow + ' in ' + bookName + '|'];
  ok(u.read === true && u.total === 4 && J(list) === J(want),
     'the misspelt name, the name only on the left-out master, the one marked closed with no resolution, and the other book\'s ' +
     'row are listed, newest first, each with its date and its own row (' + J({ read: u.read, total: u.total, list: list.map(x => x.split('|').slice(0, 1).concat(x.split('|').slice(2)).join('|')) }) + ')');
  ok(['Alex Bramble', 'Morgan Tally', 'Rosa Quill', 'Quill Resolved'].every(n => !(u.list || []).some(c => c.trainee === n)) &&
     !(u.list || []).some(c => !c.trainee || /nobody is named/.test(c.trainee)),
     'not listed: an active trainee, an archived one, a cleared one on the master, a resolved concern, a row that names nobody');
  const md = val(call(rt, MDE15, 'refreshV1'), 'medical').data;
  const mdNames = (md.cases || []).map(c => c.trainee);
  ok((u.list || []).every(c => mdNames.indexOf(c.trainee) >= 0) && mdNames.indexOf('Quill Resolved') < 0 && md.total === 8,
     'the same open rule as the Medical Director\'s list: every name listed is open there too, and the resolved one is on neither; ' +
     'its 8 = the seeded one, the six open ones added here and the other book\'s ('  +
     J({ medicalTotal: md.total }) + ')');
  ok(J(Object.keys((md.cases || [])[0] || {}).sort()) === J(['ambiguous', 'at', 'book', 'caution', 'category', 'from', 'named', 'note', 'row', 'trainee', 'what', 'when'].sort()),
     'the Medical Director\'s cases carry the same fields as before (no row reference added there)');
  ok(J(Object.keys((u.list || [])[0] || {}).sort()) === J(['note', 'ref', 'trainee', 'when']),
     'the Division gets the name, date, row and note only - not the account of what happened');
  ok(bookSnap(rt) === b0 && JSON.stringify(other.sheets.map(x => [x.name, x.grid])) === o0, 'nothing is written to either book');

  // The page: the Decide tab (the desk opens on it) lists them, read only.
  const p = bootPage(desk);
  const html = p.html();
  const cards = html.split('data-urgent-nomaster="1"').length - 1;
  const sectionHtml = html.slice(html.indexOf(TITLE));
  ok(html.indexOf(TITLE) >= 0 && cards === 4 && ['Alex Bramblee', 'Indigo Marsh', 'Quill Marked', 'Quill Elsewhere'].every(n => sectionHtml.indexOf(n) >= 0) &&
     sectionHtml.indexOf(UTAB + ' row ' + rows.misspelt) >= 0 && sectionHtml.indexOf('in ' + bookName) >= 0 && !/onclick="[^"]*Bramblee/.test(html),
     'the Division desk shows "' + TITLE + '" with each one, its date and row, as plain cards (' + J({ cards }) + ')');

  // With none, the desk says 0 and paints nothing; with the 04 tab gone, it says it could not list them.
  const plain = masterWorld({ here: 'pretty', other: h => PRETTY_M[h] || h }).rt;
  const pd = val(call(plain, DIV, 'refreshV1'), 'division');
  ok(pd.data.urgentNoMaster && pd.data.urgentNoMaster.read === true && pd.data.urgentNoMaster.total === 0 && bootPage(pd).html().indexOf(TITLE) < 0,
     'no such concern: 0, and nothing painted (' + J(pd.data.urgentNoMaster) + ')');
  const gone = masterWorld({ here: 'pretty', other: h => PRETTY_M[h] || h }).rt;
  book(gone).sheets = book(gone).sheets.filter(x => x.name !== UTAB);
  const gd = val(call(gone, DIV, 'refreshV1'), 'division');
  ok(gd.data.urgentNoMaster && gd.data.urgentNoMaster.read === false && /Not listed here/.test(bootPage(gd).html().slice(bootPage(gd).html().indexOf(TITLE))),
     'with 04 URGENT CONCERNS RAW gone, the desk says they could not be listed (' + String(J(gd.data.urgentNoMaster && gd.data.urgentNoMaster.why) || '').slice(0, 90) + ')');
}

/* ================================================================== */
section('JI16  the Decide tab counts the open urgent concerns it lists, and its headline does not say "Nothing waiting" over them');
/* ================================================================== */
{
  const UTAB = '04 URGENT CONCERNS RAW', TITLE = 'Open urgent concern for a name on no trainee master';
  const UBASE = { 'CALLED?': 'Yes', 'YOUR NAME': 'Dana Whitlock', 'WHAT HAPPENED': 'STAGING (invented): JI16 urgent concern probe.',
                  'OWNER': 'Division Chief of Training' };
  const addU = (sd, o) => { const H = hdr(sd); sd.grid.push(H.map(h => o[h] === undefined ? '' : o[h])); };
  /** The staging desk with no sign-off and no decision waiting (20 and 12 emptied below row 4), then `edit` applied. */
  function emptyQueueDesk(edit) {
    const { rt } = masterWorld({ here: 'pretty', other: h => PRETTY_M[h] || h });
    ['20 SKILL VALIDATION QUEUE', '12 DECISION QUEUE'].forEach(n => { const q = tab(rt, n); if (q) q.grid = q.grid.slice(0, 4); });
    edit(rt);
    const desk = val(call(rt, DIV, 'refreshV1'), 'division');
    const html = bootPage(desk).html();
    const tabM = html.match(/role="tab"[^>]*>Decide(<span class="ct">(\d+)<\/span>)?/);
    const pane = html.slice(html.indexOf('<div class="pane">'));
    return { d: desk.data, badge: tabM ? Number(tabM[2] || 0) : -1,
             headline: (pane.match(/<b>(Nothing waiting|No sign-off waiting|Not known)<\/b>/) || [])[1] || '',
             cards: html.split('data-urgent-nomaster="1"').length - 1, pane };
  }
  // The reviewer's shape (u15q.js page1, sk.js urgent1): open concerns for names on no master, the queue empty.
  {
    const v = emptyQueueDesk(rt => ['Zed Nomasterly', 'Quill Nomaster', 'Wren Misspelt'].forEach((n, i) =>
      addU(tab(rt, UTAB), Object.assign({ 'TIMESTAMP': nyDM(2026, 8, 10 + i), 'TRAINEE INVOLVED': n }, UBASE))));
    ok((v.d.queue || []).length === 0 && v.d.urgentNoMaster.total === 3 && v.cards === 3 && v.badge === 3,
       'the Decide tab counts the 3 concerns it lists (' + J({ queue: (v.d.queue || []).length, total: v.d.urgentNoMaster.total, cards: v.cards, badge: v.badge }) + ')');
    ok(v.headline === 'No sign-off waiting' && v.pane.indexOf('Nothing waiting') < 0,
       'and the headline over them is "No sign-off waiting", not "Nothing waiting" (' + v.headline + ')');
  }
  // sk.js no04: 04 URGENT CONCERNS RAW gone.
  {
    const v = emptyQueueDesk(rt => { book(rt).sheets = book(rt).sheets.filter(x => x.name !== UTAB); });
    ok(v.d.urgentNoMaster.read === false && v.headline === 'Not known' && v.pane.indexOf('Nothing waiting') < 0 &&
       /it is not known whether an urgent concern for a name on no trainee master is open: 04 URGENT CONCERNS RAW is not in this spreadsheet/.test(v.pane) &&
       /Not listed here/.test(v.pane.slice(v.pane.indexOf(TITLE))) && v.badge === 0,
       'with 04 gone the headline says "Not known" and why, not "Nothing waiting"; nothing is counted (' + J({ headline: v.headline, badge: v.badge }) + ')');
  }
  // Control (sk.js control): nothing open, nothing listed: "Nothing waiting", no count, no section.
  {
    const v = emptyQueueDesk(() => {});
    ok(v.d.urgentNoMaster.read === true && v.d.urgentNoMaster.total === 0 && v.headline === 'Nothing waiting' && v.badge === 0 && v.pane.indexOf(TITLE) < 0,
       'control: nothing listed - "Nothing waiting", no count (' + J({ headline: v.headline, badge: v.badge }) + ')');
  }
}

/* ================================================================== */
section('JI17  a status kept under a label the portal does not know, beside an empty \'Program status\', leaves the master out');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h;
  const FTOE17 = PR.identityByKey('fto').email;
  const openOf = rt => { const r = rt.editorRun(PR.OWNER, 'traineesV1_', []); if (r.error) throw new Error('traineesV1_: ' + (r.error.message || r.error));
    return r.result.filter(t => !t.closed).map(t => t.name); };
  const namesIn = (rt, who, role) => J(val(call(rt, who, 'refreshV1'), role).data).match(/Morgan Tally|Indigo Marsh/g) || [];
  // The reviewer's lbl.js cases a, b and m: the other book's status values under the label, an empty 'Program status' that lines up.
  [['a', 'Status'], ['b', 'Program Status (current)'], ['m', '\uFF30rogram status']].forEach(([k, label]) => {
    const { rt } = masterWorld({ here: 'pretty', other: h => h === 'SET STATUS' ? label : pretty(h), extra: [['Program status']] });
    const v = lookM(rt);
    ok(J(v.people) === J([]) && v.warn.length === 1 && v.warn[0].indexOf('has a status column "' + label + '" that lines up with no status column here') >= 0 && /left out\./.test(v.warn[0]),
       'case ' + k + ', the values under ' + J(label) + ': left out, and said, naming the column (' + J({ people: v.people, warn: v.warn.length }) + ')');
    const supA = namesIn(rt, MW_SUPA, 'supervisor'), fto = namesIn(rt, FTOE17, 'fto');
    const signIn = ['morgan.tally@example.invalid', 'indigo.marsh@example.invalid'].map(e => val(call(rt, e, 'refreshV1'), 'sign-in').viewer.role);
    const open = openOf(rt);
    ok(supA.indexOf('Morgan Tally') < 0 && fto.indexOf('Morgan Tally') < 0 && J(signIn) === J(['NONE', 'NONE']) && open.indexOf('Morgan Tally') < 0,
       'case ' + k + ': the cleared trainee is on no desk, signs in nowhere, and is not in the form-choice input (traineesV1_ not closed) (' +
       J({ supA: supA.length, fto: fto.length, signIn, inFormInput: open.indexOf('Morgan Tally') >= 0 }) + ')');
  });
  // Controls: a label that lines up with nothing but is not a status ('Phase status', 'Status note') beside the lined-up
  // 'Program status' holding the values: read as before.
  ['Phase status', 'Status note'].forEach(label => {
    const { rt } = masterWorld({ here: 'pretty', other: pretty, extra: [[label]] });
    const v = lookM(rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0 && openOf(rt).indexOf('Morgan Tally') < 0,
       'control, an extra ' + J(label) + ' column: read as before, nothing said (' + J({ people: v.people, warn: v.warn.length }) + ')');
  });
}

/* ================================================================== */
section('JI18  the urgent list says when the archive, or the 04 trainee column, could not be read');
/* ================================================================== */
{
  const UTAB = '04 URGENT CONCERNS RAW', ATAB = '17 TRAINEE ARCHIVE', TITLE = 'Open urgent concern for a name on no trainee master';
  const MDE18 = PR.identityByKey('medical').email;
  const UBASE = { 'CALLED?': 'Yes', 'YOUR NAME': 'Dana Whitlock', 'WHAT HAPPENED': 'STAGING (invented): JI18 urgent concern probe.',
                  'OWNER': 'Division Chief of Training' };
  const addU = (sd, o) => { const H = hdr(sd); sd.grid.push(H.map(h => o[h] === undefined ? '' : o[h])); };
  /** Two open concerns (a misspelt name; Morgan Tally, who is on 17 TRAINEE ARCHIVE and on no master: the other book has
   *  none here), then `edit`; the desk as the page paints it. */
  function deskAfter(edit) {
    const { rt } = masterWorld({ here: 'pretty' });
    addU(tab(rt, UTAB), Object.assign({ 'TIMESTAMP': nyDM(2026, 8, 12), 'TRAINEE INVOLVED': 'Alex Bramblee' }, UBASE));
    addU(tab(rt, UTAB), Object.assign({ 'TIMESTAMP': nyDM(2026, 8, 11), 'TRAINEE INVOLVED': 'Morgan Tally' }, UBASE));
    edit(rt);
    const b0 = bookSnap(rt);
    const desk = val(call(rt, DIV, 'refreshV1'), 'division');
    const html = bootPage(desk).html();
    const i = html.indexOf(TITLE);
    return { rt, u: desk.data.urgentNoMaster || {}, sect: i < 0 ? '' : html.slice(i, i + 4000), html, unchanged: bookSnap(rt) === b0 };
  }
  const names = u => (u.list || []).map(c => c.trainee);
  // (a) 17 TRAINEE ARCHIVE gone: the archived name is listed too (more, not less), and the text says the archive was not read.
  {
    const v = deskAfter(rt => { book(rt).sheets = book(rt).sheets.filter(x => x.name !== ATAB); });
    ok(v.u.read === true && J(names(v.u)) === J(['Alex Bramblee', 'Morgan Tally']) && /^17 TRAINEE ARCHIVE is not in this spreadsheet/.test(v.u.archiveNote || ''),
       'with 17 TRAINEE ARCHIVE gone, the list still holds both and carries the archive note (' + J({ listed: names(v.u), archiveNote: String(v.u.archiveNote || '').slice(0, 50) }) + ')');
    ok(v.sect.indexOf('not the archive') < 0 && v.sect.indexOf('The archive was not read') >= 0 && v.sect.indexOf('17 TRAINEE ARCHIVE is not in this spreadsheet') >= 0 &&
       v.sect.indexOf('only on 17 TRAINEE ARCHIVE is listed here too') >= 0 && v.unchanged,
       'and the page does not say "not the archive": it says the archive was not read, and why; nothing written');
  }
  {
    const v = deskAfter(() => {});
    ok(J(names(v.u)) === J(['Alex Bramblee']) && !v.u.archiveNote && v.sect.indexOf('not the archive') >= 0 && v.sect.indexOf('The archive was not read') < 0,
       'control, the archive read: the archived name is not listed, and the text is as before (' + J(names(v.u)) + ')');
  }
  // (b) 04 has no column naming the trainee (u15w.js noWho): "Not listed here" with the reader's own warning.
  {
    const v = deskAfter(rt => { const U = tab(rt, UTAB), wi = hdr(U).indexOf('TRAINEE INVOLVED'); U.grid[3][wi] = 'PERSON'; });
    const why = '04 URGENT CONCERNS RAW has no column naming the trainee, so nothing on this screen can be attributed to a person.';
    const whyDiv = '04 URGENT CONCERNS RAW has no column naming the trainee, so it is not known whether an open urgent concern names someone on no trainee master.';
    ok(v.u.read === false && (v.u.why || '').indexOf(whyDiv) === 0 && /Not listed here/.test(v.sect) && v.sect.indexOf(whyDiv) >= 0,
       'with no trainee column on 04, the section says "Not listed here" and why (' + J({ read: v.u.read, why: String(v.u.why || '').slice(0, 60) }) + ')');
    const md = val(call(v.rt, MDE18, 'refreshV1'), 'medical').data;
    ok((md.warnings || []).some(w => w.indexOf(why) === 0) && md.total >= 3 && v.unchanged,
       'the Medical Director still sees every open row, with the same warning; nothing written (' + J({ mdTotal: md.total }) + ')');
  }
}

/* ================================================================== */
section('JI19  the owner\'s remedy fits the book: add a status column when it has none; remove or rename an empty stray one');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h, twin = h => TWIN_M[h] || h;
  const OUT = ', or takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.';
  const RENAME = 'The owner renames that book\'s existing status column in row 4 to "Program status" (do not add a new column)' + OUT;
  const lineOf = o => { const { rt, otherId } = masterWorld(o); const w = lookM(rt).warn; return { w, otherId }; };
  // (a) The other book has no status column at all (its status cells sit under a blank row-4 cell): add one, filled in.
  {
    const { w, otherId } = lineOf({ here: 'pretty', other: h => h === 'SET STATUS' ? '' : pretty(h) });
    const ADD = 'The owner adds a status column headed "Program status" to row 4 of that book\'s 01 TRAINEE MASTER, filled in for every row' + OUT;
    ok(w.length === 1 && w[0].endsWith(ADD) && w[0].indexOf('renames') < 0 && w[0].indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active/.test(w[0]),
       'no status column in that book: the owner adds one, filled in for every row, or stops listing it; no file id or value (' + J(w.map(x => x.slice(-110))) + ')');
  }
  // (b) The R5 case: the values in a 'Program status' that lines up, plus an empty stray 'Set Status': remove or rename the stray.
  {
    const { w, otherId } = lineOf({ here: 'pretty', other: pretty, extra: [['Set Status']] });
    const RM = 'The owner removes that book\'s empty column "Set Status" from row 4, or renames it to a label that is not a status, so the book has one status column' + OUT;
    ok(w.length === 1 && w[0].endsWith(RM) && w[0].indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active/.test(w[0]),
       'an empty stray status column: the owner removes or renames it, so the book has one status column (' + J(w.map(x => x.slice(-150))) + ')');
  }
  // Unchanged: a status column under a label that does not line up ('Set Status'; JI17's 'Status') is renamed; the JI12
  // shape, where the stray column holds the values, keeps the rename remedy (JI14 asserts it word for word).
  [['the twin\'s \'Set Status\'', { here: 'pretty', other: twin }],
   ['\'Set Status\' holding the values beside an empty \'Program status\'', { here: 'pretty', other: twin, extra: [['Program status']] }]].forEach(([label, o]) => {
    const { w } = lineOf(o);
    ok(w.length === 1 && w[0].endsWith(RENAME), 'unchanged, ' + label + ': rename that book\'s status column (' + J(w.map(x => x.slice(-60))) + ')');
  });
}

/* ================================================================== */
section('JI20  only a label that is a status and nothing more is a stray status column; a clean book\'s other columns are not');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h, canon = h => h;
  const FTOE20 = PR.identityByKey('fto').email;
  const D1 = nyDM(2026, 6, 1), D2 = nyDM(2026, 8, 1), CHIEF = 'Staging Division Chief';
  const OUT = ', or takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.';
  /** masterWorld, then the other book's extra columns filled (one value per person, PEOPLE_M order); hereExtra adds
   *  empty columns to this book's row 4. */
  function world20(o, fills, hereExtra) {
    const w = masterWorld(Object.assign({}, o, { extra: Object.keys(fills).map(k => [k]) }));
    const sh = w.rt.state().books[w.otherId].sheets.filter(s => s.name === '01 TRAINEE MASTER').pop();
    Object.keys(fills).forEach(label => { const ci = sh.grid[3].indexOf(label); fills[label].forEach((v, i) => { sh.grid[4 + i][ci] = v; }); });
    (hereExtra || []).forEach(label => { const M = tab(w.rt, '01 TRAINEE MASTER'); M.grid[3] = M.grid[3].concat([label]);
      for (let i = 4; i < M.grid.length; i++) if (M.grid[i]) M.grid[i] = M.grid[i].concat(['']); });
    return w;
  }
  const openOf = rt => { const r = rt.editorRun(PR.OWNER, 'traineesV1_', []); if (r.error) throw new Error('traineesV1_: ' + (r.error.message || r.error));
    return r.result.filter(t => !t.closed).map(t => t.name); };
  const namesIn = (rt, who, role) => [...new Set(J(val(call(rt, who, 'refreshV1'), role).data).match(/Morgan Tally|Indigo Marsh/g) || [])];
  // The reviewer's atk17 worlds (plain-English books) and atk17d worlds (canonical books): the other book's status column
  // lines up and holds the values (Morgan Tally cleared, Indigo Marsh active), plus one more column. Read as at 75b1a7a.
  const KEPT = [
    ['Program status date', [D1, D2]], ['Program status notes', ['Signed by chief', '']], ['Previous program status', ['Active', '']],
    ['Program status set by', [CHIEF, CHIEF]], ['Set Status By', [CHIEF, '']], ['Reset status', ['', '']], ['Asset status', ['Issued', 'Issued']],
    ['Onset status', ['n/a', 'n/a']], ['Status Notes', ['Cleared early', 'On track']], ['Skill Status', ['Complete', 'In progress']],
    ['Status Date', [D1, D2]], ['Last status change', [D1, D2]], ['Employment Status', ['Full time', 'Part time']]];
  KEPT.forEach(([label, vals]) => {
    const v = lookM(world20({ here: 'pretty', other: pretty }, { [label]: vals }).rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0,
       'kept, a clean book with an extra ' + J(label) + ' column: read as before JI17, nothing said (' + J({ people: v.people, warn: v.warn.length }) + ')');
  });
  [['SET STATUS DATE', [D1, D2]], ['SET STATUS BY', [CHIEF, '']], ['Status Notes', ['x', 'y']], ['Status Date', [D1, D2]]].forEach(([label, vals]) => {
    const v = lookM(world20({ here: 'canonical', other: canon }, { [label]: vals }).rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0,
       'kept, canonical books, an extra ' + J(label) + ' column: read as before JI17, nothing said (' + J({ people: v.people, warn: v.warn.length }) + ')');
  });
  {
    const v = lookM(world20({ here: 'canonical', other: canon }, { 'Program status date': [D1, ''] }, ['Program status date']).rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0,
       'kept, both books with a \'Program status date\' column (it lines up): nothing said (' + J({ people: v.people, warn: v.warn.length }) + ')');
  }
  // What the false left-out cost (atk17b): sign-in, the desks and the form-choice input are as before JI17.
  ['Program status date', 'Set Status By'].forEach(label => {
    const { rt } = world20({ here: 'pretty', other: pretty }, { [label]: label === 'Set Status By' ? [CHIEF, CHIEF] : [D1, D2] });
    const signIn = ['morgan.tally@example.invalid', 'indigo.marsh@example.invalid'].map(e => val(call(rt, e, 'refreshV1'), 'sign-in').viewer.role);
    const fto = namesIn(rt, FTOE20, 'fto'), supA = namesIn(rt, MW_SUPA, 'supervisor'), open = openOf(rt);
    ok(J(signIn) === J(['TRAINEE', 'TRAINEE']) && J(fto) === J(['Indigo Marsh']) && J(supA) === J(['Indigo Marsh']) &&
       open.indexOf('Indigo Marsh') >= 0 && open.indexOf('Morgan Tally') < 0,
       'an extra ' + J(label) + ' column: both still sign in, the active trainee is on the FTO and supervisor desks and in the ' +
       'form-choice input, the cleared one is not (' + J({ signIn, fto, supA, open: open.filter(n => /Morgan|Indigo/.test(n)) }) + ')');
  });
  // JI19 by the same rule: no status column in that book, only a 'Program status date': add one (atk ji19.js noStatusCol_butStatusDateCol).
  {
    const { rt, otherId } = world20({ here: 'pretty', other: h => h === 'SET STATUS' ? '' : pretty(h) }, { 'Program status date': [D1, D2] });
    const w = lookM(rt).warn;
    const ADD = 'The owner adds a status column headed "Program status" to row 4 of that book\'s 01 TRAINEE MASTER, filled in for every row' + OUT;
    ok(w.length === 1 && w[0].endsWith(ADD) && w[0].indexOf('renames') < 0 && w[0].indexOf(otherId) < 0,
       'no status column, only a \'Program status date\': the owner adds one, not "renames" (' + J(w.map(x => x.slice(-110))) + ')');
  }
  // A JI17-only stray holding values beside a lined-up status column: never told to take this book's status label.
  [['case a, the values under \'Status\' beside an empty \'Program status\'', 'Status',
    { here: 'pretty', other: h => h === 'SET STATUS' ? 'Status' : pretty(h) }, { 'Program status': ['', ''] }],
   ['\'Status\' holding other values beside the lined-up \'Program status\'', 'Status', { here: 'pretty', other: pretty }, { 'Status': ['Full time', 'Full time'] }],
   ['\'STATUS (old)\' holding values beside the lined-up \'Program status\'', 'STATUS (old)', { here: 'pretty', other: pretty }, { 'STATUS (old)': ['Active', 'Active'] }]
  ].forEach(([label, stray, o, fills]) => {
    const { rt, otherId } = world20(o, fills);
    const v = lookM(rt);
    const IFNOT = 'If "' + stray + '" is not that book\'s programme status, the owner renames it in row 4 to a label that is not a status; ' +
      'if it is, the owner takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.';
    ok(J(v.people) === J([]) && v.warn.length === 1 && v.warn[0].endsWith(IFNOT) && v.warn[0].indexOf('to "Program status"') < 0 &&
       v.warn[0].indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active|Full time/.test(v.warn[0]),
       label + ': left out; rename it away from a status, or stop listing the book; not "rename to Program status" (' +
       J({ people: v.people, tail: v.warn.map(x => x.slice(-120)) }) + ')');
  });
  // A residual label the narrowed rule now catches: the values under 'Status (current)' beside an empty 'Program status'.
  {
    const v = lookM(world20({ here: 'pretty', other: h => h === 'SET STATUS' ? 'Status (current)' : pretty(h) }, { 'Program status': ['', ''] }).rt);
    ok(J(v.people) === J([]) && v.warn.length === 1 && v.warn[0].indexOf('has a status column "Status (current)"') >= 0,
       'the values under \'Status (current)\' beside an empty \'Program status\': left out, and said (' + J({ people: v.people, warn: v.warn.length }) + ')');
  }
}

/* ================================================================== */
section('JI20b  the label-only limit fails closed: the four worlds stay left out, and are never told to take this book\'s status label');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h, canon = h => h;
  /** masterWorld, then the other book's extra columns filled (one value per person, PEOPLE_M order). */
  function world20b(o, fills) {
    const w = masterWorld(Object.assign({}, o, { extra: Object.keys(fills).map(k => [k]) }));
    const sh = w.rt.state().books[w.otherId].sheets.filter(s => s.name === '01 TRAINEE MASTER').pop();
    Object.keys(fills).forEach(label => { const ci = sh.grid[3].indexOf(label); fills[label].forEach((v, i) => { sh.grid[4 + i][ci] = v; }); });
    return w;
  }
  // The reviewer's atk17 worlds (and atk17d's canonical 'STATUS (old)'): the other book's status column lines up and holds
  // the values, plus one column whose label is a status once trailing punctuation or one bracketed qualifier is dropped.
  [['\'Status\' holding other values', 'Status', 'Status', { here: 'pretty', other: pretty }, ['Full time', 'Full time'], 'Program status'],
   ['\'Status:\' (NBSP) holding other values', 'Status: ', 'Status:', { here: 'pretty', other: pretty }, ['Full time', 'Full time'], 'Program status'],
   ['\'STATUS (old)\' holding values', 'STATUS (old)', 'STATUS (old)', { here: 'pretty', other: pretty }, ['Active', 'Active'], 'Program status'],
   ['an empty \'Program status (mirror)\'', 'Program status (mirror)', 'Program status (mirror)', { here: 'pretty', other: pretty }, ['', ''], 'Program status'],
   ['canonical books, \'STATUS (old)\' holding values', 'STATUS (old)', 'STATUS (old)', { here: 'canonical', other: canon }, ['Active', 'Active'], 'SET STATUS']
  ].forEach(([what, label, shown, o, vals, hereLabel]) => {
    const { rt, otherId } = world20b(o, { [label]: vals });
    const v = lookM(rt), w = v.warn[0] || '';
    ok(J(v.people) === J([]) && v.warn.length === 1 && w.indexOf('has a status column "' + shown + '"') >= 0 && /left out\./.test(w) &&
       w.indexOf('to "' + hereLabel + '"') < 0 && w.indexOf('existing status column') < 0 &&
       w.indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active|Full time/.test(w),
       'pinned, ' + what + ': left out, said, and the advice never gives the column this book\'s status label "' + hereLabel + '" (' +
       J({ people: v.people, tail: v.warn.map(x => x.slice(-120)) }) + ')');
  });
}

/* ================================================================== */
section('JI21  the Division desk says why 04 could not be listed in its own words; the Medical Director\'s warning is unchanged');
/* ================================================================== */
{
  const UTAB = '04 URGENT CONCERNS RAW', TITLE = 'Open urgent concern for a name on no trainee master';
  const MDE21 = PR.identityByKey('medical').email;
  const MD_WHO = '04 URGENT CONCERNS RAW has no column naming the trainee, so nothing on this screen can be attributed to a person. Nothing is being guessed at.';
  const DIV_WHO = '04 URGENT CONCERNS RAW has no column naming the trainee, so it is not known whether an open urgent concern names someone on no trainee master.';
  const DIV_GONE = '04 URGENT CONCERNS RAW is not in this spreadsheet, so it could not be read.';
  function desk21(edit) {
    const { rt } = masterWorld({ here: 'pretty', other: h => PRETTY_M[h] || h });
    ['20 SKILL VALIDATION QUEUE', '12 DECISION QUEUE'].forEach(n => { const q = tab(rt, n); if (q) q.grid = q.grid.slice(0, 4); });
    edit(rt);
    const b0 = bookSnap(rt);
    const desk = val(call(rt, DIV, 'refreshV1'), 'division');
    const html = bootPage(desk).html(), pane = html.slice(html.indexOf('<div class="pane">'));
    const md = val(call(rt, MDE21, 'refreshV1'), 'medical').data;
    return { u: desk.data.urgentNoMaster || {}, pane, sect: pane.slice(pane.indexOf(TITLE)), md, unchanged: bookSnap(rt) === b0 };
  }
  {
    const v = desk21(rt => { const U = tab(rt, UTAB); U.grid[3][hdr(U).indexOf('TRAINEE INVOLVED')] = 'PERSON'; });
    ok(v.u.read === false && v.u.why === DIV_WHO && v.pane.indexOf('is open: ' + DIV_WHO) >= 0 && v.sect.indexOf(DIV_WHO) >= 0 &&
       v.pane.indexOf('nothing on this screen can be attributed') < 0 && v.unchanged,
       'no trainee column on 04: the headline and the section give the Division\'s own reason, not the Medical Director screen\'s (' +
       J(String(v.u.why || '').slice(0, 70)) + ')');
    ok((v.md.warnings || []).indexOf(MD_WHO) >= 0, 'and the Medical Director\'s warning is word for word as before');
  }
  {
    const v = desk21(rt => { book(rt).sheets = book(rt).sheets.filter(x => x.name !== UTAB); });
    ok(v.u.read === false && v.u.why === DIV_GONE && v.pane.indexOf('is open: ' + DIV_GONE) >= 0 && v.pane.indexOf('so nothing can be shown here') < 0,
       '04 gone: the Division desk says it could not be read, not "nothing can be shown here" (' + J(String(v.u.why || '').slice(0, 70)) + ')');
    ok((v.md.warnings || []).indexOf('04 URGENT CONCERNS RAW is not in this spreadsheet, so nothing can be shown here.') >= 0,
       'and the Medical Director\'s warning is as before');
  }
}

/* ================================================================== */
section('JI22  a bracket around the whole label is not a qualifier: \'(Status)\' and \'[Status]\' are still a status');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h;
  const rtL = masterWorld({ here: 'pretty' }).rt;
  const like = l => { const r = rtL.editorRun(PR.OWNER, 'masterStatusLikeLabelV1_', [l]);
    if (r.error) throw new Error('masterStatusLikeLabelV1_: ' + (r.error.message || r.error)); return r.result; };
  /** masterWorld, then the other book's extra columns filled (one value per person, PEOPLE_M order). */
  function world22(o, fills) {
    const w = masterWorld(Object.assign({}, o, { extra: Object.keys(fills).map(k => [k]) }));
    const sh = w.rt.state().books[w.otherId].sheets.filter(s => s.name === '01 TRAINEE MASTER').pop();
    Object.keys(fills).forEach(label => { const ci = sh.grid[3].indexOf(label); fills[label].forEach((v, i) => { sh.grid[4 + i][ci] = v; }); });
    return w;
  }
  const got = ['(Status)', '[Status]', '( Status )', '(Status) (current)', '()', 'Status', 'STATUS (old)', 'Program status date'].map(l => [l, like(l)]);
  ok(J(got.map(x => x[1])) === J([true, true, true, true, false, true, true, false]),
     'the rule: \'(Status)\', \'[Status]\', \'( Status )\' and \'(Status) (current)\' are a status; \'()\' and \'Program status date\' are not; ' +
     '\'Status\' and \'STATUS (old)\' as JI20 and JI20b (' + J(got) + ')');
  // The reviewer's K1 and K2 (rem.js): the real statuses under '(Status)' or '[Status]', an empty 'Program status' that lines up.
  ['(Status)', '[Status]'].forEach(label => {
    const { rt, otherId } = world22({ here: 'pretty', other: h => h === 'SET STATUS' ? label : pretty(h) }, { 'Program status': ['', ''] });
    const v = lookM(rt), w = v.warn[0] || '';
    ok(J(v.people) === J([]) && v.warn.length === 1 && w.indexOf('has a status column "' + label + '"') >= 0 && /left out\./.test(w) &&
       w.indexOf('to "Program status"') < 0 && w.indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active/.test(w),
       'the real statuses under ' + J(label) + ' beside an empty \'Program status\': left out, and said, as at fc00ba5 (' +
       J({ people: v.people, warn: v.warn.length }) + ')');
  });
  // S1 and S2 (rem.js): '(Status)' or '[Status]' holding other values beside the lined-up 'Program status' fails closed,
  // like the pinned 'Status' world (JI20b): left out, and never told to take this book's status label.
  ['(Status)', '[Status]'].forEach(label => {
    const { rt } = world22({ here: 'pretty', other: pretty }, { [label]: ['Full time', 'Full time'] });
    const v = lookM(rt), w = v.warn[0] || '';
    ok(J(v.people) === J([]) && v.warn.length === 1 && w.indexOf('to "Program status"') < 0 && w.indexOf('existing status column') < 0,
       J(label) + ' holding other values beside the lined-up status: left out like \'Status\', never told to take the status label (' +
       J({ people: v.people, tail: v.warn.map(x => x.slice(-90)) }) + ')');
  });
}

/* ================================================================== */
section('JI23  with no status column lined up, "renames" only for a known status label that holds values; otherwise the condition is said');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h, twin = h => TWIN_M[h] || h;
  const none = h => h === 'SET STATUS' ? '' : pretty(h);   // that book's own status column has a blank row-4 label
  const RENAME = 'The owner renames that book\'s existing status column in row 4 to "Program status" (do not add a new column), ' +
    'or takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.';
  const IFIS = l => 'If "' + l + '" is that book\'s programme status, filled in for every row, the owner renames it to "Program status"; ' +
    'otherwise the owner adds a status column headed "Program status", filled in for every row, or takes the book out of ' +
    'PORTAL_OTHER_SPREADSHEET_IDS.';
  /** masterWorld, then the other book's extra columns filled (one value per person, PEOPLE_M order). */
  function world23(o, fills) {
    const w = masterWorld(Object.assign({}, o, { extra: Object.keys(fills).map(k => [k]) }));
    const sh = w.rt.state().books[w.otherId].sheets.filter(s => s.name === '01 TRAINEE MASTER').pop();
    Object.keys(fills).forEach(label => { const ci = sh.grid[3].indexOf(label); fills[label].forEach((v, i) => { sh.grid[4 + i][ci] = v; }); });
    return w;
  }
  // The reviewer's rem.js J1-J4: following "renames ... (do not add a new column)" here made a cleared trainee read as active.
  [['J1, \'Status\' holding employment values', 'Status', ['Full time', 'Full time']],
   ['J2, an empty \'Program status (mirror)\'', 'Program status (mirror)', ['', '']],
   ['J3, \'STATUS (old)\' holding values', 'STATUS (old)', ['Active', 'Active']],
   ['J4, an empty \'Set Status\'', 'Set Status', ['', '']]].forEach(([what, label, vals]) => {
    const { rt, otherId } = world23({ here: 'pretty', other: none }, { [label]: vals });
    const v = lookM(rt), w = v.warn[0] || '';
    ok(J(v.people) === J([]) && v.warn.length === 1 && /has no column that lines up with this spreadsheet's "Program status" column/.test(w) &&
       w.endsWith(IFIS(label)) && w.indexOf('(do not add a new column)') < 0 && w.indexOf('existing status column') < 0 &&
       w.indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active|Full time/.test(w),
       what + ': left out; the line names the column and the condition, never "(do not add a new column)" (' + J(w.slice(-150)) + ')');
  });
  // JI19's lone 'Status' holding the real values (declared change: JI19 expected the rename text for it).
  {
    const { rt } = masterWorld({ here: 'pretty', other: h => h === 'SET STATUS' ? 'Status' : pretty(h) });
    const w = lookM(rt).warn;
    ok(w.length === 1 && w[0].endsWith(IFIS('Status')) && w[0].indexOf('(do not add a new column)') < 0,
       'a lone \'Status\' holding the values: the condition is said, not "renames ... (do not add a new column)" (' + J(w.map(x => x.slice(-120))) + ')');
  }
  // Controls, unchanged: a known status label holding values is still renamed (the twin's 'Set Status', as in production;
  // 'Set-Status'; a canonical 'SET STATUS' beside this book's plain English).
  [['the twin\'s \'Set Status\'', { here: 'pretty', other: twin }],
   ['\'Set-Status\' holding the values', { here: 'pretty', other: h => h === 'SET STATUS' ? 'Set-Status' : pretty(h) }],
   ['\'SET STATUS\' holding the values', { here: 'pretty', other: h => h === 'SET STATUS' ? 'SET STATUS' : pretty(h) }]].forEach(([what, o]) => {
    const w = lookM(masterWorld(o).rt).warn;
    ok(w.length === 1 && w[0].endsWith(RENAME), 'control, ' + what + ': still "renames" (' + J(w.map(x => x.slice(-60))) + ')');
  });
}

/* ================================================================== */
section('JI24  a very long row-4 label: the status-label rule gives the right answer, and the desk reads the book as before');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h, N = 50000;
  const rtL = masterWorld({ here: 'pretty' }).rt;
  const like = l => { const r = rtL.editorRun(PR.OWNER, 'masterStatusLikeLabelV1_', [l]);
    if (r.error) throw new Error('masterStatusLikeLabelV1_: ' + (r.error.message || r.error)); return r.result; };
  // The reviewer's shapes (pred.js, longlbl.js): a long run that does not reach the end, and long qualifiers.
  const L = [['\'-\' x 50,000 then \'x\'', '-'.repeat(N) + 'x', false], ['\'!\' x 50,000 then \'a\'', '!'.repeat(N) + 'a', false],
             ['NBSP x 50,000 then \'a\'', ' '.repeat(N) + 'a', false], ['25,000 spaces, \'(\', 25,000 letters', ' '.repeat(N / 2) + '(' + 'x'.repeat(N / 2), false],
             ['\'Status\' then 50,000 \'!\'', 'Status' + '!'.repeat(N), true], ['\'Status (\' + 50,000 letters + \')\'', 'Status (' + 'x'.repeat(N) + ')', true],
             ['\'Status\' + 50,000 spaces + \'(old)\'', 'Status' + ' '.repeat(N) + '(old)', true], ['\'(\' + 50,000 spaces + \'Status)\'', '(' + ' '.repeat(N) + 'Status)', true]];
  const got = L.map(([what, l, want]) => [what, like(l), want]);
  ok(got.every(([, g, w]) => g === w), 'each 50,000-character label gets the right answer (' + J(got.filter(([, g, w]) => g !== w)) + ')');
  // End to end (longlbl.js punctThenLetter): one such header on the listed book's master; the desk reads it as before.
  {
    const w = masterWorld({ here: 'pretty', other: pretty, extra: [['-'.repeat(N) + 'x']] });
    const v = lookM(w.rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0,
       'a 50,000-character header on the other book\'s master: read as before, nothing said (' + J({ people: v.people, warn: v.warn.length }) + ')');
  }
}

/* ================================================================== */
section('JI25  no trainee column on 04 and nothing open: known to be none, so "Nothing waiting", as the Medical Director\'s 0');
/* ================================================================== */
{
  const UTAB = '04 URGENT CONCERNS RAW', TITLE = 'Open urgent concern for a name on no trainee master';
  const MDE25 = PR.identityByKey('medical').email;
  const MD_WHO = '04 URGENT CONCERNS RAW has no column naming the trainee, so nothing on this screen can be attributed to a person. Nothing is being guessed at.';
  const DIV_WHO = '04 URGENT CONCERNS RAW has no column naming the trainee, so it is not known whether an open urgent concern names someone on no trainee master.';
  const UBASE = { 'CALLED?': 'Yes', 'YOUR NAME': 'Dana Whitlock', 'WHAT HAPPENED': 'STAGING (invented): JI25 urgent concern probe.',
                  'OWNER': 'Division Chief of Training' };
  /** No sign-off or decision waiting; 04's trainee column relabelled and its rows replaced by `rows`; the desk and the MD. */
  function desk25(rows) {
    const { rt } = masterWorld({ here: 'pretty', other: h => PRETTY_M[h] || h });
    ['20 SKILL VALIDATION QUEUE', '12 DECISION QUEUE'].forEach(n => { const q = tab(rt, n); if (q) q.grid = q.grid.slice(0, 4); });
    const U = tab(rt, UTAB), H = hdr(U);
    U.grid = U.grid.slice(0, 4);
    rows.forEach(o => U.grid.push(H.map(h => o[h] === undefined ? '' : o[h])));
    U.grid[3][H.indexOf('TRAINEE INVOLVED')] = 'PERSON';
    const b0 = bookSnap(rt);
    const desk = val(call(rt, DIV, 'refreshV1'), 'division');
    const html = bootPage(desk).html(), pane = html.slice(html.indexOf('<div class="pane">'));
    const tabM = html.match(/role="tab"[^>]*>Decide(<span class="ct">(\d+)<\/span>)?/);
    const md = val(call(rt, MDE25, 'refreshV1'), 'medical').data;
    return { u: desk.data.urgentNoMaster || {}, pane, badge: tabM ? Number(tabM[2] || 0) : -1,
             headline: (pane.match(/<b>(Nothing waiting|No sign-off waiting|Not known)<\/b>/) || [])[1] || '', md, unchanged: bookSnap(rt) === b0 };
  }
  const row = (o) => Object.assign({ 'TIMESTAMP': nyDM(2026, 8, 12), 'TRAINEE INVOLVED': 'Alex Bramblee' }, UBASE, o);
  // The reviewer's ji21empty.js: no rows at all; and a row whose resolution is recorded (closed), so nothing is open.
  [['no rows on 04', []], ['one row, its resolution recorded', [row({ 'RESOLUTION (TCO)': 'Resolved: STAGING (invented).' })]]].forEach(([what, rows]) => {
    const v = desk25(rows);
    ok(v.u.read === true && v.u.total === 0 && !v.u.why && v.headline === 'Nothing waiting' && v.pane.indexOf(TITLE) < 0 && v.badge === 0 &&
       v.pane.indexOf('Not known') < 0 && v.md.total === 0 && (v.md.warnings || []).indexOf(MD_WHO) >= 0 && v.unchanged,
       'no trainee column, ' + what + ': none is open, so "Nothing waiting", no section, 0, as the Medical Director\'s 0 (whose warning stands) (' +
       J({ read: v.u.read, total: v.u.total, headline: v.headline, badge: v.badge, mdTotal: v.md.total }) + ')');
  });
  // Control: one open row. It cannot be matched to a name, so "Not known", with the Division's sentence (JI21).
  {
    const v = desk25([row({})]);
    ok(v.u.read === false && v.u.why === DIV_WHO && v.headline === 'Not known' && v.badge === 0 && v.md.total === 1,
       'control, one open row: "Not known", with the Division\'s reason; the Medical Director\'s total is 1 (' +
       J({ read: v.u.read, headline: v.headline, mdTotal: v.md.total }) + ')');
  }
}

/** masterWorld, then the other book's extra columns filled (one value per person, PEOPLE_M order), as world22 and world23. */
function masterWorldFilled(o, fills) {
  const w = masterWorld(Object.assign({}, o, { extra: Object.keys(fills).map(k => [k]) }));
  const sh = w.rt.state().books[w.otherId].sheets.filter(s => s.name === '01 TRAINEE MASTER').pop();
  Object.keys(fills).forEach(label => { const ci = sh.grid[3].indexOf(label); fills[label].forEach((v, i) => { sh.grid[4 + i][ci] = v; }); });
  return w;
}

/* ================================================================== */
section('JI26  a mark or an invisible character before a whole-label bracket does not make it a qualifier: \'"(Status)"\' is still a status');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h;
  const rtL = masterWorld({ here: 'pretty' }).rt;
  const like = l => { const r = rtL.editorRun(PR.OWNER, 'masterStatusLikeLabelV1_', [l]);
    if (r.error) throw new Error('masterStatusLikeLabelV1_: ' + (r.error.message || r.error)); return r.result; };
  // The reviewer's ji22w.js labels: a quote, '*', '-', '#', a bullet or an invisible character before the bracket.
  const MARKED = ['"(Status)"', '\'(Status)\'', '*(Status)', '- [Status]', '• (Status)', '#(Status)', '​(Status)', '­(Status)', '⁠[Status]'];
  const got = MARKED.map(l => [l, like(l)]);
  ok(got.every(x => x[1] === true), 'each label whose letters before the bracket are none is a status (' + J(got.filter(x => x[1] !== true)) + ')');
  // Unchanged (JI22, JI20): '()' is not a status; these four are; a letter or digit before the bracket still makes it a qualifier.
  const same = [['()', false], ['(Status)', true], ['[Status]', true], ['( Status )', true], ['(Status) (current)', true],
                ['x (Status)', false], ['1(Status)', false], ['Program status date', false], ['STATUS (old)', true]].map(([l, want]) => [l, like(l), want]);
  ok(same.every(x => x[1] === x[2]), 'unchanged: \'()\', \'(Status)\', \'[Status]\', \'( Status )\', \'(Status) (current)\', \'x (Status)\', \'1(Status)\' (' +
     J(same.filter(x => x[1] !== x[2])) + ')');
  // The reviewer's world A: the real statuses under the label, an empty 'Program status' beside it that lines up.
  ['"(Status)"', '​(Status)'].forEach(label => {
    const { rt, otherId } = masterWorldFilled({ here: 'pretty', other: h => h === 'SET STATUS' ? label : pretty(h) }, { 'Program status': ['', ''] });
    const v = lookM(rt), w = v.warn[0] || '';
    const sup = val(call(rt, MW_SUPA, 'refreshV1'), 'supervisor').data.trainees.map(t => t.name);
    ok(J(v.people) === J([]) && v.warn.length === 1 && w.indexOf('has a status column "' + label + '"') >= 0 && /left out\./.test(w) &&
       w.indexOf('to "Program status"') < 0 && w.indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active/.test(w) && sup.indexOf('Morgan Tally') < 0,
       'the real statuses under ' + J(label) + ' beside an empty \'Program status\': left out, and said, as at fc00ba5 (' +
       J({ people: v.people, warn: v.warn.length }) + ')');
  });
}

/* ================================================================== */
section('JI27  two columns of the other book lined up with one status column here, both holding values: left out, and the owner keeps one');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h;
  const KEEP = 'The owner keeps the one that is that book\'s programme status and removes the other from row 4, or renames it to a ' +
    'label that is not a status, so the book has one status column, or takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.';
  // The reviewer's dup.js: the real 'Program status', then a second column that lines up with it, holding other values.
  [['PROGRAM STATUS', ['Full time', 'Full time']], ['(Program status)', ['Full time', 'Full time']], ['Program status:', ['Active', 'Active']]].forEach(([label, vals], n) => {
    const { rt, otherId } = masterWorldFilled({ here: 'pretty', other: pretty }, { [label]: vals });
    const v = lookM(rt), w = v.warn[0] || '';
    const sup = val(call(rt, MW_SUPA, 'refreshV1'), 'supervisor').data.trainees.map(t => t.name);
    ok(J(v.people) === J([]) && v.warn.length === 1 && /left out\./.test(w) && w.endsWith(KEEP) &&
       w.indexOf('has two columns, "Program status" and "' + label + '", that both line up with this spreadsheet\'s "Program status" column') >= 0 &&
       w.indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active|Full time/.test(w) && sup.indexOf('Morgan Tally') < 0 && !v.archivedOnMaster,
       'the real \'Program status\', then ' + J(label) + ' holding other values: left out, both named, the owner keeps one; ' +
       'the cleared trainee is on no desk (' + J({ people: v.people, warn: v.warn.map(x => x.replace(/^.*?has two/, 'has two').slice(0, 110)) }) + ')');
    if (n === 0) {
      const b0 = bookSnap(rt);
      const co = call(rt, DIV, 'createCoachingV1', ['Morgan Tally', 'Synthetic probe: a coaching note for the cleared trainee.']);
      ok(!co.ok && /No active trainee named "Morgan Tally"/.test(co.error.message) && bookSnap(rt) === b0,
         'and a coaching note filed to the cleared trainee\'s name is refused, nothing written (' + J(co.ok ? 'accepted' : co.error.message.slice(0, 60)) + ')');
    }
  });
  // Controls, the same before and after: the second column empty; two columns lined up with two different status columns here (JI13).
  {
    const v = lookM(masterWorldFilled({ here: 'pretty', other: pretty }, { 'PROGRAM STATUS': ['', ''] }).rt);
    ok(J(v.people) === J(['Indigo Marsh:Active']) && v.warn.length === 0,
       'control, the real \'Program status\' and an empty \'PROGRAM STATUS\': read as before, nothing said (' + J(v) + ')');
    const b = lookM(masterWorldFilled({ here: 'both', other: pretty }, { 'SET STATUS': ['Cleared to Independent Practice', 'Active'] }).rt);
    ok(J(b.people) === J(['Indigo Marsh:Active']) && b.warn.length === 0,
       'control, this book has both; the other\'s \'Program status\' and \'SET STATUS\' each line up with one: read, nothing said (' + J(b) + ')');
  }
}

/* ================================================================== */
section('JI28  with nothing lined up, a known status column that holds values is the one the line goes by, wherever it stands');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h, none = h => h === 'SET STATUS' ? '' : pretty(h), CL = 'Cleared to Independent Practice';
  const RENAME = 'The owner renames that book\'s existing status column in row 4 to "Program status" (do not add a new column), ' +
    'or takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.';
  // The reviewer's W6 (w6.js), a variant with an empty 'Program status (mirror)' first, and W6r, the columns swapped (control).
  [['W6, an empty \'Status\' then \'Set Status\' holding the values', { 'Status': ['', ''], 'Set Status': [CL, 'Active'] }],
   ['an empty \'Program status (mirror)\' then \'Set Status\' holding the values', { 'Program status (mirror)': ['', ''], 'Set Status': [CL, 'Active'] }],
   ['control, W6r: \'Set Status\' holding the values, then an empty \'Status\'', { 'Set Status': [CL, 'Active'], 'Status': ['', ''] }]].forEach(([what, fills]) => {
    const { rt, otherId } = masterWorldFilled({ here: 'pretty', other: none }, fills);
    const v = lookM(rt), w = v.warn[0] || '';
    ok(J(v.people) === J([]) && v.warn.length === 1 && w.endsWith(RENAME) && w.indexOf('adds a status column') < 0 &&
       w.indexOf(otherId) < 0 && !/Morgan|Indigo|Cleared|Active/.test(w),
       what + ': left out, and "renames ... (do not add a new column)" (' + J(w.slice(-120)) + ')');
  });
}

/* ================================================================== */
section('JI27b  a second lined-up status column holding only spaces or invisible characters still counts: left out');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h;
  // Each of these cells is taken when the rows are read and replaces the real status, so the cleared trainee would read as active.
  [['spaces', [' ', ' ']], ['NBSP', ['\u00A0', '\u00A0']], ['U+FEFF', ['\uFEFF', '\uFEFF']], ['a space in the cleared trainee\'s row only', [' ', '']],
   ['U+200B (left out before too)', ['\u200B', '\u200B']]].forEach(([what, vals]) => {
    const { rt, otherId } = masterWorldFilled({ here: 'pretty', other: pretty }, { 'PROGRAM STATUS': vals });
    const v = lookM(rt), w = v.warn[0] || '';
    const sup = val(call(rt, MW_SUPA, 'refreshV1'), 'supervisor').data.trainees.map(t => t.name);
    ok(J(v.people) === J([]) && v.warn.length === 1 && w.indexOf('has two columns, "Program status" and "PROGRAM STATUS"') >= 0 &&
       /left out\./.test(w) && w.indexOf(otherId) < 0 && sup.indexOf('Morgan Tally') < 0,
       'the real \'Program status\', then \'PROGRAM STATUS\' holding ' + what + ': left out, both named; the cleared trainee is on no desk (' +
       J({ people: v.people.map(p => p.replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16))), warn: v.warn.length }) + ')');
  });
}

/* ================================================================== */
section('JI29  for the advice, a column holding only characters that cannot be seen is empty, as rule U reads a cell');
/* ================================================================== */
{
  const pretty = h => PRETTY_M[h] || h, none = h => h === 'SET STATUS' ? '' : pretty(h);
  const IFIS = l => 'If "' + l + '" is that book\'s programme status, filled in for every row, the owner renames it to "Program status"; ' +
    'otherwise the owner adds a status column headed "Program status", filled in for every row, or takes the book out of ' +
    'PORTAL_OTHER_SPREADSHEET_IDS.';
  const REMOVE = 'The owner removes that book\'s empty column "Set Status" from row 4, or renames it to a label that is not a status, ' +
    'so the book has one status column, or takes the book out of PORTAL_OTHER_SPREADSHEET_IDS.';
  // The reviewer's W9 (ji23.js): nothing lines up; a known 'Set Status' whose cells hold only zero-width spaces. And the rest of rule U's set.
  [['U+200B', '\u200B'], ['U+200C', '\u200C'], ['U+200D', '\u200D'], ['U+00C2', '\u00C2'], ['U+200B and a space', '\u200B '],
   ['NBSP (W8, the same before)', '\u00A0']].forEach(([what, c]) => {
    const { rt } = masterWorldFilled({ here: 'pretty', other: none }, { 'Set Status': [c, c] });
    const v = lookM(rt), w = v.warn[0] || '';
    ok(J(v.people) === J([]) && v.warn.length === 1 && w.endsWith(IFIS('Set Status')) && w.indexOf('(do not add a new column)') < 0,
       'nothing lined up; a known \'Set Status\' holding only ' + what + ': left out, and the condition is said (' + J(w.slice(-100)) + ')');
  });
  // JI19's strayEmpty: the lined-up 'Program status' holds the values; a known 'Set Status' beside it holds only U+200B.
  {
    const { rt } = masterWorldFilled({ here: 'pretty', other: pretty }, { 'Set Status': ['\u200B', '\u200B'] });
    const v = lookM(rt), w = v.warn[0] || '';
    ok(J(v.people) === J([]) && v.warn.length === 1 && w.endsWith(REMOVE),
       'a known \'Set Status\' of zero-width spaces beside the lined-up status: left out, and the owner removes that empty column (' + J(w.slice(-100)) + ')');
  }
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
