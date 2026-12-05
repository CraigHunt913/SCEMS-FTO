/**
 * SCEMS Field Training Tracker — 30_ingestion
 *
 * A form response arriving, and the ledger that makes replaying one safe.
 *
 *
 * What the blocks these came from used to say, kept because for several
 * of them it is the only record of why they exist:
 *
 *   Durable response ingestion: the processing ledger, idempotency on
 *   form ID + response ID (never sheet row numbers), the form-submit
 *   routers, replay, and scheduled reconciliation.
 *   TWO EVENT SHAPES EXIST AND ARE HANDLED EXPLICITLY
 *   - Spreadsheet-destination forms (eval, reflection, urgent, decision,
 *   combined skills history) fire onHubFormSubmit with e.range/e.values.
 *   Sheets events carry no response ID, so the ledger key is a
 *   deterministic content key: formId (resolved from the destination
 *   sheet) + submission timestamp + a digest of the values. A trigger
 *   retry reproduces the identical key and is skipped.
 *   - Form-bound triggers (level skills forms, handover) fire with
 *   e.response and use the real FormApp response ID.
 *   The double-processing defect is closed here: onHubFormSubmit consults
 *   the form-ownership map and REFUSES to process a submission whose form
 *   is owned by a form-bound handler, recording SKIPPED_OWNED instead of
 *   writing junk REJECTED rows.
 */

var LEDGER_STATES_V20_1 = ['RECEIVED', 'VALIDATED', 'PROCESSED', 'FAILED', 'RETRIED',
                           'RECONCILED', 'SKIPPED_DUPLICATE', 'SKIPPED_OWNED', 'QUARANTINED',
                           'FAILED_AFTER_WRITE'];

/* v20.2 — why FAILED_AFTER_WRITE exists.
 *
 * Both ingestion handlers write durable rows and THEN send mail. When the
 * mail step threw, the catch stamped 'FAILED' over the 'VALIDATED' that
 * recorded the write having happened. Apps Script then retried, the retry
 * read 'FAILED', concluded nothing had been written, and mirrored the same
 * response a second time.
 *
 * The states are not interchangeable: FAILED means nothing durable landed
 * and a replay is safe; FAILED_AFTER_WRITE means the record IS in the sheet
 * and only the notification failed. Both are non-terminal, so both still
 * appear in the exception report — but only one of them may be replayed
 * blind.
 *
 * This is the mail-quota interaction: a consumer MailApp quota running out
 * mid-day is precisely a throw after the write, so quota exhaustion used to
 * duplicate every form response it touched. */
var LEDGER_WROTE_ALREADY_V20_2 = ['VALIDATED', 'FAILED_AFTER_WRITE'];

/* ---------------------------------------------------------------- *
 *  Ledger primitives
 * ---------------------------------------------------------------- */

/** Deterministic key for a Sheets form-submit event. Stable across
 *  trigger retries; independent of row number. */
function ledgerKeyForSheetEventV20_1_(e) {
  var sheet = e.range.getSheet();
  var ts = e.values && e.values[0] ? String(e.values[0]) : '';
  var digest = Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,
      (e.values || []).join(''), Utilities.Charset.UTF_8)).slice(0, 16);
  return 'SHEET-' + sheet.getSheetId() + '-' + ts.replace(/[^0-9]/g, '').slice(0, 14) + '-' + digest;
}

/** Looks a ledger key up. Returns the row number or 0. Read-only. */
function ledgerFindV20_1_(key) {
  var t = readTableV20_1_(TAB.LEDGER, 4);
  if (!t.ok) return 0;
  var ci = t.col['LEDGER KEY'];
  for (var i = 0; i < t.rows.length; i++) {
    if (String(t.rows[i][ci] || '') === key) return t.firstDataRow + i;
  }
  return 0;
}

/** Appends a ledger entry. The ledger is append-plus-state-update only;
 *  entries are never deleted. Returns the row written. */
function ledgerOpenV20_1_(key, formId, responseId, formTitle, kind) {
  var res = appendRowsHeaderMappedV20_1_(TAB.LEDGER, 4, [{
    'LEDGER KEY': key, 'FORM ID': formId || '', 'RESPONSE ID': responseId || '',
    'FORM TITLE': formTitle || '', 'KIND': kind || '', 'RECEIVED AT': new Date(),
    'STATE': 'RECEIVED', 'DETAIL': '', 'EVENTS WRITTEN': '', 'PROCESSED AT': '',
    'WRITER VERSION': SCEMS_WRITER_VERSION
  }], ['LEDGER KEY', 'STATE']);
  return res.firstRow;
}

/** Updates one ledger row's state and detail. */
function ledgerSetV20_1_(row, state, detail, eventsWritten) {
  if (!row) return;
  var t = readTableV20_1_(TAB.LEDGER, 4);
  if (!t.ok) return;
  var sh = t.sheet;
  if (t.col['STATE'] !== undefined) sh.getRange(row, t.col['STATE'] + 1).setValue(state);
  if (detail !== undefined && t.col['DETAIL'] !== undefined) {
    sh.getRange(row, t.col['DETAIL'] + 1).setValue(sanitizeCellV20_1_(String(detail).slice(0, 500)));
  }
  if (eventsWritten !== undefined && t.col['EVENTS WRITTEN'] !== undefined) {
    sh.getRange(row, t.col['EVENTS WRITTEN'] + 1).setValue(sanitizeCellV20_1_(String(eventsWritten)));
  }
  if (t.col['PROCESSED AT'] !== undefined) sh.getRange(row, t.col['PROCESSED AT'] + 1).setValue(new Date());
}

/** True when the ledger has this key in a terminal success state.
 *  Used for duplicate suppression on trigger retries. */
function ledgerAlreadyDoneV20_1_(key) {
  var row = ledgerFindV20_1_(key);
  if (!row) return false;
  var t = readTableV20_1_(TAB.LEDGER, 4);
  var state = String(t.sheet.getRange(row, t.col['STATE'] + 1).getValue() || '');
  return state === 'PROCESSED' || state === 'SKIPPED_DUPLICATE' ||
         state === 'SKIPPED_OWNED' || state === 'RECONCILED';
}

/* ---------------------------------------------------------------- *
 *  Form ownership map : which handler owns which form
 * ---------------------------------------------------------------- */

/** Titles of forms whose submissions are handled by FORM-BOUND triggers.
 *  onHubFormSubmit must never process these, even when their responses
 *  also land in a destination sheet. */
function formTitlesOwnedByFormTriggersV20_1_() {
  return formBoundTriggerPlanV20_2_().map(function (p) { return p.title; });
}

/** The single source of truth for form-bound triggers: which form title is
 *  handled by which handler.
 *
 *  v20.2 fix. This list and the installer had drifted apart.
 *  formTitlesOwnedByFormTriggersV20_1_ named SKILLS_COMBINED, so
 *  onHubFormSubmit refused those submissions and wrote SKIPPED_OWNED to the
 *  ledger saying "Handled by the form-bound trigger" — but
 *  repairAllTriggersNow only ever bound the three per-level skills forms.
 *  Nothing was handling the combined form, so every skill logged through it
 *  was dropped, and the ledger recorded the loss as a successful handoff.
 *
 *  Both the installer and the health check read this array now, so the two
 *  cannot drift again. */
function formBoundTriggerPlanV20_2_() {
  return [
    { title: FORM_TITLES.SKILLS_COMBINED, handler: 'onSkillsGridSubmitV20' },
    { title: FORM_TITLES.SKILLS_EMT,      handler: 'onSkillsGridSubmitV20' },
    { title: FORM_TITLES.SKILLS_AEMT,     handler: 'onSkillsGridSubmitV20' },
    { title: FORM_TITLES.SKILLS_PMD,      handler: 'onSkillsGridSubmitV20' },
    { title: FORM_TITLES.HANDOVER,        handler: 'onHandoverSubmitV19' }
  ];
}

/** Resolves the destination sheet of a Sheets form event to a stored
 *  form. Returns { formId, title, emailCollection } or empty strings when
 *  unknown. v20.8 (Phase 3b T-N2): emailCollection is the form's email
 *  collection type as text ('VERIFIED', 'RESPONDER_INPUT', ...), or '' when it
 *  cannot be read; only 'VERIFIED' makes an Email Address answer a verified
 *  email (decisionResponseV20_8_). */
function formForDestinationSheetV20_1_(sheet) {
  var out = { formId: '', title: '', emailCollection: '' };
  try {
    var url = sheet.getFormUrl && sheet.getFormUrl();
    if (url) {
      var f = FormApp.openByUrl(url);
      out.formId = f.getId();
      out.title = String(f.getTitle() || '').trim();
      try { out.emailCollection = String(f.getEmailCollectionType() || ''); } catch (eT) {}
      return out;
    }
  } catch (e) {}
  return out;
}

function storedFormIdsV20_1_() {
  try {
    return JSON.parse(PropertiesService.getScriptProperties().getProperty('FORM_IDS') || '[]');
  } catch (e) { return []; }
}

/* ---------------------------------------------------------------- *
 *  Router : spreadsheet-destination forms
 * ---------------------------------------------------------------- */

/** Classifies a Sheets form event by its destination sheet headers.
 *  Explicit, logged; the value-count guessing fallback is retired. */
function classifySheetEventV20_1_(sheet) {
  var headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getDisplayValues()[0]
    .map(function (h) { return String(h || '').trim(); });
  var h2 = headers[1] || '';
  if (skillsResponseHeadersV20_8_(headers)) return 'skill-combined';
  if (h2 === 'FTO name') return 'eval';
  if (h2 === 'Trainee') return 'reflect';
  if (h2.indexOf('Have you called') === 0) return 'urgent';
  // v20.8 (Phase 3b T-N2): A Decision Record form that collects verified
  // emails gets an 'Email Address' column at B, and 'Filed by' moves to C; the
  // tab read as unclassified and every filing was quarantined.
  // v20.8 (Phase 3b TR12): only the Decision Record's own two layouts are a
  // decision tab: 'Filed by' at B, or at C with B reading 'Email Address'
  // (decisionTabLayoutV20_8_). Another form with a 'Filed by' question
  // anywhere else is unclassified and quarantined, never mirrored onto 16
  // DECISIONS RAW or routed as a decision.
  if (decisionTabLayoutV20_8_(headers)) return 'decision';
  return '';
}

/** v20.8 (Phase 3b TR12). True only for the Decision Record's own response
 *  layouts: 'Filed by' at column B, or 'Filed by' at C with B reading 'Email
 *  Address' (the column Google inserts when the form collects addresses).
 *  Headers compare as releaseHeaderColsV20_8_ reads them: trimmed,
 *  upper-cased, inner whitespace collapsed. */
function decisionTabLayoutV20_8_(headers) {
  var h = function (i) { return String((headers || [])[i] == null ? '' : headers[i]).trim().toUpperCase().replace(/\s+/g, ' '); };
  return h(1) === 'FILED BY' || (h(2) === 'FILED BY' && h(1) === 'EMAIL ADDRESS');
}

/** v20.8 (Phase 3b T-N2). The Training Decision Record, field by field, in the
 *  order of the 16 DECISIONS RAW columns decisionAlerts_ reads (v[1] FILED BY,
 *  v[2] ROLE, v[3] TRAINEE, v[4] ITEM TYPE, v[5] DECISION). Each field lists
 *  the names it may carry on the response tab (row 1: 'Timestamp', 'Filed by',
 *  'Your role', ...) and on 16 DECISIONS RAW (row 4: TIMESTAMP, FILED BY,
 *  ROLE, ...), compared as releaseHeaderColsV20_8_ reads a header: trimmed,
 *  upper-cased, inner whitespace collapsed. */
