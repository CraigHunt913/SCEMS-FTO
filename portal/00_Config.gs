/**
 * SCEMS Field Training Portal — configuration.
 *
 * ONE source of truth. Nothing else in this project may hard-code a
 * spreadsheet id, an address, or a mode.
 *
 * SAFETY: TARGET_SPREADSHEET_ID is deliberately empty. The portal refuses to
 * run until it is set, and setUpStaging() points it at a sandbox — reusing
 * the remembered one when it still exists, creating a new book only when
 * none exists or you pass setUpStaging("NEW"). Pointing this at the live
 * tracker is a single, deliberate, logged act — never a default and never
 * an accident.
 */

var PORTAL = Object.freeze({
  VERSION: 'portal-2.12.0',
  PROPERTY_TARGET: 'PORTAL_TARGET_SPREADSHEET_ID',
  PROPERTY_MODE: 'PORTAL_MODE',
  /** Short link people should open (Sites page or county vanity). */
  PROPERTY_PUBLIC_URL: 'PORTAL_PUBLIC_URL',

  /** STAGING writes freely. PRODUCTION refuses every write. */
  MODE_STAGING: 'STAGING',
  MODE_PRODUCTION: 'PRODUCTION',
  MODE_LIVE: 'LIVE',

  /** Product chrome. County name owns the badge; this is the program. */
  TITLE: 'Field Training — Sumter County EMS',
  PRODUCT: 'Field Training',
  COUNTY: 'Sumter County EMS',

  /**
   * Suggested short address: Google Sites Hub that embeds the web app.
   * Operators set PORTAL_PUBLIC_URL to this (or a county redirect) so nobody
   * has to paste the long /macros/s/… deployment URL.
   */
  DEFAULT_HUB_URL: 'https://sites.google.com/view/scemsfieldtraininghub/home',

  /** Tabs this portal reads. Names match the live tracker so the same code
   *  works against either, but it only ever opens the configured target. */
  TAB: Object.freeze({
    MASTER:     '01 TRAINEE MASTER',
    EVAL:       '02 FTO SHIFT EVAL RAW',
    REFLECT:    '03 SELF-REFLECTION RAW',
    URGENT:     '04 URGENT CONCERNS RAW',
    SKILLS:     '05 SKILLS PROGRESS',
    QUEUE:      '20 SKILL VALIDATION QUEUE',
    EVIDENCE:   '19 SKILL EVIDENCE LOG',
    SIGNOFF:    '21 SKILL SIGN-OFF LOG',
    ROSTER:     '22 FTO ROSTER',
    COACHING:   'PORTAL COACHING',
    AUDIT:      'PORTAL AUDIT',
    ACKS:       'PORTAL ACKNOWLEDGEMENTS',
    /** The tracker's 72-hour decision queue. Read only, tolerantly: the live
     *  header row sits one column off from E onward (A-D04), so it is read by
     *  the positions the tracker writes, with the header as a cross-check. */
    DECISION_QUEUE: '12 DECISION QUEUE',
    /** Every Training Decision Record filing, one row per filer. Read only:
     *  the two-key release check (B-02) reads it. */
    DECISIONS:  '16 DECISIONS RAW'
  }),

  HEADER_ROW: 4,

  ROLE: Object.freeze({
    TRAINEE:    'TRAINEE',
    FTO:        'FTO',
    DIVISION:   'TRAINING_DIVISION',
    SUPERVISOR: 'SUPERVISOR',
    MEDICAL:    'MEDICAL_DIRECTOR',
    NONE:       'NONE'
  })
});

/** Tracker tabs the portal reads but never requires, writes, renames or
 *  merges. Their absence is said where they are used (the release check, the
 *  Medical Director's screen); it is never a reason to refuse a mode. */
var PORTAL_TOLERANT_TABS_V1 = ['12 DECISION QUEUE', '16 DECISIONS RAW'];
function portalTabIsTolerantV1_(name) {
  return PORTAL_TOLERANT_TABS_V1.indexOf(String(name || '')) >= 0;
}

/** A spreadsheet id out of whatever got pasted.
 *
 *  Accepts the bare id, the whole address bar, or any fragment of it -
 *  "/d/1YL-.../edit", "docs.google.com/spreadsheets/d/1YL-...", or the id on
 *  its own. Returns '' when there is no id in there at all.
 *
 *  This exists because "the long jumble between /d/ and /edit" is a fiddly
 *  thing to select by hand, and getting it slightly wrong should not be an
 *  error message. Every place this project takes an id goes through here. */
