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
  const form = p.html();
  p.api.run('submitAdvance()');
  ok(p.count('advanceTraineePhaseV1') === 1, 'a second advance from the stale sheet is not sent');
  // review4 UI 1 (changed): this used to go to "Could not refresh", throwing the typed reason away.
  ok(p.api.S.screen === 'advance' && p.html() === form && p.nodes['adv-why'].value === 'Second advance from a stale sheet.',
     'the Advance form stays, with the reason typed on it (it no longer goes to "Could not refresh")');
  ok(/not sent/i.test(p.notice()) && /what you typed is still here/i.test(p.notice()) && !/saved/i.test(p.notice()),
     'the note at the top says it was not sent and the typing is kept, and claims nothing was saved');
  ok(onclickFor(p.notice(), /^Read the desk again$/) === 'readDeskAgain()', 'with Read the desk again');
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
  ok(p.count('refreshValidationQueueV1') === 1 && p.api.S.screen === 'main' && /not sent/i.test(p.notice()) &&
     r1.disabled === false && r1.m.textContent === 'READY skills missing from OPEN',
     'pressing the tool again on the stale desk sends nothing; the desk stays and the note says it was not sent');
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
  ok(p.count('submitReflectionV1') === 0 && p.api.S.screen === 'reflect' && p.nodes.q2.value === 'Radio report timing.',
     'a reflection is not filed from a stale page either, and stays on screen as typed');
}
{
  // Reading the desk again clears it, and writes work again.
  const p = boot(divBoot());
  advancedThenBackThenRefreshFails(p);
  const again = onclickFor(p.notice(), /Read the desk again/);
  // review4 UI 1 (changed): the button used to be startLine(), which painted over the screen.
  ok(again === 'readDeskAgain()', 'the notice\'s button reads the desk again underneath');
  const sheet = p.html();
  p.api.run(again);
  ok(p.html() === sheet && p.api.S.screen === 'person', 'reading leaves the screen as it is');
  const b = divBoot(); b.data.people[0].phase = 'Phase 2'; b.data.people[0].nextPhase = 'Phase 3';
  p.last('refreshV1').ok(refreshed(b));
  ok(p.api.S.stale === false && p.api.S.screen === 'person' && p.html() === sheet &&
     !/out of date/i.test(p.notice()) && /Desk updated/.test(p.notice()),
     'a successful read clears the stale mark; the sheet stays, and the note now says the desk was read again');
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

// ---------------------------------------------------------------- //
section('review3 UI 2  The "saved" sentence is not said over a newer action');
// ---------------------------------------------------------------- //
const SAVED = /saved/i;
function twoNotesBoot() {
  const b = traineeBoot();
  b.data.nextMoves = [
    { title: 'Coaching from Dana Whitlock', blurb: 'Lead the radio report with the vitals.', urgency: 'soon', action: 'ack', row: 7 },
    { title: 'Coaching from Dana Whitlock', blurb: 'Call for the second set of hands earlier.', urgency: 'soon', action: 'ack', row: 8 }];
  return b;
}
{
  // The reviewer's P8: a second "Got it" is in flight when the first one's refresh fails.
  const p = boot(twoNotesBoot());
  p.api.run('ack(7, this)', fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const pending = p.last('refreshV1');
  p.api.run('ack(8, this)', fakeButton('Got it'));
  ok(p.count('ackCoachingV1') === 2 && p.api.S.busy, 'a second Got it is in flight');
  const n = p.alerts.length;
  pending.fail({ message: 'Service unavailable' });
  const said = p.alerts.slice(n).join('\n');
  ok(/could not be refreshed/i.test(said) && !SAVED.test(said),
     'the first refresh failing says so, and does not say "saved" over the one still in flight');
}
{
  // The reviewer's P3: after a menu tool, the person sends an Advance; then the tool's refresh fails.
  const p = boot(divBoot());
  p.api.run('reload({saved:true})');                // as a silent save asks for it
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  const n = p.alerts.length;
  pending.fail({ message: 'Service unavailable' });
  ok(!SAVED.test(p.alerts.slice(n).join('\n')), 'nor over an advance in flight');
}
{
  // A write that started and has already finished since: still newer than the saved one.
  const p = boot(divBoot());
  p.api.run('reload({saved:true})');
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  p.last('advanceTraineePhaseV1').fail({ message: 'Sam Ledger has 2 open findings. Nothing was written.' });
  const n = p.alerts.length;
  pending.fail({ message: 'Service unavailable' });
  ok(!SAVED.test(p.alerts.slice(n).join('\n')), 'nor after a newer write that was refused');
}
{
  // A refresh asked for while a write is already in flight: that write is newer than any "saved".
  const p = boot(divBoot());
  p.api.run(onclickFor(p.html(), /^Decide$/));
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run('approve()');
  p.api.run('reload({saved:true})');
  const n = p.alerts.length;
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'signoff' && !SAVED.test(p.alerts.slice(n).join('\n')),
     'nor while a write that started before the refresh is still in flight');
}
{
  // The reviewer's P7b: only navigation since the silent save. It is said, as the earlier change.
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const pending = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /^File it$/));
  pending.fail({ message: 'Service unavailable' });
  const said = p.alerts.join('\n');
  ok(/earlier change was saved/i.test(said) && /only the re-read/i.test(said),
     'with only navigation since, it says the earlier change was saved, so it cannot be read as the reflection being typed');
}

// ---------------------------------------------------------------- //
section('review3 UI 3  "Saved" is said only after a save that showed no message of its own');
// ---------------------------------------------------------------- //
/* Callers that alert the server's own message (menu tools, coaching, advance,
   approve/return with text, …) keep the neutral wording: that message says
   what happened, and it may be "Nothing added". */