var DECISION_FIELDS_V20_8 = [
  ['TIMESTAMP'], ['FILED BY'], ['ROLE', 'YOUR ROLE'], ['TRAINEE'], ['ITEM TYPE'], ['DECISION'],
  ['RATIONALE'], ['EFFECTIVE DATE']
];
/** The column Google adds when a form collects email addresses ('Email
 *  Address'), and the 16 DECISIONS RAW column the release-key reader reads it
 *  from (signaturesOnFileV19_: EMAIL ADDRESS, else EMAIL). */
var DECISION_EMAIL_HEADERS_V20_8 = ['EMAIL ADDRESS', 'EMAIL'];

/** v20.8 (Phase 3b T-N2). Column index of each DECISION_FIELDS_V20_8 field
 *  (undefined when absent) and of the email column, found by name in a header
 *  row (a response tab's row 1 or 16 DECISIONS RAW row 4). */
function decisionColsV20_8_(headers) {
  var c = releaseHeaderColsV20_8_({ headers: headers || [] });
  var pick = function (names) {
    for (var j = 0; j < names.length; j++) if (c[names[j]] !== undefined) return c[names[j]];
    return undefined;
  };
  return { fields: DECISION_FIELDS_V20_8.map(pick), email: pick(DECISION_EMAIL_HEADERS_V20_8) };
}

/** v20.8 (Phase 3b T-N2). A Decision Record response read by question title.
 *  sheet is its response tab (header on row 1), vals the response row,
 *  formInfo from formForDestinationSheetV20_1_. Returns
 *    { values: the DECISION_FIELDS_V20_8 answers in that order,
 *      email: the Email Address answer, normalised, ONLY when the form
 *             collects verified emails (emailCollection 'VERIFIED'), else '',
 *      emailSeen: the response carries an Email Address answer,
 *      emailCollection,
 *      unplaced: [{ title, value }] answers to any other question,
 *      used: the response's width up to its last answer }.
 *  An address typed by the responder (collection type 'Responder input') is
 *  not an identity: rule K2 compares it with the Medical Director's EMAIL, so
 *  it is not used and the caller says so.
 *  v20.8 (Phase 3b TR11): `live` is true only for the live submit event (the
 *  platform's own form-submit trigger, onHubFormSubmitIsLiveV20_8_). On every
 *  other path (backfillHubTabV20_1, a hand run, any replay) the form's
 *  collection type TODAY says nothing about how this response was collected
 *  (a form switched to VERIFIED after a typed address was sent), so the
 *  Email Address answer is not used there: email is '', notLive is true,
 *  rule K2 reads FILED BY and 16 gets no address. */
function decisionResponseV20_8_(sheet, vals, formInfo, live) {
  var v = vals || [];
  var headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getDisplayValues()[0]
    .map(function (h) { return String(h == null ? '' : h).trim(); });
  var cols = decisionColsV20_8_(headers);
  var at = function (i) { return i === undefined || v[i] == null ? '' : v[i]; };
  var taken = {};
  cols.fields.forEach(function (i) { if (i !== undefined) taken[i] = true; });
  if (cols.email !== undefined) taken[cols.email] = true;
  var unplaced = [], used = 0;
  for (var k = 0; k < v.length; k++) {
    if (String(v[k] == null ? '' : v[k]).trim() === '') continue;
    used = k + 1;
    if (!taken[k]) unplaced.push({ title: headers[k] || ('column ' + (k + 1)), value: v[k] });
  }
  var collection = String((formInfo && formInfo.emailCollection) || '').toUpperCase();
  var raw = String(at(cols.email)).trim();
  return { values: cols.fields.map(at), email: raw && live === true && collection === 'VERIFIED' ? normalizeNameV20_1_(raw) : '',
           emailSeen: !!raw, emailCollection: collection, notLive: live !== true, unplaced: unplaced, used: used };
}

/** v20.8 (Phase 3b TR11). Live only for the live submit: an event the
 *  platform delivered to onHubFormSubmit through one of this project's
 *  installable triggers (its triggerUid is that trigger's id,
 *  triggerEventIsGenuineV20_8_). backfillHubTabV20_1's event, a hand run from
 *  the script editor and any other replay carry no such id.
 *  v20.8 (round 3 TR20). Returns { live, why }: why is '' when live, else the
 *  reason, as clockCallRefusalReasonV20_8_ words it for the clock jobs: no
 *  triggerUid; a triggerUid that matches no trigger of this project (or is
 *  another handler's trigger); or the project triggers could not be read
 *  (which counts as not live). Never throws.
 *  v20.8 (round 4 TR25). Both from one read of the project triggers
 *  (triggerEventVerdictV20_8_): with two reads, a first that failed and a
 *  second that found this trigger gave 'its triggerUid is the trigger of
 *  onHubFormSubmit, not of onHubFormSubmit'. */
function onHubFormSubmitIsLiveV20_8_(e) {
  try {
    var v = triggerEventVerdictV20_8_('onHubFormSubmit', e);
    return { live: v.genuine === true, why: v.genuine === true ? '' : v.why };
  } catch (err) {
    return { live: false, why: 'its triggerUid could not be checked (' + String(err && err.message ? err.message : err) + ')' };
  }
}

/** v20.8 (Phase 3b T-N2). Appends a Decision Record to 16 DECISIONS RAW by
 *  header: each field goes to the row-4 column of its name, the verified email
 *  to EMAIL ADDRESS (else EMAIL). When there is a verified email and 16 has no
 *  such column, EMAIL ADDRESS is added after the last header (one 18 SYSTEM LOG
 *  row): the release-key reader and the portal already read it there.
 *  As rawRowWithinHeaderV20_8_ does for the other tabs, a response that
 *  answers a question 16 has no column for is refused: nothing is appended,
 *  an 18 SYSTEM LOG row says why and the error (rawWidthRefused) carries the
 *  reason to the ledger and the ACTION REQUIRED notice. */
function mirrorDecisionV20_8_(resp) {
  var sh = requireSheetV20_1_(TAB.DECISIONS);
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var hdr = sh.getRange(4, 1, 1, lastCol).getValues()[0];
  var width = 0;
  for (var i = hdr.length - 1; i >= 0; i--) {
    if (String(hdr[i] == null ? '' : hdr[i]).trim()) { width = i + 1; break; }
  }
  var cols = decisionColsV20_8_(hdr);
  var unplaced = (resp.unplaced || []).slice();
  cols.fields.forEach(function (c, j) {
    var val = resp.values[j];
    if (c === undefined && String(val == null ? '' : val).trim() !== '') {
      unplaced.push({ title: DECISION_FIELDS_V20_8[j][0] + ' (no such column on ' + TAB.DECISIONS + ')', value: val });
    }
  });
  if (unplaced.length) {
    var titles = unplaced.map(function (u) { return '"' + u.title + '"'; }).join(', ');
    systemLog_('ERROR', 'RAW ROW WIDER THAN HEADER : REFUSED',
      TAB.DECISIONS + ' | ' + resp.used + ' values, header ' + width + ' columns | no column for ' + titles +
      ' | nothing appended');
    var err = new Error('RAW ROW REFUSED : this response has ' + resp.used + ' values, wider than the ' + width +
      '-column header of "' + TAB.DECISIONS + '" (row 4): it has no column for ' + titles + '. Nothing was appended ' +
      'and the tab was not widened. Check which form this response tab belongs to before any replay.');
    err.rawWidthRefused = true;
    err.rawTab = TAB.DECISIONS; err.rawUsed = resp.used; err.rawHeaderWidth = width;
    throw err;
  }
  var iEmail = cols.email;
  if (resp.email && iEmail === undefined) {
    iEmail = width;
    sh.getRange(4, width + 1).setValue('EMAIL ADDRESS');
    width++;
    systemLog_('INFO', 'DECISIONS RAW : EMAIL ADDRESS COLUMN ADDED',
      TAB.DECISIONS + ' column ' + width + ' | the Decision Record form collects verified emails; rule K2 reads them here');
  }
  var row = [];
  for (var w = 0; w < width; w++) row.push('');
  cols.fields.forEach(function (c, j) { if (c !== undefined) row[c] = resp.values[j]; });
  if (iEmail !== undefined) row[iEmail] = resp.email;
  sh.appendRow(row.map(sanitizeCellV20_1_));
}

/** v20.8 (round 8, D4). True for a Skills Quick Log response tab (the combined
 *  form or a per-level one). Every version of those forms ends with the
 *  'Attestation' checkbox; the shift evaluation, reflection, urgent and decision
 *  forms have none. It must also carry a skills question: the v19 'Skill'
 *  column, or (v20 grid forms) a 'Category [Skill]' grid column, a
 *  '... : repetitions' answer or the unsafe-outcome question.
 *
 *  It used to require a 'Skill' column. The v20 combined form has none (its
 *  skills are grid rows) but its column 2 is 'FTO name', so the production tab
 *  (Form Responses 30) read as a shift evaluation: an unlinked submission was
 *  mirrored onto 02 FTO SHIFT EVAL RAW 92 columns wide, and reconcile kept
 *  listing those responses as missing evaluations. Skills are owned by
 *  onSkillsGridSubmitV20 (formBoundTriggerPlanV20_2_); the hub never mirrors them. */
function skillsResponseHeadersV20_8_(headers) {
  var hs = (headers || []).map(function (h) { return String(h == null ? '' : h).trim(); });
  if (hs.indexOf('Attestation') < 0) return false;
  return hs.some(function (h) {
    return h === 'Skill' || h === 'Any skill above unsuccessful or unsafe' ||
      h.indexOf(LAB_GRID_TITLE_V20 + ' [') === 0 ||
      (h.length > REPS_SUFFIX_V20.length && h.slice(-REPS_SUFFIX_V20.length) === REPS_SUFFIX_V20) ||
      /^[^\[\]]+ \[[^\[\]]+\]$/.test(h);
  });
}

/** PUBLIC HANDLER — name preserved; existing installable trigger keeps
 *  firing. Routes spreadsheet-destination submissions with ledger-backed
 *  idempotency. Mirror and downstream work run inside one lock; the
 *  ledger row is marked PROCESSED only when every required step finished. */