function spreadsheetIdFromV1_(input) {
  var s = String(input == null ? '' : input).trim();
  if (!s) return '';
  var inUrl = s.match(/\/d\/([-\w]+)/);          // .../d/<id>/edit
  if (inUrl) return inUrl[1];
  if (/^[-\w]+$/.test(s)) return s;              // already just an id
  var buried = s.match(/[-\w]{20,}/);            // dig one out of something longer
  return buried ? buried[0] : '';
}

/** An error the page can act on: refreshV1 hands `portalCode` to the page as
 *  errorCode ('NOT_CONFIGURED' | 'BOOK_UNAVAILABLE' | 'BOOK_TRASHED' |
 *  'NOT_A_TRACKER'). */
function portalBookErrorV1_(code, message) {
  var e = new Error(message);
  e.portalCode = code;
  return e;
}

/** The spreadsheet this portal is pointed at. Throws rather than guessing. */
function targetIdV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL.PROPERTY_TARGET) || '').trim();
  if (!raw) {
    throw portalBookErrorV1_('NOT_CONFIGURED',
      'This portal is not pointed at a spreadsheet yet, so there is nothing it can ' +
      'show. The owner runs setUpStaging() once from the script editor (a staging ' +
      'copy with invented people), or pointAtProductionReadOnly() for the tracker.');
  }
  var id = spreadsheetIdFromV1_(raw);
  if (!id) {
    throw portalBookErrorV1_('NOT_CONFIGURED',
      'The portal is pointed at "' + raw + '", and there is no ' +
      'spreadsheet id in that. Paste the address of the spreadsheet, or its ' +
      'id, into ' + PORTAL.PROPERTY_TARGET + '.');
  }
  return id;
}

/** The tracker, opened once per execution - or a typed error saying why not.
 *
 *  This used to be a bare openById whose failure every reader caught and
 *  turned into "that tab is not here". A tracker that had been trashed,
 *  deleted or unshared therefore rendered as an empty programme: zero active
 *  trainees, no open concerns, and every training officer told they were not
 *  on the roster. A missing TAB is still a warning; a missing BOOK is an error
 *  that stops the screen, because nothing on it would be true.
 *
 *  A file in the Drive trash can still open until Google purges it, and then
 *  shows a frozen copy as if it were current. So the trash is checked first,
 *  where Drive will say. */
var BOOK_MEMO_KEY_V1 = '\u0000target-book';
function targetBookV1_() {
  var id = targetIdV1_();
  var memo = (typeof TAB_CACHE_V1 === 'object' && TAB_CACHE_V1) ? TAB_CACHE_V1[BOOK_MEMO_KEY_V1] : null;
  if (memo && memo.id === id) {
    if (memo.error) throw memo.error;
    return memo.book;
  }
  var out = { id: id, book: null, error: null, trashUnconfirmed: '' };
  var trashed = bookTrashStateV1_(id);
  if (trashed.unknown) out.trashUnconfirmed = trashed.why || 'no answer';
  if (trashed.trashed) {
    out.error = portalBookErrorV1_('BOOK_TRASHED',
      'The tracker spreadsheet' + (trashed.name ? ' "' + trashed.name + '"' : '') +
      ' is in the Google Drive trash, so nothing it holds is current and nothing is ' +
      'shown. The owner must restore it (Drive > Trash > Restore) or point the portal ' +
      'at the spreadsheet that replaced it. Drive deletes trashed files for good after ' +
      'about 30 days.');
  } else {
    try { out.book = SpreadsheetApp.openById(id); }
    catch (e) {
      out.error = portalBookErrorV1_('BOOK_UNAVAILABLE',
        'The tracker spreadsheet cannot be opened (' + String((e && e.message) || e) +
        '). It may have been deleted, or its sharing changed. Nothing is shown rather ' +
        'than an empty programme. Tell the owner of this portal.');
    }
    // Phase 3b PR1: a spreadsheet that opens is not yet the tracker.
    if (out.book) {
      var missing = missingCoreTabsV1_(out.book);
      if (missing.length) { out.error = notATrackerErrorV1_(out.book, missing); out.book = null; }
    }
    // JI5 (review PR1-HDR): nor is one whose core tab is there but whose
    // header row cannot be read.
    if (out.book) {
      var unreadable = unreadableCoreHeadersV1_(out.book);
      if (unreadable.length) { out.error = unreadableHeaderErrorV1_(out.book, unreadable); out.book = null; }
    }
  }
  if (typeof TAB_CACHE_V1 === 'object' && TAB_CACHE_V1) TAB_CACHE_V1[BOOK_MEMO_KEY_V1] = out;
  if (out.error) throw out.error;
  return out.book;
}

