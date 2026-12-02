// Field Training page — save, loading and error states on the four journeys.
//
// Phase 1 (agent C) reproduced these in the staging harness on desktop, iPad
// and iPhone 13. Each section below is the regression test for one of them,
// run against the real portal/Index.html with a fake DOM and a recording
// google.script.run whose calls the test answers (or fails) itself.
//
//   D3   FTO / Division: "Their whole record" -> Back blanked the sheet
//   D4   Trainee: "Got it" had no busy state; a double tap acknowledged twice
//   D6   Division: a refused (stale) decision left the stale screen up
//   D7   Division on a phone: the Menu tab sat off-screen
//   D10  Trainee: an empty reflection could be submitted
//   and the gaps found on the way: a failed detail / inbox load left
//   "Loading…" up forever, a second trainee's detail was never requested,
//   and a record answer arriving after Back overwrote the sheet.
//
// Rule for every write: success is reported only after the server call
// succeeds, and on failure the person's typed input is still there.
//
//   node test/portal-ui-journeys.test.js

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
  return { api, nodes, alerts, calls, html: () => nodes.view.innerHTML, node: id => doc.getElementById(id),
           last: name => calls.filter(c => c.fn === name).pop(),
           count: name => calls.filter(c => c.fn === name).length };
}
function unescapeHtml(s) {
  return String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
/* The onclick of the first <button> whose visible text matches. */
function onclickFor(html, textRe) {
  const tags = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) || [];
  for (const t of tags) {
    const text = t.replace(/<[^>]+>/g, '');
    if (textRe.test(text)) { const m = t.match(/onclick="([^"]*)"/); return m ? unescapeHtml(m[1]) : ''; }
  }
  return null;
}
function fakeButton(text) { return { textContent: text, disabled: false, style: {} }; }

const FORMS = [{ key: 'EVAL', title: 'End-of-shift evaluation', blurb: 'Both names filled.', live: true,
                 url: 'https://docs.google.com/forms/d/e/FAKE/viewform' }];
function trainee(name, phase, i) {
  return { name: name, level: 'Paramedic', levelKey: 'pmd', phase: phase, dayInPhase: 5 + i,
           daysSinceEval: 1, evalCount: 3, evalAvg: 3.8, urgency: '', setupComplete: true,
           lastEval: 'yesterday', waitingCount: 0 };
}
function ftoBoot() {
  return { version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'dana@example.org', role: 'FTO', name: 'Dana Whitlock', ok: true, why: '' },
    data: { trainees: [trainee('Jamie Rivers', 'Phase 2', 0), trainee('Alex Bramble', 'Phase 3', 1)], forms: [] },
    error: '', errorCode: '' };
}
function detailFor(name) {
  return { name: name, skills: [], forms: FORMS, freshness: [{ title: 'Evaluation', ago: 'yesterday', count: 3 }] };
}
const RECORD = { name: 'Jamie Rivers', total: 1, partial: false, duplicates: 0,
  sections: [{ key: 'EVAL', title: 'Shift evaluations', count: 1, newestAgo: 'yesterday',
               current: [{ when: 'Tue Aug 18 2026', by: 'Dana Whitlock', fields: [{ label: 'Strength', value: 'Calm.' }] }],
               earlier: [] }] };

