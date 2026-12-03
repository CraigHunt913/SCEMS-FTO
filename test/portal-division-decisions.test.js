// Field Training (portal) - PR3, Phase 3b check 7: "72-hour items appear in
// the deciders' queue views". The Training Division decides the Advancement
// review and NRT outcome items on 12 DECISION QUEUE, but its desk never
// showed an open 12 item; only the Medical Director's screen read the tab.
//
//   D1  The Division's count of open 12 items is the tracker's open-work total
//       for 12 (openWorkTotalsV20_1_, HOME H7's decision part), on the seed,
//       md-decisions, dual-keys and md-decisions + dual-keys: the tracker runs
//       in a child process (test/tracker-fakes.js + Code.gs) on the same grid,
//       and HOME's DUE list (collectActionItemsV19_) names the same items.
//   D2  Closed rows show nothing: DECISION filled (the tracker's own
//       'Closed : trainee released' included) or STATUS CLOSED in any case.
//       Everything the tracker still counts open is counted: a typed STATUS
//       CANCELLED with DECISION blank (the tracker counts and mails it), a
//       STATUS BREACHED, and a row whose TRAINEE cell holds only spaces
//       (counted, said, not listed by name).
//   D3  Each item: trainee, item, raised, due (72 hours), status and its
//       deadline - due (inside the window), overdue (past the due time today)
//       or breached (due before today: the tracker's daily check mails it as a
//       missed window). HOME's DUE list reads BREACHED for both of the last two.
//   D4  The evaluation that raised it: the Medical Director's evidence for the
//       Medical Director's items (the same function), and the NRT evaluation for an NRT outcome.
//   D5  The Training Decision Record link, as on the Medical Director's
//       screen (prefilled TRAINEE; FILED BY is not guessed) for the Division's
//       own items; none for an item routed to the Medical Director.
//   D6  The page: a "Decisions due" section on the Decide tab, painted with
//       the Medical Director's card (one renderer), items waiting on the
//       Medical Director labelled read only, the deadline words, the link or
//       why there is none, an unreadable tab said, nothing when nothing is open.
//   D7  Rule K1 on a decision card (joint review PR3-K1-NRT-EVIDENCE): a name
//       on two active 01 TRAINEE MASTER rows. The card builder both lists use
//       sets the caution and the ambiguous flag, so the Division's NRT card is
//       cautioned like the Medical Director's; the evaluation joined by that
//       name keeps its label, and its Strength / Improve (and a Decision
//       Record's Rationale) are withheld, since they may be the other
//       enrolment's.
//   D8  The Decide tab's headline and badge when no sign-off waits (joint
//       review UI-PR3-1): 12 DECISION QUEUE unreadable -> "Not known", with
//       the reason, never "Nothing waiting"; an open row naming no trainee ->
//       not "Nothing waiting", and the badge counts it as the section does;
//       "Nothing waiting" only when nothing is open, or only items waiting on
//       the Medical Director.
//   D9  The Division's home load stays sheet-only (joint review UI-PR3-2):
//       with form links live and the Decision Record's link not cached,
//       refreshV1 and doGet open no FormApp (a recording FormApp counts every
//       call; it does not throw) and write no script property; the card offers
//       to fetch the link (decisionRecordLinkV1, the Division's own items only),
//       and the page shows it once fetched. A cached link is used as before.
//       A failed lookup never caches {trainee:null, filedBy:null}.
//   D10 "Breached" only when column E holds a real Date (joint review
//       PR3-BREACHED-NONDATE-DUE): with E blank or text the due time is
//       estimated (raised + 72 h), past it the item is "overdue", the card
//       says column E holds no date the portal can read, so the due time is
//       estimated (joint review PJ15: not that the row has no due date), and
//       it never says the tracker's daily check reports it (that check reads
//       E only).
//   D11 More than 25 open items (joint review UI-PR3-3): the server sends the
//       Division's and the Medical Director's totals over every open item,
//       and the breakdown line and the Decide badge use them, not the 25
//       listed.
//
// Each check runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs
// (a child process per build). Synthetic staging people only.
//
//   node test/portal-division-decisions.test.js

process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

/* ---------------- child: the tracker on one 12 DECISION QUEUE grid ---------------- */
if (process.argv.includes('--tracker')) {
  const revive = (k, v) => (v && typeof v === 'object' && typeof v.d === 'string' && Object.keys(v).length === 1 ? new Date(v.d) : v);
  const input = JSON.parse(fs.readFileSync(0, 'utf8'), revive);
  // The tracker reads the clock with new Date(): held at the portal's clock.
  const RealDate = Date, NOW = new RealDate(input.now).getTime();
  class HeldDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(NOW); }
    static now() { return NOW; }
  }
  global.Date = HeldDate;
  const F = require('./tracker-fakes.js');
  F.install();
  eval(F.code());
  F.reset();
  F.S.SHEETS[TAB.QUEUE] = new F.FakeSheet(TAB.QUEUE, input.grid.map(r => (r || []).map(v => (v instanceof RealDate ? new HeldDate(v.getTime()) : v))));
  const totals = openWorkTotalsV20_1_();
  const home = collectActionItemsV19_().filter(i => i.action === 'File on the Decision Record form')
    .map(i => ({ who: i.who, detail: i.detail, sev: i.sev }));
  process.stdout.write(JSON.stringify({ open: totals.generalDecisionsOpen, home: home }));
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
// 14:00 in the script's zone on 2026-08-19: Theo Marsh's review (due 12:30 today) has just run out.
const T0 = '2026-08-19T18:00:00Z';
const DIV = PR.identityByKey('division').email;
const MED = PR.identityByKey('medical').email;
const QTAB = '12 DECISION QUEUE';