function onHubFormSubmit(e) {
  var deny8 = eventTriggerOnlyV20_8_('onHubFormSubmit', e); if (deny8) return deny8;
  if (!e || !e.range) throw new Error('onHubFormSubmit requires a spreadsheet form-submit event.');
  var key = ledgerKeyForSheetEventV20_1_(e);
  try {
  withScriptLockV20_1_('onHubFormSubmit', 30000, function () {
    if (ledgerAlreadyDoneV20_1_(key)) {
      systemLog_('WARN', 'DUPLICATE FORM EVENT SKIPPED', key);
      return;
    }
    var sheet = e.range.getSheet();
    var kind = classifySheetEventV20_1_(sheet);
    var formInfo = formForDestinationSheetV20_1_(sheet);
    var ledgerRow = 0;
    var haveLedger = !!getSheetOrNullV20_1_(TAB.LEDGER);
    if (haveLedger) {
      ledgerRow = ledgerFindV20_1_(key); // reuse the row a failed attempt left behind
      if (!ledgerRow) ledgerRow = ledgerOpenV20_1_(key, formInfo.formId, '', formInfo.title, kind || 'unknown');
    }

    try {
      var owned = formTitlesOwnedByFormTriggersV20_1_();
      if (formInfo.title && owned.indexOf(formInfo.title) >= 0) {
        if (haveLedger) ledgerSetV20_1_(ledgerRow, 'SKIPPED_OWNED',
          'Handled by the form-bound trigger for "' + formInfo.title + '". No hub processing.');
        systemLog_('INFO', 'FORM EVENT DEFERRED TO FORM TRIGGER', formInfo.title + ' | ' + key);
        return;
      }
      if (kind === 'skill-combined') {
        // Ownership lookup failed but headers say skills: still never
        // reprocess here — the grid handler owns skills ingestion.
        if (haveLedger) ledgerSetV20_1_(ledgerRow, 'SKIPPED_OWNED',
          'Skills submissions are owned by onSkillsGridSubmitV20.');
        systemLog_('INFO', 'FORM EVENT DEFERRED TO FORM TRIGGER', 'skills (header match) | ' + key);
        return;
      }
      if (!kind) {
        if (haveLedger) ledgerSetV20_1_(ledgerRow, 'QUARANTINED',
          'Unrecognized destination sheet "' + sheet.getName() + '". Nothing was mirrored.');
        systemLog_('ERROR', 'FORM EVENT UNCLASSIFIED',
          sheet.getName() + ' | ' + key + ' | headers changed? Review before replay.');
        return;
      }

      var home = getSheetOrNullV20_1_('HOME');
      // v20.8 (A-R10): the delivery mode stays in front of the time.
      if (home) homeStatusLineV20_8_('LAST FORM RECEIVED : ' +
        Utilities.formatDate(new Date(), 'America/New_York', 'MM/dd h:mm a'));

      // Stage-aware retry: if a prior attempt already mirrored this
      // response (state VALIDATED), do not mirror again — only re-run the
      // routing/alert step. This is what makes an Apps Script retry safe.
      var alreadyMirrored = false;
      if (haveLedger && ledgerRow) {
        var lt = readTableV20_1_(TAB.LEDGER, 4);
        var st0 = String(lt.sheet.getRange(ledgerRow, lt.col['STATE'] + 1).getValue() || '');
        alreadyMirrored = LEDGER_WROTE_ALREADY_V20_2.indexOf(st0) >= 0;
      }
      var vals = e.values || [];
      var mirroredThisAttempt = false;
      if (kind === 'eval') {
        if (!alreadyMirrored) { mirror_(TAB.EVAL, vals); mirroredThisAttempt = true; if (haveLedger) ledgerSetV20_1_(ledgerRow, 'VALIDATED', 'mirrored'); }
        evalAlerts_(vals);
      } else if (kind === 'reflect') {
        if (!alreadyMirrored) { mirror_(TAB.REFLECT, vals); mirroredThisAttempt = true; if (haveLedger) ledgerSetV20_1_(ledgerRow, 'VALIDATED', 'mirrored'); }
        reflectAlerts_(vals);
      } else if (kind === 'urgent') {
        if (!alreadyMirrored) {
          mirror_(TAB.URGENT, vals);
          mirroredThisAttempt = true;
          var urgentSheet = requireSheetV20_1_(TAB.URGENT);
          urgentSheet.getRange(urgentSheet.getLastRow(), 14).setValue('Division Chief of Training');
          if (haveLedger) ledgerSetV20_1_(ledgerRow, 'VALIDATED', 'mirrored');
        }
        urgentAlerts_(vals);
      } else if (kind === 'decision') {
        // v20.8 (Phase 3b T-N2): read by question title and written to 16 by header
        // v20.8 (Phase 3b TR11): the Email Address counts only on the live submit.
        // TR20: the reason it is not the live submit goes into the WARN.
        var live8 = onHubFormSubmitIsLiveV20_8_(e);
        var dresp = decisionResponseV20_8_(sheet, vals, formInfo, live8.live === true);
        if (dresp.emailSeen && !dresp.email) {
          systemLog_('WARN', 'DECISION EMAIL NOT VERIFIED : NOT USED',
            sheet.getName() + ' | ' + key + ' | ' + (dresp.notLive
              ? 'this is not the live form submission: ' + (live8.why || 'not the live submit') + '. backfillHubTabV20_1, ' +
                'a hand run or another replay is never the live submit, and the form\'s ' +
                'email collection type today does not show how this response was collected'
              : 'the form\'s email collection is ' +
                (dresp.emailCollection ? '"' + dresp.emailCollection + '"' : 'unreadable') + ', not VERIFIED') +
            ', so the Email Address answer is not an identity: it is not written to ' + TAB.DECISIONS + ' and rule K2 reads FILED BY');
        }
        if (!alreadyMirrored) { mirrorDecisionV20_8_(dresp); mirroredThisAttempt = true; if (haveLedger) ledgerSetV20_1_(ledgerRow, 'VALIDATED', 'mirrored'); }
        decisionAlerts_(dresp.values, dresp.email);
      }

      if (haveLedger) ledgerSetV20_1_(ledgerRow, 'PROCESSED', kind + ' mirrored and routed', '');
      systemLog_('INFO', 'FORM PROCESSED', kind + ' | ' + key);
    } catch (err) {
      // Do NOT erase the record that the mirror already happened; that is what
      // made a retry duplicate the row. See LEDGER_WROTE_ALREADY_V20_2.
      var wrote = alreadyMirrored || mirroredThisAttempt;
      // v20.8 (round 8; round 8b F1): a refused (too wide) row of any kind still
      // runs the safety path, as the LOCK BUSY path does: its alerts and Decision
      // Queue items (read from the response by question title; a decision is not
      // applied) and an ACTION REQUIRED notice to the Division Chief of Training.
      var alertNote = '';
      if (err && err.rawWidthRefused) alertNote = hubWidthRefusedV20_8_(e, key, kind, formInfo.title, err);
      if (haveLedger) {
        ledgerSetV20_1_(ledgerRow, wrote ? 'FAILED_AFTER_WRITE' : 'FAILED',
          (wrote ? '[' + kind + ' IS mirrored; the routing/alert step failed. Do not replay ' +
                   'blind — the row is already on the RAW tab.] ' : '') + String(err) + alertNote);
      }
      systemLog_('ERROR', wrote ? 'FORM ROUTING FAILED AFTER MIRROR' : 'FORM PROCESSING FAILED',
        key + ' | ' + err);
      // Installable triggers are not retried automatically; the ledger state is
      // what makes a manual replay (backfillHubTabV20_1) safe.
      throw err;
    }
  });
  } catch (lockErr) {
    // v20.8 (B-04): a submission that could not get the lock used to vanish:
    // no ledger row, no RAW row, no log, no alert. Record it durably first.
    if (/^Could not obtain the script lock for "onHubFormSubmit"/.test(String(lockErr && lockErr.message))) {
      hubLockBusyV20_8_(e, key, lockErr);
    }
    // Installable triggers are NOT retried by Apps Script. Rethrowing keeps
    // the execution marked failed (and in the owner's failure summary); the
    // ledger row and the mail above are what make the response recoverable.
    throw lockErr;
  }
}

/** v20.8 (B-04). The lock was busy for 30 s, so nothing was mirrored and no
 *  routing ran. Leaves a durable trace without taking the lock:
 *    - a ledger row in state FAILED naming the response tab and row
 *      (appendRow is a single atomic append; an existing row for the same
 *      key is left as it is),
 *    - an ERROR in 18 SYSTEM LOG,
 *    - a mail to the Division Chief of Training saying how to reprocess it,
 *    - and for an Urgent Concern, the urgent alert itself, now, because a
 *      safety report must not wait for a replay.
 *  Every step is best-effort and independent: one failing never stops the next. */
function hubLockBusyV20_8_(e, key, err) {
  var sheetName = '', row = 0, kind = '', title = '';
  try { var sh = e.range.getSheet(); sheetName = sh.getName(); kind = classifySheetEventV20_1_(sh) || ''; } catch (e1) {}
  try { row = e.range.getRow(); } catch (e2) {}
  try { title = formForDestinationSheetV20_1_(e.range.getSheet()).title || ''; } catch (e3) {}
  var where = '"' + sheetName + '" row ' + (row || '?');

  var existing = 0, existingState = '';
  try {
    existing = ledgerFindV20_1_(key);
    if (existing) {
      var lt = readTableV20_1_(TAB.LEDGER, 4);
      existingState = String(lt.sheet.getRange(existing, lt.col['STATE'] + 1).getValue() || '');
    }
  } catch (e4) {}
  if (existing && /^(PROCESSED|RECONCILED|SKIPPED_DUPLICATE|SKIPPED_OWNED)$/.test(existingState)) {
    // A repeat delivery of a response that was already handled. Nothing lost.
    systemLog_('WARN', 'DUPLICATE FORM EVENT : LOCK BUSY', key + ' already ' + existingState);
    return;
  }
  var detail = 'LOCK BUSY : not processed. Nothing was mirrored and no routing ran. ' +
    'Response is on ' + where + '. Reprocess with backfillHubTabV20_1("' + sheetName + '").';
  // KNOWN RACE, accepted: this append is NOT under the script lock (that is
  // exactly what we could not get). The lock holder may be inside
  // appendRowsHeaderMappedV20_1_ on this same ledger, which reads getLastRow()
  // and then writes with setValues; if this appendRow lands between the two,
  // one of the two rows can overwrite the other. Losing this FAILED row loses
  // nothing that matters: the ERROR below, the mail to the TCO and, above all,
  // the response-tab scan in reconcileIngestionV20_1 (hubFormGapsV20_8_) still
  // record the loss, and that scan is the race-free record (it compares what
  // the form wrote with what the RAW tab holds). This row is a convenience.
  try {
    if (!existing) {
      var t = readTableV20_1_(TAB.LEDGER, 4);
      if (t.ok) {
        var obj = { 'LEDGER KEY': key, 'FORM ID': '', 'RESPONSE ID': '', 'FORM TITLE': title,
          'KIND': kind || 'unknown', 'RECEIVED AT': new Date(), 'STATE': 'FAILED', 'DETAIL': detail,
          'EVENTS WRITTEN': '', 'PROCESSED AT': new Date(), 'WRITER VERSION': SCEMS_WRITER_VERSION };
        t.sheet.appendRow(t.headers.map(function (h) {
          var k = String(h || '').toUpperCase();
          return obj[k] === undefined ? '' : sanitizeCellV20_1_(obj[k]);
        }));
      }
    }
  } catch (e5) { Logger.log('ledger write failed: ' + e5); }
  systemLog_('ERROR', 'FORM NOT PROCESSED : LOCK BUSY', (kind || 'unknown') + ' | ' + where + ' | ' + key + ' | ' + err);

  if (kind === 'urgent') {
    try { urgentAlerts_(e.values || []); }
    catch (e6) { systemLog_('ERROR', 'URGENT ALERT FAILED (LOCK BUSY PATH)', String(e6)); }
  }
  try {
    sendMail_(CONFIG.TCO_EMAIL,
      'ACTION REQUIRED : Form Submission Not Processed : ' + (title || kind || sheetName),
      'A form submission arrived while the tracker was busy, and it could not be processed.\n\n' +
      'Form        : ' + (title || '(unknown)') + '  [' + (kind || 'unclassified') + ']\n' +
      'Response    : ' + where + '\n' +
      'Ledger key  : ' + key + '  (state FAILED on 91 INGESTION LEDGER)\n\n' +
      'Nothing was copied to its RAW tab and no follow-up ran.' +
      (kind === 'urgent' ? ' The urgent-concern alert itself HAS been sent. Reprocessing this row ' +
        'later with backfillHubTabV20_1 will send that alert AGAIN; the repeat is expected.' : '') + '\n\n' +
      'To reprocess it, run from the script editor:\n   backfillHubTabV20_1("' + sheetName + '")\n' +
      'It processes only rows not already on the RAW tab.');
  } catch (e7) { systemLog_('ERROR', 'LOCK-BUSY NOTICE NOT SENT', String(e7)); }
}

/** Mirrors a raw values row into a RAW tab. Non-transactional dual write
 *  in v19; in v20.1 it is called only inside the routed, ledgered path.
 *  Values are sanitized against formula injection. */