/** Phase 3b PR1. The tabs without which a spreadsheet is not the tracker
 *  this portal reads: who is in training (01 TRAINEE MASTER) and who trains
 *  them (22 FTO ROSTER). Every role is resolved from them and every screen
 *  starts from them, so a book without one of them - another spreadsheet, or
 *  the tracker with the tab renamed or deleted - used to read as an empty
 *  programme: "0 in training", "nobody on shift", "you are not set up yet ...
 *  nothing is broken". */
var PORTAL_CORE_TABS_V1 = ['01 TRAINEE MASTER', '22 FTO ROSTER'];

/** The core tabs this book does not have, by name; [] when it has them all. A
 *  tab that cannot even be looked up counts as missing. */
function missingCoreTabsV1_(book) {
  return PORTAL_CORE_TABS_V1.filter(function (name) {
    try { return !book.getSheetByName(name); } catch (e) { return true; }
  });
}

/** JI5 (review PR1-HDR). Every reader takes a tab's headers from row
 *  PORTAL.HEADER_ROW (4), as the tracker does. When 01 TRAINEE MASTER or 22
 *  FTO ROSTER is there but row 4 holds no name header - the masthead rows
 *  deleted so the header moved up, or the tab cleared - every row reads as
 *  nameless: every role got an empty programme with no error, and writes
 *  were still offered. The name headers are the ones the readers pick the
 *  name by (traineeRowsV1_; ROSTER_NAME_HEADERS_V1). */
function coreNameHeadersV1_(tabName) {
  if (tabName === '01 TRAINEE MASTER') return ['TRAINEE', 'TRAINEE NAME', 'NAME'];
  if (tabName === '22 FTO ROSTER') return ROSTER_NAME_HEADERS_V1.slice();
  return [];
}

/** The core tabs this book has whose row PORTAL.HEADER_ROW holds none of
 *  their name headers, read as the readers read them (trimmed, upper case,
 *  spaces collapsed): [{ tab, why }]. A row that cannot be read at all counts,
 *  with the reason. [] when every core tab present can be read. */
function unreadableCoreHeadersV1_(book) {
  var out = [];
  PORTAL_CORE_TABS_V1.forEach(function (name) {
    var sh = null;
    try { sh = book.getSheetByName(name); } catch (e) { return; }   // missingCoreTabsV1_ says so
    if (!sh) return;
    var want = coreNameHeadersV1_(name), have = Object.create(null);
    try {
      var lastCol = Math.max(sh.getLastColumn(), 1);
      sh.getRange(PORTAL.HEADER_ROW, 1, 1, lastCol).getValues()[0].forEach(function (h) {
        have[String(h == null ? '' : h).trim().toUpperCase().replace(/\s+/g, ' ')] = true;
      });
    } catch (e) {
      out.push({ tab: name, why: 'its row ' + PORTAL.HEADER_ROW + ' cannot be read (' + String((e && e.message) || e) + ')' });
      return;
    }
    if (!want.some(function (h) { return have[h]; })) {
      out.push({ tab: name, why: 'its row ' + PORTAL.HEADER_ROW + ' has no ' + want.join(' / ') + ' column' });
    }
  });
  return out;
}

/** The same refusal as NOT_A_TRACKER, saying which header cannot be read. */
function unreadableHeaderErrorV1_(book, unreadable) {
  var name = '';
  try { name = String(book.getName() || ''); } catch (e) {}
  return portalBookErrorV1_('NOT_A_TRACKER',
    'The spreadsheet the portal points at' + (name ? ' ("' + name + '")' : '') + ' opened, but its ' +
    unreadable.map(function (u) { return u.tab + ' tab cannot be read: ' + u.why; }).join('; and its ') +
    '. Every screen reads the column names on row ' + PORTAL.HEADER_ROW + ' of that tab (rows 1 to ' +
    (PORTAL.HEADER_ROW - 1) + ' are the title block), so its rows would read as nobody. Nothing is shown ' +
    'rather than an empty programme, and nothing can be written. The owner puts the title rows and the ' +
    'header row back (File > Version history can restore them) or points the portal at the tracker (' +
    PORTAL.PROPERTY_TARGET + ', or pointAtProductionReadOnly()).');
}

