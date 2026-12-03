const SCEMS_REPO_ROOT_ = require('path').resolve(__dirname, '..');
// SCEMS Portal — adding a trainee to Field Training and linking existing forms.
//
// Claim: Training Division can put a new person on 01 TRAINEE MASTER from
// Field Training, and the registered Google Forms' Trainee dropdowns pick them up
// without creating a new form.
//
//   node test/portal-add-trainee.test.js

const fs = require('fs');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function threw(fn) { try { fn(); return ''; } catch (e) { return String(e.message || e); } }

let PROPS = {}, SHEETS = {}, ACTIVE = '', EFFECTIVE = '', LOGS = [];

function FakeSheet(name, grid) { this.name = name; this.g = grid; }
FakeSheet.prototype.getName = function () { return this.name; };
FakeSheet.prototype.getLastRow = function () { return this.g.length; };
FakeSheet.prototype.getLastColumn = function () {
  return this.g.reduce((w, r) => Math.max(w, (r || []).length), 1);
};
FakeSheet.prototype.appendRow = function (r) { this.g.push(r.slice()); return this; };
FakeSheet.prototype.setFrozenRows = function () { return this; };
FakeSheet.prototype.deleteRow = function (n) { this.g.splice(n - 1, 1); return this; };
FakeSheet.prototype.clear = function () { this.g = []; return this; };
FakeSheet.prototype.setValidation = function (col, allowed, type, a1) {
  this.validate = this.validate || {};
  this.validate[col] = { allowed: allowed, type: type || 'VALUE_IN_LIST', a1: a1 || '' };
  return this;
};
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
    getDataValidation: function () {
      const v = sh.validate && sh.validate[C];
      if (!v) return null;
      return {
        getCriteriaType: () => v.type,
        getCriteriaValues: () => [v.allowed()]
      };
    },
    setValue: function (v) {
      const rule = sh.validate && sh.validate[C];
      if (rule && String(v) !== '' && rule.allowed().indexOf(String(v)) < 0) {
        throw new Error('The data you entered in cell ' +
          String.fromCharCode(64 + C) + R +
          ' violates the data validation rules set on this cell.');
      }
      (sh.g[R - 1] = sh.g[R - 1] || [])[C - 1] = v;
      return api;
    },
    setValues: function (vs) {
      vs.forEach((row, i) => {
        sh.g[R - 1 + i] = sh.g[R - 1 + i] || [];
        row.forEach((v, j) => { sh.g[R - 1 + i][C - 1 + j] = v; });
      });
      return api;
    },
    setDataValidation: function (rule) {
      sh.validate = sh.validate || {};
      if (!rule) { delete sh.validate[C]; return api; }
      sh.validate[C] = {
        allowed: () => rule.list.filter(x => x !== ''),
        type: rule.type, a1: ''
      };
      return api;
    }
  };
  ['setFontWeight','setFontColor','setBackground','setWrap','setNumberFormat']
    .forEach(m => api[m] = () => api);
  return api;
};

const NEW_DV = function () {
  const rule = { type: '', list: [], allowInvalid: true, help: '' };
  const api = {
    requireValueInList: function (list) { rule.type = 'VALUE_IN_LIST'; rule.list = list.slice(); return api; },
    setAllowInvalid: function (v) { rule.allowInvalid = v; return api; },
    setHelpText: function (t) { rule.help = t; return api; },
    build: function () { return rule; }
  };
  return api;
};

let OPENABLE = {};
const BOOK = {
  getSheetByName: n => SHEETS[n] || null,
  getId: () => 'STG-BOOK',
  getName: () => 'STG_Sandbox',
  getUrl: () => 'https://example/stg',
  insertSheet: n => (SHEETS[n] = new FakeSheet(n, [[]])),
  getSheets: () => Object.keys(SHEETS).map(n => SHEETS[n])
};

