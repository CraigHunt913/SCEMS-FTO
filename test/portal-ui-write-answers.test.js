// Field Training page - what happens when a write answers.
//
// review5 UI findings, against the real portal/Index.html with a fake DOM
// that paints as a browser does (every field in new markup is a new element
// holding only what the markup says) and a recording google.script.run whose
// calls the test answers:
//
//   1  Read the desk again came back on as soon as a write answered on an out
//      of date page, while that write's own refresh was still out. Pressed
//      then, it made the write's refresh be ignored and kept the write's own
//      screen up: a filed coaching note stayed in its box, one keystroke from
//      being filed twice, and an Advance form sat on "Saving...". It now
//      stays off until a read of the desk that is on its way has answered.
//   2  A coaching draft typed after a read of the desk lived only on the old
//      sheet object, so leaving and reopening the sheet cut it back.
//   3  Whether the person had moved on was decided by S.ctx identity, so
//      leaving a form and opening it again for the same thing counted as
//      never having moved. Screens are now numbered as they are opened.
//   4  The "not sent / what you typed is still here" wording stayed after the
//      person left the screen the write was held on.
//
// review6 UI findings:
//
//   1  Off the sheet a note was sent from, a draft or box was spent only if it
//      read exactly as the filed note, so one that began with it and went on
//      came back with the filed sentences in it and File coaching on. Now a
//      draft or box that begins with the filed note keeps only what was typed
//      after it, wherever the FTO is.
//   2  Once a write answered on a page that was not out of date, a keystroke
//      on the screen it was sent from turned that screen's send button
//      (still on "Saving...") back on while the write's own refresh was out,
//      and a press sent the same thing again. It now stays off until that
//      refresh has answered.
//   3  After a write was held on a form the person has since left, the
//      general note said "Nothing you have typed is lost", though what was
//      typed on that form was not kept. It now says so.
//
//   node test/portal-ui-write-answers.test.js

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
function div2Boot() {
  const b = divBoot();
  b.data.people.push(Object.assign({}, b.data.people[0], { name: 'Casey Example', phase: 'Phase 2', nextPhase: 'Phase 3',
    skills: [], needs: '' }));
  b.data.activeCount = 2;
  return b;
}
function divAt(phase, next) { const b = divBoot(); b.data.people[0].phase = phase; b.data.people[0].nextPhase = next; return b; }
/* The button in the note at the top, as painted. */
function noteButton(p) {
  const m = p.notice().match(/<button\b([^>]*)>([\s\S]*?)<\/button>/);
  return m ? { disabled: /\sdisabled\b/.test(m[1]), text: m[2].replace(/<[^>]+>/g, '') } : null;
}
function noteText(p) { return p.notice().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); }
/* A case that throws (a call the page never made) is a failure, not the end of the run. */
function guard(f) { try { f(); } catch (e) { ok(false, 'threw: ' + (e && e.message)); } }
function textareaIn(html, id) {
  const m = html.match(new RegExp('<textarea id="' + id + '"[^>]*>([\\s\\S]*?)</textarea>'));
  return m ? unescapeHtml(m[1]) : null;
}

// ---------------------------------------------------------------- //
section('review5 UI 1  Read the desk again stays off until the write\'s own refresh has answered');
// ---------------------------------------------------------------- //
/* The reviewer's b1 / q1: the FTO files a note for one trainee; the refresh
   after it fails while a note for a second trainee is in flight (alert only,
   out of date). The second note is filed, and Read the desk again - which the
   note at the top asks for - is pressed before that note's own refresh has
   answered. */
function coachingFiledWhileStale() {
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  const r1 = p.last('refreshV1');
  p.api.run('openTrainee(1)');
  p.nodes['coach-note'].value = 'Second note for Alex, about scene size-up.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Alex Bramble')");
  r1.fail({ message: 'Service unavailable' });
  ok(p.api.S.stale === true && p.api.S.busy === true, 'b1: out of date while the second note is in flight');
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Alex Bramble.' });
  return p;
}
/* Answers every read of the desk still out, newest first (a read pressed for
   lands before the older one it overtook, as in the reviewer's run). */