/** The NOT_A_TRACKER error: the book opened, but it is not the tracker (or
 *  its core tab is gone). It stops every screen and every write, as a book
 *  that cannot be opened does. */
function notATrackerErrorV1_(book, missing) {
  var name = '';
  try { name = String(book.getName() || ''); } catch (e) {}
  return portalBookErrorV1_('NOT_A_TRACKER',
    'The spreadsheet the portal points at' + (name ? ' ("' + name + '")' : '') + ' opened, but it has no ' +
    missing.join(' or ') + ' tab, so it is not the Field Training tracker, or that tab has been renamed ' +
    'or deleted. Nothing is shown rather than an empty programme, and nothing can be written. The owner ' +
    'puts the tab back under its exact name (File > Version history can restore it) or points the portal ' +
    'at the tracker (' + PORTAL.PROPERTY_TARGET + ', or pointAtProductionReadOnly()).');
}

/** Is this file in the Drive trash? { trashed, name } when Drive says;
 *  { trashed: false, unknown: true, why } when the Drive call fails (a scope
 *  or service error). That is not evidence either way: openById decides
 *  whether anything is shown, and the screen carries a warning that the
 *  trash could not be checked (trashUnconfirmedWarningV1_). DriveApp is always
 *  there in Apps Script; a harness without it is not asked. */
function bookTrashStateV1_(id) {
  if (typeof DriveApp === 'undefined' || !DriveApp || !DriveApp.getFileById) return { trashed: false };
  try {
    var f = DriveApp.getFileById(id);
    if (!f || typeof f.isTrashed !== 'function') return { trashed: false };
    if (!f.isTrashed()) return { trashed: false };
    var name = '';
    try { name = String(f.getName() || ''); } catch (eN) {}
    return { trashed: true, name: name };
  } catch (e) {
    return { trashed: false, unknown: true, why: String((e && e.message) || e || 'no answer') };
  }
}

/** The non-blocking warning for a book that opened but whose trash state
 *  Drive would not give, or '' when there is nothing to say. Reads the book
 *  this execution already opened; opens nothing. */
function trashUnconfirmedWarningV1_() {
  var memo = (typeof TAB_CACHE_V1 === 'object' && TAB_CACHE_V1) ? TAB_CACHE_V1[BOOK_MEMO_KEY_V1] : null;
  if (!memo || memo.error || !memo.book || !memo.trashUnconfirmed) return '';
  return 'The portal could not confirm the tracker is not in the Drive trash (Drive did not answer: ' +
    String(memo.trashUnconfirmed).slice(0, 160) + '). If it has been trashed, what is shown here is a ' +
    'frozen copy and not current. The owner can check the spreadsheet in Google Drive.';
}

/** The mode. An unset PORTAL_MODE is PRODUCTION: read only.
 *
 *  It used to fall back to STAGING, which is the mode that writes. A deleted
 *  or never-set property therefore unlocked writes and the staging-only tools
 *  (role switching, which writes email cells) against whatever spreadsheet the
 *  portal happened to be pointed at - including the live tracker. A missing
 *  setting must fail closed, so it now means look-but-do-not-touch. */
function modeV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL.PROPERTY_MODE) || '').trim().toUpperCase();
  return raw || PORTAL.MODE_PRODUCTION;
}

/** Was the mode actually chosen, or is modeV1_() answering a blank property? */
function modeIsSetV1_() {
  return !!String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL.PROPERTY_MODE) || '').trim();
}

/** The sandbox setUpStaging() built and remembered, or ''. */
function stagingBookIdV1_() {
  return spreadsheetIdFromV1_(PropertiesService.getScriptProperties()
    .getProperty('PORTAL_STAGING_SPREADSHEET_ID'));
}

/** Is the portal pointed at that remembered sandbox? False when no target is
 *  set, when no sandbox is remembered, or when they differ. */
function targetIsStagingBookV1_() {
  var staging = stagingBookIdV1_();
  if (!staging) return false;
  var target = '';
  try { target = targetIdV1_(); } catch (e) { return false; }
  return target === staging;
}

