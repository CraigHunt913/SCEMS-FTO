// Field Training (portal) - sign-off writes, round 8. Synthetic people only
// (the staging sandbox: invented names, @staging.invalid).
//
//   D2  shared rule V (Interface D): approve / return carry `expect`, the desk
//       row the page showed. The live row is re-read under the lock, and
//       nothing is written unless it is still that trainee and skill (and
//       REQUEST ID where both have one). The tracker appends READY rows with
//       no REQUEST ID and re-sorts the queue, so a row number alone used to
//       write a permanent sign-off for the wrong trainee and skill.
//   D3  shared rule G (R8): the approval gate opens only on READY FOR
//       VALIDATION or a typed [THRESHOLD OVERRIDE]; evidence counts never
//       open it.
//   9   the decider on 21 SKILL SIGN-OFF LOG: DECIDED BY PERSON ID is the
//       registry PERSON ID when the signed-in address maps to exactly one
//       active 90 PERSON REGISTRY row (else the email, as the tracker writes);
//       no column is added; the identity tier (ACTIVE) is on the audit row.
//
// Runs the real portal sources in the staging emulator (staging/core), every
// call marshalled as google.script.run marshals it.
//
//   node test/portal-writes-signoff.test.js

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
const CLOCK = '2026-08-19T10:00:00-04:00';
const DIV = PR.identityByKey('division').email;
const FTO = PR.identityByKey('fto').email;

// Production header names only (21, 20 and 90 as exported 2026-12-02).
const PROD21 = ['DECISION ID', 'TIMESTAMP', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION', 'DECIDED BY',
  'DECISION DATE', 'EXPIRATION', 'Reason given', 'SOURCE QUEUE ROW', 'Standard used', 'REQUEST ID', 'SUPERSEDES',
  'DECIDED BY PERSON ID', 'WRITER VERSION'];
const PROD20 = ['Ready since', 'TRAINEE', 'SKILL ID', 'DOMAIN', 'SKILL', 'Evidence so far', 'DECISION',
  'DECIDED BY', 'DECISION DATE', 'EXPIRATION', 'Reason for the decision', 'RECORD STATUS', 'Last evidence',
  'REVIEW', 'REQUEST ID', 'RECORD'];
const REG = ['PERSON ID', 'TYPE', 'DISPLAY NAME', 'NORMALIZED NAME', 'EMPLOYEE ID', 'EMAIL', 'CERT LEVEL', 'SHIFT',
  'TRAINS EMT', 'TRAINS AEMT', 'TRAINS PARAMEDIC', 'ROLE', 'ACTIVE', 'SOURCE', 'CREATED', 'NOTES'];

function fresh() {
  const rt = PR.createRuntime({ sources: SOURCES, files: { Index: '' } });
  PR.seedStaging(rt, { clock: CLOCK });
  return rt;
}
function book(rt) { const st = rt.state(); return st.books[st.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID]; }
function sheet(rt, name) { return book(rt).sheets.find(s => s.name === name); }
function setTab(rt, name, headers, rows) {
  let sd = sheet(rt, name);
  if (!sd) {
    sd = { sheetId: 900000 + book(rt).sheets.length, name, grid: [], maxRows: 1000, maxCols: 30, frozenRows: 4,
           frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} };
    book(rt).sheets.push(sd);
  }
  sd.grid = [['SYNTHETIC ' + name], [''], [''], headers.slice()].concat(rows.map(r => r.slice()));
}
function dataRows(rt, name) {
  const sd = sheet(rt, name);
  return sd ? sd.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null)) : [];
}
function hdr(rt, name) { return (sheet(rt, name).grid[3] || []).map(String); }
function cell(rt, name, row, h) { return row[hdr(rt, name).indexOf(h)]; }
function snapshot(rt) { return JSON.stringify(book(rt).sheets.filter(s => s.name !== 'PORTAL AUDIT').map(s => [s.name, s.grid])); }
function desk(rt) { const r = rt.rpc(DIV, 'refreshV1', []); return r.value.data.queue; }
function card(rt, trainee) { return desk(rt).find(q => q.trainee === trainee); }
function expectOf(c) { return { trainee: c.trainee, skill: c.skill, requestId: c.requestId || '', requested: c.since || '' }; }
const WHY = 'Synthetic: decided on the card that was open.';