function takeoverSays(p, label, savedExpected) {
  const html = p.html();
  ok(p.api.S.screen === 'refreshFailed' && /could not refresh/i.test(html), label + ': the failed refresh takes the screen');
  if (savedExpected) ok(SAVED.test(html), label + ': and says the change was saved');
  else ok(!SAVED.test(html) && /message you saw just before this still says what happened/i.test(html),
          label + ': and makes no "saved" claim - the message it showed says what happened');
}
{
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Queue already has every READY skill. Nothing added.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  takeoverSays(p, 'a menu tool that added nothing', false);
}
{
  const p = boot(divBoot());
  p.api.run('syncMatrixEvidence(null)');
  p.last('syncMatrixFromEvidenceV1').ok({ message: 'Matrix: 0 rows changed. Queue refresh skipped: busy.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  takeoverSays(p, 'Sync matrix', false);
}
{
  const p = boot(divBoot());
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  takeoverSays(p, 'Advance', false);
}
{
  const p = boot(divBoot());
  p.api.run('openPerson(0)');
  p.node('asg-fto').value = 'Dana Whitlock';
  p.api.run("submitAssign('Sam Ledger')");
  p.last('assignFtoV1').ok({ message: 'Dana Whitlock now trains Sam Ledger.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  takeoverSays(p, 'Assignment', false);
}
[['approve()', 'approveSignoffV1'], ['returnSkill()', 'returnSignoffV1']].forEach(function (c) {
  [['Signed off: Intubation for Jamie Rivers.', false], ['', true]].forEach(function (m) {
    const p = boot(divBoot());
    p.api.run(onclickFor(p.html(), /^Decide$/));
    p.nodes.why.value = 'Evidence meets the bar on separate days.';
    p.api.run(c[0]);
    p.last(c[1]).ok(m[0]);
    p.last('refreshV1').fail({ message: 'Service unavailable' });
    takeoverSays(p, c[1] + (m[0] ? ' with a message' : ' with no message'), m[1]);
  });
});
{
  // The alert-only path follows the same rule: a tool's own message, no "saved".
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Queue already has every READY skill. Nothing added.' });
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)');
  const n = p.alerts.length;
  pending.fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'person' && !SAVED.test(p.alerts.slice(n).join('\n')),
     'after a menu tool, the alert-only failure makes no "saved" claim either');
}

// ---------------------------------------------------------------- //
section('review3 UI 4  A refresh that succeeds does not take the screen from a person who moved on');
// ---------------------------------------------------------------- //
/* reload() used to set S.screen = 'main' and repaint whatever the person was
   doing: a trainee half way through a reflection, or a typed Advance reason,
   was lost when the refresh came back. */
{
  // The reviewer's P7: Got it, then File it and typing, then the refresh answers.
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const pending = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /^File it$/));
  p.nodes.q2.value = 'Radio report timing.';
  const before = p.html();
  const b = traineeBoot(); b.data.nextMoves = b.data.nextMoves.slice(1);   // the note is acknowledged
  pending.ok({ viewer: b.viewer, data: b.data, mode: 'STAGING', mayWrite: true, error: '', errorCode: '' });
  ok(p.api.S.screen === 'reflect' && p.html() === before && p.nodes.q2.value === 'Radio report timing.',
     'the reflection form stays, with what was typed');
  ok(p.api.BOOT.data.nextMoves.length === 1, 'the desk underneath is updated');
  ok(/Desk updated/i.test(p.notice()), 'and a small notice says so');
  p.api.run('sendReflection()');
  ok(p.count('submitReflectionV1') === 1, 'the reflection can still be filed (the page is not stale)');
}
{
  // The reviewer's P5: a typed Advance reason on Division.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  pending.ok(refreshed(divBoot()));
  ok(p.api.S.screen === 'advance' && p.nodes['adv-why'].value === 'All Phase 1 evaluations at standard.',
     'a typed Advance reason stays');
  ok(/Desk updated/i.test(p.notice()) && onclickFor(p.notice(), /Show the desk as it is now/) !== null,
     'the notice offers the desk as it is now');
  p.api.run(onclickFor(p.notice(), /Show the desk as it is now/));
  ok(p.api.S.screen === 'main' && /Division desk/.test(p.html()) && !/Desk updated/i.test(p.notice()),
     'which shows the desk and takes the notice away');
}
{
  // A write in flight keeps its screen and busy state; its own refresh then shows the desk.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  const btn = p.nodes['adv-go'].textContent;
  pending.ok(refreshed(divBoot()));
  ok(p.api.S.screen === 'advance' && p.api.S.busy === true && p.nodes['adv-go'].textContent === btn,
     'a refresh answering while a write is in flight leaves that write\'s screen alone');
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  p.last('refreshV1').ok(refreshed(divBoot()));
  ok(p.api.S.screen === 'main' && /Division desk/.test(p.html()), 'and the write\'s own refresh shows the desk');
}
{
  // The same, when the newer write started from the desk itself (a second menu tool still running).
  const p = boot(divBoot());
  p.api.run("setDivTab('menu')");
  const r1 = menuRow('READY skills missing from OPEN'), r2 = menuRow('Logged skills stuck IN PROGRESS');
  p.api.run('refreshQueue(this)', r1);
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('syncMatrixEvidence(this)', r2);
  const before = p.html();
  const b = divBoot(); b.data.queue = []; b.data.queueCount = 0;    // a repaint would say "Queue clear"
  pending.ok(refreshed(b));
  ok(p.html() === before && r2.disabled === true && /Working/.test(r2.m.textContent),
     'a tool still running keeps its "Working…" row; the desk is not repainted under it');
}
{
  // The same kind of screen for someone else counts as moving on.
  const b = divBoot();
  b.data.people.push(Object.assign({}, b.data.people[0], { name: 'Alex Bramble', phase: 'Phase 3', nextPhase: 'Phase 4' }));
  const p = boot(b);
  p.api.run('openPerson(0)');
  p.api.run('reload()');
  const pending = p.last('refreshV1');
  p.api.run("S.screen='main';render()");
  p.api.run('openPerson(1)');
  const before = p.html();
  pending.ok(refreshed(divBoot()));
  ok(p.api.S.screen === 'person' && p.api.S.ctx.name === 'Alex Bramble' && p.html() === before,
     'another person\'s sheet opened since is left as it is');
}
{
  // Only a tab changed on the desk: nothing typed there, so the desk is shown as it is now.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run("setDivTab('people')");
  const b = divBoot(); b.data.people[0].phase = 'Phase 2';
  pending.ok(refreshed(b));
  ok(p.api.S.screen === 'main' && p.api.S.divTab === 'people' && /Phase 2/.test(p.html()) && !/Desk updated/i.test(p.notice()),
     'on the desk itself the refresh repaints it, on the same tab');
}
{
  // Nothing newer: the desk is shown, as before.
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const b = traineeBoot(); b.data.nextMoves = b.data.nextMoves.slice(1);
  p.last('refreshV1').ok({ viewer: b.viewer, data: b.data, mode: 'STAGING', mayWrite: true, error: '', errorCode: '' });
  ok(p.api.S.screen === 'main' && !/Got it/.test(p.html()) && !/Desk updated/i.test(p.notice()),
     'with nothing started since, the desk is repainted with what the refresh read');
}
{
  // An older refresh answering after a newer one was asked for is not shown.
  const p = boot(divBoot());
  p.api.run('reload()');
  const older = p.last('refreshV1');
  p.api.run('reload()');
  const newer = p.last('refreshV1');
  const b2 = divBoot(); b2.data.people[0].phase = 'Phase 3';
  newer.ok(refreshed(b2));
  const b1 = divBoot(); b1.data.people[0].phase = 'Phase 2';
  older.ok(refreshed(b1));
  ok(p.api.BOOT.data.people[0].phase === 'Phase 3', 'an older answer arriving last does not overwrite the newer one');
}
{
  // An unreadable tracker is still said at once, whatever the person was doing.
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const pending = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /^File it$/));
  pending.ok({ viewer: { email: 'jamie@example.org', role: 'NONE', name: '', ok: false, why: 'x' }, data: {},
               mode: 'STAGING', mayWrite: false, error: 'The tracker spreadsheet is in the Drive trash.',
               errorCode: 'BOOK_TRASHED' });
  ok(/Drive trash/i.test(p.html()) && !/In your own words/.test(p.html()),
     'a refresh that says the tracker cannot be read shows that, not the old form');
}
{
  // A write held on the stale page leaves the screen alone; the earlier write's own refresh then shows the desk.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const r0 = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  r0.fail({ message: 'Service unavailable' });                       // stale, the advance still in flight
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  const r1 = p.last('refreshV1');
  p.api.run("S.screen='main';render()");                             // Back to the desk while it is read
  p.api.run('refreshQueue(null)');                                     // held: nothing sent, nothing navigated
  // review4 UI 1 (changed): a held write used to go to "Could not refresh".
  ok(p.api.S.screen === 'main' && p.count('refreshValidationQueueV1') === 1 && /not sent/i.test(p.notice()),
     'a write from the stale page is held on the screen it was pressed on');
  r1.ok(refreshed(divBoot()));
  ok(p.api.S.screen === 'main' && /Division desk/.test(p.html()) && !p.api.S.stale && !/not sent/i.test(p.notice()),
     'and the advance\'s own refresh, succeeding, shows the desk and clears the note');
}
{
  // The notice belongs to the screen it was shown on.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)');
  pending.ok(refreshed(divBoot()));
  ok(/Desk updated/i.test(p.notice()), 'shown on the sheet the person was on');
  p.api.run('openAdvance()');
  ok(!/Desk updated/i.test(p.notice()), 'and gone once they move to another screen');
}

