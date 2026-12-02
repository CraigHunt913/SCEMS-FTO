const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
// SCEMS Portal — phase advance and release from Field Training.
//
//   node test/portal-lifecycle.test.js

const fs = require('fs');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function threw(fn) { try { fn(); return ''; } catch (e) { return String(e.message || e); } }

let PROPS = {}, SHEETS = {}, ACTIVE = '', EFFECTIVE = '', LOGS = [], OPENABLE = {};

function FakeSheet(name, grid) { this.name = name; this.g = grid; }
FakeSheet.prototype.getName = function () { return this.name; };
FakeSheet.prototype.getLastRow = function () { return this.g.length; };
FakeSheet.prototype.getLastColumn = function () {
  return this.g.reduce((w, r) => Math.max(w, (r || []).length), 1);
};
FakeSheet.prototype.appendRow = function (r) { this.g.push(r.slice()); return this; };
FakeSheet.prototype.setFrozenRows = function () { return this; };
FakeSheet.prototype.clear = function () { this.g = []; return this; };
FakeSheet.prototype.getRange = function (r, c, nr, nc) {
  const sh = this, R = r, C = c, NR = nr || 1, NC = nc || 1;
  const api = {
    getValues: function () {
      const o = [];
      for (let i = 0; i < NR; i++) {
        const row = sh.g[R - 1 + i] || [], s = [];
        for (let j = 0; j < NC; j++) s.push(row[C - 1 + j] === undefined ? '' : row[C - 1 + j]);
        o.push(s);
      }
      return o;
    },
    getValue: function () { return (sh.g[R - 1] || [])[C - 1]; },
    setValue: function (v) {
      (sh.g[R - 1] = sh.g[R - 1] || [])[C - 1] = v;
      return api;
    },
    setValues: function (vs) {
      vs.forEach((row, i) => {
        sh.g[R - 1 + i] = sh.g[R - 1 + i] || [];
        row.forEach((v, j) => { sh.g[R - 1 + i][C - 1 + j] = v; });
      });
      return api;
    }
  };
  ['setFontWeight','setFontColor','setBackground','setWrap','setNumberFormat']
    .forEach(m => api[m] = () => api);
  return api;
};

const BOOK = {
  getSheetByName: n => SHEETS[n] || null,
  getId: () => 'STG-BOOK',
  getName: () => 'STG_Sandbox',
  insertSheet: n => (SHEETS[n] = new FakeSheet(n, [[]])),
  getSheets: () => Object.keys(SHEETS).map(n => SHEETS[n])
};

global.SpreadsheetApp = {
  openById: id => {
    if (OPENABLE[id] === undefined) throw new Error('not found');
    return Object.assign(Object.create(BOOK), { getName: () => OPENABLE[id], getId: () => id });
  },
  getUi: () => { throw new Error('no ui'); },
  newDataValidation: () => ({
    requireValueInList: () => ({
      setAllowInvalid: () => ({ setHelpText: () => ({ build: () => ({ list: [] }) }) })
    })
  })
};
global.Session = {
  getActiveUser: () => ({ getEmail: () => ACTIVE }),
  getEffectiveUser: () => ({ getEmail: () => EFFECTIVE }),
  getScriptTimeZone: () => 'America/New_York'
};
global.PropertiesService = {
  getScriptProperties: () => ({
    getProperty: k => (PROPS[k] === undefined ? null : PROPS[k]),
    setProperty: (k, v) => { PROPS[k] = v; },
    deleteProperty: k => { delete PROPS[k]; }
  })
};
global.Utilities = { formatDate: () => '2026-08-29 0100' };
global.Logger = { log: m => LOGS.push(String(m)) };
global.HtmlService = {
  createTemplateFromFile: () => ({
    evaluate: () => ({
      setTitle: function () { return this; },
      addMetaTag: function () { return this; },
      setXFrameOptionsMode: function () { return this; }
    })
  }),
  XFrameOptionsMode: { DEFAULT: 'DEFAULT' }
};