/* The tracker's matrix rebuild marks a new skill READY for Alex Bramble, its
   queue refresh appends an OPEN row with no REQUEST ID (13 columns), and the
   queue is sorted RECORD STATUS, TRAINEE, SKILL (sortQueueByTraineeV20_). */
function trackerAppendsAndSorts(rt) {
  const m = sheet(rt, '05 SKILLS PROGRESS'); const MH = m.grid[3]; const row = MH.map(() => '');
  row[0] = 'Alex Bramble'; row[MH.indexOf('SKILL')] = 'Airway adjunct'; row[MH.indexOf('SKILL ID')] = 'SK-8';
  row[MH.indexOf('READINESS')] = 'READY FOR VALIDATION'; row[MH.indexOf('LEVEL')] = 'EMT'; row[MH.indexOf('DOMAIN')] = 'Airway';
  m.grid.push(row);
  const q = sheet(rt, '20 SKILL VALIDATION QUEUE'); const QH = q.grid[3]; const add = QH.map(() => '');
  [new Date('2026-08-19T13:00:00Z'), 'Alex Bramble', 'SK-8', 'Airway', 'Airway adjunct', '1  /  1  /  1  /  1',
   '', '', '', '', '', 'OPEN', new Date('2026-08-19T13:00:00Z')].forEach((v, i) => { add[i] = v; });
  const body = q.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
  body.push(add);
  const k = r => [String(r[11] || ''), String(r[1] || ''), String(r[4] || '')];
  body.sort((a, b) => { const x = k(a), y = k(b); for (let j = 0; j < 3; j++) if (x[j] !== y[j]) return x[j] < y[j] ? -1 : 1; return 0; });
  q.grid = q.grid.slice(0, 4).concat(body);
}

/* ================================================================== */
section('D2 / rule V  A desk row that moved is refused, and the intended request is still decidable');
/* ================================================================== */
[['approveSignoffV1', 'Approve sign-off'], ['returnSignoffV1', 'Return for more evidence']].forEach(([fn, decision]) => {
  [false, true].forEach(prod21 => {
    const label = fn + (prod21 ? ' (production 21 headers)' : '');
    const rt = fresh();
    if (prod21) setTab(rt, '21 SKILL SIGN-OFF LOG', PROD21, []);
    const seen = card(rt, 'Jamie Rivers');
    ok(seen && seen.row === 5 && seen.requestId === 'STG-QR-1', label + ': the desk shows Jamie Rivers / Intubation at row 5');
    trackerAppendsAndSorts(rt);
    ok(cell(rt, '20 SKILL VALIDATION QUEUE', sheet(rt, '20 SKILL VALIDATION QUEUE').grid[4], 'TRAINEE') === 'Alex Bramble',
       label + ': after the tracker append + sort, row 5 is another trainee\'s skill with no REQUEST ID');
    const before = snapshot(rt), n21 = dataRows(rt, '21 SKILL SIGN-OFF LOG').length;
    const r = rt.rpc(DIV, fn, [seen.row, WHY, seen.requestId, expectOf(seen)]);
    ok(!r.ok && /This request has changed since you opened it\. Nothing was written\./.test(r.error.message),
       label + ': refused with the rule V words (' + (r.ok ? 'WROTE: ' + r.value : r.error.message) + ')');
    ok(snapshot(rt) === before && dataRows(rt, '21 SKILL SIGN-OFF LOG').length === n21,
       label + ': and nothing at all was written (no sign-off, queue untouched, no REQUEST ID stamped)');
    const again = card(rt, 'Jamie Rivers');
    ok(again && again.row === 7 && again.requestId === 'STG-QR-1', label + ': a reload shows the request at its new row');
    const r2 = rt.rpc(DIV, fn, [again.row, WHY, again.requestId, expectOf(again)]);
    ok(r2.ok, label + ': and it is decided there (' + (r2.ok ? r2.value : r2.error.message) + ')');
    const last = dataRows(rt, '21 SKILL SIGN-OFF LOG').pop();
    ok(cell(rt, '21 SKILL SIGN-OFF LOG', last, 'TRAINEE') === 'Jamie Rivers' &&
       cell(rt, '21 SKILL SIGN-OFF LOG', last, 'SKILL') === 'Intubation',
       label + ': the permanent row is Jamie Rivers / Intubation');
    if (prod21) {
      ok(cell(rt, '21 SKILL SIGN-OFF LOG', last, 'REQUEST ID') === 'STG-QR-1' &&
         cell(rt, '21 SKILL SIGN-OFF LOG', last, 'DECISION') === decision,
         label + ': carrying its own REQUEST ID and the decision made');
    }
    const alex = dataRows(rt, '20 SKILL VALIDATION QUEUE').find(x => x[1] === 'Alex Bramble' && x[4] === 'Airway adjunct');
    ok(alex && alex[11] === 'OPEN' && !alex[6], label + ': Alex Bramble\'s new request is still OPEN and undecided');
  });
});

