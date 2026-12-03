// SCEMS v20.8 — a registry title never widens what CONFIG says a person is (D1, R2).
//
// resolveAuthorizedActorV20_1_ used to add TRAINING_DIVISION for ANY active
// 90 PERSON REGISTRY row whose ROLE matched /chief|director|leader/. On the
// production registry the Medical Director, the Chief and the Assistant Chief
// each sit on such a row ('Medical Director', 'Chief', 'Assistant Chief'), so
// all three could ADVANCE, CLOSE, CHANGE DELIVERY MODE, RUN BACKUP and
// PROTECT RECORD TABS. R2 says the Medical Director may not do any of those,
// and the Chiefs (COMMAND) may only READ PROGRAM REPORT.
//
// Now only the documented Training Division title, 'Division Chief of
// Training' (normalised: invisible characters and the stray U+00C2 removed,
// NBSP a space, spaces collapsed, case ignored), on an ACTIVE row of TYPE
// LEADER adds TRAINING_DIVISION, and never to an actor that already holds
// MEDICAL_DIRECTOR or COMMAND from CONFIG. 'Training Division' and every other
// title add nothing. ACTIVE 'N' or 'No' (any case) is inactive; blank is active.
//
// The leadership addresses are read from CONFIG at run time and never printed.
// Every other person is synthetic (@example.invalid). Nothing is sent.
//   node test/tracker-access-roles.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, prodTab } = F;
F.install();
eval(F.code());

const ID = {
  tco: String(CONFIG.TCO_EMAIL).toLowerCase(), chief: String(CONFIG.CHIEF_EMAIL).toLowerCase(),
  achief: String(CONFIG.ACHIEF_EMAIL).toLowerCase(), md: String(CONFIG.MD_EMAIL).toLowerCase(),
  div2: 'second.division@example.invalid', leader: 'some.leader@example.invalid',
  progdir: 'program.title@example.invalid', exdiv: 'former.division@example.invalid',
  fto: 'fto.syn@example.invalid', stranger: 'stranger@example.invalid'
};
const reg = (id, type, name, email, role, active) => ({ 'PERSON ID': id, TYPE: type, 'DISPLAY NAME': name,
  'NORMALIZED NAME': name.toLowerCase(), EMAIL: email, ROLE: role, ACTIVE: active || 'Y', SOURCE: 'synthetic' });

// The production shape (counts and enum titles only): four LEADER rows, one
// per CONFIG leadership address, each titled with that address's role.
function world(extra) {
  F.reset();
  prodTab(TAB.LOG, []);
  F.tab(TAB.ACCESS, ACCESS_HEADERS_V20_1, []);
  prodTab('22 FTO ROSTER', [{ 'FTO NAME': 'Fto Synthetic', SHIFT: 'A', 'CERT LEVEL': 'Paramedic', 'TRAINS EMT': 'Y',
    'TRAINS AEMT': 'Y', 'TRAINS PARAMEDIC': 'Y', ACTIVE: 'Y', EMAIL: ID.fto }]);
  prodTab('90 PERSON REGISTRY', [
    reg('P-LEAD-TCO', 'LEADER', 'Synthetic Division Chief', ID.tco, 'Division Chief of Training'),
    reg('P-LEAD-CHIEF', 'LEADER', 'Synthetic Chief', ID.chief, 'Chief'),
    reg('P-LEAD-ACHIEF', 'LEADER', 'Synthetic Assistant Chief', ID.achief, 'Assistant Chief'),
    reg('P-LEAD-MD', 'LEADER', 'Synthetic Medical Director', ID.md, 'Medical Director'),
    reg('P-SYN-DIV2', 'LEADER', 'Synthetic Second Division', ID.div2, '  division  chief OF training '),
    reg('P-SYN-LEAD', 'LEADER', 'Synthetic Leader', ID.leader, 'Leader'),
    reg('P-SYN-PD', 'LEADER', 'Synthetic Program Title', ID.progdir, 'Program Director'),
    reg('P-SYN-EXDIV', 'LEADER', 'Synthetic Former Division', ID.exdiv, 'Division Chief of Training', 'N')
  ].concat(extra || []));
}
const rolesOf = e => resolveAuthorizedActorV20_1_(e).roles.slice().sort().join(',');

