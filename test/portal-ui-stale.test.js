// Field Training page — a screen that may be out of date.
//
// review3 UI findings, against the real portal/Index.html with a fake DOM and
// a recording google.script.run whose calls the test answers (or fails):
//
//   1  After a refresh fails and the page only alerts (the person had moved
//      on), the out-of-date screen stayed up with its write buttons working:
//      a person sheet read before an advance offered "Advance to Phase 2"
//      again, and a menu tool's row stayed on "Working…". The page is now
//      marked stale: writes are refused, and go to "Could not refresh", until
//      the desk has been read again.
//
//   node test/portal-ui-stale.test.js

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
           notice: () => (nodes.notice ? nodes.notice.innerHTML : ''),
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
function menuRow(text) {
  const m = { textContent: text };
  return { m: m, disabled: false, querySelector: sel => (sel === '.m' ? m : null) };
}

/* Invented people only. */
function divBoot() {
  const P = { name: 'Sam Ledger', level: 'EMT', levelKey: 'emt', phase: 'Phase 1', fto: 'Dana Whitlock', shift: 'A',
              status: 'Active', dayInPhase: 4, nextPhase: 'Phase 2', canAdvance: true, releaseReady: false,
              phase4: false, clearance: {}, needs: '', forms: [], freshness: [], detailLoaded: true };
  return { version: 'portal-test', mode: 'LIVE',
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 1, closedCount: 0, queueCount: 1,
            queue: [{ row: 5, trainee: 'Jamie Rivers', skill: 'Intubation', evidence: '4 of 4 successful',
                      since: '2 days ago', requestId: 'QR-1', hoursLeft: 30, clockPct: 40 }],
            people: [P], incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false,
            inboxLoaded: true, formWaiting: { waiting: 0, list: [] }, duplicateSubs: [],
            officers: [{ name: 'Dana Whitlock' }] },
    mayWrite: true, error: '', errorCode: '' };
}
function refreshed(b) {
  return { viewer: b.viewer, data: b.data, mode: b.mode, mayWrite: true, error: '', errorCode: '' };
}
function traineeBoot() {
  return { version: 'portal-test', mode: 'STAGING', mayWrite: true,
    viewer: { email: 'jamie@example.org', role: 'TRAINEE', name: 'Jamie Rivers', ok: true, why: '' },
    data: { name: 'Jamie Rivers', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 2', dayInPhase: 12,
            evalCount: 3, evalAvg: 3.8, signed: 1, forms: [], skills: [], freshness: [],
            nextMoves: [{ title: 'Coaching from Dana Whitlock', blurb: 'Lead the radio report with the vitals.',
                          urgency: 'soon', action: 'ack', row: 7 },
                        { title: 'Your reflection is due', blurb: 'Last one was 8 days ago.', urgency: 'due',
                          action: 'reflect' }],
            coaching: [] },
    error: '', errorCode: '' };
}
/* An advance that succeeds, then Back on the Advance form that is still up
   (its Back button is S.screen='person';render()), then the refresh fails. */
function advancedThenBackThenRefreshFails(p) {
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('syncLifeBtns("adv")');
  p.api.run('submitAdvance()');
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  const pending = p.last('refreshV1');
  p.api.run("S.screen='person';render()");
  pending.fail({ message: 'Service unavailable' });
}

