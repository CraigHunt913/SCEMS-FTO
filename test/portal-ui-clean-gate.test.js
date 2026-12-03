// Field Training page - cleanup P6 (page side). Invented people only.
//
//   P6a  the page stamps an override as the server stores it: the marker in
//        any case or spacing, with ASCII or full-width brackets, is taken out
//        wherever it was typed (inside a word too) and one canonical
//        '[THRESHOLD OVERRIDE] ' goes in front (overrideCanonicalV1_).
//        Review F1 (review8c): the brackets are required. The words with no
//        brackets used to be the marker here (taken out of what was sent, and
//        not counted toward the minimum); they are the person's own words now.
//        The two assertions that encoded that are changed to the corrected
//        behaviour (marked "review F1" below); the rest of F1, F2 and F3 are
//        in test/portal-clean-review-fixes.test.js.
//   P6b  the buttons count only letters and digits in any script, at least
//        8, as signoffReasonProblemV1_ does: 'a.......', one letter and
//        emoji, combining marks alone are held; Arabic, Hebrew, Devanagari
//        and Thai sentences are usable.
//   P6c  a desk card (lead or behind it), the decision screen and a person-
//        screen row for a READY skill whose SIGN-OFF is already filled in say
//        it is already signed off and approval is an override only, never
//        "Not marked ready ... (matrix reads READY FOR VALIDATION)".
//   P6e  a server gate refusal (the matrix changed since the page was read)
//        is a stale refusal: the desk is read again and the decision screen,
//        with its plain Approve, is not left up.
//
// The page is run with the fake DOM of test/portal-ui-writes-gate.test.js,
// and the server's own reason functions (portal/91_Record.gs) are run beside
// it, so the page is held to what the server does.
//
//   node test/portal-ui-clean-gate.test.js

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


const SERVER = (function () {
  const src = ['00_Config.gs', '10_Identity.gs', '20_Data.gs', '91_Record.gs']
    .map(f => fs.readFileSync(path.join(ROOT, 'portal', f), 'utf8')).join('\n');
  return new Function(src + '\nreturn { canon: typeof overrideCanonicalV1_ === "function" ? overrideCanonicalV1_ : null,' +
    ' marked: typeof overrideMarkedV1_ === "function" ? overrideMarkedV1_ : function (w) { return w.indexOf("[THRESHOLD OVERRIDE]") >= 0; },' +
    ' problem: signoffReasonProblemV1_, gate: portalEvidenceGateV1_ };')();
})();
function textOf(html) { return unescapeHtml(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' '); }
function openDecide(p) { p.api.run(onclickFor(p.html(), /^Decide$/)); }

/* ---------------- invented people only ---------------- */
const READY = { row: 5, trainee: 'Jamie Rivers', skill: 'Intubation', skillId: 'SK-2', evidence: '4 of 4 successful',
  bars: [{ label: 'Successful', have: 4, need: 1 }], since: '2 days ago', requestId: 'QR-1', hoursLeft: 30, clockPct: 40,
  readiness: 'READY FOR VALIDATION', signoff: '', matrixRow: true, gateReady: true };
const NOT_READY = { row: 6, trainee: 'Jamie Rivers', skill: 'Needle decompression', skillId: 'SK-4', evidence: '9 successful',
  bars: [{ label: 'Successful', have: 9, need: 1 }], since: '1 day ago', requestId: 'QR-4', hoursLeft: 50, clockPct: 70,
  readiness: 'NOT STARTED', signoff: '', matrixRow: true, gateReady: false };
// READY on the matrix, SIGN-OFF filled in with a word other than SIGNED OFF.
const SIGNED_YES = { row: 7, trainee: 'Alex Bramble', skill: 'Tourniquet', skillId: 'SK-6', evidence: '3 successful',
  since: '3 days ago', requestId: 'QR-6', hoursLeft: 20, clockPct: 30,
  readiness: 'READY FOR VALIDATION', signoff: 'YES', matrixRow: true, gateReady: false, gateSigned: true,
  gateSignedWhy: 'its SIGN-OFF column reads "YES"' };