/* ================================================================== */
section('rule V  A call that does not say which request it means is refused');
/* ================================================================== */
['approveSignoffV1', 'returnSignoffV1'].forEach(fn => {
  [undefined, null, {}, { trainee: '  ', skill: 'Intubation' }, 'Jamie Rivers'].forEach(e => {
    const rt = fresh(); const before = snapshot(rt);
    const args = e === undefined ? [5, WHY, 'STG-QR-1'] : [5, WHY, 'STG-QR-1', e];
    const r = rt.rpc(DIV, fn, args);
    ok(!r.ok && /Reload the page and try again\. Nothing was written\./.test(r.error.message) && snapshot(rt) === before,
       fn + ' with expect ' + JSON.stringify(e) + ': refused, nothing written');
  });
});
{
  const rt = fresh();
  const r = rt.rpc(FTO, 'approveSignoffV1', [5, WHY, 'STG-QR-1']);
  ok(!r.ok && /Only the Training Division/.test(r.error.message), 'an FTO is still refused for the role first');
  const r2 = rt.rpc(DIV, 'approveSignoffV1', [5, 'ok', 'STG-QR-1']);
  ok(!r2.ok && /Type why/.test(r2.error.message), 'a token reason is still refused for the reason first');
}

/* ================================================================== */
section('rule V  What counts as the same request');
/* ================================================================== */
function tryExpect(e, rid, mutate) {
  const rt = fresh();
  if (mutate) mutate(rt);
  const before = snapshot(rt);
  const r = rt.rpc(DIV, 'approveSignoffV1', [5, WHY, rid === undefined ? 'STG-QR-1' : rid, e]);
  return { r, wrote: snapshot(rt) !== before, rt };
}
let t = tryExpect({ trainee: 'Jamie Rivers', skill: 'Intubation', requestId: 'STG-QR-1', requested: '2 days ago' });
ok(t.r.ok && t.wrote, 'the same trainee, skill and REQUEST ID: written');
t = tryExpect({ trainee: '  jamie RIVERS​ ', skill: 'intubation  ', requestId: 'STG-QR-1' });
ok(t.r.ok, 'case, NBSP, zero-width and spacing differences are normalised away');
t = tryExpect({ trainee: 'Jamie Rivers', skill: 'Tourniquet', requestId: 'STG-QR-1' });
ok(!t.r.ok && /changed since you opened it/.test(t.r.error.message) && !t.wrote, 'another skill: refused, nothing written');
t = tryExpect({ trainee: 'Alex Bramble', skill: 'Intubation', requestId: 'STG-QR-1' });
ok(!t.r.ok && /changed since you opened it/.test(t.r.error.message) && !t.wrote, 'another trainee: refused, nothing written');
t = tryExpect({ trainee: 'Jamie Rivers', skill: 'Intubation', requestId: 'STG-QR-9' }, 'STG-QR-9');
ok(!t.r.ok && /changed since you opened it/.test(t.r.error.message) && !t.wrote,
   'a different REQUEST ID on both sides: refused with the rule V words, nothing written');
t = tryExpect({ trainee: 'Jamie Rivers', skill: 'Intubation', requestId: 'STG-QR-1' }, 'STG-QR-1', rt => {
  sheet(rt, '20 SKILL VALIDATION QUEUE').grid[4][13] = '';
});
ok(!t.r.ok && /changed since you opened it/.test(t.r.error.message) && !t.wrote,
   'the page showed a REQUEST ID the live row does not carry: refused, and that id is stamped nowhere');
t = tryExpect({ trainee: 'Jamie Rivers', skill: 'Intubation', requestId: '' }, '');
ok(t.r.ok, 'the page showed no REQUEST ID and the row has one: the same request, written');
ok(cell(t.rt, '21 SKILL SIGN-OFF LOG', dataRows(t.rt, '21 SKILL SIGN-OFF LOG').pop(), 'SKILL') === 'Intubation',
   'and the permanent row is the verified row\'s');

