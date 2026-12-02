// SCEMS v20.8 — rule B' and owner decision D-2 ("Just paramedics").
//
// test/fixtures/release-key-vectors.json is the normative statement of the
// two-key release rule that the tracker and the portal share. This test builds
// fake 01 TRAINEE MASTER / 12 DECISION QUEUE / 16 DECISIONS RAW tabs from every
// vector and holds releaseKeysV20_8_ to the vector's `expect`. It then runs the
// real form path (decisionAlerts_) for V01, V02, V03 and V10 so the release
// behaviour itself - queue closure, mail subject and recipients in TEST mode -
// is proven, not only the helper. All people are synthetic.
//   node test/tracker-release-keys.test.js
process.env.TZ = 'America/New_York';          // the vectors' timestamps are local to the programme
const fs = require('fs');
const path = require('path');
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

const VEC = JSON.parse(fs.readFileSync(path.join(F.ROOT, 'test', 'fixtures', 'release-key-vectors.json'), 'utf8'));
const MASTER = TAB.MASTER, QUEUE = TAB.QUEUE, DEC = TAB.DECISIONS;

/** 'YYYY-MM-DDTHH:MM:SS' (no offset) is local time; a date-only cell is local midnight, as Sheets holds it. */
const at = s => new Date(s);
const day = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return new Date(+m[1], +m[2] - 1, +m[3]); };

function build(v, filings) {
  F.reset();
  prodTab(MASTER, [{ 'Trainee': v.trainee, 'Level': v.level, 'Training officer': 'Syn Fto', 'Current Phase': v.phase,
    'Program status': 'Active', 'Phase started': v.phaseStart ? day(v.phaseStart) : '' }]);
  // 12 DECISION QUEUE is read by position (A raised .. F decision .. I status), whatever its labels say.
  tab(QUEUE, F.PROD_HEADERS[QUEUE], (v.queue || []).map((q, i) => [at(q.raised), q.trainee, q.item, 'Division Chief of Training',
    '=IF(A' + (5 + i) + '="","",A' + (5 + i) + '+3)', q.decision, q.decision ? 'Division Chief of Training' : '',
    q.decision ? at(q.raised) : '', q.status])).maxRows = 300;
  prodTab(DEC, (filings || v.filings).map(f => ({ 'TIMESTAMP': at(f.ts), 'FILED BY': f.filedBy, 'ROLE': f.role, 'TRAINEE': f.trainee,
    'ITEM TYPE': f.itemType, 'DECISION': f.decision, 'RATIONALE': 'synthetic rationale', 'EFFECTIVE DATE': at(f.ts),
    'PHASE AT DECISION': f.phaseAtDecision })));
}

// ---------------------------------------------------------------- //
section('D-2  the two-key release applies to Paramedic only');
// ---------------------------------------------------------------- //
ok(JSON.stringify(DUAL_SIGNOFF_LEVELS_V19) === JSON.stringify(['Paramedic']),
   'DUAL_SIGNOFF_LEVELS_V19 is exactly [\'Paramedic\'] (Advanced EMT is released on the Training Division key alone)');
ok(VEC.roles.division === DUAL_ROLE_TRAINING_V19 && VEC.roles.medical === DUAL_ROLE_MEDICAL_V19,
   'the vectors\' role names are the tracker\'s two release roles');

// ---------------------------------------------------------------- //
section('Rule B\'  every shared vector (test/fixtures/release-key-vectors.json)');
// ---------------------------------------------------------------- //
ok(Array.isArray(VEC.vectors) && VEC.vectors.length >= 20, 'the vectors file loads (' + VEC.vectors.length + ' vectors)');
VEC.vectors.forEach(v => {
  build(v);
  const r = releaseKeysV20_8_(v.trainee);
  const e = v.expect;
  const good = r.required === e.required && r.complete === e.complete &&
    (e.division === null || r.division === e.division) && (e.medical === null || r.medical === e.medical);
  ok(good, v.id + '  ' + v.title + (good ? '' : '   got ' + JSON.stringify({ required: r.required, division: r.division,
    medical: r.medical, complete: r.complete, why: r.why })));
  if (r.required && !r.complete) {
    ok(String(r.why || '').trim().length > 0, v.id + '  says why the release is not complete');
  }
  ok(needsDualSignoffV19_(v.trainee, 'Advancement review') === e.required,
     v.id + '  needsDualSignoffV19_ agrees with the rule (R1)');
});

