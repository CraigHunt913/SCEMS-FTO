// Field Training (portal) - verifier v5 (Phase 3b check 12, P3-O4, P3-O5,
// the supervisor 'Tap a name'):
//
//   U1  The printable trainee report's header "Skills signed" is counted from
//       the same rows its Skills matrix table shows (this trainee's rows on
//       05 SKILLS PROGRESS: signed off / all), in every phase. It came from
//       clearanceAssessmentV1_, which counts nothing before Phase 4 or for a
//       closed trainee, so it read 0 / 0 above a table with signed skills.
//   U2  When Drive cannot confirm that the TRACKER itself is not in the trash,
//       the report says so under the neutral "Note:", in the desk's words
//       (it said nothing; P7b did this for another book only).
//   U3  The Division tab bar and the Back button: the page's styles give the
//       tabs a 44 px target on a phone or tablet and Back a 44 px minimum
//       whatever font loads (the geometry is measured by staging/walkthrough.js
//       on desktop, iPad and iPhone 13; this only pins the rules).
//   U4  No screen promises an action its role cannot take: the supervisor's
//       shift strip said "Tap a name for the next move", and nothing on it
//       opens (rule R3). Every role's home screen is checked: a sentence that
//       says tap / click / pick ... a name must sit beside something that
//       opens; the Division's "Pick a name" is not said over an empty list; a
//       read-only portal does not offer to clear a form or settle a pair.
//
// Each check runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs
// (a child process per build). Synthetic staging people only.
//
//   node test/portal-v5-report-screens.test.js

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
const CSS = PAGE.slice(PAGE.indexOf('<style>'), PAGE.indexOf('</style>'));
const T0 = '2026-08-19T14:00:00Z';
const DIV = PR.identityByKey('division').email;
const OWNER = PR.OWNER;