// READY, blank SIGN-OFF on this row, but a second row with the SKILL ID is signed off.
const SIGNED_TWIN = { row: 8, trainee: 'Alex Bramble', skill: 'Splinting', skillId: 'SK-7', evidence: '5 successful',
  since: '4 days ago', requestId: 'QR-7', hoursLeft: 10, clockPct: 10,
  readiness: 'READY FOR VALIDATION', signoff: '', matrixRow: true, gateReady: false, gateSigned: true,
  gateSignedWhy: 'another row for SKILL ID SK-7 reads SIGN-OFF "Signed Off 2026-01-02"' };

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

// ---------------------------------------------------------------- //
section('P6a  The override is stamped as the server stores it');
// ---------------------------------------------------------------- //
const MARKED = [
  [MARK + ' ' + REASON, 'the canonical marker in front'],
  ['[threshold override] ' + REASON, 'lower case'],
  ['[Threshold  Override] ' + REASON, 'mixed case, two spaces'],
  ['[THRESHOLD\u00A0OVERRIDE] ' + REASON, 'NBSP inside'],
  ['\uFF3BTHRESHOLD OVERRIDE\uFF3D ' + REASON, 'full-width brackets'],
  ['[ THRESHOLD OVERRIDE ] ' + REASON, 'spaces inside the brackets'],
  [REASON + ' [THRESHOLD OVERRIDE]', 'at the end'],
  ['Obse[threshold override]rved directly on two separate shifts.', 'typed inside a word'],
  [MARK + ' ' + REASON + ' ' + MARK, 'twice'],
  ['[THRE\u200BSHOLD OVERRIDE] ' + REASON, 'a zero-width space inside'],
  [REASON, 'no marker at all']
];
ok(typeof SERVER.canon === 'function', 'the server has one canonical form for an override reason (overrideCanonicalV1_)');
MARKED.forEach(function (m) {
  guard(function () {
    const p = boot(divBoot([NOT_READY]));
    openDecide(p);
    p.nodes.why.value = m[0]; p.api.run('syncDecideBtns()');
    p.api.run('approve()');
    const call = p.last('approveSignoffV1');
    const sent = call && call.args[1];
    ok(sent === MARK + ' ' + REASON || sent === MARK + ' ' + 'Observed directly on two separate shifts.',
       'decision screen, ' + m[1] + ': one canonical marker in front, none left inside (' + JSON.stringify(sent) + ')');
    ok(SERVER.canon && SERVER.canon(sent) === sent &&
       (SERVER.marked(m[0]) ? SERVER.canon(m[0]) === sent : sent === MARK + ' ' + m[0]),
       'decision screen, ' + m[1] + ': what the page sends is what the server stores');
    ok(!SERVER.problem(sent, 'T') && !SERVER.gate('Approve sign-off', 'Jamie Rivers', 'x', '', sent),
       'decision screen, ' + m[1] + ': the server reads it as an override with a reason');
  });
  guard(function () {
    const q = boot(divBoot([], [{ skill: 'Needle decompression', skillId: 'SK-4', readiness: 'NOT STARTED', signoff: '',
      gateReady: false, signed: false, bars: [{ label: 'Successful', have: 9, need: 1 }] }]));
    q.api.run('openPerson(0)');
    q.api.run(onclickFor(q.html(), /^Approve as override/));
    q.nodes.acceptWhy.value = m[0]; q.api.run('syncAcceptBtn()');
    q.api.run('submitAcceptSkill()');
    const call = q.last('acceptSkillV1');
    ok(call && SERVER.canon && call.args[3] === SERVER.canon(SERVER.marked(m[0]) ? m[0] : MARK + ' ' + m[0]) &&
       call.args[3].indexOf(MARK + ' ') === 0 &&
       call.args[3].split(MARK).length === 2,
       'person screen, ' + m[1] + ': sent as the server stores it (' + JSON.stringify(call && call.args[3]) + ')');
  });
});

