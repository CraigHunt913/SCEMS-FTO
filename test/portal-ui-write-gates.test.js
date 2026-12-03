// Field Training page - every write is held, and nothing typed is lost,
// while the page is out of date.
//
// review4 UI findings 1 and 4, against the real portal/Index.html with a fake
// DOM and a recording google.script.run whose calls the test answers:
//
//   1  After a refresh failed and the page only alerted (the person had moved
//      on), a write went to "Could not refresh": the screen, and whatever was
//      typed on it, was thrown away. A held write now leaves the screen as it
//      is, says so in the "Out of date" note at the top, and Read the desk
//      again reads the desk underneath without repainting the form. After a
//      successful read, the same press sends what was typed.
//   4  Only 3 of the 17 write entry points were pinned by a test. This table
//      covers all 17, and the menu tools' row restore.
//
// The fake DOM makes painting the screen behave as a browser does: every
// field in the new markup is a new element, holding only what the markup
// says, so text typed into the old one is gone. "The typed text is kept"
// therefore means the element, and its value, survived.
//
//   node test/portal-ui-write-gates.test.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const page = fs.readFileSync(path.join(ROOT, 'portal', 'Index.html'), 'utf8');
const body = page.slice(page.lastIndexOf('<script>') + 8, page.lastIndexOf('</script>'));

function unescapeHtml(s) {
  return String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
function mk(id) { return { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }; }

function boot(bootObj) {
  const nodes = {}, alerts = [], calls = [];
  /* Painting #view makes its fields anew, as a browser does. */
  const view = mk('view');
  let viewHtml = '';
  Object.defineProperty(view, 'innerHTML', {
    get() { return viewHtml; },
    set(h) {
      viewHtml = String(h);
      const re = /<(textarea|input|select)\b([^>]*)>/g;
      let m;
      while ((m = re.exec(viewHtml))) {
        const idm = m[2].match(/\bid="([^"]*)"/);
        if (!idm) continue;
        const n = mk(idm[1]);
        if (m[1] === 'textarea') {
          n.value = unescapeHtml(viewHtml.slice(re.lastIndex, viewHtml.indexOf('</textarea>', re.lastIndex)));
        } else if (m[1] === 'input') {
          const v = m[2].match(/\bvalue="([^"]*)"/);
          n.value = v ? unescapeHtml(v[1]) : '';
        } else {
          const opts = viewHtml.slice(re.lastIndex, viewHtml.indexOf('</select>', re.lastIndex));
          const sel = opts.match(/<option value="([^"]*)"[^>]*\bselected/) || opts.match(/<option value="([^"]*)"/);
          n.value = sel ? unescapeHtml(sel[1]) : '';
        }
        nodes[idm[1]] = n;
      }
      const bre = /<button\b([^>]*)>([\s\S]*?)<\/button>/g;
      while ((m = bre.exec(viewHtml))) {
        const idm = m[1].match(/\bid="([^"]*)"/);
        if (!idm) continue;
        const n = mk(idm[1]);
        n.disabled = /\sdisabled\b/.test(m[1]);
        n.textContent = unescapeHtml(m[2].replace(/<[^>]+>/g, ''));
        nodes[idm[1]] = n;
      }
    }
  });
  nodes.view = view;
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)) };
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
  return { api, nodes, alerts, calls, html: () => view.innerHTML,
           notice: () => (nodes.notice ? nodes.notice.innerHTML : ''),
           last: name => calls.filter(c => c.fn === name).pop(),
           count: name => calls.filter(c => c.fn === name).length };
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
function refreshed(b) {
  return { viewer: b.viewer, data: b.data, mode: b.mode, mayWrite: true, error: '', errorCode: '' };
}

