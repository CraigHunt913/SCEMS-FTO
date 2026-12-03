// Field Training (portal) - verifier v5 (Phase 3b check 12, P3-O4, P3-O5,
// the supervisor 'Tap a name'):
//
//   U1  The printable trainee report's header "Skills signed" is counted from
//       the same rows its Skills matrix table shows (this trainee's rows on
//       05 SKILLS PROGRESS: signed off / all), in every phase. It came from
//       clearanceAssessmentV1_, which counts nothing before Phase 4 or for a
//       closed trainee, so it read 0 / 0 above a table with signed skills.
//       P11+ round 2: U1-a when 05 SKILLS PROGRESS, or its TRAINEE column,
//       cannot be read, the header says "Not read" and a "Not in this
//       report:" line says why - never "None on the matrix", which claims an
//       empty matrix it never read. U1-b a row whose READINESS or SIGN-OFF
//       reads signed off in another case or spacing ('Signed off', 'Signed
//       Off') is counted and marked as the table shows it; the release gate
//       keeps the tracker's exact reading.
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
//       P11+ round 2: U4-a the Inbox response screen, read only, offers no
//       clear and no Sync (Sync is on the Menu tab, not Home); U4-b the Moves
//       line, read only; U4-c the trainee's "Waiting on you", read only, says
//       an acknowledgement cannot be made here; U4-d the FTO's "File tonight"
//       card promises pre-filled forms only when form links are live.
//   PR4 At tablet and desktop width .app clips its overflow with overflow:clip
//       (overflow:hidden first, for a browser without clip): clipped the same,
//       but not a scroll container, so the sticky top bar (brand and mode)
//       sticks to the screen. With hidden alone the bar scrolled away on
//       tablet and desktop. staging/walkthrough.js measures it on every device.
//   PJ9 (joint review UI-PRE-1, acceptance check 1: no zeros for unreadable
//       data) 05 SKILLS PROGRESS, or its TRAINEE column, not read: the trainee
//       home says "Not read" for skills signed off, with the reason, not "0";
//       the Division's person sheet says "Not read" under "Skills on the
//       matrix", with the reason, not an empty list. Read: as before.
//   PJ10 (joint review UI-PRE-2) The printable report's skills table no
//       longer scrolls the page sideways on a phone (425 px in 390): on
//       screen its wrapper scrolls the table inside it (overflow-x:auto,
//       keyboard reachable); print styles are unchanged. staging/walkthrough.js
//       measures the report window on every device.
//   PJ2 (joint review UI-PR4-1, WCAG 2.2 SC 2.4.11) The sticky bar must not
//       cover the control keyboard focus scrolls to: html reserves the bar's
//       height plus a margin (scroll-padding-top) on a phone and from 700 px.
//       staging/walkthrough.js Tabs and Shift+Tabs the desk on every device.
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
section('U1-a  05 SKILLS PROGRESS or its TRAINEE column not read: "Not read", and a "Not in this report:" line');
/* ================================================================== */
function matrixLeftOut(html) { return leftOutLines(html).filter(w => /05 SKILLS PROGRESS/.test(w)); }
[['the tab renamed', rt => { sheet(rt, '05 SKILLS PROGRESS').name = '05 SKILLS PROGRESS (old)'; }, /could not be read/],
 ['the TRAINEE header renamed', rt => { const sh = sheet(rt, '05 SKILLS PROGRESS'); sh.grid[3][col(sh, 'TRAINEE')] = 'TRAINEE NAME'; }, /TRAINEE/]
].forEach(function ([label, breakIt, why]) {
  ['Jamie Rivers', 'Sam Ledger'].forEach(function (who) {
    const rt = fresh();
    breakIt(rt);
    const html = report(rt, who);
    const c = counts(html);
    const lines = matrixLeftOut(html);
    ok(c.head === 'Not read', 'U1-a ' + label + ', ' + who + ': the header says "Not read" (' + show(c.head) + ')');
    ok(lines.length === 1 && why.test(lines[0]), 'U1-a ' + label + ', ' + who + ': "Not in this report:" says why (' + show(lines).slice(0, 160) + ')');
    ok(!/None on the matrix/.test(html), 'U1-a ' + label + ', ' + who + ': never "None on the matrix"');
  });
});
{
  // Control: the tab read, and this trainee has no rows on it: that is said, with no "Not in this report" line.
  const rt = fresh();
  const html = report(rt, 'Sam Ledger');
  const c = counts(html);
  ok(c.head === 'None on the matrix' && matrixLeftOut(html).length === 0,
     'U1-a control, the matrix read, no rows for this trainee: "None on the matrix", nothing left out (' + show(c.head) + ')');
}

