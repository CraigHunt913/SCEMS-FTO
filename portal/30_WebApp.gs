/**
 * The web app entry point.
 *
 * doGet serves the HTML shell ONLY. It does not open the spreadsheet, forms,
 * or Drive. Touching those during doGet is what produces Google's grey
 * createOAuthDialog iframe that never paints Field Training.
 *
 * Identity + payload load after the page is up, via refreshV1() / google.script.run.
 */

function doGet(e) {
  var boot = {
    version: PORTAL.VERSION +
      (typeof PORTAL_BUILD === 'string' ? '  build ' + PORTAL_BUILD : ''),
    mode: safeModeV1_(),
    deferred: true,
    viewer: { email: '', role: PORTAL.ROLE.NONE, name: '', ok: false, why: '' },
    data: {},
    error: '',
    errorCode: '',
    mayWrite: false
  };
  // Whether a target is configured is a script property, not a spreadsheet
  // open, so it is safe here. Whether the book opens is refreshV1's to say.
  try { targetIdV1_(); }
  catch (exT) {
    boot.error = String((exT && exT.message) || exT);
    boot.errorCode = (exT && exT.portalCode) || '';
  }
  // False here, always: no write is accepted from a viewer without a named
  // role (D17), and the role is resolved by refreshV1 (reading the roster
  // opens the spreadsheet, which doGet must not do). BOOT.viewer.role is NONE
  // until then. The page paints nothing that writes before refreshV1 answers,
  // and takes mayWrite from that answer.
  boot.mayWrite = false;
  // Naming the visitor does not open Spreadsheets. Safe during doGet.
  try {
    var email = whoIsVisitingV1_();
    if (email) boot.viewer.email = email;
  } catch (ex) {}

  var t = portalTemplateV1_();
  t.boot = JSON.stringify(boot);

  var page = t.evaluate();
  page.setTitle(PORTAL.TITLE);
  page.addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
  page.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  return page;
}

function safeModeV1_() { try { return modeV1_(); } catch (e) { return 'UNSET'; } }

/** For the page: would an everyday write be accepted? mayWriteV1_() is what
 *  every write checks (LIVE, or STAGING on the remembered sandbox); the mode
 *  name alone is not the answer, because STAGING pointed anywhere else is read
 *  only. Reads script properties only. False when it cannot be worked out. */
function safeMayWriteV1_() { try { return mayWriteV1_() === true; } catch (e) { return false; } }

/** The page, from wherever it lives.
 *
 *  Pasted as separate files, the page is an HTML file named Index. Pasted as
 *  the single combined file, it is a string constant the build put there.
 *  Same source either way; this is the one line that has to know which. */
function portalTemplateV1_() {
  if (typeof PORTAL_PAGE_HTML === 'string' && PORTAL_PAGE_HTML) {
    return HtmlService.createTemplate(PORTAL_PAGE_HTML);
  }
  return HtmlService.createTemplateFromFile('Index');
}

/** Joint review UI-PRE-1: the trainee home says "Not read" for its skills,
 *  with the reason, when 05 SKILLS PROGRESS was not read (skillsUnreadV1_),
 *  instead of counting none signed off. */
function withSkillsUnreadV1_(p) {
  if (p && typeof p === 'object' && !p.error && !p.ambiguous) p.skillsUnread = skillsUnreadV1_();
  return p;
}
function payloadForV1_(viewer) {
  switch (viewer.role) {
    case PORTAL.ROLE.TRAINEE:    return withSkillsUnreadV1_(traineePayloadV1_(viewer));
    case PORTAL.ROLE.FTO:        return ftoPayloadV1_(viewer);
    case PORTAL.ROLE.DIVISION:   return divisionPayloadV1_();
    case PORTAL.ROLE.SUPERVISOR: return supervisorPayloadV1_(viewer);
    case PORTAL.ROLE.MEDICAL:    return medicalPayloadV1_(viewer);
    default:                     return {};
  }
}

/**
 * Run ONCE from the Apps Script editor (Run ▶ authorizePortalNow).
 * Forces Google's permission screens for Sheets / Drive / Forms so the
 * web app is not stuck on a grey OAuth iframe.
 */