function mirror_(tabName, vals) {
  var sh = requireSheetV20_1_(tabName);
  sh.appendRow(rawRowWithinHeaderV20_8_(sh, tabName, vals).map(sanitizeCellV20_1_));
}

/** v20.8 (round 8, D4). No ingestion path appends a row wider than the RAW
 *  tab's header (row 4). Blank cells past the header are not data and are
 *  dropped; a non-blank value past it means the response is not the kind the
 *  tab holds (a skills response read as an evaluation widened 02 FTO SHIFT
 *  EVAL RAW from 35 to 92 columns). That is refused: nothing is appended, an
 *  18 SYSTEM LOG row says why, and the thrown error carries the reason to the
 *  caller's ledger row (state FAILED). Returns the row to append. */
function rawRowWithinHeaderV20_8_(sh, tabName, vals) {
  var v = (vals || []).slice();
  var width = 0;
  try {
    var hdr = sh.getRange(4, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
    for (var i = hdr.length - 1; i >= 0; i--) {
      if (String(hdr[i] == null ? '' : hdr[i]).trim()) { width = i + 1; break; }
    }
  } catch (eH) {}
  var used = v.length;
  while (used > 0 && String(v[used - 1] == null ? '' : v[used - 1]).trim() === '') used--;
  if (used > width) {
    systemLog_('ERROR', 'RAW ROW WIDER THAN HEADER : REFUSED',
      tabName + ' | ' + used + ' values, header ' + width + ' columns | nothing appended');
    var err = new Error('RAW ROW REFUSED : this response has ' + used + ' values, wider than the ' + width +
      '-column header of "' + tabName + '" (row 4). Nothing was appended and the tab was not widened. ' +
      'Check which form this response tab belongs to before any replay.');
    err.rawWidthRefused = true;
    err.rawTab = tabName; err.rawUsed = used; err.rawHeaderWidth = width;
    throw err;
  }
  return v.length > width ? v.slice(0, width) : v;
}

/** v20.8 (round 8b, F1). The question titles of each hub form, in the order of
 *  the RAW tab columns they are copied to: the positions evalAlerts_,
 *  reflectAlerts_ and urgentAlerts_ read. Used only for a response the width
 *  guard refused, to read its answers by question title (a form that gained a
 *  question may have moved its other answers). Titles as the production forms
 *  have them; the RAW tab's own row-4 header name is accepted as well.
 *  v20.8 round 8b (G3): an entry may list several titles. The production
 *  shift-evaluation form's question 25 is 'Skill Quick Log reminder (legacy
 *  field - leave blank)' with an em dash, which the production export reads
 *  as the three characters U+00E2 U+20AC U+201D; all three spellings are
 *  accepted, so no production question falls back to its position. */
var HUB_FORM_TITLES_V20_8 = {
  eval: ['Timestamp', 'FTO name', 'Trainee', 'Certification level', 'Entry profile', 'Current phase', 'Shift date',
    'Shift', 'Unit / station', 'Calls run this shift', 'Trainee role on calls', 'Focus area this shift', 'Assessment',
    'Treatment', 'Communication', 'Documentation', 'Scene Leadership', 'Professionalism', 'Any domain scored 1 or 5?',
    'Documented Situation narrative', 'Call number(s)', 'One clear strength', 'One thing to improve', 'Next shift focus',
    ['Skill Quick Log reminder', 'Skill Quick Log reminder (legacy field \u2014 leave blank)',
      'Skill Quick Log reminder (legacy field \u00e2\u20ac\u201d leave blank)'],
    'Red flag this shift?', 'Red flag detail', 'Controlled-substance issue?',
    'Documentation issue?', 'Not Responding to Training?', 'Prior coaching and remediation provided',
    'What is still not improving', 'Request advancement review?', 'Division Chief of Training review needed?',
    'Clinical disagreement to the Medical Director?'],
  reflect: ['Timestamp', 'Trainee', 'Shift date', 'Current phase', 'What went well', 'What was hard',
    'What I want to work on', 'Am I progressing?', 'Confidence this week', 'Feedback on your training and your FTO',
    'Concern for the Division Chief of Training directly?', 'Concern detail'],
  urgent: ['Timestamp', 'Have you called or texted the Division Chief of Training?', 'Your name', 'Your role',
    'Trainee involved', 'Date', 'Shift', 'Category', 'What happened', 'Immediate action taken']
};

/** v20.8 (round 8b, F1). READ-ONLY. A refused response's answers laid out in
 *  the RAW tab's column order, each found on the response tab (row 1) by its
 *  question title or the RAW header name (normalised). A column whose title is
 *  not found is read at its own position, as the normal path reads every
 *  column, unless that position holds another known question. Returns
 *  { values, byPosition: [RAW header], missing: [RAW header] }.
 *  v20.8 round 8b (G3): only the form's own questions are read. RAW columns
 *  past them (on 04 URGENT CONCERNS RAW the Division-only RESOLUTION (TCO),
 *  DATE CLOSED, STATUS and OWNER) are left blank and listed nowhere: an
 *  answer appended to the form never lands in them. */
function refusedResponseValuesV20_8_(e, kind, rawTab) {
  var vals = (e && e.values) || [];
  var respH = [], rawH = [];
  try {
    var rg = e.range, sh = rg.getSheet();
    respH = sh.getRange(1, rg.getColumn(), 1, rg.getNumColumns()).getValues()[0];
  } catch (eH) {}
  try {
    var raw = getSheetOrNullV20_1_(rawTab);
    if (raw) rawH = raw.getRange(4, 1, 1, Math.max(raw.getLastColumn(), 1)).getValues()[0];
  } catch (eR) {}
  var titles = HUB_FORM_TITLES_V20_8[kind] || [];
  var n = titles.length || rawH.length;          // the form's questions only (G3)
  var at = {};
  respH.forEach(function (h, j) {
    var k = normalizeNameV20_1_(h);
    if (k) (at[k] = at[k] || []).push(j);
  });
  var cell = function (j) { return vals[j] === undefined || vals[j] === null ? '' : vals[j]; };
  var found = [], claimed = {};
  for (var i = 0; i < n; i++) {
    var cols = [];
    [].concat(titles[i] === undefined ? [] : titles[i], rawH[i] === undefined ? [] : [rawH[i]]).forEach(function (name) {
      (at[normalizeNameV20_1_(name)] || []).forEach(function (j) { if (cols.indexOf(j) < 0) cols.push(j); });
    });
    // one title on two columns: the first that holds an answer
    var hit = -1;
    cols.forEach(function (j) { if (hit < 0 && String(cell(j)).trim() !== '') hit = j; });
    if (hit < 0 && cols.length) hit = cols[0];
    found.push(hit);
    if (hit >= 0) claimed[hit] = true;
  }
  var out = { values: [], byPosition: [], missing: [] };
  for (var c = 0; c < n; c++) {
    var label = String(rawH[c] || [].concat(titles[c] || [])[0] || ('column ' + (c + 1))).trim();
    if (found[c] >= 0) { out.values.push(cell(found[c])); continue; }
    if (c < vals.length && !claimed[c]) { out.values.push(cell(c)); out.byPosition.push(label); continue; }
    out.values.push(''); out.missing.push(label);
  }
  while (out.values.length < rawH.length) out.values.push('');   // RAW columns no question fills
  return out;
}

/** v20.8 (round 8b, F1). The safety path for a response the width guard
 *  refused (the form has more questions than its RAW tab has columns). Runs
 *  inside onHubFormSubmit's lock, before its ledger update; best-effort: no
 *  step stops the next. Nothing is appended and no tab is widened.
 *    - eval / reflect / urgent: the alerts and Decision Queue items the
 *      response raises are run now from its answers read by question title
 *      (a safety report never waits for a replay);
 *    - decision: NOT applied. decisionAlerts_ stamps the phase onto the newest
 *      16 DECISIONS RAW row naming the trainee (an earlier filing, since this
 *      one is not there), closes the matching 12 DECISION QUEUE item and counts
 *      release keys from 16. Without the row on 16 each of those would be wrong,
 *      so the item stays open and its 72-hour clock keeps running;
 *    - an ACTION REQUIRED notice to the Division Chief of Training through
 *      sendMail_ (the test inbox in TEST mode), worded like the LOCK BUSY one.
 *  Returns the note for the ledger DETAIL. */
function hubWidthRefusedV20_8_(e, key, kind, title, err) {
  var sheetName = '', row = 0;
  try { sheetName = e.range.getSheet().getName(); } catch (e1) {}
  try { row = e.range.getRow(); } catch (e2) {}
  var where = '"' + sheetName + '" row ' + (row || '?');
  var rawTab = (err && err.rawTab) || '';
  var label = { eval: 'shift evaluation', reflect: 'self-reflection', urgent: 'urgent concern',
                decision: 'Training Decision Record' }[kind] || (kind || 'form');

  var ran = false, alertErr = '', read = null;
  if (kind === 'eval' || kind === 'reflect' || kind === 'urgent') {
    try {
      read = refusedResponseValuesV20_8_(e, kind, rawTab);
      if (kind === 'eval') evalAlerts_(read.values);
      else if (kind === 'reflect') reflectAlerts_(read.values);
      else urgentAlerts_(read.values);
      ran = true;
    } catch (eA) {
      alertErr = String(eA && eA.message ? eA.message : eA);
      systemLog_('ERROR', 'REFUSED RESPONSE : ALERTS FAILED', kind + ' | ' + where + ' | ' + key + ' | ' + alertErr);
    }
  }

  var note;
  if (kind === 'decision') {
    note = ' [Decision NOT applied: no queue item closed, no phase stamped, no release key counted.';
  } else if (ran) {
    note = kind === 'urgent'
      ? ' [The urgent alert WAS sent (read by question title); a later replay sends it again.'
      : ' [The ' + label + ' alerts WERE run (read by question title); a later replay runs them again.';
  } else {
    note = ' [The ' + label + ' alerts also failed: ' + alertErr + '.';
  }

  var alertsPara;
  if (kind === 'decision') {
    alertsPara = 'This is a Training Decision Record. It has NOT been applied: no Decision Queue item was closed, ' +
      'no phase was stamped and no release key was counted, because each of those reads or writes ' +
      TAB.DECISIONS + ', which does not hold this filing. A matching Decision Queue item stays open and its ' +
      '72-hour clock keeps running. Read the decision on ' + where + '.';
  } else if (ran) {
    alertsPara = 'The alerts and Decision Queue items this ' + label + ' raises HAVE been sent / added now, from its ' +
      'answers read by question title (a safety report never waits for a replay). Reprocessing it later sends them ' +
      'again and adds any Decision Queue item again; the repeat is expected.' +
      (read && read.byPosition.length ? '\nRead by position (question title not found): ' + read.byPosition.join(', ') + '.' : '') +
      (read && read.missing.length ? '\nNot found on the response (read as blank): ' + read.missing.join(', ') + '.' : '');
  } else {
    alertsPara = 'The alerts this ' + label + ' raises could NOT all be run (' + alertErr + '). ' +
      'Read the response on ' + where + ' by hand now.';
  }

  try {
    sendMail_(CONFIG.TCO_EMAIL,
      'ACTION REQUIRED : Form Submission Not Processed : ' + (title || label) + ' : Form Has More Questions Than ' +
        (rawTab || 'Its Tracker Tab'),
      'A form submission could not be copied to the tracker: the form has more questions than the tracker tab ' +
      'it is copied to.\n\n' +
      'Form        : ' + (title || '(unknown)') + '  [' + (kind || 'unclassified') + ']\n' +
      'Response    : ' + where + '\n' +
      'Tracker tab : ' + (rawTab || '(unknown)') + '  (row-4 header: ' + (err && err.rawHeaderWidth) +
        ' columns; this response: ' + (err && err.rawUsed) + ' answers)\n' +
      'Ledger key  : ' + key + '  (state FAILED on 91 INGESTION LEDGER)\n\n' +
      'Nothing was copied to ' + (rawTab || 'the tracker tab') + ' and the tab was not widened.\n\n' +
      alertsPara + '\n\n' +
      'Check which question was added to the form, or which form this response tab belongs to. The response stays ' +
      'on ' + where + ' and in the form\'s own responses. Reprocessing it with backfillHubTabV20_1("' + sheetName +
      '") is refused the same way for as long as the response is wider than the header of ' +
      (rawTab || 'the tracker tab') + '.');
    note += ' ACTION REQUIRED notice sent.]';
  } catch (eN) {
    systemLog_('ERROR', 'WIDTH-REFUSAL NOTICE NOT SENT', where + ' | ' + key + ' | ' + eN);
    note += ' The ACTION REQUIRED notice was NOT sent: ' + eN + ']';
  }
  return note;
}

/* ---------------------------------------------------------------- *
 *  Replay and reconciliation
 * ---------------------------------------------------------------- */

/** Scheduled + on-demand reconciliation. Compares, per linked form:
 *  FormApp's response list vs the ingestion ledger vs the operational
 *  records, and reports missing / duplicate / rejected / partial items.
 *  READ-ONLY: it writes nothing and sends nothing by itself. */
function reconcileIngestionV20_1() {
  var deny8 = editorOnlyV20_8_('reconcileIngestionV20_1'); if (deny8) return deny8;
  var L = ['INGESTION RECONCILIATION — READ ONLY', ''];
  var ledger = readTableV20_1_(TAB.LEDGER, 4);
  var ledgerByResp = {}, ledgerStates = {};
  if (ledger.ok) {
    ledger.rows.forEach(function (r) {
      var rid = String(r[ledger.col['RESPONSE ID']] || '');
      var st = String(r[ledger.col['STATE']] || '');
      if (rid) ledgerByResp[rid] = st;
      ledgerStates[st] = (ledgerStates[st] || 0) + 1;
    });
    L.push('Ledger states: ' + Object.keys(ledgerStates).map(function (k) {
      return k + '=' + ledgerStates[k]; }).join(', '));
  } else {
    L.push('Ledger sheet not present yet (pre-migration). Source counts only.');
  }
  L.push('');

  var missingTotal = 0;
  var hist8 = historicalAckGapsV20_8_(ledger), histItems = [];     // Phase 3b TR4
  formBoundLedgerGapsV20_8_(ledger, hist8).forEach(function (g) {
    if (g.unreadable) { L.push('  UNREADABLE form ' + g.formId + ' : ' + g.unreadable); return; }
    g.hist.forEach(function (it) { histItems.push(it); });
    var missing = g.missing;
    missingTotal += missing.length;
    L.push('  ' + g.title + ' : ' + g.n + ' source response(s)' +
      (missing.length ? ' | ' + missing.length + ' NOT IN LEDGER' : ''));
    missing.slice(0, 5).forEach(function (rid) {
      L.push('      missing downstream: ' + rid + '  → replayResponseV20_1("' + g.formId + '","' + rid + '")' +
        (g.isHandover ? '   (CAUTION: a replay e-mails the card; check 93 ACCESS LOG first)' : ''));
    });
  });

  // Compare the LIVE eval response tab (fullest eval-headed sheet, husks
  // and the mirror itself excluded) against the mirror. Relink-proof.
  var evalSrc = null, evalSrcRows = 0;
  ss().getSheets().forEach(function (sh) {
    if (sh.getName() === TAB.EVAL) return;
    var kk = '';
    try { kk = classifySheetEventV20_1_(sh); } catch (eC) {}
    if (kk !== 'eval') return;
    var nn = Math.max(sh.getLastRow() - 1, 0);
    if (nn > evalSrcRows) { evalSrc = sh; evalSrcRows = nn; }
  });
  var evalMirror = readTableV20_1_(TAB.EVAL, 4);
  if (evalSrc && evalMirror.ok) {
    var mirN = evalMirror.rows.filter(function (r) { return r[0]; }).length;
    L.push('');
    L.push('  Shift eval: live tab "' + evalSrc.getName() + '" rows ' + evalSrcRows +
      ' vs mirror rows ' + mirN +
      (mirN >= evalSrcRows ? '  (mirror may also hold pre-form legacy evals — that is history, not error)'
                           : '  ← MIRROR BEHIND — run stepH_backfillNewestEvals'));
  }
  // v20.8 (B-04): hub forms (eval, reflection, urgent, decision) have no
  // response IDs in the ledger, so they were never compared at all.
  var hub = hubFormGapsV20_8_(ledger);
  if (hub.lines.length) { L.push(''); hub.lines.forEach(function (x) { L.push(x); }); }
  missingTotal += hub.total;

  if (histItems.length) {
    L.push('');
    L.push('  HISTORICAL RESPONSES (' + histItems.length + '): ' + HIST_NO_EVIDENCE_PHRASE_V20_8 + '.');
    L.push('  The ledger holds them only as a historical acknowledgement (a HIST- row, RECONCILED), and no row on ' +
      TAB.SKILL_EVIDENCE + ' carries their response ID. Nothing replays them automatically.');
    historicalAckLinesV20_8_(histItems).forEach(function (x) { L.push(x); });
  }

  L.push('');
  L.push(missingTotal ? missingTotal + ' response(s) need replay.' : 'No missing downstream responses detected.');
  if (histItems.length) L.push(histItems.length + ' historical response(s) with no evidence by response ID need a person to review (listed above).');
  if (hub.uncompared) L.push(hub.uncompared + ' response tab(s) could NOT be compared (NOT COMPARED above): review them by hand.');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/** v20.8.1 (Phase 3c T1). READ-ONLY. The per-form comparison
 *  reconcileIngestionV20_1 has always made, as data, so the exception report
 *  and the health check can use it too. For each stored form: { formId,
 *  title, n (responses), isHandover, unreadable ('' or why the form could not
 *  be opened), missing (IDs of responses of a form-bound form with no ledger
 *  row; a pre-v20.8 handover vouched for by one 93 ACCESS LOG row is not
 *  missing, B-16), hist (historical acknowledgements with no evidence, TR4,
 *  only when `hist8` is given) }. `ledger` is readTableV20_1_(TAB.LEDGER, 4);
 *  with no ledger nothing is missing. Writes nothing, sends nothing. */
function formBoundLedgerGapsV20_8_(ledger, hist8) {
  var ledgerByResp = {};
  if (ledger && ledger.ok && ledger.col['RESPONSE ID'] !== undefined) {
    ledger.rows.forEach(function (r) {
      var rid = String(r[ledger.col['RESPONSE ID']] || '');
      if (rid) ledgerByResp[rid] = String(r[ledger.col['STATE']] || '');
    });
  }
  var owned = formTitlesOwnedByFormTriggersV20_1_();
  var out = [];
  storedFormIdsV20_1_().forEach(function (id) {
    var g = { formId: id, title: '', n: 0, isHandover: false, unreadable: '', missing: [], hist: [] };
    out.push(g);
    var f;
    try { f = FormApp.openById(id); g.title = String(f.getTitle() || ''); g.n = f.getResponses().length; }
    catch (e) { g.unreadable = String(e); return; }
    g.isHandover = g.title === FORM_TITLES.HANDOVER;
    if (!(ledger && ledger.ok) || owned.indexOf(g.title) < 0) return;
    var delivered = g.isHandover ? handoverAccessTimesV20_8_() : null;
    var all8 = f.getResponses();
    var unledgered = all8.filter(function (resp) { return !ledgerByResp[resp.getId()]; });
    if (hist8) all8.forEach(function (resp) {
      var hk = ledgerByResp[resp.getId()] ? hist8.kind(resp, g.title) : '';
      if (hk) g.hist.push({ formId: id, title: g.title, rid: String(resp.getId()), when: resp.getTimestamp(), kind: hk });
    });
    // v20.8 (B-16): a handover card answered before v20.8 left no ledger row,
    // only a 93 ACCESS LOG entry. That entry is the record it was handled,
    // and one entry vouches for ONE response (nearest first, used once).
    var logged = g.isHandover ? handoverPairsV20_8_(unledgered, delivered) : {};
    unledgered.forEach(function (resp, i) {
      if (logged[i]) return;
      g.missing.push(resp.getId());
    });
  });
  return out;
}

/** v20.8.1 (Phase 3c T1). READ-ONLY. Skills form responses (the forms
 *  onSkillsGridSubmitV20 owns) that have no row on 91 INGESTION LEDGER: never
 *  processed, so their evidence is not on 19 SKILL EVIDENCE LOG. A submission
 *  that could not get the script lock before v20.8.1 left exactly this.
 *  formBoundLedgerGapsV20_8_ decides (reconcileIngestionV20_1's logic).
 *  Returns { total, items: [{ formId, title, rid }], ledgerOk }. Nothing is
 *  replayed: a person runs replayResponseV20_1 for each.
 *
 *  Fix round 9b (LD-1): also what was NOT checked, so no caller says nothing
 *  is missing when it did not look: `notChecked` [{ formId, title, why }], one
 *  per skills form not checked (it could not be opened or read, or 91 could
 *  not be read), `ledgerProblem` (why 91 could not be read, or ''), and
 *  `notConfigured` (true when no stored form is, or may be, a skills form).
 *  A form that cannot be opened is named by its title when the form gave it
 *  or 91 holds it for that form ID (an earlier response).
 *
 *  Fix round 9b-2 (RV9B-3, RV9B-4): a form that cannot be read and has no title
 *  on record (from the form or on 91) is not counted as a skills form. It is
 *  listed with `maybe: true`, and only while some skills title has no other
 *  stored form (`unmatchedSkillsTitles`, the titles it may be): when every
 *  skills title has a stored form that is readable or named, it is not a
 *  skills form and nothing changes. `formsStored` is how many forms FORM_IDS
 *  lists (0 when it is unset, empty or not valid JSON).
 *  skillsLedgerNotCheckedV20_8_ words it. Still writes nothing. */
function skillsResponsesNotInLedgerV20_8_() {
  var ledger = readTableV20_1_(TAB.LEDGER, 4);
  var out = { total: 0, items: [], ledgerOk: !!ledger.ok,
    ledgerProblem: ledger.ok ? '' : TAB.LEDGER + ' could not be read (' + (ledger.problem || 'unreadable') + ')',
    notChecked: [], notConfigured: false, unmatchedSkillsTitles: [], formsStored: 0 };
  var skills = formBoundTriggerPlanV20_2_().filter(function (p) { return p.handler === 'onSkillsGridSubmitV20'; })
    .map(function (p) { return p.title; });
  var ledgerTitle = {};
  if (ledger.ok && ledger.col['FORM ID'] !== undefined && ledger.col['FORM TITLE'] !== undefined) {
    ledger.rows.forEach(function (r) {
      var fid = String(r[ledger.col['FORM ID']] || '').trim(), ft = String(r[ledger.col['FORM TITLE']] || '').trim();
      if (fid && ft) ledgerTitle[fid] = ft;
    });
  }
  var groups = formBoundLedgerGapsV20_8_(ledger, null);
  out.formsStored = groups.length;
  var titleOf = function (g) { return g.unreadable ? (g.title || ledgerTitle[g.formId] || '') : g.title; };
  // a skills title is accounted for when a stored form has it, read from the form or from 91
  var accounted = {};
  groups.forEach(function (g) { var t9 = titleOf(g); if (skills.indexOf(t9) >= 0) accounted[t9] = true; });
  var unmatched = skills.filter(function (t9) { return !accounted[t9]; });
  var skillsForms = 0;
  groups.forEach(function (g) {
    if (g.unreadable) {
      var title = titleOf(g);
      if (title ? skills.indexOf(title) < 0 : !unmatched.length) return;
      skillsForms++;
      var nc9 = { formId: g.formId, title: title, why: 'the form could not be read (' + g.unreadable + ')' };
      if (!title) nc9.maybe = true;
      out.notChecked.push(nc9);
      return;
    }
    if (skills.indexOf(g.title) < 0) return;
    skillsForms++;
    if (!ledger.ok) { out.notChecked.push({ formId: g.formId, title: g.title, why: out.ledgerProblem }); return; }
    g.missing.forEach(function (rid) { out.items.push({ formId: g.formId, title: g.title, rid: String(rid) }); });
  });
  if (out.notChecked.some(function (x) { return x.maybe; })) out.unmatchedSkillsTitles = unmatched;
  out.notConfigured = !skillsForms;
  out.total = out.items.length;
  return out;
}

/** Fix round 9b (LD-1). READ-ONLY. What skillsResponsesNotInLedgerV20_8_ (its
 *  result `lost`) could not check, as one sentence with no closing period, for
 *  the health check, dailyChecks and the exception report; '' when every
 *  skills form was checked. Forms are named by title (a form whose title could
 *  not be read, by form ID), never by anything about a person.
 *  Fix round 9b-2: a form with no title on record is counted as a stored form
 *  that may be a skills form, never as a skills form (RV9B-3), and an empty
 *  FORM_IDS is said as such (RV9B-4). */
function skillsLedgerNotCheckedV20_8_(lost) {
  if (!lost) return '';
  if (lost.notConfigured) {
    return (lost.formsStored === 0
      ? 'FORM_IDS lists no stored form (it is unset, empty or not valid JSON), so no skills form is configured'
      : 'no skills form is configured (none of the stored forms is a skills form)') +
      ': no skills form response was checked for a row on ' + TAB.LEDGER +
      (lost.ledgerProblem ? '; ' + lost.ledgerProblem + ' as well' : '');
  }
  var nc = lost.notChecked || [];
  if (!nc.length) return '';
  var grouped = function (list, nameOf) {
    var byWhy = {}, order = [];
    list.forEach(function (x) {
      var why = String(x.why || '').slice(0, 160);
      if (!byWhy[why]) { byWhy[why] = []; order.push(why); }
      byWhy[why].push(nameOf(x));
    });
    return order.map(function (w) { return byWhy[w].join(', ') + ' — ' + w; }).join('; ');
  };
  var firm = nc.filter(function (x) { return !x.maybe; }), maybe = nc.filter(function (x) { return x.maybe; });
  var parts = [];
  if (firm.length) {
    parts.push(firm.length + ' skills form(s) could not be checked for responses with no row on ' + TAB.LEDGER + ': ' +
      grouped(firm, function (x) { return x.title; }));
  }
  if (maybe.length) {
    var titles = lost.unmatchedSkillsTitles || [];
    parts.push(maybe.length + ' stored form(s) could not be read and have no title on record (from the form or on ' +
      TAB.LEDGER + '), and no other stored form has ' + (titles.length === 1 ? 'the title ' : 'any of the titles ') +
      titles.join(', ') + ', so ' + (maybe.length === 1 ? 'it' : 'one of them') + ' may be ' +
      (titles.length === 1 ? 'that skills form' : 'one of those skills forms') +
      ', whose responses were then not checked for a row on ' + TAB.LEDGER + ': ' +
      grouped(maybe, function (x) { return 'form ' + x.formId; }));
  }
  return parts.join('; ');
}

/** (internal, read-only) TIMESTAMPs (ms) of HANDOVER CARD rows on 93 ACCESS LOG. */
function handoverAccessTimesV20_8_() {
  var out = [];
  var t = readTableV20_1_(TAB.ACCESS, 4);
  if (!t.ok || t.col['TIMESTAMP'] === undefined || t.col['KIND'] === undefined) return out;
  t.rows.forEach(function (r) {
    if (String(r[t.col['KIND']] || '').trim() !== 'HANDOVER CARD') return;
    var d = parseDateSafeV20_1_(r[t.col['TIMESTAMP']]);
    if (d) out.push(d.getTime());
  });
  return out;
}

/** v20.8 (B-16). Pairs handover responses with 93 ACCESS LOG HANDOVER CARD
 *  rows one to one. A row is a candidate for a response when it was written
 *  from 1 minute before to 15 minutes after the response (the handler writes
 *  it in the same execution); the closest candidate pairs are taken first and
 *  each response and each access-log row is used at most once, so one log
 *  row can never vouch for two responses. Returns { responseIndex: true }
 *  for the responses that found a row. */
function handoverPairsV20_8_(resps, times) {
  var cands = [];
  (resps || []).forEach(function (resp, i) {
    var ts = null;
    try { ts = resp.getTimestamp(); } catch (e) { return; }
    if (!(ts instanceof Date)) return;
    var a = ts.getTime();
    (times || []).forEach(function (x, j) {
      if (x >= a - 60000 && x <= a + 15 * 60000) cands.push({ i: i, j: j, d: Math.abs(x - a) });
    });
  });
  cands.sort(function (p, q) { return p.d - q.d || p.i - q.i || p.j - q.j; });
  var usedR = {}, usedT = {}, matched = {};
  cands.forEach(function (c) {
    if (usedR[c.i] || usedT[c.j]) return;
    usedR[c.i] = true; usedT[c.j] = true; matched[c.i] = true;
  });
  return matched;
}

/** v20.8 (Phase 3b T-N2). The three columns a hub response is matched on
 *  (its timestamp and two name columns, for backfillRowKeysV20_1_), found in
 *  a header row. The eval, reflection and urgent RAW tabs are positional
 *  copies of their response tabs: columns A, B and C on both, as before. A
 *  Decision Record is matched by name, on the response tab (row 1) and on 16
 *  DECISIONS RAW (row 4) alike: TIMESTAMP, FILED BY and ROLE, wherever they
 *  are, so an Email Address column at B moves nothing. Returns [ts, a, b], or
 *  null when a decision column is missing. */
var HUB_MATCH_NAMES_V20_8 = 'TIMESTAMP, FILED BY or ROLE';
function hubMatchColsV20_8_(kind, headers) {
  if (kind !== 'decision') return [0, 1, 2];
  var f = decisionColsV20_8_(headers).fields;
  return f[0] === undefined || f[1] === undefined || f[2] === undefined ? null : [f[0], f[1], f[2]];
}

/** v20.8 (Phase 3b T-N2). The backfillRowKeysV20_1_ keys of every row on a hub
 *  RAW tab (header row 4), read through hubMatchColsV20_8_. Returns
 *  { ok, problem, keys } (keys has no prototype); a missing tab is ok with no
 *  keys, as before; a decision tab without its match columns is not ok. */
function hubMirrorKeysV20_8_(kind, mirrorTab) {
  var out = { ok: true, problem: '', keys: Object.create(null) };
  var m = getSheetOrNullV20_1_(mirrorTab);
  if (!m || m.getLastRow() < 4) return out;
  var lastCol = Math.max(m.getLastColumn(), 1);
  var mc = hubMatchColsV20_8_(kind, m.getRange(4, 1, 1, lastCol).getValues()[0]);
  if (!mc) {
    out.ok = false;
    out.problem = mirrorTab + ' has no ' + HUB_MATCH_NAMES_V20_8 + ' column on row 4';
    return out;
  }
  if (m.getLastRow() < 5) return out;
  m.getRange(5, 1, m.getLastRow() - 4, lastCol).getValues().forEach(function (r) {
    var d = parseDateSafeV20_1_(r[mc[0]]);
    if (d) backfillRowKeysV20_1_(d, r[mc[1]], r[mc[2]]).forEach(function (k) { out.keys[k] = true; });
  });
  return out;
}

/** READ-ONLY. Hub-form responses that never reached their RAW tab.
 *  Two sources, and each lost response is counted ONCE:
 *    1. rows on every hub-classified response tab that have no matching row
 *       on the RAW tab, matched exactly the way backfillHubTabV20_1 matches
 *       (minute-tolerant timestamp + the first two answer columns), so the
 *       count is precisely what a backfill of that tab would process. This
 *       scan is the race-free record: it reads what the form wrote and what
 *       the RAW tab holds, and no concurrent write can hide a loss from it;
 *    2. ledger rows for hub kinds left in FAILED / RECEIVED (for example the
 *       LOCK BUSY rows onHubFormSubmit writes). A ledger row that names a
 *       scanned response-tab row (by its LOCK BUSY detail, or by the sheet id
 *       and timestamp in its ledger key) is the SAME response as that row: it
 *       is listed but not counted again, and when the scan finds a FAILED
 *       row's response already on the RAW tab it is not lost at all (mark it
 *       RECONCILED). A RECEIVED row whose response is on the RAW tab was
 *       mirrored but never routed (v20.8 C4): it is counted, with the advice to
 *       check the alert / queue item first. A ledger row the scan cannot
 *       place is counted on its own.
 *  Returns { total, lines, unrouted, uncompared }.
 *  v20.8 (Phase 3b T-N2): a Decision Record is matched on its TIMESTAMP,
 *  FILED BY and ROLE columns found by name on both tabs (hubMatchColsV20_8_),
 *  so a response tab with an Email Address column still matches 16. */
function hubFormGapsV20_8_(ledger) {
  var lines = [], total = 0;
  var HUB = { eval: TAB.EVAL, reflect: TAB.REFLECT, urgent: TAB.URGENT, decision: TAB.DECISIONS };
  var scanned = {};     // 'tab|row' and 'SHEET-<id>-<ts digits>' -> { tab, row, mirror, missing }
  var tabLines = [], uncompared = 0;
  var seenByMirror = Object.create(null);
  ss().getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (Object.keys(HUB).some(function (k) { return HUB[k] === name; })) return;
    var kind = '';
    try { kind = classifySheetEventV20_1_(sh); } catch (eC) { return; }
    if (!HUB[kind]) return;
    var mirrorTab = HUB[kind];
    if (!seenByMirror[mirrorTab]) seenByMirror[mirrorTab] = hubMirrorKeysV20_8_(kind, mirrorTab);
    var seen2 = seenByMirror[mirrorTab];
    var last = sh.getLastRow();
    if (last < 2) return;
    var lastCol = Math.max(sh.getLastColumn(), 1);
    var mc = hubMatchColsV20_8_(kind, sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0]);
    if (!seen2.ok || !mc) {
      tabLines.push('  ' + name + ' (' + kind + ') : NOT COMPARED with ' + mirrorTab + ': ' +
        (!mc ? 'it has no ' + HUB_MATCH_NAMES_V20_8 + ' column' : seen2.problem) + '. Review it by hand.');
      uncompared++;
      return;
    }
    var miss = [];
    var shown = [], sid = '';
    try { shown = sh.getRange(2, 1, last - 1, 1).getDisplayValues(); } catch (eD) {}
    try { sid = String(sh.getSheetId()); } catch (eI) {}
    sh.getRange(2, 1, last - 1, lastCol).getValues().forEach(function (r, i) {
      var ts = parseDateSafeV20_1_(r[mc[0]]);
      if (!ts) return;
      var keys = backfillRowKeysV20_1_(ts, r[mc[1]], r[mc[2]]);
      var missing = !(seen2.keys[keys[0]] || seen2.keys[keys[1]] || seen2.keys[keys[2]]);
      if (missing) miss.push(2 + i);
      var at = { tab: name, row: 2 + i, mirror: mirrorTab, missing: missing };
      scanned[name + '|' + (2 + i)] = at;
      // the prefix of ledgerKeyForSheetEventV20_1_ for this row
      var shownTs = shown[i] ? String(shown[i][0]) : '';
      if (sid && shownTs) scanned['SHEET-' + sid + '-' + shownTs.replace(/[^0-9]/g, '').slice(0, 14)] = at;
    });
    if (!miss.length) return;
    total += miss.length;
    tabLines.push('  ' + name + ' (' + kind + ') : ' + miss.length + ' response(s) NOT ON ' + mirrorTab +
      ' (rows ' + miss.slice(0, 8).join(', ') + (miss.length > 8 ? ', ...' : '') + ')');
    tabLines.push('      → review, then backfillHubTabV20_1("' + name + '")  (processes only those rows)');
  });

  var unrouted = 0;
  if (ledger && ledger.ok) {
    var stuck = [], own = 0;
    ledger.rows.forEach(function (r, i) {
      var kind = String(r[ledger.col['KIND']] || '');
      var st = String(r[ledger.col['STATE']] || '');
      if (!HUB[kind] || (st !== 'FAILED' && st !== 'RECEIVED')) return;
      var detail = String(r[ledger.col['DETAIL']] || '');
      var key = String(r[ledger.col['LEDGER KEY']] || '');
      var m = detail.match(/Response is on "([^"]+)" row (\d+)/);
      var at = (m && scanned[m[1] + '|' + m[2]]) || scanned[key.split('-').slice(0, 3).join('-')] || null;
      // v20.8 (C4). A RECEIVED row whose response IS on the RAW tab is an
      // execution that died between mirror_() and the VALIDATED mark: the
      // routing step (urgentAlerts_, the queue item, decisionAlerts_) never
      // ran. That is not "not lost", and a replay would skip it (it is on the
      // RAW tab), so it stays counted and a person checks the routing. A
      // FAILED row (LOCK BUSY) never reached mirror_(); its response can only
      // be on the RAW tab through a backfill, which routes it.
      var mirroredUnrouted = !!(at && !at.missing && st === 'RECEIVED');
      var note = !at ? ''
        : at.missing ? '  [same response as "' + at.tab + '" row ' + at.row + ' below; counted once]'
        : mirroredUnrouted ? '  [its response IS on ' + at.mirror + ' ("' + at.tab + '" row ' + at.row +
          '): mirrored but routing not confirmed: check the alert / 12 DECISION QUEUE item before marking RECONCILED]'
        : '  [its response IS on ' + at.mirror + ' ("' + at.tab + '" row ' + at.row +
          '): not lost; mark this ledger row RECONCILED]';
      if (!at || mirroredUnrouted) own++;
      if (mirroredUnrouted) unrouted++;
      stuck.push('      ledger row ' + (ledger.firstDataRow + i) + ' : ' + kind + ' ' + st + ' : ' +
        detail.slice(0, 140) + note);
    });
    if (stuck.length) {
      lines.push('  Hub forms : ' + stuck.length + ' ledger row(s) FAILED or never finished' +
        (own < stuck.length ? ' (' + (stuck.length - own) + ' of them matched to a response-tab row; each response counted once)' : ''));
      stuck.slice(0, 10).forEach(function (x) { lines.push(x); });
      if (unrouted) {
        lines.push('      ' + unrouted + ' of these are already on the RAW tab but their routing was not confirmed: ' +
          'do NOT replay them; check the alert / 12 DECISION QUEUE item by hand, then mark the ledger row RECONCILED.');
      }
      total += own;
    }
  }
  tabLines.forEach(function (x) { lines.push(x); });
  return { total: total, lines: lines, unrouted: unrouted, uncompared: uncompared };
}

