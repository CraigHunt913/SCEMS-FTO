/**
 * Pointing the portal at the live tracker.
 *
 * The architecture this file makes possible, stated plainly:
 *
 *   The forms write. The portal reads.
 *
 * Nothing in the live system changes to bring this portal online. The nine
 * forms keep their triggers, keep their destinations, and keep writing to the
 * same tabs they always have. The portal opens that spreadsheet READ ONLY,
 * shows each person only their own part of it, and hands them the one form
 * their situation calls for. Every write path in this project checks
 * mayWriteV1_() first and refuses in PRODUCTION mode, so there is no code path
 * from this portal to a live record.
 *
 * Pointing at production is deliberately a two-step act. You set the id by
 * hand in Project Settings, then run the function. Neither step happens by
 * default and neither happens by accident.
 */

var PORTAL_PROD_ID_PROPERTY = 'PORTAL_PRODUCTION_SPREADSHEET_ID';

/** Read the live tracker, write nothing.
 *
 *  Before this will run you must add, in Project Settings > Script Properties:
 *    PORTAL_PRODUCTION_SPREADSHEET_ID = the live tracker's id
 *  It is not stored in this file, so a copy of this code cannot reach your
 *  production data on its own. */
function pointAtProductionReadOnly() {
  requireOwnerRunV1_('pointAtProductionReadOnly');
  var props = PropertiesService.getScriptProperties();
  var raw = String(props.getProperty(PORTAL_PROD_ID_PROPERTY) || '').trim();
  if (!raw) {
    throw new Error('Set the script property ' + PORTAL_PROD_ID_PROPERTY +
      ' to the live tracker first. Project Settings > Script Properties > ' +
      'Add script property. Paste the whole address of the spreadsheet if you ' +
      'like; the id is picked out of it. This function will not guess which ' +
      'spreadsheet you mean.');
  }
  // Paste the address bar, paste the id, paste the bit in between - all fine.
  var id = spreadsheetIdFromV1_(raw);
  if (!id) {
    throw new Error('There is no spreadsheet id in "' + raw + '". Open the ' +
      'tracker and copy its address out of the address bar, then put that in ' +
      PORTAL_PROD_ID_PROPERTY + '. Nothing was changed.');
  }

  var name = '', opened = null;
  try { opened = SpreadsheetApp.openById(id); name = opened.getName(); }
  catch (e) {
    throw new Error('Cannot open ' + id + ' — ' + (e.message || e) +
      '. Nothing was changed.');
  }
  // Phase 3b PR1: opening is not enough. A spreadsheet without the tracker's
  // core tabs would make every screen an empty programme.
  var lacks = missingCoreTabsV1_(opened);
  if (lacks.length) {
    throw new Error('"' + name + '" (' + id + ') opened, but it has no ' + lacks.join(' or ') +
      ' tab, so it is not the Field Training tracker. Check that ' + PORTAL_PROD_ID_PROPERTY +
      ' is the live tracker\'s address, or put the tab back under its exact name. ' +
      'Nothing was changed.');
  }
  // JI5 (review PR1-HDR): nor one whose core tab has no readable header row.
  var badHeaders = unreadableCoreHeadersV1_(opened);
  if (badHeaders.length) {
    throw new Error('"' + name + '" (' + id + ') opened, but ' + badHeaders.map(function (u) {
      return 'on ' + u.tab + ' ' + u.why; }).join('; and ') + ', so every screen would read it as ' +
      'nobody. Check that ' + PORTAL_PROD_ID_PROPERTY + ' is the live tracker\'s address, or put the ' +
      'title and header rows back (row ' + PORTAL.HEADER_ROW + ' holds the column names). Nothing was changed.');
  }

  var previous = props.getProperty(PORTAL.PROPERTY_TARGET) || '(none)';
  props.setProperty(PORTAL.PROPERTY_TARGET, id);
  props.setProperty(PORTAL.PROPERTY_MODE, PORTAL.MODE_PRODUCTION);

  // setUpStaging switches the form links OFF, because a sandbox user tapping
  // a form card would land on the REAL form and submit a live row. That reason
  // dies the moment this portal is pointed at the real tracker - but the
  // property does not, and a hard OFF beats the mode. Left alone it means
  // every screen shows "Form links are switched off in this mode" and nobody
  // can reach a form from the portal at all. So leaving staging clears it.
  var linksWere = String(props.getProperty('PORTAL_FORM_LINKS') || '').toUpperCase();
  if (linksWere === 'OFF') props.deleteProperty('PORTAL_FORM_LINKS');
  PEOPLE_CACHE_V1 = null;
  forgetTabsV1_();

  return noteV1_('POINTED AT PRODUCTION, READ ONLY\n\n' +
    'Spreadsheet : ' + name + '\n' +
    'Was pointed at: ' + previous + '\n\n' +
    'Mode is now PRODUCTION. Every write in this portal refuses in this mode:\n' +
    '  approving a sign-off, filing a reflection, acknowledging coaching,\n' +
    '  switching role for testing.\n' +
    'The forms are unaffected and remain the way anything gets written.\n\n' +
    (linksWere === 'OFF'
      ? 'The form links were switched off for the sandbox and are back on now.\n' +
        'That switch exists so a practice user cannot submit to a real form,\n' +
        'and it has no reason to survive the move here.\n\n'
      : '') +
    'Run productionReadinessCheck() next to see what the portal can and\n' +
    'cannot find before you send anyone the link.');
}