// ---------------------------------------------------------------- //
section('Roles per registry title (production titles first)');
// ---------------------------------------------------------------- //
world();
ok(rolesOf(ID.md) === 'MEDICAL_DIRECTOR',
   "'Medical Director' (CONFIG.MD_EMAIL): MEDICAL_DIRECTOR only, no TRAINING_DIVISION — got " + rolesOf(ID.md));
ok(rolesOf(ID.chief) === 'COMMAND',
   "'Chief' (CONFIG.CHIEF_EMAIL): COMMAND only — got " + rolesOf(ID.chief));
ok(rolesOf(ID.achief) === 'COMMAND',
   "'Assistant Chief' (CONFIG.ACHIEF_EMAIL): COMMAND only — got " + rolesOf(ID.achief));
ok(rolesOf(ID.tco) === 'TRAINING_DIVISION',
   "'Division Chief of Training' (CONFIG.TCO_EMAIL): TRAINING_DIVISION, unchanged — got " + rolesOf(ID.tco));
ok(rolesOf(ID.div2) === 'TRAINING_DIVISION',
   "a second active 'Division Chief of Training' row (not in CONFIG, odd spacing and case) keeps TRAINING_DIVISION — got " + rolesOf(ID.div2));
ok(rolesOf(ID.leader) === '' && !resolveAuthorizedActorV20_1_(ID.leader).ok,
   "'Leader' is not a Training Division title: no role — got '" + rolesOf(ID.leader) + "'");
ok(rolesOf(ID.progdir) === '',
   "'Program Director' is not a Training Division title: no role — got '" + rolesOf(ID.progdir) + "'");
ok(rolesOf(ID.exdiv) === '',
   "an INACTIVE 'Division Chief of Training' row grants nothing — got '" + rolesOf(ID.exdiv) + "'");
ok(rolesOf(ID.fto) === 'FTO' && rolesOf(ID.stranger) === '', 'an FTO stays FTO; a stranger holds nothing');

// A Division title typed onto a CONFIG Medical Director / Chief row still adds nothing.
world([reg('P-MD-ALT', 'LEADER', 'Synthetic Medical Director Alt', ID.md, 'Division Chief of Training')]);
ok(rolesOf(ID.md) === 'MEDICAL_DIRECTOR',
   'a Division title on the Medical Director\'s registry row does not add TRAINING_DIVISION — got ' + rolesOf(ID.md));
world([reg('P-CH-ALT', 'LEADER', 'Synthetic Chief Alt', ID.chief, 'Division Chief of Training')]);
ok(rolesOf(ID.chief) === 'COMMAND',
   'a Division title on the Chief\'s registry row does not add TRAINING_DIVISION — got ' + rolesOf(ID.chief));

// ---------------------------------------------------------------- //
section('Only the exact documented title, on an active LEADER row (review8 F1-F4)');
// ---------------------------------------------------------------- //
// F1: 'Training Division' is not the documented title. Until the owner names
// other titles, it grants nothing, whatever its case or spacing.
const TDX = { a: 'td.title@example.invalid', b: 'td.spaced@example.invalid', c: 'td.chiefword@example.invalid' };
world([reg('P-SYN-TD-A', 'LEADER', 'Synthetic Td A', TDX.a, 'Training Division'),
       reg('P-SYN-TD-B', 'LEADER', 'Synthetic Td B', TDX.b, '  training   DIVISION '),
       reg('P-SYN-TD-C', 'LEADER', 'Synthetic Td C', TDX.c, 'Training Division Chief')]);
ok(rolesOf(TDX.a) === '' && rolesOf(TDX.b) === '' && rolesOf(TDX.c) === '',
   "an active LEADER row titled 'Training Division' (any case or spacing) or 'Training Division Chief' grants nothing — got '" +
   [rolesOf(TDX.a), rolesOf(TDX.b), rolesOf(TDX.c)].join("' / '") + "'");
S.ACTIVE = TDX.a; S.EFFECTIVE = TDX.a; S.UI = true;
const tdGo = String(goLive());
ok(/^REFUSED : CHANGE DELIVERY MODE/.test(tdGo) && S.PROPS[LIVE_FLAG_KEY] === undefined &&
   !requireActorV20_2_('ADVANCE TRAINEE').ok && !requireActorV20_2_('RUN BACKUP').ok,
   "that person's Go Live is refused (mode unchanged), and so are ADVANCE TRAINEE and RUN BACKUP");