/* ================================================================== */
section('U1-b  READINESS or SIGN-OFF reads signed off in another case or spacing: counted and marked as the table shows it');
/* ================================================================== */
function setCell(rt, trainee, skillId, h, v) {
  const sh = sheet(rt, '05 SKILLS PROGRESS'), it = col(sh, 'TRAINEE'), ik = col(sh, 'SKILL ID'), ic = col(sh, h);
  sh.grid.forEach((r, i) => { if (i > 3 && r && String(r[it]).trim() === trainee && String(r[ik]).trim() === skillId) r[ic] = v; });
}
[['READINESS "Signed off"', 'READINESS', 'Signed off'], ['SIGN-OFF "Signed Off"', 'SIGN-OFF', 'Signed Off'],
 ['SIGN-OFF "signed' + ' ' + 'off" with a no-break space', 'SIGN-OFF', 'signed' + String.fromCharCode(0xA0) + 'off'],
 ['READINESS " SIGNED  OFF "', 'READINESS', ' SIGNED  OFF ']].forEach(function ([label, h, v]) {
  const rt = fresh();
  const c0 = counts(report(rt, 'Jamie Rivers'));
  setCell(rt, 'Jamie Rivers', 'SK-2', h, v);
  const c = headerMatchesTable(rt, 'Jamie Rivers', 'U1-b ' + label);
  ok(c.signed === c0.signed + 1 && c.hSigned === c0.hSigned + 1,
     'U1-b ' + label + ': counted in the header and marked in the table (' + show(c0.head) + ' -> ' + show(c.head) + ')');
});
{
  // Control: other words are not signed off.
  const rt = fresh();
  const c0 = counts(report(rt, 'Jamie Rivers'));
  setCell(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'Signed off pending review');
  const c = counts(report(rt, 'Jamie Rivers'));
  ok(c.signed === c0.signed && c.hSigned === c0.hSigned, 'U1-b control, READINESS "Signed off pending review": not counted (' + show(c.head) + ')');
}
{
  // The release gate keeps the tracker's exact reading (SIGNED OFF): a row
  // that reads 'Signed off' is counted on the report, but is not enough to
  // clear the trainee for the truck. Priya Okafor (Phase 4, one skill,
  // release-ready as seeded).
  const rt = fresh();
  const ready0 = rt.rpc(DIV, 'refreshV1', []).value.data.releaseReady.some(x => x.name === 'Priya Okafor');
  const sh = sheet(rt, '05 SKILLS PROGRESS'), it = col(sh, 'TRAINEE'), ir = col(sh, 'READINESS'), is = col(sh, 'SIGN-OFF');
  sh.grid.forEach((r, i) => { if (i > 3 && r && String(r[it]).trim() === 'Priya Okafor') { r[ir] = 'Signed off'; r[is] = ''; } });
  const c = counts(report(rt, 'Priya Okafor'));
  const ready1 = rt.rpc(DIV, 'refreshV1', []).value.data.releaseReady.some(x => x.name === 'Priya Okafor');
  ok(ready0 && c.hSigned === c.hTotal && c.hTotal >= 1 && !ready1,
     'U1-b the release gate is unchanged: "Signed off" is counted on the report (' + show(c.head) + ') but does not clear for the truck (release-ready ' +
     ready0 + ' -> ' + ready1 + ')');
  const snap = JSON.stringify(book(rt).sheets.filter(x => x.name !== 'PORTAL AUDIT').map(x => [x.name, x.grid]));
  const rel = rt.rpc(DIV, 'releaseTraineeV1', ['Priya Okafor', 'Synthetic probe: program requirements reviewed with the officer.', 'ACTIVE']);
  ok(!rel.ok && /reads "Signed off", not SIGNED OFF as the tracker writes it/.test(rel.error.message) &&
     JSON.stringify(book(rt).sheets.filter(x => x.name !== 'PORTAL AUDIT').map(x => [x.name, x.grid])) === snap,
     'U1-b release refused, the gap says the cell is not SIGNED OFF as the tracker writes it, nothing written (' +
     show(rel.ok ? 'RELEASED' : rel.error.message).slice(0, 140) + ')');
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
{
  // U3-a (P11+ round 2): the report's only control, Print / Save as PDF, is a
  // 44 px target whatever font loads (it measured 36.5 px on iPad and iPhone 13).
  const html = report(fresh(), 'Jamie Rivers');
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  const btn = rulesFor(css, '.noprint button');
  ok(btn.some(r => !r.cond && /min-height\s*:\s*44px/.test(r.body)),
     'U3-a the report\'s .noprint button has min-height 44px (' + show(btn.map(r => r.body)).slice(0, 160) + ')');
  ok(/<div class="noprint"><button type="button" onclick="window.print\(\)">Print \/ Save as PDF<\/button>/.test(html),
     'U3-a the button is the report\'s Print / Save as PDF control');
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

/* ================================================================== */
section('U4-a..d  (P11+ round 2) read-only and form-link wording on the screens a list opens');
/* ================================================================== */
const RO_CLEAR = /clear it here|clear from the desk|you can still clear|sync matrix/i;
{
  // U4-a: the Inbox response screen, read only: no offer to clear, no Sync;
  // readOnlyWhy_('clear it from this desk'); the tracker route stays.
  const rt = fresh();
  const p = pageAs(rt, DIV, b => { b.mayWrite = false; });
  const why = p.api.run('readOnlyWhy_("clear it from this desk")');
  [['matched in the evidence log', { inLog: true }], ['same day has evidence', { dayHint: true }], ['waiting on ingest', {}]].forEach(function ([label, f]) {
    const form = Object.assign({ kind: 'skills', trainee: 'Jamie Rivers', when: '1 Aug', tab: 'Form Responses 1', row: 2, fields: [], note: 'Synthetic.' }, f);
    p.api.run('S.ctx=' + JSON.stringify({ formMeta: { trainee: 'Jamie Rivers' }, form: form }) + ';paintFormWait()');
    const t = unhtml(p.html());
    ok(!RO_CLEAR.test(t) && t.indexOf(why) >= 0 && !/fw-go|clearFormWait/.test(p.html()),
       'U4-a read only, Inbox response (' + label + '): no clear or Sync offered, "' + why.slice(0, 40) + '..." shown (' + show(t.slice(0, 200)) + ')');
    if (!f.inLog && !f.dayHint) ok(/catchUpUnprocessed/.test(t), 'U4-a read only, waiting on ingest: the tracker route (catchUpUnprocessed) is still named');
  });
  const w = pageAs(rt, DIV, b => { b.mayWrite = true; });
  w.api.run('S.ctx=' + JSON.stringify({ formMeta: { trainee: 'Jamie Rivers' }, form: { trainee: 'Jamie Rivers', tab: 'Form Responses 1', row: 2, fields: [], dayHint: true } }) + ';paintFormWait()');
  const tw = unhtml(w.html());
  ok(/Clear from the desk/.test(tw) && /Sync matrix from evidence on the Menu tab/.test(tw) && !/on Home/.test(tw) && /clearFormWait/.test(w.html()),
     'U4-a a portal that writes: clear offered, and Sync is named on the Menu tab, not Home (' + show(tw.slice(0, 200)) + ')');
}
{
  // U4-b: the Moves tab line, read only.
  const rt = fresh();
  const p = pageAs(rt, DIV, b => { b.mayWrite = false; });
  p.api.run('S.divTab="moves";render()');
  const t = unhtml(p.html());
  ok(/Next moves/.test(t) && !/assign an FTO, fix the record, or hold it/.test(t) && /Read only/.test(t),
     'U4-b read only, Moves: no "assign an FTO, fix the record, or hold it", it says read only (' + show(t.slice(t.indexOf('Next moves'), t.indexOf('Next moves') + 180)) + ')');
  const w = pageAs(rt, DIV, b => { b.mayWrite = true; });
  w.api.run('S.divTab="moves";render()');
  ok(/Open each one — assign an FTO, fix the record, or hold it with your words\./.test(unhtml(w.html())), 'U4-b a portal that writes: the Moves line is as it was');
}
{
  // U4-c: the trainee home's "Waiting on you", read only: each acknowledgement says it cannot be done here.
  const rt = fresh();
  const TR = PR.identityByKey('trainee').email;
  const p = pageAs(rt, TR, b => { b.mayWrite = false; });
  const h = p.html();
  const why = p.api.run('readOnlyWhy_("acknowledge it here")');
  const moves = (h.match(/<div class="move[^"]*">[\s\S]*?<\/div><\/div>(?:<button[^>]*>[^<]*<\/button>)?<\/div>/g) || []);
  const acks = moves.filter(m => /Acknowledge coaching from/.test(m));
  ok(acks.length >= 1 && acks.every(m => unhtml(m).indexOf(why) >= 0) && !/Got it/.test(h),
     'U4-c read only, trainee home: ' + acks.length + ' acknowledgement(s) waiting, each says "' + why.slice(0, 40) + '...", no "Got it" (' +
     show(unhtml(acks[0] || '').slice(0, 160)) + ')');
  const others = moves.filter(m => !/Acknowledge coaching from/.test(m));
  ok(others.every(m => unhtml(m).indexOf(why) < 0), 'U4-c read only: other moves carry no acknowledgement line');
  const w = pageAs(rt, TR, b => { b.mayWrite = true; });
  ok(/Got it/.test(w.html()) && unhtml(w.html()).indexOf('acknowledge it here') < 0, 'U4-c a portal that writes: "Got it" offered, no read-only line');
}
{
  // U4-d: the FTO's "File tonight" lead card says what it opens: the forms
  // pre-filled only when form links are live, otherwise their sheet.
  const FT = PR.identityByKey('fto').email;
  [['OFF', false], ['ON', true]].forEach(function ([links, live]) {
    const rt = fresh();
    rt.setScriptProperty('PORTAL_FORM_LINKS', links);
    rt.setClock('2026-09-30T14:00:00Z');
    const p = pageAs(rt, FT);
    const t = unhtml(p.html());
    const lead = t.slice(t.indexOf('File tonight'), t.indexOf('File tonight') + 160);
    ok(/File tonight/.test(t) && (live ? /Opens eval and skills with both names filled\./.test(lead) && !/Opens their sheet/.test(lead)
                                       : /Opens their sheet\./.test(lead) && !/both names filled/.test(lead)),
       'U4-d form links ' + links + ': the lead card says ' + (live ? '"Opens eval and skills with both names filled."' : '"Opens their sheet."') + ' (' + show(lead) + ')');
  });
}

/* ================================================================== */
section('PJ9  05 SKILLS PROGRESS not read: the trainee home and the person sheet say "Not read", with the reason');
/* ================================================================== */
/** The HTML of one h2 section of the page, up to the next h2. */
function part(html, title) {
  const at = html.search(new RegExp('<h2[^>]*>' + title));
  if (at < 0) return '';
  const next = html.indexOf('<h2', at + 3);
  return html.slice(at, next < 0 ? html.length : next);
}
function pageH(rt, email) {
  const nodes = {}, calls = [], view = mk('view');
  let viewHtml = '';
  Object.defineProperty(view, 'innerHTML', { get() { return viewHtml; }, set(h) { viewHtml = String(h); } });
  nodes.view = view;
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)) };
  function chain(st) {
    return new Proxy({}, { get(_, prop) {
      if (prop === 'withSuccessHandler') return f => chain(Object.assign({}, st, { ok: f }));
      if (prop === 'withFailureHandler') return f => chain(Object.assign({}, st, { fail: f }));
      if (/^with/.test(String(prop))) return () => chain(st);
      return function () { calls.push({ fn: String(prop), args: [].slice.call(arguments), ok: st.ok, fail: st.fail }); };
    } });
  }
  const google = { script: { get run() { return chain({}); } } };
  const r = rt.rpc(email, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, { scrollTo() {}, open() { return null; } }, () => {}, () => true, google);
  return { api, boot: bootObj, html: () => viewHtml, last: n => calls.filter(c => c.fn === n).pop() || null };
}
const TRAINEE = PR.identityByKey('trainee').email;
const spaced = h => unhtml(String(h).replace(/</g, ' <').replace(/>/g, '> '));
function personSheet(rt, who) {
  const p = pageH(rt, DIV);
  const i = (p.boot.data.people || []).findIndex(x => x.name === who);
  p.api.run('openPerson(' + i + ')');
  const call = p.last('personDetailV1');
  const r = rt.rpc(DIV, 'personDetailV1', call ? call.args : [who]);
  if (call && r.ok) call.ok(r.value);
  return { detail: r.ok ? r.value : null, html: p.html() };
}
[['the tab renamed', rt => { sheet(rt, '05 SKILLS PROGRESS').name = '05 SKILLS PROGRESS (old)'; }, /05 SKILLS PROGRESS could not be read/],
 ['the TRAINEE header renamed', rt => { const sh = sheet(rt, '05 SKILLS PROGRESS'); sh.grid[3][col(sh, 'TRAINEE')] = 'TRAINEE NAME'; },
  /05 SKILLS PROGRESS has no TRAINEE column/]
].forEach(function ([label, breakIt, why]) {
  const rt = fresh();
  breakIt(rt);
  const home = pageH(rt, TRAINEE), d = home.boot.data || {}, t = spaced(home.html());
  ok(why.test(String(d.skillsUnread || '')), 'PJ9 ' + label + ': the trainee home payload says why (' + show(String(d.skillsUnread || '').slice(0, 90)) + ')');
  ok(/Not read skills signed off/.test(t) && !/(^|\s)0 skills signed off/.test(t) && why.test(t),
     'PJ9 ' + label + ': the trainee home says "Not read" for skills signed off, with the reason, never 0 (' +
     show((t.match(/.{0,60}skills signed off.{0,40}/) || [''])[0]) + ')');
  const ps = personSheet(rt, 'Jamie Rivers'), pt = spaced(part(ps.html, 'Skills on the matrix') || '');
  ok(!!ps.detail && why.test(String(ps.detail.skillsUnread || '')), 'PJ9 ' + label + ': the person sheet\'s detail says why');
  ok(/^Skills on the matrix Not read/.test(pt) && why.test(pt),
     'PJ9 ' + label + ': the person sheet shows "Skills on the matrix", "Not read", with the reason, not an empty list (' + show(pt.slice(0, 120)) + ')');
});
{
  // Control: the matrix read. The home counts what it signed; the sheet lists the rows.
  const rt = fresh();
  const home = pageH(rt, TRAINEE), d = home.boot.data || {}, t = spaced(home.html());
  ok(d.skillsUnread === '' && new RegExp('(^|\\s)' + d.signed + ' skills signed off').test(t) && !/Not read/.test(t),
     'PJ9 control, read: no reason sent, and the home shows the count (' + d.signed + ')');
  const ps = personSheet(rt, 'Jamie Rivers'), pt = spaced(part(ps.html, 'Skills on the matrix') || '');
  ok(!!ps.detail && ps.detail.skillsUnread === '' && /^Skills on the matrix \d+/.test(pt) && !/Not read/.test(pt),
     'PJ9 control, read: the person sheet lists the skills (' + show(pt.slice(0, 60)) + ')');
}