{
  // Said on the desk itself (a write was running from it), the notice goes once the desk is read afresh.
  const b = traineeBoot();
  b.data.nextMoves = [
    { title: 'Coaching from Dana Whitlock', blurb: 'Lead the radio report with the vitals.', urgency: 'soon', action: 'ack', row: 7 },
    { title: 'Coaching from Dana Whitlock', blurb: 'Call for the second set of hands earlier.', urgency: 'soon', action: 'ack', row: 8 }];
  const p = boot(b);
  p.api.run('ack(7, this)', fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const first = p.last('refreshV1');
  p.api.run('ack(8, this)', fakeButton('Got it'));
  first.ok({ viewer: b.viewer, data: b.data, mode: 'STAGING', mayWrite: true, error: '', errorCode: '' });
  ok(p.api.S.screen === 'main' && /Desk updated/i.test(p.notice()), 'a refresh answering while a Got it runs leaves the desk and says so');
  p.last('ackCoachingV1').ok({ ok: true });
  p.last('refreshV1').ok({ viewer: b.viewer, data: b.data, mode: 'STAGING', mayWrite: true, error: '', errorCode: '' });
  ok(p.api.S.screen === 'main' && !/Desk updated/i.test(p.notice()),
     'and the notice goes when the second Got it\'s own refresh repaints the desk');
}
{
  // The notice's own button repaints the desk and takes the notice away, on the desk too.
  const p = boot(divBoot());
  p.api.run("setDivTab('menu')");
  const r1 = menuRow('READY skills missing from OPEN'), r2 = menuRow('Logged skills stuck IN PROGRESS');
  p.api.run('refreshQueue(this)', r1);
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('syncMatrixEvidence(this)', r2);
  pending.ok(refreshed(divBoot()));
  ok(/Desk updated/i.test(p.notice()), 'shown on the desk while a tool runs');
  p.api.run(onclickFor(p.notice(), /Show the desk as it is now/));
  ok(p.api.S.screen === 'main' && !/Desk updated/i.test(p.notice()), 'and gone once the desk is shown as it is');
}

// ---------------------------------------------------------------- //
section('review4 UI 1  While stale, nothing typed is thrown away');
// ---------------------------------------------------------------- //
/* The reviewer's probes p1 and p2: a held write used to go to "Could not
   refresh" (the typed reflection was gone), and the coaching draft lived on
   the S.ctx that was thrown away. Every entry point is covered in
   test/portal-ui-write-gates.test.js; these are the two journeys as found. */
function ftoBoot() {
  function t(name, phase) {
    return { name: name, level: 'Paramedic', levelKey: 'pmd', phase: phase, dayInPhase: 5, evalCount: 2, evalAvg: 3.5,
             urgency: '', setupComplete: true, detailLoaded: true, forms: [], skills: [], freshness: [] };
  }
  return { version: 'portal-test', mode: 'LIVE', mayWrite: true,
    viewer: { email: 'dana@example.org', role: 'FTO', name: 'Dana Whitlock', ok: true, why: '' },
    data: { trainees: [t('Jamie Rivers', 'Phase 2'), t('Alex Bramble', 'Phase 3')], forms: [] },
    error: '', errorCode: '' };
}
{
  // p1: Got it, then File it and typing; the refresh after Got it fails; Submit.
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const pending = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /^File it$/));
  p.nodes.q1.value = 'Calm on the radio tonight.';
  pending.fail({ message: 'Service unavailable' });
  const form = p.html();
  p.api.run('sendReflection()');
  ok(p.count('submitReflectionV1') === 0 && p.api.S.screen === 'reflect' && p.html() === form &&
     p.nodes.q1.value === 'Calm on the radio tonight.', 'p1: Submit on the stale page sends nothing and keeps the reflection');
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  p.last('refreshV1').ok(refreshed(traineeBoot()));
  ok(p.api.S.screen === 'reflect' && p.html() === form, 'Read the desk again leaves the reflection form up');
  p.api.run('sendReflection()');
  ok(p.count('submitReflectionV1') === 1 && p.last('submitReflectionV1').args[0].wentWell === 'Calm on the radio tonight.',
     'and Submit then files what was typed');
}
{
  // p2: coaching filed for one trainee, another opened and a note typed; the refresh fails; File coaching.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  const r1 = p.last('refreshV1');
  p.api.run('openTrainee(1)');
  p.nodes['coach-note'].value = 'Second note, typed while the refresh was out.';
  p.api.run('syncCoachBtn()');
  r1.fail({ message: 'Service unavailable' });
  p.api.run("submitCoaching('Alex Bramble')");
  ok(p.count('createCoachingV1') === 1 && p.api.S.screen === 'trainee' && p.api.S.ctx.name === 'Alex Bramble' &&
     p.api.S.ctx.coachDraft === 'Second note, typed while the refresh was out.',
     'p2: File coaching on the stale page sends nothing; the sheet and its draft stay');
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  p.last('refreshV1').ok(refreshed(ftoBoot()));
  p.api.run('render()');                                   // e.g. the sheet repainted for any reason
  ok(/Second note, typed while the refresh was out\./.test(p.html()),
     'after the read the draft is still on the sheet, even when it is painted again');
  p.api.run("submitCoaching('Alex Bramble')");
  ok(p.count('createCoachingV1') === 2 && p.last('createCoachingV1').args[1] === 'Second note, typed while the refresh was out.',
     'and File coaching sends it');
}
{
  // On the desk itself there is nothing typed: a successful read shows the desk as it is now.
  const p = boot(divBoot());
  p.api.run("setDivTab('menu')");
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)');
  p.api.run("S.screen='main';render()");
  pending.fail({ message: 'Service unavailable' });
  ok(p.api.S.stale === true && p.api.S.screen === 'main', 'stale on the desk');
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  const b = divBoot(); b.data.queue = []; b.data.queueCount = 0;
  p.last('refreshV1').ok(refreshed(b));
  ok(p.api.S.stale === false && p.api.S.screen === 'main' && p.api.S.divTab === 'menu' && !/Desk updated/.test(p.notice()) &&
     p.api.BOOT.data.queueCount === 0, 'a successful read repaints the desk, on the same tab, with no note');
}
{
  // A tracker that cannot be read is said at once, whatever the screen.
  const p = boot(divBoot());
  advancedThenBackThenRefreshFails(p);
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  p.last('refreshV1').ok({ viewer: { email: 'chief@example.org', role: 'NONE', ok: false, why: 'x' }, data: {},
                           mode: 'LIVE', mayWrite: false, error: 'The tracker spreadsheet is in the Drive trash.',
                           errorCode: 'BOOK_TRASHED' });
  ok(/Drive trash/i.test(p.html()) && p.notice() === '', 'a read that finds the tracker unreadable shows that, not the old sheet');
}

