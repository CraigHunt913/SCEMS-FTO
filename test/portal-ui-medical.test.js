// Field Training page — the Medical Director's screen.
//
// The server side (medicalPayloadV1_) now lists the 12 DECISION QUEUE items
// routed to the Medical Director (CONTRACT item 2). These tests feed the real
// portal/Index.html a payload of that shape, run its <script> against a fake
// DOM (the way test/portal-forms.test.js does), and read the HTML it paints.
//
// What they hold the page to:
//   - every routed item is on the screen with trainee, item, raised, due,
//     hours left (OVERDUE emphasised), status, owner and the evidence;
//   - "Record your decision" opens the prefilled Training Decision Record in
//     a new tab, and is not offered when the server has no link (plain words
//     say why instead);
//   - the screen says plainly that the decision is recorded on that form and
//     the item closes when the tracker processes it - the portal writes
//     nothing for that role;
//   - the urgent-concern cases stay, and a concern with nobody named opens
//     nothing;
//   - no empty state claims an authority or an action that role does not have, and
//     an older server that sends no decisions is not shown as "nothing
//     waiting".
//
//   node test/portal-ui-medical.test.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const page = fs.readFileSync(path.join(ROOT, 'portal', 'Index.html'), 'utf8');
const body = page.slice(page.lastIndexOf('<script>') + 8, page.lastIndexOf('</script>'));

/* The page script, run against a fake DOM and a recording google.script.run. */
function boot(bootObj) {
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
    body.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) +
    '\nreturn { S: S, BOOT: BOOT, render: render,' +
    ' run: function (c, self) { return (function () { return eval(c); }).call(self); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  return { api, nodes, alerts, calls, html: () => nodes.view.innerHTML };
}

function mdBoot(data, mode) {
  return { version: 'portal-test', mode: mode || 'LIVE',
    viewer: { email: 'md@example.org', role: 'MEDICAL_DIRECTOR', name: 'Staging Medical Director', ok: true, why: '' },
    data: data, error: '', errorCode: '' };
}

/* One card's markup: from the card that names `who` to the next card. */
function cardFor(html, who) {
  const at = html.indexOf(who);
  if (at < 0) return '';
  const start = html.lastIndexOf('<div class="card', at);
  const next = html.indexOf('<div class="card', at);
  return html.slice(start, next < 0 ? html.length : next);
}

const URL_1 = 'https://docs.google.com/forms/d/e/STAGING-FAKE/viewform?entry.1=Alex+Bramble';

const decisions = [
  { trainee: 'Jamie Rivers', item: 'Clinical disagreement : Medical Director review',
    raised: 'Fri Aug 14 2026', due: 'Mon Aug 17 2026', hoursLeft: -46, overdue: true,
    status: 'OPEN', owner: 'Division Chief of Training',
    evidence: [{ label: 'Shift evaluation by Dana Whitlock', when: 'Fri Aug 14 2026',
                 summary: 'Clinical disagreement marked Yes. Improve: <script>alert(1)</script> rhythm call.' }],
    decisionFormUrl: URL_1 },
  { trainee: 'Alex Bramble', item: 'Clinical disagreement : Medical Director review',
    raised: 'Mon Aug 17 2026', due: 'Thu Aug 20 2026', hoursLeft: 31, overdue: false,
    status: 'OPEN', owner: 'Division Chief of Training',
    evidence: [], decisionFormUrl: '' }
];
const cases = [
  { row: 6, trainee: 'Priya Okafor', named: true, from: 'Marcus Vane', category: 'Airway',
    when: 'Tue Aug 18 2026', what: 'Second intubation attempt made without calling for help.' },
  { row: 9, trainee: '(nobody is named on this row)', named: false, from: 'Dana Whitlock',
    category: 'Medication', when: 'Wed Aug 19 2026', what: 'Concern filed with the trainee field left blank.' }
];

