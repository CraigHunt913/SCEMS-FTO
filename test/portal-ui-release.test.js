// Field Training page — "Ready for the truck" and the release screen.
//
// CONTRACT item 3: the clearance object gains
//   warnings: string[]   non-blocking cautions ('Never evaluated', 'Open urgent concern')
//   dualAuth: { required, division, medical }   the two-key release status
// and releaseTraineeV1 refuses a dual-release level until both keys are on
// file (B-02). C's D9: the desk offered "Clear Priya for the truck" while the
// same screen flagged "Never evaluated" and an urgent concern was open.
//
// The page must put those cautions in front of the person about to clear
// someone - on the Decide list, the person sheet and the release screen -
// say which authorisation is missing, and not offer a release the server will
// refuse. Clearance criteria are the server's; the page only shows them.
//
//   node test/portal-ui-release.test.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const page = fs.readFileSync(path.join(ROOT, 'portal', 'Index.html'), 'utf8');
const body = page.slice(page.lastIndexOf('<script>') + 8, page.lastIndexOf('</script>'));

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
function cardFor(html, who) {
  const at = html.indexOf(who);
  if (at < 0) return '';
  const start = Math.max(html.lastIndexOf('<button class="card', at), html.lastIndexOf('<div class="card', at));
  const ends = ['<button class="card', '<div class="card', '<h2'].map(s => html.indexOf(s, at)).filter(i => i > 0);
  return html.slice(start, ends.length ? Math.min.apply(null, ends) : html.length);
}

function person(name, level, levelKey, clearance) {
  return { name: name, level: level, levelKey: levelKey, phase: 'Phase 4', fto: 'Marcus Vane', shift: 'B',
           dayInPhase: 18, nextPhase: '', canAdvance: false, releaseReady: !!clearance.canClear, phase4: true,
           clearance: clearance, needs: '', forms: [], freshness: [], detailLoaded: true, skills: [] };
}
// Owner decision D-2: the two-key release is for a Paramedic only.
const THEO = person('Theo Marsh', 'Paramedic', 'pmd', {
  phase4: true, canClear: true, signed: 3, total: 3, gaps: [],
  warnings: ['Never evaluated', 'Open urgent concern'],
  dualAuth: { required: true, division: true, medical: false } });
const ROSA = person('Rosa Quill', 'Paramedic', 'pmd', {
  phase4: true, canClear: true, signed: 4, total: 4, gaps: [], warnings: [],
  dualAuth: { required: true, division: true, medical: true } });
const KIM = person('Kim Ashford', 'EMT', 'emt', {
  phase4: true, canClear: true, signed: 2, total: 2, gaps: [], warnings: ['Never evaluated'],
  dualAuth: { required: false, division: false, medical: false } });
const NOAH = person('Noah Pell', 'Paramedic', 'pmd', {
  phase4: true, canClear: true, signed: 5, total: 5, gaps: [], warnings: [],
  dualAuth: { required: true, division: false, medical: false } });
const OLD = person('Lee Older', 'EMT', 'emt', { phase4: true, canClear: true, signed: 1, total: 1, gaps: [] });

function divBoot(people) {
  return { version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: people.length, closedCount: 0, queue: [], queueCount: 0,
            people: people, incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false,
            inboxLoaded: true, formWaiting: { waiting: 0, list: [] }, duplicateSubs: [], officers: [],
            releaseReady: people.map(p => ({ name: p.name, level: p.level, signed: p.clearance.signed,
              total: p.clearance.total, warnings: p.clearance.warnings, dualAuth: p.clearance.dualAuth })) },
    error: '', errorCode: '' };
}

// ---------------------------------------------------------------- //
section('The Decide list shows the cautions and the missing key');
// ---------------------------------------------------------------- //
{
  const p = boot(divBoot([THEO, ROSA, KIM, NOAH, OLD]));
  const html = p.html();
  ok(/Ready for the truck/.test(html), 'the Ready for the truck list is there');
  const pri = cardFor(html, 'Theo Marsh');
  ok(/Never evaluated/.test(pri) && /Open urgent concern/.test(pri), 'Theo\'s card carries both cautions');
  ok(/Medical Director/.test(pri) && /not on file/i.test(pri), 'and says the Medical Director\'s authorisation is not on file');
  ok(!/Division Chief of Training[^<]*not on file/.test(pri), 'and does not claim the Division key is missing');
  const rosa = cardFor(html, 'Rosa Quill');
  ok(/both authorisations on file/i.test(rosa), 'Rosa\'s card says both keys are on file');
  const kim = cardFor(html, 'Kim Ashford');
  ok(/Never evaluated/.test(kim) && !/authorisation/i.test(kim), 'an EMT shows its caution and no key line');
  const noah = cardFor(html, 'Noah Pell');
  ok(/Division Chief of Training/.test(noah) && /Medical Director/.test(noah), 'with neither key, both are named');
  ok(/Lee Older/.test(html), 'an entry from an older server with no cautions still renders');
}

