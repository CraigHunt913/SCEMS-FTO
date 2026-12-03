// Field Training (portal) - fixes from the cleanup review (review8c F1, F2,
// F3, F4). Synthetic people only (the staging sandbox: invented names).
//
//   F1  The override marker is recognised ONLY in brackets: '[' or U+FF3B,
//       THRESHOLD, OVERRIDE, ']' or U+FF3D, matched on NFKC and case, with
//       any spacing or invisible characters inside. The bare words
//       ("Not a threshold override", "Threshold overrides are rare") are the
//       person's own words: they open no gate and are never deleted.
//       (a) bracket-only recognition, for a call that does not say what kind
//           of approval it is (an older page): approveSignoffV1 and
//           acceptSkillV1 on a skill the matrix does not call READY.
//       (b) the stored reason: only the bracketed markers typed are taken out,
//           then one canonical '[THRESHOLD OVERRIDE] ' goes in front; every
//           other character the person typed stays.
//       (c) explicit intent: the page sends expect.gate - 'ready' for a plain
//           Approve / Accept, 'override' for Approve as override. 'ready' on
//           a skill the gate no longer opens is the rule V refusal ("This
//           request has changed since you opened it. Nothing was written."),
//           whatever the reason holds; 'override' stores the canonical marker
//           (the page adds it, the person does not type it).
//       The page is run against the server (the staging emulator), so what it
//       sends and what the server does are checked together, including the
//       review's browser repro: a plain approval prepared on a READY card
//       whose words mention "threshold override", then the matrix stops
//       calling it ready.
//   F2  The reason minimum counts letters (\p{L}) and decimal digits (\p{Nd})
//       after NFC and after the bracketed markers are taken out: circled
//       digits, superscripts and Roman numerals do not count, a full-width
//       marker is a marker, a decomposed letter is one letter. The page and
//       the server agree on every string.
//   F3  SIGN-OFF exactly EXPIRED (trimmed, any case) is the tracker's
//       revalidation state, not signed off: with READY FOR VALIDATION it gets
//       the plain approval. Every other non-blank SIGN-OFF still counts.
//   F4  LAST DATE: the latest row as the tracker's latestByTimestampV19_
//       picks it, a SHIFT DATE before 1970 or a time of day (1899-12-30)
//       included.
//
// Each check runs on the modular sources AND on portal/SCEMS_PORTAL_ONE_FILE.gs
// (a child process per build); the page is portal/Index.html, or the page the
// one-file build carries (PORTAL_PAGE_HTML).
//
//   node test/portal-clean-review-fixes.test.js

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
function guard(f) { try { f(); } catch (e) { ok(false, 'threw: ' + (e && e.stack || e)); } }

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
const DIV = PR.identityByKey('division').email;
const MARK = '[THRESHOLD OVERRIDE]';
const CHANGED = 'This request has changed since you opened it. Nothing was written.';

function fresh(fixtures) {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: new Date(T0).toISOString(), fixtures: fixtures || [] });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function snapshot(rt) { return JSON.stringify(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid])); }
function run(rt, fn, args) { const r = rt.editorRun(DIV, fn, args); if (r.error) throw r.error; return r.result; }
function desk(rt) { return rt.rpc(DIV, 'refreshV1', []).value.data.queue; }
function logRows(rt) {
  const g = sheet(rt, '21 SKILL SIGN-OFF LOG').grid, h = (g[3] || []).map(String);
  return g.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).map(r => ({
    skill: r[h.indexOf('SKILL')], why: r[h.indexOf('RATIONALE')] }));
}
const lastLog = rt => { const l = logRows(rt); return l[l.length - 1] || {}; };
function expectOf(c, gate) {
  const e = { trainee: c.trainee, skill: c.skill, skillId: c.skillId || '', requestId: c.requestId || '', requested: c.since || '' };
  if (gate !== undefined) e.gate = gate;
  return e;
}
/* An OPEN request on 20 SKILL VALIDATION QUEUE (the reviewer's probe row). */
function addQueueRow(rt, trainee, sid, skill, rid) {
  sheet(rt, '20 SKILL VALIDATION QUEUE').grid.push([new Date(T0 - 3600000), trainee, sid, 'Cardiac', skill, '9 successful',
    '', '', '', '', '', 'OPEN', '', rid || '']);
  return sheet(rt, '20 SKILL VALIDATION QUEUE').grid.length;
}
/* Matrix (05): TRAINEE, SKILL, STAGE, LAST DATE, LAST FTO, LEVEL, READINESS, SIGN-OFF, DOMAIN, SKILL ID, 4 counts. */
function setM(rt, trainee, sid, col, v) {
  const g = sheet(rt, '05 SKILLS PROGRESS').grid, h = g[3].map(String);
  const r = g.find((x, i) => i > 3 && x && x[h.indexOf('TRAINEE')] === trainee && x[h.indexOf('SKILL ID')] === sid);
  if (!r) throw new Error('no matrix row ' + sid);
  r[h.indexOf(col)] = v;
}
const card = (rt, skill) => desk(rt).find(q => q.skill === skill);
function approve(rt, skill, why, gate) {
  const c = card(rt, skill);
  return rt.rpc(DIV, 'approveSignoffV1', [c.row, why, c.requestId, expectOf(c, gate)]);
}

