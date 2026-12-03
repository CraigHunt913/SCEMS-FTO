// Field Training (portal) - P11, the portal side of review R5 (tracker fix
// cbab235): a name, email or ID that is also an Object.prototype member
// ('__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf') is an
// ordinary value. A map written as {} and keyed by such a value answers with
// the prototype member (a function, or Object.prototype itself), so a person
// on no row read as present, matched or already seen; '__proto__' as a key
// wrote onto Object.prototype; and some paths threw. Every map keyed by a
// normalised name, email or ID on a path that decides access, visibility or a
// write now has no prototype (Object.create(null)).
//
// Each name is used as a trainee, an FTO, a roster name, a registry name and
// an ID, next to a control with an ordinary synthetic name that must behave
// the same. Every case also checks that Object.prototype, Object and
// Function.prototype are left exactly as they were (and puts them back if
// not, so one case cannot spoil the next).
//
//   S1  sign-in: an identity string that is a prototype member gets no role
//   S2  a trainee of that name: listed, not a duplicate, not incomplete, the
//       Medical Director sees only what that role's rule allows
//   S3  an FTO of that name: rule S shift for the supervisor and the Division
//   S4  17 TRAINEE ARCHIVE: listed once, nothing thrown
//   S5  another spreadsheet: its trainee, its officer, its rows and the merge
//   S6  evidence counts: an FTO, a PERSON ID and a registry name
//   S7  the skill catalog by SKILL ID
//   S8  refreshValidationQueueV1: a READINESS that is a prototype member
//   S9  addTraineeV1: an FTO or a level that is a prototype member
//   S10 the roster-email plan, S11 START, S12 form-response tabs
//   S13 advance, release and close
//   S14 the Division page (Index.html): no "missing function ..." card
//
// Each check runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs
// (a child process per build). Synthetic people only.
//
//   node test/portal-prototype-names.test.js

process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const BUILD = (process.argv.find(a => /^--build=/.test(a)) || '').slice(8);
if (!BUILD) {
  let failed = 0;
  ['modular', 'onefile'].forEach(function (b) {
    const r = spawnSync(process.execPath, [__filename, '--build=' + b], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    process.stdout.write(r.stdout || '');
    if (r.stderr) process.stdout.write(r.stderr);
    if (r.status !== 0) failed++;
    console.log('[' + b + '] ' + (r.status === 0 ? 'passed' : 'FAILED'));
  });
  process.exit(failed ? 1 : 0);
}

const PR = require(path.join(ROOT, 'staging/core/portal-runtime.js'));
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  [' + BUILD + '] ' + w); } else { FAIL++; console.log('  FAIL  [' + BUILD + '] ' + w); } }
function section(t) { console.log('\n' + t); }
function show(x) { return String(JSON.stringify(x)).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); }

const PORTAL_DIR = path.join(ROOT, 'portal');
const ONE = path.join(PORTAL_DIR, 'SCEMS_PORTAL_ONE_FILE.gs');
const SOURCES = BUILD === 'onefile'
  ? [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(ONE, 'utf8') }]
  : fs.readdirSync(PORTAL_DIR).filter(f => /^\d\d_.*\.gs$/.test(f)).sort()
      .map(n => ({ name: n.replace(/\.gs$/, ''), code: fs.readFileSync(path.join(PORTAL_DIR, n), 'utf8') }));
const PAGE = BUILD === 'onefile'
  ? new Function(fs.readFileSync(ONE, 'utf8') + '\nreturn PORTAL_PAGE_HTML;')()
  : fs.readFileSync(path.join(PORTAL_DIR, 'Index.html'), 'utf8');
const T0 = Date.parse('2026-08-19T10:00:00-04:00');
const DAY = 86400000;
const DIV = PR.identityByKey('division').email;
const MD = PR.identityByKey('medical').email;
const SUPA = PR.identityByKey('supervisor').email;
const OWNER = PR.OWNER;
const DOM = '@' + PR.DOMAIN;
const REASON = 'Synthetic probe: program requirements reviewed with the officer.';
const ODD = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf'];

/* ---------------- Object.prototype, Object and Function.prototype ---------------- */
const TARGETS = [['Object.prototype', Object.prototype], ['Object', Object], ['Function.prototype', Function.prototype]];
function protoState() {
  const o = new Map();
  TARGETS.forEach(([label, t]) => Object.getOwnPropertyNames(t).forEach(k => o.set(label + '.' + k, [t, k, Object.getOwnPropertyDescriptor(t, k)])));
  return o;
}
const PROTO0 = protoState();
/** What changed on the three, put back as it was. */
function protoRestore() {
  const now = protoState(), bad = [];
  now.forEach(([t, k, d], key) => {
    const was = PROTO0.get(key);
    if (!was) { bad.push('added ' + key); delete t[k]; return; }
    const w = was[2];
    if (w.value !== d.value || w.get !== d.get || w.set !== d.set) { bad.push('changed ' + key); Object.defineProperty(t, k, w); }
  });
  PROTO0.forEach(([t, k, w], key) => { if (!now.has(key)) { bad.push('removed ' + key); Object.defineProperty(t, k, w); } });
  return bad;
}
/** One case: never throws out, and always checks the prototypes after. */
function guard(label, f) {
  try { f(); } catch (e) { ok(false, label + ': threw ' + String(e && e.message || e).slice(0, 200)); }
  const bad = protoRestore();
  ok(!bad.length, label + ': Object.prototype, Object and Function.prototype left as they were' + (bad.length ? '   ' + bad.slice(0, 6).join(', ') : ''));
}