/** v20.8 (Phase 3b TR4). READ-ONLY. The 19 SKILL EVIDENCE LOG rows the skills
 *  gap checks join a form response to, from rows whose SOURCE FORM starts with
 *  `srcPrefix` ('' keeps every row): { byRid: { responseId: has an ACCEPTED
 *  row }, rows: [{ who, fto, src, ts, day, accepted }] } (byRid has no
 *  prototype). skillsEvidenceGapsV20_8_ and historicalAckGapsV20_8_ share it. */
function skillEvidenceIndexV20_8_(srcPrefix) {
  var out = { byRid: Object.create(null), rows: [] };
  var ev = readTableV20_1_(TAB.SKILL_EVIDENCE, 4);
  if (!ev.ok) return out;
  var c = ev.col, pre = String(srcPrefix || '');
  var at = function (r, h) { return c[h] !== undefined ? r[c[h]] : ''; };
  ev.rows.forEach(function (r) {
    var src = String(at(r, 'SOURCE FORM') || '').trim();
    if (pre && src.indexOf(pre) !== 0) return;
    var ts = parseDateSafeV20_1_(at(r, 'TIMESTAMP'));
    var acc = String(at(r, 'VALIDATION RESULT') || '').trim() === 'ACCEPTED';
    out.rows.push({ who: normalizeNameV20_1_(at(r, 'TRAINEE')), fto: normalizeNameV20_1_(at(r, 'FTO')), src: src,
      ts: ts ? ts.getTime() : 0, day: shiftDayKeyV20_8_(at(r, 'SHIFT DATE')), accepted: acc });
    var rid = String(at(r, 'SOURCE RESPONSE ID') || '').trim();
    if (rid) out.byRid[rid] = (out.byRid[rid] || false) || acc;
  });
  return out;
}

