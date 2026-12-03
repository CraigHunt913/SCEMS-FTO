/**
 * Staging.
 *
 * setUpStaging() points the portal at a sandbox of invented people. It never
 * opens, reads, copies or references the live tracker.
 *
 * v20.6 estate rule: one sandbox at a time. Re-running reuses the remembered
 * staging spreadsheet when it still exists. A brand-new sandbox is created
 * only when none is remembered, the old one is gone, or you pass
 * setUpStaging('NEW'). Old sandboxes are moved into an archive folder — never
 * deleted — so Drive does not fill with STG_SCEMS_Portal_Sandbox_* clutter.
 */

var PORTAL_STAGING_ARCHIVE_FOLDER = 'SCEMS Portal Staging — ARCHIVE';

function stagingBookStillExistsV1_(id) {
  if (!id) return false;
  try {
    DriveApp.getFileById(id);
    SpreadsheetApp.openById(id);
    return true;
  } catch (e) { return false; }
}

function archiveStagingBookV1_(id, reason) {
  if (!id) return '';
  try {
    var file = DriveApp.getFileById(id);
    var parent = DriveApp.getFoldersByName(PORTAL_STAGING_ARCHIVE_FOLDER);
    var folder = parent.hasNext() ? parent.next() : DriveApp.createFolder(PORTAL_STAGING_ARCHIVE_FOLDER);
    var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm');
    var dest = folder.createFolder(stamp + (reason ? ' — ' + reason : ''));
    dest.addFile(file);
    var parents = file.getParents();
    while (parents.hasNext()) {
      var p = parents.next();
      if (p.getId() !== dest.getId()) {
        try { p.removeFile(file); } catch (eR) {}
      }
    }
    try { file.setName(file.getName() + ' [ARCHIVED ' + stamp + ']'); } catch (eN) {}
    return dest.getUrl();
  } catch (e) {
    return '';
  }
}