/* ---------------- the page, in a fake DOM, wired to the server ---------------- */
function unescapeHtml(s) {
  return String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
function textOf(html) { return unescapeHtml(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' '); }
function mk(id) { return { id: id, textContent: '', innerHTML: '', value: '', disabled: false, style: {} }; }
const BODY = PAGE.slice(PAGE.lastIndexOf('<script>') + 8, PAGE.lastIndexOf('</script>'));
/** The page booted on what refreshV1 answers for the Division, its
 *  google.script.run calls answered by the same runtime (flush). */
function pageOn(rt) {
  const nodes = {}, alerts = [], calls = [];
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
        if (m[1] === 'textarea') n.value = unescapeHtml(viewHtml.slice(re.lastIndex, viewHtml.indexOf('</textarea>', re.lastIndex)));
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
      return function () { calls.push({ fn: String(prop), args: [].slice.call(arguments), ok: st.ok, fail: st.fail, user: st.user }); };
    } });
  }
  const google = { script: { get run() { return chain({}); } } };
  const r = rt.rpc(DIV, 'refreshV1', []);
  const bootObj = Object.assign({ version: 'portal-test', deferred: false, errorCode: '' }, r.value);
  const fn = new Function('document', 'window', 'alert', 'confirm', 'google',
    BODY.replace(/<\?!=\s*boot\s*\?>/, JSON.stringify(bootObj)) +
    '\nreturn { run: function (c) { return eval(c); } };');
  const api = fn(doc, win, m => alerts.push(String(m)), () => true, google);
  let sent = 0;
  const p = {
    api, nodes, alerts, calls, html: () => view.innerHTML,
    last: name => calls.filter(c => c.fn === name).pop(),
    flush() {
      for (let n = 0; sent < calls.length && n < 50; n++) {
        const c = calls[sent++];
        const a = rt.rpc(DIV, c.fn, c.args);
        if (a.ok) { if (c.ok) c.ok(a.value, c.user); } else if (c.fail) c.fail(a.error, c.user);
      }
    },
    js: v => JSON.stringify(v)
  };
  p.flush();
  return p;
}
function openCard(p, skill) {
  const q = p.api.run('BOOT.data.queue').find(x => x.skill === skill);
  if (!q) throw new Error('no desk card for ' + skill);
  p.api.run('openSignoff(' + [q.row, q.trainee, q.skill, q.evidence || '', q.requestId || ''].map(v => JSON.stringify(v)).join(',') + ')');
  return q;
}
function typeWhy(p, id, v) {
  p.nodes[id].value = v;
  p.api.run(id === 'why' ? 'syncDecideBtns()' : 'syncAcceptBtn()');
}

/* Reasons whose words mention a threshold override, with no brackets. */
const BARE = [
  'Not a threshold override: all four bars met.',
  'No threshold override needed here, observed twice.',
  'Threshold overrides are rare; observed twice.',
  'threshold override observed directly twice',
  'Bars met on two shifts, no threshold override needed.',
  'No threshold-override needed, bars met.'
];