/* ---------------- the staging book ---------------- */
function fresh(fixtures) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: new Date(T0).toISOString(), fixtures: fixtures || [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function otherBook(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS]; }
function tab(rt, name, bk) { return (bk || book(rt)).sheets.find(s => s.name === name); }
function snapshot(rt) { return JSON.stringify(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid])); }
function hdr(sh) { return (sh.grid[3] || []).map(h => String(h == null ? '' : h).trim().toUpperCase()); }
function addRow(sh, obj) {
  const h = hdr(sh);
  sh.grid.push(h.map(k => (obj[k] === undefined ? '' : obj[k])));
  return sh.grid.length;
}
function rowOf(sh, col, val) { const i = hdr(sh).indexOf(col); return sh.grid.find((r, n) => n > 3 && r && r[i] === val); }
function rowsOf(sh) { const h = hdr(sh); return sh.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; }); }
/** A copy of a seed trainee's master row under another name. */
function copyMaster(rt, from, name, extra, bk) {
  const src = tab(rt, '01 TRAINEE MASTER'), sh = bk ? tab(rt, '01 TRAINEE MASTER', bk) : src;
  const h = hdr(src), r = rowOf(src, 'TRAINEE', from).slice();
  r[h.indexOf('TRAINEE')] = name;
  Object.keys(extra || {}).forEach(k => { r[h.indexOf(k)] = extra[k]; });
  sh.grid.push(r);
}
/** A copy of a seed evaluation (02) for another trainee. */
function copyEval(rt, name) {
  const sh = tab(rt, '02 FTO SHIFT EVAL RAW'), r = rowOf(sh, 'TRAINEE', 'Jamie Rivers').slice();
  r[hdr(sh).indexOf('TRAINEE')] = name;
  sh.grid.push(r);
}
/** An empty tab in a book, with the header row where the portal reads it. */
function newTab(bk, name, headers, id) {
  const sd = { sheetId: id, name: name, grid: [['STAGING - invented data.'], [], [], headers.slice()], maxRows: 1000,
               maxCols: Math.max(26, headers.length), frozenRows: 4, frozenCols: 0, hidden: false,
               validations: {}, formulas: {}, notes: {} };
  bk.sheets.push(sd);
  return sd;
}
function div(rt) { const r = rt.rpc(DIV, 'refreshV1', []); if (!r.ok) throw new Error('Division refresh: ' + r.error.message); return r.value.data; }
function asEditor(rt, fn, args, who) { const r = rt.editorRun(who || DIV, fn, args || []); if (r.error) throw r.error; return r.result; }
const names = list => (list || []).map(x => x.name);
const has = (list, n) => names(list).indexOf(n) >= 0;

/* ================================================================ */
section('S1  sign-in: an identity that is a prototype member gets no role');
// Google always names the visitor by an address, so this is only reachable
// through a caller that sends something else; the role lookup is keyed by
// that string all the same, and must not answer with Object's members.
ODD.forEach(function (nm) {
  guard('S1 ' + show(nm), function () {
    const rt = fresh();
    const r = rt.rpc(nm, 'refreshV1', []);
    const role = r.ok ? r.value.viewer.role : '(refused)';
    ok(role === 'NONE' || role === '(refused)', 'S1 ' + show(nm) + ' as the signed-in identity: role NONE (got ' + show(role) + ')');
    const c = rt.rpc(DIV, 'refreshV1', []);
    ok(c.ok && c.value.viewer.role === 'TRAINING_DIVISION', 'S1 control: the Division still signs in as the Division');
  });
});

