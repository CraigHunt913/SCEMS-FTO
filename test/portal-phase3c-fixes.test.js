// Field Training (portal) - Phase 3c fixes (portal-2.12.1). Each check failed
// on 10bc03d (portal-2.12.0) and passes after. Synthetic staging people only.
//
//   P1  (acceptance check 1) 20 SKILL VALIDATION QUEUE renamed, or without its
//       TRAINEE / RECORD STATUS column: the Division desk said 'Queue clear' or
//       'Ready to clear for the truck' and the Decide tab 'No sign-off
//       waiting'; the trainee's and the FTO's waiting counts read 0; nothing
//       named the tab. Now: a warning that names the tab and the fix,
//       'Sign-offs waiting: not known', counts null ('Not known'), a caution
//       beside every release, and never an all-clear. Read: as before.
//   P2  (check 1) 02 FTO SHIFT EVAL RAW (or PORTAL COACHING) renamed: the
//       trainee saw 'No evaluation on file yet', the FTO every trainee 'never
//       evaluated' / '0 evals', the supervisor every trainee 'hot', and the
//       Medical Director's items lost 'What raised it', with no word. Now
//       trainee, FTO and supervisor payloads carry warnings, counts are null
//       ('Not read' / 'Not known'), the evidence says the evaluation was
//       not read, and the Division desk (which already warned) no longer
//       flags everybody 'never evaluated'. PORTAL COACHING missing is said in LIVE or STAGING, not in
//       PRODUCTION (it is made by goLive). Read: as before.
//   P3  (check 3, a regression of portal-2.12.0) the owner rename tool also
//       renames the person's 90 PERSON REGISTRY row (exactly one TRAINEE or
//       FTO row of the old name), listed in START before it runs, written to
//       PORTAL RENAME LOG and undone by undoRename; two such rows refuse the
//       whole rename, nothing written; no such row changes nothing there.
//       Fix-up: a row with no PERSON ID is said and left (it is nobody); a new
//       name already on another row of that TYPE is refused unless the row is
//       shown to be this person (PERSON ID on the trainee's 19 rows, or the
//       officer's roster EMAIL); a person the registry knows under another
//       name is refused; START previews a refusal before it runs; a failing
//       read-only check says so.
//       The renamed trainee's record keeps its EVIDENCE section, and the
//       tracker's own matrix rebuild (real Code.gs, test/tracker-fakes.js)
//       counts the renamed trainee's evidence. START and CHECK_EVERYTHING say
//       when a PERSON ID used on 19 belongs to a registry name on no master,
//       not on 17 TRAINEE ARCHIVE and not on 22 FTO ROSTER (an archived
//       trainee gives nothing).
//   P4  (check 9, DEC-6 on the portal side) advance, release, close, Settle,
//       clearing a form response, an acknowledgement and a coaching note
//       refuse a reason of 8 invisible characters (zero-width spaces, or
//       format characters), and nothing is written; 8 visible characters,
//       spaces between words counted as before, still pass. Fix-up: also
//       control characters, lone combining marks, variation selectors and
//       blank-looking letters (U+2800, U+3164); Settle and clearing a form
//       response are also tried on a real flagged pair and a real waiting
//       response; the page measures as the server does.
//   P5  (check 12) the printed report, and the record screen, say 'Not in this
//       report:' / 'Not in this record' for a category whose tab could not be
//       read or has no column naming the trainee; freshness says 'not read'.
//   P6  92 ASSIGNMENT HISTORY and 17 TRAINEE ARCHIVE are written with
//       appendRow: a row the tracker appended after the portal looked for the
//       end of the tab is kept, not overwritten.
//
// Each check runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs
// (a child process per build).
//
//   node test/portal-phase3c-fixes.test.js

process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

/* ---------------- child: the tracker's matrix rebuild on a given book ---------------- */
if (process.argv.includes('--tracker')) {
  const F = require('./tracker-fakes.js');
  F.install();
  eval(F.code());
  const revive = (k, v) => (v && typeof v === 'object' && typeof v.d === 'string' && Object.keys(v).length === 1 ? new Date(v.d) : v);
  const input = JSON.parse(fs.readFileSync(0, 'utf8'), revive);
  F.reset();
  F.prodTab(TAB.MASTER, input.master);
  F.prodTab('15 SKILL CATALOG', input.catalog);
  F.prodTab('19 SKILL EVIDENCE LOG', input.evidence);
  F.prodTab('90 PERSON REGISTRY', input.registry);
  F.prodTab('21 SKILL SIGN-OFF LOG', []);
  F.prodTab('20 SKILL VALIDATION QUEUE', []);
  const m = F.tab(TAB.SKILLS, SKILL_MATRIX_HEADERS_V19, []);
  m.g[1] = []; m.g[1][22] = '';
  const out = computeSkillMatrixV20_8_().output.map(r => ({ trainee: String(r[0]), skillId: String(r[9]), successful: r[10] }));
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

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
function show(x) { return String(JSON.stringify(x)).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); }

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));
const PAGE = BUILD === 'onefile'
  ? new Function(fs.readFileSync(ONE, 'utf8') + '\nreturn PORTAL_PAGE_HTML;')()
  : fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8');
const BODY = PAGE.slice(PAGE.lastIndexOf('<script>') + 8, PAGE.lastIndexOf('</script>'));
const T0 = '2026-08-19T14:00:00Z';
const ID = k => PR.identityByKey(k).email;
const DIV = ID('division'), TRAINEE = ID('trainee'), FTO = ID('fto'), SUP = ID('supervisor'), MD = ID('medical');
const OWNER = PR.OWNER;

/* P6: a stand-in for the tracker appending to a tab while the portal writes.
   While RACE_TAB names a tab, every time the portal asks that tab for its last
   row, the tracker appends one row right after the answer (before the portal's
   next step). Every such row must still be there afterwards. appendRow itself
   is the emulator's (one step, after the real last row). Test only. */
const RACE_SHIM = `
SpreadsheetApp = (function (o) {
  var w = Object.create(o);
  w.openById = function (id) {
    var book = o.openById(id);
    var bw = Object.create(book);
    bw.getSheetByName = function (n) {
      var sh = book.getSheetByName(n);
      var p = PropertiesService.getScriptProperties();
      if (!sh || n !== p.getProperty('RACE_TAB')) return sh;
      var sw = Object.create(sh);
      sw.getLastRow = function () {
        var at = sh.getLastRow();
        var k = Number(p.getProperty('RACE_N') || 0) + 1;
        p.setProperty('RACE_N', String(k));
        var row = JSON.parse(p.getProperty('RACE_ROW'));
        row[1] = row[1] + ' ' + k;
        sh.appendRow(row);
        return at;
      };
      return sw;
    };
    return bw;
  };
  return w;
})(SpreadsheetApp);
`;

function fresh(fixtures, extra) {
  const rt = PR.createRuntime({ sources: SOURCES.concat(extra || []), files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: fixtures || [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function col(sh, h) { return (sh.grid[3] || []).map(x => String(x == null ? '' : x).trim().toUpperCase()).indexOf(h); }
function renameTab(rt, name) { sheet(rt, name).name = name + ' (renamed)'; }
function snapshot(rt) { return JSON.stringify(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid])); }
function rows(rt, name) { const sh = sheet(rt, name); return sh ? sh.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null)) : []; }
function data(rt, who) { const r = rt.rpc(who, 'refreshV1', []); return r.ok ? r.value.data : { rpcError: r.error.message }; }
function owner(rt, fn, args) { const r = rt.editorRun(OWNER, fn, args || []); return r.error ? 'ERROR ' + (r.error.message || r.error) : String(r.result); }
function unhtml(s) {
  return String(s).replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&middot;/g, '·').replace(/&rsaquo;/g, '>')
    .replace(/\s+/g, ' ').trim();
}