ok(registryTitleIsDivisionV20_8_('division chief of training') && registryTitleIsDivisionV20_8_(DUAL_ROLE_TRAINING_V19) &&
   !registryTitleIsDivisionV20_8_('Training Division') && !registryTitleIsDivisionV20_8_('') && !registryTitleIsDivisionV20_8_(null),
   "the title test accepts exactly 'division chief of training' (= DUAL_ROLE_TRAINING_V19 normalised) and nothing else");

// F2: the title counts only on a TYPE 'LEADER' row (the only rows the migration
// titles; in production the one active titled row is LEADER).
const TYX = { trainee: 'typed.trainee@example.invalid', fto: 'typed.fto@example.invalid', none: 'typed.blank@example.invalid' };
world([reg('P-SYN-TY-T', 'TRAINEE', 'Synthetic Typed Trainee', TYX.trainee, 'Division Chief of Training'),
       reg('P-SYN-TY-F', 'FTO', 'Synthetic Typed Fto', TYX.fto, 'Division Chief of Training'),
       reg('P-SYN-TY-N', '', 'Synthetic Typed Blank', TYX.none, 'Division Chief of Training')]);
ok(rolesOf(TYX.trainee) === 'TRAINEE', "a TRAINEE-type row titled 'Division Chief of Training' stays TRAINEE only — got " + rolesOf(TYX.trainee));
ok(rolesOf(TYX.fto) === 'FTO', "an FTO-type row titled 'Division Chief of Training' stays FTO only — got " + rolesOf(TYX.fto));
ok(rolesOf(TYX.none) === '', "a row with no TYPE titled 'Division Chief of Training' grants nothing — got '" + rolesOf(TYX.none) + "'");

// F3: ACTIVE 'N' or 'No', any case, trimmed, is inactive. Blank stays active.
const ACX = { No: 'act.no@example.invalid', NO: 'act.caps@example.invalid', sp: 'act.spaced@example.invalid',
              N: 'act.n@example.invalid', blank: 'act.blank@example.invalid', tr: 'act.trainee@example.invalid' };
const regA = (id, type, email, role, active) => Object.assign(reg(id, type, 'Synthetic ' + id, email, role), { ACTIVE: active });
world([regA('P-SYN-AC1', 'LEADER', ACX.No, 'Division Chief of Training', 'No'),
       regA('P-SYN-AC2', 'LEADER', ACX.NO, 'Division Chief of Training', 'NO'),
       regA('P-SYN-AC3', 'LEADER', ACX.sp, 'Division Chief of Training', ' no '),
       regA('P-SYN-AC4', 'LEADER', ACX.N, 'Division Chief of Training', 'n'),
       regA('P-SYN-AC5', 'LEADER', ACX.blank, 'Division Chief of Training', ''),
       regA('P-SYN-AC6', 'TRAINEE', ACX.tr, '', 'No')]);
ok(['No', 'NO', 'sp', 'N'].every(k => rolesOf(ACX[k]) === ''),
   "a Division row whose ACTIVE reads 'No', 'NO', ' no ' or 'n' grants nothing — got '" +
   ['No', 'NO', 'sp', 'N'].map(k => rolesOf(ACX[k])).join("' / '") + "'");
ok(rolesOf(ACX.tr) === '', "a TRAINEE row whose ACTIVE reads 'No' is not a TRAINEE — got '" + rolesOf(ACX.tr) + "'");
const regNow = loadRegistryV20_1_();
ok(regNow.byEmail[ACX.No].active === false && regNow.byEmail[ACX.blank].active === true,
   "the registry loader reads 'No' as inactive and a blank ACTIVE cell as active (blank unchanged)");
ok(rolesOf(ACX.blank) === 'TRAINING_DIVISION',
   "a blank ACTIVE cell still reads as active, as before — got '" + rolesOf(ACX.blank) + "'");

// F4: the title is compared after the shared Normalise: U+00C2, U+200B-U+200D,
// U+2060 and U+FEFF removed, NBSP a space.
const NX = { c2: 'nz.c2@example.invalid', wj: 'nz.wj@example.invalid', nb: 'nz.nbsp@example.invalid',
             zw: 'nz.zw@example.invalid', bom: 'nz.bom@example.invalid' };