function answerReads(p, how, b) {
  p.calls.filter(c => c.fn === 'refreshV1' && !c.answered).reverse().forEach(function (c) {
    c.answered = true;
    if (how === 'ok') c.ok(refreshed(b)); else c.fail({ message: 'Service unavailable' });
  });
}
['ok', 'fail'].forEach(function (how) {
  const p = coachingFiledWhileStale();
  p.calls.filter(c => c.fn === 'refreshV1')[0].answered = true;
  ok(p.count('refreshV1') === 2, 'b1: the second note\'s own refresh is asked for');
  const b = noteButton(p);
  ok(b && b.disabled === true && /Reading the desk/.test(b.text) && /Reading the desk again now/.test(noteText(p)),
     'b1: while it is out, Read the desk again is off and the note says the desk is being read');
  p.api.run(onclickFor(p.notice(), /Read the desk/) || 'readDeskAgain()');
  ok(p.count('refreshV1') === 2, 'b1: pressing it anyway reads nothing, so that refresh is not overtaken');
  answerReads(p, how, ftoBoot());
  if (how === 'ok') {
    ok(p.api.S.screen === 'main' && p.api.S.stale === false && !/Saving/.test(p.html()) && !/coach-note/.test(p.html()),
       'b1: when it answers, the FTO still on that sheet is shown the desk - nothing is left on "Saving…"');
  } else {
    ok(p.api.S.screen === 'refreshFailed' && !/Saving/.test(p.html()) && !/coach-note/.test(p.html()),
       'b1: when it fails, "Could not refresh" replaces the sheet - nothing is left on "Saving…"');
  }
  // The FTO taps in whatever box is up (oninput), then presses File coaching.
  if (/coach-note/.test(p.html())) { p.api.run('syncCoachBtn()'); p.api.run("submitCoaching('Alex Bramble')"); }
  ok(p.count('createCoachingV1') === 2, 'b1 (' + how + '): the filed note is not filed a second time');
  if (how === 'fail') {
    p.api.run(onclickFor(p.html(), /^Try again$/));
    answerReads(p, 'ok', ftoBoot());
  }
  p.api.run('openTrainee(1)');
  ok(textareaIn(p.html(), 'coach-note') === '' && p.nodes['coach-go'].disabled === true,
     'b1 (' + how + '): the sheet reopened has an empty box, with File coaching off');
  p.api.run("submitCoaching('Alex Bramble')");
  ok(p.count('createCoachingV1') === 2, 'b1 (' + how + '): nor from the sheet opened again');
});
{
  // The same write's refresh failing after the FTO went back to Tonight: only said; the button is back on.
  const p = coachingFiledWhileStale();
  const r2 = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  r2.fail({ message: 'Service unavailable' });
  const b = noteButton(p);
  ok(p.api.S.screen === 'main' && p.api.S.stale === true && b && b.disabled === false && b.text === 'Read the desk again',
     'once that refresh has answered (here, failed after the FTO moved on), Read the desk again is back on');
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  ok(p.count('refreshV1') === 3, 'and reads the desk');
}
{
  // q1, Division: a menu tool, then an advance in flight; the tool's refresh fails; the advance succeeds.
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const r1 = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.nodes['adv-why'].value = 'All Phase 1 evaluations at standard.';
  p.api.run('syncLifeBtns("adv")');
  p.api.run('submitAdvance()');
  r1.fail({ message: 'Service unavailable' });
  p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
  const r2 = p.last('refreshV1');
  const again = onclickFor(p.notice(), /Read the desk/);
  p.api.run(again || 'readDeskAgain()');
  ok(p.count('refreshV1') === 2 && noteButton(p).disabled === true,
     'q1: Read the desk again sends nothing while the advance\'s own refresh is out');
  r2.ok(refreshed(divAt('Phase 2', 'Phase 3')));
  ok(p.api.S.screen === 'main' && !/Saving/.test(p.html()) && !/adv-why/.test(p.html()),
     'q1: the advance\'s refresh shows the desk; the Advance form is not left on "Saving…"');
  p.api.run('openPerson(0)');
  ok(/Advance to Phase 3/.test(p.html()) && !/Advance to Phase 2/.test(p.html()),
     'q1: and the sheet offers the next step, not the one just taken');
}
{
  // Any read of the desk on its way counts: a plain refresh too (a stale refusal's, Back to my record).
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const r1 = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /^Decide$/));
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run('syncDecideBtns()');
  p.api.run('approve()');
  r1.fail({ message: 'Service unavailable' });
  p.last('approveSignoffV1').fail({ message: 'That row is SIGNED OFF, not OPEN. Nothing was written.' });
  ok(p.count('refreshV1') === 2 && noteButton(p).disabled === true,
     'a stale refusal\'s own refresh is out: Read the desk again is off');
  p.api.run('readDeskAgain()');
  ok(p.count('refreshV1') === 2, 'and sends nothing');
  p.last('refreshV1').ok(refreshed(divBoot()));
  ok(p.api.S.screen === 'main' && p.api.S.stale === false && p.notice() === '', 'its answer shows the desk');
}

// ---------------------------------------------------------------- //
section('review5 UI 2  A coaching draft typed after a read of the desk is kept on the desk\'s entries');
// ---------------------------------------------------------------- //
/* The reviewer's q4: a sheet is kept up while the desk is read underneath
   (Read the desk again, or a refresh that answers after the FTO moved on).
   The FTO keeps typing, leaves the sheet and opens it again. */