{
  // p2, to the end: after the read, the FTO leaves the sheet and comes back to it. The draft is still there.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  const r1 = p.last('refreshV1');
  p.api.run('openTrainee(1)');
  p.nodes['coach-note'].value = 'Second note, typed while the refresh was out.';
  p.api.run('syncCoachBtn()');
  r1.fail({ message: 'Service unavailable' });
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  p.last('refreshV1').ok(refreshed(ftoBoot()));
  p.api.run(onclickFor(p.notice(), /Show the desk as it is now/));
  p.api.run('openTrainee(1)');
  ok(/Second note, typed while the refresh was out\./.test(p.html()),
     'a note not yet filed is still on the sheet after the desk was read again and the sheet reopened');
  p.api.run('openTrainee(0)');
  ok(!/First coaching note/.test(p.html()), 'a note that was filed does not come back');
}

// ---------------------------------------------------------------- //
section('review4 UI 5  The Out of date note names its own button, and says when the failure was');
// ---------------------------------------------------------------- //
/* The press the note asks for is the button it offers, by the same name; a
   failure from before is said as earlier, and one from pressing that button
   as just now. "Could not refresh" is only ever about the read that just
   failed: a held write no longer goes there. */
function pressNamed(h) { const m = h.replace(/<[^>]+>/g, ' ').match(/Press (.+?)[.,]/); return m ? m[1] : null; }
function buttonText(h) { const m = h.match(/<button\b[^>]*>([\s\S]*?)<\/button>/); return m ? m[1].replace(/<[^>]+>/g, '') : null; }
{
  const p = boot(divBoot());
  advancedThenBackThenRefreshFails(p);
  let n = p.notice();
  ok(/Earlier, the desk could not be read again \(Service unavailable\)/.test(n),
     'the failure is said as earlier, with its reason');
  ok(pressNamed(n) === 'Read the desk again' && buttonText(n) === 'Read the desk again',
     'the note asks for the press its button is labelled with');
  p.api.run('openAdvance()');
  p.node('adv-why').value = 'Second advance from a stale sheet.';
  p.api.run('submitAdvance()');
  n = p.notice();
  ok(/not sent/i.test(n) && /Earlier, the desk could not be read again \(Service unavailable\)/.test(n) &&
     !/this screen could not be read again/i.test(n),
     'a held write says it was not sent, and the failure as earlier - not as if this press had failed');
  ok(pressNamed(n) === 'Read the desk again' && buttonText(n) === 'Read the desk again' &&
     /send it again if it is still needed/.test(n), 'and names the same button, then to send again');
  p.api.run(onclickFor(n, /^Read the desk again$/));
  n = p.notice();
  ok(/Reading the desk again now/.test(n) && /<button\b[^>]*\sdisabled[^>]*>Reading the desk…<\/button>/.test(n),
     'while the desk is read, the note and the button both say so, and the button is off');
  p.api.run('readDeskAgain()');
  ok(p.count('refreshV1') === 2, 'a second press while reading sends no second read');
  p.last('refreshV1').fail({ message: 'Timed out.' });   // a reason that ends its own sentence
  n = p.notice();
  ok(p.api.S.stale === true && p.api.S.screen === 'advance' && p.nodes['adv-why'].value === 'Second advance from a stale sheet.',
     'a read that fails leaves the page out of date and the form as typed');
  ok(/Reading the desk again did not work \(Timed out\)/.test(n) && !/Earlier/.test(n),
     'and says this read failed just now, with its reason (no doubled full stop)');
  ok(pressNamed(n) === 'Read the desk again' && buttonText(n) === 'Read the desk again' &&
     !/\sdisabled/.test(n.match(/<button\b[^>]*>/)[0]), 'with the button back on, named as the note names it');
}
{
  // "Could not refresh" is reached only straight after a read fails on the screen it was asked from.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'refreshFailed' && !/nothing was sent/i.test(p.html()) && !/earlier/i.test(p.html()),
     '"Could not refresh" speaks only of the read that just failed');
}

