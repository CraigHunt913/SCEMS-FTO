// Field Training (portal) - append-only writes are written once, round 8.
// Synthetic people only (the staging sandbox: invented names, @staging.invalid).
//
//   D8  shared rule W (Interface E). submitReflectionV1, createCoachingV1 and
//       acknowledgeFindingV1 append a row with no REQUEST ID, so the same
//       call again (a retry, a second tab, a second device) wrote a second
//       row. Each now takes a trailing writeId. Under the portal lock the
//       answer is { ok: true, duplicate: true } and nothing is written when
//       (a) the script cache already holds that writeId (6 h), or (b) the same
//       signed-in account wrote the same trainee + the same normalised words
//       (for an acknowledgement, the same finding) in the last 15 minutes.
//       No column is added to any tab.
//
// Runs the real portal sources in the staging emulator (staging/core); its
// CacheService keeps entries for the time asked, against the harness clock.
//
//   node test/portal-writes-idempotency.test.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PR = require(path.join(ROOT, 'staging/core/portal-runtime.js'));
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }

const ORDER = ['00_Config', '01_Start', '10_Identity', '20_Data', '30_WebApp', '40_Forms', '50_Production',
  '60_History', '70_Backfill', '80_Import', '85_Merge', '87_Settle', '88_Report', '90_Staging', '91_Record',
  '92_Lifecycle', '93_Acknowledge', '94_Assign', '95_Unprocessed', '96_Roster', '97_Rename', '98_Retire',
  '99_AddFto', '99_AddTrainee'];
const SOURCES = ORDER.map(n => ({ name: n, code: fs.readFileSync(path.join(ROOT, 'portal', n + '.gs'), 'utf8') }));
const T0 = Date.parse('2026-08-19T10:00:00-04:00');
const at = min => new Date(T0 + min * 60000).toISOString();
const TRAINEE = PR.identityByKey('trainee').email;      // Jamie Rivers
const FTO = PR.identityByKey('fto').email;              // Dana Whitlock, assigned to Jamie Rivers
const DIV = PR.identityByKey('division').email;

function fresh() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: at(0) });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function rows(rt, name) {
  const sd = book(rt).sheets.find(s => s.name === name);
  return sd ? sd.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null)).length : 0;
}
function headersOf(rt) {
  const o = {}; book(rt).sheets.forEach(s => { o[s.name] = JSON.stringify(s.grid[3] || []); }); return o;
}
function sameHeaders(before, after) {
  return Object.keys(before).every(n => before[n] === after[n]) &&
    Object.keys(after).every(n => before[n] !== undefined ||
      (n === 'PORTAL ACKNOWLEDGEMENTS' && after[n] === JSON.stringify(['WHEN', 'TRAINEE', 'FINDING', 'WHO', 'NOTE', 'HOLDS UNTIL'])));
}
function state(rt) { return JSON.stringify(book(rt).sheets.map(s => [s.name, s.grid])); }
function emptyCache(rt) { const c = rt.state().cache; Object.keys(c.script).forEach(k => delete c.script[k]); }

const KINDS = [
  { fn: 'submitReflectionV1', tab: '03 SELF-REFLECTION RAW', who: TRAINEE,
    args: (wid, words) => [{ wentWell: words || 'Synthetic: the handover went cleanly.', wasHard: 'Radio timing.', workOn: 'Pace.' }, wid],
    other: wid => [{ wentWell: 'Synthetic: a different reflection.', wasHard: 'Radio timing.', workOn: 'Pace.' }, wid],
    spaced: wid => [{ wentWell: '  Synthetic: the handover  went cleanly.​', wasHard: 'Radio timing. ', workOn: 'Pace.' }, wid] },
  { fn: 'createCoachingV1', tab: 'PORTAL COACHING', who: FTO,
    args: wid => ['Jamie Rivers', 'Synthetic coaching: slow the primary survey down.', wid],
    other: wid => ['Jamie Rivers', 'Synthetic coaching: a different note entirely.', wid],
    spaced: wid => ['jamie rivers', ' Synthetic coaching:  slow the primary survey down. ', wid] },
  { fn: 'acknowledgeFindingV1', tab: 'PORTAL ACKNOWLEDGEMENTS', who: DIV,
    args: wid => ['Jamie Rivers', 'no evaluation in 9 days', 'Synthetic: evaluation booked for Friday.', 7, wid],
    other: wid => ['Jamie Rivers', 'open urgent concern', 'Synthetic: evaluation booked for Friday.', 7, wid],
    spaced: wid => ['Jamie Rivers', ' no evaluation in 9  days ', 'Synthetic: a second, different note.', 14, wid] }
];