/* ================================================================ */
section('S2  a trainee of that name on 01 TRAINEE MASTER');
ODD.forEach(function (nm, i) {
  guard('S2 ' + show(nm), function () {
    const rt = fresh();
    const em = 'syn.odd' + i + DOM;
    copyMaster(rt, 'Jamie Rivers', nm, { 'TRAINEE EMAIL': em, 'EMPLOYEE ID': 'STG-9' + i });
    copyMaster(rt, 'Jamie Rivers', 'Syn Control', { 'TRAINEE EMAIL': 'syn.control' + DOM, 'EMPLOYEE ID': 'STG-80' });
    copyEval(rt, nm); copyEval(rt, 'Syn Control');
    const d = div(rt);
    ok(has(d.people, nm) && has(d.people, 'Syn Control'), 'S2 ' + show(nm) + ': listed on the Division desk with the control');
    ok(d.duplicates.indexOf(nm) < 0 && d.duplicates.indexOf('Syn Control') < 0,
       'S2 ' + show(nm) + ': not reported as a duplicate trainee (duplicates ' + show(d.duplicates) + ')');
    ok(!has(d.incomplete, nm) && !has(d.incomplete, 'Syn Control'),
       'S2 ' + show(nm) + ': not reported as set up incompletely (incomplete ' + show(names(d.incomplete)) + ')');
    ok(has(d.noShift, nm) === has(d.noShift, 'Syn Control'), 'S2 ' + show(nm) + ': rule S shift read as for the control');
    const t = rt.rpc(em, 'refreshV1', []);
    ok(t.ok && t.value.viewer.role === 'TRAINEE' && t.value.viewer.name === nm,
       'S2 ' + show(nm) + ': signs in as that trainee (' + show(t.ok && t.value.viewer.role) + ')');
    ok(rt.rpc(em, 'recordV1', [nm]).ok, 'S2 ' + show(nm) + ': opens their own record');
    const md = rt.rpc(MD, 'recordV1', [nm]), mdc = rt.rpc(MD, 'recordV1', ['Syn Control']);
    const keys = r => r.ok ? r.value.sections.map(s => s.key).join(',') : '(refused ' + r.error.message.slice(0, 60) + ')';
    ok(md.ok && keys(md) === keys(mdc) && !/EVAL/.test(keys(md)),
       'S2 ' + show(nm) + ': with no item routed to the Medical Director, that role sees no shift evaluations (' + keys(md) + ' | control ' + keys(mdc) + ')');
  });
});

/* ================================================================ */
section('S3  an FTO of that name on 22 FTO ROSTER (rule S shift)');
ODD.forEach(function (nm, i) {
  guard('S3 ' + show(nm) + ' on the roster', function () {
    const rt = fresh(['prod-shift']);
    const ro = tab(rt, '22 FTO ROSTER'), fe = 'syn.fto' + i + DOM;
    addRow(ro, { 'FTO': nm, 'EMAIL': fe, 'LEVEL': 'Paramedic', 'ACTIVE': 'Yes', 'SHIFT': 'A' });
    addRow(ro, { 'FTO': 'Syn Officer', 'EMAIL': 'syn.officer' + DOM, 'LEVEL': 'Paramedic', 'ACTIVE': 'Yes', 'SHIFT': 'A' });
    copyMaster(rt, 'Jamie Rivers', 'Syn Shifted', { 'ASSIGNED FTO': nm, 'TRAINEE EMAIL': 'syn.shifted' + DOM, 'EMPLOYEE ID': 'STG-81' });
    copyMaster(rt, 'Jamie Rivers', 'Syn Shifted Control', { 'ASSIGNED FTO': 'Syn Officer', 'TRAINEE EMAIL': 'syn.shifted.c' + DOM, 'EMPLOYEE ID': 'STG-82' });
    const s = rt.rpc(SUPA, 'refreshV1', []);
    const mine = s.ok ? names(s.value.data.trainees) : [];
    ok(mine.indexOf('Syn Shifted') >= 0 && mine.indexOf('Syn Shifted Control') >= 0,
       'S3 ' + show(nm) + ': the A-shift supervisor sees the trainee whose officer is on A shift (' + show(mine) + ')');
    const d = div(rt);
    ok(!has(d.noShift, 'Syn Shifted') && !has(d.noShift, 'Syn Shifted Control'), 'S3 ' + show(nm) + ': not listed as shift not recorded');
    const f = rt.rpc(fe, 'refreshV1', []);
    ok(f.ok && f.value.viewer.role === 'FTO' && f.value.viewer.name === nm, 'S3 ' + show(nm) + ': signs in as that FTO');
    ok(rt.rpc(fe, 'personDetailV1', ['Syn Shifted']).ok, 'S3 ' + show(nm) + ': opens their own trainee');
  });
  guard('S3 ' + show(nm) + ' on no roster row', function () {
    const rt = fresh(['prod-shift']);
    copyMaster(rt, 'Jamie Rivers', 'Syn Stray', { 'ASSIGNED FTO': nm, 'TRAINEE EMAIL': 'syn.stray' + DOM, 'EMPLOYEE ID': 'STG-83' });
    copyMaster(rt, 'Jamie Rivers', 'Syn Stray Control', { 'ASSIGNED FTO': 'Syn Ghost', 'TRAINEE EMAIL': 'syn.stray.c' + DOM, 'EMPLOYEE ID': 'STG-84' });
    const d = div(rt);
    ok(has(d.noShift, 'Syn Stray') && has(d.noShift, 'Syn Stray Control'),
       'S3 ' + show(nm) + ': a trainee whose officer is on no roster row is listed as shift not recorded (' + show(names(d.noShift)) + ')');
    ok(has(d.incomplete, 'Syn Stray') === has(d.incomplete, 'Syn Stray Control'), 'S3 ' + show(nm) + ': set-up read as for the control');
    const s = rt.rpc(SUPA, 'refreshV1', []);
    const mine = s.ok ? names(s.value.data.trainees) : ['(refused)'];
    ok(mine.indexOf('Syn Stray') < 0 && mine.indexOf('Syn Stray Control') < 0, 'S3 ' + show(nm) + ': on no shift list');
  });
});