function setUpStaging(forceNew) {
  requireOwnerRunV1_('setUpStaging');
  var wantNew = String(forceNew || '').trim().toUpperCase() === 'NEW';
  var props = PropertiesService.getScriptProperties();
  var existingId = spreadsheetIdFromV1_(props.getProperty('PORTAL_STAGING_SPREADSHEET_ID'));

  if (!wantNew && stagingBookStillExistsV1_(existingId)) {
    forgetTabsV1_();
    props.setProperty(PORTAL.PROPERTY_TARGET, existingId);
    props.setProperty(PORTAL.PROPERTY_MODE, PORTAL.MODE_STAGING);
    props.setProperty('PORTAL_FORM_LINKS', 'OFF');
    var meReuse = whoIsAskingV1_();
    if (meReuse) {
      props.setProperty('PORTAL_DIVISION_EMAILS', meReuse);
      props.setProperty('PORTAL_SUPERVISORS', JSON.stringify({}));
    }
    var existing = SpreadsheetApp.openById(existingId);
    var msgReuse = 'STAGING REUSED\n\n' +
      'Spreadsheet : ' + existing.getName() + '\n' +
      'Link        : ' + existing.getUrl() + '\n\n' +
      'A sandbox already existed, so nothing new was created. Drive stays\n' +
      'at one staging book. To force a brand-new sandbox (the old one is\n' +
      'archived, not deleted):\n' +
      '  setUpStaging("NEW")';
    Logger.log(msgReuse);
    try { SpreadsheetApp.getUi().alert(msgReuse); } catch (e) {}
    return msgReuse;
  }

  var archivedUrl = '';
  if (existingId && stagingBookStillExistsV1_(existingId)) {
    archivedUrl = archiveStagingBookV1_(existingId, 'replaced by setUpStaging NEW');
  }

  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm');
  var book = SpreadsheetApp.create('STG_SCEMS_Portal_Sandbox_' + stamp);

  function tab(name, headers, rows) {
    var sh = book.getSheetByName(name) || book.insertSheet(name);
    sh.clear();
    sh.getRange(1, 1).setValue('STAGING — invented data. Not a personnel record.')
      .setFontWeight('bold').setFontColor('#a8342b');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    if (rows.length) {
      sh.getRange(PORTAL.HEADER_ROW + 1, 1, rows.length, headers.length).setValues(rows);
    }
    sh.setFrozenRows(PORTAL.HEADER_ROW);
    return sh;
  }

  // Noon in America/New_York, the portal's own zone, on the day written.
  // new Date('2026-08-17') is UTC midnight, which is the evening before there
  // (C's D12). Joint review PJ36 (RVW-1-TZ-CHIPS): the same instant wherever
  // this runs. In Apps Script, whose script zone is America/New_York, that is
  // what new Date(y, m, d, 12) gave; the single-file demo runs this in the
  // browser, whose zone may be any, so the zone's offset for that day
  // (-0400 in summer, -0500 in winter) is read, not the browser's. When no
  // offset can be read, it is noon in the zone this runs in, as before.
  var d = function (s) {
    var p = String(s).split('-'), noonUtc = Date.UTC(+p[0], +p[1] - 1, +p[2], 12);
    var z = String(Utilities.formatDate(new Date(noonUtc), 'America/New_York', 'Z'));
    if (!/^[+-]\d{4}$/.test(z)) return new Date(+p[0], +p[1] - 1, +p[2], 12);
    var behind = (z.charAt(0) === '-' ? 1 : -1) * (Number(z.slice(1, 3)) * 60 + Number(z.slice(3, 5)));
    return new Date(noonUtc + behind * 60000);
  };

  tab(PORTAL.TAB.MASTER,
    ['TRAINEE','EMPLOYEE ID','LEVEL','ENTRY PROFILE','ASSIGNED FTO','START DATE',
     'CURRENT PHASE','SET STATUS','TRAINEE EMAIL','PHASE START DATE','SHIFT'],
    [
      ['Jamie Rivers','STG-01','Paramedic','A','Dana Whitlock', d('2026-06-01'),'Phase 2','Active','jamie.rivers@example.org', d('2026-07-15'),'A'],
      ['Alex Bramble','STG-02','EMT','A','Dana Whitlock', d('2026-05-04'),'Phase 3','Active','alex.bramble@example.org', d('2026-07-01'),'A'],
      ['Priya Okafor','STG-03','Advanced EMT','B','Marcus Vane', d('2026-04-12'),'Phase 4','Active','priya.okafor@example.org', d('2026-08-01'),'B'],
      ['Sam Ledger','STG-04','EMT','A','', '', '','Active','sam.ledger@example.org','','A'],
      ['Rosa Quill','STG-05','Paramedic','C','Marcus Vane', d('2026-01-06'),'Phase 4','Cleared / Independent','rosa.quill@example.org', d('2026-03-01'),'B'],
      ['Theo Marsh','STG-06','Paramedic','A','Dana Whitlock', d('2026-02-02'),'Phase 4','Active','theo.marsh@example.org', d('2026-07-20'),'A']
    ]);

  tab(PORTAL.TAB.ROSTER, ['FTO','EMAIL','LEVEL','ACTIVE'],
    [['Dana Whitlock','dana.whitlock@example.org','Paramedic','Yes'],
     ['Marcus Vane','marcus.vane@example.org','Paramedic','Yes']]);

  tab(PORTAL.TAB.SKILLS,
    ['TRAINEE','SKILL','STAGE','LAST DATE','LAST FTO','LEVEL','READINESS','SIGN-OFF',
     'DOMAIN','SKILL ID','SUCCESSFUL REPS','INDEPENDENT REPS','DISTINCT DATES','DISTINCT FTOS'],
    [
      ['Jamie Rivers','IV access','I', d('2026-08-18'),'Dana Whitlock','Paramedic','SIGNED OFF','SIGNED OFF','Vascular','SK-1',5,3,3,2],
      ['Jamie Rivers','Intubation','A', d('2026-08-17'),'Dana Whitlock','Paramedic','READY FOR VALIDATION','','Airway','SK-2',4,2,2,2],
      ['Jamie Rivers','12-lead acquisition','A', d('2026-08-12'),'Dana Whitlock','Paramedic','IN PROGRESS','','Cardiac','SK-3',3,1,2,1],
      ['Jamie Rivers','Needle decompression','','','','Paramedic','NOT STARTED','','Trauma','SK-4',0,0,0,0],
      ['Alex Bramble','Bag-valve-mask','I', d('2026-08-15'),'Dana Whitlock','EMT','SIGNED OFF','SIGNED OFF','Airway','SK-5',6,4,4,2],
      ['Alex Bramble','Tourniquet','A', d('2026-08-16'),'Dana Whitlock','EMT','READY FOR VALIDATION','','Trauma','SK-6',3,3,3,2],
      ['Priya Okafor','Vascular access','I', d('2026-08-14'),'Marcus Vane','Advanced EMT','SIGNED OFF','SIGNED OFF','Vascular','SK-7',8,5,5,3],
      ['Theo Marsh','IV access','I', d('2026-08-10'),'Dana Whitlock','Paramedic','SIGNED OFF','SIGNED OFF','Vascular','SK-1',6,4,3,2],
      ['Theo Marsh','Intubation','I', d('2026-08-12'),'Dana Whitlock','Paramedic','SIGNED OFF','SIGNED OFF','Airway','SK-2',5,3,3,2]
    ]);

  tab(PORTAL.TAB.QUEUE,
    ['READY DATE','TRAINEE','SKILL ID','DOMAIN','SKILL','EVIDENCE SUMMARY','DECISION',
     'DECIDED BY','DECISION DATE','EXPIRATION','RATIONALE','RECORD STATUS','LAST EVIDENCE DATE','REQUEST ID'],
    [
      [d('2026-08-17'),'Jamie Rivers','SK-2','Airway','Intubation','4 of 4 successful   2 of 2 independent   2 of 2 separate days   2 of 2 different FTOs','','','','','','OPEN', d('2026-08-17'),'STG-QR-1'],
      [d('2026-08-16'),'Alex Bramble','SK-6','Trauma','Tourniquet','3 of 3 successful   3 of 3 independent   3 of 3 separate days   2 of 2 different FTOs','','','','','','OPEN', d('2026-08-16'),'STG-QR-2']
    ]);

  tab(PORTAL.TAB.EVAL,
    ['TIMESTAMP','FTO','TRAINEE','LEVEL','PHASE','SHIFT DATE','ASSESSMENT','TREATMENT',
     'COMMUNICATION','DOCUMENTATION','SCENE LEADERSHIP','PROFESSIONALISM','STRENGTH','IMPROVE',
     'CLINICAL DISAGREEMENT','ADVANCEMENT REVIEW'],
    [
      [d('2026-08-18'),'Dana Whitlock','Jamie Rivers','Paramedic','Phase 2', d('2026-08-18'),4,4,3,3,4,5,
       'Ran the airway on a long resuscitation without prompting and kept the crew calm throughout.',
       'Radio reports are still rushed. Practise the handover out loud before keying up.', 'Yes', 'No'],
      [d('2026-08-16'),'Dana Whitlock','Alex Bramble','EMT','Phase 3', d('2026-08-16'),4,3,4,3,3,4,
       'Applied a tourniquet quickly and correctly on a chaotic scene.',
       'Slow down the primary survey. Say the findings out loud.', 'No', 'No'],
      // Deliberately the same day as the row above. The portal flags the pair
      // and keeps both, which is what it does with a real double submission.
      [d('2026-08-16'),'Dana Whitlock','Alex Bramble','EMT','Phase 3', d('2026-08-16'),4,3,4,4,3,4,
       'Second submission for the same shift. Documentation rating corrected after review.',
       'Same as above. Filed again because the first had the wrong rating.', 'No', 'No'],
      // The evaluation that asked for Theo's release review (raised on 12 below).
      [d('2026-08-16'),'Dana Whitlock','Theo Marsh','Paramedic','Phase 4', d('2026-08-16'),5,4,5,4,5,5,
       'Ran a cardiac arrest start to finish without prompting.',
       'Keep handovers to the receiving nurse this tight.', 'No', 'Yes']
    ]);

  // The tracker's 72-hour decision queue, in the layout the tracker writes,
  // with the item Jamie's 08-18 evaluation would have raised for the Medical
  // Director, and the two-key release (owner decision D-2: Paramedic only).
  // Theo (Paramedic, Phase 4) has every skill signed off and the Division
  // Chief's key on 16, so the tracker marked Theo's open review AWAITING MEDICAL
  // DIRECTOR: Theo cannot be cleared until the Medical Director's key is filed. Priya (Advanced EMT,
  // Phase 4) is released on the Division key alone.
  tab(PORTAL.TAB.DECISION_QUEUE,
    ['Raised','TRAINEE','What it is','OWNER','Due','DECISION','DECIDED BY','Decided on','STATUS'],
    [[d('2026-08-18'),'Jamie Rivers','Clinical disagreement : Medical Director review',
      'Division Chief of Training', d('2026-08-21'),'','','',''],
     [d('2026-08-16'),'Theo Marsh','Advancement review',
      'Division Chief of Training', d('2026-08-19'),'','AWAITING MEDICAL DIRECTOR','','']]);
  // Rule K2 (round 8): the Medical Director key counts only from the Medical
  // Director on record on 90 PERSON REGISTRY (production header). Invented people.
  tab(PERSON_REGISTRY_TAB_V1,
    ['PERSON ID','TYPE','DISPLAY NAME','NORMALIZED NAME','EMPLOYEE ID','EMAIL','CERT LEVEL','SHIFT',
     'TRAINS EMT','TRAINS AEMT','TRAINS PARAMEDIC','ROLE','ACTIVE','SOURCE','CREATED','NOTES'],
    [['STG-P1','LEADER','Staging Medical Director','staging medical director','','medical.director@example.org','','','','','',
      'Medical Director','Y','STAGING (invented)','',''],
     ['STG-P2','LEADER','Staging Division Chief','staging division chief','','division.lead@example.org','','','','','',
      'Division Chief of Training','Y','STAGING (invented)','','']]);
  tab(PORTAL.TAB.DECISIONS,
    ['TIMESTAMP','FILED BY','ROLE','TRAINEE','ITEM TYPE','DECISION','RATIONALE','EFFECTIVE DATE','PHASE AT DECISION'],
    [[d('2026-08-17'),'Staging Division Chief','Division Chief of Training','Theo Marsh','Advancement review','Released',
      'STAGING (invented): Phase 4 objectives met and every matrix skill signed off.','','Phase 4'],
     [d('2026-08-17'),'Staging Division Chief','Division Chief of Training','Priya Okafor','Advancement review','Released',
      'STAGING (invented): Phase 4 objectives met; an Advanced EMT needs the Division key only.','','Phase 4']]);

  // Skill minimums, shaped like the live catalog (every live row is 1/1/1/1).
  tab(PORTAL_CATALOG_TAB,
    ['SKILL ID','DOMAIN','SKILL','EMT REQUIRED','AEMT REQUIRED','PARAMEDIC REQUIRED','ACTIVE',
     'ALLOWED CONTEXT','MIN SUCCESSFUL REPS','MIN INDEPENDENT REPS','MIN DISTINCT DATES','MIN DISTINCT FTOS'],
    [['SK-1','Vascular','IV access','No','Yes','Yes','Yes','Patient care',1,1,1,1],
     ['SK-2','Airway','Intubation','No','No','Yes','Yes','Patient care',1,1,1,1],
     ['SK-3','Cardiac','12-lead acquisition','No','Yes','Yes','Yes','Patient care',1,1,1,1],
     ['SK-4','Trauma','Needle decompression','No','No','Yes','Yes','Patient care',1,1,1,1],
     ['SK-5','Airway','Bag-valve-mask','Yes','Yes','Yes','Yes','Patient care',1,1,1,1],
     ['SK-6','Trauma','Tourniquet','Yes','Yes','Yes','Yes','Patient care',1,1,1,1],
     ['SK-7','Vascular','Vascular access','No','Yes','Yes','Yes','Patient care',1,1,1,1]]);

  tab(PORTAL.TAB.REFLECT, ['TIMESTAMP','TRAINEE','WHAT WENT WELL','WHAT WAS HARD','WHAT I WANT TO WORK ON'],
    [[d('2026-08-11'),'Jamie Rivers','The arrest finally felt like it clicked.',
      'Radio reports still rush me.','Slowing down my handover.']]);

  // The last four columns are production's (rule U reads RESOLUTION (TCO));
  // OWNER is stamped the way the tracker stamps it on every new concern.
  tab(PORTAL.TAB.URGENT, ['TIMESTAMP','CALLED?','YOUR NAME','TRAINEE INVOLVED','WHAT HAPPENED','ACTION TAKEN',
                          'RESOLUTION (TCO)','DATE CLOSED','STATUS','OWNER'],
    [[d('2026-08-17'),'Yes','Dana Whitlock','Alex Bramble',
      'Drew the correct medication at the wrong concentration. Caught on the second check before administration. No patient harm; the trainee identified it without prompting.',
      'Held from medication administration pending review.','','','','Division Chief of Training']]);

  tab(PORTAL.TAB.COACHING, ['DATE','TRAINEE','FROM','NOTE','ACKNOWLEDGED'],
    [[d('2026-08-18'),'Jamie Rivers','Dana Whitlock',
      'Radio reports still rushed. Practise MIST before keying up. Otherwise a strong shift.',''],
     [d('2026-08-16'),'Alex Bramble','Dana Whitlock',
      'Good tourniquet work. Slow the primary survey down.','YES']]);

  // Shaped like the live log where the counts depend on it (cleanup P9,
  // P10): TIMESTAMP and SHIFT DATE (the tracker's counts read SHIFT DATE),
  // STAGE in the tracker's letters (O, A, P, I) and VALIDATION RESULT saying
  // which rows the tracker accepted. Only ACCEPTED rows count, as in the
  // tracker's matrix rebuild; Theo Marsh's three rows below (a LEGACY IMPORT
  // row, a REJECTED row and a row with no result) count toward nothing.
  var ev = function (day, trainee, fto, skill, id, stage, outcome, note, rid, result) {
    return [d(day), d(day), trainee, fto, skill, id, stage, outcome, note, rid, result];
  };
  tab(PORTAL.TAB.EVIDENCE,
    ['TIMESTAMP','SHIFT DATE','TRAINEE','FTO','SKILL','SKILL ID','STAGE','OUTCOME','NOTE','SOURCE RESPONSE ID','VALIDATION RESULT'],
    [
      ev('2026-08-17','Jamie Rivers','Dana Whitlock','Intubation','SK-2','I','Successful',
         'First-pass success on a difficult airway. Called for the bougie unprompted.','STG-R-104','ACCEPTED'),
      ev('2026-08-12','Jamie Rivers','Marcus Vane','Intubation','SK-2','A','Successful',
         'Second attempt after a failed first pass. Recognised the problem and corrected the angle.','STG-R-098','ACCEPTED'),
      ev('2026-08-18','Jamie Rivers','Dana Whitlock','IV access','SK-1','I','Successful',
         'Two attempts, both patent, on a dehydrated patient with poor veins.','STG-R-106','ACCEPTED'),
      ev('2026-08-16','Alex Bramble','Dana Whitlock','Tourniquet','SK-6','I','Successful',
         'Applied high and tight without prompting. Time to control under a minute.','STG-R-101','ACCEPTED'),
      ev('2026-02-20','Theo Marsh','Dana Whitlock','Intubation','SK-2','I','Successful',
         'Carried over from the paper skills sheet.','STG-R-020','LEGACY IMPORT : paper skills sheet'),
      ev('2026-07-30','Theo Marsh','Dana Whitlock','Intubation','SK-2','P','Successful',
         'Logged by an officer not on the roster that day.','STG-R-077','REJECTED : FTO not on roster'),
      ev('2026-08-02','Theo Marsh','Marcus Vane','Intubation','SK-2','P','Successful',
         'Logged before the tracker checked it.','STG-R-081','')
    ]);

  tab(PORTAL.TAB.SIGNOFF,
    ['SIGN-OFF DATE','TRAINEE','SKILL','SKILL ID','SIGNED OFF BY','RATIONALE'],
    [[d('2026-08-18'),'Jamie Rivers','IV access','SK-1','chief@example.org',
      'Five successful attempts across three separate shifts with two different FTOs. Watched the last one myself.']]);

  tab(PORTAL.TAB.AUDIT, ['WHEN','WHAT','WHO','DETAIL','VERSION'], []);

  // Drop the default "Sheet1" Google creates with every new spreadsheet.
  try {
    var sheet1 = book.getSheetByName('Sheet1');
    if (sheet1 && book.getSheets().length > 1) book.deleteSheet(sheet1);
  } catch (eSheet1) {}

  forgetTabsV1_();
  props.setProperty(PORTAL.PROPERTY_TARGET, book.getId());
  props.setProperty(PORTAL.PROPERTY_MODE, PORTAL.MODE_STAGING);
  // Remembered so pointAtStaging() can bring you back from production
  // without rebuilding the sandbox and losing what you were looking at.
  props.setProperty('PORTAL_STAGING_SPREADSHEET_ID', book.getId());
  // Off in staging. A sandbox user tapping a form card would otherwise land
  // on the real production form, and a submission there is a live write.
  props.setProperty('PORTAL_FORM_LINKS', 'OFF');

  var me = whoIsAskingV1_();
  if (me) {
    props.setProperty('PORTAL_DIVISION_EMAILS', me);
    props.setProperty('PORTAL_SUPERVISORS', JSON.stringify({}));
  }

  var msg = 'STAGING READY\n\n' +
    'Spreadsheet : ' + book.getName() + '\n' +
    'Link        : ' + book.getUrl() + '\n\n' +
    (archivedUrl ? 'Previous sandbox archived (not deleted):\n  ' + archivedUrl + '\n\n' : '') +
    'The portal now points at this sandbox. Six invented trainees, two\n' +
    'invented FTOs. Nothing here is a personnel record and nothing of yours\n' +
    'was opened to build it.\n\n' +
    (me ? 'You (' + me + ') are set as Training Division so you can see that view.\n' +
          'To try another role, run viewAsTrainee, viewAsFTO, viewAsDivision,\n' +
          'viewAsSupervisor or viewAsMedical.\n\n' : '') +
    'Form links are OFF here, so the cards show without opening the real\n' +
    'production forms. Run enableFormLinks() if you want them live.\n\n' +
    'Re-run setUpStaging() to reuse this sandbox. Pass "NEW" only when you\n' +
    'truly want another book.\n\n' +
    'Next: Deploy > New deployment > Web app, then open the URL.';
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

/** Lets one account preview another role while testing in staging.
 *  Refuses outside staging, so it can never become a production backdoor. */
function switchRoleForTestingV1(role) {
  requireOwnerRunV1_('switchRoleForTestingV1');
  requireStagingV1_('switch role');
  var r = String(role || '').toUpperCase();
  var props = PropertiesService.getScriptProperties();
  var me = whoIsAskingV1_();
  if (!me) throw new Error('Google is not naming this account, so there is nothing to switch.');

  props.setProperty('PORTAL_DIVISION_EMAILS', '');
  props.setProperty('PORTAL_MEDICAL_EMAILS', '');
  props.setProperty('PORTAL_SUPERVISORS', JSON.stringify({}));

  var book = targetBookV1_();
  function setCell(tabName, findCol, matchRow, emailCol) {
    var sh = book.getSheetByName(tabName);
    if (sh) sh.getRange(matchRow, emailCol).setValue(me);
  }

  if (r === 'DIVISION')        props.setProperty('PORTAL_DIVISION_EMAILS', me);
  else if (r === 'MEDICAL')    props.setProperty('PORTAL_MEDICAL_EMAILS', me);
  else if (r === 'SUPERVISOR') props.setProperty('PORTAL_SUPERVISORS', JSON.stringify({ me: 'A' }).replace('"me"', '"' + me + '"'));
  else if (r === 'FTO')        setCell(PORTAL.TAB.ROSTER, 'EMAIL', PORTAL.HEADER_ROW + 1, 2);
  else if (r === 'TRAINEE')    setCell(PORTAL.TAB.MASTER, 'TRAINEE EMAIL', PORTAL.HEADER_ROW + 1, 9);
  else throw new Error('Use TRAINEE, FTO, DIVISION, SUPERVISOR or MEDICAL.');

  PEOPLE_CACHE_V1 = null;
  forgetTabsV1_();
  var msg = 'You are now viewing as ' + r + '. Reload the portal.';
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

/** Where is this portal pointed, and can it write. Read-only. */
function portalStatusV1() {
  requireOwnerRunV1_('portalStatusV1');
  var id = '';
  try { id = targetIdV1_(); } catch (e) { id = '(not set)'; }
  var msg = 'PORTAL STATUS\n\n' +
    'Version   : ' + PORTAL.VERSION + '\n' +
    'Mode      : ' + safeModeV1_() + (mayWriteV1_() ? '  (writes allowed)' : '  (READ ONLY)') + '\n' +
    'Target    : ' + id + '\n' +
    'Signed in : ' + (whoIsAskingV1_() || '(Google is not saying)');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

/* ---------------------------------------------------------------- *
 *  Role preview, one click each
 *
 *  The Run dropdown cannot pass arguments, so each role gets its own
 *  no-argument function. Pick one, run it, reload the portal.
 *  All of them refuse outside staging.
 * ---------------------------------------------------------------- */

function viewAsTrainee()    { requireOwnerRunV1_('viewAsTrainee'); return switchRoleForTestingV1('TRAINEE'); }
function viewAsFTO()        { requireOwnerRunV1_('viewAsFTO'); return switchRoleForTestingV1('FTO'); }
function viewAsDivision()   { requireOwnerRunV1_('viewAsDivision'); return switchRoleForTestingV1('DIVISION'); }
function viewAsSupervisor() { requireOwnerRunV1_('viewAsSupervisor'); return switchRoleForTestingV1('SUPERVISOR'); }
function viewAsMedical()    { requireOwnerRunV1_('viewAsMedical'); return switchRoleForTestingV1('MEDICAL'); }