function fresh(fixtures, clock) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: clock || T0, fixtures: fixtures || [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function unhtml(s) {
  return String(s).replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&middot;/g, '\u00b7').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
function divData(rt) {
  const r = rt.rpc(DIV, 'refreshV1', []);
  if (!r.ok) throw new Error('refreshV1 refused: ' + r.error.message);
  return r.value.data;
}
function mdData(rt) {
  const r = rt.rpc(MED, 'refreshV1', []);
  if (!r.ok) throw new Error('refreshV1 refused: ' + r.error.message);
  return r.value.data;
}
/** The tracker's answer on this book's 12 DECISION QUEUE, at the portal's clock. */
function tracker(rt, now) {
  const enc = JSON.stringify({ now: now || T0, grid: sheet(rt, QTAB).grid }, function (k, v) {
    const raw = this[k]; return raw instanceof Date ? { d: raw.toISOString() } : v;
  });
  const child = spawnSync(process.execPath, [__filename, '--tracker'], { input: enc, encoding: 'utf8' });
  try { return JSON.parse(child.stdout); } catch (e) { return { open: null, home: [], error: String(child.stderr || child.stdout).slice(0, 300) }; }
}
const ny = (m, d, H, M) => new Date(Date.UTC(2026, m - 1, d, H + 4, M || 0));   // EDT
const listed = d => (Array.isArray(d.decisions) ? d.decisions : []);
const keyOf = x => x.trainee + ' | ' + x.item;
const find = (d, who, what) => listed(d).find(x => x.trainee === who && (!what || x.item.indexOf(what) === 0)) || null;

/* ================================================================== */
section('D1  The Division counts what the tracker counts open on 12 DECISION QUEUE');
/* ================================================================== */
[[[], 2], [['md-decisions'], 4], [['dual-keys'], 1], [['md-decisions', 'dual-keys'], 3]].forEach(function (c) {
  const rt = fresh(c[0]);
  const d = divData(rt), t = tracker(rt);
  const label = (c[0].join(' + ') || 'seed') + ': ';
  ok(t.open === c[1], label + 'the tracker\'s openWorkTotalsV20_1_ counts ' + c[1] + ' open (' + t.open + (t.error ? ', ' + t.error : '') + ')');
  ok(d.decisionsTotal === t.open, label + 'the Division payload counts the same (' + d.decisionsTotal + ')');
  ok(listed(d).length + (d.decisionsUnnamed || 0) === d.decisionsTotal && d.decisionsRead === true,
     label + 'every one of them is listed (' + listed(d).length + ' listed, ' + d.decisionsUnnamed + ' naming nobody)');
  const home = t.home.map(h => h.who + ' | ' + String(h.detail).split(',')[0]).sort();
  ok(JSON.stringify(listed(d).map(keyOf).sort()) === JSON.stringify(home),
     label + 'and they are the items HOME\'s DUE list names (' + show(home) + ')');
});

/* ================================================================== */
section('D2  Closed rows show nothing; whatever the tracker still counts open is counted');
/* ================================================================== */
{
  const rt = fresh(['md-decisions']);
  const g = sheet(rt, QTAB).grid;
  const due = a => new Date(a.getTime() + 3 * 86400000);
  const add = (raised, who, item, decision, by, status) => g.push([raised, who, item, 'Division Chief of Training', due(raised),
    decision, by, decision ? raised : '', status]);
  add(ny(8, 17, 9), 'Priya Okafor', 'NRT outcome : extend / reassign / release', 'Closed : trainee released', 'System', '');
  add(ny(8, 17, 10), 'Theo Marsh', 'NRT outcome : extend / reassign / release', '', '', 'closed');
  add(ny(8, 17, 11), 'Jamie Rivers', 'NRT outcome : extend / reassign / release', '', '', 'CANCELLED');
  add(ny(8, 15, 8), 'Alex Bramble', 'Advancement review', '', '', 'BREACHED');
  add(ny(8, 18, 12), '   ', 'NRT outcome : extend / reassign / release', '', '', 'OPEN');
  add(ny(8, 18, 13), '', 'NRT outcome : extend / reassign / release', '', '', '');
  const d = divData(rt), t = tracker(rt);
  ok(t.open === 7, 'the tracker counts 7 open: the 4 of md-decisions, CANCELLED, BREACHED and the spaces-only name (' + t.open + ')');
  ok(d.decisionsTotal === t.open, 'the Division counts the same (' + d.decisionsTotal + ')');
  ok(listed(d).length === 6 && d.decisionsUnnamed === 1, 'six listed by name and one counted as naming nobody (' +
     listed(d).length + ' / ' + d.decisionsUnnamed + ')');
  ok(!find(d, 'Priya Okafor'), 'a row the tracker closed when the trainee was released (DECISION filled) is not shown');
  ok(!find(d, 'Theo Marsh', 'NRT outcome'), 'STATUS "closed" in lower case is closed, as the tracker reads it');
  ok(!listed(d).some(x => /Aug 03 2026/.test(x.raised)), 'the md-decisions row with a DECISION and CLOSED is not shown');
  const can = find(d, 'Jamie Rivers', 'NRT outcome');
  ok(!!can && can.status === 'CANCELLED', 'a typed CANCELLED with DECISION blank is listed with its STATUS, because the tracker still counts it open (' +
     (can ? can.status : 'absent') + ')');
  const br = find(d, 'Alex Bramble', 'Advancement review');
  ok(!!br && br.deadline === 'breached', 'a STATUS BREACHED row is listed, breached (' + (br ? br.deadline : 'absent') + ')');
  ok(!listed(d).some(x => !String(x.trainee).trim()), 'no row naming nobody is listed by name');
}

/* ================================================================== */
section('D3  Each item: raised, due, status and its deadline (due / overdue / breached)');
/* ================================================================== */
{
  const rt = fresh(['md-decisions']);
  const d = divData(rt);
  const jamie = find(d, 'Jamie Rivers'), alex = find(d, 'Alex Bramble'), theo = find(d, 'Theo Marsh'), sam = find(d, 'Sam Ledger');
  ok(!!(jamie && alex && theo && sam), 'the four open items are listed: ' + show(listed(d).map(keyOf)));
  ok(sam && sam.item === 'NRT outcome : extend / reassign / release' && sam.raised === 'Tue Aug 18 2026' &&
     sam.due === 'Fri Aug 21 2026' && sam.owner === 'Division Chief of Training' && sam.status === 'OPEN',
     'the NRT outcome: item, raised, due 72 hours on, owner and status (' + show(sam && [sam.item, sam.raised, sam.due, sam.owner, sam.status]) + ')');
  ok(jamie && jamie.deadline === 'breached' && jamie.overdue === true && jamie.due === 'Mon Aug 17 2026',
     'due on the 17th: breached (' + (jamie && jamie.deadline) + ')');
  ok(theo && theo.deadline === 'overdue' && theo.overdue === true && theo.status === 'AWAITING MEDICAL DIRECTOR',
     'due at 12:30 today, now 14:00: overdue (' + (theo && theo.deadline) + '), status AWAITING MEDICAL DIRECTOR');
  ok(alex && sam && alex.deadline === 'due' && sam.deadline === 'due' && (sam.hoursLeft === 42 || sam.hoursLeft === 43),   // 43 h, less the clock's own ticks
     'inside the window: due, with its hours left (' + (alex && alex.deadline) + ', ' + (sam && sam.deadline) + ', ' + (sam && sam.hoursLeft) + ' h)');
  ok(JSON.stringify(listed(d).map(x => x.trainee)) === JSON.stringify(['Jamie Rivers', 'Theo Marsh', 'Alex Bramble', 'Sam Ledger']),
     'oldest deadline first, as the Medical Director\'s list');
  // The tracker's two clocks: HOME's DUE list (BREACHED from the due time) and the daily check (due before today).
  [['2026-08-19T16:29:00Z', 'due'], [T0, 'overdue'], ['2026-08-20T04:30:00Z', 'breached']].forEach(function (c) {
    const r = fresh(['md-decisions'], c[0]);
    const dd = divData(r), t = tracker(r, c[0]);
    const th = find(dd, 'Theo Marsh');
    const homeTheo = t.home.find(h => h.who === 'Theo Marsh') || {};
    const midnight = new Date(c[0]); midnight.setHours(0, 0, 0, 0);
    const dailyBreach = ny(8, 19, 12, 30) < midnight;   // dailyChecks: due < today (midnight)
    ok(th && th.deadline === c[1] && (homeTheo.sev === 'BREACHED') === (c[1] !== 'due') && dailyBreach === (c[1] === 'breached'),
       c[0] + ': Theo Marsh ' + (th && th.deadline) + '; HOME ' + homeTheo.sev + '; the daily check counts it breached: ' + dailyBreach);
  });
  const none = fresh(['md-decisions']);
  sheet(none, QTAB).grid[7][0] = ''; sheet(none, QTAB).grid[7][4] = '';
  const nd = find(divData(none), 'Sam Ledger');
  ok(nd && nd.deadline === 'none' && nd.due === '', 'a row with no Raised and no Due: no deadline is made up (' + (nd && nd.deadline) + ')');
}

/* ================================================================== */
section('D4  The evaluation that raised it');
/* ================================================================== */
{
  const rt = fresh(['md-decisions']);
  const ev = sheet(rt, '02 FTO SHIFT EVAL RAW');
  const H = ev.grid[3].map(h => String(h).toUpperCase());
  const row = (at, nrt) => {
    const r = H.map(() => '');
    r[H.indexOf('TIMESTAMP')] = at; r[H.indexOf('SHIFT DATE')] = at; r[H.indexOf('FTO')] = 'Marcus Vane';
    r[H.indexOf('TRAINEE')] = 'Sam Ledger'; r[H.indexOf('NRT')] = nrt;
    r[H.indexOf('STRENGTH')] = 'Synthetic strength.'; r[H.indexOf('IMPROVE')] = 'Synthetic improve.';
    return r;
  };
  ev.grid.push(row(ny(8, 18, 8, 30), 'Yes'));     // the evaluation that raised it (raised 09:00)
  ev.grid.push(row(ny(8, 20, 9, 0), 'Yes'));      // two days later: not the one that raised it
  ev.grid.push(row(ny(8, 18, 7, 0), 'No'));       // NRT not ticked
  const d = divData(rt), m = mdData(rt);
  const sam = find(d, 'Sam Ledger');
  const e = (sam && sam.evidence) || [];
  ok(e.length === 1 && e[0].label === 'Shift evaluation by Marcus Vane' && e[0].when === 'Tue Aug 18 2026' &&
     /^NRT designation marked Yes\./.test(e[0].summary),
     'the NRT outcome names the evaluation that ticked NRT, at or before it was raised (' + show(e) + ')');
  const jamie = find(d, 'Jamie Rivers'), mdJamie = (m.decisions || []).find(x => x.trainee === 'Jamie Rivers');
  ok(!!jamie && !!mdJamie && JSON.stringify(jamie.evidence) === JSON.stringify(mdJamie.evidence) && jamie.evidence.length === 1,
     'an item routed to the Medical Director carries the evidence the Medical Director\'s own screen shows');
  ok(!(m.decisions || []).some(x => /NRT/.test(x.item)), 'the Medical Director\'s list is unchanged: no NRT outcome is routed to the Medical Director');
}

/* ================================================================== */
section('D5  The Training Decision Record link, as on the Medical Director\'s screen');
/* ================================================================== */
{
  const rt = fresh(['md-decisions']);
  let d = divData(rt);
  ok(listed(d).length === 4 && listed(d).every(x => x.decisionFormUrl === ''), 'form links OFF (staging): no link on any item');
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  rt.setScriptProperty('PORTAL_FORM_URL_DECISION_RECORD', 'https://docs.google.com/forms/d/e/DECISION/viewform');
  rt.setScriptProperty('PORTAL_FORM_FIELDS_DECISION_RECORD', JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null },
    filedBy: { id: 'entry.222', type: 'TEXT', choices: null } }));
  d = divData(rt);
  const sam = find(d, 'Sam Ledger');
  ok(sam && /^https:\/\/docs\.google\.com\/forms\/d\/e\/DECISION\/viewform\?usp=pp_url&entry\.111=Sam%20Ledger$/.test(sam.decisionFormUrl),
     'form links ON: the Division\'s own item opens the Decision Record with TRAINEE filled, FILED BY not guessed (' + (sam && sam.decisionFormUrl) + ')');
  ok(sam && sam.waitingOn === '', 'and it is the Division\'s to decide');
  const md = listed(d).filter(x => x.waitingOn === 'MEDICAL_DIRECTOR');
  ok(md.length === 3 && md.every(x => x.decisionFormUrl === ''),
     'the three items routed to the Medical Director are marked so and carry no link (' + show(md.map(x => x.trainee)) + ')');
  const m = mdData(rt);
  ok((m.decisions || []).length === 3 && m.decisions.every(x => /entry\.111=/.test(x.decisionFormUrl)),
     'on the Medical Director\'s own screen those three still carry the Medical Director\'s link');
  ok(JSON.stringify(md.map(keyOf).sort()) === JSON.stringify((m.decisions || []).map(keyOf).sort()),
     'the items the Division sees as waiting on the Medical Director are exactly the Medical Director\'s list');
}