function fresh(fixtures) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: T0, fixtures: fixtures || [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function col(sh, h) { return (sh.grid[3] || []).map(x => String(x == null ? '' : x).trim().toUpperCase()).indexOf(h); }
function unhtml(s) {
  return String(s).replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
function report(rt, name) {
  const r = rt.rpc(DIV, 'traineeReportHtmlV1', [name]);
  if (!r.ok) throw new Error('report refused: ' + r.error.message);
  return r.value;
}
/** The header cell and the table, read from one report. */
function counts(html) {
  const m = html.match(/<span class="k">Skills signed<\/span><span class="v">([\s\S]*?)<\/span><\/div>/);
  const head = m ? unhtml(m[1]) : null;
  const hm = head && head.match(/^(\d+) \/ (\d+)\b/);
  return {
    head: head,
    hSigned: hm ? Number(hm[1]) : null,
    hTotal: hm ? Number(hm[2]) : null,
    rows: (html.match(/<tr( class="signed")?><td class="skill">/g) || []).length,
    signed: (html.match(/<tr class="signed"><td class="skill">/g) || []).length
  };
}
function setPhase(rt, trainee, phase) {
  const sh = sheet(rt, '01 TRAINEE MASTER'), it = col(sh, 'TRAINEE'), ip = col(sh, 'CURRENT PHASE');
  sh.grid.forEach((r, i) => { if (i > 3 && r && String(r[it]).trim() === trainee) r[ip] = phase; });
}
function signRow(rt, trainee, skillId) {
  const sh = sheet(rt, '05 SKILLS PROGRESS'), it = col(sh, 'TRAINEE'), ik = col(sh, 'SKILL ID'), is = col(sh, 'SIGN-OFF');
  sh.grid.forEach((r, i) => { if (i > 3 && r && String(r[it]).trim() === trainee && String(r[ik]).trim() === skillId) r[is] = 'SIGNED OFF'; });
}

/* ================================================================== */
section('U1  The report header "Skills signed" counts the rows its own Skills matrix table shows, in every phase');
/* ================================================================== */
function headerMatchesTable(rt, name, label) {
  const c = counts(report(rt, name));
  if (c.rows) {
    ok(c.hSigned === c.signed && c.hTotal === c.rows,
       label + ': header ' + show(c.head) + ' = the table, ' + c.signed + ' signed of ' + c.rows + ' rows');
  } else {
    ok(c.head !== null && !/\d+ \/ \d+/.test(c.head) && /none/i.test(c.head),
       label + ': no rows on the matrix and no table: the header says so (' + show(c.head) + '), not a count');
  }
  return c;
}
{
  const rt = fresh();
  const list = rt.editorRun(OWNER, 'traineesV1_', []).result;
  ok(list.length >= 5, 'the staging master has its trainees (' + list.length + ')');
  list.forEach(function (t) {
    headerMatchesTable(rt, t.name, t.name + ' (' + (t.phase || 'no phase') + (t.closed ? ', closed' : '') + ')');
  });
}
{
  // Phase 1: the same trainee, moved back to Phase 1. Phase 2 as seeded.
  const rt = fresh();
  setPhase(rt, 'Jamie Rivers', 'Phase 1');
  const c = headerMatchesTable(rt, 'Jamie Rivers', 'Phase 1 (synthetic trainee moved to Phase 1)');
  ok(c.signed >= 1 && c.hSigned === c.signed, 'Phase 1: a signed skill in the table is counted in the header (' + show(c.head) + ')');
}
{
  const rt = fresh();
  const c0 = counts(report(rt, 'Jamie Rivers'));
  signRow(rt, 'Jamie Rivers', 'SK-2');
  const c = headerMatchesTable(rt, 'Jamie Rivers', 'Phase 2, one more skill signed off');
  ok(c.signed === c0.signed + 1 && c.hSigned === c.signed, 'Phase 2: the header moves with the table (' + show(c0.head) + ' -> ' + show(c.head) + ')');
}
{
  // Phase 4: unchanged (it was right before), the percentage included.
  const rt = fresh();
  const c = headerMatchesTable(rt, 'Theo Marsh', 'Phase 4');
  ok(/\(\d+%\)/.test(c.head || ''), 'Phase 4: the percentage is still shown (' + show(c.head) + ')');
}
{
  // A closed trainee whose rows are still on the matrix: the header is the table.
  const rt = fresh();
  const sh = sheet(rt, '05 SKILLS PROGRESS');
  const src = sh.grid.find((r, i) => i > 3 && r && String(r[col(sh, 'TRAINEE')]).trim() === 'Theo Marsh');
  const row = src.slice(); row[col(sh, 'TRAINEE')] = 'Rosa Quill'; row[col(sh, 'SIGN-OFF')] = 'SIGNED OFF';
  sh.grid.push(row);
  headerMatchesTable(rt, 'Rosa Quill', 'closed trainee with a signed row on the matrix');
}

/* ================================================================== */
section('U2  Drive cannot confirm the tracker is out of the trash: the report says so under "Note:", as the desk does');
/* ================================================================== */
function noteLines(html) { return (html.match(/<b>Note:<\/b>[\s\S]*?<\/p>/g) || []).map(s => unhtml(s.replace(/<b>Note:<\/b>/, ''))); }
function leftOutLines(html) { return (html.match(/<b>Not in this report:<\/b>[\s\S]*?<\/p>/g) || []).map(unhtml); }
{
  const rt = fresh();
  rt.setBookState('unconfirmed');
  const desk = (rt.rpc(DIV, 'refreshV1', []).value.data.warnings || []).filter(w => /could not confirm the tracker/i.test(w));
  ok(desk.length === 1, 'the desk carries the caution (' + desk.length + ')');
  const html = report(rt, 'Jamie Rivers');
  const notes = noteLines(html);
  ok(notes.length === 1 && notes[0] === unhtml(desk[0]),
     'the report carries the same caution under "Note:" (' + notes.length + ' note line(s))');
  ok(leftOutLines(html).length === 0, 'nothing under the red "Not in this report:" (the tracker opened and its rows are in the report)');
  ok(counts(html).rows > 0 && /Skills matrix/.test(html), 'the rest of the report is there');
  rt.setBookState('available');
  const html2 = report(rt, 'Jamie Rivers');
  ok(noteLines(html2).length === 0 && !/could not confirm/i.test(html2), 'available: no Note line');
}
{
  // The tracker AND another book unconfirmed: both notes, the tracker's first.
  const rt = fresh(['other-book']);
  rt.setBookState('unconfirmed');
  rt.setOtherBookState('unconfirmed');
  const notes = noteLines(report(rt, 'Jamie Rivers'));
  ok(notes.length === 2 && /could not confirm the tracker/i.test(notes[0]) && /other spreadsheet/i.test(notes[1]),
     'the tracker and another book unconfirmed: two Note lines, the tracker\'s first (' + notes.length + ')');
  rt.setBookState('available');
  const notes2 = noteLines(report(rt, 'Jamie Rivers'));
  ok(notes2.length === 1 && /other spreadsheet/i.test(notes2[0]), 'only the other book unconfirmed: its Note line alone, as P7b');
}

/* ================================================================== */
section('U3  The tab bar and Back: 44 px targets in the page\'s styles (geometry in staging/walkthrough.js)');
/* ================================================================== */
/** The style rules for one selector, each with the @media condition it sits
 *  in ('' at the top level). */
function rulesFor(cssIn, selector) {
  const css = cssIn.replace(/^<style>/, '').replace(/\/\*[\s\S]*?\*\//g, ' ');
  const out = [];
  const at = [];             // [{ cond, end }] the @-blocks we are inside
  let i = 0;
  while (i < css.length) {
    while (i < css.length && /[\s}]/.test(css[i])) i++;
    while (at.length && i > at[at.length - 1].end) at.pop();
    if (i >= css.length) break;
    if (css[i] === '@') {
      const open = css.indexOf('{', i), semi = css.indexOf(';', i);
      if (semi >= 0 && (open < 0 || semi < open)) { i = semi + 1; continue; }
      let depth = 1, j = open + 1;
      while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
      at.push({ cond: css.slice(i, open).trim(), end: j - 1 });
      i = open + 1;
      continue;
    }
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const close = css.indexOf('}', open);
    const sel = css.slice(i, open).trim();
    if (sel.split(',').map(s => s.trim()).indexOf(selector) >= 0) {
      out.push({ cond: at.length ? at[at.length - 1].cond : '', body: css.slice(open + 1, close) });
    }
    i = close + 1;
  }
  return out;
}
{
  const back = rulesFor(CSS, '.back');
  ok(back.some(r => !r.cond && /min-height\s*:\s*44px/.test(r.body)), '.back has min-height 44px on every screen size, whatever font loads');
  // The tabs: a 44 px minimum inside a media query for a phone or a tablet.
  const tabs = rulesFor(CSS, '.tabs button');
  const tall = tabs.filter(r => /min-height\s*:\s*44px/.test(r.body));
  ok(tall.length && tall.every(r => /max-width\s*:\s*\d+px/.test(r.cond) || /pointer\s*:\s*coarse/.test(r.cond)) &&
     tall.some(r => /max-width\s*:\s*(10[0-9][0-9]|9\d\d|8[1-9]\d)px/.test(r.cond)),
     '.tabs button has min-height 44px on a phone and a tablet (iPad 810 px wide), not at desktop width (' + show(tall.map(r => r.cond)) + ')');
  const base = tabs.filter(r => !r.cond);
  ok(base.length === 1 && !/min-height|height\s*:/.test(base[0].body),
     'the desktop .tabs button rule is the one it was (no height of its own)');
}

/* ================================================================== */
section('U4  No screen promises an action its role cannot take');
/* ================================================================== */
function mk(id) { return { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }; }
function pageAs(rt, email, tweak) {
  const nodes = {}, alerts = [], calls = [], view = mk('view');
  let viewHtml = '';
  Object.defineProperty(view, 'innerHTML', { get() { return viewHtml; }, set(h) { viewHtml = String(h); } });
  nodes.view = view;
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)) };
  const win = { scrollTo() {}, open() { return null; } };
  function chain() {
    return new Proxy({}, { get(_, prop) {
      if (/^with/.test(String(prop))) return () => chain();
      return function () { calls.push({ fn: String(prop), args: [].slice.call(arguments) }); };
    } });
  }
  const google = { script: { get run() { return chain(); } } };
  const r = rt.rpc(email, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  if (tweak) tweak(bootObj);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  return { api, html: () => viewHtml, alerts, calls };
}
/** Sentences on the screen that promise opening something by its name. */
const PROMISE = /\b(tap|click|press|pick|choose|select)\b[^.<]*\b(name|record|trainee|tile|card)s?\b/i;
function promises(html) {
  return html.replace(/<[^>]+>/g, '\n').split(/\n|(?<=[.!?])\s+/).map(unhtml).filter(s => PROMISE.test(s));
}
/** Something on the screen that opens a person: a button or element with an
 *  onclick that opens one, or a picker with somebody in it. */