['Read the desk again', 'a refresh that answers after the FTO moved on'].forEach(function (via) {
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  const r1 = p.last('refreshV1');
  p.api.run('openTrainee(1)');
  p.nodes['coach-note'].value = 'Second note, part one.';
  p.api.run('syncCoachBtn()');
  if (via === 'Read the desk again') {
    r1.fail({ message: 'Service unavailable' });
    p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
    p.last('refreshV1').ok(refreshed(ftoBoot()));
  } else {
    r1.ok(refreshed(ftoBoot()));
  }
  ok(p.api.S.screen === 'trainee' && /Desk updated/.test(p.notice()), 'q4 (' + via + '): the sheet is kept');
  p.nodes['coach-note'].value = 'Second note, part one. And part two, typed after the read.';
  p.api.run('syncCoachBtn()');                         // as the box's oninput does
  ok(p.api.BOOT.data.trainees[1].coachDraft === 'Second note, part one. And part two, typed after the read.',
     'q4 (' + via + '): what is typed after the read is on the trainee\'s entry in the desk as it is now');
  ok(!p.api.BOOT.data.trainees[0].coachDraft, 'q4 (' + via + '): and on no other trainee\'s');
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  p.api.run('openTrainee(1)');
  ok(textareaIn(p.html(), 'coach-note') === 'Second note, part one. And part two, typed after the read.',
     'q4 (' + via + '): leaving the sheet and opening it again shows all of it');
  p.api.run("submitCoaching('Alex Bramble')");
  ok(p.last('createCoachingV1').args[1] === 'Second note, part one. And part two, typed after the read.',
     'q4 (' + via + '): and File coaching sends all of it');
});
{
  // "Show the desk as it is now" is the other way off the kept sheet.
  const p = boot(ftoBoot());
  p.api.run('reload()');                               // a read asked for on Tonight
  p.api.run('openTrainee(1)');
  p.nodes['coach-note'].value = 'Part one.';
  p.api.run('syncCoachBtn()');
  p.last('refreshV1').ok(refreshed(ftoBoot()));
  ok(p.api.S.screen === 'trainee' && /Desk updated/.test(p.notice()), 'q4: the sheet is kept');
  p.nodes['coach-note'].value = 'Part one. Part two.';
  p.api.run('syncCoachBtn()');
  p.api.run(onclickFor(p.notice(), /Show the desk as it is now/));
  p.api.run('openTrainee(1)');
  ok(textareaIn(p.html(), 'coach-note') === 'Part one. Part two.',
     'q4: through "Show the desk as it is now" too');
}

// ---------------------------------------------------------------- //
section('review5 UI 3  Leaving a screen and opening it again while a write is in flight is moving on');
// ---------------------------------------------------------------- //
/* The reviewer's q2: S.ctx is the same (null for a reflection, the same desk
   entry for a sheet), so by S.ctx identity the person had never moved. */