global.SpreadsheetApp = {
  openById: id => {
    if (OPENABLE[id] === undefined) throw new Error('No item with the given ID could be found');
    return Object.assign(Object.create(BOOK), { getName: () => OPENABLE[id], getId: () => id });
  },
  create: () => BOOK,
  getUi: () => { throw new Error('no ui'); },
  newDataValidation: NEW_DV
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
global.Utilities = { formatDate: () => '2026-08-28 1200' };
global.Logger = { log: m => LOGS.push(String(m)) };
global.HtmlService = {
  createTemplateFromFile: () => ({
    evaluate: () => ({
      setTitle: function () { return this; },
      addMetaTag: function () { return this; },
      setXFrameOptionsMode: function () { return this; }
    })
  }),
  XFrameOptionsMode: { DEFAULT: 'DEFAULT', ALLOWALL: 'ALLOWALL' }
};

let FORM_READS = 0, FORMS = {};

function FakeItem(entryId, title, type, choices) {
  this.entryId = entryId;
  this.title = title;
  this.type = type;
  this.choices = choices || [];
}
FakeItem.prototype.getTitle = function () { return this.title; };
FakeItem.prototype.getType = function () { return this.type; };
FakeItem.prototype.asListItem = function () {
  const it = this;
  return {
    getChoices: () => (it.choices || []).map(c => ({ getValue: () => c })),
    setChoiceValues: function (vals) { it.choices = (vals || []).slice(); return this; },
    createResponse: v => {
      if ((it.choices || []).indexOf(String(v)) < 0) throw new Error('Invalid choice: ' + v);
      return { item: it, value: String(v) };
    }
  };
};
FakeItem.prototype.asTextItem = function () {
  const it = this;
  return { createResponse: v => ({ item: it, value: String(v) }) };
};

function FakeForm(id, items) {
  this.id = id;
  this.items = items;
}
FakeForm.prototype.getPublishedUrl = function () {
  return 'https://forms.example/e/' + this.id + '/viewform';
};
FakeForm.prototype.getItems = function (type) {
  if (type === 'LIST' || (global.FormApp.ItemType && type === global.FormApp.ItemType.LIST)) {
    return this.items.filter(i => i.type === 'LIST');
  }
  return this.items.slice();
};
FakeForm.prototype.createResponse = function () {
  const form = this, parts = [];
  const resp = {
    withItemResponse: function (r) { parts.push(r); return resp; },
    toPrefilledUrl: function () {
      return form.getPublishedUrl() + '?' +
        parts.map(p => p.item.entryId + '=' + encodeURIComponent(p.value)).join('&');
    }
  };
  return resp;
};

global.FormApp = {
  ItemType: { LIST: 'LIST' },
  openById: id => {
    FORM_READS++;
    if (!FORMS[id]) throw new Error('No item with the given ID could be found');
    return FORMS[id];
  }
};

const ROOT = fs.existsSync('/workspace/portal/00_Config.gs')
  ? '/workspace'
  : SCEMS_REPO_ROOT_ + '';

eval(['00_Config','01_Start','10_Identity','20_Data','30_WebApp','40_Forms','50_Production',
  '60_History','70_Backfill','80_Import','85_Merge','87_Settle','88_Report','90_Staging','91_Record','92_Lifecycle','93_Acknowledge','94_Assign',
  '95_Unprocessed','96_Roster','97_Rename','98_Retire','99_AddFto','99_AddTrainee']
  .map(f => fs.readFileSync(ROOT + '/portal/' + f + '.gs', 'utf8'))
  .join('\n'));

function seed() {
  PROPS = {};
  SHEETS = {};
  LOGS = [];
  FORMS = {};
  FORM_READS = 0;
  ACTIVE = 'chief@example.org';
  EFFECTIVE = 'chief@example.org';
  PEOPLE_CACHE_V1 = null;
  try { forgetTabsV1_(); } catch (e) {}

  const masterHeaders = ['TRAINEE','EMPLOYEE ID','LEVEL','ENTRY PROFILE','ASSIGNED FTO',
    'START DATE','CURRENT PHASE','SET STATUS','TRAINEE EMAIL','PHASE START DATE','SHIFT'];
  // PORTAL.HEADER_ROW is 4 — rows 1–3 are banner/legend, row 4 headers, 5+ data.
  const pad = () => { const g = []; for (let i = 0; i < PORTAL.HEADER_ROW - 1; i++) g.push([]); return g; };

  const masterG = pad();
  masterG.push(masterHeaders);
  masterG.push(['Jamie Rivers','STG-01','Paramedic','A','Dana Whitlock','','Phase 2','Active',
    'jamie.rivers@example.org','','A']);
  SHEETS['01 TRAINEE MASTER'] = new FakeSheet('01 TRAINEE MASTER', masterG);

  const rosterG = pad();
  rosterG.push(['FTO','EMAIL','LEVEL','ACTIVE']);
  rosterG.push(['Dana Whitlock','dana.whitlock@example.org','Paramedic','Yes']);
  rosterG.push(['Marcus Vane','marcus.vane@example.org','Paramedic','Yes']);
  SHEETS['22 FTO ROSTER'] = new FakeSheet('22 FTO ROSTER', rosterG);

  SHEETS['PORTAL AUDIT'] = new FakeSheet('PORTAL AUDIT', [
    ['WHEN','WHAT','WHO','DETAIL','VERSION']
  ]);

  SHEETS['01 TRAINEE MASTER'].setValidation(5, () => ['Dana Whitlock', 'Marcus Vane']);

  PORTAL_FORMS.filter(f => !f.retired).forEach(f => {
    const items = [
      new FakeItem('e1', 'Trainee', 'LIST', ['Jamie Rivers']),
      new FakeItem('e2', 'FTO name', 'LIST', ['Dana Whitlock'])
    ];
    if (f.key === 'HANDOVER') {
      items.push(new FakeItem('e3', 'Trainee you are covering', 'LIST', ['Jamie Rivers']));
    }
    FORMS[f.id] = new FakeForm(f.id, items);
  });

  PROPS[PORTAL.PROPERTY_TARGET] = 'STG-BOOK';
  PROPS['PORTAL_STAGING_SPREADSHEET_ID'] = 'STG-BOOK';   // the remembered sandbox (setUpStaging sets this)
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_STAGING;
  PROPS['PORTAL_DIVISION_EMAILS'] = 'chief@example.org';
  PROPS['PORTAL_FORM_LINKS'] = 'OFF';
  OPENABLE = { 'STG-BOOK': 'STG_Sandbox' };
}

section('Parsing a new trainee');
{
  const a = parseAddTraineeRequestV1_(
    'Casey Holt, casey.holt@example.org, EMT, Phase 1, Dana Whitlock, A');
  ok(a && a.name === 'Casey Holt', 'reads the name');
  ok(a.email === 'casey.holt@example.org', 'reads the email');
  ok(a.level === 'EMT', 'canonicalizes EMT');
  ok(a.phase === 'Phase 1', 'reads the phase');
  ok(a.fto === 'Dana Whitlock', 'reads the FTO');
  ok(a.entry === 'A', 'reads the entry letter');

  const b = parseAddTraineeRequestV1_({
    name: 'Casey Holt', email: 'casey@example.org', level: 'aemt', phase: '2'
  });
  ok(b.level === 'Advanced EMT', 'web payload aemt → Advanced EMT');
  ok(b.phase === 'Phase 2', 'web payload phase 2 → Phase 2');
}

section('Plan refuses bad inputs');
{
  seed();
  PROPS[PORTAL_ADD_TRAINEE_PROPERTY] = 'Jamie Rivers, jamie2@example.org, EMT';
  const p = addTraineePlanV1_();
  ok(p.already.length === 1, 'refuses a name already on the master');
  ok(!p.add.length, 'adds nobody when they already exist');

  PROPS[PORTAL_ADD_TRAINEE_PROPERTY] =
    'Casey Holt, jamie.rivers@example.org, EMT';
  const p2 = addTraineePlanV1_();
  ok(p2.clash.length === 1, 'refuses an email that already belongs to someone');

  PROPS[PORTAL_ADD_TRAINEE_PROPERTY] =
    'Casey Holt, casey@example.org, EMT, Phase 1, Nobody Here';
  const p3 = addTraineePlanV1_();
  ok(p3.badFto.length === 1, 'refuses an FTO not on the active roster');

  PROPS[PORTAL_ADD_TRAINEE_PROPERTY] = 'Casey Holt, EMT';
  const p4 = addTraineePlanV1_();
  ok(p4.incomplete.length === 1, 'refuses a row with no email');
}

section('In STAGING, Add writes the sandbox master and never opens the production forms (D1)');
{
  seed();
  PROPS[PORTAL_ADD_TRAINEE_PROPERTY] =
    'Casey Holt, casey.holt@example.org, EMT, Phase 1, Dana Whitlock, A';
  const before = SHEETS['01 TRAINEE MASTER'].g.length;
  const formsBefore = JSON.stringify(FORMS);
  FORM_READS = 0;
  const msg = String(addTrainee());
  ok(SHEETS['01 TRAINEE MASTER'].g.length === before + 1, 'one new sandbox master row');
  ok(FORM_READS === 0, 'no registered (production) form was opened');
  ok(JSON.stringify(FORMS) === formsBefore, 'and no form dropdown changed');
  ok(!/EXISTING FORMS UPDATED/.test(msg), 'and the report does not claim the forms were updated');
}

section('In LIVE, Add writes the master and refreshes existing forms');
{
  seed();
  // LIVE against the real tracker. The book here is not the remembered sandbox.
  // (This section ran in STAGING before portal-2.12.0; STAGING rewriting the
  // production forms was defect D1, so it now runs where that write belongs.)
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;
  delete PROPS['PORTAL_STAGING_SPREADSHEET_ID'];
  PROPS[PORTAL_ADD_TRAINEE_PROPERTY] =
    'Casey Holt, casey.holt@example.org, EMT, Phase 1, Dana Whitlock, A';
  const before = SHEETS['01 TRAINEE MASTER'].g.length;
  const msg = String(addTrainee());
  ok(/Casey Holt/.test(msg), 'report names the person added');
  ok(/EXISTING FORMS UPDATED|registered form/i.test(msg),
     'report says existing forms were updated');
  ok(SHEETS['01 TRAINEE MASTER'].g.length === before + 1, 'one new master row');

  const last = SHEETS['01 TRAINEE MASTER'].g[SHEETS['01 TRAINEE MASTER'].g.length - 1];
  ok(last[0] === 'Casey Holt', 'name is in TRAINEE');
  ok(String(last[2]) === 'EMT', 'level is EMT');
  ok(String(last[4]) === 'Dana Whitlock', 'FTO assigned');
  ok(String(last[6]) === 'Phase 1', 'phase is Phase 1');
  ok(String(last[7]) === 'Active', 'status Active');
  ok(String(last[8]) === 'casey.holt@example.org', 'email on the master');

  const evalForm = FORMS[formByKeyV1_('FTO_EVAL').id];
  const traineeItem = evalForm.items.find(i => i.title === 'Trainee');
  ok(traineeItem.choices.indexOf('Casey Holt') >= 0,
     'End-of-shift evaluation Trainee list includes Casey');
  ok(traineeItem.choices.indexOf('Jamie Rivers') >= 0,
     'and still includes people who were already there');

  const skills = FORMS[formByKeyV1_('SKILLS_EMT').id];
  const skTrainee = skills.items.find(i => i.title === 'Trainee');
  ok(skTrainee.choices.indexOf('Casey Holt') >= 0,
     'EMT skills log Trainee list includes Casey (level-scoped)');
  const pmd = FORMS[formByKeyV1_('SKILLS_PMD').id];
  const pmdTrainee = pmd.items.find(i => i.title === 'Trainee');
  ok(pmdTrainee.choices.indexOf('Casey Holt') < 0,
     'Paramedic skills log does not list an EMT trainee');
  ok(pmdTrainee.choices.indexOf('Jamie Rivers') >= 0,
     'Paramedic skills log still lists the paramedic');
}

section('Web addTraineeV1 is Division-only and writable-mode only');
{
  seed();
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_PRODUCTION;
  let err = threw(() => addTraineeV1({
    name: 'Casey Holt', email: 'casey@example.org', level: 'EMT'
  }));
  ok(/read only|PRODUCTION|cannot|refus/i.test(err),
     'PRODUCTION refuses the web add');

  seed();
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;
  ACTIVE = 'dana.whitlock@example.org';
  EFFECTIVE = ACTIVE;
  err = threw(() => addTraineeV1({
    name: 'Casey Holt', email: 'casey@example.org', level: 'EMT'
  }));
  ok(/Training Division|Division/i.test(err),
     'an FTO cannot add a trainee from Field Training');

  seed();
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;
  ACTIVE = 'chief@example.org';
  EFFECTIVE = ACTIVE;
  const r = addTraineeV1({
    name: 'Casey Holt',
    email: 'casey.holt@example.org',
    level: 'EMT',
    phase: 'Phase 1',
    fto: 'Dana Whitlock',
    entry: 'A'
  });
  ok(r && r.ok && r.name === 'Casey Holt', 'Division in LIVE can add');
  ok(/Field Training|forms/i.test(r.message), 'success message mentions Field Training / forms');
  const names = traineesV1_().map(t => t.name);
  ok(names.indexOf('Casey Holt') >= 0, 'Casey is on the master after web add');
}

section('Field Training page has Bring someone on');
{
  const page = fs.readFileSync(ROOT + '/portal/Index.html', 'utf8');
  ok(/Bring someone on|openAddTrainee/.test(page), 'Division desk offers Bring someone on');
  ok(/addTraineeV1/.test(page), 'page calls addTraineeV1');
  ok(/openAddTrainee|paintAddTrainee/.test(page), 'add-trainee screen exists');
  ok(/Add an FTO|openAddFto/.test(page) && /addFtoV1/.test(page),
     'Division Menu offers Add an FTO via addFtoV1');
  ok(/setDivTab|divTab|class="tabs"/.test(page), 'Division home uses tabs instead of one long scroll');
  ok(/syncRegisteredFormChoicesV1_/.test(
    fs.readFileSync(ROOT + '/portal/40_Forms.gs', 'utf8')),
    'form choice sync lives with the form registry');
}

section('Division can add an FTO from Field Training');
{
  seed();
  ACTIVE = 'chief@example.org';
  EFFECTIVE = 'chief@example.org';
  PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;
  const r = addFtoV1({
    name: 'Quinn Mockridge',
    email: 'quinn.mockridge@example.org',
    shift: 'C',
    level: 'Advanced EMT'
  });
  ok(r && r.ok && r.name === 'Quinn Mockridge', 'Division in LIVE can add an FTO');
  ok(rosterPeopleV1_().some(p => p.name === 'Quinn Mockridge' && p.active),
     'Quinn is on the active roster after web add');
  ACTIVE = 'dana.whitlock@example.org';
  EFFECTIVE = 'dana.whitlock@example.org';
  ok(/Only the Training Division/.test(threw(() =>
    addFtoV1({ name: 'Nope', email: 'nope@example.org' }))),
    'an FTO cannot add another FTO from the web');
}

section('PJ12 (tracker review RV3BTR3-DEC-1): an open clinical-disagreement item keeps a closed trainee on the Training Decision Record');
{
  // Synthetic people only. The state the tracker's CLOSE TRAINEE leaves
  // (closeTraineeV20_1 with TR18): the full row archived to 17 TRAINEE
  // ARCHIVE and the master row cleared; the Advancement review closed
  // ('Closed : trainee released'); the clinical-disagreement item left open
  // for the Medical Director on record; and the Decision Record's Trainee
  // list still offering the name (refreshDropdownsV20_8_).
  const pad = () => { const g = []; for (let i = 0; i < PORTAL.HEADER_ROW - 1; i++) g.push([]); return g; };
  const QH = ['Raised', 'TRAINEE', 'What it is', 'OWNER', 'DUE', 'DECISION', 'DECIDED BY', 'DATED', 'STATUS'];
  const CLIN = 'Clinical disagreement : Medical Director review';
  const raised = new Date('2026-08-20T13:00:00Z'), due = new Date('2026-08-23T13:00:00Z');
  const openQ = (who, item) => [raised, who, item, 'Medical Director', due, '', '', '', 'OPEN'];
  function closedWorld() {
    seed();
    PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;      // LIVE on the real tracker: the sync runs
    delete PROPS['PORTAL_STAGING_SPREADSHEET_ID'];
    const m = SHEETS['01 TRAINEE MASTER'].g;
    // Syn Trainee Alpha: archived and cleared by the tracker close (a blank row).
    m.push(['', '', '', '', '', '', '', '', '', '', '']);
    // Syn Trainee Charlie: closed, still on the master (SET STATUS Closed).
    m.push(['Syn Trainee Charlie', 'STG-07', 'EMT', 'A', 'Dana Whitlock', '', 'Phase 2', 'Closed',
      'syn.charlie@example.org', '', 'A']);
    const ag = pad();
    ag.push(['DATE ARCHIVED', 'TRAINEE', 'LEVEL', 'FINAL STATUS', 'PHASE AT EXIT', 'NOTES']);
    ag.push([new Date('2026-08-21T12:00:00Z'), 'Syn Trainee Alpha', 'EMT', 'Closed / Released', 'Phase 2', '']);
    ag.push([new Date('2026-08-21T12:00:00Z'), 'Syn Trainee Delta', 'EMT', 'Closed / Released', 'Phase 1', '']);
    ag.push([new Date('2026-08-21T12:00:00Z'), 'EXAMPLE TRAINEE', 'EMT', 'Closed / Released', 'Phase 1', '']);
    ag.push([new Date('2026-08-21T12:00:00Z'), 'ZZ TEST Synthetic', 'EMT', 'Closed / Released', 'Phase 1', '']);
    SHEETS['17 TRAINEE ARCHIVE'] = new FakeSheet('17 TRAINEE ARCHIVE', ag);
    const qg = pad();
    qg.push(QH);
    qg.push(openQ('Syn Trainee Alpha', CLIN));                                    // row 5: left open by the close
    qg.push([raised, 'Syn Trainee Alpha', 'Advancement review', 'Division Chief of Training', due,
      'Closed : trainee released', 'System', new Date('2026-08-21T12:00:00Z'), 'CLOSED']);
    qg.push(openQ('syn trainee alpha', CLIN));                                    // the same person, another case
    qg.push(openQ('Syn Trainee Charlie', CLIN));
    qg.push(openQ('JAMIE RIVERS', CLIN));                                         // an active trainee covers it
    qg.push(openQ('Syn Trainee Delta', 'Advancement review'));                     // open, but not clinical
    qg.push(openQ('EXAMPLE TRAINEE', CLIN));
    qg.push(openQ('ZZ TEST Synthetic', CLIN));
    qg.push(openQ('Syn Never Enrolled', CLIN));                                   // on no master or archive row
    SHEETS['12 DECISION QUEUE'] = new FakeSheet('12 DECISION QUEUE', qg);
    const dec = FORMS[formByKeyV1_('DECISION_RECORD').id];
    dec.items.find(i => i.title === 'Trainee').choices = ['Jamie Rivers', 'Syn Trainee Alpha', 'Syn Trainee Charlie'];
    return qg;
  }
  const choicesOf = (key, title) => (FORMS[formByKeyV1_(key).id].items.find(i => i.title === title) || {}).choices || [];
  const KEPT = ['Syn Trainee Alpha', 'Syn Trainee Charlie'];

  // 1-2. The clinical row is open; a LIVE portal roster write (Add) runs the sync.
  const qg = closedWorld();
  const queueBefore = JSON.stringify(qg);
  ok(decisionQueueOpenV1_().items.some(it => it.trainee === 'Syn Trainee Alpha' && /Clinical/.test(it.item)),
     'PJ12: after the tracker-style close the clinical-disagreement row is still open');
  PROPS[PORTAL_ADD_TRAINEE_PROPERTY] = 'Casey Holt, casey.holt@example.org, EMT, Phase 1, Dana Whitlock, A';
  const msg = String(addTrainee());
  ok(/Casey Holt/.test(msg) && LAST_FORM_SYNC_V1 && LAST_FORM_SYNC_V1.ok && !LAST_FORM_SYNC_V1.skipped,
     'PJ12: the LIVE add ran the form sync');

  // 3. The Decision Record still offers them.
  const dr = choicesOf('DECISION_RECORD', 'Trainee');
  ok(dr.indexOf('Syn Trainee Alpha') >= 0,
     'PJ12: an archived trainee with an open clinical-disagreement item stays on the Decision Record');
  ok(dr.indexOf('Syn Trainee Charlie') >= 0,
     'PJ12: so does a closed trainee still on the master');
  ok(dr.filter(n => normNameV1_(n) === 'syn trainee alpha').length === 1,
     'PJ12: once, whatever case the queue rows use');
  ok(dr.indexOf('Casey Holt') >= 0 && dr.filter(n => normNameV1_(n) === 'jamie rivers').length === 1 &&
     dr.indexOf('JAMIE RIVERS') < 0,
     'PJ12: the active trainees are there, and an active trainee is not offered twice');
  ok(dr.indexOf('Syn Trainee Delta') < 0, 'PJ12: an open item that is not clinical keeps no one');
  ok(!dr.some(n => /^(EXAMPLE|ZZ TEST)/i.test(n)), 'PJ12: no EXAMPLE or ZZ TEST name is added');
  ok(dr.indexOf('Syn Never Enrolled') < 0, 'PJ12: a name on no master or archive row is not added');
  ok(JSON.stringify(dr) === JSON.stringify(dr.slice().sort()), 'PJ12: the list stays sorted');

  // 4. No other form's list gains them.
  let leaked = [];
  PORTAL_FORMS.filter(f => !f.retired).forEach(f => FORMS[f.id].items.forEach(it => {
    if (f.key === 'DECISION_RECORD' && it.title === 'Trainee') return;
    KEPT.forEach(n => { if (it.choices.indexOf(n) >= 0) leaked.push(f.key + '/' + it.title + ': ' + n); });
  }));
  ok(!leaked.length, 'PJ12: no other form or list offers them (' + (leaked.join('; ') || 'none') + ')');
  ok(choicesOf('FTO_EVAL', 'Trainee').indexOf('Casey Holt') >= 0,
     'PJ12: the other forms still get the active trainees');
  ok(JSON.stringify(qg) === queueBefore, 'PJ12: 12 DECISION QUEUE is only read');
  ok(LAST_FORM_SYNC_V1.notes.some(n => /2 closed trainee name\(s\) kept for an open clinical-disagreement item/.test(n)) &&
     !LAST_FORM_SYNC_V1.notes.some(n => /Syn Trainee|Jamie/.test(n)),
     'PJ12: the sync note gives the count, not the names');

  // Control: once the row is decided, the name drops off.
  qg[4][5] = 'Clinical decision recorded';                                  // DECISION filled (row 5)
  qg[6][5] = 'Clinical decision recorded';                                  // and the case-variant row
  forgetTabsV1_();
  syncRegisteredFormChoicesV1_();
  const dr2 = choicesOf('DECISION_RECORD', 'Trainee');
  ok(dr2.indexOf('Syn Trainee Alpha') < 0, 'PJ12 control: decided, the archived name drops off');
  ok(dr2.indexOf('Syn Trainee Charlie') >= 0, 'PJ12 control: an item still open keeps its name');
  qg[7][8] = 'CLOSED';                                                      // Charlie's row: STATUS CLOSED
  forgetTabsV1_();
  syncRegisteredFormChoicesV1_();
  ok(choicesOf('DECISION_RECORD', 'Trainee').indexOf('Syn Trainee Charlie') < 0,
     'PJ12 control: STATUS CLOSED drops the name too');
}

section('PJ18: the Training Decision Record keeps exactly the names the tracker keeps (decisionRecordKeptNamesV20_8_, round 4 TR23)');
{
  // One set of synthetic worlds (test/fixtures/decision-record-kept-vectors.json)
  // runs through this portal and through the tracker. Each world carries what
  // the tracker returned for it, in its LIVE and its TEST delivery mode,
  // recorded by test/tracker-decision-record-kept.js; that helper runs again
  // below, in its own process, against this tree's Code.gs when the tracker
  // in it has the rule.
  const VEC_PATH = ROOT + '/test/fixtures/decision-record-kept-vectors.json';
  const V = JSON.parse(fs.readFileSync(VEC_PATH, 'utf8'));
  const TABS = ['01 TRAINEE MASTER', '17 TRAINEE ARCHIVE', '12 DECISION QUEUE'];
  const pad = () => { const g = []; for (let i = 0; i < PORTAL.HEADER_ROW - 1; i++) g.push([]); return g; };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function load(w) {
    seed();
    PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;      // LIVE on the real tracker: the sync runs
    delete PROPS['PORTAL_STAGING_SPREADSHEET_ID'];
    TABS.forEach(n => {
      if (w.tabs[n]) SHEETS[n] = new FakeSheet(n, pad().concat(w.tabs[n].map(r => r.slice())));
      else delete SHEETS[n];
    });
    forgetTabsV1_();
  }
  function keptBy(w, mode) {
    load(w);
    try { return decisionRecordKeptTraineesV1_(mode === 'TEST').names; }
    catch (e) { return 'threw: ' + String(e.message || e); }
  }
  function syncedBy(w) {
    load(w);
    try { syncRegisteredFormChoicesV1_(); } catch (e) { return 'threw: ' + String(e.message || e); }
    return (FORMS[formByKeyV1_('DECISION_RECORD').id].items.find(i => i.title === 'Trainee') || {}).choices || [];
  }
  const W = id => V.worlds.find(w => w.id === id);

  // 0. The worlds hold what the comparison is for.
  const archRows = V.worlds.map(w => w.tabs['17 TRAINEE ARCHIVE'] || []);
  ok(archRows.some(g => { const c = g[0].map(h => String(h).toUpperCase()).indexOf('NOTES');
       return c >= 0 && g.slice(1).some(r => String(r[c]).indexOf('VOID') >= 0); }) &&
     V.worlds.some(w => !same(w.tracker.LIVE.kept, w.tracker.TEST.kept)) &&
     V.worlds.every(w => w.tracker.LIVE.kept && w.tracker.TEST.kept) &&
     V.worlds.some(w => w.tracker.LIVE.kept.length > 0),
     'PJ18: the vectors hold a VOID row, a world the two delivery modes keep differently, and kept names');

  // 1. The kept list, world by world, in both of the tracker's delivery modes.
  V.worlds.forEach(w => ['LIVE', 'TEST'].forEach(mode => {
    const got = keptBy(w, mode);
    ok(same(got, w.tracker[mode].kept),
       'PJ18 ' + w.id + ' (tracker ' + mode + '): the portal keeps what the tracker keeps (' +
       JSON.stringify(got) + ' vs ' + JSON.stringify(w.tracker[mode].kept) + ')');
  }));

  // 2. Through the sync: the Decision Record's whole Trainee list matches the
  //    tracker's (LIVE: the sync never reads the tracker's delivery mode).
  V.worlds.filter(w => w.syncComparable).forEach(w => {
    const got = syncedBy(w);
    ok(same(got, w.tracker.LIVE.decisionRecord),
       'PJ18 ' + w.id + ': the sync writes the Decision Record list the tracker writes (' +
       JSON.stringify(got) + ' vs ' + JSON.stringify(w.tracker.LIVE.decisionRecord) + ')');
  });
  V.worlds.forEach(w => {
    const got = syncedBy(w), norms = Array.isArray(got) ? got.map(n => normNameV1_(n)) : ['x', 'x'];
    ok(norms.length === new Set(norms).size,
       'PJ18 ' + w.id + ': the sync offers each name once (' + JSON.stringify(got) + ')');
  });

  // 3. The rules one at a time, as the tracker words them.
  const vk = keptBy(W('void-case-spelling'), 'LIVE');
  ok(Array.isArray(vk) && vk.indexOf('Syn Void Person') < 0,
     'PJ18: an archive row whose NOTES holds VOID names no one');
  ok(Array.isArray(vk) && vk.indexOf('Syn Lower Void') >= 0,
     'PJ18: VOID is matched in upper case only, as the tracker matches it');
  ok(Array.isArray(vk) && vk.indexOf('SYN VOID THEN REAL') >= 0 && vk.indexOf('Syn Void Then Real') < 0,
     'PJ18: a later row that is not VOID still names the trainee, spelled as that row spells it');
  ok(Array.isArray(vk) && vk.indexOf('Syn Twice Archived') >= 0 && vk.indexOf('SYN TWICE ARCHIVED') < 0,
     'PJ18: of two archive rows, the first one\'s spelling is used');
  ok(Array.isArray(vk) && vk.indexOf('Syn Spaced Dana') >= 0,
     'PJ18: a master spelling is cleaned as the tracker cleans it');
  ok(Array.isArray(vk) && vk.indexOf('Syn Closed Charlie') >= 0 && vk.indexOf('SYN CLOSED CHARLIE') < 0,
     'PJ18: the master spelling comes before the archive one');
  ok(same(keptBy(W('notes-header-case'), 'LIVE'), ['Syn Kept Mixed']),
     'PJ18: a Notes header in mixed case is still the NOTES column');
  ok(same(keptBy(W('no-notes-column'), 'LIVE'), ['Syn Status Void']),
     'PJ18: VOID in a cell other than NOTES voids nothing');
  const ek = keptBy(W('example-and-test-names'), 'LIVE'), et = keptBy(W('example-and-test-names'), 'TEST');
  ok(Array.isArray(ek) && ek.indexOf('EXAMPLE TRAINEE') < 0 && ek.indexOf('Example Pat') >= 0 &&
     ek.indexOf('EXAMPLE CASE') < 0,
     'PJ18: EXAMPLE is left out as the tracker leaves it out: case-sensitive, on the queue name or the record spelling');
  ok(Array.isArray(ek) && Array.isArray(et) && ek.indexOf('ZZ TEST Synthetic') < 0 &&
     et.indexOf('ZZ TEST Synthetic') >= 0 && ek.indexOf('zz test lower') >= 0,
     'PJ18: ZZ TEST is left out in LIVE mode only, case-sensitive');
  ok(same(keptBy(W('queue-header-relabelled'), 'LIVE'), ['Syn Gone Person']),
     'PJ18: 12 DECISION QUEUE is read by position, as the tracker reads it');
  ok(same(keptBy(W('header-names'), 'LIVE'), ['Syn Closed Charlie']),
     'PJ18: 17 is read by its TRAINEE column only; the master\'s Program status still closes');
  const drill = W('active-drill-rows');
  ok(same(keptBy(drill, 'LIVE'), ['Example Twin']),
     'PJ18: an EXAMPLE or ZZ TEST row the tracker does not count as active covers no name');
  const ds = syncedBy(drill);
  ok(Array.isArray(ds) && ds.filter(n => normNameV1_(n) === 'example twin').length === 1,
     'PJ18: the sync still offers that name once, beside its own list');
  load(W('no-queue-tab'));
  const nq = decisionRecordKeptTraineesV1_(false);
  ok(same(nq.names, []) && /12 DECISION QUEUE is not in this spreadsheet/.test(nq.note) && !/Syn /.test(nq.note),
     'PJ18: no queue tab, nothing kept, and the note says why without a name');

  // 4. The tracker itself, on the same worlds (this tree's Code.gs).
  const run = require('child_process').spawnSync(process.execPath,
    [ROOT + '/test/tracker-decision-record-kept.js', VEC_PATH], { encoding: 'utf8', timeout: 300000 });
  let live = null;
  try { live = JSON.parse(String(run.stdout || '').trim().split('\n').pop()); } catch (e) { live = null; }
  ok(run.status === 0 && live && typeof live.available === 'boolean',
     'PJ18: the tracker helper ran (' + (run.status === 0 ? 'exit 0' : String(run.stderr || run.error || '').slice(0, 200)) + ')');
  if (live && live.available) {
    V.worlds.forEach(w => ['LIVE', 'TEST'].forEach(mode => {
      const r = (live.results[w.id] || {})[mode] || {};
      ok(!r.refreshThrew && same(r.kept, w.tracker[mode].kept) && same(r.decisionRecord, w.tracker[mode].decisionRecord),
         'PJ18 ' + w.id + ' (tracker ' + mode + '): this tree\'s tracker still returns the recorded lists');
    }));
  } else if (live) {
    console.log('  NOTE  this tree\'s Code.gs has no decisionRecordKeptNamesV20_8_ (a tracker from before round 4 TR23); ' +
      'the recorded tracker lists are used');
  }
}

section('PJ20: when the kept names cannot be worked out, the Decision Record\'s Trainee list is left as it was');
{
  // Joint review PJ20 (PJ12-QUEUE-UNREADABLE-STILL-REWRITES). Synthetic people only. The tracker's sync
  // has left the Training Decision Record offering a closed trainee with an open clinical-disagreement
  // item. A LIVE portal action then runs this portal's sync while 12 DECISION QUEUE cannot be read (the
  // read throws). Rewriting the list from the active trainees alone would drop that name, so the list
  // is left as it was, the form's other lists are refreshed, and the person is told.
  const pad = () => { const g = []; for (let i = 0; i < PORTAL.HEADER_ROW - 1; i++) g.push([]); return g; };
  const QH = ['Raised', 'TRAINEE', 'What it is', 'OWNER', 'DUE', 'DECISION', 'DECIDED BY', 'DATED', 'STATUS'];
  const CLIN = 'Clinical disagreement : Medical Director review';
  const PRESET = ['Jamie Rivers', 'Syn Trainee Charlie'];
  const choicesOf = (key, title) => (FORMS[formByKeyV1_(key).id].items.find(i => i.title === title) || {}).choices || [];
  const LEFT = /The Training Decision Record's Trainee list was left as it was: the names to keep for open clinical-disagreement items could not be worked out just now\./;
  function world(queue) {
    seed();
    PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;      // LIVE on the real tracker: the sync runs
    delete PROPS['PORTAL_STAGING_SPREADSHEET_ID'];
    SHEETS['01 TRAINEE MASTER'].g.push(['Syn Trainee Charlie', 'STG-07', 'EMT', 'A', 'Dana Whitlock', '', 'Phase 2',
      'Closed / Released', 'syn.charlie@example.org', '', 'A']);
    if (queue !== 'missing') {
      const qg = pad();
      qg.push(QH);
      qg.push([new Date('2026-08-20T13:00:00Z'), 'Syn Trainee Charlie', CLIN, 'Medical Director',
        new Date('2026-08-23T13:00:00Z'), '', '', '', 'OPEN']);
      SHEETS['12 DECISION QUEUE'] = new FakeSheet('12 DECISION QUEUE', qg);
      if (queue === 'throws') {
        SHEETS['12 DECISION QUEUE'].getRange = function () { throw new Error('Service Spreadsheets timed out (test)'); };
      }
    }
    FORMS[formByKeyV1_('DECISION_RECORD').id].items.find(i => i.title === 'Trainee').choices = PRESET.slice();
    ACTIVE = 'chief@example.org'; EFFECTIVE = ACTIVE;
    forgetTabsV1_();
  }
  const add = () => { try { return addTraineeV1({ name: 'Casey Holt', email: 'casey.holt@example.org', level: 'EMT',
                                                 phase: 'Phase 1', fto: 'Dana Whitlock', entry: 'A' }); }
                      catch (e) { return { ok: false, message: 'threw: ' + e.message }; } };

  // 12 cannot be read: the read throws.
  world('throws');
  const r = add();
  const s = LAST_FORM_SYNC_V1 || {};
  ok(r.ok && JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) === JSON.stringify(PRESET),
     'PJ20: the read throws: the Decision Record\'s Trainee list is left as it was (' +
     JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) + ')');
  ok(JSON.stringify(choicesOf('DECISION_RECORD', 'FTO name')) === JSON.stringify(['Dana Whitlock', 'Marcus Vane']) &&
     choicesOf('FTO_EVAL', 'Trainee').indexOf('Casey Holt') >= 0,
     'PJ20: its other lists, and every other form, are refreshed as before');
  ok(s.ok === true && s.decisionRecordLeft === true &&
     s.notes.some(n => /could not be read \(Service Spreadsheets timed out \(test\)\), so its Trainee list was left as it was/.test(n)) &&
     !s.notes.some(n => /Syn Trainee|Jamie|Casey/.test(n)),
     'PJ20: the sync says so in its notes, without a name (' + JSON.stringify(s.notes || []).slice(0, 300) + ')');
  ok(LEFT.test(String(r.message)), 'PJ20: and the Division\'s answer says so (' + String(r.message).slice(0, 300) + ')');
  ok(LEFT.test(formSyncSentenceV1_(s, 'Casey Holt')) && /now appear on the existing forms/.test(formSyncSentenceV1_(s, 'Casey Holt')),
     'PJ20: formSyncSentenceV1_ adds it to the sentence about the forms');
  // The release and close answers say 'Form Trainee lists updated.' themselves (92_Lifecycle.gs).
  const life = fs.readFileSync(ROOT + '/portal/92_Lifecycle.gs', 'utf8');
  ok((life.match(/msg \+= ' Form Trainee lists updated\.' \+ formSyncDecisionRecordLeftV1_\(sync\);/g) || []).length === 2,
     'PJ20: the release and close answers add it after "Form Trainee lists updated."');
  let closed = null;
  try { closed = closeTraineeV1('Jamie Rivers', 'Synthetic: training ended for the test.'); } catch (e) { closed = { message: 'threw: ' + e.message }; }
  ok(closed && closed.ok && /Form Trainee lists updated\./.test(closed.message) && LEFT.test(closed.message) &&
     JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) === JSON.stringify(PRESET),
     'PJ20: a LIVE close with 12 unreadable: the list left as it was, and the answer says so (' +
     String(closed && closed.message).slice(0, 300) + ')');

  // Controls. 12 readable: the list is rewritten, with the kept name, and nothing is said.
  world('readable');
  const r2 = add();
  ok(r2.ok && JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) === JSON.stringify(['Casey Holt', 'Jamie Rivers', 'Syn Trainee Charlie']) &&
     !LEFT.test(String(r2.message)) && !LAST_FORM_SYNC_V1.decisionRecordLeft,
     'PJ20 control: 12 readable: the list is rewritten with the kept name, and no "left as it was" (' +
     JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) + ')');
  // No 12 at all: no open clinical item exists, so nothing is kept and the list is rewritten, as the
  // tracker's sync rewrites it (PJ18 vector no-queue-tab).
  world('missing');
  const r3 = add();
  ok(r3.ok && JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) === JSON.stringify(['Casey Holt', 'Jamie Rivers']) &&
     !LEFT.test(String(r3.message)) && !LAST_FORM_SYNC_V1.decisionRecordLeft &&
     LAST_FORM_SYNC_V1.notes.some(n => /12 DECISION QUEUE is not in this spreadsheet/.test(n)),
     'PJ20 control: no 12 DECISION QUEUE: nothing kept, the list rewritten as the tracker rewrites it, with the note (' +
     JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) + ')');

  // Joint review PJ29 (PJ20-SENTENCE-BLAMES-12-ON-ARCHIVE-READ): 12 is readable and the read of 17 TRAINEE
  // ARCHIVE throws (the archive is read first). The list is still left as it was, and the Division's answer
  // does not say 12 could not be read: it says the names to keep could not be worked out just now.
  world('readable');
  SHEETS['17 TRAINEE ARCHIVE'] = new FakeSheet('17 TRAINEE ARCHIVE',
    pad().concat([['DATE ARCHIVED', 'TRAINEE', 'LEVEL', 'FINAL STATUS', 'PHASE AT EXIT', 'NOTES']]));
  SHEETS['17 TRAINEE ARCHIVE'].getRange = function () { throw new Error('Service Spreadsheets timed out (test)'); };
  forgetTabsV1_();
  const r4 = add();
  const s4 = LAST_FORM_SYNC_V1 || {};
  ok(r4.ok && JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) === JSON.stringify(PRESET) && s4.decisionRecordLeft === true &&
     choicesOf('FTO_EVAL', 'Trainee').indexOf('Casey Holt') >= 0,
     'PJ29: 17 TRAINEE ARCHIVE cannot be read (12 can): the Decision Record\'s Trainee list is left as it was, the other ' +
     'forms refreshed (' + JSON.stringify(choicesOf('DECISION_RECORD', 'Trainee')) + ')');
  ok(LEFT.test(String(r4.message)) && !/12 DECISION QUEUE/.test(String(r4.message)),
     'PJ29: and the Division\'s answer says the names to keep could not be worked out, without naming 12 DECISION QUEUE (' +
     String(r4.message).slice(0, 300) + ')');
  const said = formSyncDecisionRecordLeftV1_({ decisionRecordLeft: true });
  ok(/^ The Training Decision Record's Trainee list was left as it was: /.test(said) && !/12 DECISION QUEUE|could not be read/.test(said) &&
     formSyncDecisionRecordLeftV1_({ decisionRecordLeft: false }) === '',
     'PJ29: the sentence names no tab and no read, whichever read failed (' + said + ')');
}