// ---------------------------------------------------------------- //
section('D3  Their whole record -> Back returns to the sheet as it was');
// ---------------------------------------------------------------- //
{
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  ok(/Loading forms/.test(p.html()), 'the sheet opens with its forms loading');
  p.last('personDetailV1').ok(detailFor('Jamie Rivers'));
  const before = p.html();
  ok(/End-of-shift evaluation/.test(before) && /Phase 2/.test(before), 'then shows the phase and the forms');

  p.api.run(onclickFor(before, /Their whole record/));
  ok(p.api.S.screen === 'record', 'the record opens');
  p.last('recordV1').ok(RECORD);
  ok(/The whole record/.test(p.html()), 'and renders');
  const back = onclickFor(p.html(), /Back/);
  p.api.run(back);
  const after = p.html();
  ok(p.api.S.screen === 'trainee', 'Back returns to the trainee sheet');
  ok(/Phase 2/.test(after) && !/no phase set/.test(after), 'with the phase still on it');
  ok(/End-of-shift evaluation/.test(after) && !/Loading forms/.test(after),
     'and the loaded forms, not a "Loading forms" that never resolves');
  ok(/Evals on file/.test(after) && /3/.test(after) && /Complete/.test(after), 'and the counts and setup state');
  ok(p.api.S.ctx && p.api.S.ctx.name === 'Jamie Rivers' && !p.api.S.ctx.rec, 'the sheet context is the trainee, not the record');
}
{
  // Back pressed before the record answers; the answer must not land on the sheet.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.last('personDetailV1').ok(detailFor('Jamie Rivers'));
  p.api.run(onclickFor(p.html(), /Their whole record/));
  p.api.run(onclickFor(p.html(), /Back/));
  p.last('recordV1').ok(RECORD);
  ok(p.api.S.screen === 'trainee' && /End-of-shift evaluation/.test(p.html()) && !/The whole record/.test(p.html()),
     'a record that arrives after Back does not replace the sheet');
  ok(!p.api.S.ctx.rec, 'nor attach itself to the trainee');
}
{
  // Same journey on the Division person sheet.
  const P = { name: 'Priya Okafor', level: 'Advanced EMT', levelKey: 'aemt', phase: 'Phase 4', fto: 'Marcus Vane',
              shift: 'B', dayInPhase: 18, nextPhase: '', canAdvance: false, releaseReady: false, phase4: true,
              clearance: { phase4: true, canClear: false, gaps: ['Intubation — not signed off'], warnings: [] },
              needs: '', forms: [], freshness: [] };
  const p = boot({ version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 1, closedCount: 0, queue: [], queueCount: 0, people: [P],
            incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: true, inboxLoaded: true,
            formWaiting: { waiting: 0, list: [] }, duplicateSubs: [], officers: [{ name: 'Marcus Vane' }] },
    error: '', errorCode: '' });
  p.api.run('openPerson(0)');
  p.last('personDetailV1').ok(Object.assign(detailFor('Priya Okafor'),
    { clearance: P.clearance, releaseReady: false, phase4: true }));
  p.api.run(onclickFor(p.html(), /Their whole record/));
  p.last('recordV1').ok(Object.assign({}, RECORD, { name: 'Priya Okafor' }));
  p.api.run(onclickFor(p.html(), /Back/));
  const after = p.html();
  ok(p.api.S.screen === 'person' && /Not ready for the truck yet/.test(after) && /Intubation/.test(after),
     'the Division person sheet comes back with its clearance gaps');
  ok(/Save assignment/.test(after) && /End-of-shift evaluation/.test(after), 'and its controls and forms');
}

{
  // "I have seen this" -> Back: the same defect as D3, on the acknowledgement screen.
  const P = { name: 'Sam Ledger', level: 'EMT', levelKey: 'emt', phase: 'Phase 1', fto: '', shift: 'A',
              dayInPhase: 4, nextPhase: 'Phase 2', canAdvance: true, releaseReady: false, phase4: false,
              clearance: {}, needs: 'no training officer is named', forms: [], freshness: [] };
  const p = boot({ version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 1, closedCount: 0, queue: [], queueCount: 0, people: [P],
            incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: true, inboxLoaded: true,
            formWaiting: { waiting: 0, list: [] }, duplicateSubs: [], officers: [{ name: 'Dana Whitlock' }] },
    error: '', errorCode: '' });
  p.api.run('openPerson(0)');
  p.last('personDetailV1').ok(detailFor('Sam Ledger'));
  p.api.run(onclickFor(p.html(), /I have seen this/));
  ok(p.api.S.screen === 'ack', 'the acknowledgement screen opens from the person sheet');
  p.api.run(onclickFor(p.html(), /Back/));
  const after = p.html();
  ok(p.api.S.screen === 'person' && /Advance to Phase 2/.test(after) && /End-of-shift evaluation/.test(after) &&
     !/Loading record/.test(after), 'Back returns to the person sheet as it was');
}

