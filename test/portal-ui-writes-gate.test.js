// Field Training page - sign-off writes, round 8b. Invented people only.
//
//   F1  rule G on the screen (R8): a desk card, the decision screen and a
//       person-screen skill row offer a plain Approve / 'Ready to accept' /
//       Accept only when the server's gate opens with no override (gateReady,
//       sent with the matrix READINESS and SIGN-OFF it read). Anything else
//       says plainly that the tracker has not marked the skill ready for
//       validation, shows the counts as information only, and offers approval
//       only as an override: the typed reason is stamped [THRESHOLD OVERRIDE]
//       in front, as the tracker's own menu stamps it. No gateReady: no plain
//       approval (fail closed).
//   F2  the buttons count the reason as the server does: the marker,
//       invisible characters and whitespace do not count; punctuation alone
//       is not a reason.
//   F3  Approve and Return send the card's SKILL ID in `expect`.
//
// Runs the real portal/Index.html with a fake DOM and a recording
// google.script.run (the harness of test/portal-ui-writes-expect.test.js).
//
//   node test/portal-ui-writes-gate.test.js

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
function guard(f) { try { f(); } catch (e) { ok(false, 'threw: ' + (e && e.stack || e)); } }
const MARK = '[THRESHOLD OVERRIDE]';
const REASON = 'Observed directly on two separate shifts.';

/* ---------------- invented people only ---------------- */
const READY = { row: 5, trainee: 'Jamie Rivers', skill: 'Intubation', skillId: 'SK-2', evidence: '4 of 4 successful',
  bars: [{ label: 'Successful', have: 4, need: 1 }], since: '2 days ago', requestId: 'QR-1', hoursLeft: 30, clockPct: 40,
  readiness: 'READY FOR VALIDATION', signoff: '', matrixRow: true, gateReady: true };
const NOT_STARTED = { row: 6, trainee: 'Jamie Rivers', skill: 'Needle decompression', skillId: 'SK-4', evidence: '9 successful',
  bars: [{ label: 'Successful', have: 9, need: 1 }], since: '1 day ago', requestId: 'QR-4', hoursLeft: 50, clockPct: 70,
  readiness: 'NOT STARTED', signoff: '', matrixRow: true, gateReady: false };
const SIGNED_CELL = { row: 7, trainee: 'Alex Bramble', skill: 'Tourniquet', skillId: 'SK-6', evidence: '3 successful',
  since: '3 days ago', requestId: 'QR-6', hoursLeft: 20, clockPct: 30,
  readiness: 'READY FOR VALIDATION', signoff: 'Signed Off', matrixRow: true, gateReady: false };
const NO_ROW = { row: 8, trainee: 'Sam Ledger', skill: 'Skill Nine', skillId: 'SK-9', evidence: '2 successful',
  since: '4 days ago', requestId: '', hoursLeft: 10, clockPct: 10, readiness: '', signoff: '', matrixRow: false, gateReady: false };
// A card from a server that said nothing about the gate: never a plain approval.
const UNSAID = { row: 9, trainee: 'Alex Bramble', skill: 'Bag-valve-mask', evidence: '6 successful',
  since: '5 days ago', requestId: 'QR-5', hoursLeft: 5, clockPct: 5 };

function divBoot(queue, skills) {
  const P = { name: 'Jamie Rivers', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 2', fto: 'Dana Whitlock', shift: 'A',
              status: 'Active', dayInPhase: 4, nextPhase: 'Phase 3', canAdvance: true, releaseReady: false,
              phase4: false, clearance: {}, needs: '', forms: [], freshness: [], detailLoaded: true, skills: skills || [] };
  return { version: 'portal-test', mode: 'LIVE', mayWrite: true,
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 1, closedCount: 0, queueCount: (queue || []).length,
            queue: JSON.parse(JSON.stringify(queue || [])),
            people: [P], incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false,
            inboxLoaded: true, officers: [{ name: 'Dana Whitlock' }], formWaiting: { waiting: 0, list: [] }, duplicateSubs: [] },
    error: '', errorCode: '' };
}
function textOf(html) { return unescapeHtml(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' '); }
function openDecide(p) { p.api.run(onclickFor(p.html(), /^Decide$/)); }