// ---------------------------------------------------------------- //
section('review4 UI 2  An older read never lands over a newer one; no read while a write is in flight');
// ---------------------------------------------------------------- //
function divAt(phase, next) { const b = divBoot(); b.data.people[0].phase = phase; b.data.people[0].nextPhase = next; return b; }
{
  // The reviewer's p3: a menu tool, then an advance in flight; the tool's refresh fails (stale, busy).
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const r1 = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  r1.fail({ message: 'Service unavailable' });
  ok(p.api.S.stale === true && p.api.S.busy === true, 'p3: stale while the advance is still in flight');
  const n = p.notice();
  ok(/<button\b[^>]*\sdisabled[^>]*>Read the desk again<\/button>/.test(n) && /still being sent/i.test(n),
     'Read the desk again is off while a write is in flight, and the note says why');
  p.api.run('readDeskAgain()');
  ok(p.count('refreshV1') === 1, 'pressing it anyway reads nothing');
  p.last('advanceTraineePhaseV1').fail({ message: 'Could not open 01 TRAINEE MASTER. Nothing was written.' });
  ok(!/\sdisabled/.test(p.notice().match(/<button\b[^>]*>/)[0]) && !/still being sent/i.test(p.notice()),
     'when the write is answered, the button comes back on');
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  ok(p.count('refreshV1') === 2, 'and reads the desk');
}
{
  // The same, when the advance succeeds: its own refresh is the only read.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const r1 = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  r1.fail({ message: 'Service unavailable' });
  p.api.run(onclickFor(p.notice(), /Read the desk again/) || 'readDeskAgain()');
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  ok(p.count('refreshV1') === 2, 'only the advance\'s own refresh is asked for');
  p.last('refreshV1').ok(refreshed(divAt('Phase 2', 'Phase 3')));
  ok(p.api.BOOT.data.people[0].phase === 'Phase 2' && p.api.S.stale === false && p.api.S.screen === 'main',
     'and the desk shows the record after the advance');
}
{
  // startLine numbers its read: an older answer arriving after a newer one is ignored.
  const p = boot(divBoot());
  p.api.run('startLine()');
  const sl = p.last('refreshV1');
  p.api.run('reload()');
  const r2 = p.last('refreshV1');
  r2.ok(refreshed(divAt('Phase 2', 'Phase 3')));
  sl.ok(refreshed(divAt('Phase 1', 'Phase 2')));
  ok(p.api.BOOT.data.people[0].phase === 'Phase 2', 'startLine: an older answer does not overwrite a newer read');
  p.api.run('openPerson(0)');
  ok(/Advance to Phase 3/.test(p.html()) && !/Advance to Phase 2/.test(p.html()), 'so the sheet offers the next step, not the last one');
}
{
  const p = boot(divBoot());
  p.api.run('startLine()');
  const sl = p.last('refreshV1');
  p.api.run('reload()');
  p.last('refreshV1').ok(refreshed(divBoot()));
  sl.fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'main' && /Division desk/.test(p.html()) && !/Could not open/.test(p.html()),
     'startLine: nor does an older failure replace the desk a newer read showed');
}
{
  // readDeskAgain numbers its read too.
  const p = boot(divBoot());
  advancedThenBackThenRefreshFails(p);
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  const again = p.last('refreshV1');
  p.api.run('reload()');
  p.last('refreshV1').ok(refreshed(divAt('Phase 3', 'Phase 4')));
  again.ok(refreshed(divAt('Phase 2', 'Phase 3')));
  ok(p.api.BOOT.data.people[0].phase === 'Phase 3', 'Read the desk again: an older answer does not overwrite a newer read');
}

