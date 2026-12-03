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
// Now only a Training Division title ('Division Chief of Training',
// 'Training Division') on an ACTIVE row adds TRAINING_DIVISION, and never to
// an actor that already holds MEDICAL_DIRECTOR or COMMAND from CONFIG.
//
// The leadership addresses are read from CONFIG at run time and never printed.
// Every other person is synthetic (@staging.invalid). Nothing is sent.
//   node test/tracker-access-roles.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, prodTab } = F;
F.install();
eval(F.code());

const ID = {
  tco: String(CONFIG.TCO_EMAIL).toLowerCase(), chief: String(CONFIG.CHIEF_EMAIL).toLowerCase(),
  achief: String(CONFIG.ACHIEF_EMAIL).toLowerCase(), md: String(CONFIG.MD_EMAIL).toLowerCase(),
  div2: 'second.division@staging.invalid', leader: 'some.leader@staging.invalid',
  progdir: 'program.title@staging.invalid', exdiv: 'former.division@staging.invalid',
  fto: 'fto.syn@staging.invalid', stranger: 'stranger@staging.invalid'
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
world([reg('P-CH-ALT', 'LEADER', 'Synthetic Chief Alt', ID.chief, 'Training Division')]);
ok(rolesOf(ID.chief) === 'COMMAND',
   'a Division title on the Chief\'s registry row does not add TRAINING_DIVISION — got ' + rolesOf(ID.chief));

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
ok(acc.length === 1 && acc[0][2] === 'CHANGE DELIVERY MODE' && acc[0][5] === 'NO' &&
   /held \[MEDICAL_DIRECTOR\]/.test(acc[0][9]),
   'one 93 ACCESS LOG denial row, holding MEDICAL_DIRECTOR only');

F.done();
