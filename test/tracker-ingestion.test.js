// SCEMS v20.8 — no hub-form submission is lost without a trace (B-04),
// and a delivered handover card is not offered for re-sending (B-16).
// Production-shaped headers; synthetic people; mail captured, never sent.
//   node test/tracker-ingestion.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab, daysAgo } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };
const intended = m => (String(m.to) + ' ' + (String(m.body).match(/^Would have gone to: (.*)$/m) || ['', ''])[1]).toLowerCase();

const FR28_H = ['Timestamp', 'Have you called or texted the Division Chief of Training?', 'Your name', 'Your role', 'Trainee involved',
  'Date', 'Shift', 'Category', 'What happened', 'Immediate action taken'];
function urgentWorld() {
  F.reset();
  prodTab(TAB.LEDGER, []);
  prodTab(TAB.URGENT, []);
  const resp = tab('Form Responses 28', FR28_H, [], 1);
  return resp;
}
function submitUrgent(resp, when) {
  const ts = when || new Date();
  const vals = [ts, 'Yes', 'Synthetic Reporter', 'FTO', 'Syn Trainee', ts, 'A', 'Conduct', 'synthetic', 'synthetic'];
  resp.g.push(vals.slice());
  const row = resp.g.length;
  return { range: resp.getRange(row, 1, 1, vals.length), values: resp.getRange(row, 1, 1, vals.length).getDisplayValues()[0] };
}
const ledgerRows = () => S.SHEETS[TAB.LEDGER].g.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
const ledgerCol = h => F.PROD_HEADERS[TAB.LEDGER].indexOf(h);

// ---------------------------------------------------------------- //
section('B-04  an Urgent Concern that cannot get the script lock');
// ---------------------------------------------------------------- //
let resp = urgentWorld();
S.LOCK_FREE = false;
const ev = submitUrgent(resp, daysAgo(0));
let threw = '';
try { onHubFormSubmit(ev); } catch (e) { threw = e.message; }
ok(/Could not obtain the script lock/.test(threw), 'the handler still reports the failure (the execution is marked failed)');
let lr = ledgerRows();
ok(lr.length === 1 && lr[0][ledgerCol('STATE')] === 'FAILED', 'a FAILED ledger row records the submission');
ok(lr.length === 1 && /LOCK BUSY/.test(lr[0][ledgerCol('DETAIL')]) && /"Form Responses 28" row 2/.test(lr[0][ledgerCol('DETAIL')]),
   'naming the response tab and row, and how to reprocess it');
ok(lr.length === 1 && lr[0][ledgerCol('KIND')] === 'urgent', 'with its kind');
ok(S.SYSLOG.some(l => l.lvl === 'ERROR' && /LOCK BUSY/.test(l.kind)), '18 SYSTEM LOG gets an ERROR');
ok(S.SENT.some(m => /^\[TEST MODE\] URGENT : Field Training Concern/.test(m.subject) || /^URGENT : Field Training Concern/.test(m.subject)),
   'the urgent-concern alert itself still goes out');
ok(S.SENT.some(m => /Form Submission Not Processed/.test(m.subject) && intended(m).indexOf(String(CONFIG.TCO_EMAIL).toLowerCase()) >= 0
   && /backfillHubTabV20_1\("Form Responses 28"\)/.test(m.body)),
   'and the Division Chief of Training is told exactly how to reprocess it');
ok(S.SHEETS[TAB.URGENT].getLastRow() <= 4, 'nothing was half-written to 04 URGENT CONCERNS RAW');

S.LOCK_FREE = true;
let rec = reconcileIngestionV20_1();
ok(!/No missing downstream responses detected/.test(rec), 'reconcileIngestionV20_1 now reports the lost hub response');
ok(/ledger row 5 : urgent FAILED/.test(rec), 'from the FAILED ledger row');
ok(/Form Responses 28 \(urgent\) : 1 response\(s\) NOT ON 04 URGENT CONCERNS RAW/.test(rec), 'and from the response tab itself');
ok(/^1 response\(s\) need replay\./m.test(rec), 'but it is ONE lost response, counted once (the FAILED ledger row and the tab row are the same response)');
ok(S.SENT.some(m => /Form Submission Not Processed/.test(m.subject) && /again/i.test(m.body) && /backfillHubTabV20_1/.test(m.body)),
   'the TCO notice says a later backfill will send the urgent alert again');