/* ================================================================== */
section('F1a  Bracket-only: the bare words open no gate (a call without expect.gate, as an older page sends)');
/* ================================================================== */
// The reviewer's probe (not_ready_plain.js): an OPEN request for 12-lead
// acquisition, which the matrix reads IN PROGRESS.
BARE.forEach(function (why) {
  guard(function () {
    const rt = fresh();
    const row = addQueueRow(rt, 'Jamie Rivers', 'SK-3', '12-lead acquisition', 'QR-X3');
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'approveSignoffV1', [row, why, 'QR-X3',
      { trainee: 'Jamie Rivers', skill: '12-lead acquisition', skillId: 'SK-3', requestId: 'QR-X3', requested: '' }]);
    ok(!r.ok && /does not call this READY FOR VALIDATION/.test(r.error.message) && snapshot(rt) === before,
       'approveSignoffV1 on an IN PROGRESS skill, ' + show(why) + ': refused by the gate, nothing written (' +
       (r.ok ? 'APPROVED, stored ' + show(lastLog(rt).why) : r.error.message.slice(0, 60)) + ')');
  });
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-3', '12-lead acquisition', why]);
    ok(!r.ok && /does not call this READY FOR VALIDATION/.test(r.error.message) && snapshot(rt) === before,
       'acceptSkillV1 on an IN PROGRESS skill, ' + show(why) + ': refused, no queue row appended, nothing written');
  });
  guard(function () {
    const rt = fresh();
    const r = approve(rt, 'Intubation', why);
    ok(r.ok && lastLog(rt).why === why,
       'a plain approval on a READY skill, ' + show(why) + ': recorded and stored exactly as typed, not relabelled an override (' +
       (r.ok ? show(lastLog(rt).why) : r.error.message.slice(0, 60)) + ')');
  });
});
// The bracketed marker, in any of its forms, is still the marker.
const WHY = 'Observed directly on two separate shifts.';
[
  ['[threshold override] ' + WHY, 'lower case'],
  ['[ Threshold  Override ] ' + WHY, 'spaces inside, mixed case'],
  ['[THRESHOLD\u00A0OVERRIDE] ' + WHY, 'NBSP inside'],
  ['\uFF3BTHRESHOLD OVERRIDE\uFF3D ' + WHY, 'full-width brackets'],
  ['\uFF3B\uFF34\uFF28\uFF32\uFF25\uFF33\uFF28\uFF2F\uFF2C\uFF24\u3000\uFF2F\uFF36\uFF25\uFF32\uFF32\uFF29\uFF24\uFF25\uFF3D ' + WHY,
   'full-width brackets and letters, ideographic space'],
  ['[THRE\u200BSHOLD OVER\u00ADRIDE] ' + WHY, 'a zero-width space and a soft hyphen inside'],
  ['[thresholdoverride] ' + WHY, 'no space']
].forEach(function (m) {
  guard(function () {
    const rt = fresh();
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-3', '12-lead acquisition', m[0]]);
    ok(r.ok && lastLog(rt).why === MARK + ' ' + WHY,
       'the bracketed marker, ' + m[1] + ': an override on an IN PROGRESS skill, stored with one canonical marker in front (' +
       (r.ok ? show(lastLog(rt).why) : r.error.message.slice(0, 60)) + ')');
  });
});
// Look-alikes that are not the bracketed marker.
['(THRESHOLD OVERRIDE) ' + WHY, '[THRESHOLD-OVERRIDE] ' + WHY, '[OVERRIDE THRESHOLD] ' + WHY, '[THRESHOLD \u041EVERRIDE] ' + WHY].forEach(function (why) {
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-3', '12-lead acquisition', why]);
    ok(!r.ok && snapshot(rt) === before, 'not the marker (' + show(why.slice(0, 22)) + '): no override, refused by the gate');
  });
});

/* ================================================================== */
section('F1b  The stored reason: only the bracketed markers come out, the person\'s text stays');
/* ================================================================== */
[
  ['Not a threshold override: all four bars met.', MARK + ' Not a threshold override: all four bars met.'],
  ['Threshold overrides are rare; observed twice.', MARK + ' Threshold overrides are rare; observed twice.'],
  ['No threshold override needed here, observed twice.', MARK + ' No threshold override needed here, observed twice.'],
  ['Bars met. [threshold override] Observed twice.', MARK + ' Bars met. Observed twice.'],
  ['Observed twice on shift [THRESHOLD OVERRIDE]', MARK + ' Observed twice on shift'],
  [MARK + ' ' + MARK + ' observed on two separate shifts', MARK + ' observed on two separate shifts'],
  ['re' + MARK + 'viewed on two separate shifts', MARK + ' reviewed on two separate shifts'],
  ['[THRESHOLD [THRESHOLD OVERRIDE]OVERRIDE] observed twice on shift', MARK + ' observed twice on shift'],
  ['Bars met.\n[threshold override]\nObserved\ton two shifts.', MARK + ' Bars met.\n\nObserved\ton two shifts.'],
  ['\u00C2ngle\u200B ob\u00ADserved it on two shifts', MARK + ' \u00C2ngle\u200B ob\u00ADserved it on two shifts']
].forEach(function (c) {
  guard(function () {
    const rt = fresh();
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-3', '12-lead acquisition', c[0], { gate: 'override' }]);
    ok(r.ok && lastLog(rt).why === c[1],
       'an override with ' + show(c[0]).slice(0, 60) + ': stored ' + show(c[1]).slice(0, 70) +
       (r.ok && lastLog(rt).why !== c[1] ? ' [got ' + show(lastLog(rt).why) + ']' : '') + (r.ok ? '' : ' [refused: ' + r.error.message.slice(0, 60) + ']'));
    const canon = run(rt, 'overrideCanonicalV1_', [c[1]]);
    ok(canon === c[1], 'the stored form is canonical: canonicalising it again changes nothing');
  });
});
guard(function () {
  const rt = fresh();
  const why = 'Threshold overrides are rare; observed twice.';
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', why, { gate: 'ready' }]);
  ok(r.ok && lastLog(rt).why === why, '"Threshold overrides are rare..." accepted on a READY skill: stored verbatim (' +
     show(lastLog(rt).why) + ')');
});