guard(function () {
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^File it$/));
  p.nodes.q1.value = 'First reflection.';
  p.api.run('syncReflectBtn()');
  p.api.run('sendReflection()');
  p.api.run(onclickFor(p.html(), /Back/));
  p.api.run(onclickFor(p.html(), /^File it$/));
  p.nodes.q2.value = 'Second reflection, typed while the first was sending.';
  p.api.run('syncReflectBtn()');
  const form = p.html(), q2 = p.nodes.q2;
  p.last('submitReflectionV1').ok({ ref: 'RF-1' });
  ok(p.api.S.screen === 'reflect' && p.html() === form && p.nodes.q2 === q2 &&
     q2.value === 'Second reflection, typed while the first was sending.',
     'q2: the first reflection answering does not put its receipt over the second one being typed');
  ok(p.alerts.some(a => /filed as RF-1/.test(a)) && p.count('refreshV1') === 1,
     'q2: it is said, and the desk is read underneath');
  ok(p.nodes.send.disabled === false, 'q2: the second one can be sent without a further keystroke');
  p.last('refreshV1').ok(refreshed(traineeBoot()));
  ok(p.api.S.screen === 'reflect' && p.html() === form && /Desk updated/.test(p.notice()),
     'q2: nor does the read underneath, when it answers');
  p.api.run('sendReflection()');
  ok(p.count('submitReflectionV1') === 2 &&
     p.last('submitReflectionV1').args[0].wasHard === 'Second reflection, typed while the first was sending.',
     'q2: and Submit files the second one');
});
guard(function () {
  // The same trainee's sheet opened again, and a different note typed in it.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'A second, different note for the same trainee.';
  p.api.run('syncCoachBtn()');
  const sheet = p.html(), box = p.nodes['coach-note'];
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  ok(p.api.S.screen === 'trainee' && p.html() === sheet && p.nodes['coach-note'] === box &&
     box.value === 'A second, different note for the same trainee.' && p.nodes['coach-go'].disabled === false,
     'q2: the first note answering leaves the reopened sheet, the second note in it, and File coaching on');
  ok(p.api.BOOT.data.trainees[0].coachDraft === 'A second, different note for the same trainee.',
     'q2: the second note is kept as the trainee\'s draft - only the filed one is spent');
  p.last('refreshV1').ok(refreshed(ftoBoot()));
  ok(p.api.S.screen === 'trainee' && p.html() === sheet && /Desk updated/.test(p.notice()),
     'q2: its refresh, succeeding, does not take the sheet to the desk');
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  p.api.run('openTrainee(0)');
  ok(textareaIn(p.html(), 'coach-note') === 'A second, different note for the same trainee.',
     'q2: and the sheet opened again still has it');
  p.api.run("submitCoaching('Jamie Rivers')");
  ok(p.count('createCoachingV1') === 2 && p.last('createCoachingV1').args[1] === 'A second, different note for the same trainee.',
     'q2: File coaching sends the second note');
});
guard(function () {
  // The same trainee's sheet opened again and left as it opened: it shows the note being sent. Once that is
  // filed it is spent there too - one press must not file it twice.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  p.api.run('openTrainee(0)');
  ok(p.nodes['coach-note'].value === 'First coaching note for the evening.' && p.nodes['coach-go'].disabled === true,
     'the sheet opened again shows the note being sent, with File coaching off while it is sent');
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  ok(p.api.S.screen === 'trainee' && p.nodes['coach-note'].value === '' && p.nodes['coach-go'].disabled === true &&
     !p.api.BOOT.data.trainees[0].coachDraft, 'once it is filed, its box is emptied and File coaching stays off');
  p.api.run("submitCoaching('Jamie Rivers')");
  ok(p.count('createCoachingV1') === 1, 'so it is not filed a second time');
});
guard(function () {
  // Still on the sheet it was sent from: the whole draft is spent, even text added to the box while it was sent.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.nodes['coach-note'].value = 'First coaching note for the evening. And one more line.';
  p.api.run('syncCoachBtn()');
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  p.last('refreshV1').ok(refreshed(ftoBoot()));
  p.api.run('openTrainee(0)');
  ok(p.api.S.screen === 'trainee' && textareaIn(p.html(), 'coach-note') === '',
     'the sheet a note was filed from gives way to the desk, and opens again empty');
});
guard(function () {
  // A repaint of the screen that is up is not moving on: the write still takes it to the desk.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'First coaching note for the evening.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.api.run('render()');                              // e.g. its forms arriving
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  p.last('refreshV1').ok(refreshed(ftoBoot()));
  ok(p.api.S.screen === 'main' && !p.api.BOOT.data.trainees[0].coachDraft,
     'a sheet only repainted during the write is still the write\'s own: the desk is shown');
});
guard(function () {
  // Advance opened again for the same trainee (S.ctx is the same person), and a reason typed.
  ['ok', 'fail'].forEach(function (how) {
    const p = boot(divBoot());
    p.api.run('openPerson(0)'); p.api.run('openAdvance()');
    p.nodes['adv-why'].value = 'All Phase 1 evaluations at standard.';
    p.api.run('syncLifeBtns("adv")');
    p.api.run('submitAdvance()');
    p.api.run(onclickFor(p.html(), /Back/));
    p.api.run('openAdvance()');
    p.nodes['adv-why'].value = 'Typed on the Advance form opened again.';
    p.api.run('syncLifeBtns("adv")');
    const form = p.html(), box = p.nodes['adv-why'];
    if (how === 'ok') p.last('advanceTraineePhaseV1').ok({ message: 'Sam Ledger is now in Phase 2.' });
    else p.last('advanceTraineePhaseV1').fail({ message: 'Sam Ledger is in Phase 2, which is not the phase you were looking at. Nothing was written.' });
    ok(p.api.S.screen === 'advance' && p.html() === form && p.nodes['adv-why'] === box &&
       box.value === 'Typed on the Advance form opened again.' && p.count('refreshV1') === 1,
       'Advance opened again: the first advance ' + (how === 'ok' ? 'succeeding' : 'refused as stale') +
       ' leaves the form and its reason, and reads the desk underneath');
    p.last('refreshV1').ok(refreshed(divAt('Phase 2', 'Phase 3')));
    ok(p.api.S.screen === 'advance' && p.html() === form && /Desk updated/.test(p.notice()),
       'Advance opened again (' + how + '): and the read answering leaves it too');
  });
});
guard(function () {
  // The context half of moving on: a stale refusal on one trainee's Advance answering while another's is open.
  const p = boot(div2Boot());
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  p.nodes['adv-why'].value = 'All Phase 1 evaluations at standard.';
  p.api.run('syncLifeBtns("adv")');
  p.api.run('submitAdvance()');
  p.api.run(onclickFor(p.html(), /Back/));
  p.api.run("S.screen='main';render()");
  p.api.run('openPerson(1)'); p.api.run('openAdvance()');
  p.nodes['adv-why'].value = 'All Phase 2 evaluations at standard.';
  p.api.run('syncLifeBtns("adv")');
  const form = p.html();
  p.last('advanceTraineePhaseV1').fail({ message: 'Sam Ledger is in Phase 2, which is not the phase you were looking at. Nothing was written.' });
  ok(p.api.S.screen === 'advance' && p.api.S.ctx.name === 'Casey Example' && p.html() === form &&
     p.alerts.some(a => /not the phase you were looking at/.test(a) && /left as it is/.test(a)) && p.count('refreshV1') === 1,
     'another trainee\'s Advance, opened since, stays as typed; the refusal is said and the desk read underneath');
  p.last('refreshV1').ok(refreshed(div2Boot()));
  ok(p.api.S.screen === 'advance' && p.api.S.ctx.name === 'Casey Example' && p.html() === form,
     'and stays when the read answers');
});
guard(function () {
  // Add an FTO lands on the Menu tab only for a person still on its form.
  const p = boot(divBoot());
  p.api.run('openAddFto()');
  p.nodes['af-name'].value = 'Pat Example'; p.nodes['af-email'].value = 'pat.example@example.org';
  p.api.run('submitAddFto()');
  p.api.run(onclickFor(p.html(), /Back/));
  p.api.run("setDivTab('waiting')");
  p.last('addFtoV1').ok({ message: 'Pat Example is on the roster.' });
  p.last('refreshV1').ok(refreshed(divBoot()));
  ok(p.api.S.screen === 'main' && p.api.S.divTab === 'waiting',
     'Add an FTO answering after the chief went to another tab leaves them on that tab');
  const q = boot(divBoot());
  q.api.run('openAddFto()');
  q.nodes['af-name'].value = 'Pat Example'; q.nodes['af-email'].value = 'pat.example@example.org';
  q.api.run('submitAddFto()');
  q.api.run(onclickFor(q.html(), /Back/));
  q.api.run('openAddFto()');
  q.nodes['af-name'].value = 'Lee Example';
  const form = q.html();
  q.last('addFtoV1').ok({ message: 'Pat Example is on the roster.' });
  q.last('refreshV1').ok(refreshed(divBoot()));
  ok(q.api.S.screen === 'addFto' && q.html() === form && q.nodes['af-name'].value === 'Lee Example',
     'and Add an FTO opened again keeps the next one being typed');
});

