// SCEMS v20.8 — rule B' and owner decision D-2 ("Just paramedics").
//
// test/fixtures/release-key-vectors.json is the normative statement of the
// two-key release rule that the tracker and the portal share. This test builds
// fake 01 TRAINEE MASTER / 12 DECISION QUEUE / 16 DECISIONS RAW tabs from every
// vector and holds releaseKeysV20_8_ to the vector's `expect`. It then runs the
// real form path (decisionAlerts_) for V01, V02, V03 and V10 so the release
// behaviour itself - queue closure, mail subject and recipients in TEST mode -
// is proven, not only the helper; V27 (a blank FILED BY), V29 and V39 (an open
// row with no readable Raised time) and V36 (CURRENT PHASE '4', stamps '4')
// also run end to end. All people are synthetic.
//   node test/tracker-release-keys.test.js
process.env.TZ = 'America/New_York';          // the vectors' timestamps are local to the programme
const fs = require('fs');
const path = require('path');
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };

/** JSON text with every character outside printable ASCII escaped, for test labels. */
const show = x => JSON.stringify(x).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const VEC = JSON.parse(fs.readFileSync(path.join(F.ROOT, 'test', 'fixtures', 'release-key-vectors.json'), 'utf8'));
const MASTER = TAB.MASTER, QUEUE = TAB.QUEUE, DEC = TAB.DECISIONS;

/** 'YYYY-MM-DDTHH:MM:SS' (no offset) is local time; a date-only cell is local midnight, as Sheets holds it. */
const at = s => new Date(s);
const day = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return new Date(+m[1], +m[2] - 1, +m[3]); };
/** The vectors' fixture notes: PHASE START DATE is the plain text given when
 *  phaseStartAsText is set; otherwise a Date for local midnight of that day,
 *  or for the given local date-time. A queue row with raised '' has an empty
 *  Raised cell; with raisedAsText its Raised cell is the plain text given, and
 *  with raisedAsNumber the plain number given; otherwise a Date for the given
 *  local date-time. */
const phaseStartCell = v => !v.phaseStart ? '' : v.phaseStartAsText ? v.phaseStart
  : (/T/.test(v.phaseStart) ? at(v.phaseStart) : day(v.phaseStart));
const raisedCell = q => q.raised === '' || q.raised == null ? '' : q.raisedAsText ? String(q.raised)
  : q.raisedAsNumber ? Number(q.raised) : at(q.raised);

/** v5 fixture notes: the vector's "masterRows" in order (PROGRAM STATUS as given), else one row for the
 *  trainee with PROGRAM STATUS 'Active'. */
const masterRowsOf = v => v.masterRows
  ? v.masterRows.map(m => ({ name: m.name, level: m.level, phase: m.phase, phaseStart: m.phaseStart,
      phaseStartAsText: m.phaseStartAsText, status: m.status == null ? '' : m.status }))
  : [{ name: v.trainee, level: v.level, phase: v.phase, phaseStart: v.phaseStart, phaseStartAsText: v.phaseStartAsText,
      status: 'Active' }];
/** v5 fixture notes: 90 PERSON REGISTRY from the top-level "registry" (or the vector's own; none with noRegistryTab).
 *  Round 8b: a vector's own "registryHeaders" are the header texts written (same columns, same order). */
function registryTab(v) {
  if (v.noRegistryTab) return;
  tab(TAB.REGISTRY, v.registryHeaders || VEC.registryHeaders, (v.registry || VEC.registry).map((p, i) => {
    const o = { 'PERSON ID': 'SYN-R' + (i + 1), 'TYPE': 'LEADER', 'DISPLAY NAME': p.name,
      'NORMALIZED NAME': p.normalizedName == null ? '' : p.normalizedName, 'EMAIL': p.email == null ? '' : p.email,
      'ROLE': p.role == null ? '' : p.role, 'ACTIVE': p.active == null ? '' : p.active };
    return VEC.registryHeaders.map(h => (o[h] === undefined ? '' : o[h]));
  }));
}