/* ================================================================== */
section('F1c  Explicit intent: expect.gate is \'ready\' or \'override\'');
/* ================================================================== */
// 'ready' on a skill the gate does not open now: the rule V refusal, even with a bracketed marker.
['Observed on two separate shifts; bars met.', 'Bars met on two shifts, no threshold override needed.',
 MARK + ' observed on two separate shifts', '\uFF3Bthreshold override\uFF3D observed on two separate shifts'].forEach(function (why) {
  guard(function () {
    const rt = fresh();
    const c = card(rt, 'Intubation');
    setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'approveSignoffV1', [c.row, why, c.requestId, expectOf(c, 'ready')]);
    ok(!r.ok && r.error.message.indexOf(CHANGED) === 0 && /does not call this READY FOR VALIDATION now: it reads "IN PROGRESS"/.test(r.error.message) && snapshot(rt) === before,
       'gate ready, the matrix now IN PROGRESS, ' + show(why).slice(0, 50) + ': "' + CHANGED + '", nothing written (' +
       (r.ok ? 'APPROVED, stored ' + show(lastLog(rt).why) : r.error.message.slice(0, 120)) + ')');
  });
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-3', '12-lead acquisition', why, { gate: 'ready' }]);
    ok(!r.ok && r.error.message.indexOf(CHANGED) === 0 && snapshot(rt) === before,
       'acceptSkillV1 gate ready on an IN PROGRESS skill, ' + show(why).slice(0, 50) + ': the changed refusal, no queue row appended');
  });
});
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  setM(rt, 'Jamie Rivers', 'SK-2', 'SIGN-OFF', 'YES');
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'approveSignoffV1', [c.row, WHY, c.requestId, expectOf(c, 'ready')]);
  ok(!r.ok && r.error.message.indexOf(CHANGED) === 0 && /SIGNED OFF/.test(r.error.message) && snapshot(rt) === before,
     'gate ready, the matrix now signed off: the changed refusal, nothing written');
});
guard(function () {
  const rt = fresh();
  const c = card(rt, 'Intubation');
  sheet(rt, '05 SKILLS PROGRESS').grid.forEach((r, i) => { if (i > 3 && r && r[0] === 'Jamie Rivers' && r[9] === 'SK-2') r[0] = 'Jamie Rivers (moved)'; });
  const r = rt.rpc(DIV, 'approveSignoffV1', [c.row, WHY, c.requestId, expectOf(c, 'ready')]);
  ok(!r.ok && r.error.message.indexOf(CHANGED) === 0, 'gate ready, the matrix row gone: the changed refusal');
});
guard(function () {
  const rt = fresh();
  const r = approve(rt, 'Intubation', WHY, 'ready');
  ok(r.ok && lastLog(rt).why === WHY, 'gate ready on a READY skill: recorded, the reason as typed');
});
guard(function () {
  // Changed by I6 (verifier v4): this used to assert the marked reason was stored as typed, which made
  // the sign-off log read like an override that never happened. A plain approval carrying the bracketed
  // marker is now refused and nothing is written.
  const rt = fresh();
  const before = snapshot(rt);
  const r = approve(rt, 'Intubation', MARK + ' ' + WHY, 'ready');
  ok(!r.ok && /is ready for validation, so this is not an override\. Remove \[THRESHOLD OVERRIDE\] from the reason/.test(r.error.message) &&
     /Nothing was written\./.test(r.error.message) && snapshot(rt) === before,
     'gate ready on a READY skill with a bracketed marker typed: refused as not an override (I6), nothing written');
});
guard(function () {
  const rt = fresh(['gate-override']);
  const r = approve(rt, '12-lead acquisition', WHY, 'override');
  ok(r.ok && lastLog(rt).why === MARK + ' ' + WHY,
     'gate override, no marker in the reason: recorded as an override, the canonical marker in front (' +
     (r.ok ? show(lastLog(rt).why) : r.error.message.slice(0, 80)) + ')');
});
[[MARK, /only the \[THRESHOLD OVERRIDE\] marker/], ['', /Type why/], ['abc defg', /At least 8 letters or digits/],
 ['\uFF3B\uFF34\uFF28\uFF32\uFF25\uFF33\uFF28\uFF2F\uFF2C\uFF24\u3000\uFF2F\uFF36\uFF25\uFF32\uFF32\uFF29\uFF24\uFF25\uFF3D', /only the \[THRESHOLD OVERRIDE\] marker/]
].forEach(function (c) {
  guard(function () {
    const rt = fresh(['gate-override']);
    const before = snapshot(rt);
    const r = approve(rt, '12-lead acquisition', c[0], 'override');
    ok(!r.ok && c[1].test(r.error.message) && snapshot(rt) === before,
       'gate override with ' + show(c[0]).slice(0, 30) + ': the override reason rules refuse it, nothing written');
  });
});
guard(function () {
  const rt = fresh();
  const r = approve(rt, 'Intubation', WHY, 'override');
  ok(r.ok && lastLog(rt).why === MARK + ' ' + WHY, 'gate override on a READY skill: recorded, stamped as the override it was sent as');
});
['yes', 'plain', 1].forEach(function (g) {
  guard(function () {
    const rt = fresh();
    const before = snapshot(rt);
    const r = approve(rt, 'Intubation', WHY, g);
    ok(!r.ok && /Reload the page and try again\. Nothing was written\./.test(r.error.message) && snapshot(rt) === before,
       'gate ' + show(g) + ' (not a kind the portal knows): refused, reload, nothing written');
  });
});