/* ================================================================== */
section('D6  The page: "Decisions due" on the Division\'s Decide tab');
/* ================================================================== */
function mk(id) { return { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }; }
function pageAs(rt, email, tweak) {
  const nodes = {}, view = mk('view');
  let viewHtml = '';
  Object.defineProperty(view, 'innerHTML', { get() { return viewHtml; }, set(h) { viewHtml = String(h); } });
  nodes.view = view;
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)) };
  const win = { scrollTo() {}, open() { return null; } };
  function chain() {
    return new Proxy({}, { get(_, prop) {
      if (/^with/.test(String(prop))) return () => chain();
      return function () {};
    } });
  }
  const google = { script: { get run() { return chain(); } } };
  const r = rt.rpc(email, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  if (tweak) tweak(bootObj);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, win, () => {}, () => true, google);
  return { api, html: () => viewHtml, boot: bootObj };
}
/** The HTML of one h2 section of the page, up to the next h2. */
function part(html, title) {
  const at = html.search(new RegExp('<h2[^>]*>' + title));
  if (at < 0) return '';
  const next = html.indexOf('<h2', at + 3);
  return html.slice(at, next < 0 ? html.length : next);
}
function cardOf(sec, who, what) {
  const cards = sec.split('<div class="card"').slice(1);
  return cards.find(c => c.indexOf('>' + who + '<') >= 0 && (!what || c.indexOf(what) >= 0)) || '';
}
{
  const rt = fresh(['md-decisions']);
  const p = pageAs(rt, DIV);
  const h = p.html(), dd = part(h, 'Decisions due');
  ok(!!dd, 'the Decide tab has a "Decisions due" section');
  ok(/<h2>Decisions due<span class="n">4<\/span><\/h2>/.test(dd),
     'headed with the tracker\'s count, 4 (' + show(unhtml(dd).slice(0, 40)) + ')');
  ['Jamie Rivers', 'Alex Bramble', 'Theo Marsh', 'Sam Ledger'].forEach(function (who) {
    ok(!!cardOf(dd, who), who + ' has a card in it');
  });
  const sam = cardOf(dd, 'Sam Ledger'), jamie = cardOf(dd, 'Jamie Rivers'), theo = cardOf(dd, 'Theo Marsh'), alex = cardOf(dd, 'Alex Bramble');
  ok(/NRT outcome : extend \/ reassign \/ release/.test(sam) && /Raised Tue Aug 18 2026/.test(unhtml(sam)) &&
     /due Fri Aug 21 2026/.test(unhtml(sam)), 'the NRT card: item, raised and due');
  ok(/Due \u00b7 4[23] h left/.test(unhtml(sam)), 'its deadline: Due, with its hours left (' + show(unhtml(sam).slice(0, 60)) + ')');
  ok(/Overdue \u00b7 2 h past due/.test(unhtml(theo)) && /OVERDUE: the 72-hour window has passed/.test(unhtml(theo)),
     'Theo Marsh\'s: Overdue (' + show(unhtml(theo).slice(0, 70)) + ')');
  ok(/Breached \u00b7 \d+ h past due/.test(unhtml(jamie)) && /missed/i.test(unhtml(jamie)),
     'Jamie Rivers\'s: Breached, and why (' + show(unhtml(jamie).slice(0, 70)) + ')');
  [jamie, alex, theo].forEach(function (c, i) {
    ok(/Waiting on the Medical Director/.test(c) && /read only here/i.test(unhtml(c)) && !/<a /.test(c),
       ['Jamie', 'Alex', 'Theo'][i] + ': labelled waiting on the Medical Director, read only, no link');
  });
  ok(!/Waiting on the Medical Director/.test(sam), 'the Division\'s own item is not labelled as the Medical Director\'s');
  ok(/What raised it/.test(jamie) && /Shift evaluation by Dana Whitlock/.test(jamie) && /Clinical disagreement marked Yes/.test(jamie),
     'the evaluation that raised it is on the card');
  ok(!/<a /.test(sam) && /form links are switched off/i.test(unhtml(sam)) && !/ask the Training Division/i.test(unhtml(sam)),
     'form links OFF: no button, and plain words say why (not "ask the Training Division")');
  ok(!/Aug 03 2026/.test(dd), 'the closed item is not shown');
  ok(/1 for the Division/.test(unhtml(dd)) && /3 waiting on the Medical Director/.test(unhtml(dd)),
     'the section says how many are the Division\'s and how many wait on the Medical Director');
  const badge = (h.match(/onclick="setDivTab\(&quot;waiting&quot;\)">Decide(?:<span class="ct">(\d+)<\/span>)?/) || [])[1];
  const q = (p.boot.data.queue || []).length;
  ok(Number(badge || 0) === q + 1, 'the Decide tab counts the sign-offs and the Division\'s own decision (' + badge + ' = ' + q + ' + 1)');
  ok((PAGE.match(/What raised it/g) || []).length === 1, 'one card renderer on the page: the Medical Director\'s');

  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  rt.setScriptProperty('PORTAL_FORM_URL_DECISION_RECORD', 'https://docs.google.com/forms/d/e/DECISION/viewform');
  rt.setScriptProperty('PORTAL_FORM_FIELDS_DECISION_RECORD', JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null } }));
  const on = part(pageAs(rt, DIV).html(), 'Decisions due');
  const a = on.match(/<a class="btn"[^>]*>Record the decision<\/a>/g) || [];
  ok(a.length === 1 && a[0].indexOf('entry.111=Sam%20Ledger') >= 0 && /target="_blank"/.test(a[0]) && /rel="noopener"/.test(a[0]),
     'form links ON: one "Record the decision" button, Sam Ledger\'s, prefilled, in a new tab (' + a.length + ')');
}
{
  // The MD's own screen is painted by the same card: still "Record your decision".
  const rt = fresh(['md-decisions']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  rt.setScriptProperty('PORTAL_FORM_URL_DECISION_RECORD', 'https://docs.google.com/forms/d/e/DECISION/viewform');
  rt.setScriptProperty('PORTAL_FORM_FIELDS_DECISION_RECORD', JSON.stringify({ trainee: { id: 'entry.111', type: 'TEXT', choices: null } }));
  const h = pageAs(rt, MED).html();
  ok((h.match(/>Record your decision<\/a>/g) || []).length === 3 && !/Waiting on the Medical Director/.test(h) &&
     !/Record the decision/.test(h), 'the Medical Director\'s screen: the three "Record your decision" buttons, no "waiting on" label');
}
{
  const rt = fresh(['md-decisions']);
  const g = sheet(rt, QTAB).grid;
  g.push([ny(8, 18, 12), '   ', 'NRT outcome : extend / reassign / release', 'Division Chief of Training', ny(8, 21, 12), '', '', '', 'OPEN']);
  const dd = part(pageAs(rt, DIV).html(), 'Decisions due');
  ok(/Decisions due<span class="n">5<\/span>/.test(dd) && /1 open row on 12 DECISION QUEUE names no trainee/.test(unhtml(dd)),
     'a row naming nobody is counted and said (' + show(unhtml(dd).slice(0, 50)) + ')');
}
{
  const rt = fresh(['md-decisions']);
  sheet(rt, QTAB).name = '12 DECISION QUEUE (old)';
  const d = divData(rt);
  const h = pageAs(rt, DIV).html(), dd = part(h, 'Decisions due');
  ok(d.decisionsRead === false && (d.warnings || []).some(w => /12 DECISION QUEUE/.test(w)),
     'the tab cannot be read: the payload says so (' + show((d.warnings || []).filter(w => /DECISION QUEUE/.test(w))) + ')');
  ok(/not known whether a decision is due/i.test(unhtml(dd)) && !/Nothing due/.test(dd),
     'and the page says it is not known, never that nothing is due');
}
{
  const rt = fresh(['dual-keys']);
  sheet(rt, QTAB).grid.slice(4).forEach(r => { if (r && r[1]) r[8] = 'CLOSED'; });
  const d = divData(rt), h = pageAs(rt, DIV).html();
  ok(d.decisionsTotal === 0 && tracker(rt).open === 0 && !part(h, 'Decisions due'),
     'nothing open on 12: no section (the tracker counts 0 as well)');
}

/* ================================================================== */
section('D7  Rule K1: a name on two active master rows is cautioned on every decision card');
/* ================================================================== */
const K1_CAUTION_RE = /active enrolments on 01 TRAINEE MASTER share this name/;
function k1World(names) {
  const rt = fresh(['md-decisions']);
  const M = sheet(rt, '01 TRAINEE MASTER'), MH = M.grid[3].map(h => String(h).toUpperCase());
  names.forEach(function (n, i) {
    const src = M.grid.find((r, j) => j > 3 && r && r[MH.indexOf('TRAINEE')] === n);
    const twin = src.slice();
    twin[MH.indexOf('EMPLOYEE ID')] = 'STG-K1-' + (i + 1);
    twin[MH.indexOf('TRAINEE EMAIL')] = 'k1.twin.' + (i + 1) + '@' + PR.DOMAIN;
    twin[MH.indexOf('SET STATUS')] = 'Active';
    M.grid.push(twin);
  });
  // Sam Ledger's NRT evaluation, with marked text: it may be either enrolment's.
  const ev = sheet(rt, '02 FTO SHIFT EVAL RAW'), H = ev.grid[3].map(h => String(h).toUpperCase());
  const r = H.map(() => '');
  r[H.indexOf('TIMESTAMP')] = ny(8, 18, 8, 30); r[H.indexOf('SHIFT DATE')] = ny(8, 18, 8, 30);
  r[H.indexOf('FTO')] = 'Marcus Vane'; r[H.indexOf('TRAINEE')] = 'Sam Ledger'; r[H.indexOf('NRT')] = 'Yes';
  r[H.indexOf('STRENGTH')] = 'ZQK1STRX synthetic.'; r[H.indexOf('IMPROVE')] = 'ZQK1IMPX synthetic.';
  ev.grid.push(r);
  return rt;
}
const narrative = e => /Strength:|Improve:|Rationale:|ZQK1/.test(e.summary || '');
{
  const rt = k1World(['Sam Ledger']);
  const d = divData(rt);
  const sam = find(d, 'Sam Ledger');
  ok(!!sam && sam.ambiguous === true && K1_CAUTION_RE.test(sam.caution || ''),
     'the Division\'s NRT card for a name on two active rows carries the caution and the ambiguous flag (' +
     show(sam && { ambiguous: sam.ambiguous, caution: !!sam.caution }) + ')');
  const e = (sam && sam.evidence) || [];
  ok(e.length === 1 && e[0].label === 'Shift evaluation by Marcus Vane' && /^NRT designation marked Yes\./.test(e[0].summary) &&
     !narrative(e[0]) && /not shown/.test(e[0].summary),
     'its evaluation keeps the label; Strength and Improve are withheld, and it says so (' +
     show(e.map(x => ({ label: x.label, summary: String(x.summary).replace(/ZQK1\w+/g, '<marker>') }))) + ')');
  const jamie = find(d, 'Jamie Rivers');
  ok(!!jamie && jamie.ambiguous === false && jamie.caution === '' && (jamie.evidence || []).some(x => /Strength:/.test(x.summary)),
     'a name on one active row: no caution, and its evaluation text is shown as before');
  const h = pageAs(rt, DIV).html(), dd = part(h, 'Decisions due');
  const at = dd.indexOf('>Sam Ledger<');
  const before = at < 0 ? '' : dd.slice(0, at);
  const lastCard = before.lastIndexOf('<div class="card"'), lastCaution = before.lastIndexOf('data-k1="caution"');
  ok(at >= 0 && lastCaution >= 0 && lastCaution > before.lastIndexOf('<div class="card"', lastCard - 1) && lastCaution < lastCard,
     'the page paints the caution right above the Division\'s NRT card');
  ok(!/ZQK1/.test(h), 'nothing of the withheld evaluation text reaches the Division\'s page');
}
{
  // The Medical Director's list is built by the same card: an ambiguous clinical and advancement item.
  const rt = k1World(['Jamie Rivers', 'Theo Marsh']);
  const m = mdData(rt), d = divData(rt);
  const mj = (m.decisions || []).find(x => x.trainee === 'Jamie Rivers'), mt = (m.decisions || []).find(x => x.trainee === 'Theo Marsh');
  ok(!!mj && !!mt && mj.ambiguous === true && mt.ambiguous === true && K1_CAUTION_RE.test(mj.caution) && K1_CAUTION_RE.test(mt.caution),
     'the Medical Director\'s cards for those names carry the caution');
  ok(!!mj && (mj.evidence || []).length >= 1 && !(mj.evidence || []).some(narrative) &&
     /^Clinical disagreement marked Yes\./.test(mj.evidence[0].summary),
     'the clinical evaluation keeps its label; its text is withheld (' + show(mj && mj.evidence.map(x => x.label.replace(/ by .*/, ' by <fto>'))) + ')');
  const rec = mt ? (mt.evidence || []).find(x => /^Training Decision Record/.test(x.label)) : null;
  ok(!!rec && /^Decision: /.test(rec.summary) && !narrative(rec) && /not shown/.test(rec.summary),
     'the Decision Record keeps its decision; its Rationale is withheld');
  const dj = find(d, 'Jamie Rivers');
  ok(!!dj && !!mj && dj.caution === mj.caution && JSON.stringify(dj.evidence) === JSON.stringify(mj.evidence),
     'the Division\'s read-only copy of that item shows the same caution and evidence as the Medical Director\'s');
}

/* ================================================================== */
section('D8  The Decide tab\'s headline and badge when no sign-off is waiting');
/* ================================================================== */
const noSignoffs = b => { b.data.queue = []; b.data.queueCount = 0; };
const badgeOf = h => Number((h.match(/onclick="setDivTab\(&quot;waiting&quot;\)">Decide(?:<span class="ct">(\d+)<\/span>)?/) || [])[1] || 0);
const headOf = h => { const m = h.match(/<div class="tabs"[\s\S]*?<div class="pane">([\s\S]*?<\/div>)/); return m ? m[1] : ''; };
{
  // A: 12 DECISION QUEUE cannot be read.
  const rt = fresh(['md-decisions']);
  sheet(rt, QTAB).name = '12 DECISION QUEUE (old)';
  const h = pageAs(rt, DIV, noSignoffs).html(), head = unhtml(headOf(h));
  ok(/^Not known\b/.test(head) && !/Nothing waiting/.test(h) && /12 DECISION QUEUE is not in this spreadsheet/.test(head),
     'A: the tab cannot be read: the headline says "Not known", with the reason, never "Nothing waiting" (' + show(head.slice(0, 160)) + ')');
}
{
  // B: every named row closed; one open row whose TRAINEE is spaces (the tracker counts it).
  const rt = fresh(['md-decisions']);
  const g = sheet(rt, QTAB).grid;
  g.slice(4).forEach(r => { if (r && r[1]) r[8] = 'CLOSED'; });
  g.push([ny(8, 18, 12), '   ', 'NRT outcome : extend / reassign / release', 'Division Chief of Training', ny(8, 21, 12), '', '', '', 'OPEN']);
  const t = tracker(rt);
  const h = pageAs(rt, DIV, noSignoffs).html(), head = unhtml(headOf(h)), dd = part(h, 'Decisions due');
  ok(t.open === 1 && /Decisions due<span class="n">1<\/span>/.test(dd), 'B: the tracker and the section count the row naming nobody (' + t.open + ')');
  ok(!/Nothing waiting/.test(h) && /^No sign-off waiting/.test(head),
     'B: the headline is not "Nothing waiting" (' + show(head.slice(0, 80)) + ')');
  ok(badgeOf(h) === 1, 'B: the Decide badge counts it, as the section does (' + badgeOf(h) + ')');
  ok(/0 for the Division/.test(unhtml(dd)) && /1 naming no trainee/.test(unhtml(dd)),
     'B: the breakdown line adds up to the heading (' + show(unhtml(dd).slice(0, 200)) + ')');
}
{
  // C: nothing open at all. D: only items waiting on the Medical Director.
  const rt = fresh(['md-decisions']);
  sheet(rt, QTAB).grid.slice(4).forEach(r => { if (r && r[1]) r[8] = 'CLOSED'; });
  let h = pageAs(rt, DIV, noSignoffs).html();
  ok(/^Nothing waiting/.test(unhtml(headOf(h))) && badgeOf(h) === 0 && !part(h, 'Decisions due'),
     'C: nothing open: "Nothing waiting", no badge, no section');
  const rd = fresh(['md-decisions']);
  sheet(rd, QTAB).grid.slice(4).forEach(r => { if (r && r[1] === 'Sam Ledger') r[8] = 'CLOSED'; });
  h = pageAs(rd, DIV, noSignoffs).html();
  ok(/^Nothing waiting/.test(unhtml(headOf(h))) && badgeOf(h) === 0 && /Decisions due<span class="n">3<\/span>/.test(part(h, 'Decisions due')),
     'D: only items waiting on the Medical Director: nothing is the Division\'s, so "Nothing waiting" and no badge; the three are listed');
}

/* ================================================================== */
section('D9  The Division\'s home load opens no FormApp and writes no script property');
/* ================================================================== */
// A recording FormApp: every openById is counted. 'read' answers like a readable
// Decision Record (one TEXT item, Trainee); 'fail' cannot open it. '' leaves the
// emulator's own FormApp in place (the rest of this file).
const GE = require(path.join(ROOT, 'staging/core/gas-emulator.js'));
let FORM_MODE = '';
const FORM_CALLS = [];
const realCreateServices = GE.createServices;
GE.createServices = function (o) {
  const built = realCreateServices.apply(this, arguments);
  if (!FORM_MODE) return built;
  const label = (o && o.label) || '';
  const open = function (id) {
    FORM_CALLS.push({ exec: label, id: String(id) });
    if (FORM_MODE === 'fail') throw new Error('FormApp cannot open the form (test)');
    const item = { getTitle: () => 'Trainee', getType: () => 'TEXT', asTextItem: () => ({ createResponse: v => ({ v: v }) }) };
    return {
      getId: () => String(id), getTitle: () => 'Training decision record (test)',
      getPublishedUrl: () => 'https://docs.google.com/forms/d/e/TESTDR/viewform',
      getItems: () => [item],
      createResponse: () => ({ withItemResponse() { return this; },
        toPrefilledUrl: () => 'https://docs.google.com/forms/d/e/TESTDR/viewform?usp=pp_url&entry.777=SCEMSPREFILLPROBE' })
    };
  };
  built.services.FormApp = Object.assign({}, built.services.FormApp, { openById: open, openByUrl: open });
  return built;
};
const propsOf = rt => JSON.stringify(rt.state().scriptProperties);
function pageRec(rt, email) {
  const calls = [], nodes = {}, view = mk('view');
  let viewHtml = '', paints = 0, scrolls = 0;
  Object.defineProperty(view, 'innerHTML', { get() { return viewHtml; }, set(h) { paints++; viewHtml = String(h); } });
  nodes.view = view;
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)) };
  const win = { scrollTo() { scrolls++; }, open() { return null; } };
  function runner() {
    const st = { ok: function () {}, fail: function () {} };
    const p = new Proxy({}, { get(_, prop) {
      prop = String(prop);
      if (prop === 'withSuccessHandler') return f => { st.ok = f; return p; };
      if (prop === 'withFailureHandler') return f => { st.fail = f; return p; };
      if (/^with/.test(prop)) return () => p;
      return function () { calls.push({ fn: prop, args: [].slice.call(arguments), ok: st.ok, fail: st.fail }); };
    } });
    return p;
  }
  const google = { script: { get run() { return runner(); } } };
  const r = rt.rpc(email, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, win, () => {}, () => true, google);
  return { api, calls, html: () => viewHtml, last: n => calls.filter(c => c.fn === n).slice(-1)[0] || null,
           paints: () => paints, scrolls: () => scrolls };
}
// Joint review PJ19 / PJ21 / PJ22 / PJ24: the Decision Record link slots with a small element tree.
// Each [data-dlink] slot in the painted desk becomes a fake slot with its .dlink-body, its
// .dlink-status line, a [data-dlink-focus] target (present when the body's markup has one) and the
// button that was pressed (closest('[data-dlink]') is its slot). Focus, scroll and the viewport are
// recorded so the page's own code can be run against them.
function pageSlots(rt, email) {
  const calls = [], nodes = {}, view = mk('view');
  let viewHtml = '', paints = 0, scrolls = 0, active = null;
  const slots = [], bodyNode = { name: 'page body' };
  Object.defineProperty(view, 'innerHTML', { get() { return viewHtml; },
    set(h) { paints++; viewHtml = String(h); slots.forEach(s => { s.isConnected = false; }); slots.length = 0; } });
  nodes.view = view;
  function el(name, slot) { return { name: name, slot: slot, style: {}, focus(o) { active = this; this.focusOpts = o || null; } }; }
  function slotOf(trainee, bodyHtml, statusHtml) {
    const s = { trainee: trainee, top: 300, height: 160, isConnected: true };
    s.bodyEl = el('body', s); s.bodyEl.innerHTML = bodyHtml; s.bodyEl.offsetHeight = 140;
    s.status = el('status', s); s.status.innerHTML = statusHtml;
    s.target = el('target', s);
    s.btn = el('button', s); s.btn.closest = sel => (sel === '[data-dlink]' ? s : null);
    s.getAttribute = n => (n === 'data-dlink' ? trainee : null);
    s.querySelector = sel => sel === '.dlink-body' ? s.bodyEl : sel === '.dlink-status' ? s.status :
      sel === '[data-dlink-focus]' ? (/data-dlink-focus/.test(s.bodyEl.innerHTML) ? s.target : null) : null;
    s.contains = e => !!e && (e === s || e.slot === s);
    s.getBoundingClientRect = () => ({ top: s.top, bottom: s.top + s.height, left: 0, right: 320, height: s.height, width: 320 });
    return s;
  }
  // The slots of the desk as painted: data-dlink, the body's markup and the status line's.
  function mount() {
    slots.length = 0;
    const re = /<div class="dlink" data-dlink="([^"]*)"><div class="dlink-body"([^>]*)>([\s\S]*?)<\/div><div class="m dlink-status"[^>]*>([\s\S]*?)<\/div><\/div>/g;
    let m;
    while ((m = re.exec(viewHtml))) slots.push(slotOf(m[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&'), m[3], m[4]));
    return slots;
  }
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)),
                querySelectorAll: sel => (sel === '[data-dlink]' ? slots.filter(s => s.isConnected) : []),
                get activeElement() { return active || bodyNode; }, body: bodyNode, pressed: null };
  const win = { scrollTo() { scrolls++; }, open() { return null; }, innerHeight: 900 };
  function runner() {
    const st = { ok: function () {}, fail: function () {} };
    const p = new Proxy({}, { get(_, prop) {
      prop = String(prop);
      if (prop === 'withSuccessHandler') return f => { st.ok = f; return p; };
      if (prop === 'withFailureHandler') return f => { st.fail = f; return p; };
      if (/^with/.test(prop)) return () => p;
      return function () { calls.push({ fn: prop, args: [].slice.call(arguments), ok: st.ok, fail: st.fail }); };
    } });
    return p;
  }
  const google = { script: { get run() { return runner(); } } };
  const r = rt.rpc(email, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, win, () => {}, () => true, google);
  // Press a slot's button as its onclick does (the page passes the button: this).
  const press = s => { doc.pressed = s.btn; active = s.btn; api.run('getDecisionLink_(' + JSON.stringify(s.trainee) + ', document.pressed)'); };
  return { api, calls, html: () => viewHtml, mount, slots: () => slots.slice(), press, doc,
           last: n => calls.filter(c => c.fn === n).slice(-1)[0] || null, count: n => calls.filter(c => c.fn === n).length,
           active: () => active, focusOn: e => { active = e; }, blur: () => { active = null; },
           paints: () => paints, scrolls: () => scrolls };
}
{
  const rt = fresh(['md-decisions']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  FORM_MODE = 'read'; FORM_CALLS.length = 0;
  const before = propsOf(rt);
  const d = divData(rt);
  const g = rt.doGet(DIV);
  ok(FORM_CALLS.length === 0, 'cold cache, form links ON: refreshV1 and doGet as the Division open FormApp 0 times (' +
     show(FORM_CALLS.map(c => c.exec)) + ')');
  ok(propsOf(rt) === before, 'and write no script property (' + show(Object.keys(rt.state().scriptProperties).filter(k => /^PORTAL_FORM_/.test(k))) + ')');
  ok(g.ok, 'doGet still serves the desk');
  const sam = find(d, 'Sam Ledger');
  ok(!!sam && sam.decisionFormUrl === '' && sam.linkOnRequest === true,
     'the Division\'s own item: no link yet, offered on request (' + show(sam && { url: sam.decisionFormUrl, onRequest: sam.linkOnRequest }) + ')');
  ok(listed(d).filter(x => x.waitingOn === 'MEDICAL_DIRECTOR').every(x => x.decisionFormUrl === '' && !x.linkOnRequest),
     'items waiting on the Medical Director: no link and none on request');

  const p = pageRec(rt, DIV);
  let card = cardOf(part(p.html(), 'Decisions due'), 'Sam Ledger');
  ok(/<button[^>]*onclick="getDecisionLink_\([^"]*\)"[^>]*>Get the Decision Record link<\/button>/.test(card) &&
     !/switched off/.test(card) && !/<a /.test(card),
     'the page: Sam Ledger\'s card offers "Get the Decision Record link", and does not say links are switched off');
  // Joint review PJ13: the press and its answer update the card's own slot in place; the desk is
  // not painted again (paint() scrolls to the top). This harness has no element tree for the slot,
  // so what the card shows for each state is read from the desk's next paint (render()).
  const paints0 = p.paints(), scrolls0 = p.scrolls();
  try { p.api.run('getDecisionLink_(' + JSON.stringify('Sam Ledger') + ')'); } catch (e) { /* counted below */ }
  const call = p.last('decisionRecordLinkV1');
  ok(p.paints() === paints0 && p.scrolls() === scrolls0,
     'PJ13: pressing it does not paint the desk again or scroll it (' + (p.paints() - paints0) + ' paint(s), ' +
     (p.scrolls() - scrolls0) + ' scroll(s))');
  try { p.api.run('render()'); } catch (e) { /* counted below */ }
  card = cardOf(part(p.html(), 'Decisions due'), 'Sam Ledger');
  ok(!!call && call.args[0] === 'Sam Ledger' && /Preparing the Training Decision Record link/.test(card) && !/<button[^>]*getDecisionLink_/.test(card),
     'pressed: one call for that trainee, and the card says the link is being prepared');
  const before2 = FORM_CALLS.length;
  const got = rt.rpc(DIV, 'decisionRecordLinkV1', ['Sam Ledger']);
  ok(got.ok && /^https:\/\/docs\.google\.com\/forms\/d\/e\/TESTDR\/viewform\?usp=pp_url&entry\.777=Sam%20Ledger$/.test(got.value.url) &&
     FORM_CALLS.length > before2 && FORM_CALLS.every(c => /decisionRecordLinkV1/.test(c.exec)),
     'decisionRecordLinkV1 resolves the prefilled link (TRAINEE only) in its own call (' + show(got.ok ? got.value.url : got.error.message) + ')');
  const paints1 = p.paints(), scrolls1 = p.scrolls();
  if (call) call.ok(got.ok ? got.value : {});
  ok(p.paints() === paints1 && p.scrolls() === scrolls1,
     'PJ13: the answer does not paint the desk again or scroll it either');
  try { p.api.run('render()'); } catch (e) { /* counted below */ }
  card = cardOf(part(p.html(), 'Decisions due'), 'Sam Ledger');
  ok(/<a class="btn" href="https:\/\/docs\.google\.com\/forms\/d\/e\/TESTDR\/viewform\?usp=pp_url&amp;entry\.777=Sam%20Ledger"[^>]*target="_blank"[^>]*>Record the decision<\/a>/.test(card),
     'and the card then opens it: "Record the decision"');
  // Joint review PJ14 control: a link with the trainee filled in is marked so, and the card adds no note.
  ok(got.ok && got.value.prefilled === true && !/not filled in/.test(card),
     'PJ14 control: the filled-in link is answered as prefilled, and the card has no "not filled in" note (prefilled ' +
     show(got.ok ? got.value.prefilled : null) + ')');
  const cachedFields = JSON.parse(rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD || 'null');
  ok(!!cachedFields && cachedFields.trainee && cachedFields.trainee.id === 'entry.777', 'that call cached what it read');
  FORM_CALLS.length = 0;
  const d2 = divData(rt), sam2 = find(d2, 'Sam Ledger');
  ok(FORM_CALLS.length === 0 && sam2 && /entry\.777=Sam%20Ledger$/.test(sam2.decisionFormUrl) && !sam2.linkOnRequest,
     'the next home load builds the link from the cache, with FormApp opened 0 times');

  // Refusals: not the Division, an item that is the Medical Director's, no open item, links off.
  const props3 = propsOf(rt);
  FORM_CALLS.length = 0;
  const refusals = [[MED, 'Sam Ledger'], [PR.identityByKey('trainee').email, 'Sam Ledger'], [PR.identityByKey('fto').email, 'Sam Ledger'],
                    [DIV, 'Jamie Rivers'], [DIV, 'Nobody Here'], [DIV, '']].map(c => rt.rpc(c[0], 'decisionRecordLinkV1', [c[1]]));
  ok(refusals.every(r => !r.ok) && FORM_CALLS.length === 0 && propsOf(rt) === props3,
     'refused for the Medical Director, a trainee and an FTO, for an item waiting on the Medical Director and for no open item; ' +
     'no FormApp, nothing written (' + show(refusals.map(r => r.ok ? 'ANSWERED' : r.error.message.slice(0, 50))) + ')');
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'OFF');
  const off = rt.rpc(DIV, 'decisionRecordLinkV1', ['Sam Ledger']);
  ok(!off.ok && /switched off/i.test(off.error.message), 'form links OFF: refused, and says why');
}
{
  // FormApp cannot open the form: the link is the plain one, and no field ids are cached as null.
  const rt = fresh(['md-decisions']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  FORM_MODE = 'fail'; FORM_CALLS.length = 0;
  divData(rt);
  ok(FORM_CALLS.length === 0, 'FormApp failing: the home load still opens it 0 times');
  const got = rt.rpc(DIV, 'decisionRecordLinkV1', ['Sam Ledger']);
  const sp = rt.state().scriptProperties;
  ok(got.ok && /\/viewform$/.test(got.value.url) && !('PORTAL_FORM_FIELDS_DECISION_RECORD' in sp) && !('PORTAL_FORM_URL_DECISION_RECORD' in sp),
     'the call answers with the plain form link and caches nothing ({trainee:null, filedBy:null} is never written) (' +
     show(got.ok ? got.value.url.replace(/[?].*$/, '') : got.error.message) + ')');
  // Joint review PJ14 (a): that plain link is answered as not prefilled, and the card says so.
  ok(got.ok && got.value.prefilled === false,
     'PJ14: the plain link is answered as not prefilled (prefilled ' + show(got.ok ? got.value.prefilled : null) + ')');
  const p = pageRec(rt, DIV);
  try { p.api.run('getDecisionLink_(' + JSON.stringify('Sam Ledger') + ')'); } catch (e) { /* counted below */ }
  const call = p.last('decisionRecordLinkV1');
  if (call && got.ok) call.ok(got.value);
  try { p.api.run('render()'); } catch (e) { /* counted below */ }
  const card = cardOf(part(p.html(), 'Decisions due'), 'Sam Ledger'), words = unhtml(card);
  ok(/<a class="btn" href="https:\/\/docs\.google\.com\/forms\/d\/[^"?]*\/viewform"[^>]*>Record the decision<\/a>/.test(card) &&
     /The trainee is not filled in; choose them on the form\./.test(words),
     'PJ14: the card gives the plain link and says "The trainee is not filled in; choose them on the form." (' +
     show(words.slice(-170)) + ')');
}
{
  // Joint review PJ14 (b): 12 DECISION QUEUE was read for the home load, and cannot be read when the
  // button is pressed. The answer says it could not be read, never "no open item". Control: the item
  // closed after the page loaded still says there is no open item.
  FORM_MODE = 'read';
  const cases = [
    ['12 renamed', rt => { sheet(rt, QTAB).name = QTAB + ' (old)'; }],
    ['12 TRAINEE header changed', rt => { sheet(rt, QTAB).grid[3][1] = 'NAME'; }],
    ['control: the item closed', rt => { sheet(rt, QTAB).grid.slice(4).forEach(r => { if (r && r[1] === 'Sam Ledger') r[8] = 'CLOSED'; }); }]
  ];
  const res = cases.map(c => {
    const rt = fresh(['md-decisions']);
    rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
    delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
    delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
    const sam = find(divData(rt), 'Sam Ledger');
    c[1](rt);
    const props = propsOf(rt);
    FORM_CALLS.length = 0;
    const r = rt.rpc(DIV, 'decisionRecordLinkV1', ['Sam Ledger']);
    return { name: c[0], offered: !!sam && sam.linkOnRequest === true, ok: r.ok, msg: r.ok ? '' : r.error.message,
             forms: FORM_CALLS.length, wrote: propsOf(rt) !== props };
  });
  res.slice(0, 2).forEach(x => {
    ok(x.offered && !x.ok && /^12 DECISION QUEUE could not be read just now, so no link was made\./.test(x.msg) &&
       !/No open item/i.test(x.msg) && x.forms === 0 && !x.wrote,
       'PJ14: ' + x.name + ' after the home load: "could not be read", not "no open item"; no FormApp, nothing written (' +
       show(x.msg.slice(0, 150)) + ')');
  });
  const ctl = res[2];
  ok(ctl.offered && !ctl.ok && /^No open item on 12 DECISION QUEUE for that name/.test(ctl.msg) && ctl.forms === 0 && !ctl.wrote,
     'PJ14 control: the item closed after the home load still says there is no open item (' + show(ctl.msg.slice(0, 90)) + ')');
}
{
  // Joint review PJ19 (PJ13-DUPLICATE-SLOT-KEY / PJ13-SLOT-KEYED-BY-TRAINEE): one trainee, two open
  // Division items, two cards. Pressing the SECOND card's button: both cards show the state (the link
  // is the trainee's), focus stays in the pressed card, and no card is left with a button that does
  // nothing.
  const rt = fresh(['md-decisions', 'sam-two-items']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  FORM_MODE = 'read';
  const p = pageSlots(rt, DIV);
  const dd = part(p.html(), 'Decisions due');
  const nrt = cardOf(dd, 'Sam Ledger', 'NRT outcome'), adv = cardOf(dd, 'Sam Ledger', 'Advancement review');
  const sl = p.mount().filter(s => s.trainee === 'Sam Ledger');
  ok(!!nrt && !!adv && nrt !== adv && sl.length === 2 &&
     sl.every(s => /<button[^>]*onclick="getDecisionLink_\([^"]*,this\)"[^>]*>Get the Decision Record link<\/button>/.test(s.bodyEl.innerHTML)),
     'PJ19: two open Division items for Sam Ledger: two cards, each with its own slot and button (' + sl.length + ' slot(s))');
  const asks = () => p.count('decisionRecordLinkV1');
  p.press(sl[1]);
  const busyFocus = p.active();
  ok(asks() === 1 && sl.every(s => /Preparing the Training Decision Record link/.test(s.status.innerHTML) &&
     !/getDecisionLink_/.test(s.bodyEl.innerHTML)),
     'PJ19: pressing the second card: one call, and both cards say the link is being prepared (' +
     show(sl.map(s => unhtml(s.status.innerHTML).slice(0, 40))) + ')');
  ok(busyFocus === sl[1].status, 'PJ19: focus goes to the pressed (second) card\'s status line, not the first card\'s (' +
     show(busyFocus && busyFocus.slot ? 'slot ' + sl.indexOf(busyFocus.slot) + ' ' + busyFocus.name : busyFocus && busyFocus.name) + ')');
  const got = rt.rpc(DIV, 'decisionRecordLinkV1', ['Sam Ledger']);
  const call = p.last('decisionRecordLinkV1');
  if (call && got.ok) call.ok(got.value);
  const doneFocus = p.active();
  ok(sl.every(s => /<a class="btn"[^>]*>Record the decision<\/a>/.test(s.bodyEl.innerHTML) && !/getDecisionLink_/.test(s.bodyEl.innerHTML)),
     'PJ19: the answer: both cards open the record, and neither keeps a "Get the Decision Record link" button');
  ok(doneFocus === sl[1].target, 'PJ19: and focus is on the pressed card\'s link (' +
     show(doneFocus && doneFocus.slot ? 'slot ' + sl.indexOf(doneFocus.slot) + ' ' + doneFocus.name : doneFocus && doneFocus.name) + ')');
  ok(p.paints() === 1 && p.scrolls() === 1, 'PJ19: still in place: the desk painted once (the load) and scrolled once (' +
     p.paints() + ', ' + p.scrolls() + ')');
  // A failed call, then Try again pressed on the OTHER card: a real call, not a dead button.
  const rt2 = fresh(['md-decisions', 'sam-two-items']);
  rt2.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt2.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt2.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  const q = pageSlots(rt2, DIV);
  const s2 = q.mount().filter(s => s.trainee === 'Sam Ledger');
  q.press(s2[0]);
  const c1 = q.last('decisionRecordLinkV1');
  if (c1) c1.fail(new Error('Synthetic failure (test).'));
  ok(s2.length === 2 && s2.every(s => /No link yet/.test(s.bodyEl.innerHTML) && /onclick="getDecisionLink_\([^"]*,this\)"[^>]*>Try again</.test(s.bodyEl.innerHTML)) &&
     q.active() === s2[0].target,
     'PJ19: a failure shows on both cards with Try again; focus on the pressed card\'s words');
  q.press(s2[1]);
  ok(q.count('decisionRecordLinkV1') === 2 && q.active() === s2[1].status &&
     s2.every(s => /Preparing the Training Decision Record link/.test(s.status.innerHTML)),
     'PJ19: Try again on the other card sends a new call and moves focus there (' + q.count('decisionRecordLinkV1') + ' call(s))');
}
{
  // Joint review PJ21 (PJ13-TRY-AGAIN-DOUBLE-PRESS): pressing Try again used to empty the slot at once,
  // so what was below moved up under the pointer. While the call runs the slot now keeps its height, and
  // the pressed button stays, disabled, reading Preparing; the height is released with the answer.
  const rt = fresh(['md-decisions']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  FORM_MODE = 'read';
  const p = pageSlots(rt, DIV);
  const s = p.mount().find(x => x.trainee === 'Sam Ledger');
  p.press(s);
  const c1 = p.last('decisionRecordLinkV1');
  if (c1) c1.fail(new Error('Synthetic failure (test).'));
  ok(!!s && /No link yet/.test(s.bodyEl.innerHTML) && />Try again</.test(s.bodyEl.innerHTML) && !s.bodyEl.style.minHeight,
     'PJ21: after a failure the slot shows the words and Try again, at its own height');
  s.bodyEl.offsetHeight = 158;                       // the error state's height (the reviewer measured 158 px at 1366)
  p.press(s);
  const busy = s.bodyEl.innerHTML;
  ok(s.bodyEl.style.minHeight === '158px',
     'PJ21: Try again pressed: the slot keeps the height it had while the call runs (min-height ' + show(s.bodyEl.style.minHeight) + ')');
  ok(/<button[^>]*disabled[^>]*>Preparing/.test(busy) && !/<button(?![^>]*disabled)[^>]*>/.test(busy) && !/<a /.test(busy),
     'PJ21: and the pressed button stays in place, disabled, reading Preparing; nothing in the slot can be pressed (' +
     show(unhtml(busy).slice(0, 60)) + ')');
  p.api.run('getDecisionLink_(' + JSON.stringify('Sam Ledger') + ', document.pressed)');
  ok(p.count('decisionRecordLinkV1') === 2, 'PJ21 control: a second press while it runs sends no second call');
  const c2 = p.last('decisionRecordLinkV1');
  const got = rt.rpc(DIV, 'decisionRecordLinkV1', ['Sam Ledger']);
  if (c2 && got.ok) c2.ok(got.value);
  ok(!s.bodyEl.style.minHeight && /Record the decision<\/a>/.test(s.bodyEl.innerHTML),
     'PJ21: the answer is drawn and the height is released (min-height ' + show(s.bodyEl.style.minHeight) + ')');
}
{
  // Joint review PJ22 (PJ13-LATE-ANSWER-STILL-SCROLLS): focus scrolls the page to what takes it, so the
  // answer takes focus only while the pressed card is on the screen and the screen has not been painted
  // again since the press. Scrolled away (wheel or swipe: focus is still on the slot's status line), or
  // painted again (another tab and back), the answer is drawn in the slot and focus stays where it is.
  const rt = fresh(['md-decisions']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  FORM_MODE = 'read';
  // A synthetic answer: asking the server would cache the link, and the next desk would not offer it.
  const answer = c => { if (c) c.ok({ url: 'https://example.invalid/synthetic-decision-record', prefilled: true }); };
  const linkIn = s => !!s && /Record the decision<\/a>/.test(s.bodyEl.innerHTML);
  const pressSam = () => { const p = pageSlots(rt, DIV); const s = p.mount().find(x => x.trainee === 'Sam Ledger'); p.press(s); return [p, s]; };
  for (const [where, top] of [['above the screen (scrolled down past it)', -700], ['below the screen (scrolled back up)', 2100]]) {
    const [p, s] = pressSam();
    const onStatus = p.active() === s.status;
    s.top = top;
    const sc = p.scrolls(), pa = p.paints();
    answer(p.last('decisionRecordLinkV1'));
    ok(onStatus && linkIn(s) && p.active() === s.status && p.scrolls() === sc && p.paints() === pa,
       'PJ22: the card ' + where + ' when the answer comes: the link is drawn in the slot, and focus stays on its status ' +
       'line, so the page is not scrolled back to it (focus on ' + show(p.active() && p.active().name) + ')');
  }
  for (const [where, top] of [['on the screen', 300], ['partly on the screen, at the top', -100], ['partly on the screen, at the bottom', 850]]) {
    const [p, s] = pressSam();
    s.top = top;
    answer(p.last('decisionRecordLinkV1'));
    ok(linkIn(s) && p.active() === s.target,
       'PJ22 control: the card ' + where + ': the answer takes focus on the link (focus on ' + show(p.active() && p.active().name) + ')');
  }
  {
    // Another tab and back: the desk is painted again, so the slot is a new one and focus is on the page.
    const [p, s] = pressSam();
    p.api.run('render()');
    const s2 = p.mount().find(x => x.trainee === 'Sam Ledger');
    p.blur();
    const sc = p.scrolls();
    answer(p.last('decisionRecordLinkV1'));
    ok(!!s2 && s2 !== s && linkIn(s2) && (!p.active() || p.active() === p.doc.body) && p.scrolls() === sc,
       'PJ22: painted again since the press (another tab and back): the link is drawn on the card, and focus stays ' +
       'on the page (focus on ' + show(p.active() ? p.active().name : 'the page') + ')');
  }
  {
    // The paint count on its own: a paint since the press that left the pressed slot in place (as a
    // paint that patched the page rather than replacing it would) still takes no focus.
    const [p, s] = pressSam();
    p.api.run('render()');
    s.isConnected = true;
    p.doc.querySelectorAll = sel => (sel === '[data-dlink]' ? [s] : []);
    p.blur();
    answer(p.last('decisionRecordLinkV1'));
    ok(linkIn(s) && (!p.active() || p.active() === p.doc.body),
       'PJ22: painted again since the press, the pressed slot still in place: the answer takes no focus (focus on ' +
       show(p.active() ? p.active().name : 'the page') + ')');
  }
}
{
  // Joint review PJ28 (PJ22-SLIVER-UNDER-BAR-STILL-SCROLLS): a sliver of the pressed card on the screen is not
  // enough, since the sticky bar can cover it. A late answer takes focus only when what takes it (the link, or
  // the note) is wholly on the screen, below the bar's bottom and above the bottom edge, and then without
  // scrolling. Otherwise focus stays where it is (here the slot's status line, which says how the call ended,
  // PJ24) and the page does not move. The bar's bottom is 92 px on a 390 px phone and 114 px at 320 px.
  const rt = fresh(['md-decisions']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  FORM_MODE = 'read';
  const linkIn = s => !!s && /Record the decision<\/a>/.test(s.bodyEl.innerHTML);
  const noteIn = s => !!s && /No link yet/.test(s.bodyEl.innerHTML);
  // Press Sam Ledger's button, then scroll: the card's top and the focus target's top and height on the screen.
  const scrolled = (bar, slotTop, targetTop, targetHeight) => {
    const p = pageSlots(rt, DIV);
    const s = p.mount().find(x => x.trainee === 'Sam Ledger');
    p.doc.querySelector = sel => (sel === '.bar' ? { getBoundingClientRect: () => ({ top: 0, bottom: bar, height: bar, left: 0, right: 390, width: 390 }) } : null);
    p.press(s);
    s.top = slotTop;
    s.target.getBoundingClientRect = () => ({ top: targetTop, bottom: targetTop + targetHeight, height: targetHeight, left: 16, right: 220, width: 204 });
    return [p, s];
  };
  const linkAnswer = c => { if (c) c.ok({ url: 'https://example.invalid/synthetic-decision-record', prefilled: true }); };
  const failAnswer = c => { if (c) c.fail(new Error('Synthetic failure (test).')); };
  for (const [where, bar, slotTop, targetTop, targetHeight] of [
    ['the card a sliver on the screen, its link wholly under the bar (a 400 px swipe on a phone)', 92, -9, 3, 44],
    ['the card a sliver on the screen, its link under the bar (a 550 px swipe on a phone)', 92, -52, -40, 44],
    ['the link half under the bar', 92, 60, 72, 44],
    ['the link cut off by the bottom edge of the screen', 92, 870, 882, 44],
    ['the link under a taller bar (a 320 px phone)', 114, 88, 100, 44]]) {
    const [p, s] = scrolled(bar, slotTop, targetTop, targetHeight);
    const sc = p.scrolls();
    linkAnswer(p.last('decisionRecordLinkV1'));
    ok(linkIn(s) && p.active() === s.status && !s.target.focusOpts && p.scrolls() === sc,
       'PJ28: ' + where + ': the link is drawn in the slot, and focus stays on its status line, so the page does not ' +
       'move (focus on ' + show(p.active() && p.active().name) + ')');
  }
  {
    const [p, s] = scrolled(92, -9, 3, 120);
    failAnswer(p.last('decisionRecordLinkV1'));
    ok(noteIn(s) && p.active() === s.status && /^No link yet/.test(unhtml(s.status.innerHTML)),
       'PJ28: a failure, its note under the bar: the note is drawn, focus stays on the status line, and the line says ' +
       'there is no link (focus on ' + show(p.active() && p.active().name) + ')');
  }
  for (const [where, bar, slotTop, targetTop] of [['wholly on the screen', 92, 300, 312],
                                                  ['just below the bar', 92, 80, 92],
                                                  ['just above the bottom edge', 92, 800, 856]]) {
    const [p, s] = scrolled(bar, slotTop, targetTop, 44);
    linkAnswer(p.last('decisionRecordLinkV1'));
    ok(linkIn(s) && p.active() === s.target,
       'PJ28 control: the link ' + where + ': the answer takes focus on it (focus on ' + show(p.active() && p.active().name) + ')');
    ok(p.active() === s.target && !!s.target.focusOpts && s.target.focusOpts.preventScroll === true,
       'PJ28: the link ' + where + ': it takes focus without scrolling the page (' + show(s.target.focusOpts) + ')');
  }
  {
    const [p, s] = scrolled(92, -9, 3, 120);
    ok(p.active() === s.status && !s.status.focusOpts,
       'PJ28 control: the press itself still moves focus to the slot\'s status line as before (' + show(s.status.focusOpts) + ')');
  }
}
{
  // Joint review, optional item after PJ28 (DLINK-DOUBLE-SPACE-SCROLLS): pressed with Space, the button gives way
  // to the disabled Preparing button (PJ21) and focus moves to the slot's status line, which is not a control, so
  // the second Space of a double press scrolled the page by most of a screen. While the call runs, Space on the
  // status line does nothing; before the press and after the answer it does what it always did.
  const rt = fresh(['md-decisions']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  FORM_MODE = 'read';
  const p = pageSlots(rt, DIV);
  const s = p.mount().find(x => x.trainee === 'Sam Ledger');
  const statusTag = (p.html().match(/<div class="dlink" data-dlink="Sam Ledger"><div class="dlink-body"[^>]*>[\s\S]*?<\/div>(<div class="m dlink-status"[^>]*>)/) || [])[1] || '';
  ok(/ onkeydown="decisionLinkKey_\(event,(&quot;|')Sam Ledger(&quot;|')\)"/.test(statusTag),
     'Double Space: the slot\'s status line passes its keys to decisionLinkKey_ for its trainee (' + statusTag + ')');
  // A key event made inside the page, handed to the status line's handler; whether it was prevented.
  const pressed = (k, code) => {
    try {
      return p.api.run('(function () { var ev = { key: ' + JSON.stringify(k) + ', keyCode: ' + code + ', prevented: false, ' +
                       'preventDefault: function () { this.prevented = true; } }; decisionLinkKey_(ev, ' + JSON.stringify('Sam Ledger') +
                       '); return ev.prevented; })()');
    } catch (e) { return 'threw: ' + e.message; }
  };
  const before = pressed(' ', 32);
  p.press(s);
  const busySpace = pressed(' ', 32), busyEnter = pressed('Enter', 13), busyTab = pressed('Tab', 9);
  ok(busySpace === true && p.active() === s.status,
     'Double Space: while the call runs, Space on the status line (where focus is) does nothing (prevented ' + show(busySpace) + ')');
  ok(before === false && busyEnter === false && busyTab === false,
     'Double Space control: before the press, and Enter or Tab while it runs, are left alone (' + show([before, busyEnter, busyTab]) + ')');
  const c = p.last('decisionRecordLinkV1');
  if (c) c.ok({ url: 'https://example.invalid/synthetic-decision-record', prefilled: true });
  const after = pressed(' ', 32);
  ok(after === false,
     'Double Space control: once the answer is drawn, Space on the status line is left alone again (prevented ' + show(after) + ')');
}
{
  // Joint review PJ24 (PJ13-OUTCOME-NOT-ANNOUNCED-WHEN-AWAY): the slot's live status line says how the call
  // ended, so it is announced to someone whose focus moved on while it ran (the answer then takes no focus).
  const rt = fresh(['md-decisions']);
  rt.setScriptProperty('PORTAL_FORM_LINKS', 'ON');
  delete rt.state().scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
  delete rt.state().scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
  FORM_MODE = 'read';
  const away = { name: 'the next card' };
  const run = settle => {
    const p = pageSlots(rt, DIV);
    const s = p.mount().find(x => x.trainee === 'Sam Ledger');
    p.press(s);
    p.focusOn(away);                                   // Tab: focus moves on, out of the slot
    settle(p.last('decisionRecordLinkV1'));
    return { p, s, said: unhtml(s.status.innerHTML) };
  };
  let r = run(c => c && c.fail(new Error('Synthetic failure (test).')));
  ok(/No link yet: the Training Decision Record link could not be made\./.test(r.said) && /No link yet/.test(r.s.bodyEl.innerHTML) &&
     r.p.active() === away,
     'PJ24: the call fails while focus is elsewhere: the live status line says there is no link (' + show(r.said) + '), ' +
     'and focus stays where it went');
  r = run(c => c && c.ok({ url: 'https://example.invalid/synthetic-decision-record', prefilled: true }));
  ok(r.said === 'The Training Decision Record link is ready.' && /Record the decision<\/a>/.test(r.s.bodyEl.innerHTML) && r.p.active() === away,
     'PJ24: the filled-in link comes back while focus is elsewhere: the live status line says it is ready (' + show(r.said) + ')');
  r = run(c => c && c.ok({ url: 'https://example.invalid/synthetic-decision-record', prefilled: false }));
  ok(/^The Training Decision Record link is ready\. The trainee is not filled in; choose them on the form\.$/.test(r.said),
     'PJ24: the plain link: ready, and the trainee not filled in (' + show(r.said) + ')');
  r = run(() => {});
  ok(/^Preparing the Training Decision Record link/.test(r.said), 'PJ24 control: while it runs the line still says Preparing (' + show(r.said) + ')');
}
FORM_MODE = '';

/* ================================================================== */
section('D10 "Breached" only when the due cell holds a date');
/* ================================================================== */
{
  const CLK = '2026-08-22T04:30:00Z';             // 00:30 on the 22nd, script zone
  const rt = fresh(['md-decisions'], CLK);
  const g = sheet(rt, QTAB).grid;
  g[7][4] = '';                                    // Sam Ledger: no due date (raised the 18th, 09:00)
  g[5][4] = 'Fri Aug 21';                          // Alex Bramble: the due date typed as text
  const d = divData(rt), t = tracker(rt, CLK);
  const sam = find(d, 'Sam Ledger'), alex = find(d, 'Alex Bramble'), jamie = find(d, 'Jamie Rivers');
  ok(!!sam && sam.deadline === 'overdue' && sam.dueEstimated === true && sam.overdue === true,
     'E blank, estimated due time passed before today: "overdue", not "breached", and marked estimated (' +
     show(sam && { deadline: sam.deadline, est: sam.dueEstimated }) + ')');
  ok(!!alex && alex.deadline === 'overdue' && alex.dueEstimated === true,
     'E holding text: the same (' + show(alex && { deadline: alex.deadline, est: alex.dueEstimated }) + ')');
  ok(!!jamie && jamie.deadline === 'breached' && jamie.dueEstimated === false,
     'E holding a date due before today: "breached", as before (' + show(jamie && { deadline: jamie.deadline, est: jamie.dueEstimated }) + ')');
  const sev = who => (t.home.find(h => h.who === who) || {}).sev;
  ok(sev('Sam Ledger') !== undefined && sev('Jamie Rivers') === 'BREACHED',
     'the tracker\'s HOME on the same grid: Jamie Rivers ' + sev('Jamie Rivers') + ', Sam Ledger ' + sev('Sam Ledger') +
     ', Alex Bramble ' + sev('Alex Bramble'));
  const h = pageAs(rt, DIV).html(), dd = part(h, 'Decisions due');
  const samCard = unhtml(cardOf(dd, 'Sam Ledger')), alexCard = unhtml(cardOf(dd, 'Alex Bramble')), jamieCard = unhtml(cardOf(dd, 'Jamie Rivers'));
  // Joint review PJ15: the estimate sentence (changed wording; was /due date estimated from the raised date/).
  const EST = /Column E on this row of 12 DECISION QUEUE holds no date the portal can read \(blank or typed as text\), so the due time is estimated as raised \+ 72 hours\./;
  ok(/Overdue \u00b7 \d+ h past due/.test(samCard) && !/Breached/i.test(samCard) && EST.test(samCard) &&
     !/daily check/i.test(samCard),
     'Sam Ledger\'s card: Overdue, the due date said to be estimated, no daily-check claim (' + show(samCard.slice(0, 200)) + ')');
  ok(EST.test(alexCard) && !/daily check/i.test(alexCard) && !/Breached/i.test(alexCard),
     'Alex Bramble\'s card: the same');
  ok(!/has no due date/i.test(alexCard) && !/has no due date/i.test(samCard),
     'PJ15: neither card says the row has no due date (Alex Bramble\'s E holds one, typed as text)');
  ok(/Breached/i.test(jamieCard) && /daily check/i.test(jamieCard) && !/estimated/i.test(jamieCard),
     'Jamie Rivers\'s card: Breached, with the daily-check sentence, and no estimate');
}

/* ================================================================== */
section('D11 More than 25 open: the breakdown and the badge count every open item');
/* ================================================================== */
{
  const rt = fresh(['md-decisions']);
  const g = sheet(rt, QTAB).grid;
  for (let i = 1; i <= 30; i++) {
    g.push([ny(8, 19, 10, i), 'Synthetic Trainee ' + String(i).padStart(2, '0'), 'NRT outcome : extend / reassign / release',
            'Division Chief of Training', ny(8, 22, 10, i), '', '', '', 'OPEN']);
  }
  const d = divData(rt), t = tracker(rt);
  ok(d.decisionsTotal === 34 && t.open === 34 && listed(d).length === 25,
     'the tracker and the heading count 34 open; 25 are listed (' + d.decisionsTotal + ' / ' + t.open + ' / ' + listed(d).length + ')');
  ok(d.decisionsOwnTotal === 31 && d.decisionsMedicalTotal === 3,
     'the server sends the totals over all 34: 31 for the Division, 3 waiting on the Medical Director (' +
     show({ own: d.decisionsOwnTotal, md: d.decisionsMedicalTotal }) + ')');
  const p = pageAs(rt, DIV, noSignoffs), h = p.html(), dd = unhtml(part(h, 'Decisions due'));
  ok(/31 for the Division, 3 waiting on the Medical Director/.test(dd) && /Showing 25 of 34/.test(dd),
     'the breakdown line adds up to the heading, and says 25 of 34 are shown (' + show(dd.slice(0, 160)) + ')');
  ok(badgeOf(h) === 31, 'the Decide badge counts the Division\'s 31, not the 22 listed (' + badgeOf(h) + ')');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