const outB = backfillHubTabV20_1('Form Responses 28');
rec = reconcileIngestionV20_1();
ok(/Processed : 1/.test(outB) && /No missing downstream responses detected/.test(rec),
   'once the response is backfilled the tab scan (the race-free record) clears it, although the ledger row still says FAILED');
// A ledger row left FAILED although its response did reach the RAW tab (for
// example the lock holder's append overwrote it, or a hand copy): the tab
// scan says the response is there, so it is not counted as lost.
S.SHEETS[TAB.LEDGER].g[4][ledgerCol('STATE')] = 'FAILED';
rec = reconcileIngestionV20_1();
ok(/No missing downstream responses detected/.test(rec) && /ledger row 5 : urgent FAILED/.test(rec) && /RECONCILED/.test(rec),
   'a FAILED ledger row whose response IS on the RAW tab is shown (mark it RECONCILED) but not counted as lost');

// C4 (review B-04): a RECEIVED ledger row whose response IS on the RAW tab is
// an execution that died between mirror_() and the VALIDATED mark, so the
// routing step (urgentAlerts_, the queue item, decisionAlerts_) never ran. It
// is not "not lost": it stays counted and the operator is told to check the
// routing before marking it RECONCILED.
resp = urgentWorld();
const evR = submitUrgent(resp, daysAgo(0));
onHubFormSubmit(evR);
ok(ledgerRows().length === 1 && ledgerRows()[0][ledgerCol('STATE')] === 'PROCESSED' && S.SHEETS[TAB.URGENT].getLastRow() === 5,
   'a normal urgent submission is mirrored and PROCESSED');
S.SHEETS[TAB.LEDGER].g[4][ledgerCol('STATE')] = 'RECEIVED';          // as if the run died right after mirror_()
S.SHEETS[TAB.LEDGER].g[4][ledgerCol('DETAIL')] = '';
rec = reconcileIngestionV20_1();
ok(/ledger row 5 : urgent RECEIVED/.test(rec) &&
   /mirrored but routing not confirmed: check the alert \/ 12 DECISION QUEUE item before marking RECONCILED/.test(rec),
   'a RECEIVED ledger row whose response IS on the RAW tab says it is mirrored but its routing is not confirmed');
ok(!/not lost/.test(rec) && /^1 response\(s\) need replay\./m.test(rec) && /do NOT replay/.test(rec),
   'it is not called "not lost", it stays counted, and the operator is told not to replay it blind');

// a loss from BEFORE this fix (no ledger row at all) is still found
resp = urgentWorld();
submitUrgent(resp, daysAgo(3));
rec = reconcileIngestionV20_1();
ok(/Form Responses 28 \(urgent\) : 1 response\(s\) NOT ON 04 URGENT CONCERNS RAW/.test(rec),
   'a hub response that left no ledger row (pre-fix loss) is listed from the response tab');

// replaying it the documented way processes it once, and reconcile is then clean
const out = backfillHubTabV20_1('Form Responses 28');
ok(/Processed : 1/.test(out) && S.SHEETS[TAB.URGENT].getLastRow() === 5, 'backfillHubTabV20_1 reprocesses exactly that row');
rec = reconcileIngestionV20_1();
ok(/No missing downstream responses detected/.test(rec), 'after which reconcile is clean');

// ---------------------------------------------------------------- //
section('B-04  normal processing is unchanged; a repeat delivery is not an alarm');
// ---------------------------------------------------------------- //
resp = urgentWorld();
tab('HOME', null, [], 1);
const ev2 = submitUrgent(resp, daysAgo(0));
onHubFormSubmit(ev2);
ok(/^DELIVERY : TEST MODE .*LAST FORM RECEIVED : /.test(String(S.SHEETS.HOME.g[2][7])),
   'the HOME status line a form submission writes keeps the delivery mode in front (A-R10)');
lr = ledgerRows();
ok(lr.length === 1 && lr[0][ledgerCol('STATE')] === 'PROCESSED' && S.SHEETS[TAB.URGENT].getLastRow() === 5,
   'with the lock free: mirrored once, ledger PROCESSED');
S.SENT = []; S.LOCK_FREE = false;
try { onHubFormSubmit(ev2); } catch (e) {}
ok(ledgerRows().length === 1 && !S.SENT.some(m => /Not Processed/.test(m.subject)),
   'a repeat delivery of an already-processed response under a busy lock adds no row and raises no alarm');
S.LOCK_FREE = true;
ok(/No missing downstream responses detected/.test(reconcileIngestionV20_1()), 'and reconcile stays clean');

F.done();