// ---------------------------------------------------------------- //
section('review4 UI 3  A person who moved on while a write was in flight keeps what they are doing');
// ---------------------------------------------------------------- //
/* The reviewer's p5: the refresh after a write was asked from whatever
   screen the person was on when the write answered, and most writers set
   S.screen = 'main' first, so a form opened and typed into while the write
   was in flight was repainted (success) or taken over (failure). The write
   now records where it was sent from (beginWrite_), and its refresh compares
   that with where the person is when it answers. */
{
  // p5a: a menu tool is running; the chief opens Advance and types. The tool returns; the refresh succeeds.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  const form = p.html();
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  p.last('refreshV1').ok(refreshed(divAt('Phase 1', 'Phase 2')));
  ok(p.api.S.screen === 'advance' && p.html() === form && p.nodes['adv-why'].value === 'All Phase 1 evaluations at standard.',
     'p5a: the Advance form and its reason stay when the tool\'s refresh succeeds');
  ok(/Desk updated/.test(p.notice()), 'and the note says the desk was read again');
  p.api.run('submitAdvance()');
  ok(p.count('advanceTraineePhaseV1') === 1, 'and the advance can be sent from it');
}
{
  // p5a, the refresh fails: only said; the page is out of date; the form stays.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  const form = p.html();
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'advance' && p.html() === form && p.api.S.stale === true &&
     p.alerts.some(a => /could not be refreshed/i.test(a)),
     'p5a: when it fails, the form stays, the failure is said, and the page is out of date');
}
{
  // p5b: Got it is in flight; the trainee opens File it and types; the ack then succeeds.
  ['ok', 'fail'].forEach(function (how) {
    const p = boot(traineeBoot());
    p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
    p.api.run(onclickFor(p.html(), /^File it$/));
    p.node('q1').value = 'Calm on the radio tonight.';
    const form = p.html();
    p.last('ackCoachingV1').ok({ ok: true });
    if (how === 'ok') {
      const b = traineeBoot(); b.data.nextMoves = b.data.nextMoves.slice(1);
      p.last('refreshV1').ok({ viewer: b.viewer, data: b.data, mode: 'STAGING', mayWrite: true, error: '', errorCode: '' });
      ok(p.api.S.screen === 'reflect' && p.html() === form && p.api.BOOT.data.nextMoves.length === 1,
         'p5b: the reflection stays when the refresh after Got it succeeds; the desk underneath is updated');
    } else {
      p.last('refreshV1').fail({ message: 'Service unavailable' });
      ok(p.api.S.screen === 'reflect' && p.html() === form && p.api.S.stale === true &&
         p.alerts.some(a => /earlier change was saved/i.test(a)),
         'p5b: and when it fails, the reflection stays and the Got it is said as saved');
    }
  });
}
{
  // An FTO files coaching for one trainee, then opens another and starts a note before it answers.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run("submitCoaching('Jamie Rivers')");
  p.api.run('S.screen=\'main\';render()');
  p.api.run('openTrainee(1)');
  p.nodes['coach-note'].value = 'Second note, typed while the first was sent.';
  p.api.run('syncCoachBtn()');
  const sheet = p.html();
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  ok(p.api.S.screen === 'trainee' && p.api.S.ctx.name === 'Alex Bramble' &&
     p.api.S.ctx.coachDraft === 'Second note, typed while the first was sent.',
     'filing the first does not take the second sheet, or empty its draft');
  p.last('refreshV1').ok(refreshed(ftoBoot()));
  ok(p.api.S.screen === 'trainee' && p.html() === sheet, 'nor does its refresh, succeeding');
  p.api.run('render()');
  ok(/Second note, typed while the first was sent\./.test(p.html()), 'the draft survives a repaint of the sheet');
}
{
  // Division decides a sign-off, then opens a trainee's Advance and types before the decision answers.
  ['approve()', 'returnSkill()'].forEach(function (call) {
    const p = boot(divBoot());
    p.api.run(onclickFor(p.html(), /^Decide$/));
    p.nodes.why.value = 'Evidence meets the bar on separate days.';
    p.api.run(call);
    p.api.run('S.screen=\'main\';render()');
    p.api.run('openPerson(0)'); p.api.run('openAdvance()');
    p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
    const form = p.html();
    const fn = call === 'approve()' ? 'approveSignoffV1' : 'returnSignoffV1';
    p.last(fn).ok('');
    p.last('refreshV1').fail({ message: 'Service unavailable' });
    ok(p.api.S.screen === 'advance' && p.html() === form && p.api.S.stale === true,
       call + ': the decision answering does not take the Advance form typed since, even when its refresh fails');
  });
}
{
  // A stale refusal answering after the person moved on: said, and the desk is read underneath.
  const p = boot(divBoot());
  p.api.run(onclickFor(p.html(), /^Decide$/));
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run('approve()');
  p.api.run('S.screen=\'main\';render()');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  const form = p.html();
  p.last('approveSignoffV1').fail({ message: 'That row is SIGNED OFF, not OPEN. Nothing was written.' });
  ok(p.alerts.some(a => /not OPEN/.test(a)) && p.api.S.screen === 'advance' && p.html() === form && p.count('refreshV1') === 1,
     'a stale refusal is said; the Advance form stays, and the desk is read underneath');
  p.last('refreshV1').ok(refreshed(divBoot()));
  ok(p.api.S.screen === 'advance' && p.html() === form && /Desk updated/.test(p.notice()), 'and stays when the read answers');
}
{
  // A reflection answering after the trainee went on to their record: said, and the record stays.
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^File it$/));
  p.node('q2').value = 'Radio report timing.';
  p.api.run('sendReflection()');
  p.api.run("S.screen='main';render()");
  p.api.run(onclickFor(p.html(), /whole record/i));
  const rec = p.html();
  p.last('submitReflectionV1').ok({ ref: 'RF-7' });
  ok(p.api.S.screen === 'record' && p.html() === rec && p.alerts.some(a => /filed as RF-7/.test(a)) &&
     p.count('refreshV1') === 1, 'a reflection filed after the trainee moved on is said, and their screen stays');
  // Back on the desk, the receipt is shown as before.
  const q = boot(traineeBoot());
  q.api.run(onclickFor(q.html(), /^File it$/));
  q.node('q2').value = 'Radio report timing.';
  q.api.run('sendReflection()');
  q.api.run("S.screen='main';render()");
  q.last('submitReflectionV1').ok({ ref: 'RF-8' });
  ok(q.api.S.screen === 'receipt' && /RF-8/.test(q.html()), 'on the desk, the receipt is shown');
}
{
  // Someone who stayed on the write's screen still gets the desk, as before.
  const p = boot(divBoot());
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  p.last('refreshV1').ok(refreshed(divAt('Phase 2', 'Phase 3')));
  ok(p.api.S.screen === 'main' && /Division desk/.test(p.html()) && !/Desk updated/.test(p.notice()),
     'a person still on the write\'s screen is shown the desk when its refresh succeeds');
  const q = boot(divBoot());
  q.api.run('openAddFto()');
  q.node('af-name').value = 'Pat Example'; q.node('af-email').value = 'pat.example@example.org';
  q.api.run('submitAddFto()');
  q.last('addFtoV1').ok({ message: 'Pat Example is on the roster.' });
  q.last('refreshV1').ok(refreshed(divBoot()));
  ok(q.api.S.screen === 'main' && q.api.S.divTab === 'menu', 'and Add an FTO still lands on the Menu tab');
}

