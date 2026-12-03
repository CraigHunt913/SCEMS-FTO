// Field Training page - round 8 view fixes (D9, D10, D11, check 3).
//
// Feeds the real portal/Index.html payloads of the round-8 shape, runs its
// <script> against a fake DOM (the way test/portal-ui-medical.test.js does)
// and reads what it paints:
//   V1  an open urgent concern the server marks 'Marked closed, but no
//       resolution is recorded' says so on the Medical Director's screen;
//   V2  the supervisor screen says how many active trainees have no recorded
//       shift (a count, no names) and never shows a bare "Nobody on shift";
//       the Training Division sees those trainees named, 'shift not recorded';
//   V3  a warning about a listed other spreadsheet reaches every role's
//       screen; the "could not confirm" one is a note, not a failure;
//   V6  the Division Menu lists 17 TRAINEE ARCHIVE read only, each entry opens
//       the existing record view (recordV1), and nothing on it writes.
//
//   node test/portal-ui-views-round8.test.js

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

/* ================================================================== */
section('V1  the MD screen says when an open concern was marked closed without a resolution');
/* ================================================================== */
{
  const cases = [
    { row: 5, trainee: 'Avery Alpha', named: true, from: 'Reporter Synthetic', category: 'Conduct', when: 'Tue Aug 18 2026',
      what: 'SYNTHETIC', note: 'Marked closed, but no resolution is recorded' },
    { row: 6, trainee: 'Blake Bravo', named: true, from: 'Reporter Synthetic', category: 'Airway', when: 'Mon Aug 17 2026',
      what: 'SYNTHETIC', note: '' }
  ];
  const p = boot(bootFor(MD, { cases, total: 2, warnings: [], decisions: [], decisionsTotal: 0 }));
  const html = p.html();
  const avery = html.slice(html.indexOf('Avery Alpha'), html.indexOf('Blake Bravo'));
  const blake = html.slice(html.indexOf('Blake Bravo'));
  ok(/Marked closed, but no resolution is recorded/.test(avery), 'the concern marked closed without a resolution carries the note');
  ok(!/Marked closed/.test(blake), 'the plain open concern does not');
  ok(/2 open urgent concerns/.test(html), 'both are counted as open');
  ok(!/Closed concerns and items the tracker has closed are not shown/.test(html) &&
     /resolution/i.test(html.slice(html.lastIndexOf('Read only'))),
     'the footer says a concern leaves this list only when a resolution is recorded');
}

/* ================================================================== */
section('V2  supervisor: a count of trainees with no recorded shift, never a silent 0');
/* ================================================================== */
{
  let p = boot(bootFor(SUP, { shift: 'A', shiftScoped: true, noShiftCount: 2, hotCount: 0, trainees: [], forms: [], warnings: [] }));
  let html = p.html();
  ok(/2 active trainees have no recorded shift/.test(html), 'the empty shift says 2 active trainees have no recorded shift');
  ok(!/No active trainees are assigned to this shift/.test(html), 'and does not claim nobody is on the shift without that');
  ok(/Training Division/.test(html), 'and says the Training Division has their names');
  p = boot(bootFor(SUP, { shift: 'A', shiftScoped: true, noShiftCount: 1, hotCount: 0, forms: [], warnings: [],
    trainees: [{ name: 'Avery Alpha', level: 'EMT', levelKey: 'emt', phase: 'Phase 2', fto: 'Fto Able',
                 lastEval: 'yesterday', urgency: '', why: '' }] }));
  html = p.html();
  ok(/1 active trainee has no recorded shift/.test(html) && /Avery Alpha/.test(html), 'with trainees on the shift, the count is still said (singular)');
  p = boot(bootFor(SUP, { shift: 'A', shiftScoped: true, noShiftCount: 0, hotCount: 0, trainees: [], forms: [], warnings: [] }));
  html = p.html();
  ok(/No active trainees are assigned to this shift/.test(html) && !/no recorded shift/.test(html),
     'with every shift recorded and nobody on this one, it says so plainly');
}
{
  const p = boot(bootFor(DIV, divData({ noShift: [{ name: 'Casey Charlie', level: 'EMT', fto: 'Fto Nobody', why: 'shift not recorded' },
                                                 { name: 'Drew Delta', level: 'EMT', fto: '', why: 'shift not recorded' }] })));
  p.api.run("S.divTab='people';render()");
  const html = p.html();
  ok(/Shift not recorded/.test(html) && /Casey Charlie/.test(html) && /Drew Delta/.test(html),
     'Division People tab names the trainees whose shift is not recorded');
  ok(/22 FTO ROSTER/.test(html) && /01 TRAINEE MASTER/.test(html), 'and says where a shift is read from');
  const none = boot(bootFor(DIV, divData({ noShift: [] })));
  none.api.run("S.divTab='people';render()");
  ok(!/Shift not recorded/.test(none.html()), 'nothing is shown when every active trainee has a shift');
}