/* ================================================================ */
section('S4  17 TRAINEE ARCHIVE');
ODD.forEach(function (nm) {
  guard('S4 ' + show(nm), function () {
    const rt = fresh(['archive']);
    const ar = tab(rt, '17 TRAINEE ARCHIVE');
    [nm, 'Syn Archived'].forEach(n => addRow(ar, { 'DATE ARCHIVED': new Date(T0 - 30 * DAY), 'TRAINEE': n, 'LEVEL': 'EMT',
      'PHASE AT EXIT': 'Phase 1', 'FINAL STATUS': 'Resigned', 'EVALS LOGGED': 0 }));
    const d = div(rt);
    const a = (d.archived || []).find(x => x.name === nm), c = (d.archived || []).find(x => x.name === 'Syn Archived');
    ok(a && c && a.entries === 1 && c.entries === 1 && a.onMaster === false && c.onMaster === false && a.finalStatus === 'Resigned',
       'S4 ' + show(nm) + ': listed once, not on the master, as the control (' + show(a) + ')');
  });
});

/* ================================================================ */
section('S5  another spreadsheet (PORTAL_OTHER_SPREADSHEET_IDS)');
ODD.forEach(function (nm, i) {
  guard('S5 ' + show(nm), function () {
    const rt = fresh(['other-book']);
    const ob = otherBook(rt), oid = ob.id;
    const om = newTab(ob, '01 TRAINEE MASTER', tab(rt, '01 TRAINEE MASTER').grid[3], 7101);
    copyMaster(rt, 'Jamie Rivers', nm, { 'TRAINEE EMAIL': 'syn.away' + i + DOM, 'EMPLOYEE ID': 'STG-7' + i }, ob);
    copyMaster(rt, 'Jamie Rivers', 'Syn Elsewhere', { 'TRAINEE EMAIL': 'syn.elsewhere' + DOM, 'EMPLOYEE ID': 'STG-79' }, ob);
    void om;
    const oro = newTab(ob, '22 FTO ROSTER', tab(rt, '22 FTO ROSTER').grid[3], 7102);
    addRow(oro, { 'FTO': nm, 'EMAIL': 'syn.awayfto' + i + DOM, 'LEVEL': 'Paramedic', 'ACTIVE': 'Yes' });
    addRow(oro, { 'FTO': 'Syn Other Officer', 'EMAIL': 'syn.otherfto' + DOM, 'LEVEL': 'Paramedic', 'ACTIVE': 'Yes' });
    const oev = newTab(ob, '19 SKILL EVIDENCE LOG', tab(rt, '19 SKILL EVIDENCE LOG').grid[3], 7103);
    [[nm, 'P11 probe: other-book row keyed ' + i], ['STG-R-OTHER-1', 'P11 probe: other-book control row']].forEach(([id, note], k) =>
      addRow(oev, { 'TIMESTAMP': new Date(T0 - (3 + k) * DAY), 'SHIFT DATE': new Date(T0 - (3 + k) * DAY), 'TRAINEE': 'Jamie Rivers',
        'FTO': 'Dana Whitlock', 'SKILL': 'IV access', 'SKILL ID': 'SK-1', 'STAGE': 'P', 'OUTCOME': 'Successful', 'NOTE': note,
        'SOURCE RESPONSE ID': id, 'VALIDATION RESULT': 'ACCEPTED' }));
    const d = div(rt);
    ok(has(d.people, nm) && has(d.people, 'Syn Elsewhere'),
       'S5 ' + show(nm) + ': a trainee only on the other spreadsheet is listed, as the control (' + has(d.people, nm) + '/' + has(d.people, 'Syn Elsewhere') + ')');
    const f = rt.rpc('syn.awayfto' + i + DOM, 'refreshV1', []), fc = rt.rpc('syn.otherfto' + DOM, 'refreshV1', []);
    ok(f.ok && fc.ok && f.value.viewer.role === fc.value.viewer.role && f.value.viewer.role === 'FTO',
       'S5 ' + show(nm) + ': an officer only on the other roster signs in as the control does (' + show(f.ok && f.value.viewer.role) + ')');
    const all = asEditor(rt, 'readTabAllV1_', ['19 SKILL EVIDENCE LOG']);
    const iNote = all.headers.map(String).indexOf('NOTE');
    const notes = all.rows.map(r => String(r[iNote]));
    ok(notes.indexOf('P11 probe: other-book row keyed ' + i) >= 0 && notes.indexOf('P11 probe: other-book control row') >= 0,
       'S5 ' + show(nm) + ': its row with SOURCE RESPONSE ID ' + show(nm) + ' is read with this book\'s rows, as the control');
    const plan = asEditor(rt, 'mergePlanV1_', [oid, '19 SKILL EVIDENCE LOG'], OWNER);
    const keys = (plan.missing || []).map(m => m.key);
    ok(!plan.problem && keys.indexOf(nm) >= 0 && keys.indexOf('STG-R-OTHER-1') >= 0,
       'S5 ' + show(nm) + ': the merge plan brings that row across, as the control (missing ' + show(keys) + ', present ' + plan.present + ')');
  });
});