section('rule V  Accept (by trainee and skill) still records, through the same check');
{
  const rt = fresh();
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-2', 'Intubation', WHY]);
  ok(r.ok && /Accepted on the tracker/.test(r.value), 'acceptSkillV1 on a READY skill with an OPEN row: recorded');
  const last = dataRows(rt, '21 SKILL SIGN-OFF LOG').pop();
  ok(last[1] === 'Jamie Rivers' && last[2] === 'Intubation', 'for that trainee and skill');
}

/* ================================================================== */
section('D3 / rule G  Counts never open the approval gate; READY FOR VALIDATION or the override does');
/* ================================================================== */
function gateWorld(readiness, counts) {
  const rt = fresh();
  const m = sheet(rt, '05 SKILLS PROGRESS');
  const row = m.grid.find(r => r && r[0] === 'Jamie Rivers' && r[9] === 'SK-4');   // Needle decompression
  row[6] = readiness;
  if (counts) { row[10] = counts[0]; row[11] = counts[1]; row[12] = counts[2]; row[13] = counts[3]; }
  const cat = sheet(rt, '15 SKILL CATALOG');
  if (cat) cat.grid.forEach((r, i) => { if (i >= 4 && r && r[0]) { r[8] = 1; r[9] = 1; r[10] = 1; r[11] = 1; } });
  const q = sheet(rt, '20 SKILL VALIDATION QUEUE');
  q.grid.push([new Date(), 'Jamie Rivers', 'SK-4', 'Trauma', 'Needle decompression', '3 successful', '', '', '', '', '',
    'OPEN', '', 'QR-SYN-1']);
  return { rt, qRow: q.grid.length, e: { trainee: 'Jamie Rivers', skill: 'Needle decompression', requestId: 'QR-SYN-1' } };
}
['NOT STARTED', 'IN PROGRESS', '', 'SIGNED OFF', 'signed  off'].forEach(state => {
  const g = gateWorld(state, [3, 3, 3, 1]);
  const n0 = dataRows(g.rt, '21 SKILL SIGN-OFF LOG').length;
  const verdict = g.rt.editorRun(DIV, 'portalEvidenceGateV1_', ['Approve sign-off', 'Jamie Rivers', 'Needle decompression', 'SK-4', WHY]).result;
  ok(!!verdict && /READY FOR VALIDATION/.test(verdict) && /\[THRESHOLD OVERRIDE\]/.test(verdict),
     (state || 'blank') + ' with stale counts 3/3/3/1 over 1/1/1/1 minimums and no evidence: the gate is shut');
  const r = g.rt.rpc(DIV, 'approveSignoffV1', [g.qRow, WHY, 'QR-SYN-1', g.e]);
  ok(!r.ok && dataRows(g.rt, '21 SKILL SIGN-OFF LOG').length === n0,
     (state || 'blank') + ': approve without the marker is refused, nothing written (' + (r.ok ? r.value : r.error.message.slice(0, 70)) + ')');
  const r2 = g.rt.rpc(DIV, 'approveSignoffV1', [g.qRow, WHY + ' [THRESHOLD OVERRIDE]', 'QR-SYN-1', g.e]);
  const last = dataRows(g.rt, '21 SKILL SIGN-OFF LOG').pop();
  ok(r2.ok && /THRESHOLD OVERRIDE/.test(String(last[5])), (state || 'blank') + ': with the marker typed it is recorded, marker on the permanent row');
});
['READY FOR VALIDATION', ' ready for  validation​'].forEach(state => {
  const g = gateWorld(state, [0, 0, 0, 0]);
  const r = g.rt.rpc(DIV, 'approveSignoffV1', [g.qRow, WHY, 'QR-SYN-1', g.e]);
  ok(r.ok, JSON.stringify(state) + ': READY FOR VALIDATION (normalised) opens the gate without the marker');
});
{
  const g = gateWorld('NEEDS REVIEW', [3, 3, 3, 1]);
  const r = g.rt.rpc(DIV, 'approveSignoffV1', [g.qRow, WHY, 'QR-SYN-1', g.e]);
  ok(!r.ok && /NEEDS REVIEW/.test(r.error.message) && /tracker state/.test(r.error.message), 'a tracker hold keeps its own refusal');
}
{
  // No matrix row at all, evidence on the log that meets the catalog minimums: still no.
  const rt = fresh();
  const r = rt.rpc(DIV, 'acceptSkillV1', ['Jamie Rivers', 'SK-9', 'Skill Nine', WHY]);
  ok(!r.ok && /no row for this skill/.test(r.error.message) && /THRESHOLD OVERRIDE/.test(r.error.message),
     'a skill with no matrix row is refused without the marker, whatever the log says');
}

