// Field Training page — the server's non-blocking notices (data.warnings)
// reach every role's screen.
//
// refreshV1 adds "The portal could not confirm the tracker is not in the
// Drive trash ..." to every role's payload when Drive does not answer but the
// book opened. The page showed data.warnings only on the Division and Medical
// Director screens; the trainee, FTO and supervisor screens dropped it
// (review2 PORTAL-SERVER finding on portal/30_WebApp.gs:328). They now show
// it, plainly: as a note, not under the red "Cannot read the record" heading.
//
//   node test/portal-ui-notices.test.js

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
  return { api, nodes, alerts, calls, html: () => nodes.view.innerHTML,
           last: name => calls.filter(c => c.fn === name).pop() };
}

// The server's wording (portal/00_Config.gs trashUnconfirmedWarningV1_).
const TRASH = 'The portal could not confirm the tracker is not in the Drive trash (Drive did not answer: ' +
  'Service error: Drive). If it has been trashed, what is shown here is a frozen copy and not current. ' +
  'The owner can check the spreadsheet in Google Drive.';

function trainee(name, phase) {
  return { name: name, level: 'Paramedic', levelKey: 'pmd', phase: phase, dayInPhase: 5, daysSinceEval: 1,
           evalCount: 3, evalAvg: 3.8, urgency: '', setupComplete: true, lastEval: 'yesterday', waitingCount: 0,
           fto: 'Dana Whitlock', shift: 'A' };
}
const ROLES = {
  TRAINEE: () => ({ viewer: { email: 'jamie@example.org', role: 'TRAINEE', name: 'Jamie Rivers', ok: true, why: '' },
    data: { name: 'Jamie Rivers', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 2', dayInPhase: 12,
            evalCount: 3, evalAvg: 3.8, signed: 1, fto: 'Dana Whitlock', phaseStart: 'Jul 15', lastEval: 'yesterday',
            nextMoves: [], coaching: [], skills: [], forms: [], freshness: [] }, top: /My Line/ }),
  FTO: () => ({ viewer: { email: 'dana@example.org', role: 'FTO', name: 'Dana Whitlock', ok: true, why: '' },
    data: { trainees: [trainee('Jamie Rivers', 'Phase 2')], forms: [] }, top: /Tonight/ }),
  SUPERVISOR: () => ({ viewer: { email: 'sup@example.org', role: 'SUPERVISOR', name: 'Shift A Supervisor', ok: true, why: '' },
    data: { shift: 'A', hotCount: 0, trainees: [Object.assign(trainee('Jamie Rivers', 'Phase 2'), { why: '' })], forms: [] },
    top: /My shift/ })
};
function roleBoot(role, warnings) {
  const r = ROLES[role]();
  if (warnings !== undefined) r.data.warnings = warnings;
  return { version: 'portal-test', mode: 'LIVE', mayWrite: true, viewer: r.viewer, data: r.data, error: '', errorCode: '' };
}
/* The note that carries this text, as markup. */
function noteWith(html, text) {
  const notes = html.match(/<div class="note [^"]*">[\s\S]*?<\/div>/g) || [];
  return notes.filter(n => n.indexOf(text) >= 0)[0] || '';
}
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ---------------------------------------------------------------- //
section('The trash notice is shown on the trainee, FTO and supervisor screens');
// ---------------------------------------------------------------- //
Object.keys(ROLES).forEach(function (role) {
  const p = boot(roleBoot(role, [TRASH]));
  const html = p.html();
  ok(ROLES[role]().top.test(html), role + ': its own screen is shown (the notice does not block it)');
  const note = noteWith(html, esc(TRASH));
  ok(!!note, role + ': the notice is shown, word for word');
  ok(note && !/n-stop/.test(note) && !/Cannot read|Error|Danger|Alarm|Warning/i.test(note.replace(esc(TRASH), '')),
     role + ': plainly - not a red stop note, and no alarming heading of its own');
  const at = html.indexOf(esc(TRASH));
  const content = ['<div class="panel"', '<h2>', '<div class="strip"', '<p class="sub">Swipe', 'class="card']
    .map(s => html.indexOf(s)).filter(i => i >= 0);
  ok(at > html.indexOf('</h1>') && html.indexOf('</h1>') >= 0 && content.every(i => at < i),
     role + ': at the top, under the screen\'s title and before anything else on it');
  const q = boot(roleBoot(role, []));
  ok(!/could not confirm/.test(q.html()) && !/class="note n-info"><b>Note<\/b>/.test(q.html()),
     role + ': with no warnings nothing extra is shown');
  const r = boot(roleBoot(role));
  ok(ROLES[role]().top.test(r.html()), role + ': a payload with no warnings field still renders');
});
{
  const p = boot(roleBoot('TRAINEE', ['<b>x</b> & "y"']));
  ok(p.html().indexOf('&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;') >= 0 && p.html().indexOf('<b>x</b>') < 0,
     'a notice is text, escaped, never markup');
}
{
  // The trainee's "No record" screen: the notice may be why (a frozen copy).
  const b = roleBoot('TRAINEE', [TRASH]);
  b.data = { error: 'No training record found for jamie@example.org.', warnings: [TRASH] };
  const p = boot(b);
  ok(/No record/.test(p.html()) && !!noteWith(p.html(), esc(TRASH)),
     'trainee with no record found: the notice is still shown');
}
{
  const b = roleBoot('FTO', [TRASH]);
  b.data.trainees = [];
  const p = boot(b);
  ok(/Nobody on your line/.test(p.html()) && !!noteWith(p.html(), esc(TRASH)),
     'FTO with nobody on the line: the notice is still shown');
}
{
  const b = roleBoot('SUPERVISOR', [TRASH]);
  b.data.trainees = [];
  const p = boot(b);
  ok(/Nobody on shift/.test(p.html()) && !!noteWith(p.html(), esc(TRASH)),
     'supervisor with nobody on shift: the notice is still shown');
}