/* ================================================================== */
section('V3  a warning about a listed other spreadsheet reaches every role');
/* ================================================================== */
{
  const PROBLEM = 'The other spreadsheet listed in PORTAL_OTHER_SPREADSHEET_IDS ("Synthetic second tracker") is in the ' +
    'Google Drive trash, so nothing in it is current and its rows are left out of every screen here.';
  const CAUTION = 'The portal could not confirm that the other spreadsheet listed in PORTAL_OTHER_SPREADSHEET_IDS is not in ' +
    'the Drive trash (Drive did not answer: Service error). Its rows are shown; if it has been trashed they are a frozen copy and not current.';
  const screens = [
    ['Medical Director', MD, { cases: [], total: 0, decisions: [], decisionsTotal: 0 }],
    ['Supervisor', SUP, { shift: 'A', shiftScoped: true, noShiftCount: 0, hotCount: 0, trainees: [], forms: [] }],
    ['Training Division', DIV, divData()],
    ['FTO', FTO, { trainees: [], forms: [], queue: [] }],
    ['Trainee', TRAINEE, { name: 'Jamie Rivers', level: 'Paramedic', levelKey: 'pmd', phase: 'Phase 2', nextMoves: [],
                           coaching: [], skills: [], forms: [], freshness: [] }]
  ];
  screens.forEach(([label, v, d]) => {
    let html = '';
    try { html = boot(bootFor(v, Object.assign({}, d, { warnings: [PROBLEM] }))).html(); } catch (e) { html = 'THREW ' + e.message; }
    ok(html.indexOf('is in the Google Drive trash, so nothing in it is current') >= 0, label + ' screen shows the other-book problem');
  });
  const md = boot(bootFor(MD, { cases: [], total: 0, decisions: [], decisionsTotal: 0, warnings: [CAUTION] })).html();
  ok(/<div class="note n-info"><b>Note<\/b>The portal could not confirm that the other/.test(md),
     'the "could not confirm" caution is a note on the MD and Division screens, not "Cannot read the record"');
  const md2 = boot(bootFor(MD, { cases: [], total: 0, decisions: [], decisionsTotal: 0, warnings: [PROBLEM] })).html();
  ok(/n-stop"><b>Cannot read the record<\/b>The other spreadsheet listed/.test(md2), 'a book left out is a failure to read');
}

/* ================================================================== */
section('V1  no RESOLUTION (TCO) column: a note on the MD screen, every concern still listed');
/* ================================================================== */
{
  const NO_RES = '04 URGENT CONCERNS RAW has no RESOLUTION (TCO) column, so no concern on it can be read as resolved: ' +
    'every one is treated as open.';
  const md = boot(bootFor(MD, { cases: [], total: 0, decisions: [], decisionsTotal: 0, warnings: [NO_RES] })).html();
  ok(/<div class="note n-info"><b>Note<\/b>04 URGENT CONCERNS RAW has no RESOLUTION \(TCO\) column/.test(md) &&
     !/Cannot read the record/.test(md),
     'the missing-column warning is shown as a note (the tab was read; every concern is kept open), not "Cannot read the record"');
}

/* ================================================================== */
section('V6  Division Menu: 17 TRAINEE ARCHIVE, read only, each entry opens the record view');
/* ================================================================== */
{
  const archived = [
    { name: 'Riley Gone', level: 'Paramedic', finalStatus: 'Cleared to Independent Practice', phaseAtExit: 'Phase 2',
      archived: 'Mon Jul 13 2026', entries: 1, onMaster: false },
    { name: 'Quinn Former', level: 'EMT', finalStatus: 'Hold / Administrative', phaseAtExit: 'Phase 3',
      archived: 'Wed Feb 18 2026', entries: 2, onMaster: false }
  ];
  for (const mayWrite of [true, false]) {
    const p = boot(bootFor(DIV, divData({ archived }), 'LIVE', mayWrite));
    p.api.run("S.divTab='menu';render()");
    const html = p.html();
    const at = html.indexOf('Archived');
    ok(at >= 0 && /Riley Gone/.test(html.slice(at)) && /Quinn Former/.test(html.slice(at)),
       'mayWrite ' + mayWrite + ': the Menu lists the archived trainees under "Archived"');
    ok(/id="pick-archived"/.test(html) && /onchange="pickArchived\(this\.value\)/.test(html),
       '  as a picker that opens one');
    ok(/Read only/i.test(html.slice(at)) && /17 TRAINEE ARCHIVE/.test(html.slice(at)), '  said to be read only, from 17 TRAINEE ARCHIVE');
    ok(/Hold \/ Administrative/.test(html.slice(at)) && /2 archive entries/.test(html.slice(at)), '  with the final status and the entry count');
    p.api.run("pickArchived('1')");
    const call = p.last('recordV1');
    ok(call && call.args[0] === 'Quinn Former', '  picking one calls recordV1 with that name');
    ok(p.api.S.screen === 'record', '  and opens the existing record screen');
    call.ok({ name: 'Quinn Former', total: 1, duplicates: 0, partial: false, scopeNote: '',
      sections: [{ key: 'EVAL', title: 'Shift evaluation', count: 1, newestAgo: '9 months ago',
        current: [{ key: 'EVAL', when: 'Wed Feb 18 2026', ago: '9 months ago', by: 'Fto Able', fields: [{ label: 'Trainee', value: 'Quinn Former' }] }],
        earlier: [] }], timeline: [] });
    const rec = p.html();
    ok(/The whole record/.test(rec) && /Quinn Former/.test(rec), '  which renders the record');
    ok(!/<button(?![^>]*class="(back|more)")[^>]*>/.test(rec.replace(/<button class="back"[^>]*>[^<]*<\/button>/g, '')),
       '  with no control on it but Back (and Show earlier)');
    p.api.run('backFromRecord()');
    ok(p.api.S.screen === 'main' && p.api.S.divTab === 'menu', '  Back returns to the Menu');
  }
  const p = boot(bootFor(DIV, divData({ archived: [], archivedNote: '17 TRAINEE ARCHIVE is not in this spreadsheet, so no archived trainee can be listed.' })));
  p.api.run("S.divTab='menu';render()");
  ok(/17 TRAINEE ARCHIVE is not in this spreadsheet/.test(p.html()), 'a missing archive tab is said on the Menu');
  const q = boot(bootFor(DIV, divData({ archived: [], archivedNote: '' })));
  q.api.run("S.divTab='menu';render()");
  ok(!/pick-archived/.test(q.html()), 'an empty archive shows no picker');
  const older = boot(bootFor(DIV, divData({})));
  older.api.run("S.divTab='menu';render()");
  ok(!/pick-archived/.test(older.html()) && !/Archived/.test(older.html()), 'an older server that sends no archive list shows nothing new');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