/** v20.8 (Phase 3b TR4). The evidence rows of `idx` that vouch for one response
 *  `rec` ({ ms, who, fto, day, titles }) by name and time, the rule
 *  skillsEvidenceGapsV20_8_ documents: same trainee and FTO (normalised; a
 *  name that cleans to '' matches nothing), from the response's own form when
 *  its title is known, written from 2 minutes before to 60 minutes after the
 *  response or holding the same shift day. */
function skillEvidenceHitsV20_8_(idx, rec) {
  return idx.rows.filter(function (e) {
    // G5: a trainee or FTO name that cleans to '' matches nothing, not a blank name
    if (!rec.who || !rec.fto || e.who !== rec.who || e.fto !== rec.fto) return false;
    if (Object.keys(rec.titles).length && !rec.titles[e.src]) return false;
    return (e.ts && e.ts >= rec.ms - 120000 && e.ts <= rec.ms + 3600000) || (rec.day && e.day === rec.day);
  });
}

/** v20.8 (Phase 3b TR4). The words every recovery tool uses for a response the
 *  ingestion ledger holds only as a historical acknowledgement and that has no
 *  evidence. */
var HIST_NO_EVIDENCE_PHRASE_V20_8 = 'acknowledged as historical, no evidence found — needs a person to review; ' +
  'replay one with replayResponseV20_1 after approval';