// Review F1: 'THRESHOLD OVERRIDE ' + REASON (no brackets) used to be in the list
// above, sent as MARK + ' ' + REASON with the words taken out. The words are
// the person's own: the page keeps them and puts the one marker in front.
guard(function () {
  const p = boot(divBoot([NOT_READY]));
  openDecide(p);
  p.nodes.why.value = 'THRESHOLD OVERRIDE ' + REASON; p.api.run('syncDecideBtns()');
  p.api.run('approve()');
  const call = p.last('approveSignoffV1');
  const sent = call && call.args[1];
  ok(sent === MARK + ' THRESHOLD OVERRIDE ' + REASON && SERVER.canon(sent) === sent && call.args[3].gate === 'override',
     'decision screen, the words with no brackets (review F1): kept as typed, one marker in front, sent as an override (' +
     JSON.stringify(sent) + ')');
  ok(!SERVER.marked('THRESHOLD OVERRIDE ' + REASON) && !SERVER.problem(sent, 'T') &&
     !SERVER.gate('Approve sign-off', 'Jamie Rivers', 'x', '', sent),
     'decision screen, the words with no brackets (review F1): not a marker to the server; what is sent is an override with a reason');
});
guard(function () {
  const q = boot(divBoot([], [{ skill: 'Needle decompression', skillId: 'SK-4', readiness: 'NOT STARTED', signoff: '',
    gateReady: false, signed: false, bars: [{ label: 'Successful', have: 9, need: 1 }] }]));
  q.api.run('openPerson(0)');
  q.api.run(onclickFor(q.html(), /^Approve as override/));
  q.nodes.acceptWhy.value = 'THRESHOLD OVERRIDE ' + REASON; q.api.run('syncAcceptBtn()');
  q.api.run('submitAcceptSkill()');
  const call = q.last('acceptSkillV1');
  ok(call && call.args[3] === MARK + ' THRESHOLD OVERRIDE ' + REASON && call.args[4] && call.args[4].gate === 'override',
     'person screen, the words with no brackets (review F1): kept, one marker in front, gate override (' +
     JSON.stringify(call && call.args[3]) + ')');
});

// ---------------------------------------------------------------- //
section('P6b  The buttons count letters and digits in any script, as the server does');
// ---------------------------------------------------------------- //
const REASONS = [
  ['a.......', false, '"a" and seven dots'],
  ['a😀😀😀😀😀😀😀', false, 'one letter and seven emoji'],
  ['👍'.repeat(9), false, 'nine emoji'],
  ['́'.repeat(12), false, 'combining marks only'],
  ['áb́ćd́éf́ǵ', false, 'seven letters with combining marks'],
  ['—————————', false, 'dashes only'],
  ['[threshold override] .......', false, 'a look-alike marker and dots'],
  ['\uFF3BTHRESHOLD OVERRIDE\uFF3D ok', false, 'a full-width marker and "ok"'],
  // Review F1: was false ("the marker with no brackets, nothing else"); with no
  // brackets it is not the marker, so its 17 letters are the person's own.
  ['THRESHOLD OVERRIDE', true, 'the words THRESHOLD OVERRIDE with no brackets (not the marker: 17 letters)'],
  ['1234567', false, 'seven digits'],
  ['12345678', true, 'eight digits'],
  ['Observed', true, 'eight letters'],
  ['تمت ملاحظته مباشرة في ورديتين', true, 'an Arabic sentence'],
  ['נצפה ישירות בשתי משמרות', true, 'a Hebrew sentence'],
  ['दो पालियों में सीधे देखा गया', true, 'a Devanagari sentence'],
  ['สังเกตโดยตรงสองกะ', true, 'a Thai sentence'],
  ['Été vérifié', true, 'accented Latin'],
  [REASON, true, 'an English sentence']
];
REASONS.forEach(function (r) {
  guard(function () {
    const server = !SERVER.problem(r[0], 'T');
    ok(server === r[1], 'server, ' + r[2] + ': ' + (r[1] ? 'accepted' : 'refused'));
    const p = boot(divBoot([READY]));
    openDecide(p);
    p.nodes.why.value = r[0]; p.api.run('syncDecideBtns()');
    ok(p.nodes.ap.disabled === !server && p.nodes.ret.disabled === !server,
       'decision screen, ' + r[2] + ': ' + (server ? 'usable' : 'held') + ', as the server decides');
    const q = boot(divBoot([], [{ skill: 'Intubation', skillId: 'SK-2', readiness: 'READY FOR VALIDATION', signoff: '',
      gateReady: true, signed: false, bars: [{ label: 'Successful', have: 4, need: 1 }] }]));
    q.api.run('openPerson(0)');
    q.api.run(onclickFor(q.html(), /^Accept on tracker$/));
    q.nodes.acceptWhy.value = r[0]; q.api.run('syncAcceptBtn()');
    ok(q.nodes.acceptGo.disabled === !server, 'accept screen, ' + r[2] + ': ' + (server ? 'usable' : 'held'));
  });
});