/* ================================================================== */
section('F1 page  What the page sends, answered by the server');
/* ================================================================== */
// The review's browser repro (browser_probe.js step 4): a plain approval
// prepared on the READY Intubation card, whose words mention "threshold
// override"; then the matrix stops calling it READY; then Approve.
['Bars met on two shifts, no threshold override needed.', 'Observed on two separate shifts; bars met.'].forEach(function (why) {
  guard(function () {
    const rt = fresh();
    const p = pageOn(rt);
    openCard(p, 'Intubation');
    ok(p.nodes.ap.textContent === 'Approve sign-off', 'READY card: the decision screen offers a plain Approve sign-off');
    typeWhy(p, 'why', why);
    setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
    const before = snapshot(rt), reads = p.calls.filter(c => c.fn === 'refreshV1').length;
    p.api.run('approve()');
    const call = p.last('approveSignoffV1');
    ok(call && call.args[1] === why && call.args[3].gate === 'ready',
       show(why).slice(0, 40) + ': sent as typed, with expect.gate ready (' + show(call && call.args[3].gate) + ')');
    p.flush();
    ok(snapshot(rt) === before && logRows(rt).length === 1,
       show(why).slice(0, 40) + ': nothing written (no override stamped on a skill the matrix reads IN PROGRESS)');
    ok(p.alerts.some(a => a.indexOf(CHANGED) === 0 && /does not call this READY FOR VALIDATION now/.test(a) && /reload/i.test(a)),
       show(why).slice(0, 40) + ': the page says the request changed and that the desk will reload (' + show(p.alerts.slice(-1)[0] || '').slice(0, 90) + ')');
    p.flush();
    const t = textOf(p.html());
    ok(p.calls.filter(c => c.fn === 'refreshV1').length > reads && p.api.run('S.screen') === 'main' &&
       /Not marked ready for validation/.test(t) && /Intubation/.test(t),
       show(why).slice(0, 40) + ': the desk is read again, and the card now offers approval only as an override');
  });
});
// A NOT READY card: Approve as override sends the canonical marker and gate override; the words stay.
guard(function () {
  const rt = fresh(['gate-override']);
  const p = pageOn(rt);
  openCard(p, '12-lead acquisition');
  const why = 'Not a threshold override in the usual sense: watched it myself twice.';
  typeWhy(p, 'why', why);
  ok(p.nodes.ap.textContent === 'Approve as override' && !p.nodes.ap.disabled, 'NOT READY card: Approve as override, usable');
  p.api.run('approve()');
  const call = p.last('approveSignoffV1');
  ok(call && call.args[1] === MARK + ' ' + why && call.args[3].gate === 'override',
     'sent with the canonical marker in front and expect.gate override: ' + show(call && call.args[1]).slice(0, 80));
  p.flush();
  ok(lastLog(rt).why === MARK + ' ' + why && lastLog(rt).skill === '12-lead acquisition',
     'recorded as an override; the person\'s words stored verbatim after the marker');
});
// A READY card: the bare words go as typed, gate ready, stored verbatim.
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  openCard(p, 'Intubation');
  const why = 'Threshold overrides are rare; observed twice.';
  typeWhy(p, 'why', why);
  p.api.run('approve()');
  const call = p.last('approveSignoffV1');
  ok(call && call.args[1] === why && call.args[3].gate === 'ready', 'READY card: the bare words are sent as typed, gate ready');
  p.flush();
  ok(lastLog(rt).why === why, 'and stored verbatim: ' + show(lastLog(rt).why));
});
// Return carries no gate (it is never gated).
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  openCard(p, 'Intubation');
  typeWhy(p, 'why', WHY);
  p.api.run('returnSkill()');
  const call = p.last('returnSignoffV1');
  ok(call && call.args[1] === WHY && call.args[3].gate === undefined, 'Return: sent as typed, no expect.gate');
});
// The person screen: Accept on tracker (gate ready) and Approve as override (gate override).
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  p.api.run('openAcceptSkill("Jamie Rivers","SK-2","Intubation")');
  const why = 'No threshold override needed here, observed twice.';
  typeWhy(p, 'acceptWhy', why);
  p.api.run('submitAcceptSkill()');
  const call = p.last('acceptSkillV1');
  ok(call && call.args[3] === why && call.args[4] && call.args[4].gate === 'ready', 'Accept on tracker: sent as typed, gate ready');
  p.flush();
  ok(lastLog(rt).why === why, 'Accept on tracker: stored verbatim');
});
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  p.api.run('openAcceptSkill("Jamie Rivers","SK-2","Intubation")');
  typeWhy(p, 'acceptWhy', WHY);
  setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'NEEDS REVIEW');
  const before = snapshot(rt);
  p.api.run('submitAcceptSkill()');
  p.flush();
  ok(snapshot(rt) === before && p.alerts.some(a => a.indexOf(CHANGED) === 0),
     'Accept on tracker, the matrix changed meanwhile: the changed refusal, nothing written');
  p.flush();
  ok(p.api.run('S.screen') === 'main', 'and the desk is read again');
});
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  p.api.run('openAcceptSkill("Jamie Rivers","SK-3","12-lead acquisition",true,"IN PROGRESS","","")');
  const why = 'Not a threshold override: all four bars met.';
  typeWhy(p, 'acceptWhy', why);
  p.api.run('submitAcceptSkill()');
  const call = p.last('acceptSkillV1');
  ok(call && call.args[3] === MARK + ' ' + why && call.args[4] && call.args[4].gate === 'override',
     'Approve as override (person screen): the canonical marker in front, gate override');
  p.flush();
  ok(lastLog(rt).why === MARK + ' ' + why, 'stored with the words intact: ' + show(lastLog(rt).why));
});
// The page's withOverride_ is the server's overrideCanonicalV1_.
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  const CASES = BARE.concat([MARK, '[ threshold override ]x', 'a' + MARK + 'b', '\uFF3Bthreshold override\uFF3D\n\nline two',
    '[THRESHOLD [THRESHOLD OVERRIDE]OVERRIDE] z', '\u00C2\u00AD\u200B text', 'x\u00A0[threshold\u00A0override]\u00A0y']);
  const off = CASES.filter(w => p.api.run('withOverride_(' + JSON.stringify(w) + ')') !== run(rt, 'overrideCanonicalV1_', [w]));
  ok(off.length === 0, 'withOverride_ on the page is the server\'s overrideCanonicalV1_ for ' + CASES.length + ' reasons' +
     (off.length ? ' (differ: ' + off.map(show).join(', ') + ')' : ''));
});