let FORMS = {};
function FakeItem(title, choices) {
  this.title = title; this.type = 'LIST'; this.choices = choices || [];
}
FakeItem.prototype.getTitle = function () { return this.title; };
FakeItem.prototype.getType = function () { return this.type; };
FakeItem.prototype.asListItem = function () {
  const it = this;
  return {
    getChoices: () => it.choices.map(c => ({ getValue: () => c })),
    setChoiceValues: function (vals) { it.choices = (vals || []).slice(); return this; }
  };
};
function FakeForm(id, items) { this.id = id; this.items = items; }
FakeForm.prototype.getItems = function (type) {
  if (type === 'LIST') return this.items.filter(i => i.type === 'LIST');
  return this.items.slice();
};
global.FormApp = {
  ItemType: { LIST: 'LIST' },
  openById: id => {
    if (!FORMS[id]) throw new Error('no form');
    return FORMS[id];
  }
};

const ROOT = fs.existsSync('/workspace/portal/00_Config.gs') ? '/workspace' : SCEMS_REPO_ROOT_ + '';
eval(['00_Config','01_Start','10_Identity','20_Data','30_WebApp','40_Forms','50_Production',
  '60_History','70_Backfill','80_Import','85_Merge','87_Settle','88_Report','90_Staging','91_Record','92_Lifecycle','93_Acknowledge',
  '94_Assign','95_Unprocessed','96_Roster','97_Rename','98_Retire','99_AddFto','99_AddTrainee']
  .map(f => fs.readFileSync(ROOT + '/portal/' + f + '.gs', 'utf8')).join('\n'));

function pad() {
  const g = [];
  for (let i = 0; i < PORTAL.HEADER_ROW - 1; i++) g.push([]);
  return g;
}

function seed() {
  PROPS = {};
  SHEETS = {};
  LOGS = [];
  FORMS = {};
  ACTIVE = 'chief@example.org';
  EFFECTIVE = ACTIVE;
  PEOPLE_CACHE_V1 = null;
  try { forgetTabsV1_(); } catch (e) {}

  const masterG = pad();
  masterG.push(['TRAINEE','EMPLOYEE ID','LEVEL','ENTRY PROFILE','ASSIGNED FTO',
    'START DATE','CURRENT PHASE','SET STATUS','TRAINEE EMAIL','PHASE START DATE','SHIFT']);
  masterG.push(['Jamie Rivers','1','Paramedic','A','Dana Whitlock','',
    'Phase 2','Active','jamie.rivers@example.org','','A']);
  masterG.push(['Priya Okafor','2','Advanced EMT','B','Marcus Vane','',
    'Phase 4','Active','priya.okafor@example.org','','B']);
  SHEETS['01 TRAINEE MASTER'] = new FakeSheet('01 TRAINEE MASTER', masterG);

  const rosterG = pad();
  rosterG.push(['FTO','EMAIL','LEVEL','ACTIVE']);
  rosterG.push(['Dana Whitlock','dana.whitlock@example.org','Paramedic','Yes']);
  rosterG.push(['Marcus Vane','marcus.vane@example.org','Paramedic','Yes']);
  SHEETS['22 FTO ROSTER'] = new FakeSheet('22 FTO ROSTER', rosterG);

  const queueG = pad();
  queueG.push(['READY DATE','TRAINEE','SKILL ID','DOMAIN','SKILL','EVIDENCE SUMMARY','DECISION',
    'DECIDED BY','DECISION DATE','EXPIRATION','RATIONALE','RECORD STATUS','LAST EVIDENCE DATE','REQUEST ID']);
  queueG.push(['','Jamie Rivers','SK-1','','IV','','','','','','','OPEN','','QR-1']);
  queueG.push(['','Priya Okafor','SK-2','','Vascular','','','','','','','OPEN','','QR-2']);
  SHEETS[PORTAL.TAB.QUEUE] = new FakeSheet(PORTAL.TAB.QUEUE, queueG);

  const skillsG = pad();
  skillsG.push(['TRAINEE','SKILL','STAGE','LAST DATE','LAST FTO','LEVEL','READINESS','SIGN-OFF',
    'DOMAIN','SKILL ID','SUCCESSFUL REPS','INDEPENDENT REPS','DISTINCT DATES','DISTINCT FTOS']);
  skillsG.push(['Jamie Rivers','IV access','I','','','Paramedic','SIGNED OFF','SIGNED OFF','','SK-1',5,3,3,2]);
  skillsG.push(['Priya Okafor','Vascular access','I','','','Advanced EMT','SIGNED OFF','SIGNED OFF','','SK-7',8,5,5,3]);
  skillsG.push(['Priya Okafor','Airway','A','','','Advanced EMT','IN PROGRESS','','','SK-8',1,0,1,1]);
  SHEETS[PORTAL.TAB.SKILLS] = new FakeSheet(PORTAL.TAB.SKILLS, skillsG);

  SHEETS['PORTAL AUDIT'] = new FakeSheet('PORTAL AUDIT', [['WHEN','WHAT','WHO','DETAIL','VERSION']]);

  PORTAL_FORMS.filter(f => !f.retired).forEach(f => {
    FORMS[f.id] = new FakeForm(f.id, [
      new FakeItem('Trainee', ['Jamie Rivers', 'Priya Okafor']),
      new FakeItem('FTO name', ['Dana Whitlock', 'Marcus Vane'])
    ]);
  });

  PROPS[PORTAL.PROPERTY_TARGET] = 'STG-BOOK';
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;
  PROPS['PORTAL_DIVISION_EMAILS'] = 'chief@example.org';
  OPENABLE = { 'STG-BOOK': 'STG_Sandbox' };
}