/* ================================================================ */
section('S6  evidence counts: an FTO, a PERSON ID and a registry name');
function evidenceBook() {
  const rt = fresh();
  const ev = tab(rt, '19 SKILL EVIDENCE LOG');
  ev.grid[3].push('PERSON ID');
  ev.grid.forEach((r, n) => { if (n > 3 && r) while (r.length < ev.grid[3].length) r.push(''); });
  return rt;
}
let EVK = 0;
function evRow(rt, o) {
  EVK++;
  const when = new Date(T0 - (o.day || 1) * DAY);
  addRow(tab(rt, '19 SKILL EVIDENCE LOG'), Object.assign({ 'TIMESTAMP': when, 'SHIFT DATE': when, 'FTO': 'Dana Whitlock',
    'SKILL': 'Intubation', 'SKILL ID': 'SK-2', 'STAGE': 'P', 'OUTCOME': 'Successful', 'NOTE': 'P11 probe row.',
    'SOURCE RESPONSE ID': 'STG-P11-' + EVK, 'VALIDATION RESULT': 'ACCEPTED', 'PERSON ID': '' }, o, { day: undefined }));
}
function registry(rt, pid, display) {
  addRow(tab(rt, '90 PERSON REGISTRY'), { 'PERSON ID': pid, 'TYPE': 'TRAINEE', 'DISPLAY NAME': display,
    'NORMALIZED NAME': display.toLowerCase(), 'ACTIVE': 'Y', 'SOURCE': 'STAGING (invented)' });
}
const counts = (rt, who) => JSON.stringify(asEditor(rt, 'evidenceCountsForSkillV1_', [who, 'Intubation', 'SK-2']));
ODD.forEach(function (nm) {
  guard('S6 ' + show(nm) + ' as an FTO', function () {
    const rt = evidenceBook();
    evRow(rt, { 'TRAINEE': 'Syn Counted', day: 4 }); evRow(rt, { 'TRAINEE': 'Syn Counted', 'FTO': nm, day: 2 });
    evRow(rt, { 'TRAINEE': 'Syn Counted Control', day: 4 }); evRow(rt, { 'TRAINEE': 'Syn Counted Control', 'FTO': 'Syn Officer', day: 2 });
    const a = counts(rt, 'Syn Counted'), c = counts(rt, 'Syn Counted Control');
    ok(a === c && JSON.parse(a).distinctFtos === 2, 'S6 ' + show(nm) + ': an FTO of that name is one more distinct FTO (' + a + ' | control ' + c + ')');
  });
  guard('S6 ' + show(nm) + ' as a PERSON ID on no registry row', function () {
    const rt = evidenceBook();
    evRow(rt, { 'TRAINEE': 'Syn Pid', 'PERSON ID': nm, day: 4 }); evRow(rt, { 'TRAINEE': 'Syn Pid', 'PERSON ID': nm, day: 2 });
    evRow(rt, { 'TRAINEE': 'Syn Pid Control', 'PERSON ID': 'P-NOT-ON-REGISTRY', day: 4 });
    evRow(rt, { 'TRAINEE': 'Syn Pid Control', 'PERSON ID': 'P-NOT-ON-REGISTRY', day: 2 });
    const a = counts(rt, 'Syn Pid'), c = counts(rt, 'Syn Pid Control');
    ok(a === c && JSON.parse(a).successful === 2, 'S6 ' + show(nm) + ': rows count by their TRAINEE name, as the control (' + a + ' | control ' + c + ')');
  });
  guard('S6 ' + show(nm) + ' as a registry PERSON ID', function () {
    const rt = evidenceBook();
    registry(rt, nm, 'Syn Registered'); registry(rt, 'P-SYN-REG', 'Syn Registered Control');
    evRow(rt, { 'TRAINEE': 'Old Spelling A', 'PERSON ID': nm, day: 3 });
    evRow(rt, { 'TRAINEE': 'Old Spelling B', 'PERSON ID': 'P-SYN-REG', day: 3 });
    const a = counts(rt, 'Syn Registered'), c = counts(rt, 'Syn Registered Control');
    ok(a === c && JSON.parse(a).successful === 1, 'S6 ' + show(nm) + ': the row counts for the registry person (' + a + ' | control ' + c + ')');
    ok(counts(rt, 'Old Spelling A') === counts(rt, 'Old Spelling B'), 'S6 ' + show(nm) + ': and not for the old spelling, as the control');
  });
  guard('S6 ' + show(nm) + ' as a registry name', function () {
    const rt = evidenceBook();
    registry(rt, 'P-SYN-ODD', nm); registry(rt, 'P-SYN-CTL', 'Syn Named Control');
    evRow(rt, { 'TRAINEE': 'Old Spelling C', 'PERSON ID': 'P-SYN-ODD', day: 3 });
    evRow(rt, { 'TRAINEE': 'Old Spelling D', 'PERSON ID': 'P-SYN-CTL', day: 3 });
    const a = counts(rt, nm), c = counts(rt, 'Syn Named Control');
    ok(a === c && JSON.parse(a).successful === 1, 'S6 ' + show(nm) + ': a trainee registered under that name gets the row (' + a + ')');
  });
});