// ---------------------------------------------------------------- //
section('A refresh that brings the notice shows it, and one that drops it clears it');
// ---------------------------------------------------------------- //
{
  const p = boot(roleBoot('TRAINEE', []));
  p.api.run('reload()');
  const fresh = roleBoot('TRAINEE', [TRASH]);
  p.last('refreshV1').ok({ viewer: fresh.viewer, data: fresh.data, mode: 'LIVE', mayWrite: true, error: '', errorCode: '' });
  ok(!!noteWith(p.html(), esc(TRASH)), 'the refreshed trainee screen shows the notice');
  p.api.run('reload()');
  const clear = roleBoot('TRAINEE', []);
  p.last('refreshV1').ok({ viewer: clear.viewer, data: clear.data, mode: 'LIVE', mayWrite: true, error: '', errorCode: '' });
  ok(!/could not confirm/.test(p.html()), 'and the next refresh without it clears it');
}

// ---------------------------------------------------------------- //
section('Division and the Medical Director still show them, as before');
// ---------------------------------------------------------------- //
{
  const p = boot({ version: 'portal-test', mode: 'LIVE', mayWrite: true,
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 0, closedCount: 0, queue: [], queueCount: 0, people: [], incomplete: [],
            duplicates: [], forms: [], retiredForms: [], formLinks: false, inboxLoaded: true,
            formWaiting: { waiting: 0, list: [] }, duplicateSubs: [], warnings: [TRASH] },
    error: '', errorCode: '' });
  ok(p.html().indexOf(esc(TRASH)) >= 0, 'Division');
  const m = boot({ version: 'portal-test', mode: 'LIVE', mayWrite: false,
    viewer: { email: 'md@example.org', role: 'MEDICAL_DIRECTOR', name: 'Staging Medical Director', ok: true, why: '' },
    data: { cases: [], total: 0, decisions: [], decisionsTotal: 0, warnings: [TRASH] }, error: '', errorCode: '' });
  ok(m.html().indexOf(esc(TRASH)) >= 0, 'Medical Director');
}

// ---------------------------------------------------------------- //
section('review3 UI 6  Division and the Medical Director show it as a note too, not as a failure to read');
// ---------------------------------------------------------------- //
/* The same server caution was worded as a failure ("Cannot read the record",
   red) for two roles and as a note for three. A real read failure - a missing
   column or tab - stays under "Cannot read the record". */
const MISSING_COL = '02 FTO SHIFT EVAL RAW has no TRAINEE column. Nothing is being guessed at.';
const MISSING_TAB = '12 DECISION QUEUE is not in this spreadsheet, so items routed to you cannot be listed.';
function blockFor(html, text) {
  const at = html.indexOf(esc(text));
  if (at < 0) return '';
  return html.slice(html.lastIndexOf('<div class="note', at), at);
}
[['Division', () => boot({ version: 'portal-test', mode: 'LIVE', mayWrite: true,
    viewer: { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' },
    data: { mode: 'LIVE', activeCount: 0, closedCount: 0, queue: [], queueCount: 0, people: [], incomplete: [],
            duplicates: [], forms: [], retiredForms: [], formLinks: false, inboxLoaded: true,
            formWaiting: { waiting: 0, list: [] }, duplicateSubs: [], warnings: [MISSING_COL, TRASH] },
    error: '', errorCode: '' }), MISSING_COL],
 ['Medical Director', () => boot({ version: 'portal-test', mode: 'LIVE', mayWrite: false,
    viewer: { email: 'md@example.org', role: 'MEDICAL_DIRECTOR', name: 'Staging Medical Director', ok: true, why: '' },
    data: { cases: [], total: 0, decisions: [], decisionsTotal: 0, warnings: [MISSING_TAB, TRASH] },
    error: '', errorCode: '' }), MISSING_TAB]].forEach(function (c) {
  const html = c[1]().html();
  const note = blockFor(html, TRASH);
  ok(/class="note n-info"/.test(note) && /<b>Note<\/b>/.test(note) && !/Cannot read the record/.test(note),
     c[0] + ': the Drive-trash caution is a plain note');
  const fail = blockFor(html, c[2]);
  ok(/class="note n-stop"/.test(fail) && /Cannot read the record/.test(fail),
     c[0] + ': a real read failure beside it is still "Cannot read the record"');
  ok((html.match(/Cannot read the record/g) || []).length === 1, c[0] + ': and only that one');
});
{
  // The Medical Director's "could not be read (see above)" lines answer to read failures only.
  const m = boot({ version: 'portal-test', mode: 'LIVE', mayWrite: false,
    viewer: { email: 'md@example.org', role: 'MEDICAL_DIRECTOR', name: 'Staging Medical Director', ok: true, why: '' },
    data: { cases: [], total: 0, decisions: [], decisionsTotal: 0, warnings: [TRASH] }, error: '', errorCode: '' });
  ok(/Nothing waiting/.test(m.html()) && /None open/.test(m.html()) && !/could not be read/.test(m.html()),
     'Medical Director: the caution alone does not turn the lists into "could not be read"');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