// ---------------------------------------------------------------- //
section('P6c  A READY skill already signed off is said to be signed off, not "not marked ready"');
// ---------------------------------------------------------------- //
[SIGNED_YES, SIGNED_TWIN].forEach(function (q) {
  guard(function () {
    const p = boot(divBoot([READY, q]));
    const t = textOf(p.html());
    ok(/Already signed off on the matrix/.test(t) && t.indexOf(q.gateSignedWhy) >= 0 && /approval only as an override/.test(t),
       q.skill + ': the card behind the lead says it is already signed off, and approval is an override only');
    ok(!/Not marked ready for validation \(matrix reads “READY FOR VALIDATION”\)/.test(t) &&
       !/Not marked ready for validation/.test(t),
       q.skill + ': it does not say "Not marked ready for validation (matrix reads READY FOR VALIDATION)"');
  });
  guard(function () {
    const p = boot(divBoot([q]));
    const t = textOf(p.html());
    ok(/Already signed off on the matrix/.test(t) && /already shows this skill signed off/.test(t) &&
       !/Not marked ready for validation/.test(t) && !/Ready for your sign-off/.test(t),
       q.skill + ': the lead card says the same');
    openDecide(p);
    const d = textOf(p.html());
    ok(p.nodes.ap.textContent === 'Approve as override' && /Already signed off on the matrix/.test(d) &&
       !/Not marked ready for validation/.test(d) && d.indexOf(q.gateSignedWhy) >= 0,
       q.skill + ': the decision screen says it is signed off and offers only "Approve as override"');
  });
});
guard(function () {
  // A server that sent the SIGN-OFF words but not gateSigned: any filled-in cell counts (P6d).
  const q = Object.assign({}, SIGNED_YES, { gateSigned: undefined, gateSignedWhy: undefined, signoff: 'Signed Off 2026-01-02' });
  const t = textOf(boot(divBoot([READY, q])).html());
  ok(/Already signed off on the matrix/.test(t) && /Signed Off 2026-01-02/.test(t) && !/Not marked ready for validation/.test(t),
     'a filled-in SIGN-OFF with words of its own counts as signed off on the card');
});
guard(function () {
  const S = { skill: 'Tourniquet', skillId: 'SK-6', readiness: 'READY FOR VALIDATION', signoff: 'YES', gateReady: false,
    gateSigned: true, gateSignedWhy: 'its SIGN-OFF column reads "YES"', signed: false,
    bars: [{ label: 'Successful', have: 3, need: 1 }] };
  const p = boot(divBoot([], [S]));
  p.api.run('openPerson(0)');
  const t = textOf(p.html());
  ok(/Already signed off/.test(t) && /already shows this skill signed off/.test(t) && !/Accept on tracker/.test(t) &&
     /Approve as override/.test(t),
     'person screen: the row says it is already signed off, with only "Approve as override"');
  p.api.run(onclickFor(p.html(), /^Approve as override/));
  const a = textOf(p.html());
  ok(p.api.S.screen === 'acceptSkill' && p.nodes.acceptGo.textContent === 'Approve as override' &&
     /Already signed off on the matrix/.test(a) && a.indexOf('its SIGN-OFF column reads "YES"') >= 0 && !/Not marked ready/.test(a),
     'person screen: the override screen says it is already signed off');
});
guard(function () {
  const S = { skill: 'Splinting', skillId: 'SK-7', readiness: 'READY FOR VALIDATION', signoff: '', gateReady: false,
    gateSigned: true, gateSignedWhy: SIGNED_TWIN.gateSignedWhy, signed: false,
    bars: [{ label: 'Successful', have: 5, need: 1 }] };
  const p = boot(divBoot([], [S]));
  p.api.run('openPerson(0)');
  const t = textOf(p.html());
  ok(/Already signed off/.test(t) && t.indexOf(SIGNED_TWIN.gateSignedWhy) >= 0 && !/Accept on tracker/.test(t),
     'person screen, a second row with the SKILL ID signed off: the row says so');
  p.api.run(onclickFor(p.html(), /^Approve as override/));
  const a = textOf(p.html());
  ok(/Already signed off on the matrix/.test(a) && a.indexOf(SIGNED_TWIN.gateSignedWhy) >= 0 && !/Not marked ready/.test(a),
     'person screen, a second row signed off: the override screen says so');
});