{
  // A form typed into while a write was in flight had its send button held off (busy). Once the write
  // answers, it can be sent - without a further keystroke.
  [['openAdvance()', 'adv-why', 'adv-go', 'syncLifeBtns("adv")'],
   ['openCloseTrainee()', 'close-why', 'close-go', 'syncLifeBtns("close")']].forEach(function (c) {
    ['ok', 'fail'].forEach(function (how) {
      const p = boot(divBoot());
      p.api.run('refreshQueue(null)');
      p.api.run('openPerson(0)'); p.api.run(c[0]);
      p.node(c[1]).value = 'A reason that is long enough.';
      p.api.run(c[3]);                                     // as the textarea's oninput does
      ok(p.node(c[2]).disabled === true, c[2] + ': held off while the tool is running');
      if (how === 'ok') p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
      else p.last('refreshValidationQueueV1').fail({ message: 'The queue could not be opened.' });
      ok(p.node(c[2]).disabled === false, c[2] + ': on once the tool ' + (how === 'ok' ? 'succeeds' : 'fails'));
    });
  });
  // The write's own button, on the screen it was sent from, stays off until the desk replaces it.
  const p = boot(divBoot());
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('syncLifeBtns("adv")');
  p.api.run('submitAdvance()');
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  ok(p.node('adv-go').disabled === true && p.count('refreshV1') === 1,
     'a write that succeeded does not turn its own button back on while its refresh is out');
}

// ---------------------------------------------------------------- //
section('Interface addition C  Advance, release and close send what the screen showed');
// ---------------------------------------------------------------- //
/* CONTRACT Phase 2d, interface addition C: advanceTraineePhaseV1,
   releaseTraineeV1 and closeTraineeV1 take the phase / status the page showed
   as an extra trailing argument; a record that no longer matches is refused
   with "... is not the phase (status) you were looking at. Nothing was
   written." The page always supplies it and treats that as a stale refusal. */