/* ================================================================== */
section('PJ10  The report\'s skills table scrolls inside its own box on screen, not the page');
/* ================================================================== */
{
  const rt = fresh();
  const html = report(rt, 'Priya Okafor');
  const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
  // rulesFor reads rules, not declarations: the @page block (declarations only) is left out first.
  const wrap = rulesFor('<style>' + css.replace(/@page\s*\{[^}]*\}/g, ''), '.table-wrap');
  ok(wrap.some(r => /^@media\s+screen\b/.test(r.cond) && /overflow-x\s*:\s*auto/.test(r.body)),
     'PJ10 on screen, .table-wrap scrolls the table inside it (' + show(wrap.map(r => r.cond + ' {' + r.body + '}')) + ')');
  ok(!wrap.some(r => /overflow/.test(r.body) && !/^@media\s+screen\b/.test(r.cond)),
     'PJ10 and only on screen: no overflow rule for print or every medium');
  const box = (html.match(/<div class="table-wrap"[^>]*>/) || [''])[0];
  ok(/tabindex="0"/.test(box) && /role="region"/.test(box) && /aria-label="[^"]+"/.test(box),
     'PJ10 the scrolling box can be reached and scrolled from the keyboard, and is named (' + show(box) + ')');
  const print = (css.match(/@media print\{[\s\S]*?\n\}/) || [''])[0];
  ok(!/table/.test(print), 'PJ10 the print rules are as before (nothing about the table)');
}