function build(v, filings) {
  F.reset();
  prodTab(MASTER, masterRowsOf(v).map(m => ({ 'Trainee': m.name, 'Level': m.level, 'Training officer': 'Syn Fto',
    'Current Phase': m.phase, 'Program status': m.status, 'Phase started': phaseStartCell(m) })));
  registryTab(v);
  // 12 DECISION QUEUE is read by position (A raised .. F decision .. I status), whatever its labels say.
  tab(QUEUE, F.PROD_HEADERS[QUEUE], (v.queue || []).map((q, i) => [raisedCell(q), q.trainee, q.item, 'Division Chief of Training',
    '=IF(A' + (5 + i) + '="","",A' + (5 + i) + '+3)', q.decision, q.decision ? 'Division Chief of Training' : '',
    q.decision ? raisedCell(q) : '', q.status])).maxRows = 300;
  // v5: "decisionsEmailHeader" adds that column after PHASE AT DECISION, holding each filing's "email";
  // round 8b: "decisionsHeaders" are the header texts written in place of the nine production ones
  const eh = v.decisionsEmailHeader;
  tab(DEC, (v.decisionsHeaders || F.PROD_HEADERS[DEC]).concat(eh ? [eh] : []), (filings || v.filings).map(f => F.prodRow(DEC, { 'TIMESTAMP': at(f.ts),
    'FILED BY': f.filedBy, 'ROLE': f.role, 'TRAINEE': f.trainee, 'ITEM TYPE': f.itemType, 'DECISION': f.decision,
    'RATIONALE': 'synthetic rationale', 'EFFECTIVE DATE': at(f.ts), 'PHASE AT DECISION': f.phaseAtDecision })
    .concat(eh ? [f.email == null ? '' : f.email] : [])));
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
ok(Array.isArray(VEC.vectors) && VEC.vectors.length >= 32, 'the vectors file loads (' + VEC.vectors.length + ' vectors)');
VEC.vectors.forEach(v => {
  build(v);
  (v.queue || []).forEach((q, i) => {
    const cell = S.SHEETS[QUEUE].g[4 + i][0];
    if (q.raisedAsText) ok(typeof cell === 'string', v.id + '  fixture: queue row ' + (5 + i) + ' holds Raised as text, as the vector says');
    if (q.raisedAsNumber) ok(typeof cell === 'number', v.id + '  fixture: queue row ' + (5 + i) + ' holds Raised as a plain number, as the vector says');
  });
  if (v.phaseStartAsText) ok(typeof S.SHEETS[MASTER].g[4][9] === 'string', v.id + '  fixture: PHASE START DATE is held as text, as the vector says');
  const r = releaseKeysV20_8_(v.trainee);
  const e = v.expect;
  const good = r.required === e.required && r.complete === e.complete &&
    (e.division === null || r.division === e.division) && (e.medical === null || r.medical === e.medical);
  ok(good, v.id + '  ' + v.title + (good ? '' : '   got ' + JSON.stringify({ required: r.required, division: r.division,
    medical: r.medical, complete: r.complete, why: r.why })));
  if (r.required && !r.complete) {
    ok(String(r.why || '').trim().length > 0, v.id + '  says why the release is not complete');
  }
  // v5 (R8, R9): the reason carries the rule's words
  (v.whyIncludes || []).forEach(p => ok(String(r.why || '').indexOf(p) >= 0,
    v.id + '  the reason says "' + p + '"' + (String(r.why || '').indexOf(p) >= 0 ? '' : '   got ' + JSON.stringify(r.why))));
  ok(needsDualSignoffV19_(v.trainee, 'Advancement review') === e.required,
     v.id + '  needsDualSignoffV19_ agrees with the rule (R1)');
});
ok(VEC.version === 5 && VEC.vectors.length === 91 && Array.isArray(VEC.registry) && VEC.registry.length >= 1,
   'the vectors file is v5 (round 8b): 91 vectors and the 90 PERSON REGISTRY fixture stated once at the top');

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
// review4:TRACKER finding 3: a phase-stamp mismatch says exactly what to correct.
ok(/is stamped PHASE AT DECISION "Phase 3" \(16 DECISIONS RAW row 5\), which does not read as Phase 4/.test(r.why) &&
   /To correct it: make sure CURRENT PHASE for Syn Medic on 01 TRAINEE MASTER reads Phase 4 \(for example "Phase 4"\), then the Division Chief of Training must file the Advancement review again/.test(r.why) &&
   /stays on 16 DECISIONS RAW as the record/.test(r.why),
   'V06: the reason names the row and the stamp, and says what to correct: CURRENT PHASE on the master, then a new Division filing');
build(byId('V07'));
r = releaseKeysV20_8_('Syn Medic');
ok(/has a blank PHASE AT DECISION \(16 DECISIONS RAW row 5\)/.test(r.why) && /DECISION PHASE NOT STAMPED/.test(r.why) &&
   /To correct it: make sure the TRAINEE name on the filing matches 01 TRAINEE MASTER and CURRENT PHASE there reads Phase 4, then the Division Chief of Training must file the Advancement review again/.test(r.why),
   'V07: a blank stamp says why it can be blank and what to correct before the Division Chief files again');
// review5:TRACKER finding 3: a trainee on the master with a blank CURRENT PHASE is
// stamped '' with no log row, so the reason must list that cause as well.
ok(/matched no row on 01 TRAINEE MASTER, or CURRENT PHASE was blank on 01 TRAINEE MASTER when the filing arrived, or the stamp failed: see DECISION PHASE NOT STAMPED/.test(r.why),
   'V07: the blank-stamp reason also lists a blank CURRENT PHASE on the master when the filing arrived (that cause writes no log row)');
// review6:TRACKER finding 2: a filing can also be mirrored and never stamped when the
// routing step did not run for it (decisionAlerts_ threw, or the run died after the
// mirror). No DECISION PHASE NOT STAMPED row exists then, so the reason says the
// listed causes are the common ones and names where that case shows instead.
ok(/the common causes of a blank stamp are: the trainee name on the filing matched no row on 01 TRAINEE MASTER/.test(r.why) &&
   /or the routing step did not run for that filing \(FORM ROUTING FAILED AFTER MIRROR on 18 SYSTEM LOG, or its 91 INGESTION LEDGER row\)/.test(r.why),
   'V07: the blank-stamp reason says its causes are the common ones and adds a routing step that did not run (FORM ROUTING FAILED AFTER MIRROR / 91 INGESTION LEDGER)');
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
build(byId('V27'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.division === true && r.medical === false && /no Medical Director key/.test(r.why) && /blank FILED BY/.test(r.why) &&
   !/Division Chief of Training key/.test(r.why),
   'V27: a blank FILED BY on the Medical Director\'s newest filing names the Medical Director key as missing, and why');
build(byId('V28'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.division === false && r.medical === true && /no Division Chief of Training key/.test(r.why) && /blank FILED BY/.test(r.why) &&
   !/Medical Director key/.test(r.why),
   'V28: a blank FILED BY on the Division\'s newest filing names the Division key as missing, not the Medical Director\'s');
build(byId('V29'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.windowStart === null && /12 DECISION QUEUE row 5/.test(r.why) && /Raised/.test(r.why) && !/PHASE START DATE on/.test(r.why),
   'V29: an open review row with no readable Raised time opens no window - the PHASE START DATE does not stand in');
build(Object.assign({}, byId('V29'), { queue: [{ raised: 'pending', raisedAsText: true, trainee: 'Syn Medic', item: 'Advancement review', decision: '', status: '' }] }));
ok(S.SHEETS[QUEUE].g[4][0] === 'pending' && releaseKeysV20_8_('Syn Medic').complete === false,
   'V29: a Raised cell holding text that is not a date fails closed the same way');
build(byId('V24'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.filings[DUAL_ROLE_TRAINING_V19].row === 6 && /Reviewed : No Action/.test(r.why),
   'V24: on equal TIMESTAMPs the lower row is the newer, and its "Reviewed : No Action" is named');
build(byId('V25'));
ok(releaseKeysV20_8_('Syn Medic').windowStart.getTime() === at('2026-11-10T09:00:00').getTime(),
   'V25: the window starts exactly at the Raised time, and a filing at that instant counts');
build(byId('V30'));
ok(typeof S.SHEETS[MASTER].g[4][9] === 'string' && releaseKeysV20_8_('Syn Medic').windowStart.getTime() === day('2026-10-01').getTime(),
   'V30: a PHASE START DATE held as the text "2026-10-01" opens the window at local midnight of that day');
build(byId('V21'));
ok(dualSignoffPhaseV20_8_('4') && dualSignoffPhaseV20_8_(' phase4 ') && dualSignoffPhaseV20_8_('Phase  4 (extended)') &&
   dualSignoffPhaseV20_8_('P4') && dualSignoffPhaseV20_8_('p 4') && dualSignoffPhaseV20_8_('Phase 04') && dualSignoffPhaseV20_8_(4) &&
   dualSignoffPhaseV20_8_('\u200bPhase\u00a04') && dualSignoffPhaseV20_8_('Phase \u00c24') &&
   !dualSignoffPhaseV20_8_('Phase 14') && !dualSignoffPhaseV20_8_('Phase 3') && !dualSignoffPhaseV20_8_('') &&
   !dualSignoffPhaseV20_8_('Phase 40') && !dualSignoffPhaseV20_8_('4th') && !dualSignoffPhaseV20_8_('Ph4') &&
   !dualSignoffPhaseV20_8_('Phase-4'),
   'R1: the phase reads as Phase 4 by /^(p|phase)?\\s*0*4\\b/ on the normalised text (P4, Phase 04, 4 do; Phase 14, Phase 40, 4th do not)');
ok(dualSignoffRequiredV20_8_('Paramedic', 'Phase 4') && dualSignoffRequiredV20_8_('', 'Phase 4') &&
   dualSignoffRequiredV20_8_('EMT-P', 'Phase 4') && dualSignoffRequiredV20_8_('Advanced  EMT x', 'Phase 4') &&
   !dualSignoffRequiredV20_8_('EMT', 'Phase 4') && !dualSignoffRequiredV20_8_(' emt ', 'P4') &&
   !dualSignoffRequiredV20_8_('Advanced EMT', '4') && !dualSignoffRequiredV20_8_('AEMT', 'Phase 4') &&
   !dualSignoffRequiredV20_8_('aemt', 'Phase 4') && !dualSignoffRequiredV20_8_('Paramedic', 'Phase 3'),
   'R1: only EMT, Advanced EMT and AEMT are one-key levels; Paramedic, blank and unrecognised levels need two keys');

// ---------------------------------------------------------------- //
section('Rule B\'  R6 readable dates and the Normalise rule');
// ---------------------------------------------------------------- //
const ms = d => (d instanceof Date ? d.getTime() : d);
ok(ms(readableDateV20_8_('2026-10-01')) === day('2026-10-01').getTime() &&
   ms(readableDateV20_8_('2026-10-01T15:00')) === new Date(2026, 9, 1, 15, 0).getTime() &&
   ms(readableDateV20_8_('2026-10-01T15:00:30')) === new Date(2026, 9, 1, 15, 0, 30).getTime() &&
   ms(readableDateV20_8_(new Date(2026, 9, 1, 8))) === new Date(2026, 9, 1, 8).getTime(),
   'R6: a Date value and ISO text (yyyy-mm-dd, yyyy-mm-ddThh:mm, yyyy-mm-ddThh:mm:ss) read as local time');
ok(['2026-13-01', '2026-10-00', '2026-02-30', '2026-10-32', '2026-10-01T24:00', '2026-10-01T12:60', '2026-10-01T12:00:60',
    '11/10', '10/01/2026', '2026-10-01 15:00', '2026-1-01', ' 2026-10-01', 'pending', '', 46000, 0, true, null, undefined,
    new Date(NaN)].every(x => readableDateV20_8_(x) === null),
   'R6: impossible dates (no roll-over), other text, plain numbers, blanks and an invalid Date are unreadable');
build(byId('V01'));
S.SHEETS[DEC].g[4][0] = '2026-11-12T10:00:00';
ok(releaseKeysV20_8_('Syn Medic').complete === true, 'R6: a 16 TIMESTAMP held as ISO text is read and the filing counts');
[ '11/12/2026 10:00', 46338, new Date(NaN), '' ].forEach(x => {
  build(byId('V01'));
  S.SHEETS[DEC].g[4][0] = x;
  const k = releaseKeysV20_8_('Syn Medic');
  ok(k.division === false && k.medical === true && k.filings[DUAL_ROLE_TRAINING_V19] === null,
     'R6: a filing whose 16 TIMESTAMP is unreadable (' + (x instanceof Date ? 'an invalid Date' : JSON.stringify(x)) + ') is ignored');
});
ok(parseDateSafeV20_1_('10/01/2026') instanceof Date,
   'R6 is the release rule\'s own reader: parseDateSafeV20_1_ (forms, logs, reminders) still reads other date text as before');
ok(normalizeNameV20_1_('\u200bSyn\u00a0 \u00c2Medic\ufeff ') === 'syn medic' && normalizeNameV20_1_('Syn\u200cMedic') === 'synmedic' &&
   normalizeNameV20_1_('Syn\ufeffMedic') === 'synmedic' && normalizeNameV20_1_('Syn\u200d Medic') === 'syn medic' &&
   normalizeNameV20_1_(null) === '' && normalizeNameV20_1_(4) === '4',
   'Normalise: U+00C2 and the zero-width characters are removed (not read as spaces), U+00A0 is a space, then collapse, trim, lower-case');
ok(releaseKeyDecisionV20_8_('Advancement\u00a0review', '\u200bApproved') && releaseKeyDecisionV20_8_('ADVANCEMENT  REVIEW', ' released\ufeff') &&
   !releaseKeyDecisionV20_8_('Advancement review', 'Reviewed : No Action'),
   'Normalise: ITEM TYPE and DECISION are normalised by the same rule before R3 reads them');
// review5:TRACKER finding 1: about 25 callers clean a name first (cleanNameV20_1_)
// and then normalise it; the rest normalise the raw cell. Both must build the
// same key, or a name with U+FEFF between two letters joins on one side only.
{
  const ALPHA = ['a', 'B', '-', ' ', '\t', '\n', '\u00a0', '\u00c2', '\u200b', '\u200c', '\u200d', '\ufeff', '\u2003', '\u3000'];
  const gen = [null, undefined, '', 4, 0];
  ALPHA.forEach(a => ALPHA.forEach(b => ALPHA.forEach(c => gen.push(a + b + c))));   // every string of length 3
  let seed = 20261202;
  const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 16) % n; };   // 32-bit LCG
  for (let i = 0; i < 4000; i++) {                                                     // longer strings, seeded
    let s = ''; const len = 4 + rnd(14);
    for (let j = 0; j < len; j++) s += ALPHA[rnd(ALPHA.length)];
    gen.push(s);
  }
  const bad = gen.filter(x => normalizeNameV20_1_(cleanNameV20_1_(x)) !== normalizeNameV20_1_(x));
  ok(bad.length === 0, 'Normalise: normalizeNameV20_1_(cleanNameV20_1_(x)) === normalizeNameV20_1_(x) for all ' + gen.length +
     ' generated values (letters, spaces, tab, newline, U+00A0, U+00C2, U+200B-D, U+FEFF, U+2003, U+3000)' +
     (bad.length ? '   ' + bad.length + ' differ, e.g. ' + JSON.stringify(bad[0]) : ''));
  ok(cleanNameV20_1_('Syn\ufeffMedic') === 'SynMedic' && cleanNameV20_1_('\u200bSyn \u200c\u200d Medic\ufeff') === 'Syn Medic',
     'cleanNameV20_1_ removes U+200B, U+200C, U+200D and U+FEFF (they are invisible) before it collapses whitespace');
  const feff = 'Syn\ufeffMedic';
  build(Object.assign({}, byId('V01'), { trainee: feff }), byId('V01').filings.map(f => Object.assign({}, f, { trainee: feff })));
  const res = resolveTraineeV20_1_(feff);
  ok(res.ok === true && res.record && res.record.row === 5,
     'resolveTraineeV20_1_ finds a master trainee whose name has U+FEFF between two letters' +
     (res.ok ? '' : '   got ' + JSON.stringify(res.reason)));
  const k = releaseKeysV20_8_(feff);
  ok(k.found === true && k.complete === true,
     'and the release reads that trainee\'s filings (master, filings and the call all hold the same U+FEFF name)');
}

// ---------------------------------------------------------------- //
section('Rule B\'  PHASE AT DECISION is read and stamped in the same column');
// ---------------------------------------------------------------- //
// A 16 DECISIONS RAW holding both a PHASE and a PHASE AT DECISION column: the
// stamp and the reader must agree, and R3 names PHASE AT DECISION first.
F.reset();
prodTab(MASTER, [{ 'Trainee': 'Syn Medic', 'Level': 'Paramedic', 'Training officer': 'Syn Fto', 'Current Phase': 'Phase 4',
  'Program status': 'Active', 'Phase started': day('2026-10-01') }]);
registryTab(byId('V01'));                    // v5 (rule K2): the Medical Director on record
tab(QUEUE, F.PROD_HEADERS[QUEUE], []).maxRows = 300;
const BOTH = F.PROD_HEADERS[DEC].concat(['PHASE']);
tab(DEC, BOTH, byId('V01').filings.map(f => [at(f.ts), f.filedBy, f.role, f.trainee, f.itemType, f.decision, 'synthetic rationale',
  at(f.ts), f.phaseAtDecision, '']));
r = releaseKeysV20_8_('Syn Medic');
ok(r.complete === true, 'with both headers, the keys are read from PHASE AT DECISION (the stamp there counts; PHASE is blank)');
S.SHEETS[DEC].g.forEach((row, i) => { if (i >= 4) { row[8] = ''; row[9] = 'Phase 4'; } });
ok(releaseKeysV20_8_('Syn Medic').complete === false, 'and a stamp only in PHASE does not count when PHASE AT DECISION is there');
S.SHEETS[DEC].g.push([at('2026-11-14T10:00:00'), 'Staging Division Chief', 'Division Chief of Training', 'Syn Medic',
  'Advancement review', 'Approved', 'synthetic rationale', at('2026-11-14T10:00:00'), '', '']);
ok(stampDecisionPhaseV20_6_('Syn Medic', 'Phase 4') === 'stamped' &&
   S.SHEETS[DEC].g[6][8] === 'Phase 4' && S.SHEETS[DEC].g[6][9] === '',
   'stampDecisionPhaseV20_6_ writes PHASE AT DECISION, the column the reader reads, and leaves PHASE alone');
tab(DEC, ['TIMESTAMP', 'FILED BY', 'ROLE', 'TRAINEE', 'ITEM TYPE', 'DECISION', 'RATIONALE', 'EFFECTIVE DATE', 'PHASE'],
  byId('V01').filings.map(f => [at(f.ts), f.filedBy, f.role, f.trainee, f.itemType, f.decision, 'r', at(f.ts), f.phaseAtDecision]));
ok(releaseKeysV20_8_('Syn Medic').complete === true, 'a sheet with only a PHASE column is still read (the fallback)');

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
  // a vector's own queue rows are kept (V29); otherwise one open item raised before the first filing
  build(Object.assign({}, v, (v.queue && v.queue.length) ? {} :
    { queue: [{ raised: '2026-11-11T09:00:00', trainee: v.trainee, item: 'Advancement review', decision: '', status: '' }] }), []);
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

const v27 = byId('V27');
replay(v27);
ok(!qrow()[5] && qrow()[6] === 'AWAITING MEDICAL DIRECTOR' && !S.SENT.some(m => /Release Authorised/.test(m.subject)),
   'V27: a Medical Director "Released" with a blank FILED BY leaves the item open, AWAITING MEDICAL DIRECTOR, with no release mail');
last = S.SENT[S.SENT.length - 1];
ok(/Paramedic Release Needs Your Authorisation/.test(last.subject) && intended(last).indexOf(MD) >= 0 &&
   /Still needed: Medical Director\.\n/.test(last.body) && /NOT A RELEASE KEY: its FILED BY is blank/.test(last.body) &&
   /Why: no Medical Director key/.test(last.body),
   'V27: the mail goes to the Medical Director, names the Medical Director key as the one still needed, and says FILED BY is blank');
ok(S.SYSLOG.some(l => /NOT A RELEASE KEY/.test(l.kind) && /FILED BY is blank/.test(l.detail)), 'V27: the blank FILED BY is logged');
ok(allTest() && noAemtText(), 'V27: every mail went to the TEST inbox, and no text names Advanced EMT');
{
  const named = { ts: '2026-11-14T10:00:00', filedBy: 'Staging Medical Director', role: 'Medical Director', trainee: 'Syn Medic',
    itemType: 'Advancement review', decision: 'Released', phaseAtDecision: 'Phase 4' };
  const row = [at(named.ts), named.filedBy, named.role, named.trainee, named.itemType, named.decision, 'synthetic rationale', at(named.ts)];
  S.SHEETS[DEC].g.push(row.concat(['']));
  decisionAlerts_(row.slice());
  ok(qrow()[5] === 'Released' && qrow()[6] === 'Training + Medical Director' &&
     S.SENT.filter(m => /Paramedic Release Authorised : Syn Medic$/.test(m.subject)).length === 1,
     'V27: when the Medical Director files again with a name, that newest filing is the key and the release completes');
}

replay(byId('V28'));
last = S.SENT[S.SENT.length - 1];
ok(!qrow()[5] && qrow()[6] === 'AWAITING DIVISION CHIEF OF TRAINING' && !S.SENT.some(m => /Release Authorised/.test(m.subject)) &&
   intended(last).indexOf(TCO) >= 0 && intended(last).indexOf(MD) < 0 &&
   /Still needed: Division Chief of Training\.\n/.test(last.body) && /Why: no Division Chief of Training key/.test(last.body) &&
   /blank FILED BY/.test(last.body),
   'V28: a Division filing with a blank FILED BY asks the Division Chief (not the Medical Director) to file again with a name');

const v29 = byId('V29');
replay(v29);
ok(!qrow()[5] && /^AWAITING /.test(qrow()[6]) && !S.SENT.some(m => /Release Authorised/.test(m.subject)) &&
   !S.SYSLOG.some(l => /DUAL SIGN-OFF COMPLETE/.test(l.kind)),
   'V29: with the open row\'s Raised time unreadable, both affirmative keys leave the item open and nothing is released');
last = S.SENT[S.SENT.length - 1];
ok(/Paramedic Release Needs Your Authorisation/.test(last.subject) && intended(last).indexOf(TCO) >= 0 &&
   /Still needed: Division Chief of Training and Medical Director\./.test(last.body) &&
   /Why: No filing can count: the open Advancement review for Syn Medic on 12 DECISION QUEUE row 5 has no Raised time/.test(last.body),
   'V29: the mail names both keys as still needed and says why: the open row on 12 DECISION QUEUE has no readable Raised time');
ok(allTest() && noAemtText(), 'V29: every mail went to the TEST inbox, and no text names Advanced EMT');
// review4:TRACKER finding 2: the real blocker is column A, not a missing key.
const raisedBlocker = (id, last) => {
  ok(qrow()[6] === 'AWAITING RAISED DATE (column A)',
     id + ': the queue status names the real blocker, AWAITING RAISED DATE (column A), not a missing key: ' + qrow()[6]);
  ok(intended(last).indexOf(TCO) >= 0 && intended(last).indexOf(MD) < 0,
     id + ': the mail goes to the Division Chief of Training, not the Medical Director');
  ok(/BLOCKER: the open Advancement review on 12 DECISION QUEUE row 5 has no Raised date the tracker can read \(column A\)/.test(last.body) &&
     /enter the date the review was raised in column A of 12 DECISION QUEUE row 5/.test(last.body),
     id + ': the mail names the blocker and the cell to correct');
  ok(/after column A is corrected, either role \(the Division Chief of Training or the Medical Director\) must file the Advancement review again/.test(last.body) &&
     /never closed without that new filing/.test(last.body),
     id + ': the mail says that after column A is corrected either role must file again, and nothing closes without it');
  ok(S.SYSLOG.some(l => l.kind === 'PARAMEDIC RELEASE : AWAITING RAISED DATE' && /column A/.test(l.detail)),
     id + ': the blocker is logged as AWAITING RAISED DATE');
};
raisedBlocker('V29', last);
{
  // column A corrected by hand, no new filing: nothing re-runs, and nothing closes on its own
  S.SHEETS[QUEUE].g[4][0] = at('2026-11-11T09:00:00');
  const sent = S.SENT.length;
  ok(!qrow()[5] && qrow()[6] === 'AWAITING RAISED DATE (column A)' && S.SENT.length === sent && releaseKeysV20_8_('Syn Medic').complete === true,
     'V29: correcting column A alone does not close the item (no auto-close), although the keys now read complete');
  const again = { ts: '2026-11-14T10:00:00', filedBy: 'Staging Medical Director', role: 'Medical Director', trainee: 'Syn Medic',
    itemType: 'Advancement review', decision: 'Released', phaseAtDecision: 'Phase 4' };
  const row = [at(again.ts), again.filedBy, again.role, again.trainee, again.itemType, again.decision, 'synthetic rationale', at(again.ts)];
  S.SHEETS[DEC].g.push(row.concat(['']));
  decisionAlerts_(row.slice());
  ok(qrow()[5] === 'Released' && qrow()[6] === 'Training + Medical Director' &&
     S.SENT.filter(m => /Paramedic Release Authorised : Syn Medic$/.test(m.subject)).length === 1 && allTest(),
     'V29: after column A is corrected, one new filing (here the Medical Director\'s) re-checks the keys and closes the item');
}

replay(byId('V39'));
ok(S.SHEETS[QUEUE].g[4][0] === '11/10' && !qrow()[5] && /^AWAITING /.test(qrow()[6]) &&
   !S.SENT.some(m => /Release Authorised/.test(m.subject)) && !S.SYSLOG.some(l => /DUAL SIGN-OFF COMPLETE/.test(l.kind)),
   'V39: with the open row\'s Raised held as the text "11/10" (R6: unreadable), both affirmative keys leave the item open');
last = S.SENT[S.SENT.length - 1];
ok(/Why: No filing can count: the open Advancement review for Syn Medic on 12 DECISION QUEUE row 5 has no Raised time/.test(last.body),
   'V39: the mail says the open row has no readable Raised time');
raisedBlocker('V39', last);
ok(allTest() && noAemtText(), 'V39: every mail went to the TEST inbox, and no text names Advanced EMT');

replay(byId('V36'));
ok(S.SHEETS[DEC].g.slice(4).map(r => r[8]).join('|') === '4|4',
   'V36: both filings are stamped PHASE AT DECISION "4", copied from CURRENT PHASE as written');
ok(qrow()[5] === 'Released' && qrow()[6] === 'Training + Medical Director' &&
   S.SENT.filter(m => /Paramedic Release Authorised : Syn Medic$/.test(m.subject)).length === 1 &&
   !S.SYSLOG.some(l => /NOT A RELEASE KEY/.test(l.kind)),
   'V36: CURRENT PHASE "4" and stamps "4" read as Phase 4 (R1, R3): the two keys close the item and the release is authorised');
ok(allTest() && noAemtText(), 'V36: every mail went to the TEST inbox, and no text names Advanced EMT');

{
  // V41: no open row and an unreadable PHASE START DATE. There is no queue item to
  // mark, but the mail still says what to correct and that a new filing is needed.
  build(byId('V41'), []);
  byId('V41').filings.forEach(f => {
    const row = [at(f.ts), f.filedBy, f.role, f.trainee, f.itemType, f.decision, 'synthetic rationale', at(f.ts)];
    S.SHEETS[DEC].g.push(row.concat(['']));
    decisionAlerts_(row.slice());
  });
  last = S.SENT[S.SENT.length - 1];
  ok(!S.SENT.some(m => /Release Authorised/.test(m.subject)) && intended(last).indexOf(TCO) >= 0 && intended(last).indexOf(MD) < 0 &&
     /BLOCKER: the PHASE START DATE on 01 TRAINEE MASTER \(column J\) is blank or unreadable/.test(last.body) &&
     /after it is corrected, either role \(the Division Chief of Training or the Medical Director\) must file the Advancement review again/.test(last.body),
     'V41: an unreadable PHASE START DATE with no open row: no release, and the Division Chief is told what to correct and to file again');
  ok(allTest(), 'V41: every mail went to the TEST inbox');
}

{
  // review4:TRACKER finding 3, through the form path: the phase-stamp correction reaches the operator
  build(byId('V06'));
  const md = byId('V06').filings[1];
  decisionAlerts_([at(md.ts), md.filedBy, md.role, md.trainee, md.itemType, md.decision, 'synthetic rationale', at(md.ts)]);
  const m = S.SENT[S.SENT.length - 1];
  ok(/Still needed: Division Chief of Training\./.test(m.body) && /To correct it: make sure CURRENT PHASE for Syn Medic on 01 TRAINEE MASTER reads Phase 4/.test(m.body) &&
     intended(m).indexOf(TCO) >= 0,
     'V06: the mail to the Division Chief carries the correction');
  // a filing for a name the master does not hold: nothing could be stamped on it
  build(byId('V01'), []);
  const row = [at('2026-11-12T10:00:00'), 'Staging Division Chief', 'Division Chief of Training', 'Syn Nobody', 'Advancement review',
    'Approved', 'synthetic rationale', at('2026-11-12T10:00:00')];
  S.SHEETS[DEC].g.push(row.concat(['']));
  decisionAlerts_(row.slice());
  const n = S.SENT[S.SENT.length - 1];
  ok(/This filing is NOT A RELEASE KEY: no phase could be stamped on it \(PHASE AT DECISION is blank\): "Syn Nobody" matches no trainee on 01 TRAINEE MASTER/.test(n.body) &&
     /To correct it: make sure the name on the filing is the trainee's name as it is on 01 TRAINEE MASTER, then the Division Chief of Training must file the Advancement review again/.test(n.body) &&
     !/an unknown phase/.test(n.body),
     'a filing whose trainee is not on the master: the not-a-key reason says what to correct, not "an unknown phase"');
  ok(S.SYSLOG.some(l => /NOT A RELEASE KEY/.test(l.kind) && /no phase could be stamped/.test(l.detail)), 'and the log says the same');
}

// ---------------------------------------------------------------- //
section('Rule K1  which 01 TRAINEE MASTER row is the trainee (Phase 3 D5)');
// ---------------------------------------------------------------- //
const DUP = 'more than one trainee row matches this name';
const MDP = 'Medical Director filing could not be matched to the Medical Director on record';
build(byId('V50'));
let rec = traineeRecordV19_('Syn Medic');
ok(rec && rec.row === 6 && rec.level === 'Paramedic' && rec.candidates === 2 && rec.ambiguous === false && rec.levelInDoubt === true,
   'V50: traineeRecordV19_ is the one active row (row 6, Paramedic), not the cleared EMT row above it' +
   (rec ? '' : '   got null'));
ok(needsDualSignoffV19_('Syn Medic', 'Advancement review') === true, 'V50: needsDualSignoffV19_ reads the active row: two keys');
build(byId('V01'));
rec = traineeRecordV19_('Syn Medic');
ok(rec && rec.row === 5 && rec.candidates === 1 && rec.ambiguous === false && rec.levelInDoubt === false,
   'one row of the name: traineeRecordV19_ is that row, as before');
build(byId('V53'));
rec = traineeRecordV19_('Syn Medic');
ok(rec && rec.row === 5 && rec.ambiguous === true && rec.candidates === 2,
   'V53: two active rows: traineeRecordV19_ keeps the first row (every other caller unchanged) and says it is ambiguous');
r = releaseKeysV20_8_('Syn Medic');
ok(r.required && !r.complete && !r.division && !r.medical && r.why.indexOf(DUP) >= 0 && /01 TRAINEE MASTER/.test(r.why) &&
   /rows 5, 6/.test(r.why), 'V53: the reason names the rows: ' + r.why.slice(0, 160));
build(byId('V54'));
ok(needsDualSignoffV19_('Syn Medic', 'Advancement review') === true && needsDualSignoffV19_('Syn Medic', 'Phase advancement') === false,
   'V54: no active row: two keys for an Advancement review at any phase (other items unchanged)');

// D5 end to end: the old cleared EMT row above the active Paramedic used to make
// the Division filing a one-key release that closed the queue item.
replay(byId('V50'));
ok(!qrow()[5] && qrow()[6] === 'AWAITING MEDICAL DIRECTOR' && !S.SENT.some(m => /Decision Recorded|Release Authorised/.test(m.subject)),
   'V50 (D5): the Division filing alone leaves the Advancement review open, AWAITING MEDICAL DIRECTOR (it used to close it)');
ok(S.SHEETS[DEC].g[4][8] === 'Phase 4', 'V50: the filing is stamped from the active row\'s CURRENT PHASE');
replay(byId('V51'));
ok(qrow()[5] === 'Released' && qrow()[6] === 'Training + Medical Director',
   'V51: with both keys on file the release completes, read from the active row');
replay(byId('V53'));
last = S.SENT[S.SENT.length - 1];
ok(!qrow()[5] && /^AWAITING /.test(qrow()[6]) && !S.SENT.some(m => /Release Authorised/.test(m.subject)) &&
   last && last.body.indexOf(DUP) >= 0,
   'V53: two active rows: nothing closes, and the mail says ' + JSON.stringify(DUP));

// ---------------------------------------------------------------- //
section('Rule K2  the Medical Director key is the Medical Director on record (Phase 3 D6)');
// ---------------------------------------------------------------- //
build(byId('V61'));
const regBefore = JSON.stringify(S.SHEETS[TAB.REGISTRY].g);
r = releaseKeysV20_8_('Syn Medic');
ok(r.division && !r.medical && r.why.indexOf(MDP) >= 0 && /90 PERSON REGISTRY/.test(r.why) && /Syn Deputy/.test(r.why),
   'V61: a Medical Director filing by somebody not on record is not a key, and the reason says so: ' + r.why.slice(0, 200));
ok(JSON.stringify(S.SHEETS[TAB.REGISTRY].g) === regBefore, 'V61: 90 PERSON REGISTRY is only read');
build(byId('V76'));
r = releaseKeysV20_8_('Syn Medic');
ok(!r.medical && r.why.indexOf(MDP) >= 0 && /90 PERSON REGISTRY/.test(r.why), 'V76: no registry tab: not a key, and said');
build(byId('V73'));
r = releaseKeysV20_8_('Syn Medic');
ok(!r.medical && r.why.indexOf(MDP) >= 0 && /no active Medical Director/i.test(r.why), 'V73: no active registry Medical Director: said');
build(byId('V27'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.why.indexOf(MDP) < 0 && /blank FILED BY/.test(r.why), 'V27: a blank FILED BY keeps its own reason (no registry match is attempted)');
build(byId('V64'));
ok(releaseKeysV20_8_('Syn Medic').complete === true, 'V64: "Dr. " before the registry name is the Medical Director on record');
build(byId('V81'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.sameFiler === true && /same person/i.test(r.why), 'V81: one person under both roles ("Dr." does not make a second person)');
build(byId('V82'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.sameFiler === true && /same person/i.test(r.why), 'V82: the same verified email on both filings is one person');

replay(byId('V61'));
last = S.SENT[S.SENT.length - 1];
ok(!qrow()[5] && qrow()[6] === 'AWAITING MEDICAL DIRECTOR' && !S.SENT.some(m => /Release Authorised/.test(m.subject)) &&
   /Still needed: Medical Director\./.test(last.body) && last.body.indexOf(MDP) >= 0,
   'V61 (D6) end to end: the item stays open AWAITING MEDICAL DIRECTOR and the mail says why');
ok(allTest(), 'V61: every mail went to the TEST inbox');

// ---------------------------------------------------------------- //
section('Round 8b  F4: K1 "active" is the tracker\'s one active-trainee definition');
// ---------------------------------------------------------------- //
// traineeRecordV19_ (rule K1) decides "active" exactly as masterTraineeRowsV20_1_
// `closed` does (INACTIVE_STATUS_RE_V20_8 on PROGRAM STATUS as the cell reads).
// It used to test the normalised status, so a zero-width character inside
// 'Closed' made a row inactive for K1 and active for every other consumer.
const K1_STATUSES = ['Active', '', 'Inactive', 'Formal remediation', 'Closed', 'CLOSED', ' closed ', 'Closed\u00A0',
  'Clo\u200Bsed', 'Re\u200Bleased', 'Arc\uFEFFhived', 'Clos\u00C2ed', 'Released', 'Cleared to Independent Practice',
  'Withdrawn', 'Archived'];
K1_STATUSES.forEach(st => {
  // row 5 is cleared (inactive by every reading); row 6 carries the status under test
  build({ trainee: 'Syn Medic', masterRows: [
    { name: 'Syn Medic', level: 'EMT', phase: 'Phase 4', phaseStart: '2025-03-01', status: 'Cleared to Independent Practice' },
    { name: 'Syn Medic', level: 'Paramedic', phase: 'Phase 4', phaseStart: '2026-10-01', status: st }], filings: [] });
  const one = masterTraineeRowsV20_1_().filter(x => x.row === 6)[0];
  const k = traineeRecordV19_('Syn Medic');
  const k1Active = !!k && !k.ambiguous && k.row === 6;    // row 6 is the record exactly when it is the one active row
  ok(one && k1Active === !one.closed, 'F4: PROGRAM STATUS ' + show(st) + ' is ' + (one && !one.closed ? 'active' : 'not active') +
     ' for K1 and for masterTraineeRowsV20_1_ alike' + (one && k1Active === !one.closed ? '' : '   got K1 ' + k1Active));
});
build(byId('V86'));
rec = traineeRecordV19_('Syn Medic');
ok(rec && rec.ambiguous === true && masterTraineeRowsV20_1_().every(x => !x.closed),
   'F4 / V86: PROGRAM STATUS "Inactive" is active (no listed word in it), so two active rows leave the name unresolved');
build(byId('V84'));
r = releaseKeysV20_8_('Syn Medic');
ok(!r.division && !r.medical && !r.complete && r.why.indexOf(DUP) >= 0 && /rows 5, 6/.test(r.why),
   'F4 / V84 (review8 WR1): a zero-width "Closed" row and an active "Syn\\u00C2 Medic" row are both active: nothing counts, and said');

// ---------------------------------------------------------------- //
section('Round 8b  F3: release-key headers are read as the portal reads them');
// ---------------------------------------------------------------- //
const hc = releaseHeaderColsV20_8_({ headers: ['TIMESTAMP', 'Email  Address', ' filed\tby ', 'Email\u200BAddress', 'Phase\u00A0at decision', ''] });
ok(hc['EMAIL ADDRESS'] === 1 && hc['FILED BY'] === 2 && hc['PHASE AT DECISION'] === 4 && hc['EMAIL ADDRESS'] !== 3 &&
   !('' in hc), 'F3: trimmed, upper-cased, whitespace runs (tab, no-break space) read as one space; a zero-width character is not whitespace');
ok(releaseHeaderColsV20_8_({ headers: ['EMAIL', 'Email '] })['EMAIL'] === 1, 'F3: of two headers that read the same, the rightmost is used (as the portal)');
build(byId('V85'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.division && !r.medical && r.why.indexOf(MDP) >= 0,
   'F3 / V85: an "Email  Address" (two spaces) column is the verified email; an email that is not the registry EMAIL is not the Medical Director key');
const f85 = signaturesOnFileV19_('Syn Medic', 0);
ok(f85.ok && f85.newest[DUAL_ROLE_MEDICAL_V19] && f85.newest[DUAL_ROLE_MEDICAL_V19].email === byId('V85').filings[1].email,
   'F3 / V85: signaturesOnFileV19_ reads the email from the "Email  Address" column');
build(byId('V87'));
ok(medicalDirectorsOnRecordV20_8_().rows.length === 1 && releaseKeysV20_8_('Syn Medic').complete === true,
   'F3 / V87: 90 PERSON REGISTRY headed "Display  Name", " Email ", "Role", "ACTIVE " names the Medical Director on record');
build(byId('V88'));
ok(releaseKeysV20_8_('Syn Medic').complete === true, 'F3 / V88: 16 DECISIONS RAW headed "FILED  BY", "ITEM  TYPE", "PHASE  AT  DECISION" is read');
replay(byId('V88'));
ok(S.SHEETS[DEC].g[4][8] === 'Phase 4' && S.SHEETS[DEC].g[5][8] === 'Phase 4' && qrow()[6] === 'Training + Medical Director' &&
   S.SYSLOG.some(l => l.kind === 'PARAMEDIC RELEASE : DUAL SIGN-OFF COMPLETE'),
   'F3 / V88 end to end: the form path stamps "PHASE  AT  DECISION" (the column the reader reads) and the release completes');

// ---------------------------------------------------------------- //
section('Round 8b  F6: the not-a-key line names the K1 and K2 reasons');
// ---------------------------------------------------------------- //
const notKeyLines = () => S.SENT.map(m => (String(m.body).match(/^This filing is NOT A RELEASE KEY: .*$/m) || [''])[0]).filter(Boolean);
const notKeyLogs = () => S.SYSLOG.filter(l => l.kind === 'PARAMEDIC RELEASE : FILING NOT A RELEASE KEY');
replay(byId('V53'));
ok(notKeyLines().length === 2 && notKeyLines().every(x => x.indexOf(DUP) >= 0 && /rows 5, 6/.test(x)),
   'F6 / V53: each filing\'s mail says it is NOT A RELEASE KEY because ' + JSON.stringify(DUP) + ' (rows 5, 6)');
ok(notKeyLogs().length === 2 && notKeyLogs().every(l => l.detail.indexOf(DUP) >= 0), 'F6 / V53: and 18 SYSTEM LOG says the same for each');
replay(byId('V84'));
ok(notKeyLines().length === 2 && notKeyLines().every(x => x.indexOf(DUP) >= 0), 'F6 / V84 (WR1): the same, for the review8 WR1 sheet');
replay(byId('V61'));
ok(notKeyLines().length === 1 && notKeyLines()[0].indexOf(MDP) >= 0 && /Medical Director on 90 PERSON REGISTRY/.test(notKeyLines()[0]),
   'F6 / V61: the Medical Director filing by somebody not on record is NOT A RELEASE KEY, and the line says why: ' +
   JSON.stringify(notKeyLines()[0] || '').slice(0, 160));
ok(notKeyLogs().length === 1 && notKeyLogs()[0].detail.indexOf(MDP) >= 0 && /Syn Deputy/.test(notKeyLogs()[0].detail),
   'F6 / V61: 18 SYSTEM LOG names the filer and the K2 reason');
['V01', 'V51', 'V64'].forEach(id => {
  replay(byId(id));
  ok(notKeyLines().length === 0 && notKeyLogs().length === 0, 'F6 / ' + id + ': keys that count are never called NOT A RELEASE KEY');
});

// ---------------------------------------------------------------- //
section('Round 8b  F7: DECIDED BY PERSON ID is the registry PERSON ID when one active row has the email');
// ---------------------------------------------------------------- //
// The acting account is the configured Medical Director address (an authorised
// decider). Everything else is synthetic.
const ACTOR = String(CONFIG.MD_EMAIL).trim().toLowerCase();
function recordWith(regRows, noRegistry) {
  F.reset();
  S.ACTIVE = ACTOR; S.EFFECTIVE = ACTOR;
  if (!noRegistry) prodTab(TAB.REGISTRY, regRows);
  prodTab(MASTER, [{ 'Trainee': 'Syn Medic', 'Level': 'Paramedic', 'Current Phase': 'Phase 2', 'Program status': 'Active' }]);
  const yest = F.daysAgo(1);
  prodTab(TAB.SKILL_VALIDATION, [{ 'Ready since': yest, 'TRAINEE': 'Syn Medic', 'SKILL ID': 'SYN-01', 'DOMAIN': 'Synthetic',
    'SKILL': 'Synthetic skill', 'DECISION': 'Return for more evidence', 'DECIDED BY': 'Staging Medical Director', 'DECISION DATE': yest,
    'Reason for the decision': 'synthetic rationale', 'RECORD STATUS': 'OPEN', 'REQUEST ID': 'REQ-SYN-1' }]);
  prodTab(TAB.SKILL_SIGNOFF, []);
  const msg = recordDecisionForRowV20_1_(5);
  const g = S.SHEETS[TAB.SKILL_SIGNOFF].g, h = g[3];
  const rowOut = g[4] || [];
  return { msg, id: rowOut[h.indexOf('DECIDED BY PERSON ID')], by: rowOut[h.indexOf('DECIDED BY')] };
}
const regRow = (id, email, active, type) => ({ 'PERSON ID': id, 'TYPE': type || 'LEADER', 'DISPLAY NAME': 'Staging Medical Director',
  'EMAIL': email, 'ROLE': 'Medical Director', 'ACTIVE': active });
let f7 = recordWith([regRow('SYN-P7', ' ' + ACTOR.toUpperCase() + ' ', 'Y'), regRow('SYN-P8', 'other@example.invalid', 'Y')]);
ok(/^Recorded /.test(f7.msg) && f7.id === 'SYN-P7' && /^Staging Medical Director/.test(String(f7.by)),
   'F7: exactly one active registry row has the acting email (any case, spaces): its PERSON ID is written; DECIDED BY keeps the name');
f7 = recordWith([regRow('SYN-P7', ACTOR, '')]);
ok(f7.id === 'SYN-P7', 'F7: a blank ACTIVE is active, as loadRegistryV20_1_ reads it');
f7 = recordWith([regRow('SYN-P7', ACTOR, 'N'), regRow('SYN-P9', ACTOR, 'Y', 'FTO')]);
ok(f7.id === 'SYN-P9', 'F7: an inactive row (ACTIVE N) with the email does not count; the one active row does');
f7 = recordWith([regRow('SYN-P8', 'other@example.invalid', 'Y')]);
ok(/^Recorded /.test(f7.msg) && f7.id === ACTOR, 'F7: no registry row has the email: the email, as before');
f7 = recordWith([regRow('SYN-P7', ACTOR, 'Y'), regRow('SYN-P9', ACTOR, 'Y', 'FTO')]);
ok(f7.id === ACTOR, 'F7: two active rows have the email (a LEADER row and an FTO row): the email, never a guessed person');
f7 = recordWith([regRow('SYN-P7', ACTOR, 'Y'), regRow('SYN-P7', ACTOR, 'Y')]);
ok(f7.id === ACTOR, 'F7: two active rows, even with one PERSON ID: not exactly one row, so the email');
f7 = recordWith([regRow('SYN-P7', ACTOR, 'N')]);
ok(f7.id === ACTOR, 'F7: the only row with the email is inactive: the email');
f7 = recordWith([regRow('', ACTOR, 'Y')]);
ok(f7.id === ACTOR, 'F7: the one active row has no PERSON ID: the email');
f7 = recordWith([], true);
ok(/^Recorded /.test(f7.msg) && f7.id === ACTOR, 'F7: no 90 PERSON REGISTRY tab: the email');

// ---------------------------------------------------------------- //
section('Round 8b  F8: a name or FILED BY that cleans to \'\' matches nothing');
// ---------------------------------------------------------------- //
const BLANKS = ['', '   ', '\u200B', '\u00A0\u200C', '\uFEFF\u200D', '\u00C2'];
// 01 TRAINEE MASTER: row 5 has a blank TRAINEE cell, row 6 a zero-width one; both look like Paramedic Phase 4.
build({ trainee: 'Syn Medic', masterRows: [
  { name: '', level: 'Paramedic', phase: 'Phase 4', phaseStart: '2026-10-01', status: 'Active' },
  { name: '\u200B', level: 'Paramedic', phase: 'Phase 4', phaseStart: '2026-10-01', status: 'Active' }],
  queue: [{ raised: '2026-11-11T09:00:00', trainee: '', item: 'Advancement review', decision: '', status: '' },
          { raised: '2026-11-11T09:00:00', trainee: '\u200B', item: 'Advancement review', decision: '', status: '' }],
  filings: [Object.assign({}, byId('V01').filings[0], { trainee: '' }), Object.assign({}, byId('V01').filings[1], { trainee: '\u200B' })] });
BLANKS.forEach(b => {
  const k = releaseKeysV20_8_(b);
  ok(traineeRecordV19_(b) === null && openQueueRowV19_(b, 'Advancement') === -1 &&
     signaturesOnFileV19_(b, 0).ok && !signaturesOnFileV19_(b, 0).newest[DUAL_ROLE_TRAINING_V19] &&
     !signaturesOnFileV19_(b, 0).newest[DUAL_ROLE_MEDICAL_V19] &&
     k.required && !k.division && !k.medical && !k.complete && /trainee name is blank/.test(k.why) &&
     needsDualSignoffV19_(b, 'Advancement review') === true,
     'F8: the name ' + show(b) + ' matches no master row, no open queue row and no filing (blank TRAINEE cells ' +
     'included): two keys, nothing counts, "trainee name is blank"');
});
let decBefore = JSON.stringify(S.SHEETS[DEC].g);
ok(stampDecisionPhaseV20_6_('\u200B', 'Phase 4') === 'no row' && JSON.stringify(S.SHEETS[DEC].g) === decBefore,
   'F8: stampDecisionPhaseV20_6_ for a name that cleans to \'\' writes on no row (a row with a blank TRAINEE is not it)');
// the form path: a filing whose TRAINEE is only a zero-width character closes nothing
replay(byId('V89'));
ok(!qrow()[5] && !qrow()[6] && !S.SENT.some(m => /Release Authorised|Decision Recorded/.test(m.subject)),
   'F8 / V89 end to end: filings for a blank-once-cleaned name leave the open review row (also blank-named) open');
// FILED BY that is only a title
build(byId('V90'));
r = releaseKeysV20_8_('Syn Medic');
ok(!r.division && r.medical && !r.complete && /blank FILED BY \(it reads "Dr\.", a title with no name\)/.test(r.why),
   'F8 / V90: FILED BY "Dr." is blank once the title is removed: not the Division key, and said');
build(byId('V91'));
r = releaseKeysV20_8_('Syn Medic');
ok(r.division && !r.medical && r.why.indexOf('a title with no name') >= 0 && r.why.indexOf(MDP) < 0,
   'F8 / V91: a Medical Director filing by "Dr. " is not a key even with the registry email (it names nobody)');
replay(byId('V90'));
ok(notKeyLines().length === 1 && /its FILED BY is blank \(it reads "Dr\.", a title with no name\)/.test(notKeyLines()[0]) &&
   !S.SENT.some(m => /Release Authorised/.test(m.subject)),
   'F8 / V90 end to end: the mail says the "Dr." filing is NOT A RELEASE KEY because its FILED BY is blank');
// 90 PERSON REGISTRY rows whose name and email clean to '' match no filer
build(Object.assign({}, byId('V01'), { registry: [
  { name: '\u200B', email: '\u200B', role: 'Medical Director', active: 'Y' },
  { name: '', email: '', role: 'Medical Director', active: 'Y' }] }),
  [byId('V01').filings[0], Object.assign({}, byId('V01').filings[1], { filedBy: '\u200B' })]);
r = releaseKeysV20_8_('Syn Medic');
ok(r.division && !r.medical && /blank FILED BY/.test(r.why), 'F8: a FILED BY of only a zero-width character is blank: no key');
build(Object.assign({}, byId('V01'), { decisionsEmailHeader: 'Email Address', registry: [
  { name: '\u200B', email: '\u200B', role: 'Medical Director', active: 'Y' }] }),
  [byId('V01').filings[0], Object.assign({}, byId('V01').filings[1], { filedBy: 'Syn Somebody', email: '\uFEFF' })]);
r = releaseKeysV20_8_('Syn Medic');
ok(r.division && !r.medical && r.why.indexOf(MDP) >= 0,
   'F8: a registry Medical Director row whose name and email clean to \'\' matches no filer (and a blank-once-cleaned email is no email)');

F.done();