/* ---------------------------------------------------------------- *
 *  The three modes.
 *
 *  There used to be two, and they were a false choice: practice data where
 *  everything worked, or the real tracker where nothing did. There was no
 *  mode in which the real thing did its job, so "going live" meant putting
 *  a read-only display in front of people and calling it a portal.
 *
 *    STAGING      a practice spreadsheet with made-up people in it.
 *                 Everything works. Nothing here is anybody's record.
 *
 *    PRODUCTION   the real tracker, read only. Look, do not touch. This is
 *                 the right mode for checking what the portal can see before
 *                 anybody is given the link, and it is where you start.
 *
 *    LIVE         the real tracker, doing its job. A trainee can acknowledge
 *                 their own coaching note and file their own reflection; the
 *                 Training Division can approve a sign-off with a typed
 *                 reason. Nothing else opens up: every one of those is still
 *                 checked against the person's role, still limited to a row
 *                 in this spreadsheet, and still written to the audit log
 *                 under their own name.
 *
 *  Importing, merging and switching role stay STAGING-only in every mode.
 *  Those are bulk tools and a testing tool; the first two carry their own
 *  authorisation on top, and the third lets you become anybody, which must
 *  never be pointed at real records.
 * ---------------------------------------------------------------- */

/** May the portal's everyday actions write? True in LIVE, and in STAGING
 *  only while it is pointed at the remembered sandbox. */
function mayWriteV1_() {
  return isPracticeV1_() || isLiveV1_();
}

/** Is this made-up data? True only in STAGING mode AND only when the target
 *  is the sandbox setUpStaging() built. The mode alone is a property anyone
 *  with the editor can type; it is not evidence that the spreadsheet behind
 *  it is a sandbox. STAGING pointed at anything else is treated as read only. */
function isPracticeV1_() {
  return modeV1_() === PORTAL.MODE_STAGING && targetIsStagingBookV1_();
}

/** Is this the real tracker with its everyday actions switched on? */
function isLiveV1_() { return modeV1_() === PORTAL.MODE_LIVE; }

/** Refuses, loudly, when an everyday action is attempted in a read-only mode. */
function requireWritableV1_(what) {
  if (mayWriteV1_()) return;
  if (modeV1_() === PORTAL.MODE_STAGING) {
    throw new Error('Refusing to ' + what + '. This portal is in STAGING mode but ' +
      'is not pointed at the remembered staging sandbox, so it is treated as read ' +
      'only. Run pointAtStaging() or setUpStaging() to practise.');
  }
  throw new Error('Refusing to ' + what + '. This portal is in ' + modeV1_() +
    ' mode, which is read only. Run goLive() to switch the real tracker on, ' +
    'or pointAtStaging() to practise first.');
}

/** Refuses unless the script's OWNER is running this from the editor.
 *
 *  Apps Script lets a browser call every top-level function whose name does
 *  not end in "_" through google.script.run, and this web app executes as
 *  the owner. So a function that switches mode, repoints the portal, edits
 *  the roster or undoes a run is, without this line, a button any signed-in
 *  visitor can press from the browser console - and it runs with the
 *  owner's authority.
 *
 *  The web actions the page actually calls are listed in Index.html and each
 *  re-checks the visitor's role. Everything else public is an editor tool,
 *  and its first line is this. In the editor the person running the function
 *  IS the effective user; on the web app the effective user is the owner
 *  whoever is looking, and the active user is the visitor (or nobody). */
function requireOwnerRunV1_(what) {
  var active = activeUserV1_();
  var effective = '';
  try {
    effective = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  } catch (e) { effective = ''; }
  if (active && effective && active === effective) return active;
  throw new Error('Refusing to run ' + (what || 'that') + '. It is an editor tool: only ' +
    'the owner of this script may run it, from the Apps Script editor. It cannot be ' +
    'called from the web page. Nothing was changed.');
}

/** Refuses anything that must only ever touch made-up data.
 *
 *  Separate from requireWritableV1_ on purpose. A bulk import and a trainee
 *  ticking off a coaching note are not the same kind of write and must not
 *  share a gate: one is the portal doing its job, the other rewrites history
 *  in bulk. LIVE opens the first and never the second. */
function requireStagingV1_(what) {
  if (isPracticeV1_()) return;
  throw new Error('Refusing to ' + what + '. That only ever runs against the ' +
    'practice spreadsheet, and this portal is in ' + modeV1_() + ' mode' +
    (modeV1_() === PORTAL.MODE_STAGING ? ' pointed at something other than the remembered sandbox' : '') +
    '. Run pointAtStaging() first.');
}