// ---------------------------------------------------------------- //
section('Decisions routed to the Medical Director are on that screen');
// ---------------------------------------------------------------- //
{
  const p = boot(mdBoot({ cases: cases, total: 2, warnings: [], decisions: decisions, decisionsTotal: 2 }));
  const html = p.html();
  ok(/Decisions waiting for you/.test(html), 'a "Decisions waiting for you" section is painted');
  ok(/<div class="hero">/.test(html) && /Clinical review/.test(html), 'under the Clinical review hero');
  ok(/Jamie Rivers/.test(html) && /Alex Bramble/.test(html), 'each routed item names its trainee');
  ok((html.match(/Clinical disagreement : Medical Director review/g) || []).length === 2,
     'and carries the queue item text');
  ok(/Fri Aug 14 2026/.test(html) && /Mon Aug 17 2026/.test(html) && /Thu Aug 20 2026/.test(html),
     'raised and due dates are shown as the server sent them');
  const jamie = cardFor(html, 'Jamie Rivers'), alex = cardFor(html, 'Alex Bramble');
  ok(/OVERDUE/i.test(jamie), 'the overdue item says OVERDUE');
  ok(/46 h/.test(jamie), 'and how far past due it is');
  ok(/--accent:var\(--stop\)/.test(jamie), 'and carries the red spine');
  ok(!/OVERDUE/i.test(alex) && /31 h left/.test(alex), 'the one still inside the window shows its hours left');
  ok(/OPEN/.test(jamie) && /Division Chief of Training/.test(jamie), 'status and owner are shown');
  ok(/Shift evaluation by Dana Whitlock/.test(jamie) && /Clinical disagreement marked Yes/.test(jamie),
     'the evaluation that raised it is listed as evidence');
  ok(!/<script>alert\(1\)<\/script>/.test(html) && /&lt;script&gt;alert\(1\)&lt;\/script&gt;/.test(html),
     'evidence text from a spreadsheet is escaped');
  ok(/No record could be matched/i.test(alex), 'an item with no linked record says so instead of an empty box');

  const links = html.match(/<a class="btn"[^>]*>Record your decision<\/a>/g) || [];
  ok(links.length === 1, 'one "Record your decision" button, for the one item with a form link: ' + links.length);
  ok(links[0] && links[0].indexOf('href="' + URL_1.replace(/&/g, '&amp;') + '"') >= 0,
     'it opens the prefilled Training Decision Record');
  ok(links[0] && /target="_blank"/.test(links[0]) && /rel="noopener"/.test(links[0]), 'in a new tab');
  ok(!/Record your decision/.test(alex), 'with no link from the server, no button is offered');
  ok(/form links are switched off/i.test(alex) && /Training Decision Record/.test(alex),
     'and plain words say why and where the decision is recorded');
  ok(!/href=""/.test(html), 'no empty link anywhere');

  ok(/recorded (on|through) the Training Decision Record/i.test(html),
     'the screen says the decision is recorded through the Training Decision Record');
  ok(/closes when the tracker processes/i.test(html), 'and that the item closes when the tracker processes it');
  ok(/read only/i.test(html), 'and that this screen itself records nothing');

  ok(html.indexOf('Decisions waiting for you') < html.indexOf('Priya Okafor'),
     'decisions come before the urgent concerns');
  ok(/Open urgent concerns/.test(html) && /Priya Okafor/.test(html) && /Airway/.test(html),
     'the urgent-concern cases are still listed');
  ok(/onclick="openRecord\(&quot;Priya Okafor&quot;\)"/.test(html), 'a named case still opens its record');
  ok(/\(nobody is named on this row\)/.test(html), 'a concern with nobody named is shown');
  ok(!/openRecord\(&quot;\(nobody/.test(html), 'and opens nothing, because there is no record to open');
  ok(p.calls.length === 0, 'painting the screen calls nothing on the server');
}

// ---------------------------------------------------------------- //
section('Empty states do not claim an authority that role cannot use');
// ---------------------------------------------------------------- //
{
  const p = boot(mdBoot({ cases: [], total: 0, warnings: [], decisions: [], decisionsTotal: 0 }));
  const html = p.html();
  ok(!/requires your authority|your authority/i.test(html), 'no "requires your authority"');
  ok(/No decision is routed to you/i.test(html), 'says no decision is routed to the Medical Director');
  ok(/No urgent concern is open/i.test(html), 'and no urgent concern is open');
  ok(!/<button class="btn"/.test(html) && !/<a class="btn"/.test(html), 'and offers no action');
}
{
  // An older server sends { cases, total, warnings } and nothing about decisions.
  const p = boot(mdBoot({ cases: [], total: 0, warnings: [] }));
  const html = p.html();
  ok(!/No decision is routed to you/i.test(html),
     'when the server did not list decisions, the page does not claim there are none');
  ok(/cannot (be )?list|not listed/i.test(html), 'it says they could not be listed');
}

// ---------------------------------------------------------------- //
section('A long queue says it is cut short');
// ---------------------------------------------------------------- //
{
  const many = [];
  for (let i = 0; i < 20; i++) {
    many.push(Object.assign({}, decisions[1], { trainee: 'Synthetic Person ' + i, hoursLeft: 70 - i }));
  }
  const p = boot(mdBoot({ cases: [], total: 0, warnings: [], decisions: many, decisionsTotal: 25 }));
  const html = p.html();
  ok(/Showing 20 of 25/.test(html), 'it says how many of how many are shown');
  ok(/<span class="n">25<\/span>/.test(html), 'and the section count is the full count');
}

// ---------------------------------------------------------------- //
section('A warning from the server is still shown');
// ---------------------------------------------------------------- //
{
  const p = boot(mdBoot({ cases: [], total: 0, decisions: [], decisionsTotal: 0,
    warnings: ['12 DECISION QUEUE does not have the layout the tracker writes. Nothing is being guessed at.'] }));
  const html = p.html();
  ok(/Cannot read the record/.test(html) && /12 DECISION QUEUE does not have the layout/.test(html),
     'a queue the server could not read is reported');
  ok(!/No decision is routed to you/i.test(html), 'and not also shown as "no decision is routed to you"');
}
{
  const p = boot(mdBoot({ cases: [], total: 0, decisions: [], decisionsTotal: 0,
    warnings: ['04 URGENT CONCERNS RAW is not in this spreadsheet, so nothing can be shown here.'] }));
  const html = p.html();
  ok(!/No urgent concern is open/i.test(html), 'an unreadable concerns tab is not shown as "no urgent concern is open"');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