// ---------------------------------------------------------------- //
section('review5 UI 4  "Not sent, what you typed is still here" is said only on the screen it was held on');
// ---------------------------------------------------------------- //
/* The reviewer's q3: a write is held on an out of date page, and the person
   leaves the form. Advance, Release, Close, sign-off, reflection and Add a
   trainee keep no draft, so what was typed there is gone. */
function heldNote(n) { return /not sent/i.test(n) || /still here/i.test(n) || /send it again/i.test(n); }
guard(function () {
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const r1 = p.last('refreshV1');
  p.api.run('openPerson(0)');
  r1.fail({ message: 'Service unavailable' });
  p.api.run('openAdvance()');
  p.nodes['adv-why'].value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
  ok(p.count('advanceTraineePhaseV1') === 0 && /not sent/i.test(noteText(p)) && /still here/i.test(noteText(p)),
     'q3: held on the Advance form, the note says it was not sent and the reason is still here');
  p.api.run(onclickFor(p.html(), /Back/));
  ok(p.api.S.screen === 'person' && !heldNote(noteText(p)) && /changes are paused/i.test(noteText(p)) &&
     /Press Read the desk again\./.test(noteText(p)) && noteButton(p).text === 'Read the desk again',
     'q3: Back on the person sheet the note says only that changes are paused, with Read the desk again');
  p.api.run("S.screen='main';render()");
  ok(p.api.S.screen === 'main' && !heldNote(noteText(p)) && /changes are paused/i.test(noteText(p)),
     'q3: and so on the desk');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  ok(p.nodes['adv-why'].value === '' && !heldNote(noteText(p)) && /changes are paused/i.test(noteText(p)),
     'q3: and on the Advance form opened again, whose box is empty - it says nothing is still there');
  p.nodes['adv-why'].value = 'Typed again on the reopened form.';
  p.api.run('submitAdvance()');
  ok(p.count('advanceTraineePhaseV1') === 0 && /not sent/i.test(noteText(p)) && /still here/i.test(noteText(p)),
     'q3: a write held on that form is said there, as before');
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  p.last('refreshV1').ok(refreshed(divBoot()));
  ok(!p.api.S.blockedTry && !heldNote(noteText(p)) && p.api.S.screen === 'advance' &&
     p.nodes['adv-why'].value === 'Typed again on the reopened form.',
     'q3: a successful read forgets the held write; the form and its reason stay');
});
guard(function () {
  // A reflection held, then Back: the desk does not say it is still there.
  const p = boot(traineeBoot());
  p.api.run(onclickFor(p.html(), /^Got it$/), fakeButton('Got it'));
  p.last('ackCoachingV1').ok({ ok: true });
  const pending = p.last('refreshV1');
  p.api.run(onclickFor(p.html(), /^File it$/));
  p.nodes.q2.value = 'Radio report timing.';
  pending.fail({ message: 'Service unavailable' });
  p.api.run('sendReflection()');
  ok(p.count('submitReflectionV1') === 0 && /still here/i.test(noteText(p)), 'a reflection held on its form is said there');
  p.api.run(onclickFor(p.html(), /Back/));
  ok(p.api.S.screen === 'main' && !heldNote(noteText(p)) && /changes are paused/i.test(noteText(p)),
     'and not on the desk the trainee went back to');
  p.api.run(onclickFor(p.html(), /^File it$/));
  ok(!heldNote(noteText(p)), 'nor on a reflection form opened again, which is empty');
});
guard(function () {
  // On the desk, a menu tool held stays said while the desk is up - switching tabs is not leaving it.
  const p = boot(divBoot());
  staleOnTheDesk(p);
  p.api.run("setDivTab('menu')");
  p.api.run('refreshQueue(this)', menuRow('READY skills missing from OPEN'));
  ok(p.count('refreshValidationQueueV1') === 0 && /not sent/i.test(noteText(p)), 'a menu tool held on the desk is said');
  p.api.run("setDivTab('waiting')");
  ok(/not sent/i.test(noteText(p)), 'and still said on another tab of the same desk');
  p.api.run('openPerson(0)');
  ok(!heldNote(noteText(p)), 'but not on a person sheet opened from it');
});
function staleOnTheDesk(p) {
  p.api.run('reload()');
  const pending = p.last('refreshV1');
  p.api.run('openPerson(0)');
  p.api.run("S.screen='main';render()");
  pending.fail({ message: 'Service unavailable' });
}

// ---------------------------------------------------------------- //
section('review6 UI 1  A filed note is spent wherever it is, even with more typed after it');
// ---------------------------------------------------------------- //
/* The reviewer's b6 / r6a: a draft or box that begins with the filed note
   came back with the filed sentences in it and File coaching on, once the
   FTO had left the sheet it was sent from. One press filed them twice. */