// ---------------------------------------------------------------- //
section('Rule B\'  the reasons name the missing key');
// ---------------------------------------------------------------- //
const byId = id => VEC.vectors.filter(v => v.id === id)[0];
build(byId('V02'));
let r = releaseKeysV20_8_('Syn Medic');
ok(/Medical Director/.test(r.why) && /Reviewed : No Action/.test(r.why) && /not a release key/i.test(r.why),
   'V02: the Medical Director key is named as missing, with the decision that did not count');
build(byId('V06'));
r = releaseKeysV20_8_('Syn Medic');
ok(/Division Chief of Training/.test(r.why) && /Phase 3/.test(r.why), 'V06: the Phase 3 stamp is given as the reason');
build(byId('V05'));
r = releaseKeysV20_8_('Syn Medic');
ok(/same person/i.test(r.why), 'V05: one person supplying both keys is given as the reason');
build(byId('V15'));
r = releaseKeysV20_8_('Syn Medic');
ok(/PHASE START DATE/.test(r.why) && /12 DECISION QUEUE/.test(r.why), 'V15: no open review row and no PHASE START DATE is given as the reason');
build(byId('V01'));
r = releaseKeysV20_8_('Someone Not On The Master');
ok(r.required === true && r.complete === false && /01 TRAINEE MASTER/.test(r.why),
   'a trainee the tracker cannot resolve stays two-key and never completes (fail closed)');
build(byId('V01'));
S.SHEETS[MASTER].g[4][9] = new Date(2026, 9, 1, 15, 30);     // phase start entered with a time of day
S.SHEETS[DEC].g[4][0] = new Date(2026, 9, 1, 9, 0);          // division key filed that morning
ok(releaseKeysV20_8_('Syn Medic').complete === true, 'the window opens at local midnight of PHASE START DATE, not at its time of day');
build(byId('V01'), byId('V01').filings.map((f, i) => Object.assign({}, f, i === 0 ? { filedBy: '' } : {})));
r = releaseKeysV20_8_('Syn Medic');
ok(r.complete === false && /FILED BY/.test(r.why),
   'a key with a blank FILED BY cannot be shown to come from a second person, so the release does not complete');

// ---------------------------------------------------------------- //
section('Rule B\'  the release itself, through decisionAlerts_ (TEST mode)');
// ---------------------------------------------------------------- //
// The filings arrive one at a time through the real form path: mirror_ appends
// the row with PHASE AT DECISION blank and decisionAlerts_ stamps it from the
// master, then decides. An open Advancement review item, raised before the
// first filing, is the item the release closes (it leaves each vector's
// expected keys unchanged).
const TCO = String(CONFIG.TCO_EMAIL).toLowerCase(), MD = String(CONFIG.MD_EMAIL).toLowerCase();
const SUP = String(CONFIG.SUPERVISOR_EMAILS).toLowerCase().split(',')[0];
const intended = m => (String(m.body).match(/^Would have gone to: (.*)$/m) || ['', ''])[1].toLowerCase().split(',');
const qrow = () => S.SHEETS[QUEUE].g[4];
function replay(v, filings) {
  build(Object.assign({}, v, { queue: [{ raised: '2026-11-11T09:00:00', trainee: v.trainee, item: 'Advancement review', decision: '', status: '' }] }), []);
  (filings || v.filings).forEach(f => {
    const row = [at(f.ts), f.filedBy, f.role, f.trainee, f.itemType, f.decision, 'synthetic rationale', at(f.ts)];
    S.SHEETS[DEC].g.push(row.concat(['']));
    decisionAlerts_(row.slice());
  });
}
const allTest = () => S.SENT.length > 0 && S.SENT.every(m => m.to === CONFIG.TEST_INBOX && /^\[TEST MODE\] /.test(m.subject));
const noAemtText = () => !S.SENT.some(m => /AEMT|Advanced EMT/.test(m.subject + m.body)) &&
  !S.SYSLOG.some(l => /AEMT|Advanced EMT/.test(l.kind + l.detail));

replay(byId('V01'));
ok(qrow()[5] === 'Released' && qrow()[6] === 'Training + Medical Director' && qrow()[7] instanceof Date,
   'V01: both keys close the Advancement review item (DECISION Released, DECIDED BY Training + Medical Director)');
