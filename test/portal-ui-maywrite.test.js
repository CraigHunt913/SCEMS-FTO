// Field Training page — the server says whether a write would be accepted.
//
// Interface addition A (Phase 2b): refreshV1() and the doGet BOOT object carry
// mayWrite: boolean = mayWriteV1_() - true only in LIVE, or in STAGING while
// the portal is pointed at the remembered sandbox. The mode name alone is not
// the answer: STAGING pointed at any other book is read only on the server,
// so a page that offered write buttons from the mode would offer actions the
// server then refuses.
//
// The page's canWrite() uses BOOT.mayWrite when it is a boolean, and the old
// mode test when it is not (an older server), and keeps it current from every
// refreshV1 answer. These run the real portal/Index.html against fixtures.
//
//   node test/portal-ui-maywrite.test.js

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
    '\nreturn { S: S, BOOT: BOOT, render: render, canWrite: canWrite,' +
    ' run: function (c, self) { return (function () { return eval(c); }).call(self); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  return { api, nodes, alerts, calls, html: () => nodes.view.innerHTML,
           last: name => calls.filter(c => c.fn === name).pop(),
           count: name => calls.filter(c => c.fn === name).length };
}

const DIVISION = { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' };
function divData(mode) {
  return { mode: mode, activeCount: 1, closedCount: 0, queueCount: 1,
           queue: [{ row: 5, trainee: 'Jamie Rivers', skill: 'Intubation', evidence: '4 of 4 successful',
                     since: '2 days ago', requestId: 'QR-1', hoursLeft: 30, clockPct: 40 }],
           people: [], incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false,
           inboxLoaded: true, formWaiting: { waiting: 0, list: [] }, duplicateSubs: [] };
}
function divBoot(mode, mayWrite) {
  const b = { version: 'portal-test', mode: mode, viewer: DIVISION, data: divData(mode), error: '', errorCode: '' };
  if (mayWrite !== undefined) b.mayWrite = mayWrite;
  return b;
}
const TRAINEE = { email: 'jamie@example.org', role: 'TRAINEE', name: 'Jamie Rivers', ok: true, why: '' };
function traineeBoot(mode, mayWrite) {
  const b = { version: 'portal-test', mode: mode, viewer: TRAINEE,
    data: { name: 'Jamie Rivers', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 2', dayInPhase: 12,
            evalCount: 3, evalAvg: 3.8, signed: 1, fto: 'Dana Whitlock', phaseStart: 'Jul 15', lastEval: 'yesterday',
            nextMoves: [
              { kind: 'coaching', urgency: 'soon', title: 'Acknowledge coaching from Dana Whitlock',
                blurb: 'Radio reports still rushed.', action: 'ack', row: 7 },
              { kind: 'reflect', urgency: 'soon', title: 'File your reflection', blurb: 'None on file yet.', action: 'reflect' }],
            coaching: [{ row: 7, from: 'Dana Whitlock', text: 'Radio reports still rushed.', acknowledged: false }],
            skills: [], forms: [], freshness: [] },
    error: '', errorCode: '' };
  if (mayWrite !== undefined) b.mayWrite = mayWrite;
  return b;
}
/* Does the Division desk offer a decision? */
function offersDecide(p) {
  p.api.run("S.ctx=null;S.screen='main';S.divTab='menu';render()");
  const menu = p.html();
  p.api.run("S.divTab='waiting';render()");
  return /syncMatrixEvidence\(this\)/.test(menu) || /refreshQueue\(this\)/.test(menu);
}

// ---------------------------------------------------------------- //
section('canWrite() follows the server when it says, the mode when it does not');
// ---------------------------------------------------------------- //
{
  const cases = [
    // [mode, mayWrite, expected, why]
    ['STAGING', false, false, 'STAGING pointed at a book that is not the sandbox: read only, as the server says'],
    ['STAGING', true, true, 'STAGING on the remembered sandbox: writes'],
    ['LIVE', true, true, 'LIVE: writes'],
    ['LIVE', false, false, 'LIVE but the server will not accept a write (e.g. the tracker cannot be read): read only'],
    ['PRODUCTION', false, false, 'PRODUCTION: read only'],
    ['STAGING', undefined, true, 'an older server (no mayWrite) in STAGING: the old mode test'],
    ['LIVE', undefined, true, 'an older server in LIVE: the old mode test'],
    ['PRODUCTION', undefined, false, 'an older server in PRODUCTION: the old mode test'],
    ['STAGING', 'false', true, 'a mayWrite that is not a boolean is not trusted; the mode test decides'],
    ['PRODUCTION', 'true', false, 'not even a truthy string'],
    ['PRODUCTION', null, false, 'nor null']
  ];
  cases.forEach(function (c) {
    const p = boot(divBoot(c[0], c[1]));
    ok(p.api.canWrite() === c[2], c[3]);
  });
}

// ---------------------------------------------------------------- //
section('A read-only answer takes the write controls off the page');
// ---------------------------------------------------------------- //
{
  const p = boot(divBoot('STAGING', false));
  const html = p.html();
  ok(/Read only/.test(html), 'the Division desk says it is read only');
  ok(!offersDecide(p), 'and offers no desk tools');
  ok(!/openSignoff\(/.test(html), 'and does not offer Decide on a sign-off the server would refuse');
  ok(!/switch to LIVE/.test(html) && /not accepting writes/.test(html),
     'and does not tell anyone to switch a book that is not the sandbox to LIVE');
}
{
  const p = boot(divBoot('PRODUCTION', false));
  ok(/Read only/.test(p.html()) && /switch to LIVE to decide here/.test(p.html()),
     'in PRODUCTION the read-only hint is still "switch to LIVE"');
}
{
  const p = boot(divBoot('STAGING', true));
  ok(!/Read only/.test(p.html()) && /openSignoff\(/.test(p.html()) && offersDecide(p),
     'with mayWrite true the same desk offers Decide and its tools');
}
{
  const p = boot(divBoot('STAGING'));
  ok(!/Read only/.test(p.html()) && offersDecide(p), 'and with no mayWrite at all (older server) it behaves as before');
}
{
  const p = boot(traineeBoot('STAGING', false));
  const html = p.html();
  ok(!/ack\(7\b/.test(html), 'a trainee is not offered "Got it" when the server would refuse it');
  ok(!/File it/.test(html), 'nor the practice reflection writer');
  const q = boot(traineeBoot('STAGING', true));
  ok(/ack\(7\b/.test(q.html()) && /File it/.test(q.html()), 'both come back when the sandbox accepts writes');
  const r = boot(traineeBoot('STAGING'));
  ok(/ack\(7\b/.test(r.html()) && /File it/.test(r.html()), 'and with an older server in STAGING, as before');
}

// ---------------------------------------------------------------- //
section('Every refreshV1 answer keeps it current');
// ---------------------------------------------------------------- //
{
  // doGet hands over a deferred BOOT; startLine() fills it from refreshV1.
  const b = divBoot('STAGING', false);
  b.deferred = true; b.data = {};
  const p = boot(b);
  ok(p.count('refreshV1') === 1, 'a deferred boot asks refreshV1');
  p.last('refreshV1').ok({ viewer: DIVISION, data: divData('STAGING'), mode: 'STAGING', mayWrite: true,
                          portalUrl: '', error: '', errorCode: '' });
  ok(p.api.BOOT.mayWrite === true && p.api.canWrite() === true, 'startLine() takes mayWrite from the answer');
  ok(offersDecide(p), 'and the desk offers its tools');

  // A write, then the refresh says writes are no longer accepted.
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  p.last('refreshV1').ok({ viewer: DIVISION, data: divData('STAGING'), mode: 'STAGING', mayWrite: false,
                          portalUrl: '', error: '', errorCode: '' });
  ok(p.api.BOOT.mayWrite === false && p.api.canWrite() === false, 'reload() takes a false mayWrite from the answer');
  ok(/Read only/.test(p.html()) && !offersDecide(p), 'and the repainted desk is read only');

  // The next answer comes from an older server: no mayWrite, so the mode decides again.
  p.api.run('reload()');
  p.last('refreshV1').ok({ viewer: DIVISION, data: divData('LIVE'), mode: 'LIVE', portalUrl: '', error: '', errorCode: '' });
  ok(p.api.canWrite() === true, 'an answer with no mayWrite does not leave a stale false behind');
  p.api.run('reload()');
  p.last('refreshV1').ok({ viewer: DIVISION, data: divData('PRODUCTION'), mode: 'PRODUCTION', portalUrl: '', error: '', errorCode: '' });
  ok(p.api.canWrite() === false, 'nor a stale true');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