const NOTE1 = 'First coaching note for the evening.';
const ADDED = 'And one more line, typed while it was sent.';
/* Presses File coaching as a browser would: only when the button is on. */
function pressCoach(p, name) {
  if (p.nodes['coach-go'] && p.nodes['coach-go'].disabled === false) p.api.run("submitCoaching('" + name + "')");
}
function filedTwice(p) { return p.calls.filter(c => c.fn === 'createCoachingV1' && c.args[1].indexOf(NOTE1) >= 0).length > 1; }
['before its refresh answers', 'after its refresh answers'].forEach(function (when) {
  guard(function () {
    // (a) Extended on the note's own sheet while it was sent, then left.
    const p = boot(ftoBoot());
    p.api.run('openTrainee(0)');
    p.nodes['coach-note'].value = NOTE1;
    p.api.run('syncCoachBtn()');
    p.api.run("submitCoaching('Jamie Rivers')");
    p.nodes['coach-note'].value = NOTE1 + ' ' + ADDED;
    p.api.run('syncCoachBtn()');
    p.api.run(onclickFor(p.html(), /Back to Tonight/));
    p.api.run('openTrainee(1)');
    p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
    if (when === 'after its refresh answers') p.last('refreshV1').ok(refreshed(ftoBoot()));
    ok(p.api.S.screen === 'trainee' && p.api.S.ctx.name === 'Alex Bramble',
       'extended then left (' + when + '): the other trainee\'s sheet is left up');
    p.api.run(onclickFor(p.html(), /Back to Tonight/));
    p.api.run('openTrainee(0)');
    const box = textareaIn(p.html(), 'coach-note');
    ok(box !== null && box.indexOf(NOTE1) < 0,
       'extended then left (' + when + '): the sheet opened again does not hold the filed note');
    ok(box === ADDED, 'extended then left (' + when + '): only what was added after it is kept');
    pressCoach(p, 'Jamie Rivers');
    ok(!filedTwice(p), 'extended then left (' + when + '): File coaching cannot send the filed sentences again');
  });
  guard(function () {
    // (b) The same trainee's sheet opened again during the write, and the note in it extended.
    const p = boot(ftoBoot());
    p.api.run('openTrainee(0)');
    p.nodes['coach-note'].value = NOTE1;
    p.api.run('syncCoachBtn()');
    p.api.run("submitCoaching('Jamie Rivers')");
    p.api.run(onclickFor(p.html(), /Back to Tonight/));
    p.api.run('openTrainee(0)');
    ok(p.nodes['coach-note'].value === NOTE1, 'reopened and extended: the sheet opened again shows the note being sent');
    p.nodes['coach-note'].value = NOTE1 + ' ' + ADDED;
    p.api.run('syncCoachBtn()');
    p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
    if (when === 'after its refresh answers') p.last('refreshV1').ok(refreshed(ftoBoot()));
    ok(p.api.S.screen === 'trainee' && p.nodes['coach-note'].value === ADDED,
       'reopened and extended (' + when + '): the box keeps only what was added after the filed note');
    ok(p.api.BOOT.data.trainees[0].coachDraft === ADDED,
       'reopened and extended (' + when + '): and so does the trainee\'s draft');
    pressCoach(p, 'Jamie Rivers');
    ok(!filedTwice(p), 'reopened and extended (' + when + '): File coaching cannot send the filed sentences again');
    ok(p.count('createCoachingV1') === 2 && p.last('createCoachingV1').args[1] === ADDED,
       'reopened and extended (' + when + '): it sends only what was added');
  });
});
guard(function () {
  // Still on the sheet it was sent from: its box is spent too, so a keystroke cannot put the filed note back
  // into the draft that a sheet opened later is painted from (here, after its refresh failed).
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = NOTE1;
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  ok(p.api.S.screen === 'trainee' && p.nodes['coach-note'].value.indexOf(NOTE1) < 0,
     'still on its sheet: once it is filed, the box no longer holds the filed note');
  p.nodes['coach-note'].value += ' ';                  // a keystroke
  p.api.run('syncCoachBtn()');
  ok(!p.api.BOOT.data.trainees[0].coachDraft || p.api.BOOT.data.trainees[0].coachDraft.indexOf(NOTE1) < 0,
     'still on its sheet: a keystroke does not put the filed note back into the trainee\'s draft');
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'refreshFailed', 'its refresh failing takes the sheet down');
  p.api.run(onclickFor(p.html(), /^Try again$/));
  p.last('refreshV1').ok(refreshed(ftoBoot()));
  p.api.run('openTrainee(0)');
  const box = textareaIn(p.html(), 'coach-note');
  ok(box !== null && box.indexOf(NOTE1) < 0 && p.nodes['coach-go'].disabled === true,
     'still on its sheet: the sheet opened again does not hold the filed note, and File coaching is off');
  pressCoach(p, 'Jamie Rivers');
  ok(p.count('createCoachingV1') === 1, 'still on its sheet: so it is not filed a second time');
});

// ---------------------------------------------------------------- //
section('review6 UI 2  While a write\'s own refresh is out, typing does not turn its screen\'s send button back on');
// ---------------------------------------------------------------- //
/* The reviewer's b6 window / r6b: a page that is not out of date; the write
   answers and its own refresh is out, with the screen it was sent from still
   up. One keystroke turned the send button (still on "Saving...") back on,
   and a press sent the same thing again. */
