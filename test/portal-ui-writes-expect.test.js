// Field Training page - sign-off and append writes, round 8. Invented people only.
//
//   D2  Interface D (shared rule V): Approve and Return send `expect`, the desk
//       row the screen showed - { trainee, skill, requestId, requested } - and
//       treat both server refusals ('This request has changed since you
//       opened it. Nothing was written.' and 'Reload the page and try again.
//       Nothing was written.') as stale refusals: the desk is read again.
//   D8  Interface E (shared rule W): a reflection, a coaching note and an
//       acknowledgement carry a writeId made once per intended submission and
//       sent again on a retry; a duplicate:true answer is shown as 'Already
//       saved'.
//
// Runs the real portal/Index.html with a fake DOM and a recording
// google.script.run (the harness of test/portal-ui-write-answers.test.js).
//
//   node test/portal-ui-writes-expect.test.js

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
              detailLoaded: true, skills: [] };
  return { version: 'portal-test', mode: 'LIVE', mayWrite: true,
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 1, closedCount: 0, queueCount: 2,
            queue: [{ row: 5, trainee: 'Jamie Rivers', skill: 'Intubation', evidence: '4 of 4 successful',
                      since: '2 days ago', requestId: 'QR-1', hoursLeft: 30, clockPct: 40 },
                    { row: 6, trainee: 'Alex Bramble', skill: 'Tourniquet', evidence: '3 of 3 successful',
                      since: '3 days ago', requestId: '', hoursLeft: 20, clockPct: 30 }],
            people: [P], incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false,
            inboxLoaded: true, officers: [{ name: 'Dana Whitlock' }] },
    error: '', errorCode: '' };
}
function traineeBoot() {
  return { version: 'portal-test', mode: 'STAGING', mayWrite: true,
    viewer: { email: 'jamie@example.org', role: 'TRAINEE', name: 'Jamie Rivers', ok: true, why: '' },
    data: { name: 'Jamie Rivers', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 2', dayInPhase: 12,
            evalCount: 3, evalAvg: 3.8, signed: 1, forms: [], skills: [], freshness: [],
            nextMoves: [{ title: 'Your reflection is due', blurb: 'Last one was 8 days ago.', urgency: 'due', action: 'reflect' }],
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
function guard(f) { try { f(); } catch (e) { ok(false, 'threw: ' + (e && e.stack || e)); } }
function decide(p, which) {
  p.api.run("openSignoff(" + which.row + "," + JSON.stringify(which.trainee) + "," + JSON.stringify(which.skill) +
    ",'evidence'," + JSON.stringify(which.requestId) + ")");
  p.nodes.why.value = 'Evidence meets the bar on separate days.';
  p.api.run('syncDecideBtns()');
}

// ---------------------------------------------------------------- //
section('D2 / Interface D  Approve and Return say which request they mean');
// ---------------------------------------------------------------- //
[['approve()', 'approveSignoffV1'], ['returnSkill()', 'returnSignoffV1']].forEach(function (c) {
  guard(function () {
    const b = divBoot();
    [b.data.queue[0], b.data.queue[1]].forEach(function (q) {
      const p = boot(b);
      decide(p, q);
      p.api.run(c[0]);
      const call = p.last(c[1]);
      ok(call && call.args.length === 4 && call.args[0] === q.row && call.args[2] === q.requestId,
         c[1] + ' (' + q.trainee + '): row, reason and REQUEST ID are sent as before');
      const e = call && call.args[3];
      ok(e && e.trainee === q.trainee && e.skill === q.skill && e.requestId === q.requestId && e.requested === q.since,
         c[1] + ' (' + q.trainee + '): and the desk row it showed: ' + JSON.stringify(e));
    });
  });
});
[['This request has changed since you opened it. Nothing was written. Row 5 on 20 SKILL VALIDATION QUEUE now holds a different trainee.', 'changed'],
 ['This screen did not say which request it was showing. Reload the page and try again. Nothing was written.', 'no expect'],
 ['Error: This request has changed since you opened it. Nothing was written.', 'changed, with an Error: prefix']].forEach(function (m) {
  [['approve()', 'approveSignoffV1'], ['returnSkill()', 'returnSignoffV1']].forEach(function (c) {
    guard(function () {
      const p = boot(divBoot());
      decide(p, divBoot().data.queue[0]);
      const reads = p.count('refreshV1');
      p.api.run(c[0]);
      p.last(c[1]).fail({ message: m[0] });
      ok(p.count('refreshV1') === reads + 1 && p.api.S.screen === 'main',
         c[1] + ' refused (' + m[1] + '): a stale refusal - the desk is read again, not left on the decision');
      ok(p.alerts.some(a => a.indexOf('Nothing was written') >= 0) && !/id="why"/.test(p.html()),
         c[1] + ' refused (' + m[1] + '): the person is told nothing was written');
    });
  });
});
guard(function () {
  // Cleanup P6e: this assertion used to say the evidence-gate refusal keeps
  // the decision screen. That left a plain Approve on a skill the matrix no
  // longer calls ready, so the gate refusal is now a stale refusal: the desk
  // is read again (see test/portal-ui-clean-gate.test.js).
  const p = boot(divBoot());
  decide(p, divBoot().data.queue[0]);
  const reads = p.count('refreshV1');
  p.api.run('approve()');
  p.last('approveSignoffV1').fail({ message: 'The matrix does not call this READY FOR VALIDATION (it reads "IN PROGRESS"). Nothing was written.' });
  ok(p.count('refreshV1') === reads + 1 && p.api.S.screen === 'main', 'an evidence-gate refusal is a stale refusal: the desk is read again');
});
guard(function () {
  // Any other refusal keeps the screen and the reason, as before.
  const p = boot(divBoot());
  decide(p, divBoot().data.queue[0]);
  const reads = p.count('refreshV1');
  p.api.run('approve()');
  p.last('approveSignoffV1').fail({ message: 'The tracker is busy. Try again in a minute. Nothing was written.' });
  ok(p.count('refreshV1') === reads && p.api.S.screen === 'signoff', 'any other refusal keeps the decision screen (not stale)');
});

// ---------------------------------------------------------------- //
section('D8 / Interface E  One writeId per intended submission; "Already saved"');
// ---------------------------------------------------------------- //
function reflect(p, words) {
  p.api.run("S.screen='reflect';render()");
  p.nodes.q1.value = words; p.nodes.q2.value = ''; p.nodes.q3.value = '';
  p.api.run('syncReflectBtn()');
  p.api.run('sendReflection()');
  return p.last('submitReflectionV1');
}
guard(function () {
  const p = boot(traineeBoot());
  const a = reflect(p, 'The handover was calm.');
  const id1 = a.args[1];
  ok(typeof id1 === 'string' && id1.length >= 8, 'a reflection is sent with a writeId (' + id1 + ')');
  a.fail({ message: 'Service unavailable' });
  const b = reflect(p, 'The handover was calm.');
  ok(b.args[1] === id1, 'sent again after a failure, the same words carry the same writeId');
  b.fail({ message: 'Service unavailable' });
  const c = reflect(p, 'The handover was calm, and the radio too.');
  ok(c.args[1] && c.args[1] !== id1, 'different words are a different submission: a new writeId');
  c.ok({ ok: true, duplicate: true, message: 'Already saved. Your reflection was on file already, so nothing was written again.' });
  ok(p.alerts.some(x => /Already saved/.test(x)), 'a duplicate answer is shown as Already saved');
  ok(p.api.S.screen !== 'receipt', 'and no new receipt is shown for it');
  p.last('refreshV1').ok({ viewer: traineeBoot().viewer, data: traineeBoot().data, mode: 'STAGING', mayWrite: true, error: '', errorCode: '' });
  const d = reflect(p, 'The handover was calm, and the radio too.');
  ok(d.args[1] && d.args[1] !== c.args[1], 'once answered, the same words again are a new submission: a new writeId');
  d.ok({ ref: 'RF-9', at: 'now' });
  ok(p.api.S.screen === 'receipt', 'a fresh filing still shows its receipt');
});
guard(function () {
  const p = boot(ftoBoot());
  p.api.run('openTrainee(0)');
  p.nodes['coach-note'].value = 'Lead the radio report with the vitals.';
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  const a = p.last('createCoachingV1');
  ok(a.args.length === 3 && typeof a.args[2] === 'string' && a.args[2].length >= 8, 'a coaching note is sent with a writeId');
  a.fail({ message: 'Service unavailable' });
  p.api.run('syncCoachBtn()');
  p.api.run("submitCoaching('Jamie Rivers')");
  const b = p.last('createCoachingV1');
  ok(b.args[2] === a.args[2], 'retried after a failure: the same writeId');
  b.ok({ ok: true, duplicate: true, message: 'Already saved. The coaching note for Jamie Rivers was on file already, so nothing was written again.' });
  ok(p.alerts.some(x => /Already saved/.test(x)), 'a duplicate answer is shown as Already saved');
  ok(p.count('refreshV1') >= 1, 'and the desk is read again');
});
guard(function () {
  const p = boot(divBoot());
  p.api.run("openAck('Sam Ledger','no evaluation in 9 days')");
  p.nodes.ackwhy.value = 'Evaluation booked for Friday.';
  p.api.run('sendAck()');
  const a = p.last('acknowledgeFindingV1');
  ok(a.args.length === 5 && typeof a.args[4] === 'string' && a.args[4].length >= 8, 'an acknowledgement is sent with a writeId');
  a.fail({ message: 'Service unavailable' });
  p.nodes.ackwhy.value = 'Evaluation booked for Friday.';
  p.api.run('sendAck()');
  const b = p.last('acknowledgeFindingV1');
  ok(b.args[4] === a.args[4], 'retried after a failure: the same writeId');
  b.ok({ ok: true, duplicate: true, message: 'Already saved. Your acknowledgement was on file already, so nothing was written again.' });
  ok(p.alerts.some(x => /Already saved/.test(x)), 'a duplicate answer is shown as Already saved');
  p.api.run("openAck('Sam Ledger','no evaluation in 9 days')");
  p.nodes.ackwhy.value = 'Evaluation booked for Friday.';
  p.api.run('sendAck()');
  ok(p.last('acknowledgeFindingV1').args[4] !== a.args[4], 'after it was answered, a new acknowledgement gets a new writeId');
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