/** v20.8 (Phase 3b TR4). The caution beside one of those responses when no
 *  evidence row carries its response ID but a row by name and time might be
 *  its evidence (or another response's): a replay could then duplicate it. */
var HIST_NEAR_EVIDENCE_NOTE_V20_8 = 'no row carries its response ID, but a row for the same trainee and FTO near ' +
  'that time or shift day exists: check it before any replay';

/** v20.8 (Phase 3b TR4). READ-ONLY. Which skills-form responses the recovery
 *  tools must not count as processed although the ledger holds them.
 *
 *  stepL_acknowledgeHistorical wrote a 'HIST-' ledger row in STATE RECONCILED
 *  for every response older than its cutoff, saying the data was present
 *  through the original pipeline. It never checked. The tools that list or
 *  replay lost responses (reconcileIngestionV20_1, catchUpUnprocessed(Preview),
 *  replayMissingSinceV20_1_) took any ledger row with the RESPONSE ID as
 *  processed, so a historical response that never produced evidence was
 *  invisible to all of them.
 *
 *  Built once per tool run from the ledger table `ledger`. kind(resp, title)
 *  is '' unless the response's ONLY ledger rows are HIST- RECONCILED rows (a
 *  later handler row means it was processed after all), its form is a skills
 *  form (onSkillsGridSubmitV20; the handover form's record is a 93 ACCESS LOG
 *  row and is not judged here), and no 19 SKILL EVIDENCE LOG row carries its
 *  SOURCE RESPONSE ID. Then it is 'none' when no row vouches for it by name and
 *  time either (skillEvidenceHitsV20_8_, rows of that form), else 'near': a
 *  row of the same trainee and FTO near that time or on that shift day exists,
 *  which may be this response's evidence written before response IDs were
 *  stored, or another response's. Both are listed (a name match never hides
 *  a response); 'near' carries HIST_NEAR_EVIDENCE_NOTE_V20_8.
 *  Such a response is only LISTED. Nothing replays it automatically: a person
 *  reviews it and, after approval, replays it with replayResponseV20_1. */
function historicalAckGapsV20_8_(ledger) {
  var histOnly = Object.create(null);
  if (ledger && ledger.ok && ledger.col['RESPONSE ID'] !== undefined && ledger.col['STATE'] !== undefined) {
    var cK = ledger.col['LEDGER KEY'];
    ledger.rows.forEach(function (r) {
      var rid = String(r[ledger.col['RESPONSE ID']] || '').trim();
      if (!rid) return;
      var key = cK === undefined ? '' : String(r[cK] || '').trim();
      var hist = key.indexOf('HIST-') === 0 && String(r[ledger.col['STATE']] || '').trim() === 'RECONCILED';
      histOnly[rid] = hist && histOnly[rid] !== false;
    });
  }
  var skillTitles = formBoundTriggerPlanV20_2_().filter(function (p) { return p.handler === 'onSkillsGridSubmitV20'; })
    .map(function (p) { return p.title; });
  var idx = null;
  return {
    kind: function (resp, title) {
      var rid = String(resp.getId());
      if (histOnly[rid] !== true || skillTitles.indexOf(title) < 0) return '';
      if (!idx) idx = skillEvidenceIndexV20_8_('');
      if (rid in idx.byRid) return '';
      var rec = { ms: 0, who: '', fto: '', day: '', titles: {} };
      rec.titles[title] = true;
      try { var ts = resp.getTimestamp(); if (ts instanceof Date) rec.ms = ts.getTime(); } catch (e0) {}
      try {
        resp.getItemResponses().forEach(function (ir) {
          var q = String(ir.getItem().getTitle() || '').trim(), v = ir.getResponse();
          if (Object.prototype.toString.call(v) === '[object Array]') return;
          if (!rec.who && /^Trainee( \d+)?$/.test(q)) rec.who = normalizeNameV20_1_(v);
          if (!rec.fto && /^FTO name( \d+)?$/.test(q)) rec.fto = normalizeNameV20_1_(v);
          if (!rec.day && /^Shift date( \d+)?$/.test(q)) rec.day = shiftDayKeyV20_8_(v);
        });
      } catch (e1) {}
      return skillEvidenceHitsV20_8_(idx, rec).length ? 'near' : 'none';
    }
  };
}

/** v20.8 (Phase 3b TR4). The lines a recovery tool prints for the responses
 *  historicalAckGapsV20_8_ lists: one per response, with the replay call a
 *  person may run after approval. */
function historicalAckLinesV20_8_(items, indent) {
  var pad = indent || '      ';
  var L = [];
  var near = items.filter(function (it) { return it.kind === 'near'; }).length;
  L.push(pad + (items.length - near) + ' with no evidence found' +
    (near ? '; ' + near + ' where ' + HIST_NEAR_EVIDENCE_NOTE_V20_8 + ' (marked CHECK FIRST)' : '') + ':');
  items.slice(0, 50).forEach(function (it) {
    L.push(pad + it.title + '  ' + (it.when ? dateKeyV20_1_(it.when) : '(no date)') + '  ' + it.rid +
      (it.kind === 'near' ? '  CHECK FIRST' : '') +
      '  → after approval: replayResponseV20_1("' + it.formId + '","' + it.rid + '")');
  });
  if (items.length > 50) L.push(pad + '…and ' + (items.length - 50) + ' more.');
  return L;
}