function authorizePortalNow() {
  requireOwnerRunV1_('authorizePortalNow');
  var L = ['Field Training — authorizePortalNow', ''];
  try {
    var email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
    L.push('Signed in as: ' + (email || '(unnamed)'));
  } catch (e) { L.push('Session: ' + e); }

  try {
    var id = targetIdV1_();
    var name = SpreadsheetApp.openById(id).getName();
    L.push('Spreadsheet OK: ' + name);
  } catch (e) {
    L.push('Spreadsheet: ' + e + ' — run setUpStaging() or pointAtProductionReadOnly() first if needed.');
  }

  try {
    DriveApp.getRootFolder().getName();
    L.push('Drive OK');
  } catch (e) { L.push('Drive: ' + e); }

  try {
    var probed = false;
    if (typeof PORTAL_FORMS !== 'undefined' && PORTAL_FORMS && PORTAL_FORMS.length && PORTAL_FORMS[0].id) {
      FormApp.openById(PORTAL_FORMS[0].id).getTitle();
      probed = true;
    }
    L.push(probed ? 'Forms OK' : 'Forms: no id to probe (OK — Sheets/Drive still authorized)');
  } catch (e) { L.push('Forms: ' + e); }

  L.push('');
  L.push('Next: Deploy → Manage deployments → Edit → Version: New version → Deploy.');
  L.push('Settings must be: Execute as ME, Who has access: ANYONE WITH A GOOGLE ACCOUNT.');
  L.push('Then open the /exec link again (Incognito if you use multiple Google accounts).');
  var msg = L.join('\n');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg.slice(0, 1400)); } catch (e2) {}
  return msg;
}

/* ---------------- actions ---------------- */
/* Each re-resolves the viewer server-side. A client cannot act as someone
   else by sending a different name, because the name it sends is ignored. */

/** A row this portal can actually write to.
 *
 *  Screens read across every listed spreadsheet, so a row on screen may live
 *  in another book entirely and carry no row number here. Writing to a number
 *  that came from somewhere else would put a value in an unrelated record, so
 *  every write asks for this first. */
function requireLocalRowV1_(t, row, what) {
  var r = Number(row);
  if (!r || r < t.firstDataRow || r > t.firstDataRow + t.rows.length - 1) {
    throw new Error('Cannot ' + what + '. That row is not in this spreadsheet - ' +
      'it was read from another one. Bring it across first, or make the change ' +
      'where the row actually lives.');
  }
  return r;
}

/** Trainee acknowledges a coaching note. */
function ackCoachingV1(row) {
  // Phase 3b I4: under the portal lock, so the "already acknowledged?" check
  // and the write are one step (a second tab or a retry writes nothing).
  return withPortalWriteLockV1_(function () { return ackCoachingUnlockedV1_(row); });
}

function ackCoachingUnlockedV1_(row) {
  requireWritableV1_('acknowledge a coaching note');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.TRAINEE) throw new Error('Only the trainee may acknowledge their own coaching.');
  refuseIfTraineeAmbiguousV1_(viewer.traineeName);     // rule K1
  var t = readTabV1_(PORTAL.TAB.COACHING);
  if (!t.ok) throw new Error('No coaching log.');
  var r = requireLocalRowV1_(t, row, 'acknowledge that coaching note');
  var idx = r - t.firstDataRow;
  if (normNameV1_(t.rows[idx][t.col['TRAINEE']]) !== normNameV1_(viewer.traineeName)) {
    throw new Error('That coaching note belongs to someone else.');
  }
  // Rule W: acknowledged already (a retry, a second tab): nothing is written.
  if (t.col['ACKNOWLEDGED'] !== undefined &&
      String(t.rows[idx][t.col['ACKNOWLEDGED']] == null ? '' : t.rows[idx][t.col['ACKNOWLEDGED']]).trim().toUpperCase() === 'YES') {
    return alreadySavedV1_('That acknowledgement');
  }
  t.sheet.getRange(r, t.col['ACKNOWLEDGED'] + 1).setValue('YES');
  forgetTabsV1_();
  auditRequiredV1_('COACHING ACKNOWLEDGED', viewer.email, 'row ' + r,
    'Your acknowledgement was recorded.');
  return 'Acknowledged.';
}