/** Switch the real tracker on.
 *
 *  PRODUCTION shows people their records and refuses every action. That is
 *  the right place to start and the wrong place to stop: a portal nobody can
 *  do anything in is a spreadsheet with a nicer font.
 *
 *  This opens exactly three things, and only for the person entitled to each:
 *  a trainee acknowledging their own coaching note, a trainee filing their
 *  own reflection, and the Training Division approving a sign-off with a
 *  typed reason. Every one still checks the role, still refuses a row that
 *  lives in another spreadsheet, and now writes to the audit log - which
 *  PRODUCTION mode was silently discarding.
 *
 *  It refuses if going live would only mean a live empty portal. */
function goLive() {
  requireOwnerRunV1_('goLive');
  var props = PropertiesService.getScriptProperties();
  var mode = safeModeV1_();

  var id = '';
  try { id = targetIdV1_(); } catch (e) {
    throw new Error('This portal is not pointed at anything yet. Run START. ' +
      'Nothing was changed.');
  }
  if (mode === PORTAL.MODE_STAGING || targetIsStagingBookV1_()) {
    throw new Error('This portal is pointed at the practice spreadsheet, not ' +
      'your tracker. Writes already work here. Run pointAtProductionReadOnly() ' +
      'first, look at what it can see, then run goLive(). Nothing was changed.');
  }
  if (!modeIsSetV1_()) {
    throw new Error('PORTAL_MODE is not set, so this portal is read only by default. ' +
      'Run pointAtProductionReadOnly() first, look at what it can see, then run ' +
      'goLive(). Nothing was changed.');
  }
  if (mode === PORTAL.MODE_LIVE) {
    return noteV1_('Already live.\n\nSpreadsheet : ' + safeTargetNameV1_() +
      '\n\nRun goReadOnly() to put it back to look-but-do-not-touch.');
  }

  // Refuse to go live into a portal nobody can use.
  var stop = [];
  var missing = [];
  Object.keys(PORTAL.TAB).forEach(function (k) {
    var tn = PORTAL.TAB[k];
    // The portal's own tabs. It makes these itself; their absence is not a
    // reason to refuse the mode, it is a thing to do on the way in.
    if (tn === PORTAL.TAB.COACHING || tn === PORTAL.TAB.AUDIT ||
        tn === PORTAL.TAB.ACKS) return;
    // Read tolerantly where used; never a reason to refuse the mode.
    if (portalTabIsTolerantV1_(tn)) return;
    if (!readTabV1_(tn).ok) missing.push(tn);
  });
  if (missing.length) {
    stop.push(missing.length + ' tab(s) the portal reads are not in this ' +
      'spreadsheet: ' + missing.join(', '));
  }

  var canSignIn = 0;
  try {
    rosterActivePeopleV1_().forEach(function (p) {
      if (p.email.indexOf('@') > 0) canSignIn++; });
  } catch (e) {}
  if (!canSignIn) {
    stop.push('nobody on the roster has an address, so no training officer ' +
      'could be recognised');
  }

  if (stop.length) {
    throw new Error('Not going live yet.\n\n  ' + stop.join('\n  ') +
      '\n\nRun START; it names the one thing to do about it. Nothing was changed.');
  }

  // Somewhere to record what people do. This is not decoration: allowing a
  // decision and keeping no record of who made it is worse than not allowing
  // it, and auditV1_ returns quietly when the tab is absent - so without this
  // the mode would promise a log it was not writing.
  var auditState = ensureAuditLogV1_();
  if (auditState === 'failed') {
    throw new Error('Not going live. There is nowhere to record what people ' +
      'do: the tab ' + PORTAL.TAB.AUDIT + ' is not in this spreadsheet and ' +
      'could not be created. Allowing a sign-off and keeping no record of who ' +
      'approved it is worse than not allowing it. Nothing was changed.');
  }

  // Somewhere to record a finding having been seen. Same reasoning as the
  // audit log: a screen that offers to record an acknowledgment and then puts
  // it nowhere is worse than one that does not offer it.
  if (!ensureAckLogV1_()) {
    throw new Error('Not going live. The tab ' + PORTAL.TAB.ACKS + ' is not in ' +
      'this spreadsheet and could not be created, so the Training Division ' +
      'could say it had seen a finding and nothing would record that it had. ' +
      'Nothing was changed.');
  }

  // Coaching notes need a home before FTOs can file them from Tonight.
  if (!ensureCoachingLogV1_()) {
    throw new Error('Not going live. The tab ' + PORTAL.TAB.COACHING + ' is not in ' +
      'this spreadsheet and could not be created, so coaching filed from Field Training ' +
      'would have nowhere to live. Nothing was changed.');
  }

  props.setProperty(PORTAL.PROPERTY_MODE, PORTAL.MODE_LIVE);
  PEOPLE_CACHE_V1 = null;
  forgetTabsV1_();
  auditV1_('MODE', whoIsAskingV1_(), 'PRODUCTION -> LIVE');

  var trainees = 0;
  try { trainees = traineesV1_().filter(function (t) { return !t.closed; }).length; } catch (e) {}

  return noteV1_([
    'LIVE.',
    '',
    'Spreadsheet : ' + safeTargetNameV1_(),
    'Signed in   : ' + (whoIsAskingV1_() || 'Google is not naming this account'),
    '',
    canSignIn + ' training officer(s) and ' + trainees + ' active trainee(s) can be recognised.',
    '',
    'WHAT JUST BECAME POSSIBLE',
    '  Training Division can record a sign-off (permanent log + queue closed).',
    '  Training Division can advance phase, clear for the truck, close training, and enroll a trainee.',
    '  Training Division can assign who trains whom.',
    '  An FTO can file a coaching note; the trainee can acknowledge it.',
    '  Self-reflection still uses the Self-reflection form in LIVE (not the practice screen).',
    '',
    (auditState === 'created'
      ? 'A tab called ' + PORTAL.TAB.AUDIT + ' has been added to record who does\n' +
        'what. It was not there, and without it those actions would have been\n' +
        'allowed and never written down. No existing tab was touched.'
      : 'Each of those is written to ' + PORTAL.TAB.AUDIT + ' under the name of\n' +
        'whoever did it. PRODUCTION mode was discarding those entries.'),
    '',
    'WHAT THIS DID NOT DO',
    '  Monday status cards, weekly roll-up, and supervisor digests.',
    '  Those are sent by the TRACKER Apps Script project, not this portal.',
    '  In the tracker project: whichMode(), then goLive(), then installTriggers().',
    '  Portal goLive only opens this desk for writing.',
    '',
    '  Importing, merging and switching role still only run against the',
    '  practice spreadsheet, whatever mode this is in.',
    '',
    'NOW DEPLOY',
    '  Deploy > Manage deployments > pencil > Version: New version > Deploy',
    '  A deployment serves the code as it was when you deployed it, so this',
    '  switch does not reach the people using the link until you do that.',
    '',
    'To step back at any time: goReadOnly()'
  ].join('\n'));
}

