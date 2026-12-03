// SCEMS v20.8 Phase 3b A3 - an ACTIVE cell with any invisible or look-alike
// character still reads N (verifier v1).
//
// CONTRACT "Registry ACTIVE for roles" (round 8b T9): 90 PERSON REGISTRY and
// 22 FTO ROSTER ACTIVE cells reading N or No grant no role. T9 removed a
// fixed list of invisible characters, so 'N' followed by U+2063, U+180E,
// U+034F or U+200E, and a fullwidth N, still granted roles. The cell is now
// read NFKC-normalised, with every format (Cf) and non-spacing mark (Mn)
// character and the T9 set removed, then trimmed. The 13 contract variants
// and those 5 are checked on both readers: no role, and the refusal logged
// (one 18 SYSTEM LOG ACCESS REFUSED row, one 93 ACCESS LOG row AUTHORIZED NO).
// The no-Unicode fallback (no String.prototype.normalize, no u-flag regex) is
// checked too. The rule K2 reading (blank / y / yes) is not touched. The
// portal's 25 variants (portal-active-cell-rule.test.js) are read the same way.
//
// Synthetic people and addresses only; invisible characters are written as
// escapes.
//   node test/tracker-active-cell.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, tab, prodTab } = F;
F.install();
eval(F.code());
systemLog_ = function (lvl, kind, detail) { S.SYSLOG.push({ lvl, kind, detail: String(detail) }); };
const show = x => JSON.stringify(x).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

const LEADER = 'synthetic.division@example.invalid', FTO = 'synthetic.fto@example.invalid';
function roleWorld(regActive, rosterActive) {
  F.reset();
  prodTab(TAB.LOG, []);
  tab(TAB.ACCESS, ACCESS_HEADERS_V20_1, []);
  prodTab('22 FTO ROSTER', [{ 'FTO NAME': 'Syn Roster Fto', SHIFT: 'A', 'CERT LEVEL': 'Paramedic', 'TRAINS EMT': 'Y',
    'TRAINS AEMT': 'Y', 'TRAINS PARAMEDIC': 'Y', ACTIVE: rosterActive, EMAIL: FTO }]);
  prodTab(TAB.REGISTRY, [{ 'PERSON ID': 'SYN-A3-L', 'TYPE': 'LEADER', 'DISPLAY NAME': 'Syn Division Leader',
    'NORMALIZED NAME': 'syn division leader', EMAIL: LEADER, ROLE: 'Division Chief of Training', ACTIVE: regActive }]);
}
const ACC = () => S.SHEETS[TAB.ACCESS].g.slice(4).filter(r => r && r[0]);
/** Signs in as `email` from a menu click and asks for `action`; returns what the gate and the logs show. */
function refusal(email, action) {
  S.ACTIVE = email; S.EFFECTIVE = email; S.UI = true; S.SYSLOG = [];
  const g = requireActorV20_2_(action);
  const acc = ACC();
  return !g.ok && new RegExp('^REFUSED : ' + action).test(g.message) &&
    S.SYSLOG.filter(l => l.kind === 'ACCESS REFUSED').length === 1 &&
    acc.length === 1 && acc[0][2] === action && acc[0][5] === 'NO' && /held \[\]/.test(acc[0][9]);
}

// The 13 variants of the contract (the verifier's in-contract set) and the 5 it found still granting.
const CONTRACT = ['N\u200B', '\u200BN', 'N\u200C', 'N\u200D', 'N\u2060', 'N\uFEFF', 'N\u00AD', 'N\u00C2', 'No\u200B', 'n\u00A0', ' N ', 'NO', 'N'];
const FOUND = ['N\u2063', 'N\u180E', 'N\u034F', '\uFF2E', 'N\u200E'];
// More of the same kind: other Cf / Mn characters (the fallback reads these too) ...
const MORE = ['N\u2061', 'N\u2062', 'N\u2064', 'N\u206A', 'N\u202E', 'N\u200F', '\uFE0FN', 'N\u0336', 'N\u180B', '\uFF4E\uFF4F',
  'N\uDB40\uDC20', 'N\uDB40\uDD00', 'N\u3000'];
// ... and compatibility look-alikes only NFKC maps (double-struck N, circled N).
const LOOKALIKE = ['\u2115', '\u24C3'];
const CONTROLS = ['Y', '', 'Y\u200B', ' yes ', '\u00A0', '\uFF39', 'Inactive', 'FALSE', 'Nope', 'N/A', '\u00D1', 'Na', 'Not'];
// N with an accent NFKC composes (N+U+0303 is U+00D1) is a different letter: active. Composition needs NFKC itself.
const COMPOSED = ['N\u0303', 'N\u0301'];