/* ================================================================== */
section('PR4  .app clips without being a scroll container, so the top bar sticks (geometry in staging/walkthrough.js)');
/* ================================================================== */
{
  const app = rulesFor(CSS, '.app');
  const wide = app.filter(r => /min-width\s*:\s*700px/.test(r.cond));
  const decl = r => (r.body.match(/(?:^|[;\s{])overflow\s*:\s*[a-z-]+/g) || []).map(d => d.replace(/^.*:\s*/, ''));
  ok(wide.length === 1 && decl(wide[0]).slice(-1)[0] === 'clip',
     'PR4 the .app rule at 700 px and wider ends with overflow:clip (' + show(wide.map(decl)) + ')');
  ok(wide.length === 1 && JSON.stringify(decl(wide[0])) === JSON.stringify(['hidden', 'clip']),
     'PR4 with overflow:hidden before it, for a browser that has no clip (it looks the same there)');
  ok(app.filter(r => r !== wide[0]).every(r => decl(r).length === 0), 'PR4 no other .app rule sets overflow');
  const bar = rulesFor(CSS, '.bar');
  ok(bar.some(r => !r.cond && /position\s*:\s*sticky/.test(r.body) && /top\s*:\s*0/.test(r.body)),
     'PR4 the top bar is position:sticky at top 0, as before');
}
{
  // PJ2: the bar measures 92 px on a phone and 83 px from 700 px wide (staging/walkthrough.js, Chromium).
  const html = rulesFor(CSS, 'html');
  const pad = rs => rs.map(r => (r.body.match(/scroll-padding-top\s*:\s*(\d+)px/) || [])[1]).filter(Boolean).map(Number);
  const phone = pad(html.filter(r => !r.cond)), wide = pad(html.filter(r => /min-width\s*:\s*700px/.test(r.cond)));
  ok(phone.length === 1 && phone[0] >= 92 + 8,
     'PJ2 html reserves the phone bar (92 px) plus a margin when focus scrolls a control into view (' + show(phone) + ')');
  ok(wide.length === 1 && wide[0] >= 83 + 8,
     'PJ2 and from 700 px wide the bar there (83 px) plus a margin (' + show(wide) + ')');
}
{
  // PJ16: the bar wraps at 320 px (114 px in STAGING, 131 px in PRODUCTION), taller than those fixed values.
  // Each padding rule ends with var(--bar-pad, N px), N being its own fixed value, and the page sets
  // --bar-pad to the bar's measured height plus 12 px: on load, on resize, and when the mode chip is painted.
  const html = rulesFor(CSS, 'html').filter(r => /scroll-padding-top/.test(r.body));
  const decls = r => (r.body.match(/scroll-padding-top\s*:\s*[^;}]+/g) || []).map(d => d.replace(/^[^:]*:\s*/, '').trim());
  const follows = r => { const d = decls(r), fixed = (d[0] || '').match(/^(\d+)px$/), last = d[d.length - 1] || '';
                         return !!fixed && last === 'var(--bar-pad,' + fixed[1] + 'px)'; };
  ok(html.length === 2 && html.every(follows),
     'PJ16 each scroll padding rule ends with var(--bar-pad, its fixed value) (' + show(html.map(decls)) + ')');
  const rt = fresh();
  let barH = 114;
  const props = {}, listeners = {}, nodes = {};
  const doc = {
    getElementById: id => (nodes[id] = nodes[id] || mk(id)),
    querySelector: q => (q === '.bar' ? { getBoundingClientRect: () => ({ height: barH }) } : null),
    documentElement: { style: { setProperty: (k, v) => { props[k] = String(v); } } }
  };
  const win = { scrollTo() {}, open() { return null; }, addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); } };
  const chain = () => new Proxy({}, { get(_, prop) { return /^with/.test(String(prop)) ? () => chain() : function () {}; } });
  const google = { script: { get run() { return chain(); } } };
  const r = rt.rpc(DIV, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const api = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };')(
    doc, win, () => {}, () => true, google);
  ok(props['--bar-pad'] === '126px', 'PJ16 on load, a 114 px bar: --bar-pad is 126px (' + show(props['--bar-pad']) + ')');
  barH = 130.4;
  (listeners.resize || []).forEach(f => f());
  ok((listeners.resize || []).length >= 1 && props['--bar-pad'] === '143px',
     'PJ16 on resize, the bar now 130.4 px: --bar-pad is 143px, whole pixels rounded up (' + show(props['--bar-pad']) + ')');
  barH = 92;
  try { api.run('paintChrome_()'); } catch (e) { /* counted below */ }
  ok(props['--bar-pad'] === '104px', 'PJ16 when the chip is painted, a 92 px bar: --bar-pad is 104px (' + show(props['--bar-pad']) + ')');
}