/* ================================================================== */
section('F2  The reason minimum: \\p{L} and \\p{Nd}, after NFC and after the bracketed markers come out');
/* ================================================================== */
const FW_MARK = '\uFF3B\uFF34\uFF28\uFF32\uFF25\uFF33\uFF28\uFF2F\uFF2C\uFF24\u3000\uFF2F\uFF36\uFF25\uFF32\uFF32\uFF29\uFF24\uFF25\uFF3D';
const REASONS = [
  ['\u2460\u2461\u2462\u2463\u2464\u2465\u2466\u2467', false, 'eight circled digits'],
  ['\u00B2'.repeat(8), false, 'eight superscript twos'],
  ['\u2160\u2161\u2162\u2163\u2164\u2165\u2166\u2167', false, 'eight Roman numerals'],
  [FW_MARK, false, 'the marker in full-width letters'],
  [FW_MARK + ' ok', false, 'the full-width marker and "ok"'],
  ['abcdefg ' + FW_MARK, false, 'seven letters and the full-width marker (the marker does not count)'],
  ['e\u0301'.repeat(8), true, 'eight decomposed e-acute'],
  ['e\u0301'.repeat(7), false, 'seven decomposed e-acute'],
  ['\u00E9'.repeat(8), true, 'eight precomposed e-acute'],
  ['a\u0301b\u0301c\u0301d\u0301e\u0301f\u0301g\u0301h\u0301', true, 'eight letters, each with a combining mark'],
  ['\u0301'.repeat(12), false, 'combining marks only'],
  ['\uFF58'.repeat(8), true, 'eight full-width x (letters)'],
  ['\uFF11\uFF12\uFF13\uFF14\uFF15\uFF16\uFF17\uFF18', true, 'eight full-width digits (decimal digits)'],
  ['\u0967\u0968\u0969\u096A\u096B\u096C\u096D\u096E', true, 'eight Devanagari digits'],
  ['threshold override', true, 'the words with no brackets (the person\'s own)'],
  ['[threshold override] abcdefg', false, 'the marker and seven letters'],
  ['[threshold override] abcdefgh', true, 'the marker and eight letters'],
  ['12345678', true, 'eight ASCII digits'],
  ['Observed', true, 'eight letters']
];
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  REASONS.forEach(function (c) {
    const server = run(rt, 'signoffReasonProblemV1_', [c[0], 'Type why.']) === '';
    const page = p.api.run('reasonOwnOk_(' + JSON.stringify(c[0]) + ')');
    ok(server === c[1] && page === server, c[2] + ': ' + (c[1] ? 'counts' : 'refused') + ' on the server, and the page agrees' +
       ' (server ' + server + ', page ' + page + ')');
  });
});
guard(function () {
  const rt = fresh();
  const before = snapshot(rt);
  const r = approve(rt, 'Intubation', '\u2460\u2461\u2462\u2463\u2464\u2465\u2466\u2467', 'ready');
  ok(!r.ok && /no words in it|At least 8/.test(r.error.message) && snapshot(rt) === before,
     'an approval whose reason is eight circled digits: refused, nothing written');
  const r2 = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-3', '12-lead acquisition', MARK + ' ' + FW_MARK]);
  ok(!r2.ok && /only the \[THRESHOLD OVERRIDE\] marker/.test(r2.error.message) && snapshot(rt) === before,
     'an override whose reason is the full-width marker: "only the marker", nothing written');
});