section('PJ25: the sync keeps a closed trainee with an open clinical item whenever it does not offer them itself');
{
  // Joint review PJ25 (review of PJ18, F1). PJ18 judged "covered" by the tracker's rule (SET STATUS read
  // as the tracker reads headers) and then dropped the kept names this sync's own list offers. Where the two
  // read a master's status differently, a trainee active to the tracker and cleared on this sync's list was
  // on neither list. The sync now passes its own list as the covered set; the kept list alone is still the
  // tracker's (PJ18 above, for every world, these three included). Synthetic people only.
  const V = JSON.parse(fs.readFileSync(ROOT + '/test/fixtures/decision-record-kept-vectors.json', 'utf8'));
  const TABS = ['01 TRAINEE MASTER', '17 TRAINEE ARCHIVE', '12 DECISION QUEUE'];
  const pad = () => { const g = []; for (let i = 0; i < PORTAL.HEADER_ROW - 1; i++) g.push([]); return g; };
  function load(w) {
    seed();
    PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;      // LIVE on the real tracker: the sync runs
    delete PROPS['PORTAL_STAGING_SPREADSHEET_ID'];
    TABS.forEach(n => {
      if (w.tabs[n]) SHEETS[n] = new FakeSheet(n, pad().concat(w.tabs[n].map(r => r.slice())));
      else delete SHEETS[n];
    });
    forgetTabsV1_();
  }
  function syncedBy(w) {
    load(w);
    try { syncRegisteredFormChoicesV1_(); } catch (e) { return 'threw: ' + String(e.message || e); }
    return (FORMS[formByKeyV1_('DECISION_RECORD').id].items.find(i => i.title === 'Trainee') || {}).choices || [];
  }
  const F1 = V.worlds.filter(w => w.syncShows);
  ok(F1.length === 3 && F1.every(w => w.syncComparable === false && w.tracker.LIVE.decisionRecord.length > 0),
     'PJ25: the fixture holds the three worlds, each marked not comparable for the sync (' + F1.map(w => w.id).join(', ') + ')');
  F1.forEach(w => {
    const got = syncedBy(w), hit = n => (Array.isArray(got) ? got : []).filter(x => normNameV1_(x) === normNameV1_(n));
    ok(Array.isArray(got) && w.syncShows.every(n => hit(n).length === 1 && got.indexOf(n) >= 0) &&
       (w.syncLeavesOff || []).every(n => hit(n).length === 0),
       'PJ25 ' + w.id + ': the Decision Record offers ' + JSON.stringify(w.syncShows) + ', once' +
       (w.syncLeavesOff ? ', and not ' + JSON.stringify(w.syncLeavesOff) : '') + ' (' + JSON.stringify(got) + ')');
  });
  // The covered set, as an argument. World 1: the tracker's rule counts Syn Both Cols active (blank SET STATUS).
  const w1 = V.worlds.find(w => w.id === 'status-blank-set-status-beside-program-status');
  load(w1);
  const cov = Object.create(null); cov[normNameV1_('Syn Plain Active')] = true;
  const before = JSON.stringify(Object.keys(cov));
  const k1 = decisionRecordKeptTraineesV1_(false, cov).names;
  ok(JSON.stringify(k1) === JSON.stringify(['Syn Both Cols']) && JSON.stringify(Object.keys(cov)) === before,
     'PJ25: given a covered set, a name outside it with an open clinical item is kept, whatever the tracker\'s rule ' +
     'reads; the set given is not changed (' + JSON.stringify(k1) + ')');
  cov[normNameV1_('Syn Both Cols')] = true;
  const k2 = decisionRecordKeptTraineesV1_(false, cov).names;
  ok(JSON.stringify(k2) === '[]', 'PJ25 control: a name in the covered set given is not kept (' + JSON.stringify(k2) + ')');
  const k3 = decisionRecordKeptTraineesV1_(false).names;
  ok(JSON.stringify(k3) === JSON.stringify(w1.tracker.LIVE.kept),
     'PJ25 control: with no covered set given, the kept list is the tracker\'s (' + JSON.stringify(k3) + ' vs ' +
     JSON.stringify(w1.tracker.LIVE.kept) + ')');
}