/* ================================================================ */
section('S7  the skill catalog read by SKILL ID');
function matrixRow(rt, o) {
  addRow(tab(rt, '05 SKILLS PROGRESS'), Object.assign({ 'TRAINEE': 'Jamie Rivers', 'SKILL': 'Syn Skill', 'STAGE': 'P', 'LEVEL': 'Paramedic',
    'READINESS': 'IN PROGRESS', 'SIGN-OFF': '', 'DOMAIN': 'Cardiac', 'SUCCESSFUL REPS': 1, 'INDEPENDENT REPS': 0,
    'DISTINCT DATES': 1, 'DISTINCT FTOS': 1 }, o));
}
ODD.forEach(function (nm) {
  guard('S7 ' + show(nm), function () {
    const rt = fresh();
    matrixRow(rt, { 'SKILL ID': nm }); matrixRow(rt, { 'SKILL ID': 'SK-404' });
    const rows = asEditor(rt, 'skillsForV1_', ['jamie rivers']);
    const a = rows.find(r => r.skillId === nm), c = rows.find(r => r.skillId === 'SK-404');
    const shape = r => r ? JSON.stringify(Object.assign({}, r, { skillId: '' })) : 'none';
    ok(a && c && shape(a) === shape(c), 'S7 ' + show(nm) + ': a SKILL ID on no catalog row has no catalog bars, as the control (' + shape(a).slice(0, 160) + ')');
  });
});

/* ================================================================ */
section('S8  refreshValidationQueueV1: READINESS and TRAINEE');
ODD.forEach(function (nm) {
  guard('S8 ' + show(nm), function () {
    const rt = fresh();
    matrixRow(rt, { 'SKILL': 'Syn Skill A', 'SKILL ID': 'SK-90', 'READINESS': nm });
    matrixRow(rt, { 'SKILL': 'Syn Skill B', 'SKILL ID': 'SK-91', 'READINESS': 'READY FOR VALIDATION' });
    matrixRow(rt, { 'TRAINEE': nm, 'SKILL': 'Syn Skill C', 'SKILL ID': 'SK-92', 'READINESS': 'READY FOR VALIDATION' });
    const r = rt.rpc(DIV, 'refreshValidationQueueV1', []);
    const open = rowsOf(tab(rt, '20 SKILL VALIDATION QUEUE')).filter(q => q['RECORD STATUS'] === 'OPEN');
    const by = sid => open.filter(q => q['SKILL ID'] === sid);
    ok(r.ok && by('SK-90').length === 0, 'S8 ' + show(nm) + ': READINESS ' + show(nm) + ' opens no request (' + by('SK-90').length + ' OPEN)');
    ok(by('SK-91').length === 1, 'S8 control: READY FOR VALIDATION opens one request');
    ok(by('SK-92').length === 1 && by('SK-92')[0]['TRAINEE'] === nm, 'S8 ' + show(nm) + ': a trainee of that name READY FOR VALIDATION gets one request');
  });
});