section('Phase helpers');
{
  ok(nextPhaseV1_('Phase 1') === 'Phase 2', 'Phase 1 → 2');
  ok(nextPhaseV1_('Phase 3') === 'Phase 4', 'Phase 3 → 4');
  ok(nextPhaseV1_('Phase 4') === '', 'Phase 4 has no next');
  ok(phaseIndexV1_('Phase 2') === 1, 'phase index');
}

section('Advance phase');
{
  seed();
  const err = threw(() => advanceTraineePhaseV1('Jamie Rivers', 'short'));
  ok(/why|reason|Type/i.test(err), 'refuses a thin reason');

  const r = advanceTraineePhaseV1('Jamie Rivers',
    'Phase requirements met and FTO handover accepted.');
  ok(r.ok && r.to === 'Phase 3', 'advances Phase 2 → Phase 3');
  const jamie = traineesV1_().filter(t => t.name === 'Jamie Rivers')[0];
  ok(jamie.phase === 'Phase 3', 'master CURRENT PHASE is Phase 3');
  ok(jamie.phaseStart instanceof Date, 'PHASE START DATE stamped');

  const err4 = threw(() => advanceTraineePhaseV1('Priya Okafor',
    'Trying to go past Phase 4 somehow here.'));
  ok(/Phase 4|governance|Release/i.test(err4), 'refuses advancing past Phase 4');
}

section('Clearance gate');
{
  seed();
  const a = clearanceAssessmentV1_(traineesV1_().filter(t => t.name === 'Priya Okafor')[0]);
  ok(a.phase4, 'Priya is Phase 4');
  ok(!a.canClear, 'not clearable while a skill is open');
  ok(a.gaps.some(g => /Airway|not signed|IN PROGRESS/i.test(g)), 'gaps name the open skill');

  ok(/not ready|Airway|skills/i.test(
    threw(() => releaseTraineeV1('Priya Okafor',
      'Trying to clear with open skills on purpose here.'))),
    'server refuses Clear for the truck when skills remain');
}