let rel = S.SENT.filter(m => /Paramedic Release Authorised : Syn Medic$/.test(m.subject));
ok(rel.length === 1 && [TCO, MD, SUP].every(a => intended(rel[0]).indexOf(a) >= 0),
   'V01: one "Paramedic Release Authorised" mail, intended for the Division Chief of Training, the Medical Director and the programme copy');
ok(S.SENT.filter(m => /ACTION REQUIRED : Paramedic Release Needs Your Authorisation : Syn Medic$/.test(m.subject)).length === 1 &&
   intended(S.SENT[0]).indexOf(MD) >= 0,
   'V01: the first key asked the Medical Director for the second');
ok(S.SYSLOG.some(l => l.kind === 'PARAMEDIC RELEASE : DUAL SIGN-OFF COMPLETE'), 'V01: the completed release is logged');
ok(allTest() && noAemtText(), 'V01: every mail went to the TEST inbox, and no text names Advanced EMT');

replay(byId('V02'));
ok(!qrow()[5] && qrow()[6] === 'AWAITING MEDICAL DIRECTOR', 'V02: "Reviewed : No Action" from the Medical Director leaves the item open, AWAITING MEDICAL DIRECTOR');
ok(!S.SENT.some(m => /Release Authorised/.test(m.subject)), 'V02: no release-authorised mail');
let last = S.SENT[S.SENT.length - 1];
ok(/Paramedic Release Needs Your Authorisation/.test(last.subject) && intended(last).indexOf(MD) >= 0 && intended(last).indexOf(TCO) >= 0 &&
   /Still needed: Medical Director/.test(last.body) && /Reviewed : No Action/.test(last.body) && /not a release key/i.test(last.body),
   'V02: the mail to the Medical Director and the Division Chief names the missing Medical Director key and why');
ok(S.SYSLOG.some(l => /NOT A RELEASE KEY/.test(l.kind) && /Reviewed : No Action/.test(l.detail)), 'V02: the non-qualifying filing is logged');
ok(allTest() && noAemtText(), 'V02: every mail went to the TEST inbox, and no text names Advanced EMT');

replay(byId('V03'));
ok(!qrow()[5] && qrow()[6] === 'AWAITING DIVISION CHIEF OF TRAINING',
   'V03: the Division Chief\'s later "Reviewed : No Action" withdraws the earlier Released; the Medical Director key alone does not close the item');
ok(!S.SENT.some(m => /Release Authorised/.test(m.subject)), 'V03: no release-authorised mail');
last = S.SENT[S.SENT.length - 1];
ok(/Paramedic Release Needs Your Authorisation/.test(last.subject) && intended(last).indexOf(TCO) >= 0 &&
   /Still needed: Division Chief of Training/.test(last.body) && /Reviewed : No Action/.test(last.body),
   'V03: the mail names the missing Division Chief of Training key and why (its newest filing is "Reviewed : No Action")');
ok(allTest() && noAemtText(), 'V03: every mail went to the TEST inbox, and no text names Advanced EMT');

const v10 = byId('V10');
replay(v10, [{ ts: '2026-11-12T10:00:00', filedBy: 'Staging Division Chief', role: 'Division Chief of Training', trainee: v10.trainee,
  itemType: 'Advancement review', decision: 'Approved', phaseAtDecision: 'Phase 4' }]);
ok(qrow()[5] === 'Approved' && qrow()[6] === 'Division Chief of Training',
   'V10: an Advanced EMT Phase-4 release closes on the Training Division key alone (D-2)');
ok(S.SENT.length === 1 && /Decision Recorded : Syn Aemt : Advancement review : Approved$/.test(S.SENT[0].subject) &&
   intended(S.SENT[0]).indexOf(TCO) >= 0 && intended(S.SENT[0]).indexOf(MD) < 0,
   'V10: one "Decision Recorded" mail to the Division Chief and the programme copy; the Medical Director is not asked');
ok(!S.SENT.some(m => /Paramedic/.test(m.subject)) && !S.SYSLOG.some(l => /PARAMEDIC RELEASE/.test(l.kind)),
   'V10: nothing calls it a Paramedic release');
ok(allTest(), 'V10: the mail went to the TEST inbox');

F.done();