/** v20.8 (round 8, D4). READ-ONLY. Skills Quick Log responses that have no
 *  row on 19 SKILL EVIDENCE LOG. When a tab's form can be opened, a response
 *  is joined to its evidence by response ID (SOURCE RESPONSE ID), which is
 *  exact. Otherwise, and for evidence written before response IDs were
 *  stored, it is matched by name and time as below. A form keeps every earlier version's columns
 *  on its first response tab (Trainee, Trainee 2, Trainee 3 ...), and a form
 *  moved to a new tab copies its old responses there with only the current
 *  questions' columns, so one response can sit on two tabs and name its
 *  trainee on only one. Rows are therefore taken together per response (the
 *  same submit time), identity is the first non-blank Trainee / FTO name /
 *  Shift date column of any version, and a response counts once. Sheet rows
 *  carry no response ID, so a response has evidence when an evidence row from
 *  a Skills Quick Log form (the tab's own form when its link can be read)
 *  names the same trainee and FTO (normalised) and was written from 2 minutes
 *  before to 60 minutes after the response, or holds the same shift day.
 *  Writes nothing, sends nothing. Returns { responses, withEvidence, accepted,
 *  none, noneWithAnswers, noneNoAnswers, tabs: [...], ledger, nothingRecorded }. */
function skillsEvidenceGapsV20_8_() {
  var out = { tabs: [], responses: 0, withEvidence: 0, accepted: 0, none: 0, noneWithAnswers: 0, noneNoAnswers: 0,
              byResponseId: 0, noneLedger: {}, ledger: {}, nothingRecorded: 0 };
  var evIdx = skillEvidenceIndexV20_8_(FORM_TITLES.SKILLS_COMBINED);
  var evByRid = evIdx.byRid;
  var blank = function (v) { return String(v == null ? '' : v).trim() === ''; };
  var byKey = {}, order = [];
  ss().getSheets().forEach(function (sh) {
    var kind = '';
    try { kind = classifySheetEventV20_1_(sh); } catch (eC) { return; }
    if (kind !== 'skill-combined') return;
    var last = sh.getLastRow(), lastCol = Math.max(sh.getLastColumn(), 1);
    var hdr = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0].map(function (h) { return String(h || '').trim(); });
    var cols = function (re) { var o = []; hdr.forEach(function (h, i) { if (re.test(h)) o.push(i); }); return o; };
    var cT = cols(/^Trainee( \d+)?$/), cF = cols(/^FTO name( \d+)?$/), cS = cols(/^Shift date( \d+)?$/);
    var answerCols = cols(/^(Skill|Skill \d+|[^\[\]]+ \[[^\[\]]+\]( \d+)?)$/);
    var first = function (r, list) { for (var i = 0; i < list.length; i++) if (!blank(r[list[i]])) return r[list[i]]; return ''; };
    var link = { formId: '', title: '' };
    try { link = formForDestinationSheetV20_1_(sh); } catch (eF) {}
    var title = link.title || '';
    var ridBySec = {};                      // the form's own response ids, by submit second
    if (link.formId) {
      try {
        FormApp.openById(link.formId).getResponses().forEach(function (fr) {
          ridBySec[String(Math.floor(fr.getTimestamp().getTime() / 1000))] = String(fr.getId());
        });
      } catch (eR) {}
    }
    var t = { name: sh.getName(), title: title, rows: 0, keys: [], withEvidence: 0, none: 0, alsoElsewhere: 0 };
    if (last >= 2) sh.getRange(2, 1, last - 1, lastCol).getValues().forEach(function (r) {
      var when = parseDateSafeV20_1_(r[0]);
      if (!when) return;
      t.rows++;
      var key = String(Math.floor(when.getTime() / 1000));
      var rec = byKey[key];
      if (!rec) { rec = byKey[key] = { ms: when.getTime(), who: '', fto: '', day: '', answered: false, titles: {}, tabs: 0, rid: '' }; order.push(key); }
      rec.tabs++;
      if (!rec.rid && ridBySec[key]) rec.rid = ridBySec[key];
      if (!rec.who) rec.who = normalizeNameV20_1_(first(r, cT));
      if (!rec.fto) rec.fto = normalizeNameV20_1_(first(r, cF));
      if (!rec.day) rec.day = shiftDayKeyV20_8_(first(r, cS));
      if (answerCols.some(function (i) { return !blank(r[i]); })) rec.answered = true;
      if (title) rec.titles[title] = true;
      t.keys.push(key);
    });
    out.tabs.push(t);
  });
  var lg = readTableV20_1_(TAB.LEDGER, 4);
  var ledgerByRid = {};
  if (lg.ok && lg.col['RESPONSE ID'] !== undefined && lg.col['STATE'] !== undefined) {
    lg.rows.forEach(function (r) {
      var rid = String(r[lg.col['RESPONSE ID']] || '').trim();
      if (rid) ledgerByRid[rid] = String(r[lg.col['STATE']] || '').trim() || '(blank)';
    });
  }
  order.forEach(function (key) {
    var rec = byKey[key];
    if (rec.rid && rec.rid in evByRid) {
      rec.has = true; out.responses++; out.withEvidence++; out.byResponseId++;
      if (evByRid[rec.rid]) out.accepted++;
      return;
    }
    var hits = skillEvidenceHitsV20_8_(evIdx, rec);
    rec.has = hits.length > 0;
    out.responses++;
    if (rec.has) {
      out.withEvidence++;
      if (hits.some(function (e) { return e.accepted; })) out.accepted++;
    } else {
      out.none++;
      if (rec.answered) out.noneWithAnswers++; else out.noneNoAnswers++;
      var ls = !rec.rid ? 'response id not readable' : (ledgerByRid[rec.rid] ? 'ledger ' + ledgerByRid[rec.rid] : 'no ledger row');
      out.noneLedger[ls] = (out.noneLedger[ls] || 0) + 1;
    }
  });
  out.tabs.forEach(function (t) {
    t.keys.forEach(function (k) {
      if (byKey[k].has) t.withEvidence++; else t.none++;
      if (byKey[k].tabs > 1) t.alsoElsewhere++;
    });
    delete t.keys;
  });
  if (lg.ok && lg.col['FORM TITLE'] !== undefined && lg.col['STATE'] !== undefined) {
    lg.rows.forEach(function (r) {
      if (String(r[lg.col['FORM TITLE']] || '').trim().indexOf(FORM_TITLES.SKILLS_COMBINED) !== 0) return;
      var st = String(r[lg.col['STATE']] || '').trim() || '(blank)';
      out.ledger[st] = (out.ledger[st] || 0) + 1;
      if (lg.col['DETAIL'] !== undefined && /nothing recorded/.test(String(r[lg.col['DETAIL']] || ''))) out.nothingRecorded++;
    });
  }
  return out;
}

/** Replays one form response through its owning handler. Idempotent:
 *  the ledger key prevents double-writing if it already processed. */
function replayResponseV20_1(formId, responseId) {
  var deny8 = editorOnlyV20_8_('replayResponseV20_1'); if (deny8) return deny8;
  var f = FormApp.openById(formId);
  var title = String(f.getTitle() || '').trim();
  var resp = f.getResponse(responseId);
  if (!resp) throw new Error('Response not found on form "' + title + '": ' + responseId);
  var fake = { response: resp, source: f };
  if (title === FORM_TITLES.HANDOVER) {
    onHandoverSubmitV19(fake);
    return 'Replayed through the handover handler: ' + responseId;
  }
  if (title.indexOf('SCEMS Skills Quick Log') === 0) {
    onSkillsGridSubmitV20(fake);
    return 'Replayed through the skills handler: ' + responseId;
  }
  throw new Error('Replay for "' + title + '" is not form-bound; use the sheet row and reprocess manually.');
}

/** Exception report: every ledger row not in a success state, plus
 *  quarantined and failed items, grouped for the Training Division. */
function ingestionExceptionReportV20_1() {
  var deny8 = editorOnlyV20_8_('ingestionExceptionReportV20_1'); if (deny8) return deny8;
  var t = readTableV20_1_(TAB.LEDGER, 4);
  if (!t.ok) return 'Ledger not present yet. Run applyMigrationV20_1() first.';
  var groups = {};
  t.rows.forEach(function (r, i) {
    var st = String(r[t.col['STATE']] || '');
    if (st === 'PROCESSED' || st === 'SKIPPED_OWNED' || st === 'SKIPPED_DUPLICATE' || st === 'RECONCILED') return;
    if (!groups[st]) groups[st] = [];
    // v20.8.1 (Phase 3c T1): a form-bound response is named by its response ID.
    var rid1 = t.col['RESPONSE ID'] === undefined ? '' : String(r[t.col['RESPONSE ID']] || '').trim();
    groups[st].push('row ' + (t.firstDataRow + i) + ' | ' +
      String(r[t.col['FORM TITLE']] || '') + (rid1 ? ' | response ' + rid1 : '') + ' | ' +
      String(r[t.col['DETAIL']] || '').slice(0, 80));
  });
  var L = ['INGESTION EXCEPTIONS', ''];
  if (groups['FAILED_AFTER_WRITE']) {
    L.push('READ THIS FIRST — FAILED_AFTER_WRITE means the record IS in the sheet and only');
    L.push('the notification failed. Do NOT replay these; you would duplicate the row.');
    L.push('Send the missed notification by hand, then mark the row RECONCILED.');
    L.push('');
  }
  var any = false;
  Object.keys(groups).forEach(function (st) {
    any = true;
    L.push(st + ' : ' + groups[st].length);
    groups[st].slice(0, 15).forEach(function (x) { L.push('   ' + x); });
  });
  // v20.8.1 (Phase 3c T1): a skills response with no ledger row at all was
  // never processed (before v20.8.1, a submission that found the script lock
  // busy left nothing). Listed by response ID, read-only, with the replay call.
  var lost = skillsResponsesNotInLedgerV20_8_();
  if (lost.total) {
    any = true;
    L.push('NOT IN LEDGER (skills form responses never processed; their evidence is not on ' +
      TAB.SKILL_EVIDENCE + ') : ' + lost.total);
    lost.items.slice(0, 15).forEach(function (it) {
      L.push('   ' + it.title + ' | response ' + it.rid + '  → replayResponseV20_1("' + it.formId + '","' + it.rid + '")');
    });
    if (lost.total > 15) L.push('   …and ' + (lost.total - 15) + ' more (reconcileIngestionV20_1 lists them per form).');
  }
  // Fix round 9b (LD-1): a skills form that could not be checked is said here,
  // and the closing line no longer claims every response for it.
  var notChecked9b = skillsLedgerNotCheckedV20_8_(lost);
  if (notChecked9b) {
    if (!lost.total) {
      L.push('NOT IN LEDGER (skills form responses never processed; their evidence is not on ' +
        TAB.SKILL_EVIDENCE + ') : none found in what was checked');
    }
    // Fix round 9b-2 (RV9B-4): with no stored form, reconcileIngestionV20_1 lists none.
    L.push('   NOT CHECKED : ' + notChecked9b + '. ' + (lost.formsStored === 0
      ? 'formEstateReport shows which of the expected forms FORM_IDS lists.'
      : 'reconcileIngestionV20_1 lists every stored form.'));
  }
  if (!any && notChecked9b) {
    L.push('None found in what was checked: every ledger row reached a terminal success state. Not every received ' +
      'response was checked: see NOT CHECKED above.');
  } else if (!any) L.push('None. Every received response reached a terminal success state.');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}