section('PJ26: no drill row (EXAMPLE, or ZZ TEST) on the production forms, from this book or another listed one');
{
  // Joint review PJ26 (review of PJ18, F2). In LIVE the sync wrote active master rows whose names start
  // EXAMPLE or ZZ TEST, from this book or another listed one, into every production form's Trainee lists.
  // The tracker never offers EXAMPLE rows, and offers ZZ TEST rows only in its TEST mode (activeTraineesV20_1_);
  // this portal cannot read that mode, so it takes LIVE, as for the kept list. Synthetic people only.
  const V = JSON.parse(fs.readFileSync(ROOT + '/test/fixtures/decision-record-kept-vectors.json', 'utf8'));
  const TABS = ['01 TRAINEE MASTER', '17 TRAINEE ARCHIVE', '12 DECISION QUEUE'];
  const pad = () => { const g = []; for (let i = 0; i < PORTAL.HEADER_ROW - 1; i++) g.push([]); return g; };
  function load(tabs) {
    seed();
    PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;      // LIVE on the real tracker: the sync runs
    delete PROPS['PORTAL_STAGING_SPREADSHEET_ID'];
    TABS.forEach(n => {
      if (tabs[n]) SHEETS[n] = new FakeSheet(n, pad().concat(tabs[n].map(r => r.slice())));
      else delete SHEETS[n];
    });
    forgetTabsV1_();
  }
  // Every Trainee list the sync writes, form by form.
  function lists() {
    const out = {};
    PORTAL_FORMS.filter(e => !e.retired && FORMS[e.id]).forEach(e => {
      FORMS[e.id].items.filter(i => /^Trainee/.test(i.title)).forEach(i => { out[e.key + ' / ' + i.title] = (i.choices || []).slice(); });
    });
    return out;
  }
  const drill = n => /^(EXAMPLE|ZZ TEST)/.test(trackerCleanNameV1_(n));
  const drillIn = L => Object.keys(L).filter(k => L[k].some(drill)).map(k => k + ': ' + JSON.stringify(L[k].filter(drill)));
  const W = id => V.worlds.find(w => w.id === id);

  // 1. The fixture world with active EXAMPLE and ZZ TEST rows.
  const ad = W('active-drill-rows');
  load(ad.tabs);
  syncRegisteredFormChoicesV1_();
  let L = lists();
  ok(Object.keys(L).length >= 6 && drillIn(L).length === 0,
     'PJ26 active-drill-rows: no EXAMPLE or ZZ TEST name on any form\'s Trainee list (' + Object.keys(L).length +
     ' lists; ' + (drillIn(L).join('; ') || 'none') + ')');
  const dr = L['DECISION_RECORD / Trainee'];
  ok(JSON.stringify(dr) === JSON.stringify(ad.tracker.LIVE.decisionRecord),
     'PJ26 active-drill-rows: the Decision Record list is now the one the tracker writes in LIVE (' + JSON.stringify(dr) +
     ' vs ' + JSON.stringify(ad.tracker.LIVE.decisionRecord) + ')');
  // 2. Told by the cleaned spelling, case-sensitive (fixture world drill-names-case-and-hidden).
  const dc = W('drill-names-case-and-hidden');
  load(dc.tabs);
  syncRegisteredFormChoicesV1_();
  L = lists();
  const ev = L['FTO_EVAL / Trainee'] || [];
  ok(drillIn(L).length === 0 && ev.indexOf('Example Lower Active') >= 0 && ev.indexOf('zz test lower active') >= 0,
     'PJ26: a drill name is told by its cleaned spelling (behind a zero-width space or spaces, two spaces inside), ' +
     'case-sensitive: Example and zz test in other cases stay offered (' + JSON.stringify(ev) + ')');
  // 3. Another listed book with a ZZ TEST row active (the reviewer's other-book world).
  const H = ['TRAINEE', 'EMPLOYEE ID', 'LEVEL', 'ENTRY PROFILE', 'ASSIGNED FTO', 'START DATE', 'CURRENT PHASE', 'SET STATUS', 'TRAINEE EMAIL', 'PHASE START DATE', 'SHIFT'];
  const row = (n, st) => [n, '', 'EMT', '', 'Syn FTO One', '', 'Phase 2', st, '', '', 'A'];
  const AH = ['DATE ARCHIVED', 'TRAINEE', 'LEVEL', 'FINAL STATUS', 'PHASE AT EXIT', 'NOTES'];
  const QH = ['Raised', 'TRAINEE', 'What it is', 'OWNER', 'DUE', 'DECISION', 'DECIDED BY', 'DATED', 'STATUS'];
  const item = n => ['2026-08-20', n, 'Clinical disagreement : Medical Director review', 'Medical Director', '2026-08-23', '', '', '', 'OPEN'];
  const OTHER_ID = 'OTHERBOOKID0123456789abcdefXYZ';
  const other = {
    '01 TRAINEE MASTER': new FakeSheet('01 TRAINEE MASTER', pad().concat([H, row('Syn Other Only Active', 'Active'),
      row('Syn Here Closed', 'Active'), row('ZZ TEST Other', 'Active'), row('EXAMPLE OTHER', 'Active')])),
    '17 TRAINEE ARCHIVE': new FakeSheet('17 TRAINEE ARCHIVE', pad().concat([AH, ['2026-08-21', 'Syn Other Arch', 'EMT', 'Closed', 'Phase 2', '']]))
  };
  const openBefore = SpreadsheetApp.openById;
  SpreadsheetApp.openById = id => id === OTHER_ID
    ? { getId: () => id, getName: () => 'Other book', getSheetByName: n => other[n] || null, getSheets: () => Object.keys(other).map(k => other[k]) }
    : openBefore(id);
  try {
    load({ '01 TRAINEE MASTER': [H, row('Syn Here Active', 'Active'), row('Syn Here Closed', 'Closed / Released')],
           '17 TRAINEE ARCHIVE': [AH, ['2026-08-21', 'Syn Here Closed', 'EMT', 'Closed', 'Phase 2', '']],
           '12 DECISION QUEUE': [QH, item('Syn Here Closed'), item('Syn Other Only Active'), item('Syn Other Arch')] });
    PROPS[PORTAL_OTHER_IDS_PROPERTY] = OTHER_ID;
    TAB_CACHE_V1 = {}; ALL_CACHE_V1 = {};
    syncRegisteredFormChoicesV1_();
    L = lists();
  } finally { SpreadsheetApp.openById = openBefore; delete PROPS[PORTAL_OTHER_IDS_PROPERTY]; }
  const ev2 = L['FTO_EVAL / Trainee'] || [], dr2 = L['DECISION_RECORD / Trainee'] || [];
  ok(Object.keys(L).length >= 6 && drillIn(L).length === 0,
     'PJ26: a ZZ TEST or EXAMPLE row active on another listed book reaches no form (' + (drillIn(L).join('; ') || 'none') + ')');
  ok(ev2.indexOf('Syn Other Only Active') >= 0 && ev2.indexOf('Syn Here Active') >= 0 && dr2.indexOf('Syn Here Closed') >= 0,
     'PJ26 control: the other book is still read (its active trainee is offered), and this book\'s closed trainee with ' +
     'an open item is still kept (' + JSON.stringify(ev2) + ' / ' + JSON.stringify(dr2) + ')');
}