/* ================================================================== */
section('F3  SIGN-OFF EXPIRED (the tracker\'s revalidation state) is not signed off');
/* ================================================================== */
['EXPIRED', 'expired', '  Expired  '].forEach(function (v) {
  guard(function () {
    const rt = fresh();
    setM(rt, 'Jamie Rivers', 'SK-2', 'SIGN-OFF', v);
    const c = card(rt, 'Intubation');
    ok(c && c.gateReady === true && c.gateSigned === false,
       'READY FOR VALIDATION, SIGN-OFF ' + show(v) + ': the desk card opens with no override (gateReady ' + (c && c.gateReady) + ')');
    const p = pageOn(rt);
    const t = textOf(p.html());
    ok(/Ready for your sign-off/.test(t) && !/Already signed off/.test(t) && !/approval only as an override/.test(t),
       'SIGN-OFF ' + show(v) + ': the page shows a revalidation ready for a plain sign-off');
    openCard(p, 'Intubation');
    ok(p.nodes.ap.textContent === 'Approve sign-off', 'SIGN-OFF ' + show(v) + ': the decision screen offers Approve sign-off');
    typeWhy(p, 'why', 'Revalidated on two separate shifts.');
    p.api.run('approve()');
    p.flush();
    ok(logRows(rt).length === 2 && lastLog(rt).why === 'Revalidated on two separate shifts.',
       'SIGN-OFF ' + show(v) + ': the plain approval is recorded, no override stamp');
  });
});
guard(function () {
  const rt = fresh();
  setM(rt, 'Jamie Rivers', 'SK-2', 'SIGN-OFF', 'EXPIRED');
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', 'Revalidated on two separate shifts.', { gate: 'ready' }]);
  ok(r.ok && lastLog(rt).why === 'Revalidated on two separate shifts.', 'acceptSkillV1 on a READY + EXPIRED skill: the plain approval is recorded');
});
guard(function () {
  const rt = fresh();
  setM(rt, 'Jamie Rivers', 'SK-2', 'SIGN-OFF', 'EXPIRED');
  setM(rt, 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
  const c = card(rt, 'Intubation');
  ok(c && c.gateReady === false && c.gateSigned === false,
     'IN PROGRESS + EXPIRED: not ready (override only), and not called signed off');
});
['SIGNED OFF', 'YES', 'PENDING', 'EXPIRED 2026-01-02', 'Expired.', 'NOT EXPIRED', 'REVOKED'].forEach(function (v) {
  guard(function () {
    const rt = fresh();
    setM(rt, 'Jamie Rivers', 'SK-2', 'SIGN-OFF', v);
    const c = card(rt, 'Intubation');
    const before = snapshot(rt);
    const r = approve(rt, 'Intubation', WHY);
    ok(c && c.gateReady === false && c.gateSigned === true && !r.ok && /already shows this skill SIGNED OFF/.test(r.error.message) &&
       snapshot(rt) === before,
       'SIGN-OFF ' + show(v) + ': still signed off for the gate (fails closed); a plain approval is refused');
  });
});
guard(function () {
  const rt = fresh();
  const p = pageOn(rt);
  const VALUES = ['', ' ', '\u200B', 'EXPIRED', 'expired', ' Expired ', 'EXPIRED.', 'EXPIRED 2026', 'SIGNED OFF', 'YES', 'PENDING'];
  const off = VALUES.filter(v => p.api.run('gateSigned_({ signoff: ' + JSON.stringify(v) + ' })') !==
    run(rt, 'portalSignoffCellSignedV1_', [{ signoff: v }]));
  ok(off.length === 0, 'the page\'s gateSigned_ reads SIGN-OFF as the server does, for ' + VALUES.length + ' values' +
     (off.length ? ' (differ: ' + off.map(show).join(', ') + ')' : ''));
});

/* ================================================================== */
section('F4  LAST DATE: the latest row as the tracker picks it, dates before 1970 and times of day included');
/* ================================================================== */
{
  const H = ['TIMESTAMP', 'SHIFT DATE', 'TRAINEE', 'FTO', 'SKILL', 'SKILL ID', 'STAGE', 'OUTCOME', 'NOTE', 'SOURCE RESPONSE ID',
    'VALIDATION RESULT'];
  const ev = (shift, who, id, skill, result, stage) => H.map(h => ({ 'TIMESTAMP': new Date(T0 - 86400000), 'SHIFT DATE': shift,
    'TRAINEE': who, 'FTO': 'Dana Whitlock', 'SKILL': skill, 'SKILL ID': id, 'STAGE': stage || 'I', 'OUTCOME': 'Successful',
    'NOTE': 'Synthetic.', 'SOURCE RESPONSE ID': 'R-' + Math.random().toString(36).slice(2, 8), 'VALIDATION RESULT': result })[h]);
  const D1965 = new Date(1965, 2, 4, 12, 0), D1960 = new Date(1960, 0, 1, 12, 0), D1969 = new Date(1969, 11, 31, 12, 0);
  const TIME_ONLY = new Date(1899, 11, 30, 21, 0);   // a time of day typed into SHIFT DATE, as Sheets reads it back
  const D1950 = new Date(1950, 5, 1, 12, 0);
  const CASES = [
    { who: 'Priya Okafor', id: 'SK-5', skill: 'Bag-valve-mask', rows: [[D1960, 'ACCEPTED'], [D1965, 'ACCEPTED'], [D1960, 'ACCEPTED']],
      want: D1965, what: 'every ACCEPTED SHIFT DATE before 1970: the latest of them' },
    { who: 'Theo Marsh', id: 'SK-5', skill: 'Bag-valve-mask', rows: [[TIME_ONLY, 'ACCEPTED']],
      want: TIME_ONLY, what: 'a time of day (1899-12-30)' },
    { who: 'Sam Ledger', id: 'SK-6', skill: 'Tourniquet', rows: [[D1969, 'LEGACY IMPORT : paper skills sheet']],
      want: D1969, what: 'LEGACY IMPORT only, 1969-12-31' },
    { who: 'Jamie Rivers', id: 'SK-5', skill: 'Bag-valve-mask', rows: [[D1950, 'ACCEPTED'], ['', 'ACCEPTED']],
      want: null, what: 'a 1950 row, then a row with no SHIFT DATE (read as 0, later than 1950): the tracker takes the blank row' }
  ];
  guard(function () {
    const rt = fresh();
    const g = sheet(rt, '19 SKILL EVIDENCE LOG').grid;
    g.length = 3; g.push(H.slice());
    CASES.forEach(c => c.rows.forEach(r => g.push(ev(r[0], c.who, c.id, c.skill, r[1]))));
    CASES.forEach(function (c) {
      const got = run(rt, 'evidenceCountsForSkillV1_', [c.who, c.skill, c.id]);
      const ms = got && got.lastDate instanceof Date ? got.lastDate.getTime() : (got ? got.lastDate : 'no counts');
      ok(c.want === null ? (got && !got.lastDate) : ms === c.want.getTime(),
         c.what + ': lastDate ' + (c.want ? c.want.toISOString() : 'none') + ' (got ' + (ms instanceof Date ? ms.toISOString() : show(ms)) + ')');
    });
    // The sync writes those dates to LAST DATE (Priya Okafor / Bag-valve-mask and Theo Marsh's row on 05).
    const m = sheet(rt, '05 SKILLS PROGRESS').grid, mh = m[3].map(String);
    const base = { 'TRAINEE': '', 'SKILL': '', 'STAGE': '', 'LAST DATE': new Date(2026, 0, 2), 'LAST FTO': '', 'LEVEL': 'Paramedic',
      'READINESS': 'IN PROGRESS', 'SIGN-OFF': '', 'DOMAIN': 'Airway', 'SKILL ID': '' };
    [['Priya Okafor', 'SK-5'], ['Theo Marsh', 'SK-5']].forEach(([who, id]) => {
      if (!m.some((r, i) => i > 3 && r && r[0] === who && r[9] === id)) {
        m.push(mh.map(h => (Object.assign({}, base, { 'TRAINEE': who, 'SKILL': 'Bag-valve-mask', 'SKILL ID': id }))[h] !== undefined
          ? Object.assign({}, base, { 'TRAINEE': who, 'SKILL': 'Bag-valve-mask', 'SKILL ID': id })[h] : 0));
      }
    });
    const s = rt.editorRun(DIV, 'syncMatrixFromEvidenceV1', []);
    const last = (who, id) => { const r = m.find((x, i) => i > 3 && x && x[0] === who && x[9] === id); return r ? r[mh.indexOf('LAST DATE')] : null; };
    const pl = last('Priya Okafor', 'SK-5'), tl = last('Theo Marsh', 'SK-5');
    ok(!s.error && pl instanceof Date && pl.getTime() === D1965.getTime() && tl instanceof Date && tl.getTime() === TIME_ONLY.getTime(),
       'Sync matrix from evidence writes those LAST DATEs (' + (s.error ? String(s.error.message || s.error).slice(0, 80) :
       show(pl instanceof Date ? pl.toISOString() : pl) + ', ' + show(tl instanceof Date ? tl.toISOString() : tl)) + ')');
  });
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