// ---------------------------------------------------------------- //
section('review3 UI 1  After an alert-only refresh failure the page is stale and refuses writes');
// ---------------------------------------------------------------- //
{
  // The reviewer's probe2: the stale person sheet still offers "Advance to Phase 2".
  const p = boot(divBoot());
  advancedThenBackThenRefreshFails(p);
  ok(p.api.S.screen === 'person' && p.alerts.some(a => /could not (be )?refresh/i.test(a)),
     'the failed refresh leaves the person sheet up and says so (the person had moved on)');
  ok(p.api.S.stale === true, 'the page is marked stale');
  ok(/out of date/i.test(p.notice()) && /Read the desk again/.test(p.notice()),
     'and says so at the top of the screen, with a way to read the desk again');
  p.api.run('openAdvance()');
  p.node('adv-why').value = 'Second advance from a stale sheet.';
  p.api.run('syncLifeBtns("adv")');
  p.api.run('submitAdvance()');
  ok(p.count('advanceTraineePhaseV1') === 1, 'a second advance from the stale sheet is not sent');
  ok(p.api.S.screen === 'refreshFailed' && /could not refresh/i.test(p.html()),
     'it goes to "Could not refresh" instead');
  ok(/nothing was sent/i.test(p.html()) && !/saved/i.test(p.html()),
     'which says nothing was sent, and claims nothing was saved');
  ok(onclickFor(p.html(), /^Try again$/) === 'startLine()', 'with Try again');
}
{
  // The reviewer's probe3: tool 1 succeeds, tool 2 fails, then tool 1's refresh fails.
  const p = boot(divBoot());
  p.api.run("setDivTab('menu')");
  const r1 = menuRow('READY skills missing from OPEN'), r2 = menuRow('Logged skills stuck IN PROGRESS');
  p.api.run('refreshQueue(this)', r1);
  p.last('refreshValidationQueueV1').ok({ message: 'Added 1 OPEN row from the matrix.' });
  const pending = p.last('refreshV1');
  ok(r1.disabled === false && r1.m.textContent === 'READY skills missing from OPEN',
     'a menu tool that succeeded puts its row back at once, not on the re-render');
  p.api.run('syncMatrixEvidence(this)', r2);
  p.last('syncMatrixFromEvidenceV1').fail({ message: 'The matrix could not be opened.' });
  pending.fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'main' && p.api.S.stale === true, 'the refresh failure only alerts, and marks the page stale');
  ok(r1.disabled === false && !/Working/.test(r1.m.textContent) && r2.disabled === false,
     'no menu row is left disabled on "Working…"');
  p.api.run('refreshQueue(this)', r1);
  ok(p.count('refreshValidationQueueV1') === 1 && p.api.S.screen === 'refreshFailed',
     'pressing the tool again on the stale desk sends nothing and goes to "Could not refresh"');
}
{
  // Every kind of write is held while stale, not just the two above.
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const pending = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /^File it$/));
  pending.fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'reflect' && p.api.S.stale === true, 'a trainee who moved on: alert only, page stale');
  p.nodes.q2.value = 'Radio report timing.';
  p.api.run('sendReflection()');
  ok(p.count('submitReflectionV1') === 0 && p.api.S.screen === 'refreshFailed',
     'a reflection is not filed from a stale page either');
}
{
  // Reading the desk again clears it, and writes work again.
  const p = boot(divBoot());
  advancedThenBackThenRefreshFails(p);
  const again = onclickFor(p.notice(), /Read the desk again/);
  ok(again === 'startLine()', 'the notice\'s button reads the desk afresh');
  p.api.run(again);
  const b = divBoot(); b.data.people[0].phase = 'Phase 2'; b.data.people[0].nextPhase = 'Phase 3';
  p.last('refreshV1').ok(refreshed(b));
  ok(p.api.S.stale === false && p.api.S.screen === 'main' && !/out of date/i.test(p.notice()),
     'a successful read clears the stale mark and the notice');
  p.api.run('openPerson(0)');
  ok(/Advance to Phase 3/.test(p.html()), 'the sheet now shows the record as it is');
  p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 2 evaluations at standard.';
  p.api.run('submitAdvance()');
  ok(p.count('advanceTraineePhaseV1') === 2, 'and an advance from it is sent');
}
{
  // A refresh that fails while a write is in flight marks the page stale; the
  // write's own successful refresh clears it.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  pending.fail({ message: 'Service unavailable' });
  ok(p.api.S.stale === true && p.api.S.busy === true, 'a failure during a write in flight marks the page stale');
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  p.last('refreshV1').ok(refreshed(divBoot()));
  ok(p.api.S.stale === false && p.api.S.screen === 'main', 'and the write\'s successful refresh clears it');
}
{
  // The page is not marked stale by a refresh that takes the screen over, or one that succeeds.
  const p = boot(divBoot());
  p.api.run('reload()');
  p.last('refreshV1').ok(refreshed(divBoot()));
  ok(!p.api.S.stale && !/out of date/i.test(p.notice()), 'a refresh that succeeds leaves nothing stale');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  ok(p.count('advanceTraineePhaseV1') === 1, 'and writes go through');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