// ---------------------------------------------------------------- //
section('Detail loads: a failure is said, and every trainee gets asked for');
// ---------------------------------------------------------------- //
{
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.last('personDetailV1').fail({ message: 'Service Spreadsheets timed out.' });
  const html = p.html();
  ok(!/Loading forms/.test(html), 'a failed load does not leave "Loading forms" up forever');
  ok(/Could not load/.test(html) && /timed out/.test(html), 'it says what failed');
  const n = p.count('personDetailV1');
  p.api.run(onclickFor(html, /Try again/));
  ok(p.count('personDetailV1') === n + 1, 'and Try again asks again');
  p.last('personDetailV1').ok(detailFor('Jamie Rivers'));
  ok(/End-of-shift evaluation/.test(p.html()), 'which then fills the sheet');
}
{
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');                    // Jamie's detail still on its way
  p.api.run("S.screen='main';render()");
  p.api.run('openTrainee(1)');                    // Alex
  const asked = p.calls.filter(c => c.fn === 'personDetailV1').map(c => c.args[0]);
  ok(asked.indexOf('Alex Bramble') >= 0, 'opening a second trainee while the first is loading still asks for theirs');
  p.calls.filter(c => c.fn === 'personDetailV1' && c.args[0] === 'Jamie Rivers')[0].ok(detailFor('Jamie Rivers'));
  ok(p.api.S.screen === 'trainee' && /Alex Bramble/.test(p.html()), 'the first answer does not take over the screen');
  const alex = p.calls.filter(c => c.fn === 'personDetailV1' && c.args[0] === 'Alex Bramble')[0];
  if (alex) alex.ok(detailFor('Alex Bramble'));
  ok(/End-of-shift evaluation/.test(p.html()) && !/Loading forms/.test(p.html()), 'and Alex\'s sheet fills when his arrives');
}