// ---------------------------------------------------------------- //
section('F1  The desk card says what the tracker shows');
// ---------------------------------------------------------------- //
guard(function () {
  const p = boot(divBoot([READY]));
  const t = textOf(p.html());
  ok(/Ready for your sign-off/.test(t) && !/Not marked ready for validation/.test(t), 'READY FOR VALIDATION (gateReady): "Ready for your sign-off", as today');
});
[[NOT_STARTED, /The skills matrix reads “NOT STARTED”/], [SIGNED_CELL, /already shows this skill signed off/],
 [NO_ROW, /no row for this skill on the skills matrix/], [UNSAID, /has not marked this skill ready for validation/]].forEach(function (c) {
  guard(function () {
    const q = c[0];
    const p = boot(divBoot([q]));
    const t = textOf(p.html());
    // Cleanup P6c: a skill whose SIGN-OFF is already filled in is said to be
    // signed off, not "not marked ready" (this used to expect the latter).
    const label = q === SIGNED_CELL ? /Already signed off on the matrix/ : /Not marked ready for validation/;
    ok(!/Ready for your sign-off/.test(t) && label.test(t) && c[1].test(t) &&
       /information only/.test(t) && t.indexOf(MARK) >= 0,
       q.skill + ': the lead card says why the gate holds it, the counts are information only, approval only as an override');
    const p2 = boot(divBoot([READY, q]));
    const t2 = textOf(p2.html());
    ok(label.test(t2) && /approval only as an override/.test(t2),
       q.skill + ': the same on a card behind the lead');
  });
});

// ---------------------------------------------------------------- //
section('F1  The decision screen: Approve only on gateReady, otherwise an override stamped [THRESHOLD OVERRIDE]');
// ---------------------------------------------------------------- //
guard(function () {
  const p = boot(divBoot([READY]));
  openDecide(p);
  ok(p.api.S.screen === 'signoff' && p.nodes.ap.textContent === 'Approve sign-off' && !/Not marked ready/.test(p.html()),
     'READY: the decision screen offers "Approve sign-off", no override note');
  p.nodes.why.value = REASON; p.api.run('syncDecideBtns()');
  p.api.run('approve()');
  const call = p.last('approveSignoffV1');
  ok(call && call.args[1] === REASON, 'READY: the reason is sent as typed (no marker)');
  ok(call && call.args[3] && call.args[3].skillId === 'SK-2', 'F3: expect carries the card\'s SKILL ID (' + JSON.stringify(call && call.args[3]) + ')');
});
[NOT_STARTED, SIGNED_CELL, NO_ROW, UNSAID].forEach(function (q) {
  guard(function () {
    const p = boot(divBoot([q]));
    openDecide(p);
    const t = textOf(p.html());
    ok(p.api.S.screen === 'signoff' && p.nodes.ap.textContent === 'Approve as override' &&
       !/Approve sign-off/.test(t) &&
       (q === SIGNED_CELL ? /Already signed off on the matrix/ : /Not marked ready for validation/).test(t) && t.indexOf(MARK) >= 0 &&
       /information only/.test(t),
       q.skill + ': no plain "Approve sign-off"; the screen says why, and offers "Approve as override" stamped ' + MARK);
    p.nodes.why.value = REASON; p.api.run('syncDecideBtns()');
    ok(p.nodes.ap.disabled === false, q.skill + ': the override needs only a typed reason to be usable');
    p.api.run('approve()');
    const call = p.last('approveSignoffV1');
    ok(call && call.args[1] === MARK + ' ' + REASON, q.skill + ': the reason is sent stamped: ' + JSON.stringify(call && call.args[1]));
    ok(call && call.args[3] && call.args[3].skillId === (q.skillId || ''), q.skill + ': expect carries the SKILL ID the card had');
    call.fail({ message: 'Service unavailable' });
    ok(p.nodes.ap.textContent === 'Approve as override', q.skill + ': after a failure the button still says what it does');
  });
});
guard(function () {
  const p = boot(divBoot([NOT_STARTED]));
  openDecide(p);
  p.nodes.why.value = MARK + ' ' + REASON; p.api.run('syncDecideBtns()');
  p.api.run('approve()');
  ok(p.last('approveSignoffV1').args[1] === MARK + ' ' + REASON, 'a reason that already carries the marker is not stamped twice');
});
guard(function () {
  const p = boot(divBoot([NOT_STARTED]));
  openDecide(p);
  p.nodes.why.value = REASON; p.api.run('syncDecideBtns()');
  p.api.run('returnSkill()');
  const call = p.last('returnSignoffV1');
  ok(call && call.args[1] === REASON && call.args[3].skillId === 'SK-4', 'Return is not an approval: sent as typed, with the SKILL ID');
});