/* ================================================================== */
section('PJ17  The Division Menu\'s unbroken runs may wrap, so 320 px does not scroll sideways (geometry in staging/walkthrough.js)');
/* ================================================================== */
{
  // Each run of text that has no break opportunity, and the tag it sits in: that tag must let it break.
  const runsIn = (h, token) => {
    const out = [];
    for (let i = h.indexOf(token); i >= 0; i = h.indexOf(token, i + 1)) {
      const open = h.lastIndexOf('<', i), tag = h.slice(open, h.indexOf('>', open) + 1);
      out.push(/overflow-wrap\s*:\s*anywhere|word-break\s*:\s*break-all/.test(tag) ? 'may wrap' : tag);
    }
    return out;
  };
  const rt = fresh();
  const URL_ = 'https://example.invalid/fieldtraining';
  for (const [label, url] of [['with a short address', URL_], ['with none yet', '']]) {
    const p = pageAs(rt, DIV, b => { b.portalUrl = url; if (b.data) b.data.portalUrl = url; });
    p.api.run('S.divTab="menu";render()');
    const h = p.html();
    const snippet = runsIn(h, 'setPortalShortAddress('), hub = runsIn(h, 'sites.google.com/view/scemsfieldtraininghub');
    ok(snippet.length === 1 && snippet[0] === 'may wrap',
       'PJ17 Menu ' + label + ': the setPortalShortAddress snippet may wrap (' + show(snippet) + ')');
    ok(url ? hub.length === 1 && hub[0] === 'may wrap' : hub.length === 0,
       'PJ17 Menu ' + label + ': the suggested Sites Hub address ' + (url ? 'may wrap' : 'is not shown') + ' (' + show(hub) + ')');
  }
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