const PAIR6 = { trainee: 'Jamie Rivers', tab: '02 FTO SHIFT EVAL RAW', dupKey: 'k1', source: '02 FTO SHIFT EVAL RAW',
  why: 'Two evaluations for the same shift', sides: [
    { row: 3, when: 'Aug 18', by: 'Dana Whitlock', fields: [{ label: 'Strength', value: 'Calm.' }] },
    { row: 4, when: 'Aug 18', by: 'Dana Whitlock', fields: [{ label: 'Strength', value: 'Calm on scene.' }] }] };
const OWN_SCREEN = [
  { name: 'coaching', boot: ftoBoot, open: p => p.api.run('openTrainee(0)'),
    box: 'coach-note', text: 'Lead the radio report with the vitals, then the story.', sync: 'syncCoachBtn()',
    call: "submitCoaching('Jamie Rivers')", fn: 'createCoachingV1', answer: { message: 'Coaching filed.' },
    buttons: { 'coach-go': "submitCoaching('Jamie Rivers')" }, screen: 'trainee' },
  { name: 'Advance', boot: divBoot, open: p => { p.api.run('openPerson(0)'); p.api.run('openAdvance()'); },
    box: 'adv-why', text: 'All Phase 1 evaluations at standard.', sync: 'syncLifeBtns("adv")',
    call: 'submitAdvance()', fn: 'advanceTraineePhaseV1', answer: { message: 'Sam Ledger is now in Phase 2.' },
    buttons: { 'adv-go': 'submitAdvance()' }, screen: 'advance' },
  { name: 'Release', boot: phase4Boot, open: p => { p.api.run('openPerson(0)'); p.api.run('openRelease()'); },
    box: 'rel-why', text: 'Completed all phases and every required skill.', sync: 'syncLifeBtns("rel")',
    call: 'submitRelease()', fn: 'releaseTraineeV1', answer: { message: 'Rosa Quill is released.' },
    buttons: { 'rel-go': 'submitRelease()' }, screen: 'release' },
  { name: 'Close', boot: divBoot, open: p => { p.api.run('openPerson(0)'); p.api.run('openCloseTrainee()'); },
    box: 'close-why', text: 'Resigned from the service.', sync: 'syncLifeBtns("close")',
    call: 'submitCloseTrainee()', fn: 'closeTraineeV1', answer: { message: 'Sam Ledger is closed.' },
    buttons: { 'close-go': 'submitCloseTrainee()' }, screen: 'closeTrainee' },
  { name: 'Accept on tracker', boot: divBoot,
    open: p => { p.api.run('openPerson(0)'); p.api.run(onclickFor(p.html(), /^Accept on tracker$/)); },
    box: 'acceptWhy', text: 'Four successful attempts on separate shifts.', sync: 'syncAcceptBtn()',
    call: 'submitAcceptSkill()', fn: 'acceptSkillV1', answer: 'Accepted on the tracker.',
    buttons: { acceptGo: 'submitAcceptSkill()' }, screen: 'acceptSkill' },
  { name: 'Approve sign-off', boot: divBoot, open: p => p.api.run(onclickFor(p.html(), /^Decide$/)),
    box: 'why', text: 'Evidence meets the bar on separate days.', sync: 'syncDecideBtns()',
    call: 'approve()', fn: 'approveSignoffV1', answer: 'Signed off.', buttons: { ap: 'approve()', ret: 'returnSkill()' }, screen: 'signoff' },
  { name: 'Return for more evidence', boot: divBoot, open: p => p.api.run(onclickFor(p.html(), /^Decide$/)),
    box: 'why', text: 'Two of the attempts were on the same shift.', sync: 'syncDecideBtns()',
    call: 'returnSkill()', fn: 'returnSignoffV1', answer: 'Returned.', buttons: { ap: 'approve()', ret: 'returnSkill()' }, screen: 'signoff' },
  { name: 'Settle', boot: divBoot, open: p => { p.api.run('openSettle(0)'); p.last('duplicatePairDetailV1').ok(PAIR6); },
    box: 'settleWhy', text: 'The same shift filed twice by mistake.', sync: 'syncSettleBtns()',
    call: "doSettle('BOTH_STAND')", fn: 'settleDuplicateV1', answer: { message: 'Settled.' },
    buttons: { sbBoth: "doSettle('BOTH_STAND')", sbNot: "doSettle('NOT_CONFLICT')" }, screen: 'settle' }
];
OWN_SCREEN.forEach(function (e) {
  guard(function () {
    const p = boot(e.boot());
    e.open(p);
    p.nodes[e.box].value = e.text;
    p.api.run(e.sync);
    p.api.run(e.call);
    ok(p.count(e.fn) === 1, e.name + ': sent');
    p.last(e.fn).ok(e.answer);
    ok(p.api.S.screen === e.screen && p.api.S.stale === false && p.api.S.busy === false && p.count('refreshV1') === 1,
       e.name + ': answered on a page that is not out of date; its own refresh is out, its screen still up');
    p.nodes[e.box].value += ' Another sentence typed now.';   // a keystroke, as the box's oninput runs
    p.api.run(e.sync);
    const ids = Object.keys(e.buttons);
    ok(ids.every(id => p.nodes[id].disabled === true),
       e.name + ': typing then does not turn ' + ids.join(' / ') + ' back on');
    const sent = p.calls.length;
    // Pressed as a browser would: a button that is off does nothing.
    ids.forEach(function (id) { if (p.nodes[id].disabled === false) p.api.run(e.buttons[id]); });
    ok(p.calls.length === sent && p.count(e.fn) === 1, e.name + ': so a press sends nothing a second time');
    p.last('refreshV1').ok(refreshed(e.boot()));
    ok(p.api.S.screen === 'main', e.name + ': its refresh shows the desk, as before');
  });
});
guard(function () {
  // Only the write's own screen: a form opened since is put right when the write answers, as before.
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = NOTE1;
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  p.api.run('openTrainee(1)');
  p.nodes['coach-note'].value = 'Second note for Alex, about scene size-up.';
  p.api.run('syncCoachBtn()');
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  ok(p.count('refreshV1') === 1 && p.nodes['coach-go'].disabled === false,
     'another trainee\'s sheet, opened since: File coaching is on while the first note\'s refresh is out');
  p.nodes['coach-note'].value += ' More.';
  p.api.run('syncCoachBtn()');
  ok(p.nodes['coach-go'].disabled === false, 'and typing there keeps it on');
});
guard(function () {
  // Once the refresh has answered, the own-screen hold is over (here the screen is kept: a newer write started).
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = NOTE1;
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  p.last('createCoachingV1').ok({ message: 'Coaching filed for Jamie Rivers.' });
  p.last('refreshV1').fail({ message: 'Service unavailable' });
  ok(p.api.S.screen === 'refreshFailed' && !p.api.run('readingDesk_()'),
     'its refresh answering (here, failing) ends the read, so nothing is held for it any more');
});

