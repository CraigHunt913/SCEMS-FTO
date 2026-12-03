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
  const win = { opened: 0, scrollTo() {}, open() { win.opened++; return null; } };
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
  return { api, nodes, alerts, calls, win, html: () => nodes.view.innerHTML, node: id => doc.getElementById(id),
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
  ok(/End-of-shift evaluation/.test(p.html()) && !/Loading forms/.test(p.html()), 'and Alex\'s sheet fills when that one arrives');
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
                      since: '2 days ago', requestId: 'QR-1', hoursLeft: 30, clockPct: 40,
                      // What the server's gate read (rule G): READY FOR VALIDATION.
                      readiness: 'READY FOR VALIDATION', signoff: '', matrixRow: true, gateReady: true }],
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
// The stale messages are matched as the server words them, case and all. The
// ordinary write failure "Could not open or create 21 SKILL SIGN-OFF LOG" has
// "not open" in it in lower case: it is not a stale row, nothing about the
// queue changed, and the person's typed reason must stay (review U2).
[['approve()', 'approveSignoffV1', 'ap', 'Approve sign-off'],
 ['returnSkill()', 'returnSignoffV1', 'ret', 'Return for more evidence']].forEach(function (c) {
  const msg = 'Could not open or create 21 SKILL SIGN-OFF LOG, so nothing was written. ' +
              'A decision with nowhere permanent to live is worse than none.';
  const p = boot(divDecideBoot());
  p.api.run(onclickFor(p.html(), /^Decide$/));
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run(c[0]);
  p.last(c[1]).fail({ message: msg });
  ok(p.alerts.some(a => a.indexOf('Could not open or create') === 0), c[1] + ': "Could not open or create…" is shown');
  ok(!p.alerts.some(a => /reload/i.test(a)), c[1] + ': and is not called a stale row (no "the desk will now reload")');
  ok(p.api.S.screen === 'signoff' && p.count('refreshV1') === 0, c[1] + ': the decision screen stays');
  ok(p.nodes.why.value === 'Evidence meets the bar on separate days.', c[1] + ': with the typed reason');
  ok(p.nodes[c[2]].disabled === false && p.nodes[c[2]].textContent === c[3], c[1] + ': and a usable button');
});
{
  // Every stale refusal the server words (portal/91_Record.gs), and near misses.
  const p = boot(divDecideBoot());
  const stale = [
    'That row is RECORDED, not OPEN. Nothing was written.',
    'That row is blank, not OPEN. Nothing was written.',
    'A decision is already on that row (Return for more evidence). Nothing was written. Reload — if it is still open in the tracker, finish or clear it there.',
    'Request SVQ-20260818-7 already has a permanent sign-off on 21 SKILL SIGN-OFF LOG (SD-P-1). Nothing was written. Reload to see the queue as it is now.',
    'That is not the row you were looking at any more — the queue moved underneath you. Nothing was written. Reload and try again.',
    'That skill is already SIGNED OFF on the matrix. Nothing was written.',
    // As they may arrive through google.script.run, with the error's type in
    // front (review2 UI finding 4: no check exercised the prefix strip).
    'Exception: That row is RECORDED, not OPEN. Nothing was written.',
    'Error: A decision is already on that row (Approve sign-off). Nothing was written. Reload — if it is still open in the tracker, finish or clear it there.'];
  const notStale = [
    'Could not open or create 21 SKILL SIGN-OFF LOG, so nothing was written. A decision with nowhere permanent to live is worse than none.',
    'Exception: Could not open or create 21 SKILL SIGN-OFF LOG, so nothing was written. A decision with nowhere permanent to live is worse than none.',
    'Could not open or create PORTAL COACHING. Nothing was written.',
    'That row is recorded, not open. Nothing was written.',
    'The queue is missing RECORD STATUS. Nothing was written. Fix the header row in the tracker first.',
    'Approve needs the evidence on the matrix or a typed [THRESHOLD OVERRIDE].'];
  ok(stale.every(m => p.api.run('staleRefusal_(' + JSON.stringify(m) + ')') === true),
     'each stale-row refusal the server sends is recognised');
  ok(notStale.every(m => p.api.run('staleRefusal_(' + JSON.stringify(m) + ')') === false),
     'an ordinary write failure, or the same words in another case, is not');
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

// ---------------------------------------------------------------- //
section('A refresh that fails after a stale refusal is said, with Try again');
// ---------------------------------------------------------------- //
{
  const p = boot(divDecideBoot());
  p.api.run(onclickFor(p.html(), /^Decide$/));
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run('approve()');
  p.last('approveSignoffV1').fail({ message: 'That row is RECORDED, not OPEN. Nothing was written.' });
  ok(/Refreshing/.test(p.html()) && p.count('refreshV1') === 1, 'the stale refusal starts a refresh');
  const alertsBefore = p.alerts.length;
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  const html = p.html();
  ok(!/Refreshing/.test(html), 'a failed refresh does not leave "Refreshing…" up');
  ok(/could not refresh/i.test(html) && /Service unavailable/.test(html), 'it says the refresh failed, and why');
  ok(onclickFor(html, /^Try again$/) === 'startLine()', 'with a Try again that opens the desk afresh');
  ok(!/saved/i.test(html) && !p.alerts.slice(alertsBefore).some(a => /saved/i.test(a)),
     'and claims nothing was saved - after a refusal nothing was');
  p.api.run(onclickFor(html, /^Try again$/));
  ok(p.count('refreshV1') === 2, 'Try again reads the desk again');
  const fresh = divDecideBoot();
  fresh.data.queue = []; fresh.data.queueCount = 0;
  p.last('refreshV1').ok({ viewer: fresh.viewer, data: fresh.data, mode: 'LIVE', error: '', errorCode: '' });
  ok(p.api.S.screen === 'main' && /Division desk/.test(p.html()) && /Nothing waiting/.test(p.html()),
     'and shows it as it is now');
}

// ---------------------------------------------------------------- //
section('Menu tools say Working, restore on failure, and run once per double tap');
// ---------------------------------------------------------------- //
function menuRow(text) {
  const m = { textContent: text };
  return { m: m, disabled: false, querySelector: sel => (sel === '.m' ? m : null) };
}
[['refreshQueue', 'refreshValidationQueueV1', 'READY skills missing from OPEN'],
 ['syncMatrixEvidence', 'syncMatrixFromEvidenceV1', 'Logged skills stuck IN PROGRESS']].forEach(function (c) {
  const b = divDecideBoot();
  const p = boot(b);
  p.api.run("setDivTab('menu')");
  ok(new RegExp(c[0] + '\\(this\\)').test(p.html()), c[0] + ': the tool is on the Menu tab');
  const row = menuRow(c[2]);
  p.api.run(c[0] + '(this)', row);
  p.api.run(c[0] + '(this)', row);                // the second tap of a double tap
  ok(p.count(c[1]) === 1, c[0] + ': a double tap runs it once');
  ok(row.disabled === true && /Working/.test(row.m.textContent), c[0] + ': the row says Working while it runs');
  ok(!p.alerts.length, c[0] + ': nothing is reported before the server answers');
  p.last(c[1]).fail({ message: 'The sign-off queue tab could not be opened.' });
  ok(p.alerts.some(a => /could not be opened/.test(a)), c[0] + ': a failure is shown');
  ok(row.disabled === false && row.m.textContent === c[2], c[0] + ': and the row is restored');
  p.api.run(c[0] + '(this)', row);
  ok(p.count(c[1]) === 2, c[0] + ': so it can be run again');
  p.last(c[1]).ok({ message: 'Done: 2 rows.' });
  ok(p.count('refreshV1') === 1, c[0] + ': success refreshes the desk');
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  const html = p.html();
  ok(!/Working/.test(html) && /could not refresh/i.test(html) && onclickFor(html, /^Try again$/) === 'startLine()',
     c[0] + ': a failed refresh after it does not leave the tool on "Working…"; it says so, with Try again');
  p.api.run('startLine()');
  p.last('refreshV1').ok({ viewer: b.viewer, data: divDecideBoot().data, mode: 'LIVE', error: '', errorCode: '' });
  p.api.run("setDivTab('menu')");
  ok(new RegExp(c[0] + '\\(this\\)').test(p.html()) && !/Working/.test(p.html()), c[0] + ': Try again brings the menu back, usable');
});

// ---------------------------------------------------------------- //
section('Clearing a form response says Saving and keeps the reason on failure');
// ---------------------------------------------------------------- //
{
  const b = divDecideBoot();
  b.data.formWaiting = { waiting: 1, skillsWaiting: 1,
    list: [{ kind: 'skills', trainee: 'Jamie Rivers', when: 'Tue Aug 18 2026', tab: 'Form Responses 21', row: 9 }] };
  const p = boot(b);
  p.api.run('openFormWait(0)');
  ok(p.api.S.screen === 'formWait' && p.count('formResponseDetailV1') === 1, 'the waiting response opens');
  p.last('formResponseDetailV1').ok({ kind: 'skills', trainee: 'Jamie Rivers', when: 'Tue Aug 18 2026', tab: 'Form Responses 21',
    row: 9, fields: [{ label: 'Skill', value: 'Intubation' }], note: 'Waiting on tracker ingest.', inLog: false });
  const html = p.html();
  ok(/id="fw-go"/.test(html) && /formReviewWhy/.test(html), 'with a reason box and Clear');
  p.node('formReviewWhy').value = 'Duplicate of the response filed the same shift.';
  p.api.run(onclickFor(html, /Clear from Waiting on you/));
  p.api.run(onclickFor(html, /Clear from Waiting on you/));   // a double tap
  ok(p.count('reviewFormResponseV1') === 1, 'a double tap clears it once');
  ok(p.nodes['fw-go'].disabled === true && /Saving/.test(p.nodes['fw-go'].textContent), 'the button says Saving while it goes');
  ok(!p.alerts.length && p.count('refreshV1') === 0, 'nothing is reported until the server answers');
  p.last('reviewFormResponseV1').fail({ message: 'Could not open or create PORTAL FORM REVIEWS. Nothing was written.' });
  ok(p.alerts.some(a => /Nothing was written/.test(a)), 'a failure is shown');
  ok(p.api.S.screen === 'formWait' && p.nodes.formReviewWhy.value === 'Duplicate of the response filed the same shift.',
     'the screen and the typed reason stay');
  ok(p.nodes['fw-go'].disabled === false && p.nodes['fw-go'].textContent === 'Clear from Waiting on you',
     'and the button is restored');
  ok(!p.alerts.some(a => /^Cleared/.test(a)), 'and claims nothing');
  p.api.run(onclickFor(html, /Clear from Waiting on you/));
  ok(p.count('reviewFormResponseV1') === 2, 'it can be tried again');
  const call = p.last('reviewFormResponseV1');
  ok(call.args[0] === 'Form Responses 21' && call.args[1] === 9 && /Duplicate/.test(call.args[2]), 'for the same row, with the reason');
  call.ok({ message: 'Cleared from Waiting on you.' });
  ok(p.count('refreshV1') === 1, 'success refreshes the desk');
}

// ---------------------------------------------------------------- //
section('The printable report is asked for once per double tap');
// ---------------------------------------------------------------- //
{
  const p = boot(divDecideBoot());
  p.api.run("openTraineeReport('Jamie Rivers')");
  p.api.run("openTraineeReport('Jamie Rivers')");
  ok(p.count('traineeReportHtmlV1') === 1, 'a double tap asks the server for one report');
  p.last('traineeReportHtmlV1').ok('<html><body>report</body></html>');
  ok(p.win.opened === 1, 'and opens one window for it');
  p.api.run("openTraineeReport('Jamie Rivers')");
  ok(p.count('traineeReportHtmlV1') === 2, 'a later tap asks again');
  p.last('traineeReportHtmlV1').fail({ message: 'The report could not be built.' });
  ok(p.alerts.some(a => /could not be built/.test(a)), 'a failure is shown');
  p.api.run("openTraineeReport('Jamie Rivers')");
  ok(p.count('traineeReportHtmlV1') === 3, 'and does not leave the report stuck');
}

// ---------------------------------------------------------------- //
section('A filed coaching note is not left on the sheet to be filed again');
// ---------------------------------------------------------------- //
/* The browser re-creates the textarea from the markup on every paint; this
   fake DOM does not, so copy the painted text into it the way the browser would. */
function textareaFromHtml(p, id) {
  const m = p.html().match(new RegExp('<textarea id="' + id + '"[^>]*>([\\s\\S]*?)</textarea>'));
  p.node(id).value = m ? unescapeHtml(m[1]) : '';
  return p.node(id).value;
}
{
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.last('personDetailV1').ok(detailFor('Jamie Rivers'));
  textareaFromHtml(p, 'coach-note');
  p.nodes['coach-note'].value = 'Lead the radio report with the vitals, then the story.';
  p.api.run('syncCoachBtn()');
  ok(p.nodes['coach-go'].disabled === false, 'a typed note enables File coaching');
  p.api.run("submitCoaching('Jamie Rivers')");
  ok(p.count('createCoachingV1') === 1 && /Saving/.test(p.nodes['coach-go'].textContent), 'it is sent, and says Saving');
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  ok(!p.api.BOOT.data.trainees[0].coachDraft, 'once it is filed the draft is gone from the trainee list');
  ok(!(p.api.S.ctx && p.api.S.ctx.coachDraft), 'and from the open sheet');
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  p.api.run('openTrainee(0)');                    // the old list is still in memory
  ok(textareaFromHtml(p, 'coach-note') === '', 'reopening the trainee does not pre-fill the note already filed');
  p.api.run('syncCoachBtn()');
  ok(p.nodes['coach-go'].disabled === true, 'and File coaching stays off until something new is typed');
}
{
  // A failed filing keeps the draft (the existing promise) - only success clears it.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.last('personDetailV1').ok(detailFor('Jamie Rivers'));
  p.nodes['coach-note'].value = 'Lead the radio report with the vitals, then the story.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').fail({ message: 'Could not open or create PORTAL COACHING. Nothing was written.' });
  ok(p.api.BOOT.data.trainees[0].coachDraft === 'Lead the radio report with the vitals, then the story.',
     'a failed filing keeps the draft');
}