// ---------------------------------------------------------------- //
section('The desk counts as ready only those who can be cleared now');
// ---------------------------------------------------------------- //
/* Review U5: the card no longer offered Priya (the two-key subject then), but the hero still said
   "Ready to clear for the truck" / "1 ready for the truck" and the blurb above
   the card said "Clear them as an independent partner". */
function heroOf(html) {
  return (html.match(/<div class="hero">[\s\S]*?<\/h1>(?:<p class="sub">[\s\S]*?<\/p>)?<\/div>/) || [''])[0];
}
function sectionAfter(html, title) {
  const at = html.indexOf('<h2>' + title);
  if (at < 0) return '';
  const next = html.indexOf('<h2', at + 1);
  return html.slice(at, next < 0 ? html.length : next);
}
{
  const p = boot(divBoot([THEO]));
  const html = p.html(), h = heroOf(html);
  ok(!/Ready to clear for the truck/.test(h), 'with only Theo (Medical Director key missing) the hero does not say ready to clear');
  ok(!/ready for the truck/i.test(h), 'and does not count Theo as ready for the truck');
  ok(/1 waiting on an authorisation/.test(h), 'it counts Theo as waiting on an authorisation');
  ok(!/Clear them as an independent partner/.test(html), 'and nothing tells the reader to clear Theo');
  const held = sectionAfter(html, 'Waiting on an authorisation');
  ok(/Theo Marsh/.test(held) && /Training Decision Record/.test(held),
     'Theo\'s card sits under "Waiting on an authorisation", which says where the key is filed');
  ok(!/Theo Marsh/.test(sectionAfter(html, 'Ready for the truck')), 'not under "Ready for the truck"');
}
{
  const p = boot(divBoot([THEO, ROSA, KIM, NOAH, OLD]));
  const html = p.html(), h = heroOf(html);
  ok(/Ready to clear for the truck/.test(h), 'with some clearable, the hero says ready to clear');
  ok(/3 ready for the truck/.test(h), 'and counts the three who can be cleared now (Rosa, Kim, Lee)');
  ok(/2 waiting on an authorisation/.test(h), 'and the two waiting on an authorisation (Theo, Noah)');
  const ready = sectionAfter(html, 'Ready for the truck');
  ok(/Rosa Quill/.test(ready) && /Kim Ashford/.test(ready) && /Lee Older/.test(ready) &&
     !/Theo Marsh/.test(ready) && !/Noah Pell/.test(ready),
     '"Ready for the truck" lists only those who can be cleared');
  ok(/Clear them as an independent partner/.test(ready), 'and only that list says to clear them');
  const held = sectionAfter(html, 'Waiting on an authorisation');
  ok(/Theo Marsh/.test(held) && /Noah Pell/.test(held) && !/Rosa Quill/.test(held), 'the other two are listed as waiting');
}
{
  const b = divBoot([THEO]);
  b.data.queue = [{ row: 5, trainee: 'Jamie Rivers', skill: 'Intubation', evidence: '4 of 4', since: 'today',
                    requestId: 'QR-1', hoursLeft: 30, clockPct: 40 }];
  b.data.queueCount = 1;
  const h = heroOf(boot(b).html());
  ok(/1 sign-off waiting/.test(h) && !/ready for the truck/i.test(h) && /1 waiting on an authorisation/.test(h),
     'with a sign-off waiting, the hero line still does not count Theo as ready');
}