/** Makes sure there is somewhere to record what people do.
 *
 *  Additive and nothing else: it adds one tab that belongs to the portal, and
 *  it never touches a tab that is already there. Returns 'present', 'created'
 *  or 'failed'. */
function ensureAuditLogV1_() {
  try {
    var book = targetBookV1_();
    if (book.getSheetByName(PORTAL.TAB.AUDIT)) return 'present';
    var sh = book.insertSheet(PORTAL.TAB.AUDIT);
    sh.getRange(1, 1).setValue(
      'Who did what in the portal. Written by the portal; do not edit or sort.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 5)
      .setValues([['WHEN', 'WHAT', 'WHO', 'DETAIL', 'VERSION']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
    forgetTabsV1_();
    return 'created';
  } catch (e) { return 'failed'; }
}

/** Back to look-but-do-not-touch, on the same spreadsheet. */
function goReadOnly() {
  requireOwnerRunV1_('goReadOnly');
  var props = PropertiesService.getScriptProperties();
  // The practice spreadsheet is STAGING on the remembered sandbox, not the
  // mode name alone: STAGING pointed at any other book is set to PRODUCTION
  // here like everything else, rather than told it is practice.
  if (isPracticeV1_()) {
    return noteV1_('This portal is on the practice spreadsheet. Nothing here ' +
      'is anybody\'s record, so there is nothing to protect. Run ' +
      'pointAtProductionReadOnly() to look at the real one.');
  }
  props.setProperty(PORTAL.PROPERTY_MODE, PORTAL.MODE_PRODUCTION);
  PEOPLE_CACHE_V1 = null;
  forgetTabsV1_();
  return noteV1_('READ ONLY again.\n\nSpreadsheet : ' + safeTargetNameV1_() +
    '\n\nPeople can still see their records. Acknowledging coaching, filing a ' +
    'reflection and approving a sign-off all refuse again.\n\nDeploy a new ' +
    'version for this to reach the people using the link.');
}

/** Go back to the sandbox. */
function pointAtStaging() {
  requireOwnerRunV1_('pointAtStaging');
  var props = PropertiesService.getScriptProperties();
  var id = spreadsheetIdFromV1_(props.getProperty('PORTAL_STAGING_SPREADSHEET_ID'));
  if (!id) {
    throw new Error('No staging sandbox is remembered. Run setUpStaging() to ' +
      'build a fresh one.');
  }
  props.setProperty(PORTAL.PROPERTY_TARGET, id);
  props.setProperty(PORTAL.PROPERTY_MODE, PORTAL.MODE_STAGING);
  PEOPLE_CACHE_V1 = null;
  forgetTabsV1_();
  return noteV1_('Back on the staging sandbox. Writes are allowed again.');
}

/** A read-only report on whether the portal can serve the target it is
 *  pointed at. It opens tabs and forms and reports. It changes nothing. */
function productionReadinessCheck() {
  requireOwnerRunV1_('productionReadinessCheck');
  var lines = [];
  function say(s) { lines.push(s); }

  var id = '';
  try { id = targetIdV1_(); } catch (e) { return noteV1_('Not pointed anywhere yet. ' + (e.message || e)); }

  var book = null, bookName = '';
  try { book = SpreadsheetApp.openById(id); bookName = book.getName(); }
  catch (e) { return noteV1_('Cannot open ' + id + ' — ' + (e.message || e)); }

  say('READINESS CHECK  (read only, nothing was changed)');
  say('');
  say('Target : ' + bookName);
  say('Mode   : ' + safeModeV1_() + (mayWriteV1_() ? '  WRITES ALLOWED' : '  read only'));
  say('You    : ' + (whoIsAskingV1_() || 'Google is not naming this account'));
  say('');

  // Phase 3b PR1: every reader refuses a book without the core tabs
  // (NOT_A_TRACKER), so list what this one has and stop.
  var lacks = missingCoreTabsV1_(book);
  // JI5 (review PR1-HDR): a core tab with no readable header row is refused
  // the same way (targetBookV1_), so it stops here too.
  var badHeaders = lacks.length ? [] : unreadableCoreHeadersV1_(book);
  if (lacks.length || badHeaders.length) {
    if (lacks.length) say('NOT THE TRACKER: it opened, but it has no ' + lacks.join(' or ') + ' tab.');
    badHeaders.forEach(function (u) {
      say('NOT READABLE AS THE TRACKER: on ' + u.tab + ' ' + u.why + '.');
    });
    if (badHeaders.length) say('Row ' + PORTAL.HEADER_ROW + ' holds the column names; rows 1 to ' + (PORTAL.HEADER_ROW - 1) + ' are the title block.');
    say('Every screen refuses it and nothing can be written, rather than show an empty programme.');
    say('');
    say('TABS');
    Object.keys(PORTAL.TAB).forEach(function (k) {
      var has = false;
      try { has = !!book.getSheetByName(PORTAL.TAB[k]); } catch (e) {}
      say('  ' + (has ? 'ok       ' : 'MISSING  ') + PORTAL.TAB[k]);
    });
    return noteV1_(lines.join('\n'));
  }

  say('TABS');
  // COACHING and AUDIT are the portal's own, not part of the tracker. Against
  // a live book it cannot create them and does not try. Reporting them as
  // "missing" alongside a real source tab reads as breakage when it is not.
  var optional = [PORTAL.TAB.COACHING, PORTAL.TAB.AUDIT].concat(PORTAL_TOLERANT_TABS_V1);
  var missing = [], absentOptional = [];
  Object.keys(PORTAL.TAB).forEach(function (k) {
    var name = PORTAL.TAB[k];
    var t = readTabV1_(name);
    if (!t.ok) {
      if (optional.indexOf(name) >= 0) { absentOptional.push(name); say('  not made ' + name + '  (optional)'); }
      else { missing.push(name); say('  MISSING  ' + name); }
      return;
    }
    say('  ok       ' + name + '  (' + t.rows.length + ' rows, ' +
        t.headers.filter(String).length + ' named columns)');
  });
  say('');

  say('PEOPLE');
  try {
    PEOPLE_CACHE_V1 = null;
    forgetTabsV1_();
    var p = portalPeopleV1_();
    say('  training division : ' + (p.division.length || 'none set'));
    say('  medical director  : ' + (p.medical.length || 'none set'));
    say('  supervisors       : ' + (Object.keys(p.supervisors).length || 'none set'));
    say('  FTOs on roster    : ' + Object.keys(p.ftos).length);
    say('  trainees with email: ' + Object.keys(p.trainees).length);
    var me = resolveViewerV1_(whoIsAskingV1_());
    say('  you resolve to    : ' + me.role + (me.ok ? '' : '  (' + me.why + ')'));
  } catch (e) { say('  could not resolve people: ' + (e.message || e)); }
  say('');

  say('TRAINEES WITHOUT AN EMAIL  (they cannot sign in)');
  try {
    var noEmail = traineesV1_().filter(function (t) { return !t.closed && !t.email; });
    if (!noEmail.length) say('  none');
    noEmail.forEach(function (t) { say('  ' + t.name); });
  } catch (e) { say('  could not read the master: ' + (e.message || e)); }
  say('');

  say('FORMS');
  say('  links are ' + (formLinksLiveV1_() ? 'LIVE' : 'OFF'));
  PORTAL_FORMS.forEach(function (f) {
    var line = '  ' + (f.retired ? 'RETIRED  ' : 'ok       ') + f.key;
    var dest = '';
    try { dest = String(FormApp.openById(f.id).getDestinationId() || ''); } catch (e) { dest = '?'; }
    if (dest === '?') line += '  (could not read)';
    else if (!dest) line += '  NO RESPONSE DESTINATION';
    else if (dest !== id) line += '  writes to a DIFFERENT spreadsheet';
    else line += '  writes here';
    if (f.retired) line += '  — ' + f.retiredWhy;
    say(line);
  });
  say('');

  say('WHAT TO DO');
  if (missing.length) {
    say('  ' + missing.length + ' source tab(s) are not in this spreadsheet:');
    missing.forEach(function (n) { say('    ' + n); });
    say('  The screens that use them will be empty.');
  } else {
    say('  Every source tab is present.');
  }
  if (absentOptional.length) {
    say('  ' + absentOptional.join(' and ') + ' have not been made. They are the');
    say('  portal\'s own and it will not create them in a live spreadsheet.');
    say('  Coaching notes have nowhere to live until one exists; nothing else');
    say('  depends on them.');
  }

  var noEmail = 0, retiredCount = 0;
  try {
    rosterPeopleV1_().forEach(function (p) {
      if (!p.active) { retiredCount++; return; }
      if (p.email.indexOf('@') < 1) noEmail++;
    });
  } catch (e) {}
  if (retiredCount) {
    say('  ' + retiredCount + ' on the roster are marked as no longer here. They keep ' +
        'their');
    say('  history, they are not counted below, and they cannot sign in.');
  }
  if (noEmail) {
    say('  ' + noEmail + ' on the roster have no address, so none of them can sign');
    say('  in. Run suggestFtoEmails() to see the accounts they have actually');
    say('  been submitting from.');
  }

  try {
    // Phase 3b PR2: one response once, and only those with nothing on the logs.
    var fw = waitingFormResponsesV1_();
    if (fw.waiting) {
      say('  ' + fw.waiting + ' form response(s) are sitting in response tabs in this');
      say('  spreadsheet with nothing matching them in the logs (of ' + fw.total + ' response(s)');
      say('  in ' + fw.rows + ' row(s)). Run unprocessedResponses() to see them.');
    }
    // JI6: handover card responses are not intake; said once, as a count.
    var hoLine = handoverLineV1_(fw.handover);
    if (hoLine) say('  Not counted: ' + hoLine);
  } catch (e) {}

  // Phase 3c P3 (read only): a PERSON ID on 19 SKILL EVIDENCE LOG whose 90
  // PERSON REGISTRY name is nobody on file - what a rename that missed the
  // registry leaves behind. Archived trainees are on file (17 TRAINEE ARCHIVE).
  try {
    var gaps = registryNameGapsV1_();
    var gapLine = registryNameGapsLineV1_(gaps);
    if (gapLine) {
      say('  ' + gapLine + '.');
      say('  The tracker counts those rows for that registry name, so they are on nobody\'s');
      say('  skills matrix and in nobody\'s record. Put the person\'s current name on that');
      say('  ' + PERSON_REGISTRY_TAB_V1 + ' row (DISPLAY NAME and NORMALIZED NAME), or undoRename.');
    } else if (gaps.why) {
      say('  Not checked: ' + gaps.why);
    }
  } catch (e) {
    // Said, not swallowed: an unread check is not a clean one.
    say('  Not checked: whether each PERSON ID used on ' + PORTAL.TAB.EVIDENCE + ' belongs to a ' +
        PERSON_REGISTRY_TAB_V1 + ' name on file (' + String((e && e.message) || e) + ').');
  }

  return noteV1_(lines.join('\n'));
}

/** Where is this portal pointed and what can it do. Safe to run any time. */
function whereAmI() { requireOwnerRunV1_('whereAmI'); return portalStatusV1(); }

/** Every setting this portal reads, what it holds, and what it means.
 *
 *  There are several properties now and two of them take a spreadsheet
 *  address, pointing in opposite directions - one is read from, one is
 *  written to. This is the screen that makes that visible instead of leaving
 *  it to be remembered. Read only. */
function showSettings() {
  requireOwnerRunV1_('showSettings');
  var props = PropertiesService.getScriptProperties();
  function get(k) { return String(props.getProperty(k) || ''); }
  function nameOf(id) {
    if (!id) return '';
    try { return SpreadsheetApp.openById(id).getName(); } catch (e) { return '(cannot open)'; }
  }

  var target = '';
  try { target = targetIdV1_(); } catch (e) { target = ''; }

  var lines = ['PORTAL SETTINGS  (read only)', '',
    'Version : ' + PORTAL.VERSION +
      (typeof PORTAL_BUILD === 'string' ? '   build ' + PORTAL_BUILD : ''),
    'Signed in : ' + (whoIsAskingV1_() || 'Google is not naming this account'),
    '', '--- WHERE IT IS POINTED ---', ''];

  lines.push('Reads and writes : ' + (target || 'NOT SET'));
  lines.push('                   ' + (target ? nameOf(target) : ''));
  lines.push('Mode             : ' + safeModeV1_() +
    (mayWriteV1_() ? '   writes allowed' : '   READ ONLY'));
  lines.push('');

  var prod = spreadsheetIdFromV1_(get(PORTAL_PROD_ID_PROPERTY));
  lines.push(PORTAL_PROD_ID_PROPERTY);
  lines.push('  ' + (prod || '(not set)') + (prod ? '   ' + nameOf(prod) : ''));
  lines.push('  The live tracker. pointAtProductionReadOnly() points here.');
  lines.push('');

  var stg = spreadsheetIdFromV1_(get('PORTAL_STAGING_SPREADSHEET_ID'));
  lines.push('PORTAL_STAGING_SPREADSHEET_ID');
  lines.push('  ' + (stg || '(not set)') + (stg ? '   ' + nameOf(stg) : ''));
  lines.push('  The practice sandbox. pointAtStaging() goes back to it.');
  lines.push('');

  lines.push('--- THE OTHER SPREADSHEETS, READ FROM ---');
  lines.push('');
  lines.push(PORTAL_OTHER_IDS_PROPERTY);
  var others = [];
  try { others = otherBookIdsV1_(); } catch (e) { others = []; }
  if (!others.length) lines.push('  (none listed)');
  others.forEach(function (id) { lines.push('  ' + id + '   ' + nameOf(id)); });
  lines.push('  Opened read only. Never written to.');
  lines.push('');

  lines.push('--- THE WRITE GATE ---');
  lines.push('');
  var confirm = spreadsheetIdFromV1_(get(PORTAL_BACKFILL_CONFIRM));
  lines.push(PORTAL_BACKFILL_CONFIRM);
  if (!confirm) {
    lines.push('  (not set)   nothing can be written');
  } else if (confirm === target) {
    lines.push('  ' + confirm + '   ' + nameOf(confirm));
    lines.push('  MATCHES the spreadsheet above. Writing is unlocked.');
  } else {
    lines.push('  ' + confirm + '   ' + nameOf(confirm));
    lines.push('  DOES NOT MATCH. This names ' +
      (others.indexOf(confirm) >= 0 ? 'a spreadsheet being read from' : 'a different spreadsheet') +
      ',');
    lines.push('  and the gate wants the one being written to: ' + (target || 'NOT SET'));
  }
  lines.push('');

  lines.push('--- PEOPLE AND LINKS ---');
  lines.push('');
  lines.push('Training division : ' + (get('PORTAL_DIVISION_EMAILS') || '(none set)'));
  lines.push('Medical director  : ' + (get('PORTAL_MEDICAL_EMAILS') || '(none set)'));
  lines.push('Supervisors       : ' + (get('PORTAL_SUPERVISORS') || '(none set)'));
  var live = false;
  try { live = formLinksLiveV1_(); } catch (e) {}
  lines.push('Form links        : ' + (live ? 'LIVE' : 'OFF'));
  lines.push('');
  lines.push('--- PORTAL ADDRESS ---');
  lines.push('');
  var shortAddr = String(get(PORTAL.PROPERTY_PUBLIC_URL) || '').trim();
  var deployAddr = '';
  try { deployAddr = String(ScriptApp.getService().getUrl() || '').trim(); } catch (eU) {}
  lines.push(PORTAL.PROPERTY_PUBLIC_URL);
  lines.push('  ' + (shortAddr || '(not set — people get the long deployment URL)'));
  lines.push('  Short link for the crew (Sites Hub or county vanity).');
  lines.push('  Run setPortalShortAddress("https://…") to save one.');
  lines.push('  Suggested: ' + PORTAL.DEFAULT_HUB_URL);
  lines.push('');
  lines.push('Deployment URL');
  lines.push('  ' + (deployAddr || '(not deployed yet, or ScriptApp cannot see it)'));
  lines.push('  Embed this behind the Sites page. Do not hand it out if a short address is set.');

  return noteV1_(lines.join('\n'));
}

/* ---------------------------------------------------------------- *
 *  Short portal address
 *
 *  The Apps Script web-app URL is a long /macros/s/… string. Staff should
 *  open a short Sites (or county) link that embeds that deployment. These
 *  runners store and report that short address.
 * ---------------------------------------------------------------- */

/** URL people should open. Short property first, else the live deployment. */
function portalPublicUrlV1_() {
  var set = '';
  try {
    set = String(PropertiesService.getScriptProperties()
      .getProperty(PORTAL.PROPERTY_PUBLIC_URL) || '').trim();
  } catch (e) {}
  if (set) return set;
  try {
    var live = String(ScriptApp.getService().getUrl() || '').trim();
    if (live) return live;
  } catch (e2) {}
  return '';
}

/**
 * Save the short address people should use (Sites Hub or county redirect).
 * Example: setPortalShortAddress('https://sites.google.com/view/scemsfieldtraininghub/home')
 */
function setPortalShortAddress(url) {
  requireOwnerRunV1_('setPortalShortAddress');
  var u = String(url == null ? '' : url).trim();
  if (!u) {
    throw new Error('Paste the short https address (Sites page or county link). ' +
      'Nothing was saved.\n\nSuggested: ' + PORTAL.DEFAULT_HUB_URL);
  }
  if (!/^https:\/\//i.test(u)) {
    throw new Error('The short address must start with https://. Nothing was saved.');
  }
  if (/\s/.test(u)) {
    throw new Error('That does not look like one address. Nothing was saved.');
  }
  PropertiesService.getScriptProperties().setProperty(PORTAL.PROPERTY_PUBLIC_URL, u);
  try { auditV1_('PORTAL SHORT URL', whoIsAskingV1_() || '', u); } catch (eA) {}
  return noteV1_('Short portal address saved.\n\n' + u +
    '\n\nHand this link to the crew. Embed the long deployment URL behind your ' +
    'Sites page (or county redirect), then Redeploy → New version when the ' +
    'deployment URL changes.\n\nRun portalAddress() any time to see both.');
}

/** Forget the short address; portalAddress() falls back to the deployment URL. */
function clearPortalShortAddress() {
  requireOwnerRunV1_('clearPortalShortAddress');
  PropertiesService.getScriptProperties().deleteProperty(PORTAL.PROPERTY_PUBLIC_URL);
  return noteV1_('Short portal address cleared.\n\n' +
    'People will see the long deployment URL until you set another with ' +
    'setPortalShortAddress("https://…").');
}

/**
 * What to give people, and how to shorten it.
 * Safe to run any time. Writes nothing.
 */
function portalAddress() {
  requireOwnerRunV1_('portalAddress');
  var shortAddr = '';
  try {
    shortAddr = String(PropertiesService.getScriptProperties()
      .getProperty(PORTAL.PROPERTY_PUBLIC_URL) || '').trim();
  } catch (e) {}
  var deployAddr = '';
  try { deployAddr = String(ScriptApp.getService().getUrl() || '').trim(); } catch (e2) {}

  var lines = ['PORTAL ADDRESS', '',
    'Give the crew this link:',
    '  ' + (shortAddr || deployAddr || '(none yet — deploy the web app, then set a short address)'),
    ''];

  if (shortAddr) {
    lines.push('Short address is set (' + PORTAL.PROPERTY_PUBLIC_URL + ').');
    lines.push('Deployment URL (embed behind Sites, do not hand out):');
    lines.push('  ' + (deployAddr || '(not visible from this project yet)'));
  } else {
    lines.push('No short address is set yet. The long Apps Script URL is what people get.');
    lines.push('');
    lines.push('TO SHORTEN IT');
    lines.push('  1. Deploy → Manage deployments → copy the Web app URL.');
    lines.push('  2. Put that URL in a Google Sites page (Insert → Embed), or a county redirect.');
    lines.push('  3. Run:');
    lines.push('       setPortalShortAddress("' + PORTAL.DEFAULT_HUB_URL + '")');
    lines.push('     or paste your own https Sites / vanity address.');
    if (deployAddr) {
      lines.push('');
      lines.push('Current deployment URL:');
      lines.push('  ' + deployAddr);
    }
  }
  lines.push('');
  lines.push('Also: clearPortalShortAddress()  ·  showSettings()');
  return noteV1_(lines.join('\n'));
}