function opener(html) {
  const clicks = (html.match(/onclick="(openTrainee|openRecord|openPerson|openArchived|pickPerson)\(/g) || []).length;
  const pickers = (html.match(/<select class="pick"[^>]*>([\s\S]*?)<\/select>/g) || [])
    .filter(s => (s.match(/<option /g) || []).length > 1).length;
  return clicks + pickers;
}
{
  const rt = fresh();
  const p = pageAs(rt, PR.identityByKey('supervisor').email);
  const h = p.html();
  ok(/My shift/.test(unhtml(h)) && /Jamie Rivers/.test(h), 'the supervisor\'s shift strip is painted with a trainee on it');
  ok(!/onclick=/.test(h.slice(h.indexOf('class="strip"'))), 'nothing on the strip or the cards opens (rule R3: supervisors open no records)');
  ok(!/\btap a name\b/i.test(unhtml(h)), 'the supervisor screen does not say "Tap a name"');
  ok(promises(h).length === 0, 'the supervisor screen promises no tap / pick of a name (' + show(promises(h)) + ')');
}
['trainee', 'fto', 'division', 'supervisor', 'medical', 'fto2', 'supervisorb'].forEach(function (who) {
  const rt = fresh();
  const p = pageAs(rt, PR.identityByKey(who).email);
  const tabs = who === 'division' ? ['waiting', 'moves', 'people', 'inbox', 'menu'] : [''];
  tabs.forEach(function (tab) {
    if (tab) p.api.run('S.divTab=' + JSON.stringify(tab) + ';render()');
    const h = p.html(), said = promises(h);
    ok(!said.length || opener(h) > 0,
       who + (tab ? ' / ' + tab : '') + ': ' + (said.length ? 'its promise sits beside something that opens (' + show(said[0]).slice(0, 90) + ')' : 'no promise to open a name'));
  });
});
{
  // The Division's People tab with nobody in training: no "Pick a name" over an empty list.
  const rt = fresh();
  const p = pageAs(rt, DIV, b => { b.data.people = []; });
  p.api.run('S.divTab="people";render()');
  const h = p.html();
  ok(!/pick a name/i.test(unhtml(h)), 'Division / People, nobody in training: no "Pick a name" (' + show(unhtml(h).slice(0, 120)) + ')');
  ok(/nobody|no one/i.test(unhtml(h)), 'Division / People, nobody in training: it says nobody is (' + show(unhtml(h).slice(0, 120)) + ')');
}
{
  // A read-only portal: the inbox does not offer to clear, the Settle list does not offer to settle.
  const rt = fresh();
  const p = pageAs(rt, DIV, b => { b.mayWrite = false; });
  const inbox = p.api.run('paintDivInbox_({ inboxLoaded: true }, { waiting: 2, skillsWaiting: 1, list: [{ kind: "skills", trainee: "Jamie Rivers", when: "1 Aug" }, { trainee: "Alex Bramble", when: "2 Aug" }] }, "")');
  ok(!/clear from this desk/i.test(unhtml(inbox)) && /read only/i.test(unhtml(inbox)),
     'read only, Inbox: no offer to clear from this desk, and it says read only (' + show(unhtml(inbox).slice(0, 160)) + ')');
  const settle = p.api.run('housekeeping({ duplicateSubs: [{ trainee: "Jamie Rivers", source: "02 FTO SHIFT EVAL RAW", group: "1 Aug", dupKey: "k" }], duplicates: [] })');
  ok(!/say how it stands/i.test(unhtml(settle)) && /read only/i.test(unhtml(settle)),
     'read only, Settle: no offer to say how a pair stands, and it says read only (' + show(unhtml(settle).slice(0, 160)) + ')');
  const p2 = pageAs(rt, DIV, b => { b.mayWrite = true; });
  const inbox2 = p2.api.run('paintDivInbox_({ inboxLoaded: true }, { waiting: 1, list: [{ trainee: "Jamie Rivers", when: "1 Aug" }] }, "")');
  const settle2 = p2.api.run('housekeeping({ duplicateSubs: [{ trainee: "Jamie Rivers", source: "02 FTO SHIFT EVAL RAW", group: "1 Aug", dupKey: "k" }], duplicates: [] })');
  ok(/clear from this desk/i.test(unhtml(inbox2)) && /say how it stands/i.test(unhtml(settle2)),
     'a portal that writes: the Inbox and Settle still say what can be done');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
