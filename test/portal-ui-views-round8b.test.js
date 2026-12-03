// Field Training page - round 8b view fixes (review of fix8/portal-views).
//
// Feeds the real portal/Index.html payloads, runs its <script> against a fake
// DOM (as test/portal-ui-views-round8.test.js does) and reads what it paints:
//   H3  a supervisor whose shift setting could not be read: no "listed here
//       with everyone else", no "assigned to this shift", the server's note;
//   H4  the Medical Director's "Not listed here: Urgent concerns could not be
//       read" appears only when the tab could not be read, not for the
//       no-RESOLUTION-column note;
//   H6  the record view and both person sheets show the other-book warning
//       the server sends with them.
//
//   node test/portal-ui-views-round8b.test.js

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
function bootFor(viewer, data, mode, mayWrite) {
  const b = { version: 'portal-test', mode: mode || 'LIVE', viewer: viewer, data: data, error: '', errorCode: '' };
  if (mayWrite !== undefined) b.mayWrite = mayWrite;
  return b;
}
const MD = { email: 'md@example.org', role: 'MEDICAL_DIRECTOR', name: 'Staging Medical Director', ok: true, why: '' };
const SUP = { email: 'sup@example.org', role: 'SUPERVISOR', name: 'Staging Supervisor', ok: true, why: '' };
const DIV = { email: 'chief@example.org', role: 'TRAINING_DIVISION', name: 'Staging Division Chief', ok: true, why: '' };
const FTO = { email: 'dana@example.org', role: 'FTO', name: 'Dana Whitlock', ok: true, why: '' };
const TRAINEE = { email: 'jamie@example.org', role: 'TRAINEE', name: 'Jamie Rivers', ok: true, why: '' };

function divData(extra) {
  return Object.assign({ mode: 'LIVE', activeCount: 2, closedCount: 0, queueCount: 0, queue: [],
    people: [{ name: 'Avery Alpha', level: 'EMT', levelKey: 'emt', phase: 'Phase 2', fto: 'Fto Able', shift: 'A',
               needs: '', clearance: {} },
             { name: 'Casey Charlie', level: 'EMT', levelKey: 'emt', phase: 'Phase 1', fto: 'Fto Nobody', shift: '',
               needs: '', clearance: {} }],
    incomplete: [], duplicates: [], forms: [], retiredForms: [], formLinks: false, closedPeople: [],
    inboxLoaded: true, formWaiting: { waiting: 0, list: [] }, duplicateSubs: [], warnings: [],
    canAddTrainee: true, canAddFto: true }, extra || {});
}


const PROBLEM = 'The other spreadsheet listed in PORTAL_OTHER_SPREADSHEET_IDS ("Synthetic second tracker") is in the ' +
  'Google Drive trash, so nothing in it is current and its rows are left out of every screen here.';
const text = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ');

/* ================================================================== */
section('H3  a supervisor whose shift setting could not be read');
/* ================================================================== */
{
  const NOTE = 'Your shift setting could not be read: the portal\'s supervisor list (PORTAL_SUPERVISORS) gives your shift ' +
    'as blank, spaces or invisible characters, so no trainees are listed here. Ask the owner of this portal to set it.';
  const p = boot(bootFor(SUP, { shift: 'Shift not set', shiftScoped: false, shiftUnread: true, noShiftCount: 2, hotCount: 0,
                                trainees: [], forms: [], warnings: [NOTE] }));
  const t = text(p.html());
  ok(/Your shift setting could not be read/.test(t), 'the server\'s note is shown: ' + t.slice(0, 120));
  ok(!/listed here with everyone else/.test(t), 'it never says unknown-shift trainees are "listed here with everyone else"');
  ok(!/No active trainees are assigned to this shift/.test(t) && !/No active trainee with a recorded shift is on this one/.test(t),
     'and makes no claim about who is on the shift');
  ok(/2 active trainees have no recorded shift/.test(t) && /Training Division has their names/.test(t),
     'the count of trainees with no recorded shift is still said, with no names');
  ok(!/All shifts/.test(t), 'and the hero does not say "All shifts"');
  const a = boot(bootFor(SUP, { shift: 'A', shiftScoped: true, noShiftCount: 1, hotCount: 0, trainees: [], forms: [], warnings: [] }));
  ok(/cannot tell whether they are on yours/.test(text(a.html())), 'a scoped supervisor still reads "cannot tell whether they are on yours"');
}

/* ================================================================== */
section('H4  "Urgent concerns could not be read" only when they could not be read');
/* ================================================================== */
{
  const NO_RES = '04 URGENT CONCERNS RAW has no RESOLUTION (TCO) column, so no concern on it can be read as resolved: ' +
    'every one is treated as open.';
  const UNREAD = '04 URGENT CONCERNS RAW is not in this spreadsheet, so nothing can be shown here.';
  const md = text(boot(bootFor(MD, { cases: [], total: 0, decisions: [], decisionsTotal: 0, warnings: [NO_RES] })).html());
  ok(!/could not be read/.test(md), 'no RESOLUTION column and 0 concerns: the screen does not say the concerns could not be read');
  const md2 = text(boot(bootFor(MD, { cases: [], total: 0, decisions: [], decisionsTotal: 0, warnings: [UNREAD] })).html());
  ok(/Urgent concerns could not be read/.test(md2), 'a tab that is not there still says so');
}

/* ================================================================== */
section('H6  the record view and the person sheets carry the other-book warning');
/* ================================================================== */
{
  const REC = { name: 'Avery Alpha', total: 1, partial: false, duplicates: 0, scopeNote: '', warnings: [PROBLEM],
    sections: [{ key: 'EVAL', title: 'Shift evaluation', count: 1, newestAgo: 'yesterday',
      current: [{ key: 'EVAL', when: 'Tue Aug 18 2026', ago: 'yesterday', by: 'Fto Able', fields: [{ label: 'Strength', value: 'Calm.' }] }],
      earlier: [] }], timeline: [] };
  const p = boot(bootFor(DIV, divData()));
  p.api.run("openRecord('Avery Alpha')");
  p.last('recordV1').ok(REC);
  ok(/is in the Google Drive trash/.test(text(p.html())) && /The whole record/.test(p.html()),
     'record view: the warning the server sent with the record is shown');
  const q = boot(bootFor(DIV, divData()));
  q.api.run("openRecord('Avery Alpha')");
  q.last('recordV1').ok(Object.assign({}, REC, { warnings: [] }));
  ok(!/Drive trash/.test(q.html()), 'and nothing when there is none');

  const d = boot(bootFor(DIV, divData()));
  d.api.run('openPerson(0)');
  d.last('personDetailV1').ok({ name: 'Avery Alpha', skills: [], forms: [], freshness: [], warnings: [PROBLEM] });
  ok(d.api.S.screen === 'person' && /is in the Google Drive trash/.test(text(d.html())),
     'Division person sheet: the warning sent with the detail is shown');

  const f = boot(bootFor(FTO, { trainees: [{ name: 'Avery Alpha', level: 'EMT', levelKey: 'emt', phase: 'Phase 2', lastEval: 'yesterday',
    evalCount: 1, waitingCount: 0, setupComplete: true, urgency: '' }], forms: [], queue: [] }));
  f.api.run('openTrainee(0)');
  f.last('personDetailV1').ok({ name: 'Avery Alpha', skills: [], forms: [], freshness: [], warnings: [PROBLEM] });
  ok(f.api.S.screen === 'trainee' && /is in the Google Drive trash/.test(text(f.html())),
     'FTO trainee sheet: the warning sent with the detail is shown');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