// ---------------------------------------------------------------- //
section('A failed refresh takes over only if nothing newer has started');
// ---------------------------------------------------------------- //
/* After a write or menu tool succeeds, the refresh is still in flight and the
   old desk stays usable. If the person starts something else in that window
   and the refresh then fails, the failure must not wipe out what they are
   doing (review2 UI finding 2). */
function divPersonBoot() {
  const P = { name: 'Sam Ledger', level: 'EMT', levelKey: 'emt', phase: 'Phase 1', fto: 'Dana Whitlock', shift: 'A',
              dayInPhase: 4, nextPhase: 'Phase 2', canAdvance: true, releaseReady: false, phase4: false,
              clearance: {}, needs: '', forms: [], freshness: [], detailLoaded: true };
  const b = divDecideBoot();
  b.data.people = [P]; b.data.officers = [{ name: 'Dana Whitlock' }];
  return b;
}
function failSafely(call, err) {
  try { call.fail(err); return ''; } catch (e) { return String((e && e.message) || e); }
}
{
  // The reviewer's probe P2: a refresh fails while an advance is in flight.
  const p = boot(divPersonBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done: 2 rows.' });
  const pending = p.last('refreshV1');               // still in flight
  p.api.run('openPerson(0)');
  p.api.run('openAdvance()');
  ok(p.api.S.screen === 'advance', 'the person opens Advance while the desk is still refreshing');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('syncLifeBtns("adv")');
  p.api.run('submitAdvance()');
  ok(p.count('advanceTraineePhaseV1') === 1 && p.api.S.busy === true, 'and sends it');
  const alertsBefore = p.alerts.length;
  const thrown1 = failSafely(pending, { message: 'Service unavailable' });
  ok(!thrown1, 'the refresh failure handler does not throw');
  ok(p.api.S.screen === 'advance' && p.api.S.ctx && p.api.S.ctx.name === 'Sam Ledger',
     'the failed refresh does not take over the screen or drop the context of the write in flight');
  ok(p.api.S.busy === true, 'nor clear busy while that write is still in flight');
  ok(p.alerts.slice(alertsBefore).some(a => /could not (be )?refresh/i.test(a) && /Service unavailable/.test(a)),
     'it says the refresh failed, without replacing the screen');
  const thrown2 = failSafely(p.last('advanceTraineePhaseV1'),
    { message: 'Sam Ledger has 2 open findings. Nothing was written.' });
  ok(!thrown2, 'the advance failure handler does not throw (it read S.ctx.nextPhase after the context was gone)');
  ok(p.alerts.some(a => /open findings/.test(a)), 'and the server\'s refusal is shown');
  ok(p.api.S.screen === 'advance' && p.nodes['adv-why'].value === 'All Phase 1 evaluations at standard.',
     'the advance screen and the typed reason stay');
  ok(p.nodes['adv-go'].textContent === 'Advance to Phase 2' && p.nodes['adv-go'].disabled === false && !p.api.S.busy,
     'and the button is usable again, with its label');
}
{
  // Its context is captured when it is sent: the label comes back right even
  // if the screen's context has moved on by the time the refusal arrives.
  const p = boot(divPersonBoot());
  p.api.run('openPerson(0)');
  p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  p.api.S.ctx = null;
  const thrown = failSafely(p.last('advanceTraineePhaseV1'), { message: 'Refused. Nothing was written.' });
  ok(!thrown && p.alerts.some(a => /Refused/.test(a)) && p.nodes['adv-go'].textContent === 'Advance to Phase 2',
     'a refused advance does not read S.ctx later (null-safe), and still shows the refusal');
}
{
  // Navigation alone: the person has moved to another screen.
  const p = boot(divPersonBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)');
  failSafely(pending, { message: 'Service unavailable' });
  ok(p.api.S.screen === 'person' && p.api.S.ctx && p.api.S.ctx.name === 'Sam Ledger' && /Advance to Phase 2/.test(p.html()),
     'after the person has moved to another screen, a failed refresh leaves that screen and its context alone');
  ok(p.alerts.some(a => /could not (be )?refresh/i.test(a)), 'and says the refresh failed');
}
{
  // A newer refresh has started: the older failure says nothing; the newer one decides.
  const p = boot(divPersonBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const older = p.last('refreshV1');
  p.api.run('syncMatrixEvidence(null)');
  p.last('syncMatrixFromEvidenceV1').ok({ message: 'Done.' });
  const newer = p.last('refreshV1');
  ok(newer !== older, 'a second tool asks for its own refresh');
  const alertsBefore = p.alerts.length;
  failSafely(older, { message: 'Service unavailable' });
  ok(p.api.S.screen === 'main' && !p.alerts.slice(alertsBefore).some(a => /refresh/i.test(a)),
     'the older refresh failing neither takes over nor speaks - a newer one is on its way');
  const fresh = divPersonBoot();
  newer.ok({ viewer: fresh.viewer, data: fresh.data, mode: 'LIVE', error: '', errorCode: '' });
  ok(p.api.S.screen === 'main' && /Division desk/.test(p.html()), 'and the newer answer shows the desk');
}
{
  // The same screen, but a different context: the person went somewhere and
  // came back (review3 UI finding 5 - no check covered the S.ctx guard). An
  // FTO files coaching, goes Back to Tonight, opens another trainee and goes
  // back; then the refresh after the coaching fails.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.last('personDetailV1').ok(detailFor('Jamie Rivers'));
  p.nodes['coach-note'].value = 'Lead the radio report with the vitals, then the story.';
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  const pending = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  p.api.run('openTrainee(1)');
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  ok(p.api.S.screen === 'main' && p.api.S.ctx && p.api.S.ctx.name === 'Alex Bramble',
     'the person is back on Tonight, having opened another trainee since');
  const alertsBefore = p.alerts.length;
  failSafely(pending, { message: 'Service unavailable' });
  ok(p.api.S.screen === 'main' && !/could not refresh/i.test(p.html()) &&
     p.alerts.slice(alertsBefore).some(a => /could not (be )?refresh/i.test(a)),
     'a changed context on the same screen counts as moving on: the failure is said, the screen is not taken');
  ok(p.api.S.stale === true, 'and the page is marked stale');
}
{
  // A write started (and failed) on the same screen after the refresh was asked for.
  const p = boot(divPersonBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('syncMatrixEvidence(null)');
  p.last('syncMatrixFromEvidenceV1').fail({ message: 'The matrix could not be opened.' });
  failSafely(pending, { message: 'Service unavailable' });
  ok(p.api.S.screen === 'main' && !/could not refresh/i.test(p.html()),
     'a write started since the refresh was asked for keeps the screen');
  ok(p.alerts.some(a => /could not (be )?refresh/i.test(a)), 'and the refresh failure is still said');
}
{
  // A refresh asked for while a write is already in flight (S.busy) never
  // takes the screen from under that write.
  const p = boot(divPersonBoot());
  p.api.run('openPerson(0)');
  p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  p.api.run('reload()');
  failSafely(p.last('refreshV1'), { message: 'Service unavailable' });
  ok(p.api.S.screen === 'advance' && p.api.S.busy === true && p.api.S.ctx && p.api.S.ctx.name === 'Sam Ledger',
     'a refresh that fails while a write is in flight leaves the write\'s screen, context and busy state alone');
}
{
  // Nothing newer: the failure still takes over, as before.
  const p = boot(divPersonBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  failSafely(p.last('refreshV1'), { message: 'Service unavailable' });
  ok(p.api.S.screen === 'refreshFailed' && /could not refresh/i.test(p.html()) && !p.api.S.busy && p.api.S.ctx === null,
     'with nothing newer started, a failed refresh replaces the out-of-date screen with "Could not refresh"');
}
{
  // The two detail loaders capture their context too.
  const b = divDecideBoot();
  b.data.formWaiting = { waiting: 1, skillsWaiting: 1,
    list: [{ kind: 'skills', trainee: 'Jamie Rivers', when: 'Tue Aug 18 2026', tab: 'Form Responses 21', row: 9 }] };
  b.data.duplicateSubs = [{ trainee: 'Jamie Rivers', tab: '02 FTO SHIFT EVAL RAW', dupKey: 'k1', when: 'Aug 18', count: 2 }];
  const p = boot(b);
  p.api.run('openFormWait(0)');
  const fw = p.last('formResponseDetailV1');
  p.api.S.ctx = null;
  ok(!failSafely(fw, { message: 'gone' }), 'a form response detail failure does not throw when the context is gone');
  p.api.run('openSettle(0)');
  const st = p.last('duplicatePairDetailV1');
  p.api.S.ctx = null;
  ok(!failSafely(st, { message: 'gone' }), 'nor does a duplicate pair detail failure');
}

// ---------------------------------------------------------------- //
section('After a write that succeeded, a failed refresh says the change was saved');
// ---------------------------------------------------------------- //
/* "Got it" and "Record it" show no message of their own, and approve/return
   show one only if the server sends text. A failed refresh after them used to
   say "the message you saw just before this still says what happened" when no
   message was shown (review2 UI finding 3). Those silent saves now say so; the
   stale-refusal path stays neutral (tested above). Callers that showed the
   server's own message keep the neutral wording: that message says what
   happened, and it may be "Nothing added" (review3 UI finding 3). */
const SAVED = /saved/i, REREAD_ONLY = /only the re-read/i;
function refreshFailsAfter(p, label) {
  const html = p.html();
  ok(p.api.S.screen === 'refreshFailed' && /could not refresh/i.test(html), label + ': the failed refresh is said');
  ok(SAVED.test(html) && REREAD_ONLY.test(html), label + ': and that the change was saved - only the re-read failed');
}
function refreshFailsAfterMessage(p, label) {
  const html = p.html();
  ok(p.api.S.screen === 'refreshFailed' && /could not refresh/i.test(html), label + ': the failed refresh is said');
  ok(!SAVED.test(html) && /message you saw just before this still says what happened/i.test(html),
     label + ': and points to the message it showed, with no "saved" claim of its own');
}
{
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  ok(!p.alerts.length, 'Got it: no message of its own');
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  refreshFailsAfter(p, 'Got it');
}
{
  const P = { name: 'Sam Ledger', level: 'EMT', levelKey: 'emt', phase: 'Phase 1', fto: '', shift: 'A',
              dayInPhase: 4, nextPhase: 'Phase 2', canAdvance: true, releaseReady: false, phase4: false,
              clearance: {}, needs: 'no training officer is named', forms: [], freshness: [], detailLoaded: true };
  const b = divDecideBoot(); b.data.people = [P];
  const p = boot(b);
  p.api.run('openPerson(0)');
  p.api.run(onclickFor(p.html(), /I have seen this/));
  p.node('ackwhy').value = 'Assigning an FTO at the Monday meeting.';
  p.api.run('sendAck()');
  p.last('acknowledgeFindingV1').ok({ until: 'Mon Aug 24 2026', days: 7 });
  ok(!p.alerts.length, 'Record it: no message of its own');
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  refreshFailsAfter(p, 'Record it');
}
[['approve()', 'approveSignoffV1'], ['returnSkill()', 'returnSignoffV1']].forEach(function (c) {
  const p = boot(divDecideBoot());
  p.api.run(onclickFor(p.html(), /^Decide$/));
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run(c[0]);
  p.last(c[1]).ok('');                             // the server sent no text
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  refreshFailsAfter(p, c[1] + ' with no message');
});
{
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.last('personDetailV1').ok(detailFor('Jamie Rivers'));
  p.nodes['coach-note'].value = 'Lead the radio report with the vitals, then the story.';
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  refreshFailsAfterMessage(p, 'File coaching');
}
{
  const p = boot(divPersonBoot());
  p.api.run('openPerson(0)');
  p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  refreshFailsAfterMessage(p, 'Advance');
}
{
  const p = boot(divDecideBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done: 2 rows.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  refreshFailsAfterMessage(p, 'A menu tool');
}
{
  const p = boot(traineeBoot('STAGING'));
  p.api.run(onclickFor(p.html(), /^File it$/));
  p.nodes.q2.value = 'Radio report timing.';
  p.api.run('sendReflection()');
  p.last('submitReflectionV1').ok({ ref: 'RF-7' });
  p.api.run(onclickFor(p.html(), /Back to my record/));
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  refreshFailsAfter(p, 'Back to my record after a filed reflection');
}
{
  // When the failure only alerts (the person has moved on), it still says so.
  const p = boot(traineeBoot('STAGING'));
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const pending = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /^File it$/));  // the old screen is still usable
  pending.fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'reflect' && p.alerts.some(a => /could not be refreshed/i.test(a) && SAVED.test(a) && REREAD_ONLY.test(a)),
     'a failed refresh that leaves the screen alone still says the change was saved');
}
{
  // A plain re-read that is not after a write makes no claim.
  const p = boot(divDecideBoot());
  p.api.run('reload()');
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'refreshFailed' && !SAVED.test(p.html()), 'a re-read not after a write claims nothing was saved');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