/* ================================================================ */
section('S9  addTraineeV1 (Bring someone on)');
ODD.forEach(function (nm, i) {
  guard('S9 ' + show(nm) + ' as the FTO', function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'addTraineeV1', [{ name: 'Syn Newcomer', email: 'syn.newcomer' + DOM, level: 'EMT', fto: nm }]);
    ok(!r.ok && /not on the active FTO roster/.test(r.error.message) && snapshot(rt) === before,
       'S9 ' + show(nm) + ': an FTO of that name on no roster row is refused, nothing written (' + (r.ok ? 'ADDED' : r.error.message.slice(0, 80)) + ')');
    const c = rt.rpc(DIV, 'addTraineeV1', [{ name: 'Syn Newcomer Control', email: 'syn.newcomer.c' + DOM, level: 'EMT', fto: 'Syn Ghost' }]);
    ok(!c.ok && /not on the active FTO roster/.test(c.error.message), 'S9 control: an officer on no roster row is refused');
  });
  guard('S9 ' + show(nm) + ' as the level', function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'addTraineeV1', [{ name: 'Syn Newcomer', email: 'syn.newcomer' + DOM, level: nm, fto: 'Dana Whitlock' }]);
    ok(!r.ok && /Pick a level/.test(r.error.message) && snapshot(rt) === before,
       'S9 ' + show(nm) + ': a level of that name is refused, nothing written (' + (r.ok ? 'ADDED' : r.error.message.slice(0, 80)) + ')');
  });
  guard('S9 ' + show(nm) + ' as the name', function () {
    const rt = fresh();
    const r = rt.rpc(DIV, 'addTraineeV1', [{ name: nm, email: 'syn.added' + i + DOM, level: 'EMT', fto: 'Dana Whitlock' }]);
    const c = rt.rpc(DIV, 'addTraineeV1', [{ name: 'Syn Added Control', email: 'syn.added.c' + DOM, level: 'EMT', fto: 'Dana Whitlock' }]);
    const row = rowOf(tab(rt, '01 TRAINEE MASTER'), 'TRAINEE', nm);
    ok(r.ok && c.ok && row && row[hdr(tab(rt, '01 TRAINEE MASTER')).indexOf('LEVEL')] === 'EMT',
       'S9 ' + show(nm) + ': a trainee of that name is added as the control is (' + (r.ok ? 'added' : r.error.message.slice(0, 80)) + ')');
  });
});

/* ================================================================ */
section('S10 the roster-email plan; S11 START; S12 form-response tabs');
ODD.forEach(function (nm, i) {
  guard('S10 ' + show(nm), function () {
    const rt = fresh();
    rt.state().scriptProperties.PORTAL_ROSTER_EMAILS = nm + ' syn.addr' + i + DOM + '\nSyn Ghost syn.ghost' + DOM;
    const p = asEditor(rt, 'rosterEmailPlanV1_', [], OWNER);
    ok(!p.problem && has(p.notFound, 'Syn Ghost') && !has(p.set, nm) && !has(p.hasOne, nm),
       'S10 ' + show(nm) + ': the plan reads, and writes nothing for a name on no roster row (notFound ' + show(names(p.notFound)) + ')');
  });
  guard('S11 ' + show(nm), function () {
    const rt = fresh();
    copyMaster(rt, 'Jamie Rivers', 'Syn Orphan', { 'ASSIGNED FTO': nm, 'TRAINEE EMAIL': 'syn.orphan' + DOM, 'EMPLOYEE ID': 'STG-85' });
    copyMaster(rt, 'Jamie Rivers', 'Syn Orphan Control', { 'ASSIGNED FTO': 'Syn Ghost', 'TRAINEE EMAIL': 'syn.orphan.c' + DOM, 'EMPLOYEE ID': 'STG-86' });
    const txt = String(asEditor(rt, 'START', [], OWNER));
    ok(txt.indexOf('Syn Orphan -> ' + nm) >= 0 && txt.indexOf('Syn Orphan Control -> Syn Ghost') >= 0,
       'S11 ' + show(nm) + ': START names the trainee whose officer is on no roster row, as the control');
  });
  guard('S12 ' + show(nm), function () {
    const rt = fresh();
    const bk = book(rt);
    bk.sheets.push({ sheetId: 7201, name: 'Form Responses 9', grid: [
      ['Timestamp', 'Email Address', 'FTO', 'Trainee', 'Response ID'],
      [new Date(T0 - 2 * DAY), 'syn.fto' + i + DOM, nm, 'Jamie Rivers', nm],
      [new Date(T0 - 2 * DAY), 'syn.officer' + DOM, 'Syn Officer', 'Jamie Rivers', 'STG-RESP-CTRL']],
      maxRows: 1000, maxCols: 26, frozenRows: 1, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} });
    const s = rt.editorRun(OWNER, 'suggestFtoEmails', []);
    ok(!s.error, 'S12 ' + show(nm) + ': suggestFtoEmails reads an FTO of that name (' + (s.error ? s.error.message.slice(0, 80) : 'ok') + ')');
    const w = asEditor(rt, 'waitingFormResponsesV1_', []);
    const t = (w.tabs || []).find(x => x.name === 'Form Responses 9') || { responses: [] };
    const a = t.responses.find(x => x.responseId === nm), c = t.responses.find(x => x.responseId === 'STG-RESP-CTRL');
    ok(a && c && a.inLog === false && c.inLog === false,
       'S12 ' + show(nm) + ': a response with that id is waiting, not "already in the log", as the control (' + show(a && a.inLog) + ')');
  });
});