/** The real page, booted with a role's refreshV1 answer: { api, boot, html, text }. */
function pageH(rt, email) {
  const nodes = {};
  let viewHtml = '';
  const mk = id => ({ id: id, textContent: '', value: '', disabled: false, style: {}, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, removeAttribute() {}, getAttribute() { return null; }, appendChild() {}, querySelector() { return null; },
    querySelectorAll() { return []; }, addEventListener() {}, focus() {}, scrollIntoView() {} });
  const view = mk('view');
  Object.defineProperty(view, 'innerHTML', { get() { return viewHtml; }, set(h) { viewHtml = String(h); } });
  nodes.view = view;
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)), querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, documentElement: mk('html'), body: mk('body') };
  function chain() {
    return new Proxy({}, { get(_, prop) {
      if (/^with/.test(String(prop))) return () => chain();
      return function () {};
    } });
  }
  const google = { script: { get run() { return chain(); } } };
  const r = rt.rpc(email, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, { scrollTo() {}, open() { return null; }, addEventListener() {}, matchMedia() { return { matches: false }; } },
    () => {}, () => true, google);
  return { api, boot: bootObj, html: () => viewHtml, text: () => unhtml(viewHtml) };
}

const Q = '20 SKILL VALIDATION QUEUE', E2 = '02 FTO SHIFT EVAL RAW', CO = 'PORTAL COACHING';
const ALL_CLEAR = /Queue clear|Ready to clear for the truck|Nothing waiting|No sign-off waiting/;
/** The desk's headline: the hero's title line, under "Division desk". */
const deskHeadline = html => { const m = String(html).match(/<h1[^>]*>([\s\S]*?)<\/h1>/); return m ? unhtml(m[1]) : ''; };

/* ================================================================== */
section('P1  20 SKILL VALIDATION QUEUE not read: "Not known", with the tab and the fix, never an all-clear');
/* ================================================================== */
[['the tab renamed', rt => renameTab(rt, Q), /20 SKILL VALIDATION QUEUE is not in this spreadsheet/, /gives it back its name, 20 SKILL VALIDATION QUEUE/],
 ['its RECORD STATUS header changed', rt => { const sh = sheet(rt, Q); sh.grid[3][col(sh, 'RECORD STATUS')] = 'STATE'; },
  /20 SKILL VALIDATION QUEUE has no RECORD STATUS column/, /puts RECORD STATUS back/],
 ['its TRAINEE header changed', rt => { const sh = sheet(rt, Q); sh.grid[3][col(sh, 'TRAINEE')] = 'PERSON'; },
  /20 SKILL VALIDATION QUEUE has no TRAINEE column/, /puts TRAINEE back/]
].forEach(function ([label, breakIt, why, fix]) {
  const rt = fresh();
  breakIt(rt);
  const d = data(rt, DIV);
  ok(d.queueRead === false && why.test(d.queueWhy || '') && fix.test(d.queueWhy || ''),
     'P1 ' + label + ': the Division payload says the queue was not read, naming the tab and the fix (' + show(String(d.queueWhy || '').slice(0, 80)) + ')');
  ok((d.warnings || []).some(w => why.test(w)), 'P1 ' + label + ': and the desk\'s warnings carry it');
  ok(d.queueCount === null && (d.queue || []).length === 0, 'P1 ' + label + ': the count is not known (null), not 0 (' + show(d.queueCount) + ')');
  ok((d.releaseReady || []).length > 0 && d.releaseReady.every(r => (r.warnings || []).some(w => /Skill sign-offs still waiting on Division: not known/.test(w))),
     'P1 ' + label + ': every trainee ready for the truck carries the caution that a waiting sign-off is not known (' + (d.releaseReady || []).length + ')');
  const p = pageH(rt, DIV), t = p.text();
  ok(deskHeadline(p.html()) === 'Sign-offs waiting: not known' && !ALL_CLEAR.test(t),
     'P1 ' + label + ': the desk\'s headline is "Sign-offs waiting: not known", and no all-clear anywhere (' +
     show(deskHeadline(p.html())) + ' ' + show((t.match(ALL_CLEAR) || [''])[0]) + ')');
  ok(/Not known It is not known whether a skill sign-off is waiting/.test(t) && why.test(t),
     'P1 ' + label + ': the Decide tab says "Not known", with the reason');
  const tr = data(rt, TRAINEE);
  ok(why.test(tr.queueUnread || '') && (tr.warnings || []).some(w => why.test(w)), 'P1 ' + label + ': the trainee payload says why');
  const tp = pageH(rt, TRAINEE);
  ok(/Not read 20 SKILL VALIDATION QUEUE/.test(tp.text()), 'P1 ' + label + ': the trainee home shows it as "Not read"');
  const f = data(rt, FTO);
  ok((f.trainees || []).length > 0 && f.trainees.every(x => x.ambiguous || x.waitingCount === null) && why.test(f.queueUnread || '') &&
     (f.warnings || []).some(w => why.test(w)), 'P1 ' + label + ': the FTO payload says why, and each waiting count is not known (null)');
  const fp = pageH(rt, FTO);
  fp.api.run('openTrainee(0)');
  ok(/Waiting on Division Not known/.test(fp.text()) && /Not read 20 SKILL VALIDATION QUEUE/.test(pageH(rt, FTO).text()),
     'P1 ' + label + ': the FTO\'s trainee sheet says "Waiting on Division Not known", and the FTO home names the tab');
});
{
  // Control: read. Counts as before, no reason, no extra warning.
  const rt = fresh();
  const d = data(rt, DIV);
  ok(d.queueRead === true && d.queueWhy === '' && d.queueCount === 2 && !(d.warnings || []).some(w => /SKILL VALIDATION QUEUE/.test(w)),
     'P1 control, read: queueRead true, no reason, queueCount 2 (' + show(d.queueCount) + ')');
  const t = pageH(rt, DIV).text();
  ok(/2 sign-offs waiting/.test(t) && !/not known/i.test(t), 'P1 control, read: the desk says "2 sign-offs waiting"');
  const f = data(rt, FTO);
  ok(f.queueUnread === '' && f.trainees.some(x => x.waitingCount === 1) && (f.warnings || []).length === 0,
     'P1 control, read: the FTO\'s waiting counts are numbers and no warning is added');
  const tr = data(rt, TRAINEE);
  ok(tr.queueUnread === '' && (tr.warnings || []).length === 0 && (tr.waiting || []).length === 1,
     'P1 control, read: the trainee\'s waiting list is as before (1) and no warning is added');
}