// ---------------------------------------------------------------- //
section('P6e  A gate refusal is a stale refusal: the desk is read again');
// ---------------------------------------------------------------- //
const GATE_REFUSALS = (function () {
  // The server's own words, from portalEvidenceGateV1_ on a matrix read here.
  const out = [];
  const src = ['00_Config.gs', '10_Identity.gs', '20_Data.gs', '91_Record.gs']
    .map(f => fs.readFileSync(path.join(ROOT, 'portal', f), 'utf8')).join('\n');
  [[[], 'no row'],
   [[{ skill: 'Intubation', skillId: 'SK-2', readiness: 'READY FOR VALIDATION', signoff: 'YES' }], 'signed off'],
   [[{ skill: 'Intubation', skillId: 'SK-2', readiness: 'ON HOLD', signoff: '' }], 'a tracker state'],
   [[{ skill: 'Intubation', skillId: 'SK-2', readiness: 'IN PROGRESS', signoff: '' }], 'not ready']].forEach(function (c) {
    const g = new Function('ROWS', src + '\nskillsForV1_ = function () { return JSON.parse(JSON.stringify(ROWS)); };' +
      '\nreturn portalEvidenceGateV1_("Approve sign-off", "Jamie Rivers", "Intubation", "SK-2", "Observed directly on shift.");')(c[0]);
    out.push([g, c[1]]);
  });
  return out;
})();
GATE_REFUSALS.forEach(function (m) {
  ok(/Nothing was written\.$/.test(m[0]), 'the server refuses (' + m[1] + '): ' + JSON.stringify(m[0].slice(0, 60)));
  [m[0], 'Error: ' + m[0]].forEach(function (msg, i) {
    guard(function () {
      const p = boot(divBoot([READY]));
      openDecide(p);
      ok(p.nodes.ap.textContent === 'Approve sign-off', 'READY: the screen offers a plain Approve');
      p.nodes.why.value = REASON; p.api.run('syncDecideBtns()');
      const reads = p.count('refreshV1');
      p.api.run('approve()');
      p.last('approveSignoffV1').fail({ message: msg });
      ok(p.count('refreshV1') === reads + 1 && p.api.S.screen === 'main' && !/id="ap"/.test(p.html()) && !/id="why"/.test(p.html()),
         'gate refusal (' + m[1] + (i ? ', Error: prefix' : '') + '): the desk is read again; the plain Approve is not left up');
      ok(p.alerts.some(a => a.indexOf('Nothing was written') >= 0 && /reload/.test(a)),
         'gate refusal (' + m[1] + (i ? ', Error: prefix' : '') + '): the person is told nothing was written and the desk reloads');
      // The desk read again shows the matrix as it is now: no plain approval.
      const now = divBoot([Object.assign({}, READY, { readiness: 'IN PROGRESS', gateReady: false })]);
      p.last('refreshV1').ok({ viewer: now.viewer, data: now.data, mode: 'LIVE', mayWrite: true, error: '', errorCode: '' });
      openDecide(p);
      ok(p.nodes.ap && p.nodes.ap.textContent === 'Approve as override' && !/Approve sign-off/.test(textOf(p.html())),
         'gate refusal (' + m[1] + (i ? ', Error: prefix' : '') + '): read again, the decision offers only "Approve as override"');
    });
  });
  guard(function () {
    const p = boot(divBoot([], [{ skill: 'Intubation', skillId: 'SK-2', readiness: 'READY FOR VALIDATION', signoff: '',
      gateReady: true, signed: false, bars: [{ label: 'Successful', have: 4, need: 1 }] }]));
    p.api.run('openPerson(0)');
    p.api.run(onclickFor(p.html(), /^Accept on tracker$/));
    p.nodes.acceptWhy.value = REASON; p.api.run('syncAcceptBtn()');
    const reads = p.count('refreshV1');
    p.api.run('submitAcceptSkill()');
    p.last('acceptSkillV1').fail({ message: m[0] });
    ok(p.count('refreshV1') === reads + 1 && p.api.S.screen === 'main' && !/id="acceptGo"/.test(p.html()),
       'person screen Accept, gate refusal (' + m[1] + '): the desk is read again');
  });
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