// ---------------------------------------------------------------- //
section('D4  "Got it" acknowledges once, and says it is saving');
// ---------------------------------------------------------------- //
function traineeBoot(mode) {
  return { version: 'portal-test', mode: mode || 'LIVE',
    viewer: { email: 'jamie@example.org', role: 'TRAINEE', name: 'Jamie Rivers', ok: true, why: '' },
    data: { name: 'Jamie Rivers', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 2', dayInPhase: 12,
            evalCount: 3, evalAvg: 3.8, signed: 1, fto: 'Dana Whitlock', phaseStart: 'Jul 15', lastEval: 'yesterday',
            nextMoves: [
              { kind: 'coaching', urgency: 'soon', title: 'Acknowledge coaching from Dana Whitlock',
                blurb: 'Radio reports still rushed.', action: 'ack', row: 7 },
              { kind: 'reflect', urgency: 'soon', title: 'File your reflection', blurb: 'None on file yet.', action: 'reflect' }],
            coaching: [{ row: 7, from: 'Dana Whitlock', text: 'Radio reports still rushed.', acknowledged: false },
                       { row: 9, from: 'Marcus Vane', text: 'Good scene control.', acknowledged: false }],
            skills: [], forms: [], freshness: [] },
    error: '', errorCode: '' };
}
{
  const p = boot(traineeBoot());
  const html = p.html();
  ok((html.match(/ack\(7\b/g) || []).length === 1,
     'a note already offered as a "Got it" move is not offered a second time as a card');
  ok(/ack\(9\b/.test(html) && /Coaching from Marcus Vane/.test(html),
     'a note with no move of its own still gets its card');
  const click = onclickFor(html, /^Got it$/);
  const btn = fakeButton('Got it');
  p.api.run(click, btn);
  p.api.run(click, btn);                          // the second tap of a double tap
  ok(p.count('ackCoachingV1') === 1, 'a double tap sends one acknowledgement');
  ok(btn.disabled === true && /Saving/.test(btn.textContent), 'the button is disabled and says Saving while it goes');
  ok(!p.alerts.length && p.count('refreshV1') === 0, 'nothing is reported until the server answers');
  p.last('ackCoachingV1').fail({ message: 'That coaching note belongs to someone else.' });
  ok(p.alerts.some(a => /someone else/.test(a)), 'a failure is shown');
  ok(btn.disabled === false && btn.textContent === 'Got it', 'and the button comes back so it can be tried again');
  p.api.run(click, btn);
  ok(p.count('ackCoachingV1') === 2, 'which sends it again');
  p.last('ackCoachingV1').ok({ ok: true });
  ok(p.count('refreshV1') === 1, 'success refreshes the screen from the server');
}

// ---------------------------------------------------------------- //
section('D10  An empty reflection cannot be submitted; a failure keeps the words');
// ---------------------------------------------------------------- //
{
  const p = boot(traineeBoot('STAGING'));
  p.api.run(onclickFor(p.html(), /^File it$/));
  const html = p.html();
  ok(p.api.S.screen === 'reflect', 'File it opens the reflection');
  ok(/<button class="btn" id="send" disabled/.test(html), 'Submit starts disabled');
  ok((html.match(/oninput="syncReflectBtn\(\)"/g) || []).length === 3, 'each box re-checks it as you type');
  p.nodes.q1.value = '   '; p.nodes.q2.value = ''; p.nodes.q3.value = '\n';
  p.api.run('syncReflectBtn()');
  ok(p.nodes.send.disabled === true, 'whitespace alone does not enable it');
  p.api.run('sendReflection()');
  ok(p.count('submitReflectionV1') === 0, 'and nothing is sent for an empty reflection');
  p.nodes.q2.value = 'Radio report timing.';
  p.api.run('syncReflectBtn()');
  ok(p.nodes.send.disabled === false, 'one answer enables Submit');
  p.api.run('sendReflection()');
  const call = p.last('submitReflectionV1');
  ok(call && call.args[0].wasHard === 'Radio report timing.', 'and the words are sent');
  ok(p.nodes.send.disabled === true && /Sending/.test(p.nodes.send.textContent), 'Submit says Sending while it goes');
  const shown = p.html();
  call.fail({ message: 'STAGING fault injection: the server call failed before it ran (nothing was written).' });
  ok(p.alerts.some(a => /failed/.test(a)), 'a failure is shown');
  ok(p.api.S.screen === 'reflect' && p.html() === shown && p.nodes.q2.value === 'Radio report timing.',
     'and the form and the typed words are still there');
  ok(p.nodes.send.disabled === false && /Submit reflection/.test(p.nodes.send.textContent), 'Submit is usable again');
  p.api.run('sendReflection()');
  p.last('submitReflectionV1').ok({ ref: 'RF-7' });
  ok(p.api.S.screen === 'receipt' && /RF-7/.test(p.html()), 'the receipt only after the server says it is saved');
}

// ---------------------------------------------------------------- //
section('D6  A refused stale decision returns to a refreshed desk');
// ---------------------------------------------------------------- //
function divDecideBoot() {
  return { version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 2, closedCount: 0, queueCount: 1,
            queue: [{ row: 5, trainee: 'Jamie Rivers', skill: 'Intubation', evidence: '4 of 4 successful',
                      since: '2 days ago', requestId: 'QR-1', hoursLeft: 30, clockPct: 40 }],
            people: [], incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false,
            inboxLoaded: true, formWaiting: { waiting: 0, list: [] }, duplicateSubs: [] },
    error: '', errorCode: '' };
}
[['approve()', 'approveSignoffV1', 'That row is RECORDED, not OPEN. Nothing was written.'],
 ['returnSkill()', 'returnSignoffV1', 'That is not the row you were looking at any more — the queue moved underneath you. Nothing was written. Reload and try again.'],
 ['approve()', 'approveSignoffV1', 'A decision is already on that row (Approve sign-off). Nothing was written. Reload — if it is still open in the tracker, finish or clear it there.'],
 ['approve()', 'approveSignoffV1', 'Request QR-1 already has a permanent sign-off on 21 SKILL SIGN-OFF LOG (SD-9). Nothing was written. Reload to see the queue as it is now.']
].forEach(function (c) {
  const p = boot(divDecideBoot());
  p.api.run(onclickFor(p.html(), /^Decide$/));
  ok(p.api.S.screen === 'signoff', c[1] + ': the decision screen opens');
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run(c[0]);
  p.last(c[1]).fail({ message: c[2] });
  ok(p.alerts.some(a => a.indexOf(c[2].slice(0, 20)) >= 0), c[1] + ': the refusal is shown (' + c[2].slice(0, 30) + '…)');
  ok(p.api.S.screen === 'main' && p.count('refreshV1') === 1, c[1] + ': and the desk reloads instead of keeping the stale decision up');
});
{
  const p = boot(divDecideBoot());
  p.api.run(onclickFor(p.html(), /^Decide$/));
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run('approve()');
  p.last('approveSignoffV1').fail({ message: 'Approve needs the evidence on the matrix or a typed [THRESHOLD OVERRIDE].' });
  ok(p.api.S.screen === 'signoff' && p.count('refreshV1') === 0, 'a refusal that is not about a stale row keeps the screen');
  ok(p.nodes.why.value === 'Evidence meets the bar on separate days.', 'with the typed reason');
  ok(p.nodes.ap.disabled === false && p.nodes.ap.textContent === 'Approve sign-off', 'and the buttons usable');
}

// ---------------------------------------------------------------- //
section('D7  The Division tabs fit a 390 px phone');
// ---------------------------------------------------------------- //
{
  const css = page.slice(page.indexOf('<style>'), page.indexOf('</style>')).replace(/\s+/g, '');
  const blocks = css.split('@media').slice(1);
  const phone = blocks.filter(b => {
    const m = b.match(/^\(max-width:(\d+)px\)/);
    return m && Number(m[1]) >= 390 && Number(m[1]) <= 480;
  });
  const tabRule = phone.map(b => (b.match(/\.tabsbutton\{[^}]*\}/) || [''])[0]).filter(Boolean)[0] || '';
  ok(!!tabRule, 'a phone-width rule restyles the tab buttons');
  ok(/flex:11(0|0px|auto)?[;}]/.test(tabRule) || /flex-shrink:1/.test(tabRule), 'so they may shrink to share the strip');
  ok(/min-width:0/.test(tabRule), 'below their desktop minimum width');
  ok(/letter-spacing:\.0\d+em|letter-spacing:0/.test(tabRule), 'with tighter letter-spacing so the labels still fit');
}