/* ================================================================== */
section('P2  02 FTO SHIFT EVAL RAW / PORTAL COACHING not read: every role is told, counts are "Not read" / "Not known"');
/* ================================================================== */
{
  const rt = fresh(['md-decisions']);
  const before = { sup: data(rt, SUP) };
  renameTab(rt, E2);
  const why = /02 FTO SHIFT EVAL RAW is not in this spreadsheet/, fix = /gives it back its name, 02 FTO SHIFT EVAL RAW/;
  const tr = data(rt, TRAINEE);
  ok(why.test(tr.evalUnread || '') && fix.test(tr.evalUnread || '') && (tr.warnings || []).some(w => why.test(w)),
     'P2 trainee: the payload names the tab and the fix in warnings');
  ok(tr.evalCount === null && tr.lastEval === 'Not known' && !(tr.nextMoves || []).some(m => /No evaluation on file yet/.test(m.title)),
     'P2 trainee: evalCount null, lastEval "Not known", and no "No evaluation on file yet" (' + show([tr.evalCount, tr.lastEval]) + ')');
  const fe = (tr.freshness || []).find(x => x.key === 'EVAL') || {};
  ok(fe.ago === 'not read' && fe.count === null, 'P2 trainee: the freshness strip says "not read", not "never" (' + show(fe.ago) + ')');
  const tt = pageH(rt, TRAINEE).text();
  ok(/Not read shifts evaluated/.test(tt) && !/(^|\s)0 shifts evaluated/.test(tt) && !/No evaluation on file yet/.test(tt) &&
     /Shift evaluation not read/.test(tt) && /Last evaluation Not known/.test(tt) && /Not read 02 FTO SHIFT EVAL RAW/.test(tt),
     'P2 trainee home: "Not read shifts evaluated", "Last evaluation Not known", the tab named, no "No evaluation on file yet"');

  const f = data(rt, FTO);
  const listed = (f.trainees || []).filter(x => !x.ambiguous);
  ok(listed.length > 0 && listed.every(x => x.evalCount === null && x.daysSinceEval === null && x.urgency !== 'due' && x.lastEval === 'Not known') &&
     (f.warnings || []).some(w => why.test(w)), 'P2 FTO: no trainee is "due" on a guess, every count is null, and warnings name the tab');
  const ft = pageH(rt, FTO).text();
  ok(!/Shift quiet|Nothing overdue|Never evaluated|NEVER EVALUATED|\b0 evals\b|files? due/.test(ft) && /Evaluations not read/.test(ft) &&
     /evals not read/.test(ft) && /Not read 02 FTO SHIFT EVAL RAW/.test(ft),
     'P2 FTO home: "Evaluations not read", no "Shift quiet" / "Nothing overdue" / "Never evaluated" / "0 evals" (' +
     show((ft.match(/Shift quiet|Nothing overdue|Never evaluated|\b0 evals\b|files? due/) || [''])[0]) + ')');

  const s = data(rt, SUP);
  ok((s.trainees || []).filter(x => !x.ambiguous).every(x => x.why !== 'never evaluated' && x.evalCount === null) &&
     s.hotCount <= before.sup.hotCount && (s.warnings || []).some(w => why.test(w)),
     'P2 supervisor: nobody "never evaluated", hot count not inflated (' + before.sup.hotCount + ' -> ' + s.hotCount + '), warnings name the tab');
  const st = pageH(rt, SUP).text();
  ok(!/all quiet|Get an evaluation on the board|\bClear\b/.test(st) && /evaluations not read/i.test(st) && /Not read 02 FTO SHIFT EVAL RAW/.test(st),
     'P2 supervisor screen: "evaluations not read", no "all quiet", no tile reading "Clear"');

  const dv = data(rt, DIV);
  ok((dv.people || []).every(x => !/never evaluated|days since an evaluation/.test(x.needs || '')) &&
     (dv.stranded || []).every(x => x.lastEval === 'Not known') && (dv.warnings || []).some(w => why.test(w) && fix.test(w)),
     'P2 Division: no "never evaluated" finding on a guess, and the desk\'s warning names the tab and the fix');

  const m = data(rt, MD);
  const clinical = (m.decisions || []).filter(x => /clinical/i.test(x.item));
  ok(clinical.length > 0 && clinical.every(x => (x.evidence || []).some(e => e.label === 'Shift evaluation not read' && why.test(e.summary))),
     'P2 Medical Director: each clinical item says under "What raised it" that the evaluation could not be read (' + clinical.length + ')');
  ok((m.warnings || []).some(w => why.test(w)), 'P2 Medical Director: and the screen\'s warnings name the tab');
  const mt = pageH(rt, MD).text();
  ok(/What raised it Shift evaluation not read/.test(mt), 'P2 Medical Director screen: "What raised it: Shift evaluation not read"');
}
{
  // The trainee column renamed: the same, in the header's words.
  const rt = fresh();
  const sh = sheet(rt, E2); sh.grid[3][col(sh, 'TRAINEE')] = 'WHO';
  const tr = data(rt, TRAINEE);
  ok(/02 FTO SHIFT EVAL RAW is missing one naming the trainee/.test(tr.evalUnread || '') && tr.evalCount === null,
     'P2 trainee column renamed: the trainee payload says so and counts nothing');
}
{
  // Control: read. Numbers, no reason.
  const rt = fresh(['md-decisions']);
  const tr = data(rt, TRAINEE), f = data(rt, FTO), s = data(rt, SUP), m = data(rt, MD);
  ok(tr.evalUnread === '' && typeof tr.evalCount === 'number' && tr.evalCount > 0 && (tr.warnings || []).length === 0,
     'P2 control, read: the trainee\'s count is a number (' + tr.evalCount + ') and no warning');
  ok(f.evalUnread === '' && f.trainees.filter(x => !x.ambiguous).every(x => typeof x.evalCount === 'number'),
     'P2 control, read: the FTO\'s counts are numbers');
  ok(s.evalUnread === '' && !(s.warnings || []).some(w => /02 FTO SHIFT EVAL RAW/.test(w)), 'P2 control, read: the supervisor has no warning');
  ok(!(m.decisions || []).some(x => (x.evidence || []).some(e => e.label === 'Shift evaluation not read')) &&
     !(m.warnings || []).some(w => /02 FTO SHIFT EVAL RAW/.test(w)), 'P2 control, read: the evidence is the evaluation, as before');
}
{
  // PORTAL COACHING renamed: the trainee is told; in PRODUCTION (not made yet, read only) nothing is said.
  const rt = fresh();
  const base = data(rt, TRAINEE);
  renameTab(rt, CO);
  const tr = data(rt, TRAINEE);
  ok((base.coaching || []).length > 0 && /PORTAL COACHING is not in this spreadsheet/.test(tr.coachingUnread || '') &&
     (tr.warnings || []).some(w => /PORTAL COACHING is not in this spreadsheet/.test(w)) && /Not read PORTAL COACHING/.test(pageH(rt, TRAINEE).text()),
     'P2 PORTAL COACHING renamed: the trainee home says it was not read (coaching was ' + (base.coaching || []).length + ')');
  rt.state().scriptProperties.PORTAL_MODE = 'PRODUCTION';
  const tp = data(rt, TRAINEE);
  ok(tp.coachingUnread === '' && !(tp.warnings || []).some(w => /PORTAL COACHING/.test(w)),
     'P2 PORTAL COACHING absent in PRODUCTION (made by goLive): nothing is said');
}