/** Trainee files a reflection — in STAGING only.
 *
 *  Two reasons it is not allowed against the real tracker, and each on its own
 *  would be enough.
 *
 *  03 SELF-REFLECTION RAW is a form-response tab. The self-reflection FORM
 *  writes it, that form has a trigger and a destination, and the tracker reads
 *  what lands there. A second writer into the same tab is a second version of
 *  the truth, and this portal was never meant to be one.
 *
 *  And this write was positional — date, name, three answers, in that order,
 *  into whatever columns happened to be there. The column order of a form
 *  response tab belongs to the form, and Google mints a fresh one on every
 *  relink. One added question and a reflection would file itself into the
 *  wrong columns of somebody's permanent record, quietly.
 *
 *  So: STAGING only, where the flow can be practised end to end, and mapped by
 *  header even there, because a practice run that exercises a different shape
 *  from the real one proves nothing. */
function submitReflectionV1(answers, writeId) {
  return withPortalWriteLockV1_(function () { return submitReflectionUnlockedV1_(answers, writeId); });
}

function submitReflectionUnlockedV1_(answers, writeId) {
  requireStagingV1_('file a reflection from inside the portal');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.TRAINEE) throw new Error('Only a trainee may file a reflection.');
  refuseIfTraineeAmbiguousV1_(viewer.traineeName);     // rule K1

  var a = answers || {};
  // A reflection with nothing in it is not a reflection (C's D10). Refused
  // before anything is written, whatever the page did or did not check.
  if (!String(a.wentWell == null ? '' : a.wentWell).trim() &&
      !String(a.wasHard == null ? '' : a.wasHard).trim() &&
      !String(a.workOn == null ? '' : a.workOn).trim()) {
    throw new Error('Write something in at least one box. Nothing was filed.');
  }

  var t = readTabV1_(PORTAL.TAB.REFLECT);
  if (!t.ok) throw new Error('No reflection log.');

  // Rule W: the same submission again (a retry, a second tab) writes nothing.
  var once = writeIdCacheKeyV1_('reflection', viewer.email, writeId);
  if (writeIdSeenV1_(once) || reflectionRepeatedV1_(t, viewer.traineeName, a)) {
    return alreadySavedV1_('Your reflection');
  }

  var byHeader = {};
  byHeader[headerNameV1_(t, ['TIMESTAMP', 'DATE'])] = new Date();
  byHeader[headerNameV1_(t, ['TRAINEE', 'TRAINEE NAME', 'NAME'])] = viewer.traineeName;
  byHeader[headerNameV1_(t, ['WHAT WENT WELL', 'WENT WELL'])] = clean_(a.wentWell);
  byHeader[headerNameV1_(t, ['WHAT WAS HARD', 'WAS HARD', 'WHAT WAS DIFFICULT'])] = clean_(a.wasHard);
  byHeader[headerNameV1_(t, ['WHAT I WANT TO WORK ON', 'WORK ON', 'GOALS'])] = clean_(a.workOn);
  delete byHeader[''];

  var row = t.headers.map(function (h) {
    var v = byHeader[String(h).toUpperCase()];
    return v === undefined ? '' : v;
  });
  t.sheet.appendRow(row);
  rememberWriteIdV1_(once);

  var ref = 'RF-' + String(t.sheet.getLastRow());
  forgetTabsV1_();
  auditRequiredV1_('REFLECTION FILED', viewer.email, ref, 'Your reflection was filed (' + ref + ').');
  return { ref: ref, at: new Date().toString() };
}

/* ---------------- shared rule W: one submission, one row ----------------
 *
 * Interface E (Phase 3 D8). A reflection, a coaching note and an
 * acknowledgement are appended rows with no REQUEST ID, so a retried call, a
 * second tab or a second device used to write the same thing twice. Each
 * call carries a writeId the page makes once per intended submission and
 * sends again on a retry. Under the portal lock the write is answered
 * { ok: true, duplicate: true } and NOTHING is written when
 *   (a) the script cache already holds that writeId (6 hours), or
 *   (b) the same signed-in account already wrote the same trainee and the
 *       same words, normalised (for an acknowledgement, the same finding),
 *       within the last 15 minutes - read from the rows already on file, so
 *       it holds without a writeId and when the cache has been emptied.
 * No column is added anywhere. */
var PORTAL_WRITE_ID_SECONDS_V1 = 6 * 60 * 60;
var PORTAL_REPEAT_WINDOW_MS_V1 = 15 * 60 * 1000;