/* ================================================================== */
section('Check 9  Who decided: registry PERSON ID, verified email, no new columns, tier on the audit row');
/* ================================================================== */
function decide(mutate) {
  const rt = fresh();
  setTab(rt, '21 SKILL SIGN-OFF LOG', PROD21, []);
  if (mutate) mutate(rt);
  const h20 = hdr(rt, '20 SKILL VALIDATION QUEUE').join('|');
  const c = card(rt, 'Jamie Rivers');
  const r = rt.rpc(DIV, 'approveSignoffV1', [c.row, WHY, c.requestId, expectOf(c)]);
  const last = dataRows(rt, '21 SKILL SIGN-OFF LOG').pop() || [];
  return { rt, r, last, pid: last[PROD21.indexOf('DECIDED BY PERSON ID')], by: last[PROD21.indexOf('DECIDED BY')],
           h20same: hdr(rt, '20 SKILL VALIDATION QUEUE').join('|') === h20 };
}
let d = decide(rt => setTab(rt, '90 PERSON REGISTRY', REG, [
  ['P-SYN-0001', 'LEADER', 'Staging Division Chief', 'staging division chief', '', DIV.toUpperCase(), '', '', '', '', '',
   'Division Chief of Training', 'Y', 'synthetic', '', ''],
  ['P-SYN-0002', 'FTO', 'Dana Whitlock', 'dana whitlock', '', FTO, '', 'A', 'Y', 'Y', 'Y', '', 'Y', 'synthetic', '', '']]));
ok(d.r.ok && d.pid === 'P-SYN-0001', 'the signed-in address on one active registry row: DECIDED BY PERSON ID is its PERSON ID (' + d.pid + ')');
ok(d.by === DIV, 'DECIDED BY is the verified signed-in address with no tier suffix (the tracker stamps only attested tiers)');
ok(hdr(d.rt, '21 SKILL SIGN-OFF LOG').join('|') === PROD21.join('|') && d.last.length <= PROD21.length && d.h20same,
   'no column is added to 21 or 20');
const audit = dataRows(d.rt, 'PORTAL AUDIT').filter(a => a[1] === 'SIGN-OFF RECORDED').pop();
ok(audit && audit[2] === DIV && /identity ACTIVE/.test(audit[3]), 'the audit row names the account and its identity tier, ACTIVE');
// The tab is removed here, whatever the staging seed holds (a seed may add a
// 90 PERSON REGISTRY with this account on it).
d = decide(rt => { book(rt).sheets = book(rt).sheets.filter(s => s.name !== '90 PERSON REGISTRY'); });
ok(!sheet(d.rt, '90 PERSON REGISTRY') && d.r.ok && d.pid === DIV, 'no 90 PERSON REGISTRY: the verified email, as the tracker writes');
d = decide(rt => setTab(rt, '90 PERSON REGISTRY', REG, [
  ['P-SYN-0001', 'LEADER', 'Staging Division Chief', '', '', DIV, '', '', '', '', '', 'Division Chief of Training', 'Y', '', '', ''],
  ['P-SYN-0003', 'FTO', 'Staging Division Chief', '', '', DIV, '', 'A', '', '', '', '', 'Y', '', '', '']]));
ok(d.r.ok && d.pid === DIV, 'the address on two active registry rows: no guess, the verified email');
d = decide(rt => setTab(rt, '90 PERSON REGISTRY', REG, [
  ['P-SYN-0001', 'LEADER', 'Staging Division Chief', '', '', DIV, '', '', '', '', '', 'Division Chief of Training', 'N', '', '', ''],
  ['P-SYN-0003', 'FTO', 'Staging Division Chief', '', '', DIV, '', 'A', '', '', '', '', 'Y', '', '', '']]));
ok(d.r.ok && d.pid === 'P-SYN-0003', 'an inactive row does not count: the one active row\'s PERSON ID');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