section('A3  the 13 contract variants and the 5 the verifier found: no role on either reader, the refusal logged');
CONTRACT.concat(FOUND).forEach(v => {
  const tag = (FOUND.indexOf(v) >= 0 ? 'found ' : 'contract ') + show(v);
  roleWorld(v, 'Y');
  ok(activeCellIsNoV20_8_(v) === true, tag + ': activeCellIsNoV20_8_ reads it as N / No');
  ok(resolveAuthorizedActorV20_1_(LEADER).roles.length === 0 && loadRegistryV20_1_().byEmail[LEADER].active === false &&
     registryPersonIdForEmailV20_8_(LEADER) === '',
     tag + ': 90 PERSON REGISTRY ACTIVE: the row is inactive, grants no role and names no PERSON ID');
  ok(refusal(LEADER, 'ADVANCE TRAINEE'),
     tag + ': 90 PERSON REGISTRY ACTIVE: ADVANCE TRAINEE is refused and logged (one 18 ACCESS REFUSED row, one 93 NO row, held [])');
  roleWorld('Y', v);
  ok(resolveAuthorizedActorV20_1_(FTO).roles.length === 0,
     tag + ': 22 FTO ROSTER ACTIVE: the roster FTO gets no FTO role');
  ok(refusal(FTO, 'WORK QUEUE'),
     tag + ': 22 FTO ROSTER ACTIVE: the refusal is logged holding no role (one 18 row, one 93 NO row, held [])');
});

section('A3  more format characters, combining marks and compatibility look-alikes read the same way');
MORE.concat(LOOKALIKE).forEach(v => ok(activeCellIsNoV20_8_(v) === true, show(v) + ' reads as N / No'));
roleWorld('\uFF4E\uFF4F', '\u2115');
ok(resolveAuthorizedActorV20_1_(LEADER).roles.length === 0 && resolveAuthorizedActorV20_1_(FTO).roles.length === 0,
   'fullwidth "no" on the registry and a double-struck N on the roster grant nothing');

section('A3  controls: everything else stays active on both readers');
CONTROLS.concat(COMPOSED).forEach(v => {
  ok(activeCellIsNoV20_8_(v) === false, show(v) + ' is active');
});
['Y', '', '\uFF39', '\u00A0'].forEach(v => {
  roleWorld(v, v);
  ok(resolveAuthorizedActorV20_1_(LEADER).roles.join() === 'TRAINING_DIVISION' && resolveAuthorizedActorV20_1_(FTO).roles.join() === 'FTO',
     'ACTIVE ' + show(v) + ': active on both tabs (TRAINING_DIVISION, FTO)');
});
[null, undefined, 0].forEach(v => ok(activeCellIsNoV20_8_(v) === false, 'activeCellIsNoV20_8_(' + String(v) + ') is active'));

section('A3  the no-Unicode fallback (no String.prototype.normalize, no u-flag regex) reads every case the same');
{
  const realNormalize = String.prototype.normalize, RealRegExp = global.RegExp;
  let uRefused = 0;
  const NoURegExp = function (src, flags) {
    if (/u/.test(String(flags || ''))) { uRefused++; throw new SyntaxError('Invalid flags supplied to RegExp constructor'); }
    return new RealRegExp(src, flags);
  };
  NoURegExp.prototype = RealRegExp.prototype;
  // LOOKALIKE and COMPOSED need NFKC itself; the fallback reads every other case the same.
  const want = CONTRACT.concat(FOUND, MORE).map(v => [v, true]).concat(CONTROLS.map(v => [v, false]));
  let differ = [], viaFallback = [];
  try {
    delete String.prototype.normalize;
    global.RegExp = NoURegExp;
    want.forEach(([v, no]) => { if (activeCellIsNoV20_8_(v) !== no) differ.push(show(v)); });
    roleWorld('N\u2063', '\uFF2E');
    viaFallback = [resolveAuthorizedActorV20_1_(LEADER).roles.length, resolveAuthorizedActorV20_1_(FTO).roles.length];
  } finally {
    global.RegExp = RealRegExp;
    String.prototype.normalize = realNormalize;     // eslint-disable-line no-extend-native
  }
  ok(uRefused > 0 && typeof ''.normalize === 'function', 'the fallback was exercised (' + uRefused + ' u-flag regexes refused) and the runtime is restored');
  ok(differ.length === 0, 'all ' + want.length + ' cases read the same without Unicode support' + (differ.length ? ' -- differ: ' + differ.join(', ') : ''));
  ok(viaFallback.join() === '0,0', 'and the registry and roster readers grant nothing for N+U+2063 / a fullwidth N there');
}