section('Release captures who when why');
{
  seed();
  // Sign off the open skill so clearance is honest.
  const sk = SHEETS[PORTAL.TAB.SKILLS];
  const row = sk.g.find(r => r[0] === 'Priya Okafor' && r[1] === 'Airway');
  if (row) { row[6] = 'SIGNED OFF'; row[7] = 'SIGNED OFF'; }
  forgetTabsV1_();
  // Cancel her open queue row too
  const qSheet = SHEETS[PORTAL.TAB.QUEUE];
  qSheet.g.forEach(r => { if (r[1] === 'Priya Okafor') r[11] = 'RECORDED'; });
  forgetTabsV1_();

  ok(clearanceAssessmentV1_(traineesV1_().filter(t => t.name === 'Priya Okafor')[0]).canClear,
     'clearable once skills and queue are done');

  // portal-2.12.0 (B-02, owner decision D-2 "Just paramedics"): the two keys
  // are for a Paramedic in Phase 4 only. An Advanced EMT in Phase 4 is
  // released on the Training Division key alone. This used to assert that
  // Priya's release was refused without a Medical Director key.
  const p4 = new Date(); p4.setDate(p4.getDate() - 20); p4.setHours(0, 0, 0, 0);
  const m = SHEETS['01 TRAINEE MASTER'].g.find(r => r[0] === 'Priya Okafor');
  m[9] = p4;
  const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
  const decG = pad();
  decG.push(['TIMESTAMP','FILED BY','ROLE','TRAINEE','ITEM TYPE','DECISION','RATIONALE','EFFECTIVE DATE','PHASE AT DECISION']);
  decG.push([day(3),'Chief Example','Division Chief of Training','Priya Okafor','Advancement review','Released','synthetic','','Phase 4']);
  SHEETS['16 DECISIONS RAW'] = new FakeSheet('16 DECISIONS RAW', decG);
  forgetTabsV1_();
  const priyaDual = dualAuthForV1_(traineesV1_().filter(t => t.name === 'Priya Okafor')[0]);
  ok(priyaDual.required === false,
     'an Advanced EMT in Phase 4 needs no Medical Director key: only the Division key is on file (D-2)');

  const before = traineesV1_().filter(t => !t.closed).length;
  const r = releaseTraineeV1('Priya Okafor',
    'Program complete. Cleared for independent Advanced EMT duty.');
  ok(r.ok, 'release succeeds');
  const priya = traineesV1_().filter(t => t.name === 'Priya Okafor')[0];
  ok(priya && priya.closed, 'marked closed on the master');
  ok(/Cleared \/ Independent|Closed \/ Released/i.test(priya.status), 'status is Cleared / Independent');
  ok(traineesV1_().filter(t => !t.closed).length === before - 1,
     'active count drops by one');

  const log = SHEETS['PORTAL RELEASE LOG'] || SHEETS['17 TRAINEE ARCHIVE'];
  ok(!!log, 'archive / release log exists');
  const blob = JSON.stringify(log.g);
  ok(/Priya Okafor/.test(blob) && /Cleared for independent/.test(blob),
     'archive holds name and reason');
  ok(/chief@example\.org/.test(blob), 'archive holds who released');

  const qTab = readTabV1_(PORTAL.TAB.QUEUE);
  const priyaQ = qTab.rows.filter(row => String(row[qTab.col['TRAINEE']]) === 'Priya Okafor')[0];
  ok(priyaQ && !/^OPEN$/i.test(String(priyaQ[qTab.col['RECORD STATUS']] || '')),
     'her skill queue is no longer OPEN');

  const evalForm = FORMS[formByKeyV1_('FTO_EVAL').id];
  const choices = evalForm.items.find(i => i.title === 'Trainee').choices;
  ok(choices.indexOf('Priya Okafor') < 0, 'form Trainee list drops released person');
  ok(choices.indexOf('Jamie Rivers') >= 0, 'still lists active trainees');
}

section('Close training (no truck clearance)');
{
  seed();
  const before = traineesV1_().filter(t => !t.closed).length;
  const r = closeTraineeV1('Jamie Rivers',
    'Left the program — stop Monday cards and form lists.');
  ok(r.ok, 'close succeeds without Phase 4 gate');
  const jamie = traineesV1_().filter(t => t.name === 'Jamie Rivers')[0];
  ok(jamie && jamie.closed, 'marked closed on the master');
  ok(/Closed \/ Released/i.test(jamie.status), 'status is Closed / Released');
  ok(traineesV1_().filter(t => !t.closed).length === before - 1,
     'active count drops by one');
  ok(/already cleared|already closed/i.test(
    threw(() => closeTraineeV1('Jamie Rivers', 'Enough characters here again.'))),
     'second close refuses');
}