// ---------------------------------------------------------------- //
section('review6 UI 3  After leaving the form a write was held on, the note does not say nothing typed is lost');
// ---------------------------------------------------------------- //
/* The reviewer's r6c: after a write was held on the Advance form and the
   person went Back, the general note said "Nothing you have typed is lost",
   but the reason typed on that form was not kept. */
function notKeptNote(n) { return /what you typed on the form you left was not kept/i.test(n); }
function staleOnAdvance(p) {
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const r1 = p.last('refreshV1');
  p.api.run('openPerson(0)');
  r1.fail({ message: 'Service unavailable' });
  p.api.run('openAdvance()');
  p.nodes['adv-why'].value = 'All Phase 1 evaluations at standard.';
  p.api.run('submitAdvance()');
}
guard(function () {
  const p = boot(divBoot());
  staleOnAdvance(p);
  ok(p.count('advanceTraineePhaseV1') === 0 && /still here/i.test(noteText(p)) && !notKeptNote(noteText(p)),
     'r6c: held on the Advance form, the note says what was typed is still here');
  p.api.run(onclickFor(p.html(), /Back/));
  ok(p.api.S.screen === 'person' && !/Nothing you have typed is lost/i.test(noteText(p)),
     'r6c: Back on the person sheet, the note no longer says nothing typed is lost');
  ok(notKeptNote(noteText(p)) && /changes are paused/i.test(noteText(p)) && !heldNote(noteText(p)) &&
     noteButton(p).text === 'Read the desk again',
     'r6c: it says plainly that what was typed on the form that was left was not kept');
  p.api.run("S.screen='main';render()");
  ok(!/Nothing you have typed is lost/i.test(noteText(p)) && notKeptNote(noteText(p)), 'r6c: and so on the desk');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  ok(p.nodes['adv-why'].value === '' && !/Nothing you have typed is lost/i.test(noteText(p)) && notKeptNote(noteText(p)),
     'r6c: and on the Advance form opened again, whose box is empty');
  p.api.run(onclickFor(p.notice(), /^Read the desk again$/));
  p.last('refreshV1').ok(refreshed(divBoot()));
  ok(p.notice() === '' || !notKeptNote(noteText(p)), 'r6c: a successful read forgets the held write and says no more of it');
});
guard(function () {
  // Out of date with nothing held: the general note still says nothing typed is lost (the screen is never repainted).
  const p = boot(divBoot());
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  const r1 = p.last('refreshV1');
  p.api.run('openPerson(0)'); p.api.run('openAdvance()');
  r1.fail({ message: 'Service unavailable' });
  ok(/Nothing you have typed is lost/i.test(noteText(p)) && !notKeptNote(noteText(p)),
     'nothing held: the general note is as before');
});
guard(function () {
  // A coaching note held on the trainee's sheet is kept as the trainee's draft, so leaving that sheet loses nothing.
  const p = boot(ftoBoot());
  p.api.run('reload()');
  const r1 = p.last('refreshV1');
  p.api.run('openTrainee(0)');
  r1.fail({ message: 'Service unavailable' });
  p.nodes['coach-note'].value = 'Lead the radio report with the vitals, then the story.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  ok(p.count('createCoachingV1') === 0 && /still here/i.test(noteText(p)), 'a coaching note held on its sheet is said there');
  p.api.run(onclickFor(p.html(), /Back to Tonight/));
  ok(/Nothing you have typed is lost/i.test(noteText(p)) && !notKeptNote(noteText(p)),
     'Back on Tonight, the note does not say it was not kept');
  p.api.run('openTrainee(0)');
  ok(textareaIn(p.html(), 'coach-note') === 'Lead the radio report with the vitals, then the story.',
     'because it was: the sheet opened again still has the note');
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