// ---------------------------------------------------------------- //
section('The Division inbox says when it could not load');
// ---------------------------------------------------------------- //
{
  const b = divDecideBoot();
  b.data.inboxLoaded = false;
  const p = boot(b);
  p.api.run("setDivTab('inbox')");
  ok(/Loading inbox/.test(p.html()) && p.count('divisionInboxV1') === 1, 'the inbox starts loading');
  p.last('divisionInboxV1').fail({ message: 'Form responses could not be read.' });
  const html = p.html();
  ok(!/Loading inbox/.test(html) && /could not load/i.test(html) && /could not be read/.test(html),
     'a failure is said, not left as "Loading inbox"');
  ok(p.count('divisionInboxV1') === 1, 'and it does not quietly retry in a loop');
  p.api.run(onclickFor(html, /Try again/));
  ok(p.count('divisionInboxV1') === 2, 'Try again asks once more');
}

// ---------------------------------------------------------------- //
section('Assignment says it is saving and keeps the pick on failure');
// ---------------------------------------------------------------- //
{
  const P = { name: 'Sam Ledger', level: 'EMT', levelKey: 'emt', phase: '', fto: '', shift: 'A', needs: 'no training officer is named',
              forms: [], freshness: [], detailLoaded: true, clearance: {} };
  const p = boot({ version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 1, closedCount: 0, queue: [], queueCount: 0, people: [P],
            incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false, inboxLoaded: true,
            formWaiting: { waiting: 0, list: [] }, duplicateSubs: [], officers: [{ name: 'Dana Whitlock' }] },
    error: '', errorCode: '' });
  p.api.S.ctx = p.api.BOOT.data.people[0]; p.api.S.screen = 'person'; p.api.render();
  p.node('asg-fto').value = 'Dana Whitlock';
  p.api.run(onclickFor(p.html(), /Save assignment/));
  ok(p.count('assignFtoV1') === 1, 'Save assignment goes to the server');
  ok(p.nodes['asg-go'].disabled === true && /Saving/.test(p.nodes['asg-go'].textContent), 'with the button busy');
  p.api.run(onclickFor(p.html(), /Save assignment/));
  ok(p.count('assignFtoV1') === 1, 'and a second tap does not send it twice');
  p.last('assignFtoV1').fail({ message: 'Dana Whitlock is not on the active roster.' });
  ok(p.api.S.screen === 'person' && p.nodes['asg-fto'].value === 'Dana Whitlock' && p.nodes['asg-go'].disabled === false,
     'a failure keeps the sheet, the pick and a usable button');
  ok(!p.alerts.some(a => /assigned/i.test(a) && !/not/.test(a)), 'and claims nothing');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