section('Stale screens: the page sends what it showed (interface addition C)');
{
  const STALE_PHASE = /is not the phase you were looking at\. Nothing was written\./;
  const STALE_STATUS = /is not the status you were looking at\. Nothing was written\./;
  const audits = what => SHEETS['PORTAL AUDIT'].g.filter(r => r[1] === what).length;
  const grid = n => JSON.stringify(SHEETS[n] ? SHEETS[n].g : null);
  const WHY = 'Phase requirements met and FTO handover accepted.';

  // A double advance from a stale screen advances once.
  seed();
  const first = advanceTraineePhaseV1('Jamie Rivers', WHY, 'Phase 2');
  ok(first.ok && first.to === 'Phase 3', 'the screen showed Phase 2 and the master says Phase 2: advanced to Phase 3');
  const masterAfterFirst = grid('01 TRAINEE MASTER');
  const err = threw(() => advanceTraineePhaseV1('Jamie Rivers', WHY, 'Phase 2'));
  ok(STALE_PHASE.test(err), 'pressing Advance again on the same stale screen is refused (' + err.slice(0, 120) + ')');
  ok(/Phase 3/.test(err) && /Phase 2/.test(err), 'and the refusal says what the master holds now and what the screen showed');
  ok(grid('01 TRAINEE MASTER') === masterAfterFirst, 'nothing was written: Jamie is still in Phase 3, PHASE START DATE unchanged');
  ok(traineesV1_().filter(t => t.name === 'Jamie Rivers')[0].phase === 'Phase 3', 'advanced once, not twice');
  ok(audits('PHASE ADVANCED') === 1, 'one PHASE ADVANCED audit row, not two');

  // The expected phase is compared normalised, like every name in the portal.
  seed();
  ok(advanceTraineePhaseV1('Jamie Rivers', WHY, '  phase   2 ').to === 'Phase 3', 'case and spacing in the expected phase do not matter');

  // An older page sends nothing: behaviour is unchanged.
  seed();
  ok(advanceTraineePhaseV1('Jamie Rivers', WHY).to === 'Phase 3' &&
     advanceTraineePhaseV1('Jamie Rivers', WHY).to === 'Phase 4', 'without the expected phase, two advances still advance twice');
  seed();
  ok(advanceTraineePhaseV1('Jamie Rivers', WHY, null).to === 'Phase 3', 'null is treated as not sent');

  // Release: the status changed after the screen was loaded.
  seed();
  const sk = SHEETS[PORTAL.TAB.SKILLS];
  const sRow = sk.g.find(r => r[0] === 'Priya Okafor' && r[1] === 'Airway');
  sRow[6] = 'SIGNED OFF'; sRow[7] = 'SIGNED OFF';
  SHEETS[PORTAL.TAB.QUEUE].g.forEach(r => { if (r[1] === 'Priya Okafor') r[11] = 'RECORDED'; });
  const pm = SHEETS['01 TRAINEE MASTER'].g.find(r => r[0] === 'Priya Okafor');
  pm[7] = 'On hold';
  forgetTabsV1_(); PEOPLE_CACHE_V1 = null;
  const masterBefore = grid('01 TRAINEE MASTER');
  const relErr = threw(() => releaseTraineeV1('Priya Okafor', 'Program complete. Cleared for independent duty.', 'Active'));
  ok(STALE_STATUS.test(relErr), 'a release from a screen that showed Active, when the master now says On hold, is refused (' +
     relErr.slice(0, 120) + ')');
  ok(/On hold/.test(relErr) && /Active/.test(relErr), 'and the refusal says what the master holds now and what the screen showed');
  ok(grid('01 TRAINEE MASTER') === masterBefore && !SHEETS['PORTAL RELEASE LOG'] && !SHEETS['17 TRAINEE ARCHIVE'] &&
     audits('TRAINEE CLEARED') === 0, 'nothing was written: no status change, no archive row, no audit row');
  const relOk = releaseTraineeV1('Priya Okafor', 'Program complete. Cleared for independent duty.', 'On hold');
  ok(relOk.ok, 'with the status the master holds, the same release goes through');

  // Close: a double close from a stale screen.
  seed();
  const c1 = closeTraineeV1('Jamie Rivers', 'Left the program, stop Monday cards.', 'Active');
  ok(c1.ok, 'the screen showed Active and the master says Active: closed');
  const masterAfterClose = grid('01 TRAINEE MASTER'), logAfterClose = grid('PORTAL RELEASE LOG');
  const c2 = threw(() => closeTraineeV1('Jamie Rivers', 'Left the program, stop Monday cards.', 'Active'));
  ok(STALE_STATUS.test(c2) && /Closed \/ Released/.test(c2), 'closing again from the same stale screen is refused as stale (' +
     c2.slice(0, 120) + ')');
  ok(grid('01 TRAINEE MASTER') === masterAfterClose && grid('PORTAL RELEASE LOG') === logAfterClose &&
     audits('TRAINEE CLOSED') === 1, 'nothing was written the second time');
  seed();
  ok(closeTraineeV1('Jamie Rivers', 'Left the program, stop Monday cards.').ok &&
     /already cleared|already closed/i.test(threw(() => closeTraineeV1('Jamie Rivers', 'Left the program again.'))),
     'without the expected status, close behaves as before');
}