function writeIdCacheKeyV1_(kind, email, writeId) {
  var id = String(writeId == null ? '' : writeId).trim();
  if (!id) return '';
  return ('portal-write|' + kind + '|' + String(email || '').trim().toLowerCase() + '|' + id).slice(0, 240);
}
function writeIdSeenV1_(key) {
  if (!key || typeof CacheService === 'undefined' || !CacheService) return false;
  try { return CacheService.getScriptCache().get(key) != null; } catch (e) { return false; }
}
function rememberWriteIdV1_(key) {
  if (!key || typeof CacheService === 'undefined' || !CacheService) return;
  try { CacheService.getScriptCache().put(key, '1', PORTAL_WRITE_ID_SECONDS_V1); } catch (e) {}
}
/** Words as compared for a repeat: the guard quote clean_ puts before a
 *  leading = + - @ dropped, invisible characters removed, NBSP to space,
 *  runs of space collapsed, trimmed. Case is kept: different words are a
 *  different note. */
function repeatTextV1_(v) {
  return String(v == null ? '' : v).replace(/^'(?=[=+\-@\t\r])/, '')
    .replace(/[\u200B-\u200D\uFEFF\u00C2]/g, '').replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
/** Whether a cell's date is within the last 15 minutes. */
function withinRepeatWindowV1_(v) {
  var d = asDateV1_(v);
  if (!d) return false;
  var age = new Date().getTime() - d.getTime();
  return age >= -60 * 1000 && age <= PORTAL_REPEAT_WINDOW_MS_V1;
}
function alreadySavedV1_(what) {
  return { ok: true, duplicate: true,
    message: 'Already saved. ' + what + ' was on file already, so nothing was written again.' };
}

/** (b) for a reflection: this trainee filed the same words in the last 15
 *  minutes. Only the trainee files their own, so the trainee is the actor. */
function reflectionRepeatedV1_(t, traineeName, a) {
  var whenH = headerNameV1_(t, ['TIMESTAMP', 'DATE']);
  var whoH = headerNameV1_(t, ['TRAINEE', 'TRAINEE NAME', 'NAME']);
  if (!whenH || !whoH) return false;
  var words = [[headerNameV1_(t, ['WHAT WENT WELL', 'WENT WELL']), a.wentWell],
    [headerNameV1_(t, ['WHAT WAS HARD', 'WAS HARD', 'WHAT WAS DIFFICULT']), a.wasHard],
    [headerNameV1_(t, ['WHAT I WANT TO WORK ON', 'WORK ON', 'GOALS']), a.workOn]]
    .filter(function (w) { return !!w[0]; });
  if (!words.length) return false;
  var me = normNameV1_(traineeName);
  for (var i = t.rows.length - 1; i >= 0; i--) {
    var r = t.rows[i];
    if (normNameV1_(r[t.col[whoH]]) !== me) continue;
    if (!withinRepeatWindowV1_(r[t.col[whenH]])) continue;
    var same = words.every(function (w) { return repeatTextV1_(r[t.col[w[0]]]) === repeatTextV1_(w[1]); });
    if (same) return true;
  }
  return false;
}

/** The first of these headers the tab actually has, upper-cased, or ''. */
function headerNameV1_(t, headers) {
  for (var i = 0; i < headers.length; i++) {
    if (t.col[headers[i]] !== undefined) return headers[i];
  }
  return '';
}

/* Sign-off approve / return live in 91_Record.gs — they write the permanent
 *  sign-off log and close the queue row. Staging-only is gone on purpose. */

/** The Training Division records that it has seen a finding.
 *
 *  It does not clear it. Nothing here can, and that is the point: the
 *  doctrine's rule is that a finding is never blanked without the data
 *  changing or a named acknowledgment, so this is the named acknowledgment
 *  and it is all it is. A row is appended saying who saw what, when, in
 *  whose words, and for how long they are asking before it is raised again.
 *
 *  The finding is stored in the words it was shown in. "27 days since an
 *  evaluation" is not the same finding as "34 days since an evaluation", so
 *  acknowledging one cannot silence the other, and when the data moves the
 *  new state surfaces on its own without anybody remembering to look. */
function acknowledgeFindingV1(trainee, finding, note, days, writeId) {
  return withPortalWriteLockV1_(function () {
    return acknowledgeFindingUnlockedV1_(trainee, finding, note, days, writeId);
  });
}

function acknowledgeFindingUnlockedV1_(trainee, finding, note, days, writeId) {
  requireWritableV1_('acknowledge a finding');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may acknowledge a finding.');
  }
  var who = String(trainee || '').trim();
  var what = String(finding || '').trim();
  var why = String(note || '').trim();
  if (!who) throw new Error('No name was given.');
  if (!what) throw new Error('There is no finding on that person to acknowledge.');
  if (reasonVisibleLengthV1_(why) < 8) {
    throw new Error('Say what you are doing about it. It goes on the record in your name, ' +
      'and an acknowledgment with nothing in it is how a problem gets buried.');
  }
  refuseIfTraineeAmbiguousV1_(who);     // rule K1

  var made = ensureAckLogV1_();
  if (!made) {
    throw new Error('Could not open or create ' + PORTAL.TAB.ACKS + ', so nothing was ' +
      'recorded. Nothing is worth acknowledging into a log that is not there.');
  }
  var t = readTabV1_(PORTAL.TAB.ACKS);
  if (!t.ok) throw new Error('No acknowledgment log.');

  // Rule W: the same acknowledgement again (a retry, a second tab) writes nothing.
  var once = writeIdCacheKeyV1_('acknowledgement', viewer.email, writeId);
  if (writeIdSeenV1_(once) || ackRepeatedV1_(t, viewer.email, who, what)) {
    return alreadySavedV1_('Your acknowledgement of "' + what + '" for ' + who);
  }

  var n = ackDaysV1_(days);
  var until = new Date();
  until.setHours(0, 0, 0, 0);
  until.setDate(until.getDate() + n);

  var byHeader = { 'WHEN': new Date(), 'TRAINEE': clean_(who), 'FINDING': clean_(what),
                   'WHO': viewer.email, 'NOTE': clean_(why), 'HOLDS UNTIL': until };
  t.sheet.appendRow(t.headers.map(function (h) {
    var v = byHeader[String(h).toUpperCase()];
    return v === undefined ? '' : v;
  }));
  rememberWriteIdV1_(once);

  forgetTabsV1_();
  auditRequiredV1_('FINDING ACKNOWLEDGED', viewer.email,
    who + ' | ' + what + ' | ' + n + 'd | ' + why.slice(0, 120),
    'Your acknowledgement of "' + what + '" for ' + who + ' was recorded.');
  return { until: until.toDateString(), days: n };
}

/** (b) for an acknowledgement: this account acknowledged the same finding
 *  for the same trainee in the last 15 minutes, whatever the note said. */
function ackRepeatedV1_(t, email, trainee, finding) {
  var c = t.col;
  if (c['WHEN'] === undefined || c['WHO'] === undefined || c['TRAINEE'] === undefined ||
      c['FINDING'] === undefined) return false;
  var me = String(email || '').trim().toLowerCase();
  var tn = normNameV1_(repeatTextV1_(trainee));
  var f = repeatTextV1_(finding);
  for (var i = t.rows.length - 1; i >= 0; i--) {
    var r = t.rows[i];
    if (String(r[c['WHO']] == null ? '' : r[c['WHO']]).trim().toLowerCase() !== me) continue;
    if (normNameV1_(repeatTextV1_(r[c['TRAINEE']])) !== tn) continue;
    if (repeatTextV1_(r[c['FINDING']]) !== f) continue;
    if (withinRepeatWindowV1_(r[c['WHEN']])) return true;
  }
  return false;
}

/** One person's whole record: the most recent submission of each kind, then
 *  every earlier one, in full. Read only in every mode — it opens nothing and
 *  writes nothing, so it is safe against the live tracker.
 *
 *  Authorisation is decided here, from the signed-in account. The browser
 *  sends a name; if the viewer is not entitled to that name's record, no
 *  record is built. A trainee asking for someone else gets a refusal, not a
 *  filtered version of the answer. */
function recordV1(traineeName) {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (!viewer.ok) throw new Error(viewer.why || 'This account is not recognised.');

  var name = String(traineeName || '').trim();
  // A name of only invisible characters is no name: it would match every row
  // filed with the Trainee field blank.
  if (!normNameV1_(name)) throw new Error('No name was given.');

  var scope = recordScopeV1_(viewer, name);
  if (!scope) throw new Error('You are not able to open that record.');

  // Rule K1 (Phase 3b I1): a name on more than one active master row. The
  // trainee and an FTO get the notice and nothing joined by the name; the
  // Training Division and the Medical Director get the record, under the caution.
  var k = traineeK1V1_(name);
  if (k.ambiguous && viewer.role !== PORTAL.ROLE.DIVISION && viewer.role !== PORTAL.ROLE.MEDICAL) {
    auditV1_('RECORD OPENED', viewer.email, name + ' | K1 notice only');
    return { name: name, ambiguous: true, notice: K1_NOTICE_V1, sections: [], timeline: [], total: 0,
             duplicates: 0, partial: true, scopeNote: '', warnings: otherBookWarningsV1_() };
  }

  var rec = recordForV1_(name, scope);
  rec.partial = scope.length < PORTAL_SOURCES.length;
  rec.scopeNote = rec.partial
    ? 'You are seeing only the parts of this record your role covers.' : '';
  rec.ambiguous = k.ambiguous;
  rec.caution = k1CautionV1_(k);
  // A listed other spreadsheet that was left out (trashed, cannot be opened,
  // a tab that failed to read) is said on this screen too, never by file id.
  rec.warnings = otherBookWarningsV1_();
  // Phase 3c P5: a category whose tab could not be read is said, not left out
  // (the screen shows these as 'Not in this record').
  rec.unreadLines = (rec.unread || []).map(unreadSourceLineV1_);
  auditV1_('RECORD OPENED', viewer.email, name + ' | ' + scope.join(','));
  return rec;
}

/** Refreshes the current role's payload without a page reload.
 *  Also the first real load after doGet's deferred shell.
 *
 *  Returns { viewer, data, mode, mayWrite, portalUrl, error, errorCode }.
 *  mayWrite is true only when an everyday write would be accepted (LIVE, or
 *  STAGING on the remembered sandbox, the tracker readable, and a viewer
 *  with a named role); the page
 *  keeps BOOT.mayWrite current from it rather than guessing from the mode. */
function refreshV1() {
  var viewer, payload = {}, err = '', code = '', email = '';
  try { email = whoIsVisitingV1_(); } catch (exE) { email = ''; }
  try {
    viewer = resolveViewerV1_(email);
    payload = viewer.ok ? payloadForV1_(viewer) : {};
    // Drive would not say whether the tracker is in the trash. The book
    // opened, so the screen is shown, with that said beside it.
    var trashWarn = trashUnconfirmedWarningV1_();
    if (trashWarn && payload && typeof payload === 'object') {
      payload.warnings = (Array.isArray(payload.warnings) ? payload.warnings : []).concat([trashWarn]);
    }
    // A listed other spreadsheet in the trash or that cannot be opened is left
    // out of every screen, and every role is told so (D11).
    var otherWarn = viewer.ok ? otherBookWarningsV1_() : [];
    if (otherWarn.length && payload && typeof payload === 'object') {
      payload.warnings = (Array.isArray(payload.warnings) ? payload.warnings : []).concat(otherWarn);
    }
  } catch (ex) {
    // An unreachable, trashed or unconfigured tracker lands here with a code.
    // The page gets the reason and NO payload: an empty programme, zeros, or
    // "you are not on the roster" would each be a false statement.
    err = String((ex && ex.message) || ex);
    code = (ex && ex.portalCode) || '';
    viewer = { email: email, role: PORTAL.ROLE.NONE, name: '', ok: false, why: err };
    payload = {};
  }
  return {
    viewer: { email: viewer.email, role: viewer.role, name: viewer.name,
              ok: viewer.ok, why: viewer.why },
    data: payload,
    mode: safeModeV1_(),
    // No write can be accepted while the tracker cannot be read, or from a
    // visitor with no named role (unnamed, or not on any list: D17).
    mayWrite: !err && !!viewer.ok && viewer.role !== PORTAL.ROLE.NONE && safeMayWriteV1_(),
    portalUrl: portalPublicUrlV1_(),
    error: err,
    errorCode: code
  };
}

/** Blocks a leading = + - @ so submitted text cannot become a formula. */
function clean_(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

/**
 * Training Division brings a new trainee into Field Training from the web app.
 *
 * Writes one row to 01 TRAINEE MASTER and refreshes Trainee LIST choices on
 * the registered Google Forms so the forms already in service offer them.
 */
/** addTraineeV1, under the portal lock (B-07). */
function addTraineeV1(payload) {
  return withPortalWriteLockV1_(function () { return addTraineeUnlockedV1_(payload); });
}

function addTraineeUnlockedV1_(payload) {
  requireWritableV1_('add a trainee');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may add a trainee from Field Training.');
  }
  var req = parseAddTraineeRequestV1_(payload || {});
  if (!req || !req.name) throw new Error('Type their full name.');
  if (!req.email) throw new Error('Type their work email — that is how they sign in.');
  if (!req.level) {
    throw new Error('Pick a level: EMT, Advanced EMT, or Paramedic.');
  }

  var plan = addTraineePlanV1_([req]);
  if (plan.problem) throw new Error(plan.problem);
  if (plan.already.length) {
    throw new Error(plan.already[0].name + ' is already on the trainee master.');
  }
  if (plan.closed.length) {
    throw new Error(plan.closed[0].name +
      ' is closed/released on the master. Re-opening them is a person decision in the tracker.');
  }
  if (plan.clash.length) {
    throw new Error(plan.clash[0].req.email + ' already belongs to ' +
      plan.clash[0].owner.name + '.');
  }
  if (plan.badFto.length) {
    throw new Error((plan.badFto[0].fto || 'That officer') +
      ' is not on the active FTO roster. Add them with addFto first, or leave FTO blank.');
  }
  if (plan.incomplete.length || !plan.add.length) {
    throw new Error('Name, email, and level are required.');
  }

  LAST_FORM_SYNC_V1 = null;
  applyAddTraineePlanV1_(plan);
  var sync = LAST_FORM_SYNC_V1;
  auditRequiredV1_('TRAINEE ADDED', viewer.email, req.name + ' | ' + req.level + ' | ' + req.email,
    req.name + ' was added to ' + PORTAL.TAB.MASTER + '.');
  // Short message for the phone; full note is in Executions / Logger. It says
  // what happened to the forms, because "on the existing forms" after a refresh
  // that was skipped or failed sends people to a dropdown without the name.
  return {
    ok: true,
    name: req.name,
    level: req.level,
    formsRefreshed: !!(sync && sync.ok && sync.forms > 0),
    message: req.name + ' is in Field Training. ' + formSyncSentenceV1_(sync, req.name)
  };
}

/** The portal's own log. It is a WRITE, so it obeys the same rule everything
 *  else does: in PRODUCTION this portal puts nothing in the live book, not
 *  even a note about itself. Read paths call this too, which is exactly why
 *  the check has to be here and not only on the actions.
 *
 *  Returns '' when the entry was written (or the mode writes nothing), and
 *  otherwise the reason it was not. It used to swallow every failure, so a
 *  decision whose audit entry never landed was reported as a plain success.
 *  An action that changes a record goes through auditRequiredV1_, which tells
 *  the person; a read (opening a record, pulling a report) logs and goes on. */
function auditV1_(what, who, detail) {
  if (!mayWriteV1_()) return '';
  try {
    var sh = targetBookV1_().getSheetByName(PORTAL.TAB.AUDIT);
    if (!sh) {
      // Additive and nothing else: the same portal-owned tab goLive creates.
      if (ensureAuditLogV1_() === 'failed') {
        return PORTAL.TAB.AUDIT + ' is not in this spreadsheet and could not be created';
      }
      sh = targetBookV1_().getSheetByName(PORTAL.TAB.AUDIT);
      if (!sh) return PORTAL.TAB.AUDIT + ' is not in this spreadsheet';
    }
    sh.appendRow([new Date(), what, who || '(unidentified)',
                  String(detail || '').slice(0, 400), PORTAL.VERSION]);
    return '';
  } catch (e) {
    var why = String((e && e.message) || e);
    try { Logger.log('PORTAL AUDIT NOT WRITTEN: ' + what + ' | ' + why); } catch (eL) {}
    return why;
  }
}

/** The audit entry for an action that changed a record. If it cannot be
 *  written the person is told - after the change, which DID happen, so the
 *  message says so and says not to repeat it. Success is only reported when
 *  the change and its audit entry are both on file. */
function auditRequiredV1_(what, who, detail, done) {
  var fail = auditV1_(what, who, detail);
  if (!fail) return;
  throw new Error(String(done || 'The change was made.') + '\n\nBUT the portal could not ' +
    'write its audit entry for it (' + fail + '), so ' + PORTAL.TAB.AUDIT + ' does not record ' +
    'who did this. The change itself WAS made: do not repeat it. Tell the owner of this ' +
    'portal so the audit log can be put right.');
}