// ---------------------------------------------------------------- //
section('F1  The person screen: "Ready to accept" and Accept only on gateReady');
// ---------------------------------------------------------------- //
const SK_READY = { skill: 'Intubation', skillId: 'SK-2', readiness: 'READY FOR VALIDATION', signoff: '', gateReady: true, signed: false,
  bars: [{ label: 'Successful', have: 4, need: 1 }, { label: 'Independent', have: 2, need: 1 }] };
const SK_STALE = { skill: 'Needle decompression', skillId: 'SK-4', readiness: 'NOT STARTED', signoff: '', gateReady: false, signed: false,
  bars: [{ label: 'Successful', have: 9, need: 1 }, { label: 'Independent', have: 9, need: 1 }] };
const SK_STALE_IP = { skill: 'Chest decompression', skillId: 'SK-8', readiness: 'IN PROGRESS', signoff: '', gateReady: false, signed: false,
  bars: [{ label: 'Successful', have: 5, need: 1 }] };
const SK_BUILD = { skill: '12-lead acquisition', skillId: 'SK-3', readiness: 'IN PROGRESS', signoff: '', gateReady: false, signed: false,
  bars: [{ label: 'Successful', have: 0, need: 1 }] };
const SK_UNSAID = { skill: 'Splinting', skillId: 'SK-10', readiness: 'READY FOR VALIDATION', signed: false,
  bars: [{ label: 'Successful', have: 3, need: 1 }] };