function phase4Boot() {
  const b = divBoot();
  Object.assign(b.data.people[0], { name: 'Rosa Quill', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 4',
    nextPhase: '', canAdvance: false, releaseReady: true, phase4: true,
    clearance: { phase4: true, canClear: true, signed: 4, total: 4, gaps: [], warnings: [],
                 dualAuth: { required: true, division: true, medical: true } } });
  return b;
}
const STALE_PHASE = "Sam Ledger's phase on 01 TRAINEE MASTER changed after this screen was loaded: it is now " +
  '"Phase 2" (the screen showed "Phase 1"), which is not the phase you were looking at. Nothing was written.';
const STALE_STATUS = "Rosa Quill's status on 01 TRAINEE MASTER changed after this screen was loaded: it is now " +
  '"Cleared / Independent" (the screen showed "Active"), which is not the status you were looking at. Nothing was written.';
{
  const p = boot(divBoot());
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.node('adv-why').value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  const a = p.last('advanceTraineePhaseV1').args;
  ok(a.length === 3 && a[0] === 'Sam Ledger' && a[2] === 'Phase 1', 'advance sends the phase the sheet showed');
}
{
  const p = boot(phase4Boot());
  p.api.run('openPerson(0)'); p.api.run('openRelease()');
  p.node('rel-why').value = 'Completed all phases and every required skill.';
  p.api.run('submitRelease()');
  const a = p.last('releaseTraineeV1').args;
  ok(a.length === 3 && a[0] === 'Rosa Quill' && a[2] === 'Active', 'release sends the status the sheet was read with');
}
{
  const p = boot(divBoot());
  p.api.run('openPerson(0)'); p.api.run('openCloseTrainee()');
  p.node('close-why').value = 'Resigned from the service.';
  p.api.run('submitCloseTrainee()');
  const a = p.last('closeTraineeV1').args;
  ok(a.length === 3 && a[0] === 'Sam Ledger' && a[2] === 'Active', 'close sends the status too');
}
{
  // A status that is blank on the master is sent as blank; a payload with no status at all (an older
  // server) sends null, which the server reads as "not supplied".
  const b = divBoot(); b.data.people[0].status = '';
  const p = boot(b);
  p.api.run('openPerson(0)'); p.api.run('openCloseTrainee()');
  p.node('close-why').value = 'Resigned from the service.';
  p.api.run('submitCloseTrainee()');
  ok(p.last('closeTraineeV1').args[2] === '', 'a blank status is sent as blank');
  const b2 = divBoot(); delete b2.data.people[0].status;
  const q = boot(b2);
  q.api.run('openPerson(0)'); q.api.run('openCloseTrainee()');
  q.node('close-why').value = 'Resigned from the service.';
  q.api.run('submitCloseTrainee()');
  ok(q.last('closeTraineeV1').args[2] === null, 'no status from the server is sent as null');
}
[['advance', divBoot, 'openAdvance()', 'adv-why', 'submitAdvance()', 'advanceTraineePhaseV1', STALE_PHASE],
 ['release', phase4Boot, 'openRelease()', 'rel-why', 'submitRelease()', 'releaseTraineeV1', STALE_STATUS],
 ['close', divBoot, 'openCloseTrainee()', 'close-why', 'submitCloseTrainee()', 'closeTraineeV1',
  STALE_STATUS.replace('Rosa Quill', 'Sam Ledger')]].forEach(function (c) {
  ['', 'Exception: '].forEach(function (prefix) {
    const p = boot(c[1]());
    p.api.run('openPerson(0)'); p.api.run(c[2]);
    p.node(c[3]).value = 'A reason that is long enough.';
    p.api.run(c[4]);
    p.last(c[5]).fail({ message: prefix + c[6] });
    const label = c[0] + (prefix ? ' (with "' + prefix.trim() + '")' : '');
    ok(p.alerts.some(a => /you were looking at\. Nothing was written\./.test(a)), label + ': the refusal is shown');
    ok(p.api.S.screen === 'main' && p.count('refreshV1') === 1 && /Refreshing/.test(p.html()),
       label + ': it is a stale refusal - the desk is read again instead of keeping the out-of-date screen');
    ok(!/queue/i.test(p.html()), label + ': and the refresh does not talk about the sign-off queue');
    const r = p.last('refreshV1');
    if (r) r.ok(refreshed(divBoot()));
    ok(!!r && p.api.S.screen === 'main' && /Division desk/.test(p.html()), label + ': then shows the desk as it is');
  });
});
{
  // An ordinary refusal of a lifecycle write keeps the screen and the reason (as before).
  const p = boot(divBoot());
  p.api.run('openPerson(0)'); p.api.run('openCloseTrainee()');
  p.node('close-why').value = 'Resigned from the service.';
  p.api.run('submitCloseTrainee()');
  p.last('closeTraineeV1').fail({ message: 'Could not open 01 TRAINEE MASTER. Nothing was written.' });
  ok(p.api.S.screen === 'closeTrainee' && p.nodes['close-why'].value === 'Resigned from the service.' &&
     p.count('refreshV1') === 0, 'a refusal that is not about a stale screen keeps it, with the reason');
}
{
  const p = boot(divBoot());
  const yes = [STALE_PHASE, STALE_STATUS, 'Error: ' + STALE_PHASE,
    'Sam Ledger: that is not the phase you were looking at. Nothing was written.'];
  const no = ['That is not the phase you were looking at.',                       // nothing about the write
    'Sam Ledger has 2 open findings. Nothing was written.',
    'Sam Ledger\'s phase is not the Phase you were looking at. nothing was written.'];
  ok(yes.every(m => p.api.run('staleRefusal_(' + JSON.stringify(m) + ')') === true),
     'the contract wording is recognised wherever it sits in the message');
  ok(no.every(m => p.api.run('staleRefusal_(' + JSON.stringify(m) + ')') === false),
     'near misses are not');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
