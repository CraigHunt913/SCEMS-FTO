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

// ---------------------------------------------------------------- //
section('The footer and the mode chip claim invented people only on the sandbox');
// ---------------------------------------------------------------- //
/* STAGING with mayWrite false is a STAGING portal pointed at a book that is
   not the remembered sandbox - the case the server treats as possibly the
   real tracker. Saying "Invented people. Nothing here is a personnel record."
   under it would tell the viewer that what may be real records are made up
   (review2 UI finding 1). */
const SYNTHETIC_CLAIM = /invented|synthetic|made[- ]up|not a personnel record|staging sandbox\./i;
function chrome(p) { return { foot: p.nodes.foot.innerHTML, chip: p.nodes.mode.textContent,
                              chipShown: p.nodes.mode.style.display !== 'none' }; }
{
  const c = chrome(boot(divBoot('STAGING', true)));
  ok(/Staging sandbox\. Invented people\. Nothing here is a personnel record\./.test(c.foot),
     'on the sandbox (mayWrite true) the footer says it is the sandbox, with invented people');
  ok(c.chip === 'Staging' && c.chipShown, 'and the chip says Staging');
}
{
  const c = chrome(boot(divBoot('STAGING')));
  ok(/Invented people/.test(c.foot) && c.chip === 'Staging',
     'an older server (no mayWrite) in STAGING keeps the sandbox wording, as before');
}
{
  const p = boot(divBoot('STAGING', false));
  const c = chrome(p);
  ok(!SYNTHETIC_CLAIM.test(c.foot), 'off the sandbox (mayWrite false) the footer makes no claim that the data is invented');
  ok(/staging/i.test(c.foot) && /not (on|pointed at) (the|its) (staging )?sandbox/i.test(c.foot) && /read only/i.test(c.foot),
     'it says the portal is in STAGING, not on the sandbox, and read only');
  ok(/may be real/i.test(c.foot), 'and that what is shown may be real records');
  ok(/Signed in as chief@example\.org/.test(c.foot) && /portal-test/.test(c.foot),
     'and who is signed in, with the version, as on any other non-practice screen');
  ok(/staging/i.test(c.chip) && /read only/i.test(c.chip) && c.chipShown, 'the chip says Staging, read only');
}
{
  // The tracker cannot be read: mayWrite is false because of that, not because
  // of which book it is, so "not on the sandbox" would be a guess.
  const b = divBoot('STAGING', false);
  b.error = 'The tracker spreadsheet cannot be opened (gone). Nothing is shown rather than an empty programme.';
  b.errorCode = 'BOOK_UNAVAILABLE'; b.viewer = Object.assign({}, DIVISION, { ok: false, role: 'NONE' }); b.data = {};
  const c = chrome(boot(b));
  ok(!SYNTHETIC_CLAIM.test(c.foot) && /read only/i.test(c.foot) && !/sandbox/i.test(c.foot),
     'with the tracker unreadable the footer says read only, and claims neither invented people nor which book it is');
}
{
  const live = chrome(boot(divBoot('LIVE', true)));
  ok(/Signed in as chief@example\.org/.test(live.foot) && !live.chipShown, 'LIVE: who is signed in, and no chip');
  const prod = chrome(boot(divBoot('PRODUCTION', false)));
  ok(/Signed in as/.test(prod.foot) && prod.chip === 'PRODUCTION' && !SYNTHETIC_CLAIM.test(prod.foot),
     'PRODUCTION: who is signed in, and the mode on the chip');
}
{
  // Kept current: the refresh after a write says the sandbox is no longer the target.
  const p = boot(divBoot('STAGING', true));
  p.api.run('refreshQueue(null)');
  p.last('refreshValidationQueueV1').ok({ message: 'Done.' });
  p.last('refreshV1').ok({ viewer: DIVISION, data: divData('STAGING'), mode: 'STAGING', mayWrite: false,
                          portalUrl: '', error: '', errorCode: '' });
  const c = chrome(p);
  ok(!SYNTHETIC_CLAIM.test(c.foot) && /read only/i.test(c.foot) && /read only/i.test(c.chip),
     'a refresh that turns mayWrite false changes the footer and the chip with it');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