world([reg('P-SYN-NZ1', 'LEADER', 'Synthetic Nz One', NX.c2, '\u00C2Division Chief of Training'),
       reg('P-SYN-NZ2', 'LEADER', 'Synthetic Nz Two', NX.wj, 'Division Chief of Training\u2060'),
       reg('P-SYN-NZ3', 'LEADER', 'Synthetic Nz Three', NX.nb, 'Division\u00A0Chief\u00A0of Training'),
       reg('P-SYN-NZ4', 'LEADER', 'Synthetic Nz Four', NX.zw, '\u200BDivision Chief \u200C\u200Dof Training'),
       reg('P-SYN-NZ5', 'LEADER', 'Synthetic Nz Five', NX.bom, '\uFEFFDivision Chief of Training')]);
['c2', 'wj', 'nb', 'zw', 'bom'].forEach(k => {
  ok(rolesOf(NX[k]) === 'TRAINING_DIVISION',
     "'Division Chief of Training' carrying " + { c2: 'a stray U+00C2', wj: 'a U+2060 word joiner', nb: 'NBSP between words',
     zw: 'U+200B/U+200C/U+200D', bom: 'a leading U+FEFF' }[k] + ' still grants TRAINING_DIVISION — got ' + rolesOf(NX[k]));
});

// ---------------------------------------------------------------- //
section('The gate, per action, against the documented matrix (R2)');
// ---------------------------------------------------------------- //
// R2: MEDICAL_DIRECTOR may WORK QUEUE, RECORD WITNESSED SKILL, ACCEPT AUDIT FLAG,
// READ PROGRAM REPORT and nothing else; COMMAND may READ PROGRAM REPORT.
const DOC = {
  'ADVANCE TRAINEE': ['tco', 'div2'], 'CLOSE TRAINEE': ['tco', 'div2'],
  'WORK QUEUE': ['tco', 'div2', 'md'], 'RECORD WITNESSED SKILL': ['tco', 'div2', 'md'],
  'ACCEPT AUDIT FLAG': ['tco', 'div2', 'md'], 'CHANGE DELIVERY MODE': ['tco', 'div2'],
  'READ PROGRAM REPORT': ['tco', 'div2', 'chief', 'achief', 'md'], 'RUN BACKUP': ['tco', 'div2'],
  'PROTECT RECORD TABS': ['tco', 'div2'], 'DELETE TEST ROWS': []
};
ok(Object.keys(DOC).sort().join() === Object.keys(ACTION_ROLES_V20_2).sort().join(),
   'the matrix below covers every action in ACTION_ROLES_V20_2');
const diffs = [];
['md', 'chief', 'achief', 'tco', 'div2', 'leader', 'progdir', 'exdiv', 'fto', 'stranger'].forEach(k => {
  Object.keys(DOC).forEach(act => {
    world();
    S.ACTIVE = ID[k]; S.EFFECTIVE = ID[k]; S.UI = true;          // a menu click by that person
    const got = requireActorV20_2_(act).ok;
    if (got !== (DOC[act].indexOf(k) >= 0)) diffs.push(k + ' ' + act + ' ' + (got ? 'GRANTED' : 'REFUSED'));
  });
});
ok(diffs.length === 0, '10 identities x ' + Object.keys(DOC).length + ' actions: 0 differences from the documented matrix' +
   (diffs.length ? ' — ' + diffs.join('; ') : ''));

// ---------------------------------------------------------------- //
section('End to end: the Medical Director clicks Go Live in the menu');
// ---------------------------------------------------------------- //
world();
S.ACTIVE = ID.md; S.EFFECTIVE = ID.md; S.UI = true;
const out = String(goLive());
const acc = S.SHEETS[TAB.ACCESS].g.slice(4).filter(r => r && r[0]);
ok(/^REFUSED : CHANGE DELIVERY MODE/.test(out) && S.PROPS[LIVE_FLAG_KEY] === undefined,
   'refused, and the delivery mode is not changed');
// Phase 3b A2: goLive's editor-only guard passes a menu click and logs that grant first (one YES row),
// then the role gate refuses (one NO row). Exactly two rows.
ok(acc.length === 2 && acc[0][2] === 'EDITOR-ONLY ACTION' && acc[0][5] === 'YES' && /^goLive \| /.test(acc[0][9]),
   'two 93 ACCESS LOG rows: first the editor-only guard\'s grant for goLive (AUTHORIZED YES)');
ok(acc.length === 2 && acc[1][2] === 'CHANGE DELIVERY MODE' && acc[1][5] === 'NO' &&
   /held \[MEDICAL_DIRECTOR\]/.test(acc[1][9]),
   'then one denial row, holding MEDICAL_DIRECTOR only');

F.done();