section('Gates');
{
  seed();
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_PRODUCTION;
  ok(/read only|PRODUCTION|cannot|refus/i.test(
    threw(() => advanceTraineePhaseV1('Jamie Rivers', 'Enough characters here.'))),
    'PRODUCTION cannot advance');

  seed();
  ACTIVE = 'dana.whitlock@example.org';
  EFFECTIVE = ACTIVE;
  ok(/Training Division|Division/i.test(
    threw(() => releaseTraineeV1('Priya Okafor', 'Enough characters here.'))),
    'FTO cannot release');
}

section('UI surface');
{
  const page = fs.readFileSync(ROOT + '/portal/Index.html', 'utf8');
  ok(/Advance to/.test(page) && /advanceTraineePhaseV1/.test(page),
     'person sheet can advance');
  ok(/not ready for the truck|Clear .+ for the truck|independent partner/i.test(page) && /releaseTraineeV1/.test(page),
     'person sheet can release');
  ok(/End training|closeTraineeV1|Closed \/ Released/i.test(page),
     'person sheet can end training / close');
  ok(/Ready for the truck/.test(page), 'Decide surfaces truck clearance');
  ok(/clearance|\.gaps|Not ready for the truck yet/i.test(page),
     'person sheet names clearance gaps when Phase 4 is incomplete');
  ok(/File tonight/.test(page) && /rank\[a\.urgency\]|urgency === 'due'|urgency==='due'/.test(page),
     'Tonight leads with File tonight only when overdue');
  ok(!/due:\s*0[\s,]/.test(page) || /due:\s*1/.test(page),
     'urgency sort does not use due:0 (falsy || fallback demotes overdue)');
  ok(/Bring someone on/.test(page) && /openAddTrainee|menu-row/.test(page),
     'enroll is on Menu, not competing with Decide');
  ok(/createCoachingV1/.test(page) && /File coaching/.test(page),
     'Tonight can file a coaching note');
  ok(/assignFtoV1/.test(page) && /Save assignment/.test(page),
     'Division person sheet can assign who trains whom');
  ok(/permanent sign-off log|Recorded\. Permanent|Approve writes the sign-off log/i.test(page) ||
     /Straight onto the permanent sign-off log/.test(page),
     'sign-off copy says the decision is permanent');
  ok(/Lifecycle/.test(page), 'lifecycle section is named');
  ok(!/One decision|Friction belongs here|Evidence met the bar/i.test(page),
     'Division desk avoids AI-sounding marketing lines');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