KINDS.forEach(k => {
  section('rule W  ' + k.fn);
  // (a) the same writeId again: nothing written.
  let rt = fresh();
  const h0 = headersOf(rt);
  let r1 = rt.rpc(k.who, k.fn, k.args('w-synthetic-1'));
  const n1 = rows(rt, k.tab), a1 = rows(rt, 'PORTAL AUDIT');
  ok(r1.ok && !(r1.value && r1.value.duplicate), k.fn + ': the first call writes (' + (r1.ok ? 'ok' : r1.error.message) + ')');
  let s1 = state(rt);
  let r2 = rt.rpc(k.who, k.fn, k.args('w-synthetic-1'));
  ok(r2.ok && r2.value && r2.value.ok === true && r2.value.duplicate === true && /Already saved/.test(r2.value.message),
     k.fn + ': the same writeId again answers { ok: true, duplicate: true } and says Already saved');
  ok(state(rt) === s1 && rows(rt, k.tab) === n1 && rows(rt, 'PORTAL AUDIT') === a1,
     k.fn + ': and writes nothing at all (no row, no audit row)');

  // (a) alone: an hour later the 15-minute check is over, but the cache still knows the id.
  rt.setClock(at(60));
  r2 = rt.rpc(k.who, k.fn, k.args('w-synthetic-1'));
  ok(r2.ok && r2.value.duplicate === true && rows(rt, k.tab) === n1, k.fn + ': an hour later the same writeId is still refused by the cache');

  // (b) no writeId, the same words within 15 minutes: nothing written.
  rt = fresh();
  rt.rpc(k.who, k.fn, k.args(''));
  const nb = rows(rt, k.tab);
  rt.setClock(at(10));
  s1 = state(rt);
  r2 = rt.rpc(k.who, k.fn, k.args(''));
  ok(r2.ok && r2.value.duplicate === true && state(rt) === s1, k.fn + ': no writeId, the same words 10 minutes later: duplicate, nothing written');
  r2 = rt.rpc(k.who, k.fn, k.spaced('w-new-id'));
  ok(r2.ok && r2.value.duplicate === true && rows(rt, k.tab) === nb,
     k.fn + ': a new writeId, the same words but for case/space/NBSP/zero-width' +
     (k.fn === 'acknowledgeFindingV1' ? ' in the finding (note and days differ)' : '') + ': duplicate');

  // (b) with the cache emptied (evicted, another instance): still a duplicate.
  rt = fresh();
  rt.rpc(k.who, k.fn, k.args('w-synthetic-2'));
  emptyCache(rt);
  rt.setClock(at(5));
  s1 = state(rt);
  r2 = rt.rpc(k.who, k.fn, k.args('w-synthetic-2'));
  ok(r2.ok && r2.value.duplicate === true && state(rt) === s1, k.fn + ': the cache emptied, the same submission 5 minutes later: duplicate');

  // Not a duplicate: after 15 minutes with a new id; different words; another account.
  rt.setClock(at(16));
  r2 = rt.rpc(k.who, k.fn, k.args('w-synthetic-3'));
  ok(r2.ok && !r2.value.duplicate && rows(rt, k.tab) === nb + 1, k.fn + ': the same words 16 minutes later with a new writeId: written');
  r2 = rt.rpc(k.who, k.fn, k.other('w-synthetic-4'));
  ok(r2.ok && !r2.value.duplicate && rows(rt, k.tab) === nb + 2, k.fn + ': different words (another finding): written');
  ok(sameHeaders(h0, headersOf(rt)), k.fn + ': no column added or changed on any tab');
});

section('rule W  the same words from another account are not a duplicate');
{
  const rt = fresh();
  rt.rpc(FTO, 'createCoachingV1', ['Jamie Rivers', 'Synthetic coaching: the same words from two people.', 'w-a']);
  const n = rows(rt, 'PORTAL COACHING');
  const r = rt.rpc(DIV, 'createCoachingV1', ['Jamie Rivers', 'Synthetic coaching: the same words from two people.', 'w-b']);
  ok(r.ok && !r.value.duplicate && rows(rt, 'PORTAL COACHING') === n + 1, 'the Division filing the FTO\'s words: written');
  const ra = rt.rpc(DIV, 'acknowledgeFindingV1', ['Jamie Rivers', 'no evaluation in 9 days', 'Synthetic: seen.', 7, 'w-c']);
  const rb = rt.rpc(DIV, 'acknowledgeFindingV1', ['Alex Bramble', 'no evaluation in 9 days', 'Synthetic: seen.', 7, 'w-d']);
  ok(ra.ok && rb.ok && !rb.value.duplicate, 'the same finding for another trainee: written');
}

section('rule W  refusals are unchanged');
{
  const rt = fresh();
  let r = rt.rpc(FTO, 'submitReflectionV1', [{ wentWell: 'x' }, 'w-1']);
  ok(!r.ok && /Only a trainee/.test(r.error.message), 'an FTO still cannot file a reflection');
  r = rt.rpc(PR.identityByKey('fto2').email, 'createCoachingV1', ['Jamie Rivers', 'Synthetic: not my trainee at all.', 'w-2']);
  ok(!r.ok && /not on your line/.test(r.error.message), 'an FTO still cannot coach another FTO\'s trainee');
  r = rt.rpc(DIV, 'acknowledgeFindingV1', ['Jamie Rivers', 'no evaluation in 9 days', 'short', 7, 'w-3']);
  ok(!r.ok && /Say what you are doing/.test(r.error.message), 'an acknowledgement with no real note is still refused');
  r = rt.rpc(TRAINEE, 'submitReflectionV1', [{ wentWell: ' ', wasHard: '', workOn: '' }, 'w-4']);
  ok(!r.ok && /Write something/.test(r.error.message), 'an empty reflection is still refused');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