section('A3  portal parity: the portal\'s 25 variants (test/portal-active-cell-rule.test.js on fix8/post3b-portal)');
{
  // Copied as the portal writes them (code points, not literal characters). The portal reads the
  // cell with activeCellTextV1_ (NFKC, Cf / Mn and the set removed, trimmed); the tracker must agree.
  const U = c => String.fromCharCode(c);
  const PORTAL_INACTIVE = [
    ['N+U+200B', 'N' + U(0x200B)], ['U+200B+N', U(0x200B) + 'N'], ['N+U+200C', 'N' + U(0x200C)],
    ['N+U+200D', 'N' + U(0x200D)], ['N+U+2060', 'N' + U(0x2060)], ['N+U+FEFF', 'N' + U(0xFEFF)],
    ['N+U+00AD', 'N' + U(0x00AD)], ['N+U+00C2', 'N' + U(0x00C2)], ['No+U+200B', 'No' + U(0x200B)],
    ['n+U+00A0', 'n' + U(0x00A0)], ['space N space', ' N '], ['NO', 'NO'], ['N', 'N'],
    ['N+U+2063', 'N' + U(0x2063)], ['N+U+180E', 'N' + U(0x180E)], ['N+U+034F', 'N' + U(0x034F)],
    ['N+U+200E', 'N' + U(0x200E)], ['fullwidth N (U+FF2E)', U(0xFF2E)],
    ['fullwidth No (U+FF2E U+FF4F)', U(0xFF2E) + U(0xFF4F)], ['fullwidth n (U+FF4E)', U(0xFF4E)],
    ['U+2063+N', U(0x2063) + 'N'], ['N+U+200F', 'N' + U(0x200F)], ['N+U+3000', 'N' + U(0x3000)],
    ['n+U+2063+o', 'n' + U(0x2063) + 'o'], ['N+U+2063+U+034F+U+200E', 'N' + U(0x2063) + U(0x034F) + U(0x200E)]
  ];
  const PORTAL_ACTIVE = [['Y', 'Y'], ['Yes', 'Yes'], ['blank', ''], ['U+2063 only', U(0x2063)]];
  ok(PORTAL_INACTIVE.length === 25 && PORTAL_ACTIVE.length === 4, 'the portal list: 25 inactive variants and 4 active controls');
  PORTAL_INACTIVE.forEach(([t, v]) => ok(activeCellIsNoV20_8_(v) === true, 'portal variant ' + t + ': N / No, as the portal reads it'));
  PORTAL_ACTIVE.forEach(([t, v]) => ok(activeCellIsNoV20_8_(v) === false, 'portal control ' + t + ': active, as the portal reads it'));
  const agree = PORTAL_INACTIVE.filter(([, v]) => activeCellIsNoV20_8_(v) === true).length +
    PORTAL_ACTIVE.filter(([, v]) => activeCellIsNoV20_8_(v) === false).length;
  ok(agree === 29, 'all 25 portal variants and the 4 portal controls agree (' + agree + ' of 29)');
  // and on the no-Unicode fallback
  const realNormalize = String.prototype.normalize, RealRegExp = global.RegExp;
  const NoURegExp = function (src, flags) {
    if (/u/.test(String(flags || ''))) throw new SyntaxError('Invalid flags supplied to RegExp constructor');
    return new RealRegExp(src, flags);
  };
  NoURegExp.prototype = RealRegExp.prototype;
  let agreeFb = 0;
  try {
    delete String.prototype.normalize;
    global.RegExp = NoURegExp;
    agreeFb = PORTAL_INACTIVE.filter(([, v]) => activeCellIsNoV20_8_(v) === true).length +
      PORTAL_ACTIVE.filter(([, v]) => activeCellIsNoV20_8_(v) === false).length;
  } finally {
    global.RegExp = RealRegExp;
    String.prototype.normalize = realNormalize;     // eslint-disable-line no-extend-native
  }
  ok(agreeFb === 29 && typeof ''.normalize === 'function', 'and the same 29 agree on the no-Unicode fallback (' + agreeFb + ' of 29)');
}

section('A3  rule K2 (the Medical Director on record) keeps its own reading');
ok(!/activeCellIsNoV20_8_|activeCellTextV20_8_/.test(medicalDirectorsOnRecordV20_8_.toString()),
   'medicalDirectorsOnRecordV20_8_ does not use the role reading (blank / y / yes only, unchanged)');

F.done();