/* ================================================================== */
section('P3  A rename also renames the person\'s 90 PERSON REGISTRY row; the record and the tracker\'s matrix keep the evidence');
/* ================================================================== */
const OLD = 'Jamie Rivers', NEW = 'Jamie Brookhollow';
/** The dup-names book, with Jamie Rivers' PERSON ID on Jamie Rivers' own 19 rows (as production stamps them). */
function pidWorld(fixtures) {
  const rt = fresh(['dup-names'].concat(fixtures || []));
  const ev = sheet(rt, '19 SKILL EVIDENCE LOG'), ti = col(ev, 'TRAINEE'), pi = col(ev, 'PERSON ID');
  let n = 0;
  ev.grid.forEach((r, i) => { if (i >= 4 && r && r[ti] === OLD && !r[pi]) { r[pi] = 'STG-T1'; n++; } });
  return { rt, stamped: n };
}
function sections(rt, who, name) {
  const r = rt.rpc(who, 'recordV1', [name]);
  if (!r.ok) return 'refused';
  const o = {}; (r.value.sections || []).forEach(s => { o[s.key] = s.count; }); return o;
}
function regRow(rt, pid) {
  const sh = sheet(rt, '90 PERSON REGISTRY'), pc = col(sh, 'PERSON ID');
  const r = sh.grid.find((x, i) => i >= 4 && x && x[pc] === pid) || [];
  return { disp: r[col(sh, 'DISPLAY NAME')], norm: r[col(sh, 'NORMALIZED NAME')] };
}
/** The tracker's matrix rebuild (real Code.gs) on this book: SUCCESSFUL REPS by trainee and SKILL ID. */
function trackerMatrix(rt) {
  const tabOf = name => {
    const gg = sheet(rt, name).grid, hd = (gg[3] || []).map(String);
    return gg.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).map(r => {
      const o = {}; hd.forEach((h, i) => { o[h] = r[i] === undefined ? '' : r[i]; }); return o;
    });
  };
  const M = tabOf('01 TRAINEE MASTER'), C = tabOf('15 SKILL CATALOG'), E = tabOf('19 SKILL EVIDENCE LOG'), R = tabOf('90 PERSON REGISTRY');
  const input = {
    master: M.map(r => ({ 'Trainee': r['TRAINEE'], 'Employee ID': r['EMPLOYEE ID'], 'Level': r['LEVEL'],
      'Training officer': r['ASSIGNED FTO'], 'Current Phase': r['CURRENT PHASE'], 'Program status': r['SET STATUS'] })),
    catalog: C.map(r => Object.assign({}, r, { 'APPROVAL STATUS': 'APPROVED' })),
    evidence: E.map((r, i) => ({ 'EVENT ID': 'STG-E' + (i + 1), 'TIMESTAMP': r['TIMESTAMP'], 'SHIFT DATE': r['SHIFT DATE'],
      'TRAINEE': r['TRAINEE'], 'FTO': r['FTO'], 'SKILL ID': r['SKILL ID'], 'SKILL': r['SKILL'], 'STAGE': r['STAGE'],
      'OUTCOME': r['OUTCOME'], 'Accepted?': r['VALIDATION RESULT'], 'SOURCE RESPONSE ID': r['SOURCE RESPONSE ID'],
      'PERSON ID': r['PERSON ID'] })),
    registry: R
  };
  const enc = JSON.stringify(input, function (k, v) { const raw = this[k]; return raw instanceof Date ? { d: raw.toISOString() } : v; });
  const child = spawnSync(process.execPath, [__filename, '--tracker'], { input: enc, encoding: 'utf8' });
  try { return JSON.parse(child.stdout); } catch (e) { return { error: String(child.stderr || '').slice(0, 200) }; }
}
const repsOf = (m, who) => Array.isArray(m) ? m.filter(r => r.trainee === who).reduce((n, r) => n + Number(r.successful || 0), 0) : NaN;
{
  const { rt, stamped } = pidWorld();
  ok(stamped > 0, 'P3 setup: ' + stamped + ' of ' + OLD + '\'s 19 rows carry the registry PERSON ID STG-T1');
  const before = { div: sections(rt, DIV, OLD), self: sections(rt, TRAINEE, OLD), fto: sections(rt, FTO, OLD) };
  const m0 = trackerMatrix(rt);
  const reps0 = repsOf(m0, OLD);
  ok(before.div.EVIDENCE > 0 && reps0 > 0, 'P3 setup: before the rename the record has EVIDENCE ' + before.div.EVIDENCE +
     ' and the tracker\'s matrix counts ' + reps0 + ' successful reps for ' + OLD);
  rt.state().scriptProperties.PORTAL_RENAME = OLD + ' -> ' + NEW;
  const startBefore = owner(rt, 'START');
  ok(/a rename is set in PORTAL_RENAME: Jamie Rivers -> Jamie Brookhollow/.test(startBefore) &&
     /90 PERSON REGISTRY row \d+ \(PERSON ID STG-T1, TRAINEE\): DISPLAY NAME "Jamie Rivers" -> "Jamie Brookhollow"; NORMALIZED NAME "jamie rivers" -> "jamie brookhollow"/.test(startBefore),
     'P3 START lists the rename before it runs, with the registry change');
  const out = owner(rt, 'applyRename');
  ok(/90 PERSON REGISTRY/.test(out) && /PERSON ID STG-T1, TRAINEE/.test(out), 'P3 applyRename says the registry row was changed');
  const reg = regRow(rt, 'STG-T1');
  ok(reg.disp === NEW && reg.norm === 'jamie brookhollow', 'P3 the registry row now reads ' + show([reg.disp, reg.norm]));
  const log = rows(rt, 'PORTAL RENAME LOG').filter(r => r[1] === '90 PERSON REGISTRY');
  ok(log.length === 2 && log.some(r => r[5] === OLD && r[6] === NEW) && log.some(r => r[5] === 'jamie rivers' && r[6] === 'jamie brookhollow'),
     'P3 both registry cells are on PORTAL RENAME LOG, like every other cell (' + log.length + ')');
  const after = { div: sections(rt, DIV, NEW), self: sections(rt, TRAINEE, NEW), fto: sections(rt, FTO, NEW) };
  ok(JSON.stringify(after) === JSON.stringify(before), 'P3 the renamed trainee\'s record keeps every section, EVIDENCE included, for ' +
     'the Division, the trainee and the FTO (' + show(before.div) + ' -> ' + show(after.div) + ')');
  const m1 = trackerMatrix(rt);
  const reps1 = repsOf(m1, NEW);
  ok(Array.isArray(m1) && reps1 === reps0 && repsOf(m1, OLD) === 0,
     'P3 the tracker\'s own matrix rebuild (real Code.gs) counts ' + reps1 + ' successful reps for ' + NEW + ' (was ' + reps0 + ' for ' + OLD + ')');
  const s1 = owner(rt, 'START'), c1 = owner(rt, 'CHECK_EVERYTHING');
  ok(!/PERSON ID\(s\) used on 19 SKILL EVIDENCE LOG/.test(s1 + c1), 'P3 after the rename START and CHECK_EVERYTHING find nothing left behind');
  owner(rt, 'undoRename');
  const back = regRow(rt, 'STG-T1');
  ok(back.disp === OLD && back.norm === 'jamie rivers', 'P3 undoRename puts the registry row back ' + show([back.disp, back.norm]));
}
{
  // Two TRAINEE rows of the old name: refused, nothing written.
  const { rt } = pidWorld();
  const reg = sheet(rt, '90 PERSON REGISTRY'), hd = reg.grid[3];
  reg.grid.push(hd.map(h => ({ 'PERSON ID': 'STG-T9', 'TYPE': 'TRAINEE', 'DISPLAY NAME': OLD, 'NORMALIZED NAME': 'jamie rivers', 'ACTIVE': 'N' })[h] || ''));
  rt.state().scriptProperties.PORTAL_RENAME = OLD + ' -> ' + NEW;
  const snap = snapshot(rt);
  const out = owner(rt, 'applyRename');
  ok(/THE RENAME WAS NOT MADE\. Nothing was changed/.test(out) && /2 rows of TYPE TRAINEE on 90 PERSON REGISTRY are named "Jamie Rivers"/.test(out) &&
     /STG-T1/.test(out) && /STG-T9/.test(out) && /It is not guessed/.test(out),
     'P3 two TRAINEE registry rows of the name: refused, saying which and why');
  ok(snapshot(rt) === snap && !sheet(rt, 'PORTAL RENAME LOG'), 'P3 and nothing was written anywhere');
  ok(/the rename set in PORTAL_RENAME cannot be made/.test(owner(rt, 'START')), 'P3 START says the rename cannot be made');
}
{
  // An FTO with no registry row: the rename goes ahead and the registry is left as it is, said plainly.
  const rt = fresh(['dup-names']);
  const regBefore = JSON.stringify(sheet(rt, '90 PERSON REGISTRY').grid);
  rt.state().scriptProperties.PORTAL_RENAME = 'Marcus Vane -> Marcus Valeheart';
  const out = owner(rt, 'applyRename');
  ok(/cell\(s\) changed/.test(out) && /90 PERSON REGISTRY: no TRAINEE or FTO row is named "Marcus Vane", so nothing on it needs to change/.test(out) &&
     JSON.stringify(sheet(rt, '90 PERSON REGISTRY').grid) === regBefore,
     'P3 no registry row of that name: the rename is made, the registry is not touched, and the run says so');
}
{
  // A LEADER row of the name is never changed here.
  const rt = fresh();
  const regBefore = JSON.stringify(sheet(rt, '90 PERSON REGISTRY').grid);
  const ros = sheet(rt, '22 FTO ROSTER');
  ros.grid.push(ros.grid[3].map((h, i) => (i === 0 ? 'Staging Division Chief' : '')));
  rt.state().scriptProperties.PORTAL_RENAME = 'Staging Division Chief -> Staging Division Head';
  const out = owner(rt, 'applyRename');
  ok(/is TYPE LEADER and is named "Staging Division Chief" too\. It is not changed here/.test(out) &&
     JSON.stringify(sheet(rt, '90 PERSON REGISTRY').grid) === regBefore, 'P3 a LEADER row of the name is left as it is, and said');
}
{
  // The read-only finding: a PERSON ID on 19 whose registry name is nobody on file (a rename that missed the registry).
  const { rt } = pidWorld(['archive']);
  const reg = sheet(rt, '90 PERSON REGISTRY'), hd = reg.grid[3];
  // Control: a normal book - archived trainees included - gives nothing.
  reg.grid.push(hd.map(h => ({ 'PERSON ID': 'STG-T5', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Morgan Tally', 'NORMALIZED NAME': 'morgan tally', 'ACTIVE': 'N' })[h] || ''));
  const ev = sheet(rt, '19 SKILL EVIDENCE LOG');
  const one = ev.grid.find((r, i) => i >= 4 && r && r[col(ev, 'PERSON ID')] === 'STG-T1');
  const arch = one.slice(); arch[col(ev, 'TRAINEE')] = 'Morgan Tally'; arch[col(ev, 'PERSON ID')] = 'STG-T5'; arch[col(ev, 'SOURCE RESPONSE ID')] = 'STG-RESP-ARCH';
  ev.grid.push(arch);
  ok(rows(rt, '17 TRAINEE ARCHIVE').some(r => r[1] === 'Morgan Tally') && !rows(rt, '01 TRAINEE MASTER').some(r => r[0] === 'Morgan Tally'),
     'P3 setup: Morgan Tally is only on 17 TRAINEE ARCHIVE, and a 19 row carries that registry PERSON ID');
  const s0 = owner(rt, 'START'), c0 = owner(rt, 'CHECK_EVERYTHING');
  ok(!/PERSON ID\(s\) used on 19 SKILL EVIDENCE LOG/.test(s0 + c0) && !/Not checked/.test(c0),
     'P3 control: a normal book, with an archived trainee\'s PERSON ID on 19, gives no warning');
  // 01 and 19 renamed by hand, the registry not: the state portal-2.12.0's rename left.
  const m = sheet(rt, '01 TRAINEE MASTER');
  m.grid.forEach((r, i) => { if (i >= 4 && r && r[col(m, 'TRAINEE')] === OLD) r[col(m, 'TRAINEE')] = NEW; });
  ev.grid.forEach((r, i) => { if (i >= 4 && r && r[col(ev, 'TRAINEE')] === OLD) r[col(ev, 'TRAINEE')] = NEW; });
  const snap = snapshot(rt);
  const s1 = owner(rt, 'START'), c1 = owner(rt, 'CHECK_EVERYTHING');
  const said = /1 PERSON ID\(s\) used on 19 SKILL EVIDENCE LOG belong to a 90 PERSON REGISTRY name that is on no trainee master, not on 17 TRAINEE ARCHIVE and not on 22 FTO ROSTER: "Jamie Rivers" \(PERSON ID STG-T1, \d+ rows\)/;
  ok(said.test(s1), 'P3 START names the PERSON ID whose registry name is nobody on file');
  ok(said.test(c1), 'P3 CHECK_EVERYTHING names it too');
  ok(snapshot(rt) === snap, 'P3 and neither changed anything');
}

/* Fix-up (review of c96c1ac): the registry is followed without a guess. A
   row with no PERSON ID is nobody (the tracker and the portal skip it); the
   new name is checked as well as the old; a person the registry knows under
   another name is refused, not renamed past; the preview speaks before the
   run, and a failing read-only check says so. */
function regAddRow(rt, o) { const sh = sheet(rt, '90 PERSON REGISTRY'); sh.grid.push(sh.grid[3].map(h => (o[h] === undefined ? '' : o[h]))); }
function regSet(rt, pid, h, v) { const sh = sheet(rt, '90 PERSON REGISTRY'); sh.grid.forEach((r, i) => { if (i >= 4 && r && r[col(sh, 'PERSON ID')] === pid) r[col(sh, h)] = v; }); }
const resolveIn = (m, who) => m && m.resolve ? m.resolve[who] : undefined;
{
  // A second TRAINEE row of the old name with no PERSON ID does not make the name ambiguous.
  const { rt } = pidWorld();
  regAddRow(rt, { 'PERSON ID': '', 'TYPE': 'TRAINEE', 'DISPLAY NAME': OLD, 'NORMALIZED NAME': 'jamie rivers', 'ACTIVE': 'N' });
  rt.state().scriptProperties.PORTAL_RENAME = OLD + ' -> ' + NEW;
  const reps0 = repsOf(trackerMatrix(rt), OLD);
  const out = owner(rt, 'applyRename');
  const blankRow = sheet(rt, '90 PERSON REGISTRY').grid.find((r, i) => i >= 4 && r && !r[0] && r[col(sheet(rt, '90 PERSON REGISTRY'), 'TYPE')] === 'TRAINEE');
  ok(!/NOT MADE/.test(out) && regRow(rt, 'STG-T1').disp === NEW && blankRow && blankRow[2] === OLD &&
     /is named "Jamie Rivers" but has no PERSON ID, so neither the tracker nor the portal counts anything for it/.test(out),
     'P3 fix-up: a TRAINEE row of the old name with no PERSON ID is said and left; the rename is made and STG-T1 follows it');
  const reps1 = repsOf(trackerMatrix(rt), NEW);
  ok(reps0 > 0 && reps1 === reps0, 'P3 fix-up: and the tracker\'s matrix (real Code.gs) counts ' + reps1 + ' successful reps for ' + NEW);
}
{
  // The new name is already a registry TRAINEE (an archived person): refused, nothing written, START says it first.
  const { rt } = pidWorld();
  regAddRow(rt, { 'PERSON ID': 'STG-T7', 'TYPE': 'TRAINEE', 'DISPLAY NAME': NEW, 'NORMALIZED NAME': 'jamie brookhollow', 'ACTIVE': 'N' });
  rt.state().scriptProperties.PORTAL_RENAME = OLD + ' -> ' + NEW;
  const snap = snapshot(rt);
  const start = owner(rt, 'START');
  ok(/the rename set in PORTAL_RENAME cannot be made: Jamie Rivers -> Jamie Brookhollow/.test(start) &&
     /Run now, it would be refused, and nothing would be changed\./.test(start) && !/WAS NOT MADE/.test(start) &&
     /already has a row of TYPE TRAINEE named "Jamie Brookhollow" \(row \d+, PERSON ID STG-T7\)/.test(start),
     'P3 fix-up: START says, before anything is run, that the rename would be refused and why (new name already on the registry)');
  const out = owner(rt, 'applyRename');
  ok(/THE RENAME WAS NOT MADE\. Nothing was changed/.test(out) && /PERSON ID STG-T7/.test(out) && /It is not guessed/.test(out),
     'P3 fix-up: applyRename refuses: the new name is already a TRAINEE registry row (STG-T7)');
  ok(snapshot(rt) === snap && !sheet(rt, 'PORTAL RENAME LOG'), 'P3 fix-up: and nothing was written anywhere');
}
{
  // The registry knows this trainee under another spelling (no row of the old name): refused, not renamed past.
  const { rt } = pidWorld();
  regSet(rt, 'STG-T1', 'DISPLAY NAME', 'Jamie Q. Rivers'); regSet(rt, 'STG-T1', 'NORMALIZED NAME', 'jamie q. rivers');
  rt.state().scriptProperties.PORTAL_RENAME = OLD + ' -> ' + NEW;
  const snap = snapshot(rt);
  const out = owner(rt, 'applyRename');
  ok(/THE RENAME WAS NOT MADE\. Nothing was changed/.test(out) &&
     /rows? on 19 SKILL EVIDENCE LOG name "Jamie Rivers" and carry PERSON ID STG-T1, which 90 PERSON REGISTRY calls "Jamie Q\. Rivers"/.test(out) &&
     /no row of TYPE TRAINEE with a PERSON ID is named "Jamie Rivers"/.test(out),
     'P3 fix-up: no registry row of the old name, but the trainee\'s 19 rows carry a PERSON ID the registry names otherwise: refused, saying which');
  ok(snapshot(rt) === snap, 'P3 fix-up: and nothing was written');
}
{
  // The registry was corrected first: STG-T1 already carries the new name, and the trainee's 19 rows carry STG-T1.
  const { rt } = pidWorld();
  regSet(rt, 'STG-T1', 'DISPLAY NAME', NEW); regSet(rt, 'STG-T1', 'NORMALIZED NAME', 'jamie brookhollow');
  rt.state().scriptProperties.PORTAL_RENAME = OLD + ' -> ' + NEW;
  const regBefore = JSON.stringify(sheet(rt, '90 PERSON REGISTRY').grid);
  const out = owner(rt, 'applyRename');
  ok(!/NOT MADE/.test(out) && /is already named "Jamie Brookhollow", and the 19 SKILL EVIDENCE LOG rows of "Jamie Rivers" carry that PERSON ID, so it is this person/.test(out) &&
     JSON.stringify(sheet(rt, '90 PERSON REGISTRY').grid) === regBefore && rows(rt, '01 TRAINEE MASTER').some(r => r[0] === NEW),
     'P3 fix-up: a registry row already corrected and shown to be this person by its PERSON ID: the rename is made, the registry left as it is');
  const reps = repsOf(trackerMatrix(rt), NEW);
  ok(reps > 0, 'P3 fix-up: and the tracker\'s matrix (real Code.gs) counts ' + reps + ' successful reps for ' + NEW);
}
{
  // TYPE in mixed case: no line says both "change it by hand" and "nothing needs to change".
  const { rt } = pidWorld();
  regSet(rt, 'STG-T1', 'TYPE', 'Trainee');
  rt.state().scriptProperties.PORTAL_RENAME = OLD + ' -> ' + NEW;
  const out = owner(rt, 'applyRename');
  ok(/is TYPE Trainee and is named "Jamie Rivers" too/.test(out) && !/nothing on it needs to change/.test(out) &&
     /no row of TYPE TRAINEE or FTO is named "Jamie Rivers", so the rename changes no row on it/.test(out),
     'P3 fix-up: a row of TYPE "Trainee" is said once, without a line that contradicts it');
}
{
  // Training officers: the registry FTO row follows; a clash or a row known by EMAIL under another name is refused.
  const DANA = 'Dana Whitlock', DANA2 = 'Dana Whitbrook';
  // The officer's address as the staging roster holds it (read, not typed here).
  const rosterMail = rt => { const sh = sheet(rt, '22 FTO ROSTER'); const r = sh.grid.find((x, i) => i >= 4 && x && x[0] === DANA); return String(r[col(sh, 'EMAIL')]); };
  let MAIL = '';
  const mk = setup => { const rt = fresh(['dup-names']); MAIL = rosterMail(rt); setup(rt); rt.state().scriptProperties.PORTAL_RENAME = DANA + ' -> ' + DANA2; return rt; };
  let rt = mk(r => regAddRow(r, { 'PERSON ID': 'STG-F1', 'TYPE': 'FTO', 'DISPLAY NAME': DANA, 'NORMALIZED NAME': 'dana whitlock', 'EMAIL': MAIL }));
  let out = owner(rt, 'applyRename');
  ok(!/NOT MADE/.test(out) && regRow(rt, 'STG-F1').disp === DANA2 && regRow(rt, 'STG-F1').norm === 'dana whitbrook',
     'P3 fix-up: an FTO\'s registry row follows the rename');
  rt = mk(r => { regAddRow(r, { 'PERSON ID': 'STG-F1', 'TYPE': 'FTO', 'DISPLAY NAME': DANA, 'NORMALIZED NAME': 'dana whitlock', 'EMAIL': MAIL });
                 regAddRow(r, { 'PERSON ID': 'STG-F9', 'TYPE': 'FTO', 'DISPLAY NAME': DANA2, 'NORMALIZED NAME': 'dana whitbrook', 'EMAIL': 'other.officer@example.invalid' }); });
  let snap = snapshot(rt);
  out = owner(rt, 'applyRename');
  ok(/THE RENAME WAS NOT MADE/.test(out) && /already has a row of TYPE FTO named "Dana Whitbrook" \(row \d+, PERSON ID STG-F9\)/.test(out) && snapshot(rt) === snap,
     'P3 fix-up: the new name already on another FTO registry row: refused, nothing written');
  rt = mk(r => regAddRow(r, { 'PERSON ID': 'STG-F1', 'TYPE': 'FTO', 'DISPLAY NAME': 'Dana R. Whitlock', 'NORMALIZED NAME': 'dana r. whitlock', 'EMAIL': MAIL }));
  snap = snapshot(rt);
  out = owner(rt, 'applyRename');
  ok(/THE RENAME WAS NOT MADE/.test(out) && /with the EMAIL this officer has on 22 FTO ROSTER \(row \d+, PERSON ID STG-F1, named "Dana R\. Whitlock"\) is not named "Dana Whitlock"/.test(out) &&
     snapshot(rt) === snap, 'P3 fix-up: the officer\'s registry row (found by roster EMAIL) is named otherwise: refused, nothing written');
  rt = mk(r => regAddRow(r, { 'PERSON ID': 'STG-F1', 'TYPE': 'FTO', 'DISPLAY NAME': DANA2, 'NORMALIZED NAME': 'dana whitbrook', 'EMAIL': MAIL }));
  const regBefore = JSON.stringify(sheet(rt, '90 PERSON REGISTRY').grid);
  out = owner(rt, 'applyRename');
  ok(!/NOT MADE/.test(out) && /is already named "Dana Whitbrook" and has the EMAIL this officer has on 22 FTO ROSTER, so it is this person/.test(out) &&
     JSON.stringify(sheet(rt, '90 PERSON REGISTRY').grid) === regBefore,
     'P3 fix-up: an FTO registry row already corrected (same roster EMAIL): the rename is made, the registry left as it is');
}
{
  // The read-only checks say when they could not be made, instead of printing the same nothing as a clean book.
  const rt = fresh(['dup-names'], [{ name: 'zz_gap_throws', code: 'function registryNameGapsV1_() { throw new Error("synthetic read failure"); }' }]);
  const s = owner(rt, 'START'), c = owner(rt, 'CHECK_EVERYTHING');
  const said = /Not checked: whether each PERSON ID used on 19 SKILL EVIDENCE LOG belongs to a 90 PERSON REGISTRY name on file \(synthetic read failure\)/;
  ok(said.test(s), 'P3 fix-up: START says the registry-name check could not be made, with the reason');
  ok(said.test(c), 'P3 fix-up: CHECK_EVERYTHING says it too');
}

/* ================================================================== */
section('P4  A reason of invisible characters is no reason: advance, release, close, Settle, clear a response, acknowledge, coaching');
/* ================================================================== */
const ZW = '​'.repeat(8), CF = '⁣‎⁤⁡⁢‏⁠⁣';
/* Fix-up (review of c96c1ac): characters that show nothing on their own and
   are no letter or digit for the sign-off rule either - control characters,
   lone combining marks, variation selectors - and the letters that show as a
   blank (Hangul filler, Braille blank). Each was 8 visible characters. */
const UNSEEN = [['8 x U+0001 (control)', '\u0001'.repeat(8)], ['8 x U+0085 (control, next line)', '\u0085'.repeat(8)],
  ['8 x U+034F (combining grapheme joiner)', '\u034F'.repeat(8)], ['8 x U+0301 (lone combining acute)', '\u0301'.repeat(8)],
  ['8 x U+FE0F (variation selector)', '\uFE0F'.repeat(8)], ['8 x U+2800 (Braille blank)', '\u2800'.repeat(8)],
  ['8 x U+3164 (Hangul filler)', '\u3164'.repeat(8)], ['a mix of them with spaces', ' \u0001\u0301 \u2800\uFE0F\u3164 \u0085\u034F ']];
function refusedNothingWritten(label, fn, args, as, re) {
  [['8 x U+200B', ZW], ['8 format characters', CF], ['spaces and U+200B', '  ​ ​​ ​​​ ']].concat(UNSEEN).forEach(function ([what, reason]) {
    const rt = fresh(['archive']);
    const snap = snapshot(rt);
    const r = rt.rpc(as || DIV, fn, args(reason));
    ok(!r.ok && re.test(String(r.error && r.error.message)) && snapshot(rt) === snap,
       'P4 ' + label + ', reason of ' + what + ': refused, nothing written (' + show(r.ok ? r.value : String(r.error.message).slice(0, 70)) + ')');
  });
}
refusedNothingWritten('advance a phase', 'advanceTraineePhaseV1', w => ['Alex Bramble', w, 'Phase 3'], DIV, /Type why you are advancing them/);
refusedNothingWritten('release', 'releaseTraineeV1', w => ['Priya Okafor', w, 'Active'], DIV, /Type why they are cleared/);
refusedNothingWritten('close', 'closeTraineeV1', w => ['Sam Ledger', w, 'Active'], DIV, /Type why training is ending/);
refusedNothingWritten('Settle', 'settleDuplicateV1', w => ['Jamie Rivers', E2, 'DAY:|2026-8-18', 'BOTH_STAND', w], DIV, /Type why\. It goes on the permanent record/);
refusedNothingWritten('clear a form response', 'reviewFormResponseV1', w => ['Form Responses 1', 2, w], DIV, /Type why you are clearing this from the desk/);
refusedNothingWritten('acknowledge a finding', 'acknowledgeFindingV1', w => ['Sam Ledger', 'no training officer is named', w, 7, 'wid-' + w.length], DIV,
  /Say what you are doing about it/);
refusedNothingWritten('coaching note', 'createCoachingV1', w => ['Jamie Rivers', w, 'wid-c-' + w.length], FTO, /Type the note/);
{
  // Controls: eight visible characters, spaces between words counted as before, still pass.
  const rt = fresh();
  const r = rt.rpc(DIV, 'advanceTraineePhaseV1', ['Alex Bramble', 'a b c de', 'Phase 3']);
  ok(r.ok && rows(rt, '01 TRAINEE MASTER').some(x => x[0] === 'Alex Bramble' && x[6] === 'Phase 4'),
     'P4 control: "a b c de" (8 characters with the spaces) still advances a phase, as before (' + show(r.ok ? 'ok' : r.error.message) + ')');
  const c = rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', '​Slow down.', 'wid-ok-1']);
  ok(c.ok, 'P4 control: a note with an invisible character beside 8 visible ones is accepted, as typed');
}
{
  // Fix-up controls: what can be seen still counts as before.
  [['decomposed letters (e + U+0301), 8 letters', 'Cafe\u0301 ok now'], ['emoji with a variation selector', 'Done \u2714\uFE0F ok'],
   ['8 characters with punctuation and spaces', 'ok - 1 2'], ['a line break between words', 'ok\nfine now']].forEach(function ([what, reason]) {
    const rt = fresh();
    const r = rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', reason, 'wid-ctl-' + what.length]);
    ok(r.ok, 'P4 control: a coaching note of ' + what + ' is accepted, as typed (' + show(r.ok ? 'ok' : r.error.message) + ')');
  });
}
{
  // The page measures as the server does: the buttons offer nothing the server refuses, and refuse nothing it takes.
  const m1 = BODY.match(/var REASON_INVISIBLE_ = [^;]+;/), m2 = BODY.match(/var REASON_UNSEEN_ = \(function\(\)\{[\s\S]*?\n\}\)\(\);/),
        m3 = BODY.match(/function reasonVisibleLen_\(why\)\{[\s\S]*?\n\}/);
  ok(!!(m1 && m2 && m3), 'P4 the page has its reason measure (REASON_UNSEEN_, reasonVisibleLen_)');
  if (m1 && m2 && m3) {
    const pageLen = new Function(m1[0] + m2[0] + m3[0] + '; return reasonVisibleLen_;')();
    const rt = fresh();
    const bad = UNSEEN.concat([['8 x U+200B', ZW], ['8 format characters', CF]]).filter(([, v]) => pageLen(v) >= 8).map(([w]) => w);
    ok(!bad.length, 'P4 the page counts none of the unseen reasons as 8 visible characters (' + show(bad) + ')');
    const same = ['a b c de', 'Cafe\u0301 ok now', 'ok - 1 2', ' \u0001x\u2800 '].every(v => pageLen(v) === rt.editorRun(OWNER, 'reasonVisibleLengthV1_', [v]).result);
    ok(same, 'P4 the page and the server give the same count for visible reasons');
  }
}
{
  // A REAL flagged pair on Settle (the case above names a pair that is not flagged, so it is refused for that).
  const rt = fresh(['dup-names']);
  const ib = rt.rpc(DIV, 'divisionInboxV1', []);
  const d = ib.ok ? (ib.value.duplicateSubs || [])[0] : null;
  ok(!!d, 'P4 setup: the dup-names book has a pair flagged on Settle');
  if (d) {
    [['8 x U+200B', ZW]].concat(UNSEEN.slice(0, 3)).forEach(function ([what, reason]) {
      const rt2 = fresh(['dup-names']);
      const snap = snapshot(rt2);
      const r = rt2.rpc(DIV, 'settleDuplicateV1', [d.trainee, d.tab, d.dupKey, 'BOTH_STAND', reason]);
      ok(!r.ok && /Type why\. It goes on the permanent record/.test(String(r.error && r.error.message)) && snapshot(rt2) === snap,
         'P4 Settle, a flagged pair, reason of ' + what + ': refused, nothing written (' + show(r.ok ? r.value : String(r.error.message).slice(0, 70)) + ')');
    });
    const ctl = rt.rpc(DIV, 'settleDuplicateV1', [d.trainee, d.tab, d.dupKey, 'BOTH_STAND', 'Synthetic: two shifts that day.']);
    ok(ctl.ok, 'P4 control: the same pair settles with a reason that can be seen (' + show(ctl.ok ? 'ok' : ctl.error.message) + ')');
  }
}
{
  // A REAL waiting form response (the case above names a tab that is not there).
  const withResponse = function () {
    const rt = fresh();
    book(rt).sheets.push({ sheetId: 424243, name: 'Form Responses 9',
      grid: [['Timestamp', 'Email Address', 'Trainee', 'Shift date', 'Skill', 'Stage', 'Outcome'],
             [new Date('2026-08-18T20:00:00Z'), FTO, 'Jamie Rivers', new Date('2026-08-18T04:00:00Z'), 'Intubation', 'A', 'Successful']],
      maxRows: 1000, maxCols: 26, frozenRows: 1, frozenCols: 0, hidden: false, validations: {}, protections: [],
      conditionalFormats: [], filter: null, notes: {}, formulas: {} });
    return rt;
  };
  const rt = withResponse();
  const ib = rt.rpc(DIV, 'divisionInboxV1', []);
  const fw = ib.ok ? ((ib.value.formWaiting || {}).list || []) : [];
  ok(fw.some(x => (x.tab || x.tabName) === 'Form Responses 9'), 'P4 setup: a form response is waiting on the desk (' + fw.length + ')');
  [['8 x U+200B', ZW]].concat(UNSEEN.slice(3, 6)).forEach(function ([what, reason]) {
    const rt2 = withResponse();
    const snap = snapshot(rt2);
    const r = rt2.rpc(DIV, 'reviewFormResponseV1', ['Form Responses 9', 2, reason]);
    ok(!r.ok && /Type why you are clearing this from the desk/.test(String(r.error && r.error.message)) && snapshot(rt2) === snap,
       'P4 clear a waiting form response, reason of ' + what + ': refused, nothing written (' + show(r.ok ? r.value : String(r.error.message).slice(0, 70)) + ')');
  });
  const ctl = rt.rpc(DIV, 'reviewFormResponseV1', ['Form Responses 9', 2, 'Synthetic: handled in the tracker.']);
  ok(ctl.ok && rows(rt, 'PORTAL FORM REVIEWS').length === 1, 'P4 control: it clears with a reason that can be seen (' + show(ctl.ok ? 'ok' : ctl.error.message) + ')');
}

/* ================================================================== */
section('P5  The printed report and the record say what could not be read, instead of dropping a category');
/* ================================================================== */
function report(rt, name) { const r = rt.rpc(DIV, 'traineeReportHtmlV1', [name]); return r.ok ? r.value : 'REFUSED ' + r.error.message; }
const NOT_IN = /<b>Not in this report:<\/b> ([^<]*)/g;
const notIn = html => { const o = []; let m; while ((m = NOT_IN.exec(html))) o.push(m[1]); NOT_IN.lastIndex = 0; return o; };
[['03 SELF-REFLECTION RAW renamed', rt => renameTab(rt, '03 SELF-REFLECTION RAW'),
  /^Self-reflection: 03 SELF-REFLECTION RAW could not be read\. Nothing from it is listed here; this is not a finding that there is none\.$/],
 ['19 SKILL EVIDENCE LOG without a TRAINEE column', rt => { const sh = sheet(rt, '19 SKILL EVIDENCE LOG'); sh.grid[3][col(sh, 'TRAINEE')] = 'WHO'; },
  /^Skill logged: 19 SKILL EVIDENCE LOG has no column naming the trainee, so no row on it could be matched to this trainee\./],
 ['21 SKILL SIGN-OFF LOG renamed', rt => renameTab(rt, '21 SKILL SIGN-OFF LOG'), /^Sign-off: 21 SKILL SIGN-OFF LOG could not be read\./],
 ['04 URGENT CONCERNS RAW renamed', rt => renameTab(rt, '04 URGENT CONCERNS RAW'), /^Urgent concern: 04 URGENT CONCERNS RAW could not be read\./]
].forEach(function ([label, breakIt, line]) {
  const rt = fresh();
  breakIt(rt);
  const lines = notIn(report(rt, 'Jamie Rivers'));
  ok(lines.some(l => line.test(l)), 'P5 ' + label + ': the report says "Not in this report:" for it (' + show(lines.map(l => l.slice(0, 60))) + ')');
  const rec = rt.rpc(DIV, 'recordV1', ['Jamie Rivers']);
  ok(rec.ok && (rec.value.unreadLines || []).some(l => line.test(l)), 'P5 ' + label + ': the record screen\'s answer says so too');
});
{
  const rt = fresh();
  ok(notIn(report(rt, 'Jamie Rivers')).length === 0, 'P5 control: every tab read - no "Not in this report:" line');
  const rec = rt.rpc(DIV, 'recordV1', ['Jamie Rivers']);
  ok(rec.ok && (rec.value.unreadLines || []).length === 0, 'P5 control: and none on the record');
  renameTab(rt, '03 SELF-REFLECTION RAW');
  const fr = (data(rt, TRAINEE).freshness || []).find(x => x.key === 'REFLECT') || {};
  ok(fr.ago === 'not read', 'P5 the trainee\'s freshness strip says "not read" for it, not "never" (' + show(fr.ago) + ')');
}

/* ================================================================== */
section('P6  92 ASSIGNMENT HISTORY and 17 TRAINEE ARCHIVE: a row the tracker appended meanwhile is kept (appendRow)');
/* ================================================================== */
const H92 = ['ASSIGNMENT ID', 'PERSON ID', 'TRAINEE', 'LEVEL', 'ENTRY PROFILE', 'FTO', 'FTO PERSON ID', 'PHASE', 'PHASE START', 'STATUS',
  'OPENED', 'CLOSED', 'SOURCE', 'NOTES'];
function addTab(rt, name, headers) {
  const b = book(rt);
  b.sheets.push({ sheetId: 9200 + b.sheets.length, name: name, grid: [['STAGING (invented)'], [], [], headers.slice()],
    maxRows: 1000, maxCols: Math.max(26, headers.length), frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} });
}
const RACE = [{ name: 'zz_race_shim', code: RACE_SHIM }];
{
  const rt = fresh([], RACE);
  addTab(rt, '92 ASSIGNMENT HISTORY', H92);
  const p = rt.state().scriptProperties;
  p.RACE_TAB = '92 ASSIGNMENT HISTORY';
  p.RACE_ROW = JSON.stringify(['TRK-A', 'STAGING (invented) tracker row', 'Sam Ledger', 'EMT', '', 'Dana Whitlock', '', 'Phase 1', '', 'ACTIVE', '', '', 'tracker', '']);
  const r = rt.rpc(DIV, 'advanceTraineePhaseV1', ['Alex Bramble', 'Synthetic: objectives met.', 'Phase 3']);
  const all = rows(rt, '92 ASSIGNMENT HISTORY');
  const trackerRows = all.filter(x => x[0] === 'TRK-A'), mine = all.filter(x => x[2] === 'Alex Bramble');
  const asked = Number(p.RACE_N || 0);
  ok(r.ok && asked > 0 && trackerRows.length === asked && mine.length === 1 && mine[0][7] === 'Phase 4',
     'P6 92 ASSIGNMENT HISTORY: the advance\'s row is there once, and every row the tracker appended meanwhile is kept (' +
     trackerRows.length + ' of ' + asked + ')');
}
{
  const rt = fresh(['archive'], RACE);
  const p = rt.state().scriptProperties;
  p.RACE_TAB = '17 TRAINEE ARCHIVE';
  p.RACE_ROW = JSON.stringify([new Date(Date.parse(T0)).toISOString(), 'STAGING (invented) tracker archive row', 'EMT', 'A', 'Marcus Vane', 'Phase 2', 'Resigned', 1, '']);
  const r = rt.rpc(DIV, 'closeTraineeV1', ['Sam Ledger', 'Synthetic: left the service.', 'Active']);
  const all = rows(rt, '17 TRAINEE ARCHIVE');
  const trackerRows = all.filter(x => /tracker archive row/.test(String(x[1]))), mine = all.filter(x => x[1] === 'Sam Ledger');
  const asked = Number(p.RACE_N || 0);
  ok(r.ok && asked > 0 && trackerRows.length === asked && mine.length === 1,
     'P6 17 TRAINEE ARCHIVE: the close\'s row is there once, and every row the tracker appended meanwhile is kept (' +
     trackerRows.length + ' of ' + asked + ')');
}
{
  // The staging emulator's appendRow lands after the last row that holds anything.
  const rt = fresh(['archive']);
  const n0 = rows(rt, '17 TRAINEE ARCHIVE').length;
  const r = rt.rpc(DIV, 'releaseTraineeV1', ['Priya Okafor', 'Synthetic: every objective met.', 'Active']);
  const all = rows(rt, '17 TRAINEE ARCHIVE');
  ok(r.ok && all.length === n0 + 1 && all[all.length - 1][1] === 'Priya Okafor',
     'P6 the emulator appends the release\'s archive row after the last one (' + n0 + ' -> ' + all.length + ')');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