function cardOf(html, skill) {
  const parts = html.split('<div class="card">');
  return parts.find(x => x.indexOf('<span class="h">' + skill + '</span>') >= 0) || '';
}
guard(function () {
  const p = boot(divBoot([], [SK_READY, SK_STALE, SK_STALE_IP, SK_BUILD, SK_UNSAID]));
  p.api.run('openPerson(0)');
  const html = p.html();
  const accepts = (html.match(/>Accept on tracker<\/button>/g) || []).length;
  ok(accepts === 1 && /Intubation/.test(onclickFor(html, /^Accept on tracker$/) || ''),
     'exactly one "Accept on tracker", on the READY FOR VALIDATION skill (' + accepts + ')');
  ok((textOf(html).match(/Ready to accept/g) || []).length === 1 && /Ready to accept/.test(cardOf(html, 'Intubation')),
     '"Ready to accept" only on that skill');
  [SK_STALE, SK_STALE_IP].forEach(function (s) {
    const c = cardOf(html, s.skill), t = textOf(c);
    ok(c && !/Ready to accept/.test(t) && !/Accept on tracker/.test(t) && t.indexOf(s.readiness) >= 0 &&
       /has not marked this skill ready for validation/.test(t) && /information only/.test(t) &&
       /Approve as override/.test(t),
       s.skill + ' (' + s.readiness + ', counts meet the bars): says the tracker has not marked it ready, counts as information, override only');
  });
  ok(!/Approve as override|Accept on tracker|Ready to accept/.test(textOf(cardOf(html, '12-lead acquisition'))),
     'a skill still building (counts short) offers nothing, as before');
  ok(!/Accept on tracker|Ready to accept/.test(textOf(cardOf(html, 'Splinting'))),
     'a row the server sent without gateReady is never offered Accept (fail closed)');
  ok(/1 ready to accept/.test(textOf(html)) && /not marked ready/.test(textOf(html)), 'the summary line counts them apart');
});
guard(function () {
  const p = boot(divBoot([], [SK_READY, SK_STALE]));
  p.api.run('openPerson(0)');
  p.api.run(onclickFor(p.html(), /^Accept on tracker$/));
  ok(p.api.S.screen === 'acceptSkill' && p.nodes.acceptGo.textContent === 'Accept on tracker' && !/Not marked ready/.test(p.html()),
     'Accept on the READY skill: the accept screen as today');
  p.nodes.acceptWhy.value = REASON; p.api.run('syncAcceptBtn()');
  p.api.run('submitAcceptSkill()');
  const call = p.last('acceptSkillV1');
  ok(call && call.args[0] === 'Jamie Rivers' && call.args[1] === 'SK-2' && call.args[3] === REASON, 'sent as typed (no marker)');
});
guard(function () {
  const p = boot(divBoot([], [SK_READY, SK_STALE]));
  p.api.run('openPerson(0)');
  p.api.run(onclickFor(p.html(), /^Approve as override/));
  const t = textOf(p.html());
  ok(p.api.S.screen === 'acceptSkill' && p.nodes.acceptGo.textContent === 'Approve as override' &&
     /Not marked ready for validation/.test(t) && /NOT STARTED/.test(t) && t.indexOf(MARK) >= 0 && !/Accept on tracker/.test(t),
     'the override from the person screen: says why, and the button is "Approve as override"');
  p.nodes.acceptWhy.value = REASON; p.api.run('syncAcceptBtn()');
  p.api.run('submitAcceptSkill()');
  const call = p.last('acceptSkillV1');
  ok(call && call.args[1] === 'SK-4' && call.args[3] === MARK + ' ' + REASON, 'sent stamped: ' + JSON.stringify(call && call.args[3]));
  call.fail({ message: 'Service unavailable' });
  ok(p.nodes.acceptGo.textContent === 'Approve as override', 'after a failure the button still says override');
});

// ---------------------------------------------------------------- //
section('F2  The buttons count the reason as the server does');
// ---------------------------------------------------------------- //
const REASONS = [
  [MARK, false, 'only the marker'], ['ok ' + MARK, false, '"ok" and the marker'], ['\u200B'.repeat(9), false, 'nine U+200B'],
  ['\u2060'.repeat(9), false, 'nine U+2060'], ['\u00AD'.repeat(9), false, 'nine soft hyphens'], ['\u00C2'.repeat(9), false, 'nine U+00C2'],
  ['.........', false, 'only punctuation'], [MARK + ' .........', false, 'marker and punctuation'], ['ok  fine', false, '6 own characters'],
  ['Observed', true, 'exactly 8 own characters'], [MARK + ' Observed', true, 'the marker and 8 own characters'], [REASON, true, 'a sentence']
];
REASONS.forEach(function (r) {
  guard(function () {
    const p = boot(divBoot([READY]));
    openDecide(p);
    p.nodes.why.value = r[0]; p.api.run('syncDecideBtns()');
    ok(p.nodes.ap.disabled === !r[1] && p.nodes.ret.disabled === !r[1], 'decision screen, ' + r[2] + ': ' + (r[1] ? 'usable' : 'held'));
    const q = boot(divBoot([], [SK_READY]));
    q.api.run('openPerson(0)');
    q.api.run(onclickFor(q.html(), /^Accept on tracker$/));
    q.nodes.acceptWhy.value = r[0]; q.api.run('syncAcceptBtn()');
    ok(q.nodes.acceptGo.disabled === !r[1], 'accept screen, ' + r[2] + ': ' + (r[1] ? 'usable' : 'held'));
  });
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