/* ================================================================ */
section('S13 advance, release and close');
function lifecycle(rt, fn, who) {
  const before = snapshot(rt);
  const r = rt.rpc(DIV, fn, [who, REASON]);
  return { ok: r.ok, msg: r.ok ? String(r.value && r.value.message || '') : r.error.message, wrote: snapshot(rt) !== before };
}
ODD.forEach(function (nm, i) {
  ['advanceTraineePhaseV1', 'releaseTraineeV1', 'closeTraineeV1'].forEach(function (fn) {
    guard('S13 ' + show(nm) + ' ' + fn, function () {
      const a = fresh(), c = fresh();
      copyMaster(a, 'Alex Bramble', nm, { 'TRAINEE EMAIL': 'syn.life' + i + DOM, 'EMPLOYEE ID': 'STG-6' + i });
      copyMaster(c, 'Alex Bramble', 'Syn Life Control', { 'TRAINEE EMAIL': 'syn.life' + i + DOM, 'EMPLOYEE ID': 'STG-6' + i });
      const x = lifecycle(a, fn, nm), y = lifecycle(c, fn, 'Syn Life Control');
      const norm = s => s.split(nm).join('<name>').split('Syn Life Control').join('<name>');
      ok(x.ok === y.ok && x.wrote === y.wrote && norm(x.msg) === norm(y.msg),
         'S13 ' + show(nm) + ' ' + fn + ': the same outcome as the control (' + (x.ok ? 'done' : 'refused') + ': ' + show(norm(x.msg).slice(0, 90)) + ')');
      const n = fresh(), before = snapshot(n);
      const z = n.rpc(DIV, fn, [nm, REASON]);
      ok(!z.ok && /No trainee named/.test(z.error.message) && snapshot(n) === before,
         'S13 ' + show(nm) + ' ' + fn + ': a name on no master row is refused, nothing written (' + (z.ok ? 'DONE' : z.error.message.slice(0, 60)) + ')');
    });
  });
});

/* ================================================================ */
section('S14 the Division page (Index.html)');
function mk(id) { return { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }; }
function unescapeHtml(s) {
  return String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
function textOf(html) { return unescapeHtml(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' '); }
const BODY = PAGE.slice(PAGE.lastIndexOf('<script>') + 8, PAGE.lastIndexOf('</script>'));
/** The page booted on what refreshV1 answers for the Division. */
function pageOn(rt) {
  const nodes = {}, view = mk('view');
  let viewHtml = '';
  Object.defineProperty(view, 'innerHTML', { get() { return viewHtml; }, set(h) { viewHtml = String(h); } });
  nodes.view = view;
  const doc = { getElementById: id => (nodes[id] = nodes[id] || mk(id)) };
  const win = { scrollTo() {}, open() { return null; } };
  const run = new Proxy({}, { get(_, prop) {
    if (/^with/.test(String(prop))) return () => run;
    return function () {};
  } });
  const google = { script: { run: run } };
  const r = rt.rpc(DIV, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) + '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, win, () => {}, () => true, google);
  return { api, html: () => view.innerHTML, data: r.value.data };
}
ODD.forEach(function (nm, i) {
  guard('S14 ' + show(nm), function () {
    const rt = fresh();
    copyMaster(rt, 'Jamie Rivers', nm, { 'TRAINEE EMAIL': 'syn.page' + i + DOM, 'EMPLOYEE ID': 'STG-5' + i });
    copyMaster(rt, 'Jamie Rivers', 'Syn Page Control', { 'TRAINEE EMAIL': 'syn.page.c' + DOM, 'EMPLOYEE ID': 'STG-59' });
    copyEval(rt, nm); copyEval(rt, 'Syn Page Control');
    const p = pageOn(rt);
    p.api.run("S.divTab = 'moves'; render()");
    const moves = textOf(p.html());
    ok(moves.indexOf(nm) < 0 && moves.indexOf('Syn Page Control') < 0 && !/native code|\[object Object\]/.test(moves),
       'S14 ' + show(nm) + ': a trainee with nothing to do is not on the Moves tab, as the control (' +
       show((moves.match(/(Missing|missing) [^&]{0,40}/) || [''])[0]) + ')');
    p.api.run("S.divTab = 'people'; render()");
    const people = textOf(p.html());
    ok(people.indexOf(nm) >= 0 && people.indexOf('Syn Page Control') >= 0, 'S14 ' + show(nm) + ': and is on the People tab, as the control');
  });
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