section('PJ27: every name the sync offers is spelled as the tracker spells it, and still joins to its master row');
{
  // Joint review PJ27 (review of PJ18, F3). The active part of every list used the master cell only
  // trimmed, while the tracker offers its cleaned spelling (cleanNameV20_1_), so a double space, a
  // zero-width character, a stray U+00C2 or a no-break space gave two spellings and each sync rewrote the
  // other's. The cleaned name must still be the one the portal's own write paths accept: the same
  // normNameV1_ key as the cell, found on the master. Synthetic people only.
  const V = JSON.parse(fs.readFileSync(ROOT + '/test/fixtures/decision-record-kept-vectors.json', 'utf8'));
  const TABS = ['01 TRAINEE MASTER', '17 TRAINEE ARCHIVE', '12 DECISION QUEUE'];
  const pad = () => { const g = []; for (let i = 0; i < PORTAL.HEADER_ROW - 1; i++) g.push([]); return g; };
  function load(tabs) {
    seed();
    PROPS[PORTAL.PROPERTY_MODE] = PORTAL.MODE_LIVE;      // LIVE on the real tracker: the sync runs
    delete PROPS['PORTAL_STAGING_SPREADSHEET_ID'];
    TABS.forEach(n => {
      if (tabs[n]) SHEETS[n] = new FakeSheet(n, pad().concat(tabs[n].map(r => r.slice())));
      else delete SHEETS[n];
    });
    forgetTabsV1_();
  }
  function lists() {
    const out = {};
    PORTAL_FORMS.filter(e => !e.retired && FORMS[e.id]).forEach(e => {
      FORMS[e.id].items.filter(i => /^Trainee/.test(i.title)).forEach(i => { out[e.key + ' / ' + i.title] = (i.choices || []).slice(); });
    });
    return out;
  }
  const J = x => JSON.stringify(x);
  ['active-spelling', 'active-spelling-more'].forEach(id => {
    const w = V.worlds.find(x => x.id === id);
    load(w.tabs);
    syncRegisteredFormChoicesV1_();
    const L = lists(), raw = Object.keys(L).filter(k => L[k].some(n => /^none/.test(n) ? false : n !== trackerCleanNameV1_(n)));
    ok(!!w && Object.keys(L).length >= 6 && raw.length === 0 && J(L['FTO_EVAL / Trainee']) === J(w.tracker.LIVE.decisionRecord),
       'PJ27 ' + id + ': every Trainee list holds the tracker\'s cleaned spellings, and the evaluation\'s is the tracker\'s list (' +
       J(L['FTO_EVAL / Trainee']) + (raw.length ? '; not cleaned: ' + raw.join(', ') : '') + ')');
    if (id === 'active-spelling-more') {
      ok(J(L['SKILLS_PMD / Trainee']) === J(['Syn FeffActive']) && J(L['SKILLS_AEMT / Trainee']) === J(['Syn Tab Active']),
         'PJ27: the level lists too (' + J(L['SKILLS_AEMT / Trainee']) + ', ' + J(L['SKILLS_PMD / Trainee']) + ')');
    }
    // The write paths: each name offered still finds its own master row, as a release, close or retire looks it up.
    const offeredNames = L['FTO_EVAL / Trainee'] || [];
    const lost = offeredNames.filter(n => {
      const t = findTraineeOnMasterV1_(n);
      return !t || t.from || !(t.row > 0) || !sameNameV1_(n, t.name) || normNameV1_(n) !== normNameV1_(t.name) ||
             releaseNormV1_(n) !== releaseNormV1_(t.name);
    });
    ok(offeredNames.length > 0 && lost.length === 0,
       'PJ27 ' + id + ': every name offered has the same normalised key as its master cell and finds that row on the master (' +
       offeredNames.length + ' name(s)' + (lost.length ? '; lost: ' + J(lost) : '') + ')');
  });
  // Two active rows of one name: the tracker lists both (activeTraineesV20_1_ is not deduplicated), so this
  // sync does too, now in one spelling.
  const H = ['TRAINEE', 'EMPLOYEE ID', 'LEVEL', 'ENTRY PROFILE', 'ASSIGNED FTO', 'START DATE', 'CURRENT PHASE', 'SET STATUS', 'TRAINEE EMAIL', 'PHASE START DATE', 'SHIFT'];
  const row = n => [n, '', 'EMT', '', 'Syn FTO One', '', 'Phase 2', 'Active', '', '', 'A'];
  load({ '01 TRAINEE MASTER': [H, row('Syn Twin Active'), row('Syn  Twin Active'), row('Syn Plain Active')],
         '17 TRAINEE ARCHIVE': [['DATE ARCHIVED', 'TRAINEE', 'LEVEL', 'FINAL STATUS', 'PHASE AT EXIT', 'NOTES']],
         '12 DECISION QUEUE': [['Raised', 'TRAINEE', 'What it is', 'OWNER', 'DUE', 'DECISION', 'DECIDED BY', 'DATED', 'STATUS']] });
  syncRegisteredFormChoicesV1_();
  const tw = lists()['FTO_EVAL / Trainee'];
  ok(J(tw) === J(['Syn Plain Active', 'Syn Twin Active', 'Syn Twin Active']),
     'PJ27: two active rows of one name are listed twice, as the tracker lists them, in its spelling (' + J(tw) + ')');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