/* ---------------- invented people only ---------------- */
function divBoot() {
  const P = { name: 'Sam Ledger', level: 'EMT', levelKey: 'emt', phase: 'Phase 1', fto: 'Dana Whitlock', shift: 'A',
              status: 'Active', dayInPhase: 4, nextPhase: 'Phase 2', canAdvance: true, releaseReady: false,
              phase4: false, clearance: {}, needs: 'no evaluation in 9 days', forms: [], freshness: [],
              detailLoaded: true,
              skills: [{ skill: 'Intubation', skillId: 'SK-INT', readiness: 'READY FOR VALIDATION', signoff: '', gateReady: true,
                         signed: false, bars: [] }] };
  return { version: 'portal-test', mode: 'LIVE', mayWrite: true,
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 1, closedCount: 0, queueCount: 1,
            queue: [{ row: 5, trainee: 'Jamie Rivers', skill: 'Intubation', evidence: '4 of 4 successful',
                      since: '2 days ago', requestId: 'QR-1', hoursLeft: 30, clockPct: 40,
                      // What the server's gate read (rule G): READY FOR VALIDATION.
                      readiness: 'READY FOR VALIDATION', signoff: '', matrixRow: true, gateReady: true }],
            people: [P], incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false,
            inboxLoaded: true,
            formWaiting: { waiting: 1, skillsWaiting: 1,
              list: [{ kind: 'skills', trainee: 'Jamie Rivers', when: 'Tue Aug 18 2026', tab: 'Form Responses 21', row: 9 }] },
            duplicateSubs: [{ trainee: 'Jamie Rivers', tab: '02 FTO SHIFT EVAL RAW', dupKey: 'k1', when: 'Aug 18', count: 2 }],
            officers: [{ name: 'Dana Whitlock' }, { name: 'Robin Example' }] },
    error: '', errorCode: '' };
}
function phase4Boot() {
  const b = divBoot();
  Object.assign(b.data.people[0], { name: 'Rosa Quill', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 4',
    nextPhase: '', canAdvance: false, releaseReady: true, phase4: true, needs: '',
    clearance: { phase4: true, canClear: true, signed: 4, total: 4, gaps: [], warnings: [],
                 dualAuth: { required: true, division: true, medical: true } } });
  b.data.releaseReady = [{ name: 'Rosa Quill' }];
  return b;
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
function ftoBoot() {
  function t(name, phase) {
    return { name: name, level: 'Paramedic', levelKey: 'pmd', phase: phase, dayInPhase: 5, daysSinceEval: 1,
             evalCount: 3, evalAvg: 3.8, urgency: '', setupComplete: true, lastEval: 'yesterday', waitingCount: 0,
             detailLoaded: true, forms: [], skills: [], freshness: [] };
  }
  return { version: 'portal-test', mode: 'LIVE', mayWrite: true,
    viewer: { email: 'dana@example.org', role: 'FTO', name: 'Dana Whitlock', ok: true, why: '' },
    data: { trainees: [t('Jamie Rivers', 'Phase 2'), t('Alex Bramble', 'Phase 3')], forms: [] },
    error: '', errorCode: '' };
}
const FORM_RESPONSE = { kind: 'skills', trainee: 'Jamie Rivers', when: 'Tue Aug 18 2026', by: 'Dana Whitlock',
  tab: 'Form Responses 21', row: 9, inLog: false, dayHint: false, deskCleared: false,
  fields: [{ label: 'Skill', value: 'Intubation' }], note: 'Waiting on ingest.' };
const PAIR = { trainee: 'Jamie Rivers', tab: '02 FTO SHIFT EVAL RAW', dupKey: 'k1', source: '02 FTO SHIFT EVAL RAW',
  why: 'Two evaluations for the same shift', sides: [
    { row: 3, when: 'Aug 18', by: 'Dana Whitlock', fields: [{ label: 'Strength', value: 'Calm.' }] },
    { row: 4, when: 'Aug 18', by: 'Dana Whitlock', fields: [{ label: 'Strength', value: 'Calm on scene.' }] }] };

/* ---------------- the 17 write entry points ----------------
   from:  where the person is when the refresh is asked for (default: the desk)
   open:  where they go before it fails - so it only alerts and marks the page stale
   fill:  what they type (element id -> value)
   call:  the write itself; fn: the server function it would call */
const ENTRIES = [
  { name: 'sendReflection', boot: traineeBoot, fn: 'submitReflectionV1',
    open: p => p.api.run(onclickFor(p.html(), /^File it$/)),
    fill: { q1: 'Calm on the radio.', q2: 'Radio report timing.', q3: 'Lead with the vitals.' },
    call: 'sendReflection()', screen: 'reflect' },
  { name: 'ack', boot: traineeBoot, fn: 'ackCoachingV1',
    from: p => p.api.run(onclickFor(p.html(), /^File it$/)),
    open: p => p.api.run("S.screen='main';render()"),
    fill: {}, call: "ack(7, this)", self: () => fakeButton('Got it'), screen: 'main' },
  { name: 'submitCoaching', boot: ftoBoot, fn: 'createCoachingV1',
    open: p => p.api.run('openTrainee(0)'),
    fill: { 'coach-note': 'Lead the radio report with the vitals, then the story.' },
    after: p => p.api.run('syncCoachBtn()'),
    call: "submitCoaching('Jamie Rivers')", screen: 'trainee' },
  { name: 'submitAssign', boot: divBoot, fn: 'assignFtoV1',
    open: p => p.api.run('openPerson(0)'),
    fill: { 'asg-fto': 'Robin Example' },
    call: "submitAssign('Sam Ledger')", screen: 'person' },
  { name: 'submitAdvance', boot: divBoot, fn: 'advanceTraineePhaseV1',
    open: p => { p.api.run('openPerson(0)'); p.api.run('openAdvance()'); },
    fill: { 'adv-why': 'All Phase 1 evaluations at standard.' },
    after: p => p.api.run('syncLifeBtns("adv")'),
    call: 'submitAdvance()', screen: 'advance' },
  { name: 'submitRelease', boot: phase4Boot, fn: 'releaseTraineeV1',
    open: p => { p.api.run('openPerson(0)'); p.api.run('openRelease()'); },
    fill: { 'rel-why': 'Completed all phases and every required skill.' },
    after: p => p.api.run('syncLifeBtns("rel")'),
    call: 'submitRelease()', screen: 'release' },
  { name: 'submitCloseTrainee', boot: divBoot, fn: 'closeTraineeV1',
    open: p => { p.api.run('openPerson(0)'); p.api.run('openCloseTrainee()'); },
    fill: { 'close-why': 'Resigned from the service.' },
    after: p => p.api.run('syncLifeBtns("close")'),
    call: 'submitCloseTrainee()', screen: 'closeTrainee' },
  { name: 'sendAck', boot: divBoot, fn: 'acknowledgeFindingV1',
    open: p => { p.api.run('openPerson(0)'); p.api.run(onclickFor(p.html(), /I have seen this/)); },
    fill: { ackwhy: 'Evaluation booked for Friday night.' },
    call: 'sendAck()', screen: 'ack' },
  { name: 'submitAcceptSkill', boot: divBoot, fn: 'acceptSkillV1',
    open: p => { p.api.run('openPerson(0)'); p.api.run(onclickFor(p.html(), /^Accept on tracker$/)); },
    fill: { acceptWhy: 'Four successful attempts on separate shifts.' },
    after: p => p.api.run('syncAcceptBtn()'),
    call: 'submitAcceptSkill()', screen: 'acceptSkill' },
  { name: 'submitAddTrainee', boot: divBoot, fn: 'addTraineeV1',
    open: p => p.api.run('openAddTrainee()'),
    fill: { 'at-name': 'Jordan Example', 'at-email': 'jordan.example@example.org', 'at-level': 'EMT',
            'at-phase': 'Phase 2', 'at-fto': 'Robin Example', 'at-entry': 'B' },
    call: 'submitAddTrainee()', screen: 'addTrainee' },
  { name: 'submitAddFto', boot: divBoot, fn: 'addFtoV1',
    open: p => p.api.run('openAddFto()'),
    fill: { 'af-name': 'Pat Example', 'af-email': 'pat.example@example.org', 'af-shift': 'C', 'af-level': 'Paramedic' },
    call: 'submitAddFto()', screen: 'addFto' },
  { name: 'approve', boot: divBoot, fn: 'approveSignoffV1',
    open: p => p.api.run(onclickFor(p.html(), /^Decide$/)),
    fill: { why: 'Evidence meets the bar on separate days.' },
    after: p => p.api.run('syncDecideBtns()'),
    call: 'approve()', screen: 'signoff' },
  { name: 'returnSkill', boot: divBoot, fn: 'returnSignoffV1',
    open: p => p.api.run(onclickFor(p.html(), /^Decide$/)),
    fill: { why: 'Two of the attempts were on the same shift.' },
    after: p => p.api.run('syncDecideBtns()'),
    call: 'returnSkill()', screen: 'signoff' },
  { name: 'refreshQueue', boot: divBoot, fn: 'refreshValidationQueueV1',
    from: p => p.api.run('openPerson(0)'),
    open: p => { p.api.run("S.screen='main';render()"); p.api.run("setDivTab('menu')"); },
    fill: {}, call: 'refreshQueue(this)', self: () => menuRow('READY skills missing from OPEN'), screen: 'main' },
  { name: 'syncMatrixEvidence', boot: divBoot, fn: 'syncMatrixFromEvidenceV1',
    from: p => p.api.run('openPerson(0)'),
    open: p => { p.api.run("S.screen='main';render()"); p.api.run("setDivTab('menu')"); },
    fill: {}, call: 'syncMatrixEvidence(this)', self: () => menuRow('Logged skills stuck IN PROGRESS'), screen: 'main' },
  { name: 'clearFormWait', boot: divBoot, fn: 'reviewFormResponseV1',
    open: p => { p.api.run('openFormWait(0)'); p.last('formResponseDetailV1').ok(FORM_RESPONSE); },
    fill: { formReviewWhy: 'Logged on paper; the evidence log has it.' },
    call: 'clearFormWait()', screen: 'formWait' },
  { name: 'doSettle', boot: divBoot, fn: 'settleDuplicateV1',
    open: p => { p.api.run('openSettle(0)'); p.last('duplicatePairDetailV1').ok(PAIR); },
    fill: { settleWhy: 'The same shift filed twice by mistake.' },
    after: p => p.api.run('syncSettleBtns()'),
    call: "doSettle('BOTH_STAND')", screen: 'settle' }
];

// ---------------------------------------------------------------- //
section('review4 UI 1, 4  Each of the 17 writes is held while stale, and what was typed stays');
// ---------------------------------------------------------------- //
ok(ENTRIES.length === 17, 'the table names 17 write entry points');
{
  // Every function that sends a write is in the table: each one starts with writeBlocked_().
  const gated = (body.match(/function (\w+)\([^)]*\)\{\n  if \(writeBlocked_\(\)\) return;/g) || [])
    .map(s => s.match(/function (\w+)/)[1]).sort();
  const named = ENTRIES.map(e => e.name).sort();
  ok(JSON.stringify(gated) === JSON.stringify(named),
     'and they are exactly the functions in the page that hold a write (' + gated.length + ')');
}
ENTRIES.forEach(function (e) {
  try { heldWhileStale(e); }
  catch (err) { ok(false, e.name + ': threw ' + (err && err.message)); }
});
function heldWhileStale(e) {
  const p = boot(e.boot());
  if (e.from) e.from(p);
  p.api.run('reload()');
  const pending = p.last('refreshV1');
  e.open(p);
  Object.keys(e.fill).forEach(id => { p.nodes[id].value = e.fill[id]; });
  if (e.after) e.after(p);
  pending.fail({ message: 'Service unavailable' });
  ok(p.api.S.stale === true && p.api.S.screen === e.screen,
     e.name + ': the refresh failed after the person moved on, so the page is stale and the screen stays');

  const html = p.html(), screen = p.api.S.screen, ctx = p.api.S.ctx, n = p.calls.length;
  const fields = Object.keys(e.fill).map(id => [id, p.nodes[id]]);
  const self = e.self ? e.self() : undefined;
  const selfBefore = self ? JSON.stringify({ d: self.disabled, t: self.textContent, m: self.m && self.m.textContent }) : '';
  p.api.run(e.call, self);
  ok(p.count(e.fn) === 0 && p.calls.length === n, e.name + ': nothing is sent to the server');
  ok(p.api.S.screen === screen && p.api.S.ctx === ctx && p.html() === html,
     e.name + ': the screen is not changed or repainted');
  ok(fields.every(f => p.nodes[f[0]] === f[1] && f[1].value === e.fill[f[0]]),
     e.name + ': what was typed is still there');
  if (self) ok(JSON.stringify({ d: self.disabled, t: self.textContent, m: self.m && self.m.textContent }) === selfBefore,
     e.name + ': the button pressed is left as it was');
  ok(/out of date/i.test(p.notice()) && /not sent/i.test(p.notice()) &&
     onclickFor(p.notice(), /^Read the desk again$/) === 'readDeskAgain()',
     e.name + ': the note at the top says it was not sent, with Read the desk again');

  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  ok(p.count('refreshV1') === 2 && p.html() === html, e.name + ': Read the desk again reads the desk, screen untouched');
  p.last('refreshV1').ok(refreshed(e.boot()));
  ok(p.api.S.stale === false && p.api.S.screen === screen && !/not sent/i.test(p.notice()),
     e.name + ': the read succeeds: the page is no longer stale');
  if (screen !== 'main') {
    ok(p.html() === html && fields.every(f => p.nodes[f[0]] === f[1] && f[1].value === e.fill[f[0]]),
       e.name + ': and the form is not repainted - what was typed is still there');
  }
  p.api.run(e.call, e.self ? e.self() : undefined);
  const sent = p.last(e.fn);
  ok(p.count(e.fn) === 1, e.name + ': the same press now sends it');
  const args = JSON.stringify(sent ? sent.args : []);
  ok(Object.keys(e.fill).every(id => args.indexOf(JSON.stringify(e.fill[id]).slice(1, -1)) >= 0),
     e.name + ': with what was typed');
}

// ---------------------------------------------------------------- //
section('review4 UI 4  The menu tools put their row back when the server answers');
// ---------------------------------------------------------------- //
[['refreshQueue', 'refreshValidationQueueV1', 'READY skills missing from OPEN'],
 ['syncMatrixEvidence', 'syncMatrixFromEvidenceV1', 'Logged skills stuck IN PROGRESS']].forEach(function (c) {
  ['ok', 'fail'].forEach(function (how) {
    const p = boot(divBoot());
    p.api.run("setDivTab('menu')");
    const row = menuRow(c[2]);
    p.api.run(c[0] + '(this)', row);
    ok(row.disabled === true && row.m.textContent === 'Working…', c[0] + ': the row says Working… while it runs');
    if (how === 'ok') p.last(c[1]).ok({ message: 'Done.' });
    else p.last(c[1]).fail({ message: 'The matrix could not be opened.' });
    ok(row.disabled === false && row.m.textContent === c[2],
       c[0] + ': ' + (how === 'ok' ? 'on success' : 'on failure') + ' the row is put back at once' +
       (how === 'ok' ? ', before the refresh after it answers' : ''));
  });
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