// ---------------------------------------------------------------- //
section('The person sheet and the release screen');
// ---------------------------------------------------------------- //
function sheet(who, screen) {
  const p = boot(divBoot([THEO, ROSA, KIM, NOAH, OLD]));
  p.api.S.ctx = p.api.BOOT.data.people.filter(x => x.name === who)[0];
  p.api.S.screen = screen;
  p.api.render();
  return p;
}
{
  const p = sheet('Theo Marsh', 'person');
  const html = p.html();
  ok(/Never evaluated/.test(html) && /Open urgent concern/.test(html), 'Theo\'s sheet lists the cautions');
  ok(/Medical Director/.test(html) && /not on file/i.test(html), 'and the missing Medical Director authorisation');
  ok(!/onclick="openRelease\(\)"/.test(html), 'and does not offer a release the server will refuse');
  ok(/cannot be cleared yet/i.test(html), 'it says Theo cannot be cleared yet');
  ok(/Training Decision Record/.test(html), 'and where the authorisation is filed');
}
{
  const p = sheet('Theo Marsh', 'release');
  const html = p.html();
  ok(/Never evaluated/.test(html) && /Medical Director/.test(html), 'the release screen shows the cautions and the missing key');
  ok(!/id="rel-go"/.test(html) && !/id="rel-why"/.test(html), 'and has no reason box or clear button while a key is missing');
}
{
  const p = sheet('Rosa Quill', 'person');
  ok(/onclick="openRelease\(\)"/.test(p.html()), 'with both keys on file the release is offered');
  const r = sheet('Rosa Quill', 'release');
  const html = r.html();
  ok(/both authorisations on file/i.test(html), 'and the release screen says both keys are on file');
  ok(/id="rel-go"/.test(html) && /id="rel-why"/.test(html), 'with the reason box and the button');
}
{
  const p = sheet('Kim Ashford', 'release');
  const html = p.html();
  ok(/Never evaluated/.test(html), 'an EMT release screen shows the caution');
  ok(html.indexOf('Never evaluated') < html.indexOf('id="rel-why"'), 'above the reason box');
  ok(/id="rel-go"/.test(html), 'and the release itself stays available - cautions do not block');
  const s = sheet('Kim Ashford', 'person');
  ok(/onclick="openRelease\(\)"/.test(s.html()) && /Never evaluated/.test(s.html()),
     'on the sheet too: offered, with the caution beside it');
}
{
  const p = sheet('Lee Older', 'release');
  ok(/id="rel-go"/.test(p.html()), 'a clearance with no warnings or key fields renders as before');
}

// ---------------------------------------------------------------- //
section('A refused release leaves the typed reason where it was');
// ---------------------------------------------------------------- //
{
  const p = sheet('Rosa Quill', 'release');
  p.nodes['rel-why'].value = 'Completed all phases and every required skill.';
  p.api.run('submitRelease()');
  const call = p.calls.find(c => c.fn === 'releaseTraineeV1');
  ok(!!call, 'the release goes to the server');
  ok(p.nodes['rel-go'].disabled === true && /Clearing/.test(p.nodes['rel-go'].textContent), 'with the button busy');
  call.fail({ message: 'Rosa Quill (Paramedic) cannot be cleared yet. Nothing was written.' });
  ok(p.alerts.some(a => /cannot be cleared yet/.test(a)), 'the refusal is shown');
  ok(p.api.S.screen === 'release' && p.nodes['rel-why'].value === 'Completed all phases and every required skill.',
     'the screen and the typed reason stay');
  ok(p.nodes['rel-go'].disabled === false, 'and the button can be pressed again');
  ok(!p.alerts.some(a => /cleared for independent/i.test(a)), 'nothing claims success');
}

// ---------------------------------------------------------------- //
section('D-2  An Advanced EMT is offered release on the Training Division key alone');
// ---------------------------------------------------------------- //
/* The server decides `required` (false for an Advanced EMT under owner
   decision D-2); the page shows no key line and offers the release. */
const AEMT = person('Priya Okafor', 'Advanced EMT', 'aemt', {
  phase4: true, canClear: true, signed: 1, total: 1, gaps: [], warnings: ['Never evaluated'],
  dualAuth: { required: false, division: true, medical: false, complete: false, why: '' } });
{
  const p = boot(divBoot([AEMT, THEO]));
  const html = p.html();
  const ready = sectionAfter(html, 'Ready for the truck'), held = sectionAfter(html, 'Waiting on an authorisation');
  ok(/Priya Okafor/.test(ready) && !/Priya Okafor/.test(held), 'Priya is listed as ready for the truck');
  ok(/Never evaluated/.test(cardFor(html, 'Priya Okafor')) && !/authorisation/i.test(cardFor(html, 'Priya Okafor')),
     'Priya\'s card carries the caution and no key line');
  ok(/1 ready for the truck/.test(heroOf(html)) && /1 waiting on an authorisation/.test(heroOf(html)),
     'the hero counts Priya as ready and the Paramedic as waiting');
  p.api.S.ctx = p.api.BOOT.data.people[0]; p.api.S.screen = 'person'; p.api.render();
  ok(/onclick="openRelease\(\)"/.test(p.html()) && !/Two authorisations/.test(p.html()) && !/cannot be cleared yet/i.test(p.html()),
     'Priya\'s sheet offers the release, with no two-key panel');
  p.api.S.screen = 'release'; p.api.render();
  ok(/id="rel-go"/.test(p.html()) && /id="rel-why"/.test(p.html()) && !/Two authorisations/.test(p.html()),
     'and the release screen has the reason box and the button');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
